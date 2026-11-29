// The Throw (DESIGN.md §4.7): release mapping, real ballistics and the throw simulation. Pure and Node-importable
// (no three, no DOM): Javelin.tsx steps it in the 'physics' phase ('throw', 30), ThrowUI drives it with input.
//
//   speed  v = 12 + 18.8·smoothstep(400, 2800, flick px/s along the throw)       (along = the 48° up-left line)
//   angle  a = clamp(36° + .5(flickAngle − 48°), 16°, 56°)                         (a flick under 400 px/s: "Flick harder")
//   range  R = (v cos a / g)(v sin a + √((v sin a)² + 2g·1.8))·.93                  (≈ 88 m at best at 36°)
//   flight the row-3 parabola with D := R·D₀/87.58, launched at a; time runs ×.55 (visual duration = .55·T), the
//          javelin aligned with its velocity
//   lane   nominally the official one: the throw is measured along the 87.58 arc's own ground line, so a throw that
//          equals the record lands on the ring and others land short of it or beyond it (a lane a few degrees off
//          would put a record-length landing beside the ring, reading as short or long). The VIJAY camera sees the
//          ground behind the wall through the photo, so a short throw on that lane would land *on* the picture (and
//          on phone, where the wall is 80vw, almost every throw would). chooseLane() measures candidate lanes through
//          the live camera and takes the one nearest the nominal whose landing stays off the photo, the copy and the
//          87.58 label: beside the wall or in the landing reserve on desktop, off-screen past the wall's edge on phone
//          (the YOU label then pins to the edge with its arrow), with the descent kept off the photo where it can be
//   land   the tip sinks .06 u, a 6° quiver on the QUIVER spring (ω 44, ζ .08), 36 dust particles, the result
//
// Motion: the slide-out of the photo and the pull while aiming ride the UI spring (ω 18, ζ .7); the flight is the
// one time-driven motion (plus the quiver); everything is reversible from input. Reduced motion: no slide (a fade),
// the throw resolves instantly, no quiver.
import { THROW } from '../../core/scene.ts'
import { SPRING } from '../../core/motion.ts'
import { springTo, damp, type Damped } from '../../core/math.ts'
import { parabolaY, parabolaSlope, arcParams, projectPx } from './shapes.ts'
import type { Layout } from '../../core/store.ts'

const DEG = Math.PI / 180
const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x)

/** The throw line on screen: 48° above horizontal, toward the left (the javelin's line in the VIJAY photo). */
export const LINE_DEG = 48
const UX = -Math.cos(LINE_DEG * DEG), UY = -Math.sin(LINE_DEG * DEG) // screen unit vector (y down)

/** Release speed (m/s) from the flick speed along the throw line (px/s). */
export const releaseSpeed = (alongPxS: number) => THROW.vMin + THROW.vGain * sstep(THROW.flickMin, THROW.flickMax, alongPxS)
/** Release angle (deg) from the flick's screen angle (deg above horizontal, toward the left). */
export const releaseAngle = (flickDeg: number) => clamp(THROW.angleDeg + 0.5 * (flickDeg - LINE_DEG), THROW.angleMinDeg, THROW.angleMaxDeg)
/** Flick angle on screen from a velocity (px/s, y down): 0 = flat to the left, 90 = straight up. */
export const flickAngle = (vx: number, vy: number) => Math.atan2(-vy, -vx) / DEG
/** Component of a screen velocity along the throw line (px/s). */
export const flickAlong = (vx: number, vy: number) => vx * UX + vy * UY

/** Range in metres for a release at v (m/s), a (deg), from h0 = 1.8 m, with the .93 drag factor. */
export function range(v: number, aDeg: number) {
  const a = aDeg * DEG, vs = v * Math.sin(a), vc = v * Math.cos(a)
  return (vc / THROW.g) * (vs + Math.sqrt(vs * vs + 2 * THROW.g * THROW.h0)) * THROW.drag
}
/** Real flight time (s) of that release (no drag). */
export function flightTime(v: number, aDeg: number) {
  const vs = v * Math.sin(aDeg * DEG)
  return (vs + Math.sqrt(vs * vs + 2 * THROW.g * THROW.h0)) / THROW.g
}
/** Keyboard: a charge 0..1 maps onto the same flick-speed scale. */
export const chargeToAlong = (c: number) => THROW.flickMin + (THROW.flickMax - THROW.flickMin) * clamp(c, 0, 1)

