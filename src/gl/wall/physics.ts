// Wall + strip physics (DESIGN.md §4.1–4.2). Pure, allocation-free per step, Node-importable (tests import
// it with the .ts extension), shared by the 3D Wall and the CSS fallback wall (which runs its own instance, n = 16 / 12).
//
//   θ̈ = 196(T−θ) − 21θ̇ + 60(θ[i−1]+θ[i+1]−2θ) − 10(1−fan)·sin4θ          ends mirror (θ[−1] = θ[0], θ[n] = θ[n−1])
//   β̈ = −144β − 12β̇ + τ_i,  |β| ≤ 14°                                      brush / tap / shimmer tilt (BRUSH spring)
//   T_i = −(π/2)(waveTarget(s, x_i, origin, 1) − 1) + (π/2)(1 − smootherstep(clamp((tIntro − |x_i − .45|)/.7)))
//   x_i = (i + .5)/n.   θ = 0 shows AADI (+z), −π/2 VIRASAT (+x), −π UDAAN (−z), −3π/2 VIJAY (−x). Rendered angle = θ + β.
//
// Integration: semi-implicit Euler at 120 Hz (dt split into ≤ 1/120 s substeps, capped at 8), Jacobi coupling.
// Strips: 24 STRIP springs toward waveTarget(min(s, 4), x_j, 1, 0) — the wave M1's AADI title letters flip on over
// s 0–1 (store.wall.strip). Not drawn since LD2 removed the backdrop numerals.
// Prism shape (shared by the shader, the CSS wall and the tests): prismScale below.
import { waveTarget, waveDist, sweepTarget, smootherstep, SWEEP } from '../../core/wave.ts'
import { SPRING, TURN_COUPLING, TURN_DETENT, TIMED, INPUT } from '../../core/motion.ts'

export const HALF_PI = Math.PI / 2
const DEG = Math.PI / 180
export const PHYS_HZ = 120, MAX_SUB = 8

/**
 * Prism size (side ÷ slat width) at angle th: cos of the offset from the nearest face, max(|cos th|, |sin th|).
 * The vertex shader (wall.glsl.ts) and the CSS wall use the same rule; the shader adds PRISM_OVERLAP.
 * Why not DESIGN.md's footprint shrink 1/(|cos|+|sin|): that keeps every prism inside its own cell, but two neighbours
 * at the same angle δ then stand (cos δ − 1/(cos δ+sin δ))·W apart, a straight channel through the wall (5% of a slat
 * at 3°, 16% at 20°), and the dark world shows through it whenever the camera looks along it (|φ| < 2|δ|): the settle
 * tail, shimmer, brush, ripple, intro and fan. At size cos δ neighbours at the same angle share their side plane (no
 * channel, no overlap). Both rules agree at 0° and 45°; in a turning band, neighbours at different angles overlap at
 * most ≈ .075 W, always where their side corners meet at the bottom of the V-groove between them, which the groove's
 * own faces hide (tests/wall.test.ts casts the rays).
 */
export const prismScale = (th: number) => Math.max(Math.abs(Math.cos(th)), Math.abs(Math.sin(th)))
/** Seam overlap of the 3D prisms (+0.6%): closes sub-pixel cracks between neighbours that share an edge. */
export const PRISM_OVERLAP = 1.006

/** Corners (x, z; × slat width, wall centre at x 0) of 3D prism i of n at angle a, with the shader's size and lift:
 *  FL FR BR BL of the unrotated box (face f is the edge from corner f to corner f + 1) → out[o … o + 7]. */
export function prismCorners(a: number, i: number, n: number, out: Float64Array, o = 0) {
  const c = Math.cos(a), s = Math.sin(a), h = 0.5 * PRISM_OVERLAP * prismScale(a), lift = 0.5 * Math.abs(Math.sin(2 * a))
  const x0 = i + 0.5 - n / 2
  for (let j = 0; j < 4; j++) {
    const lx = j === 0 || j === 3 ? -h : h, lz = j < 2 ? h : -h
    out[o + 2 * j] = x0 + c * lx + s * lz
    out[o + 2 * j + 1] = -s * lx + c * lz + lift
  }
}

