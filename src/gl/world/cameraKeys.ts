// Camera keyframes (DESIGN.md §3.2) and the centripetal Catmull-Rom path through them (§4.4). Pure and
// allocation-free; Node-importable (no three, no DOM).
//
// Keys are (yaw°, elevation°, distMul) at stage positions s. distMul scales the camera distance that fits the wall
// to its slot (1 = the wall fills the slot; .8 / .62 = closer, the wall grows past the slot for the exit fan).
// The path is a centripetal Catmull-Rom curve (α = .5, Barry–Goldman form) through the keys in (yaw, el, dist·DW)
// space; segment i is walked by u = (s − s_i)/(s_i+1 − s_i). Centripetal knots never cusp or self-loop, and keep the
// overshoot between zig-zagging keys small (< 1°, see sampleCam's test in the M3 notes).
import type { Layout } from '../../core/store.ts'

export interface CamKey { readonly s: number; readonly yaw: number; readonly el: number; readonly dist: number }
export interface CamPose { yaw: number; el: number; dist: number }

const K = (s: number, yaw: number, el: number, dist = 1): CamKey => ({ s, yaw, el, dist })
/** [desktop, phone] keyframes, verbatim from §3.2 (4.5 and 5 are shared). */
export const CAM_KEYS: readonly (readonly CamKey[])[] = [
  [K(0, 0, 5), K(1, -8, 11), K(2, 10, 9), K(3, -12, 17), K(4, 7, 3), K(4.5, 4, 4, .8), K(5, 2, 4, .62)],
  [K(0, 0, 6), K(1, -4, 12), K(2, 5, 10), K(3, -6, 16), K(4, 4, 5), K(4.5, 4, 4, .8), K(5, 2, 4, .62)],
]
/** Reduced motion: one fixed camera (§4.4). */
export const CAM_REDUCED: CamPose = { yaw: 0, el: 10, dist: 1 }
/** Desktop mouse parallax amplitude (degrees). */
export const PARALLAX = { yaw: 1.2, el: 0.8 } as const

/** Weight of distMul against degrees when measuring centripetal knot spacing (.38 of distMul ≈ 7.6°). */
const DW = 20
const ALPHA = 0.5

// Per layout: control points with phantom ends, P[-1] = 2P0 − P1 and P[n] = 2P[n−1] − P[n−2], stored flat (x3).
interface Path { s: Float64Array; p: Float64Array; n: number }
function build(keys: readonly CamKey[]): Path {
  const n = keys.length, p = new Float64Array((n + 2) * 3), s = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    s[i] = keys[i].s
    p[(i + 1) * 3] = keys[i].yaw; p[(i + 1) * 3 + 1] = keys[i].el; p[(i + 1) * 3 + 2] = keys[i].dist * DW
  }
  for (let c = 0; c < 3; c++) {
    p[c] = 2 * p[3 + c] - p[6 + c]
    p[(n + 1) * 3 + c] = 2 * p[n * 3 + c] - p[(n - 1) * 3 + c]
  }
  return { s, p, n }
}
const PATHS = CAM_KEYS.map(build)

const knot = (p: Float64Array, a: number, b: number) => {
  const dx = p[b * 3] - p[a * 3], dy = p[b * 3 + 1] - p[a * 3 + 1], dz = p[b * 3 + 2] - p[a * 3 + 2]
  return Math.max(1e-4, Math.pow(dx * dx + dy * dy + dz * dz, ALPHA / 2))
}

/**
 * Camera pose on the keyframe path at stage position s (clamped to the key range). Writes `out` and returns it.
 * Passes through every key exactly (s = 0, 1, 2, 3, 4, 4.5, 5).
 */
export function sampleCam(s: number, layout: Layout, out: CamPose): CamPose {
  const P = PATHS[layout === 'phone' ? 1 : 0], ks = P.s, n = P.n, p = P.p
  const sc = s < ks[0] ? ks[0] : s > ks[n - 1] ? ks[n - 1] : s
  let i = 0
  while (i < n - 2 && sc > ks[i + 1]) i++
  const u = (sc - ks[i]) / (ks[i + 1] - ks[i])
  // control points P0..P3 = keys i−1 .. i+2 → phantom-shifted indices i .. i+3
  const i0 = i, i1 = i + 1, i2 = i + 2, i3 = i + 3
  const t0 = 0, t1 = t0 + knot(p, i0, i1), t2 = t1 + knot(p, i1, i2), t3 = t2 + knot(p, i2, i3)
  const t = t1 + u * (t2 - t1)
  for (let c = 0; c < 3; c++) {
    const P0 = p[i0 * 3 + c], P1 = p[i1 * 3 + c], P2 = p[i2 * 3 + c], P3 = p[i3 * 3 + c]
    const A1 = ((t1 - t) * P0 + (t - t0) * P1) / (t1 - t0)
    const A2 = ((t2 - t) * P1 + (t - t1) * P2) / (t2 - t1)
    const A3 = ((t3 - t) * P2 + (t - t2) * P3) / (t3 - t2)
    const B1 = ((t2 - t) * A1 + (t - t0) * A2) / (t2 - t0)
    const B2 = ((t3 - t) * A2 + (t - t1) * A3) / (t3 - t1)
    const C = ((t2 - t) * B1 + (t - t1) * B2) / (t2 - t1)
    if (c === 0) out.yaw = C
    else if (c === 1) out.el = C
    else {
      // distMul is monotone per segment: no breathing between chapters (the 4.5 key would pull 3→4 to 1.04)
      const lo = Math.min(P1, P2) / DW, hi = Math.max(P1, P2) / DW, d = C / DW
      out.dist = d < lo ? lo : d > hi ? hi : d
    }
  }
  return out
}
