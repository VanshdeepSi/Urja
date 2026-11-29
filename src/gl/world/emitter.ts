// Particle pool + the 'physics'-phase emitter system (DESIGN.md §4.5). Runs after M2's wall ('emitter', order 20),
// so it reads this tick's store.wall.omega / turn.
//   Ambient: the first A slots, R2 (plastic-number) low-discrepancy positions in the unit box — any prefix is evenly
//   spread, so every tier's count looks intentional. Static attributes; their motion is uniform-driven. The last 10%
//   (NEAR_FRAC: 100 at tier 3, 45 at tier 1) are near-lens motes (aData.z = −2): the shader puts them in a box between
//   z 4.5 and 1.5 u short of the camera, ×3 the size at ×.3 the alpha — soft out-of-focus discs that give the depth
//   and the parallax the far motes cannot.
//   Emit: a ring of E slots. A slat sheds once |ω| > 2.5 rad/s at 60·clamp((|ω| − 2.5)/10) particles per second
//   from its leading edge (≤ 12 per frame for the whole wall), coloured from the outgoing face's thumbnail blended
//   35% toward the form tint; the form is the outgoing era's (dust · pigment · photons · charge). A slot is reused
//   only once its particle has died, so nothing ever pops. store.fx bursts (e.g. the javelin landing) spawn from
//   the same ring. Only the slots written this frame are uploaded (addUpdateRange).
//   Reduced motion: no emission, the particle clocks stop (ambient motes hold still) and live shed motes retire.
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, StaticDrawUsage, Vector3, Vector4 } from 'three'
import { store } from '../../core/store'
import { TIERS } from '../../core/quality'
import { assets, THUMB_W, THUMB_H } from '../../core/assets'
import { pal, PALETTES, hexToLinear } from '../../core/palette'
import { WALL, slatWidth } from '../../core/scene'
import { clamp, damp, srgbToLinear } from '../../core/math'
import { prismScale, PRISM_OVERLAP } from '../wall/physics'

/** Emitted forms by era index (0 AADI dust · 1 VIRASAT pigment · 2 UDAAN photons · 3 VIJAY charge). The motion
 *  constants are mirrored in atmosphere.glsl.ts. */
export const FORM_LIFE = [1.6, 2.2, 1.4, 1.5] as const
const TINT = [1, 2, 3, 4].map(i => hexToLinear(PALETTES[i].particle))
/** Ambient versions of the forms, blended by era: drift (u/s), curl (u), additive, size (u), alpha. */
const AMB = [
  { drift: [.035, -.06, .02], curl: .2, add: .35, size: .024, alpha: .5 },
  { drift: [.07, -.012, .018], curl: .34, add: .25, size: .034, alpha: .36 },
  { drift: [-.012, .15, 0], curl: .09, add: 1, size: .017, alpha: .8 },
  { drift: [-.11, .11, 0], curl: .22, add: .9, size: .019, alpha: .72 },
] as const

export const partU = {
  uPTime: { value: 0 }, //   emitted-particle clock (s)
  uSwirlT: { value: 0 }, //  ambient swirl clock (runs faster while the wall spins)
  uDrift: { value: new Vector3() }, // integrated ambient drift (u)
  uAmb: { value: new Vector4(.35, .024, .2, .5) }, // additive, size, curl, alpha
  uSwirl: { value: 0 }, //   0..1 from the wall's mean |ω|
  uGust: { value: 0 }, //    signed, from the wall's mean ω
  uMaxPx: { value: 28 },
}

const MAX_PER_FRAME = 12
/** Share of the ambient motes that drift near the lens (aData.z = −2, see atmosphere.glsl.ts). */
export const NEAR_FRAC = .1
/** damp time constant (s) of the ambient motes' brightening when the intro completes */
const INTRO_FADE = .5
const LIN = new Float32Array(256).map((_, i) => srgbToLinear(i / 255))

export interface Pool {
  A: number; E: number; N: number
  geo: BufferGeometry
  aPos: BufferAttribute; aVel: BufferAttribute; aData: BufferAttribute; aCol: BufferAttribute
  attrs: BufferAttribute[]; death: Float32Array; acc: Float32Array
  head: number; lo: number; hi: number
  time: number; swirlT: number; drift: Float64Array
  spin: number; gust: number; frame: number; spawned: number; reduced: boolean
  /** ambient alpha factor: .6 while the intro barcode resolves → 1, damped (−1 = not yet initialised) */
  introK: number
}
let pool: Pool | null = null
export const getPool = () => pool

