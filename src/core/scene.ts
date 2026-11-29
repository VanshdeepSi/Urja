// World-space constants shared by M2 (wall), M3 (camera / world / particles) and M4 (line / javelin).
// Units: 1 u ≈ 1 m of wall. y up, +z toward the cover camera. Tunables for arc framing live here (DESIGN.md §8).
// [desktop, phone] tuples are indexed with `lay(layout)`. Node-importable.
import type { Layout } from './store.ts'

export const lay = (l: Layout) => (l === 'phone' ? 1 : 0)

/** The wall: W × H, standing on y = BASE_Y, centred at T. Aspect .85 = the photos' aspect. */
export const WALL = { W: 2.55, H: 3.0, BASE_Y: 0, T: [0, 1.5, 0] as const, ASPECT: 0.85 } as const
/** Square prisms: depth = slat width = W / n. */
export const slatWidth = (n: number) => WALL.W / n
/** Backdrop plane z. */
export const BACKDROP_Z = -3.2

/** P0, the javelin tip in the VIJAY photo: wall uv (.60, .44 from top) → (.255, 1.68, depth/2 + .02). */
export const P0_UV = [0.6, 0.44] as const
export function p0(n: number, out: [number, number, number] = [0, 0, 0]): [number, number, number] {
  out[0] = (P0_UV[0] - 0.5) * WALL.W
  out[1] = WALL.BASE_Y + (1 - P0_UV[1]) * WALL.H
  out[2] = slatWidth(n) / 2 + 0.02
  return out
}
/** Wall uv (u from left, v from top) → world position on the frontal face. */
export function wallPoint(u: number, vTop: number, n: number, out: [number, number, number] = [0, 0, 0]) {
  out[0] = (u - 0.5) * WALL.W; out[1] = WALL.BASE_Y + (1 - vTop) * WALL.H; out[2] = slatWidth(n) / 2
  return out
}

export const CAMERA = { fov: [34, 42] as const, near: 0.1, far: 200 } as const

/** The Line (M4) — DESIGN.md §4.6. */
export const LINE = {
  samples: [1024, 768, 512] as const, // S by tier group: 3 / 1–2 / 0 (see quality TIERS.ribbon)
  circle: { r: [1.6, 1.45] as const, centre: [0, 0, 0.9] as const },
  court: { uPerM: 0.36, halfX: 1.8, halfZ: 2.34, mid: 0, baulk: 1.35, bonus: 1.71 },
  pitch: { uPerM: [0.2, 0.14] as const, edgeZ: 0.305, bowlX: 2.012, poppingInsetM: 1.22, poppingZ: 0.61, stump: 0.284 },
  // LD3: desktop re-tuned through M3's camera at 1440×900. Settled (yaw 7°, el 3°): launch ≈47.5°, ring x 241–350 in the
  // landing reserve (x 202–518), the 87.58 label (anchored at the ring's right edge) inside it, apex on-screen. The old
  // 32° / 51° / 22 put the ring's left edge at 176–201 px while the camera was still arriving or the mouse sat left
  // (yaw ≤ 5.9°); now ≥ 213 px over the whole left parallax, and the label stays valid up to yaw 7.6° (the mouse over
  // the wall). Phone unchanged (α 32°, az 62°, D 18, edge-pinned label).
  arc: { alphaDeg: [30, 32] as const, azDeg: [52.25, 62] as const, D: [24.5, 18] as const, arcFrac: 0.8, ringR: [1.0, 0.9] as const },
  lift: [0.15, 0.1, 0.6] as const, // uLift[k] for morphs 0→1, 1→2, 2→3
  width: { chalk: { u: 0.035, px: 1.6 }, arc: { u: 0.045, px: 2.2 } },
  launchGateDeg: [45, 58] as const, // desktop: the arc leaves the tip 45–58° up-left on screen
} as const

/** The Throw (M4) — DESIGN.md §4.7. */
export const THROW = { g: 9.81, h0: 1.8, drag: 0.93, record: 87.58, vMin: 12, vGain: 18.8, flickMin: 400, flickMax: 2800,
  angleDeg: 36, angleMinDeg: 16, angleMaxDeg: 56, javelinLen: 0.55, trail: 256, resetBand: 0.08 } as const

/** Particles (M3) — spawn box. Counts per tier live in quality.ts TIERS. */
export const SPAWN = { x: [-4.5, 4.5] as const, y: [0, 5] as const, z: [-3.5, 4] as const } as const