/** The user's nominal lane relative to the official arc's (deg): the same ground line, so distances compare directly. */
export const AZ_OFFSET_DEG = 0
/** How far the javelin slides out of the photo (world u along the line), and how far it lifts off the wall. */
export const SLIDE = 0.36, LIFT = 0.035
/** Rest axis of the javelin: along its line in the photo (48° in the wall plane, pointing at the tip). */
export const REST_AXIS = [-Math.cos(LINE_DEG * DEG), Math.sin(LINE_DEG * DEG), 0] as const

export type ThrowPhase = 'idle' | 'ready' | 'aim' | 'flight' | 'landed'
export type ThrowEvent = 'landed' | 'reset' | null

export interface ThrowState {
  phase: ThrowPhase
  /** Slide-out of the photo, 0..1 (UI spring). */
  out: Damped
  /** Extra slide along the line while aiming (world u, UI spring toward pullTarget). */
  pull: Damped
  pullTarget: number
  /** Reduced motion: opacity instead of the slide. */
  fade: number
  // flight (time-driven on the real clock: t = now − t0, so a slow device lands on time, in coarser steps)
  t: number; t0: number; T: number; v: number; aDeg: number; R: number; D: number; tanA: number
  /** Lane azimuth (deg) of the last launch, and the nominal one it was chosen against. */
  azDeg: number; azNominal: number
  dirX: number; dirZ: number; sx: number; sy: number; sz: number
  // landing
  quiver: Damped
  // outputs (world)
  tip: Float64Array; axis: Float64Array; visible: boolean; clip: boolean; alpha: number
  /** Horizontal distance of the trail head along the lane, and the trail's opacity (fades on reset). */
  trailX: number; trailA: number
  /** Last result in metres (0 = none shown). */
  result: number
  throws: number
  /** True while anything on the javelin still moves (keeps the loop at full rate). */
  moving: boolean
}

export function makeThrow(): ThrowState {
  return {
    phase: 'idle', out: { x: 0, v: 0 }, pull: { x: 0, v: 0 }, pullTarget: 0, fade: 0,
    t: 0, t0: 0, T: 1, v: 0, aDeg: 36, R: 0, D: 0, tanA: 0, azDeg: 0, azNominal: 0, dirX: -1, dirZ: 0, sx: 0, sy: 0, sz: 0,
    quiver: { x: 0, v: 0 },
    tip: new Float64Array(3), axis: new Float64Array([REST_AXIS[0], REST_AXIS[1], REST_AXIS[2]]),
    visible: false, clip: true, alpha: 1, trailX: 0, trailA: 0, result: 0, throws: 0, moving: false,
  }
}

export interface ThrowCtx {
  /** At VIJAY: |s − 4| ≤ .08 and the slat under the tip shows VIJAY. */
  armed: boolean
  reduced: boolean
  layout: Layout
  /** The fixed camera is in use (reduced motion): the official arc is ARC_FIXED's, and the throw measures along it. */
  fixed?: boolean
  /** P0, the tip in the photo (world). */
  p0: ArrayLike<number>
  /** The loop clock (store.time.t, seconds). */
  now: number
  /** What the camera sees at launch (Javelin fills it from the live camera); without it the nominal lane is used. */
  view?: LaneView | null
}

// ---- the lane ------------------------------------------------------------------------------------------------------
export interface Box { x0: number; y0: number; x1: number; y1: number }
/** The view a lane is judged in: world → clip (column-major), canvas CSS size, and screen boxes (canvas px). */
export interface LaneView {
  m: ArrayLike<number>; W: number; H: number
  /** The photo (a landing there would sit on the picture), the copy, the visible area under the header, and the 87.58
   *  label's text (the landing keeps off it; empty when x1 ≤ x0). */
  wall: Box; copy: Box; safe: Box; avoid: Box
  phone: boolean
}
export const makeLaneView = (): LaneView => ({ m: new Float32Array(16), W: 0, H: 0, phone: false,
  wall: { x0: 0, y0: 0, x1: 0, y1: 0 }, copy: { x0: 0, y0: 0, x1: 0, y1: 0 }, safe: { x0: 0, y0: 0, x1: 0, y1: 0 },
  avoid: { x0: 0, y0: 0, x1: 0, y1: 0 } })