// deterministic per-slot random (xorshift)
let rs = 0x9e3779b9
const rnd = () => { rs ^= rs << 13; rs ^= rs >>> 17; rs ^= rs << 5; return (rs >>> 0) / 4294967296 }

/** Build the pool for the boot tier's counts (fixed for the session, §6.2 quality.particles). */
export function createPool(): Pool {
  const spec = TIERS[store.quality.tier]
  const total = store.quality.particles || spec.ambient + spec.emit
  const E = Math.min(spec.emit, total), A = Math.max(0, total - E), N = A + E
  const nearFrom = A - Math.round(A * NEAR_FRAC) // a contiguous R2 window is as evenly spread as a prefix
  const pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), data = new Float32Array(N * 4), col = new Float32Array(N * 3)
  const g = 1.2207440846057596, a1 = 1 / g, a2 = 1 / (g * g), a3 = 1 / (g * g * g)
  for (let i = 0; i < A; i++) {
    pos[i * 3] = (.5 + a1 * (i + 1)) % 1; pos[i * 3 + 1] = (.5 + a2 * (i + 1)) % 1; pos[i * 3 + 2] = (.5 + a3 * (i + 1)) % 1
    vel[i * 3] = .6 + .8 * rnd(); vel[i * 3 + 1] = rnd(); vel[i * 3 + 2] = rnd()
    data[i * 4] = 0; data[i * 4 + 1] = 0; data[i * 4 + 2] = i >= nearFrom ? -2 : -1; data[i * 4 + 3] = rnd()
  }
  for (let j = 0; j < E; j++) {
    const i = A + j
    data[i * 4] = -1e4; data[i * 4 + 1] = 0; data[i * 4 + 2] = 0; data[i * 4 + 3] = rnd()
  }
  const geo = new BufferGeometry()
  const mk = (arr: Float32Array, size: number) => {
    const at = new BufferAttribute(arr, size)
    at.setUsage(E > 0 ? DynamicDrawUsage : StaticDrawUsage)
    return at
  }
  const aPos = mk(pos, 3), aVel = mk(vel, 3), aData = mk(data, 4), aCol = mk(col, 3)
  geo.setAttribute('position', aPos); geo.setAttribute('aVel', aVel); geo.setAttribute('aData', aData); geo.setAttribute('aColor', aCol)
  pool = { A, E, N, geo, aPos, aVel, aData, aCol, attrs: [aPos, aVel, aData, aCol], death: new Float32Array(E), acc: new Float32Array(32),
    head: 0, lo: -1, hi: -1, time: 0, swirlT: 0, drift: new Float64Array(3), spin: 0, gust: 0, frame: 0, spawned: 0,
    reduced: false, introK: -1 }
  return pool
}
export function releasePool(p: Pool) { if (pool === p) pool = null; p.geo.dispose() }

/** Claim the next ring slot, or −1 when the oldest particle is still alive (the budget is spent: skip, never pop). */
function claim(P: Pool): number {
  if (P.E === 0) return -1
  const j = P.head
  if (P.death[j] > P.time) return -1
  P.head = (j + 1) % P.E
  if (P.lo < 0) { P.lo = P.hi = j } else { if (j < P.lo) P.lo = j; if (j > P.hi) P.hi = j }
  P.spawned++
  return j
}
function write(P: Pool, j: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, kind: number,
  r: number, g: number, b: number) {
  const i = P.A + j, life = FORM_LIFE[kind] * (.65 + .35 * rnd())
  const pos = P.aPos.array as Float32Array, vel = P.aVel.array as Float32Array
  const data = P.aData.array as Float32Array, col = P.aCol.array as Float32Array
  pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z
  vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz
  data[i * 4] = P.time; data[i * 4 + 1] = life; data[i * 4 + 2] = kind; data[i * 4 + 3] = rnd()
  col[i * 3] = r; col[i * 3 + 1] = g; col[i * 3 + 2] = b
  P.death[j] = P.time + life
}

