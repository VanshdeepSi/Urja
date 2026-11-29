// QA only (__urja.m3.motes / __urja.m3.project): the ambient motes as the vertex shader (atmosphere.glsl.ts) places
// and weighs them this frame, mirrored on the CPU from the same attributes and uniforms. Lets a driver measure the
// near-lens motes' size, alpha and parallax, the wall-rect cap and the UDAAN beam mask without reading pixels.
// Not on any per-frame path (allocates freely).
import { store } from '../../core/store'
import { WALL } from '../../core/scene'
import { bus } from '../bus'
import { getPool, partU } from './emitter'
import { beamU } from './beams'

const BOX0 = [-4.5, 0, -3.5], SPAN = [9, 5, 7.5], NEAR0 = [-3.5, .6, 4.5]
const fract = (x: number) => x - Math.floor(x)
const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const mod = (x: number, y: number) => x - y * Math.floor(x / y)
function swirl(p: number[], t: number, ph: number) {
  return [
    (Math.sin(p[1] * 1.7 + t * .53 + ph * 6.283) + .5 * Math.sin(p[2] * 2.3 - t * .71 + ph * 2.1)) * .45,
    (Math.sin(p[2] * 1.3 + t * .41 + ph * 4.1) + .5 * Math.sin(p[0] * 2.1 + t * .37)) * .45,
    (Math.sin(p[0] * 1.5 - t * .47 + ph * 3.1) + .5 * Math.sin(p[1] * 2.7 + t * .61)) * .45,
  ]
}
function inRectSoft(x: number, y: number, r: { x: number; y: number; z: number; w: number }, f: number) {
  return sstep(r.x - f, r.x + f, x) * sstep(r.y - f, r.y + f, y) * (1 - sstep(r.z - f, r.z + f, x)) * (1 - sstep(r.w - f, r.w + f, y))
}
/** beamMask (beams.ts BEAM_GLSL) at q = fc / uRes.y */
function beamMask(qx: number, qy: number) {
  const U = beamU, SPREAD = .085, FALL = 2.2
  let s = 0
  for (let i = 0; i < 4; i++) {
    const L = U.uBeamL.value[i], w0 = U.uBeamW.value.getComponent(i), len = U.uBeamN.value.getComponent(i)
    const vx = qx - L.x, vy = qy - L.y, along = vx * L.z + vy * L.w, perp = vx * L.w - vy * L.z
    const w = SPREAD * Math.max(along, 0) + w0, x = perp / w
    s += U.uBeam.value.getComponent(i) * Math.exp(-x * x) * sstep(-.25 * w0, .35 * w0, along) *
      Math.exp(-Math.max(along, 0) * FALL) * (1 - sstep(.8 * len, len, along))
  }
  return Math.min(1, Math.max(0, s * 1.6))
}

/** World point → CSS px (top-left origin) through a column-major viewProj; null behind the eye. */
export function projectCss(m: ArrayLike<number>, x: number, y: number, z: number): [number, number] | null {
  const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13]
  const cw = m[3] * x + m[7] * y + m[11] * z + m[15]
  if (cw <= 1e-4) return null
  const dpr = bus.uDpr.value || 1, res = bus.uRes.value
  return [(cx / cw * .5 + .5) * res.x / dpr, (1 - (cy / cw * .5 + .5)) * res.y / dpr]
}

export interface MoteQA { i: number; near: boolean; world: number[]; css: number[]; px: number; alpha: number; inWall: number; mask: number }