const PQ = new Float64Array(16)
let ct0 = 0, ct1 = 1, cax = 0, caz = 0, cdx = 0, cdz = 0
/** Cyrus–Beck: keep the part of the current segment inside nx·x + nz·z ≤ d. False once it is empty. */
function clip(nx: number, nz: number, d: number): boolean {
  const f0 = nx * cax + nz * caz - d, df = nx * cdx + nz * cdz
  if (Math.abs(df) < 1e-12) return f0 <= 0
  const t = -f0 / df
  if (df < 0) { if (t > ct0) ct0 = t } else if (t < ct1) ct1 = t
  return ct0 <= ct1
}
/** Length of the front part of face f of prism P (corners at PQ[0…7]) that prism Q (PQ[8…15]) does not hide, seen
 *  along the view direction (shear sh = Vx/Vz). Q's hidden region is convex (Q swept away from the viewer), so the
 *  face (from the corner it shares with its main face, a, toward the back, b) meets it in one interval [t0, t1]. */
function exposedPrefix(a: number, b: number, sh: number): number {
  const axw = PQ[2 * a], azw = PQ[2 * a + 1], bxw = PQ[2 * b], bzw = PQ[2 * b + 1]
  const len = Math.hypot(bxw - axw, bzw - azw)
  cax = axw - azw * sh; caz = azw; cdx = bxw - bzw * sh - cax; cdz = bzw - caz
  ct0 = 0; ct1 = 1
  let xmin = Infinity, xmax = -Infinity
  for (let j = 0; j < 4; j++) { const x = PQ[8 + 2 * j] - PQ[9 + 2 * j] * sh; if (x < xmin) xmin = x; if (x > xmax) xmax = x }
  if (!clip(-1, 0, -xmin) || !clip(1, 0, xmax)) return len
  for (let j = 0; j < 4; j++) { // below every edge of Q that faces the viewer (outward normal (−dz, dx), clockwise)
    const px = PQ[8 + 2 * j] - PQ[9 + 2 * j] * sh, pz = PQ[9 + 2 * j], m = (j + 1) & 3
    const qx = PQ[8 + 2 * m] - PQ[9 + 2 * m] * sh, qz = PQ[9 + 2 * m], nx = -(qz - pz), nz = qx - px
    if (nz > 1e-12 && !clip(nx, nz, nx * px + nz * pz)) return len
  }
  return ct0 * len
}

/**
 * How much of every slat's left and right side face is exposed (× slat width, 0…its side): the front part of the
 * face — from the corner it shares with its main face toward the back — that the neighbour on that side does not
 * hide from the camera (camera position in the wall's object space, × slat width; omit it for a frontal view). The
 * wall's two outer faces get the full side. Neighbours at the same small angle δ expose only a riser |sin δ| long,
 * however squarely the camera faces it; a turning band exposes the incoming face. The shader multiplies this by the
 * face's facing and px per unit: under ~2.5 px a side face is a sliver and takes its main face's edge colour (no
 * coloured or dark seam lines). ang = rendered angles (θ + β); out = [left₀, right₀, left₁, right₁, …].
 */
export function sideExposure(ang: ArrayLike<number>, n: number, out: Float32Array, camX = 0, camZ = Infinity) {
  for (let i = 0; i < n; i++) {
    const a = ang[i], M = ((Math.round(-a / HALF_PI) % 4) + 4) % 4, side = PRISM_OVERLAP * prismScale(a)
    prismCorners(a, i, n, PQ, 0)
    // left face M+3: from corner M (shared with the main face) to corner M+3; right face M+1: corner M+1 to M+2
    if (i > 0) {
      prismCorners(ang[i - 1], i - 1, n, PQ, 8)
      const xs = i - n / 2, sh = camZ === Infinity ? 0 : (camX - xs) / Math.max(1, camZ - 0.5)
      out[2 * i] = Math.min(side, exposedPrefix(M, (M + 3) & 3, sh))
    } else out[2 * i] = side
    if (i < n - 1) {
      prismCorners(ang[i + 1], i + 1, n, PQ, 8)
      const xs = i + 1 - n / 2, sh = camZ === Infinity ? 0 : (camX - xs) / Math.max(1, camZ - 0.5)
      out[2 * i + 1] = Math.min(side, exposedPrefix((M + 1) & 3, (M + 2) & 3, sh))
    } else out[2 * i + 1] = side
  }
}