const rgb = new Float32Array(3)
function thumbColor(k: number, u: number, vTop: number) {
  const th = assets.thumbs[k], t = TINT[k]
  if (!th) { rgb[0] = t[0]; rgb[1] = t[1]; rgb[2] = t[2]; return }
  const x = Math.min(THUMB_W - 1, Math.max(0, (u * THUMB_W) | 0)), y = Math.min(THUMB_H - 1, Math.max(0, (vTop * THUMB_H) | 0))
  const o = (y * THUMB_W + x) * 4
  rgb[0] = LIN[th[o]] * .65 + t[0] * .35; rgb[1] = LIN[th[o + 1]] * .65 + t[1] * .35; rgb[2] = LIN[th[o + 2]] * .65 + t[2] * .35
}

/** Shed one particle from slat i's leading edge. */
function shed(P: Pool, i: number, n: number, om: number): boolean {
  const j = claim(P)
  if (j < 0) return false
  // M2's prism (wall.glsl, physics.prismCorners): the unit square scaled by w·PRISM_OVERLAP·max(|c|, |s|), rotated by θ,
  // pushed forward by .5·w·|sin 2θ|
  const turn = store.wall.turn[i], th = -(Math.PI / 2) * (turn - 1), c = Math.cos(th), s = Math.sin(th)
  const sw = slatWidth(n), h = (sw / 2) * PRISM_OVERLAP * prismScale(th), push = .5 * sw * Math.abs(Math.sin(2 * th))
  // the leading corner: front-most among the corners swinging toward the camera
  let best = -1e9, bx = 0, bz = 0, bvx = 0, bvz = 0
  for (let q = 0; q < 4; q++) {
    const lx = q & 1 ? h : -h, lz = q & 2 ? h : -h
    const x = c * lx + s * lz, z = -s * lx + c * lz + push
    const vx = (-s * lx + c * lz) * om, vz = (-c * lx - s * lz) * om
    const score = z + (vz > 0 ? h : -h)
    if (score > best) { best = score; bx = x; bz = z; bvx = vx; bvz = vz }
  }
  const fwd = om < 0 // θ falling = progress rising (1 → 4)
  const kOut = clamp(fwd ? Math.floor(turn + 1e-3) : Math.ceil(turn - 1e-3), 1, 4) - 1
  const yf = rnd(), u = (i + .5) / n
  thumbColor(kOut, u, 1 - yf)
  const xi = (u - .5) * WALL.W
  // thrown off along the edge's own motion (tangential), harder the faster it spins, plus a forward kick and a
  // little outward bias so the spray clears the wall's silhouette instead of hanging over the photo
  const tl = Math.hypot(bvx, bvz) || 1, sp = (.55 + .65 * rnd()) * clamp(Math.abs(om) / 8, .6, 1.6)
  const out = Math.sign(xi + bx) || 1
  let vx = (bvx / tl) * sp + out * .18 * rnd() + (rnd() - .5) * .25
  let vy = (rnd() - .35) * .6
  let vz = Math.max(0, bvz / tl) * sp * .7 + .25 + rnd() * .3
  const vl = Math.hypot(vx, vy, vz)
  if (vl > 2.2) { const k = 2.2 / vl; vx *= k; vy *= k; vz *= k }
  const ol = Math.hypot(bx, bz - push) || 1 // start just outside the corner, along its outward diagonal
  write(P, j, xi + bx + bx / ol * .02, WALL.BASE_Y + yf * WALL.H, bz + (bz - push) / ol * .02 + .01, vx, vy, vz, kOut,
    rgb[0], rgb[1], rgb[2])
  return true
}

function burst(P: Pool, x: number, y: number, z: number, count: number, kind: number) {
  const t = TINT[kind]
  for (let k = 0; k < count; k++) {
    const j = claim(P)
    if (j < 0) return
    const a = rnd() * Math.PI * 2, sp = .5 + rnd() * 1.1, up = .35 + rnd() * .9
    const v = .85 + .3 * rnd()
    write(P, j, x + (rnd() - .5) * .06, y + rnd() * .03, z + (rnd() - .5) * .06,
      Math.cos(a) * sp, up, Math.sin(a) * sp, kind, t[0] * v, t[1] * v, t[2] * v)
  }
}

function flush(P: Pool) {
  if (P.lo < 0) return
  const lo = P.A + P.lo, cnt = P.hi - P.lo + 1
  for (let k = 0; k < 4; k++) {
    const at = P.attrs[k]
    at.addUpdateRange(lo * at.itemSize, cnt * at.itemSize)
    at.needsUpdate = true
  }
  P.lo = P.hi = -1
}