/** Lanes are searched over this azimuth range (deg; 0 = straight left along the wall, 90 = straight away, negative =
 *  toward the camera). LANE_WIDE is searched too only when every lane in LANE_RANGE would land on the photo: the
 *  weakest throws under the fixed camera (its arc is short, D 10) land at the wall's base, so a flop drops in front of
 *  the wall, beside the picture, rather than on it. */
export const LANE_RANGE = [-10, 80] as const, LANE_WIDE = [-70, -11] as const
const inBox = (x: number, y: number, b: Box, pad: number) => x > b.x0 - pad && x < b.x1 + pad && y > b.y0 - pad && y < b.y1 + pad
const LP = new Float64Array(3)
/**
 * Cost of throwing along azimuth `azDeg` (a horizontal length D from start s, launched at tanA) as seen in v.
 * Hard: the landing on the photo (it is behind the wall: drawn over the picture it would sit on the stadium floor).
 * Soft: the landing on the copy or under the 87.58 label, off-screen on desktop (the landing should be seen there; on
 * phone the wall fills the width, so past its edge is the clean place), the descent over the photo, the flight over
 * the copy — and how far, on screen, the landing strays from where the nominal lane would put it (nx, ny), so a moved
 * landing still reads as the same distance (a medium throw never ends up past the record's ring). Allocation-free.
 */
export function laneCost(azDeg: number, D: number, tanA: number, s: ArrayLike<number>, nominalDeg: number, v: LaneView,
  nx: number, ny: number): number {
  const az = azDeg * DEG, dx = -Math.cos(az), dz = -Math.sin(az)
  if (!projectPx(v.m, s[0] + dx * D, 0, s[2] + dz * D, v.W, v.H, LP)) return 1e9
  const lx = LP[0], ly = LP[1]
  let cost = 0.2 * Math.abs(azDeg - nominalDeg) + 0.03 * Math.hypot(lx - nx, ly - ny)
  if (inBox(lx, ly, v.wall, 14)) cost += 1000
  if (inBox(lx, ly, v.copy, 10)) cost += 400
  if (v.avoid.x1 > v.avoid.x0 && inBox(lx, ly, v.avoid, 12)) cost += 250
  if (!v.phone && !inBox(lx, ly, v.safe, -16)) cost += 300
  // desktop: past the copy column's far side, beside the text, reads as further than the record — never there
  if (!v.phone && lx < v.copy.x0 && ly > v.copy.y0 - 10) cost += 300
  const N = 16
  let overWall = 0, overCopy = 0
  for (let i = 1; i < N; i++) {
    const x = (D * i) / N
    if (!projectPx(v.m, s[0] + dx * x, parabolaY(x, s[1], D, tanA), s[2] + dz * x, v.W, v.H, LP)) continue
    if (parabolaSlope(x, s[1], D, tanA) < 0 && inBox(LP[0], LP[1], v.wall, 0)) overWall++
    if (inBox(LP[0], LP[1], v.copy, 0)) overCopy++
  }
  return cost + (40 * overWall) / (N - 1) + (150 * overCopy) / (N - 1)
}
/** The lane (azimuth, deg) for a throw: the nominal one unless the view says its landing would sit badly; then the
 *  cheapest lane in LANE_RANGE (1° steps). */