/** Intro flip-in: from the wrestlers (x .45) outward; every slat's target is home by INTRO.end seconds. */
export const INTRO = { centre: 0.45, spread: 0.7, end: 0.55 + 0.7 } as const

/**
 * Brush tilt. τ_i = gain·vu·exp(−(x_i − u)²/.0128), vu = pointer speed in wall widths per second.
 * DESIGN.md writes .0016·vx with vx in px/s, which peaks below 0.4° on a 459 px wall (the response to a sweep is
 * ≈ .0091·gain_u rad whatever the speed, because a faster sweep pushes harder for less time). The gain is retuned
 * so that a brisk sweep twists the slats ≈ 5° (a sliver of the next era catches the light) and a slow hover ≈ 1–2°.
 */
export const BRUSH = { gain: 9.5, width2: 0.0128, maxBeta: INPUT.brushMaxDeg * DEG } as const
/** Tap ripple: an 8° β kick that travels outward at 3 slats per 40 ms. */
export const RIPPLE = { deg: TIMED.rippleDeg, slatsPerSecond: TIMED.rippleSlats / TIMED.rippleStep } as const
/** Peak of a unit-velocity kick on the BRUSH spring (x(t) = v0/ω_d·e^(−ζωt)·sin ω_d t). Used to size the ripple kick. */
const KICK_PEAK = (() => {
  const { w, z } = SPRING.BRUSH, wd = w * Math.sqrt(1 - z * z), tp = Math.atan2(wd, z * w) / wd
  return Math.exp(-z * w * tp) * Math.sin(wd * tp) / wd
})()

export interface WallSim {
  n: number
  /** θ (rad), θ̇ (rad/s), last net acceleration (rad/s²) */
  th: Float64Array; om: Float64Array; acc: Float64Array
  /** target T_i and its wave-only part (no intro offset) */
  tgt: Float64Array; wave: Float64Array
  /** β (rad), β̇, external torque τ_i for this frame */
  be: Float64Array; bv: Float64Array; tau: Float64Array
  /** intro reveal 0..1 (latched once a slat has flipped home) */
  reveal: Float64Array
  /** pending ripple kick per slat: arrival time (Infinity = none) and signed kick velocity */
  kickAt: Float64Array; kickV: Float64Array
  moving: boolean
  maxOmega: number
}

export function createWallSim(n: number): WallSim {
  const f = () => new Float64Array(n)
  const w: WallSim = {
    n, th: f(), om: f(), acc: f(), tgt: f(), wave: f(), be: f(), bv: f(), tau: f(), reveal: f(),
    kickAt: new Float64Array(n).fill(Infinity), kickV: f(), moving: true, maxOmega: 0,
  }
  w.th.fill(HALF_PI) // the barcode: every slat a quarter turn out (unrevealed: dark prism body + lit bevels) until the intro
  return w
}

/** Start from published progress values (turn = 1 − θ/(π/2)), resampled to this sim's slat count. */
export function seedFromTurn(w: WallSim, turn: ArrayLike<number>, srcN: number) {
  for (let i = 0; i < w.n; i++) {
    const j = Math.min(srcN - 1, Math.floor(((i + 0.5) / w.n) * srcN))
    w.th[i] = -HALF_PI * (turn[j] - 1)
    w.om[i] = 0
    w.reveal[i] = 1
  }
}

/** Intro offset at x for intro time tIntro (s): π/2 before the slat's turn, 0 once home. */
export function introOffset(x: number, tIntro: number): number {
  if (tIntro >= INTRO.end) return 0
  const u = (tIntro - Math.abs(x - INTRO.centre)) / INTRO.spread
  return HALF_PI * (1 - smootherstep(u < 0 ? 0 : u > 1 ? 1 : u))
}

/** T_i for stage position s, wave origin (0..1) and intro time. */
export function setTargets(w: WallSim, s: number, origin: number, tIntro: number) {
  const n = w.n
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) / n
    const wave = -HALF_PI * (waveTarget(s, x, origin, 1) - 1)
    w.wave[i] = wave
    w.tgt[i] = wave + introOffset(x, tIntro)
  }
}