/** End every live emitted particle (life → −1) with one upload. */
function retire(P: Pool) {
  const data = P.aData.array as Float32Array
  for (let j = 0; j < P.E; j++) {
    if (P.death[j] <= P.time) continue
    data[(P.A + j) * 4 + 1] = -1
    P.death[j] = 0
    if (P.lo < 0) { P.lo = P.hi = j } else { if (j < P.lo) P.lo = j; if (j > P.hi) P.hi = j }
  }
}

/** 'physics' phase, after the wall. */
export function emitterSystem(_t: number, dt: number) {
  const P = pool
  const w = store.wall, reduced = store.flags.reduced, fx = store.fx.burst
  if (!P) { for (let k = 0; k < 8; k++) fx[k * 5 + 3] = 0; return } // consume bursts even without a pool
  const n = Math.min(w.n, w.omega.length)
  if (reduced && !P.reduced) retire(P) // reduced motion switched on: shed motes go, they never hang frozen mid-air
  P.reduced = reduced
  let sum = 0
  for (let i = 0; i < n; i++) sum += w.omega[i]
  P.spin = damp(P.spin, reduced ? 0 : w.spin, .25, dt)
  P.gust = damp(P.gust, reduced ? 0 : clamp(sum / Math.max(1, n) / 8, -1, 1), .35, dt)
  // ambient form, blended by era (the cover uses the AADI dust)
  const e = clamp(pal.era, 1, 4)
  let add = 0, size = 0, curl = 0, alpha = 0, dx = 0, dy = 0, dz = 0
  for (let k = 0; k < 4; k++) {
    const wk = Math.max(0, 1 - Math.abs(e - (k + 1)))
    if (wk <= 0) continue
    const f = AMB[k]
    add += f.add * wk; size += f.size * wk; curl += f.curl * wk; alpha += f.alpha * wk
    dx += f.drift[0] * wk; dy += f.drift[1] * wk; dz += f.drift[2] * wk
  }
  if (!reduced) {
    const sw = clamp(P.spin / 6, 0, 1)
    P.time += dt
    P.swirlT += dt * (1 + 1.2 * sw)
    const boost = 1 + 2.5 * sw
    P.drift[0] += dx * dt * boost; P.drift[1] += dy * dt * boost; P.drift[2] += dz * dt * boost
  }
  // the motes stay quieter while the intro barcode resolves, then brighten with the reveal (95% in 1.5 s, never in
  // one frame: introDone is a one-way latch M2 sets as the intro wall comes to rest)
  const introT = store.wall.introDone ? 1 : .6
  P.introK = P.introK < 0 ? introT : damp(P.introK, introT, INTRO_FADE, dt)
  if (Math.abs(P.introK - introT) < 1e-4) P.introK = introT
  const u = partU
  u.uPTime.value = P.time; u.uSwirlT.value = P.swirlT
  u.uDrift.value.set(P.drift[0], P.drift[1], P.drift[2])
  u.uAmb.value.set(add, size, curl, alpha * P.introK)
  u.uSwirl.value = clamp(P.spin / 6, 0, 1)
  u.uGust.value = P.gust
  u.uMaxPx.value = (store.quality.tier >= 3 ? 28 : 18) * Math.max(1, store.quality.dpr)
  // bursts: consume every pending entry (writers: [x, y, z, count, kind] at head, then bump head)
  for (let k = 0; k < 8; k++) {
    const o = k * 5, cnt = fx[o + 3]
    if (cnt <= 0) continue
    fx[o + 3] = 0
    if (!reduced) burst(P, fx[o], fx[o + 1], fx[o + 2], Math.min(64, cnt | 0), clamp(fx[o + 4] | 0, 0, 3))
  }
  if (!reduced && P.E > 0) {
    if (P.acc.length < n) P.acc = new Float32Array(n)
    let budget = MAX_PER_FRAME
    const start = (P.frame++ * 7) % n // rotate the scan so a capped budget is shared fairly along the wall
    for (let q = 0; q < n; q++) {
      const i = (start + q) % n, om = w.omega[i], a = Math.abs(om)
      if (a <= 2.5) { P.acc[i] = 0; continue }
      P.acc[i] = Math.min(2, P.acc[i] + 60 * clamp((a - 2.5) / 10, 0, 1) * dt)
      while (P.acc[i] >= 1 && budget > 0) {
        P.acc[i] -= 1
        if (!shed(P, i, n, om)) { budget = 0; break }
        budget--
      }
    }
  }
  flush(P)
}