export function chooseLane(D: number, tanA: number, s: ArrayLike<number>, nominalDeg: number, v: LaneView): number {
  const az0 = nominalDeg * DEG
  if (!projectPx(v.m, s[0] - Math.cos(az0) * D, 0, s[2] - Math.sin(az0) * D, v.W, v.H, LP)) return nominalDeg
  const nx = LP[0], ny = LP[1]
  let best = nominalDeg, bestCost = laneCost(nominalDeg, D, tanA, s, nominalDeg, v, nx, ny)
  if (bestCost < 1) return nominalDeg
  for (let az = LANE_RANGE[0]; az <= LANE_RANGE[1]; az++) {
    const c = laneCost(az, D, tanA, s, nominalDeg, v, nx, ny)
    if (c < bestCost - 1e-6) { bestCost = c; best = az }
  }
  if (bestCost >= 1000) {
    for (let az = LANE_WIDE[1]; az >= LANE_WIDE[0]; az--) {
      const c = laneCost(az, D, tanA, s, nominalDeg, v, nx, ny)
      if (c < bestCost - 1e-6) { bestCost = c; best = az }
    }
  }
  return best
}

const AP = { alphaDeg: 0, azDeg: 0, D: 0, ringR: 0 }
/** Launch from the current tip. Returns false (and changes nothing) when the state can't throw. */
export function launch(st: ThrowState, v: number, aDeg: number, ctx: ThrowCtx): boolean {
  if (st.phase !== 'ready' && st.phase !== 'aim') return false
  const arc = arcParams(ctx.layout, !!ctx.fixed, AP)
  const R = range(v, aDeg)
  st.v = v; st.aDeg = aDeg; st.R = R
  st.D = (R * arc.D) / THROW.record
  st.tanA = Math.tan(aDeg * DEG)
  st.sx = st.tip[0]; st.sy = st.tip[1]; st.sz = st.tip[2]
  st.azNominal = arc.azDeg + AZ_OFFSET_DEG
  st.azDeg = ctx.view && ctx.view.W > 0 ? chooseLane(st.D, st.tanA, st.tip, st.azNominal, ctx.view) : st.azNominal
  const az = st.azDeg * DEG
  st.dirX = -Math.cos(az); st.dirZ = -Math.sin(az)
  st.T = Math.max(0.6, flightTime(v, aDeg) * 0.55)
  st.t = 0; st.t0 = ctx.now
  st.phase = 'flight'
  st.pullTarget = 0
  st.quiver.x = 0; st.quiver.v = 0
  st.trailA = 1; st.trailX = 0; st.result = 0
  st.throws++
  return true
}

/** Back to the photo (Throw again, Esc, or leaving VIJAY). */
export function resetThrow(st: ThrowState) {
  if (st.phase === 'flight') return
  st.phase = 'idle'; st.pullTarget = 0; st.result = 0
}

const tmp = new Float64Array(3)
/** Rotate v (unit) about unit axis k by angle q (Rodrigues), into out. */
function rotate(v: ArrayLike<number>, kx: number, ky: number, kz: number, q: number, out: Float64Array) {
  const c = Math.cos(q), s = Math.sin(q), d = (kx * v[0] + ky * v[1] + kz * v[2]) * (1 - c)
  const x = v[0] * c + (ky * v[2] - kz * v[1]) * s + kx * d
  const y = v[1] * c + (kz * v[0] - kx * v[2]) * s + ky * d
  const z = v[2] * c + (kx * v[1] - ky * v[0]) * s + kz * d
  out[0] = x; out[1] = y; out[2] = z
}