// ---- the wall's stage input: speed limit, multi-chapter sweeps, hand-overs (X2) ------------------------------------
/**
 * What drives the targets each frame (the 3D and CSS walls run it through driver.ts; tests run it directly):
 * - s, the wall's stage input, follows the stage position at most SWEEP.vmax chapters per second (sim time). Anything
 *   slower (a scrub, a single-step snap) is followed exactly; a flick or a jump faster than the prisms can turn is
 *   followed at that speed, so the wave never outruns the springs.
 * - The per-chapter wave (waveTarget) normally; while a snap jumps two chapters or more (rest → target, chapters 1–4),
 *   one sweep (wave.ts sweepTarget). A finished sweep holds while the page rests on its end until the wall arrives.
 * - Hand-overs. Entering or extending a sweep mid-flight (a flick's release, a retarget, a key during a snap) RATCHETS:
 *   every target holds where it is until the sweep's front reaches it, then follows it, so no slat ever turns back.
 *   Any other change (an interruption: a drag, a scroll, a shorter retarget, leaving the fan) BLENDS from the latched
 *   targets to the new ones over SWEEP.blendS on smootherstep.
 */
export interface WaveDrive {
  /** the wall's stage input (slew-limited); NaN until the first frame */
  s: number
  /** the sweep in force: chapters lo < hi and direction (+1 forward, −1 back); dir 0 = the per-chapter wave */
  lo: number; hi: number; dir: number
  /** hand-over in progress: 0 none, 1 ratchet, 2 blend (progress b 0 → 1); lat = targets latched at the change */
  hold: number; b: number; lat: Float64Array
  /** progress targets (1 AADI … 4 VIJAY, 4.5 fan) */
  p: Float64Array
}
export function createWaveDrive(n: number): WaveDrive {
  return { s: NaN, lo: 0, hi: 0, dir: 0, hold: 0, b: 1, lat: new Float64Array(n), p: new Float64Array(n) }
}
/** The stage the wall reads this frame. target = the rest a snap heads for (NaN unless snapping); idle = at rest;
 *  vmax = the input's speed limit in chapters/s (default SWEEP.vmax, while a snap carries the stage; SWEEP.vmaxFree
 *  otherwise). */
export interface WaveIn { s: number; origin: number; rest: number; target: number; idle: boolean; vmax?: number }

/** T_i for this frame (writes w.wave / w.tgt like setTargets). dt = frame seconds (sim time). Allocation-free. */
export function driveWave(w: WallSim, d: WaveDrive, inp: WaveIn, tIntro: number, dt: number) {
  const n = w.n, origin = inp.origin, first = d.s !== d.s
  if (first) { d.s = inp.s; d.dir = 0; d.hold = 0 }
  else { const lim = (inp.vmax ?? SWEEP.vmax) * Math.max(0, dt), ds = inp.s - d.s; d.s += ds > lim ? lim : ds < -lim ? -lim : ds }
  const sw = d.s
  // the sweep this frame calls for
  let lo = 0, hi = 0, dir = 0
  if (inp.target === inp.target) {
    const a = Math.min(4, Math.max(1, inp.rest)), b = Math.min(4, Math.max(1, inp.target))
    if (Math.abs(b - a) >= 2 - 1e-9) { lo = Math.min(a, b); hi = Math.max(a, b); dir = b > a ? 1 : -1 }
  } else if (d.dir !== 0 && inp.idle) {
    const end = d.dir > 0 ? d.hi : d.lo
    if (Math.abs(Math.min(4, Math.max(1, inp.rest)) - end) < 1e-9 && Math.abs(sw - end) > 1e-4) { lo = d.lo; hi = d.hi; dir = d.dir }
  }
  if (!first && (dir !== d.dir || lo !== d.lo || hi !== d.hi)) {
    d.lat.set(d.p)
    let ratchet = dir !== 0
    for (let i = 0; ratchet && i < n; i++) if (d.lat[i] < lo - 1e-6 || d.lat[i] > hi + 1e-6) ratchet = false
    d.hold = ratchet ? 1 : 2; d.b = 0
  }
  d.lo = lo; d.hi = hi; d.dir = dir
  if (d.hold === 2) d.b = Math.min(1, d.b + Math.max(0, dt) / SWEEP.blendS)
  const G = dir ? (sw - lo) / (hi - lo) : 0, fan = sw > 4 && hi >= 4, kb = smootherstep(d.b)
  let held = false
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) / n
    let p = dir === 0 || fan ? waveTarget(sw, x, origin, 1) : sweepTarget(G, waveDist(x, origin), lo, hi)
    if (d.hold === 1) {
      const l = d.lat[i]
      if (dir > 0 ? l > p : l < p) { p = l; held = true } // not reached by the front yet: hold, never back
    } else if (d.hold === 2) p = d.lat[i] + (p - d.lat[i]) * kb
    d.p[i] = p
    const wave = -HALF_PI * (p - 1)
    w.wave[i] = wave
    w.tgt[i] = wave + introOffset(x, tIntro)
  }
  if ((d.hold === 1 && !held) || (d.hold === 2 && d.b >= 1)) d.hold = 0
}