/** Every ambient mote in front of the eye and on screen: world position, CSS px, point size (CSS px), final alpha. */
export function motes(): MoteQA[] {
  const P = getPool(), c = store.cam
  if (!P || !c.ready) return []
  const pos = P.aPos.array, vel = P.aVel.array, dat = P.aData.array
  const u = partU, A = u.uAmb.value, D = u.uDrift.value, sw = u.uSwirlT.value, swl = u.uSwirl.value, gust = u.uGust.value
  const dpr = bus.uDpr.value || 1, res = bus.uRes.value, maxPx = u.uMaxPx.value
  const fx = WALL.T[0] - c.pos[0], fy = WALL.T[1] - c.pos[1], fz = WALL.T[2] - c.pos[2], fl = Math.hypot(fx, fy, fz)
  const tanH = Math.tan(c.fov * Math.PI / 360), P11 = 1 / tanH // the rig's lens shift scales P11 by sy (≈ 1 ± 2%)
  const on = bus.uFlood.value * Math.min(1, Math.max(0, (beamU.uBeam.value.x + beamU.uBeam.value.y + beamU.uBeam.value.z + beamU.uBeam.value.w) / 4))
  const out: MoteQA[] = []
  for (let i = 0; i < P.A; i++) {
    const near = dat[i * 4 + 2] < -1.5, seed = dat[i * 4 + 3]
    const nz = Math.min(NEAR0[2], c.pos[2] - 2.1)
    const b0 = near ? [NEAR0[0], NEAR0[1], nz] : BOX0, span = near ? [7, 4, Math.max(c.pos[2] - 1.5 - nz, .6)] : SPAN
    const p0 = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], home = [0, 1, 2].map(k => b0[k] + p0[k] * span[k])
    const s = swirl(home, sw, vel[i * 3 + 1]), k2 = A.z * (1 + 1.6 * swl)
    const q = [0, 1, 2].map(k => p0[k] * span[k] + [D.x, D.y, D.z][k] * vel[i * 3] + s[k] * k2)
    q[0] += gust * .6 * Math.exp(-(home[2] * home[2] * .35 + (home[1] - 1.5) ** 2 * .12)) * (.6 + .8 * vel[i * 3 + 2])
    for (let k = 0; k < 3; k++) q[k] = mod(q[k], span[k])
    const p = [0, 1, 2].map(k => b0[k] + q[k])
    const ef = near ? [.8, .6, .3] : [.8, .6, .8]
    let a = A.w * Math.min(1, Math.max(0, Math.min(...[0, 1, 2].map(k => Math.min(q[k], span[k] - q[k]) / ef[k])))) *
      (.4 + .6 * fract(seed * 7.13))
    a *= .72 + .28 * Math.sin(sw * (1.1 + 1.7 * fract(seed * 2.9)) + seed * 40)
    if (near) a *= .3
    const size = A.y * (.55 + .9 * fract(seed * 3.7)) * (near ? 3 : 1)
    const dist = Math.max(((p[0] - c.pos[0]) * fx + (p[1] - c.pos[1]) * fy + (p[2] - c.pos[2]) * fz) / fl, .05)
    let px = size * P11 * res.y * .5 / dist
    if (near) px = maxPx * (.64 + .36 * sstep(0, 1, px / (2 * maxPx)))
    else { a *= 1 - .6 * sstep(.45, 1, px / maxPx); px = Math.min(px, maxPx); if (px < 1.5) { a *= px * px / 2.25; px = 1.5 } }
    const css = projectCss(c.viewProj, p[0], p[1], p[2])
    if (!css) continue
    const fcx = css[0] * dpr, fcy = res.y - css[1] * dpr
    if (fcx < 0 || fcy < 0 || fcx > res.x || fcy > res.y) continue
    a *= 1 - .65 * inRectSoft(fcx, fcy, bus.uTextRect.value, 24 * dpr)
    const inWall = inRectSoft(fcx, fcy, bus.uWallRect.value, 12 * dpr)
    a *= 1 - .65 * inWall
    const mask = beamMask(fcx / res.y, fcy / res.y)
    if (on > 0) a *= 1 + (.12 + .88 * mask - 1) * on
    const fd = bus.uFogDensity.value * dist, fog = Math.min(1, Math.max(0, 1 - Math.exp(-fd * fd)))
    out.push({ i, near, world: p, css, px: px / dpr, alpha: a * (1 - .7 * fog) * bus.uExposure.value, inWall, mask })
  }
  return out
}