/** One physics step. Returns 'landed' on the landing frame, 'reset' when a shown result was cleared, else null. */
export function stepThrow(st: ThrowState, dt: number, ctx: ThrowCtx): ThrowEvent {
  let ev: ThrowEvent = null
  const p0 = ctx.p0
  // phase transitions driven by where the stage is
  if (st.phase === 'idle' && ctx.armed) st.phase = 'ready'
  else if ((st.phase === 'ready' || st.phase === 'aim' || st.phase === 'landed') && !ctx.armed) {
    if (st.result > 0) ev = 'reset'
    st.phase = 'idle'; st.pullTarget = 0; st.result = 0
  }
  const want = st.phase === 'ready' || st.phase === 'aim' ? 1 : 0
  if (ctx.reduced) {
    st.out.x = want; st.out.v = 0; st.pull.x = st.pullTarget; st.pull.v = 0
    st.fade = damp(st.fade, want, 0.08, dt) // ≈ .22 s crossfade
  } else {
    springTo(st.out, want, SPRING.UI, dt)
    springTo(st.pull, st.pullTarget, SPRING.UI, dt)
    st.fade = 1
  }
  const tip = st.tip, axis = st.axis
  if (st.phase === 'flight') {
    st.t = ctx.now - st.t0
    if (ctx.reduced) st.t = st.T // the throw resolves instantly
    const u = Math.min(1, st.t / st.T), x = st.D * u
    st.trailX = x
    tip[0] = st.sx + st.dirX * x; tip[1] = parabolaY(x, st.sy, st.D, st.tanA); tip[2] = st.sz + st.dirZ * x
    const sl = parabolaSlope(x, st.sy, st.D, st.tanA), l = Math.hypot(1, sl)
    axis[0] = st.dirX / l; axis[1] = sl / l; axis[2] = st.dirZ / l
    st.clip = false; st.visible = true; st.alpha = 1
    if (u >= 1) {
      st.phase = 'landed'; st.result = Math.round(st.R * 100) / 100; ev = 'landed'
      // the quiver starts at 6° (tail carrying on in the direction of flight)
      st.quiver.x = ctx.reduced ? 0 : 6 * DEG; st.quiver.v = 0
    }
  }
  if (st.phase === 'landed') {
    // stuck: final flight axis, rotated by the quiver about the horizontal ⟂ to the lane; the tip .06 u under
    const sl = parabolaSlope(st.D, st.sy, st.D, st.tanA), l = Math.hypot(1, sl)
    tmp[0] = st.dirX / l; tmp[1] = sl / l; tmp[2] = st.dirZ / l
    if (!ctx.reduced) springTo(st.quiver, 0, SPRING.QUIVER, dt)
    else { st.quiver.x = 0; st.quiver.v = 0 }
    rotate(tmp, -st.dirZ, 0, st.dirX, st.quiver.x, axis)
    const sink = 0.06 / Math.max(0.2, Math.abs(tmp[1]))
    tip[0] = st.sx + st.dirX * st.D + tmp[0] * sink; tip[1] = tmp[1] * sink; tip[2] = st.sz + st.dirZ * st.D + tmp[2] * sink
    st.trailX = st.D
    st.clip = false; st.visible = true; st.alpha = 1
  } else if (st.phase !== 'flight') {
    // in (or sliding out of) the photo along its line; the part behind P0 is clipped by the shader
    const s = st.out.x * SLIDE + st.pull.x
    tip[0] = p0[0] + REST_AXIS[0] * s; tip[1] = p0[1] + REST_AXIS[1] * s; tip[2] = p0[2] + LIFT * Math.min(1, Math.max(0, st.out.x))
    axis[0] = REST_AXIS[0]; axis[1] = REST_AXIS[1]; axis[2] = 0
    st.clip = true
    st.alpha = ctx.reduced ? st.fade : 1
    st.visible = ctx.reduced ? st.fade > 0.004 : s > 0.002
  }
  // the trail stays while a result is shown; it fades once the javelin is back in the photo
  const trailWant = st.phase === 'flight' || st.phase === 'landed' ? 1 : 0
  st.trailA = trailWant ? 1 : damp(st.trailA, 0, ctx.reduced ? 0.08 : 0.12, dt)
  if (st.trailA < 0.003) st.trailA = 0
  st.moving = st.phase === 'flight' || Math.abs(st.out.v) > 1e-3 || Math.abs(want - st.out.x) > 1e-3 ||
    Math.abs(st.pull.v) > 1e-3 || Math.abs(st.quiver.x) > 2e-4 || Math.abs(st.quiver.v) > 2e-3 ||
    (st.trailA > 0 && st.trailA < 1) || (ctx.reduced && Math.abs(st.fade - want) > 1e-3)
  return ev
}

/** Result copy (polite live region). */
export function resultText(m: number) {
  const d = m.toFixed(2)
  return m >= THROW.record
    ? `${d} m. Past the 87.58 m Neeraj Chopra threw to win Tokyo 2020 gold.`
    : `${d} m. Neeraj Chopra won Tokyo 2020 gold with 87.58 m.`
}