/** τ_i from a pointer sweep: u = wall u of the pointer, vu = its speed in wall widths / s. Adds into w.tau. */
export function addBrush(w: WallSim, u: number, vu: number, gain: number = BRUSH.gain) {
  if (!vu) return
  const n = w.n, k = gain * vu, inv = 1 / BRUSH.width2
  for (let i = 0; i < n; i++) {
    const d = (i + 0.5) / n - u
    const g = Math.exp(-d * d * inv)
    if (g > 1e-4) w.tau[i] += k * g
  }
}

/** Schedule a tap ripple at wall u (time t): each slat gets an outward β kick when the front reaches it. */
export function tapRipple(w: WallSim, t: number, u: number, deg: number = RIPPLE.deg) {
  const n = w.n, c = u * n - 0.5, v0 = (deg * DEG) / KICK_PEAK
  for (let i = 0; i < n; i++) {
    const d = i - c, ad = Math.abs(d)
    w.kickAt[i] = t + ad / RIPPLE.slatsPerSecond
    // outward: slats right of the tap twist their front to the right (β > 0), left ones to the left; the slat under
    // the finger is pressed straight in (no twist) and its immediate neighbours get a softer push
    w.kickV[i] = Math.sign(d) * v0 * Math.min(1, ad / 1.5)
  }
}

/** Apply the ripple kicks that have arrived by time t; returns true while some are still on their way. */
function kicks(w: WallSim, t: number) {
  let pending = false
  for (let i = 0; i < w.n; i++) {
    const at = w.kickAt[i]
    if (at === Infinity) continue
    if (at <= t) { w.bv[i] += w.kickV[i]; w.kickAt[i] = Infinity } else pending = true
  }
  return pending
}

/**
 * One frame of wall physics. fan ∈ [0,1] relaxes the detent in the exit; t = clock (s) at the END of this step, for
 * ripple arrivals (each kick lands on its own 1/120 s substep, so the wavefront is smooth at any frame rate).
 * τ (w.tau) must be filled for this frame (it is cleared here after use).
 */
export function stepWall(w: WallSim, dt: number, fan: number, t: number) {
  const n = w.n, th = w.th, om = w.om, acc = w.acc, tg = w.tgt, be = w.be, bv = w.bv, tau = w.tau
  const K = SPRING.TURN.k, C = SPRING.TURN.c, KC = TURN_COUPLING, KD = TURN_DETENT * (1 - (fan < 0 ? 0 : fan > 1 ? 1 : fan))
  const KB = SPRING.BRUSH.k, CB = SPRING.BRUSH.c, BMAX = BRUSH.maxBeta
  let pending = kicks(w, t - Math.max(0, dt))
  if (dt > 0) {
    const steps = Math.min(MAX_SUB, Math.max(1, Math.ceil(dt * PHYS_HZ - 1e-6))), h = dt / steps
    for (let k = 0; k < steps; k++) {
      if (pending) pending = kicks(w, t - dt + (k + 1) * h)
      for (let i = 0; i < n; i++) {
        const l = th[i > 0 ? i - 1 : 0], r = th[i < n - 1 ? i + 1 : n - 1], x = th[i]
        acc[i] = K * (tg[i] - x) - C * om[i] + KC * (l + r - 2 * x) - KD * Math.sin(4 * x)
      }
      for (let i = 0; i < n; i++) {
        om[i] += acc[i] * h; th[i] += om[i] * h
        bv[i] += (-KB * be[i] - CB * bv[i] + tau[i]) * h
        let b = be[i] + bv[i] * h
        if (b > BMAX) { b = BMAX; if (bv[i] > 0) bv[i] = 0 } else if (b < -BMAX) { b = -BMAX; if (bv[i] < 0) bv[i] = 0 }
        be[i] = b
      }
    }
  }
  let maxOm = 0, maxAcc = 0, maxB = 0, maxBv = 0
  for (let i = 0; i < n; i++) {
    const a = Math.abs(om[i]), c = Math.abs(acc[i]), b = Math.abs(be[i]), bvv = Math.abs(bv[i])
    if (a > maxOm) maxOm = a
    if (c > maxAcc) maxAcc = c
    if (b > maxB) maxB = b
    if (bvv > maxBv) maxBv = bvv
    tau[i] = 0
  }
  w.maxOmega = maxOm
  w.moving = pending || maxOm > 4e-3 || maxAcc > 2e-2 || maxB > 1e-4 || maxBv > 2e-3
  if (!w.moving) {
    // Exact rest at a chapter: when every target is the same quarter turn, θ = T for all slats is the exact
    // equilibrium (no coupling or detent force), so snapping all of them together perturbs nothing and the frontal
    // face is exactly frontal (pixel-faithful). At a non-integer rest the system just keeps converging.
    const t0 = tg[0], q = t0 / HALF_PI
    let uniform = Math.abs(q - Math.round(q)) < 1e-9
    for (let i = 1; i < n && uniform; i++) if (tg[i] !== t0) uniform = false
    if (uniform) for (let i = 0; i < n; i++) { th[i] = t0; om[i] = 0 }
    for (let i = 0; i < n; i++) { be[i] = 0; bv[i] = 0 }
  }
}

/** Intro reveal (DESIGN.md §4.1: smoothstep(.55, .95, 1 − |θ|/(π/2)) on the intro part of θ), latched per slat. */
export function updateReveal(w: WallSim, done: boolean) {
  const n = w.n
  for (let i = 0; i < n; i++) {
    if (w.reveal[i] >= 1) continue
    if (done) { w.reveal[i] = 1; continue }
    let d = (w.th[i] - w.wave[i]) / HALF_PI
    d = d < 0 ? 0 : d > 1 ? 1 : d
    const x = Math.min(1, Math.max(0, (1 - d - 0.55) / 0.4)), r = x * x * (3 - 2 * x)
    if (r > w.reveal[i]) w.reveal[i] = r > 0.999 ? 1 : r
  }
}

/** Published wall state (store.wall shape). */
export interface WallOut {
  n: number; turn: Float32Array; omega: Float32Array; turnMean: number; spin: number; moving: boolean
}
/** turn[i] = 1 − θ_i/(π/2), omega = θ̇, turnMean, spin = mean |θ̇|, moving. */
export function publishWall(w: WallSim, out: WallOut) {
  const n = w.n
  let sum = 0, spin = 0
  for (let i = 0; i < n; i++) {
    const p = 1 - w.th[i] / HALF_PI
    out.turn[i] = p; out.omega[i] = w.om[i]
    sum += p; spin += Math.abs(w.om[i])
  }
  out.n = n; out.turnMean = sum / n; out.spin = spin / n; out.moving = w.moving
}

// ---- strips (store.wall.strip) ----------------------------------------------------------------------------------
export interface Strips { m: number; p: Float64Array; v: Float64Array; tg: Float64Array; moving: boolean }
export function createStrips(m: number): Strips {
  return { m, p: new Float64Array(m), v: new Float64Array(m), tg: new Float64Array(m), moving: false }
}
/** STRIP springs toward waveTarget(min(s, 4), x_j, 1, 0). */
export function stepStrips(st: Strips, s: number, dt: number) {
  const m = st.m, p = st.p, v = st.v, tg = st.tg, K = SPRING.STRIP.k, C = SPRING.STRIP.c, sc = Math.min(s, 4)
  for (let j = 0; j < m; j++) tg[j] = waveTarget(sc, (j + 0.5) / m, 1, 0)
  if (dt > 0) {
    const steps = Math.min(MAX_SUB, Math.max(1, Math.ceil(dt * PHYS_HZ - 1e-6))), h = dt / steps
    for (let k = 0; k < steps; k++) for (let j = 0; j < m; j++) { v[j] += (K * (tg[j] - p[j]) - C * v[j]) * h; p[j] += v[j] * h }
  }
  let moving = false
  for (let j = 0; j < m; j++) if (Math.abs(v[j]) > 2e-3 || Math.abs(tg[j] - p[j]) > 5e-4) { moving = true; break }
  if (!moving) for (let j = 0; j < m; j++) { p[j] = tg[j]; v[j] = 0 }
  st.moving = moving
}

// ---- reduced motion: crossfades instead of flips -----------------------------------------------------------------
/**
 * A crossfade over L layers. Target weights come from a continuous coordinate e (two neighbours, w = smoothstep(.15,
 * .85, fract)); displayed weights follow on critically damped springs (no linear tween), so a jump crossfades in
 * ≈ smoothTime and a scrub tracks closely. top2() gives the two strongest layers and the mix between them.
 */
export interface Fade { L: number; w: Float64Array; v: Float64Array; tg: Float64Array; a: number; b: number; mix: number; mean: number; moving: boolean }
export function createFade(L: number, e: number): Fade {
  const f: Fade = { L, w: new Float64Array(L), v: new Float64Array(L), tg: new Float64Array(L), a: 0, b: 1, mix: 0, mean: e, moving: false }
  fadeTarget(f, e); f.w.set(f.tg); fadeTop2(f)
  return f
}
export function fadeTarget(f: Fade, e: number) {
  const L = f.L, c = e < 0 ? 0 : e > L - 1 ? L - 1 : e, k = Math.min(L - 2, Math.floor(c)), x = c - k
  const t = Math.min(1, Math.max(0, (x - 0.15) / 0.7)), w = t * t * (3 - 2 * t)
  f.tg.fill(0); f.tg[k] = 1 - w; f.tg[k + 1] = w
}
/** smoothTime for a crossfade that is 95% done after `duration` s ((1 + ωt)e^(−ωt) = .05 at ωt ≈ 4.74, ω = 2/smoothTime). */
export const fadeTime = (duration: number) => duration / 2.37
/** Critically damped follow (ω = 2/smoothTime), exact per step. */
export function stepFade(f: Fade, dt: number, smoothTime: number) {
  const om = 2 / Math.max(1e-3, smoothTime), x = om * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x)
  let moving = false
  for (let i = 0; i < f.L; i++) {
    const ch = f.w[i] - f.tg[i], tmp = (f.v[i] + om * ch) * dt
    f.v[i] = (f.v[i] - om * tmp) * e
    f.w[i] = f.tg[i] + (ch + tmp) * e
    if (Math.abs(f.w[i] - f.tg[i]) > 1e-3 || Math.abs(f.v[i]) > 1e-3) moving = true
  }
  if (!moving) for (let i = 0; i < f.L; i++) { f.w[i] = f.tg[i]; f.v[i] = 0 }
  f.moving = moving
  fadeTop2(f)
}
function fadeTop2(f: Fade) {
  let a = 0, b = -1, sum = 0, mean = 0
  for (let i = 0; i < f.L; i++) {
    const w = Math.max(0, f.w[i]); sum += w; mean += w * i
    if (i === 0) continue
    if (w > Math.max(0, f.w[a])) { b = a; a = i } else if (b < 0 || w > Math.max(0, f.w[b])) b = i
  }
  if (b < 0) b = a === 0 ? 1 : a - 1
  // stable order (lower layer first) so the mix never jumps when the two weights cross
  if (a > b) { const t = a; a = b; b = t }
  f.a = a; f.b = b
  const A = Math.max(0, f.w[a]), B = Math.max(0, f.w[b])
  f.mix = A + B > 1e-6 ? B / (A + B) : 0
  f.mean = sum > 1e-6 ? mean / sum : a
}
