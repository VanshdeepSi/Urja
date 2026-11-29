// M1 · Journey FSM math (DESIGN.md §5.1–5.2). Pure and Node-safe: tests/fsm.test.ts imports this file directly,
// so it uses explicit .ts imports, no DOM and no allocation in the per-frame helpers.
//
//   snapTarget / flickTarget   verbatim from §5.1 (the tested contract)
//   snapTargetFor              snapTarget with the commit as a parameter: .25 for touch, trackpad, scrollbar and keys,
//                              .04 for a mouse-wheel gesture (one notch commits one chapter)
//   wheelRetarget              a wheel gesture that starts while a snap runs: on past the target, or back
//   isNotch / project          wheel-gesture classification; the touch / native landing projection
//   dragDelta / rubberBand     §5.2: Δs = −Δx/(.85·dragW); excess beyond [0, 4] → overshoot = .5·tanh(excess/.5)
//   releaseVelocity            px/s over the last 100 ms of pointer samples (a hold before release reads 0)
//   lockAxis                   the 8 px / ±28° horizontal lock (touch uses the browser's own pan-y rule, ±45°)
//   stepFrom                   keyboard / slider stepping from the in-flight target, so repeated keys accumulate
//   idleDecision               scrolling → snapping once input has been quiet for 120 ms, at any speed (the snap
//                              takes over the glide's velocity), nothing held. Amends §5.1's 140 ms / .35 px/frame gate.
//   springAtRestPx             snapping → idle: |Δy| < .5 px and |v| < 8 px/s
//   copyPhase / stagger        the exclusive copy windows
//   charSource / charAngle / charU   what each h2 letter reads, how far it turns, and where on the wall it sits
import { clamp } from '../core/math.ts'
import { INPUT } from '../core/motion.ts'

/**
 * Journey-local input constants (they amend DESIGN §5.1; core/motion.ts INPUT keeps the original tokens).
 * - quietS: a gesture ends, and its snap takes over, after this long without input. A wheel event after a gap this long
 *   starts a new gesture.
 * - commit: how far past a chapter (in chapters) a released scroll must land to go on to the next one. A mouse-wheel
 *   notch is .1 of a chapter (100 px × wheelMultiplier .9 over U 900), so it commits at .04: one notch, one chapter.
 * - notchPx: a wheel event is a mouse notch when its delta is at least this (trackpads send many small deltas), or when
 *   it counts lines or pages (deltaMode ≠ 0).
 * - projectS: touch / native scrolls are judged where they would land this far ahead at their current speed.
 */
export const JOURNEY = { quietS: 0.12, commit: { scroll: 0.25, notch: 0.04 }, notchPx: 50, projectS: 0.3 } as const

/**
 * Where a released scroll comes to rest. Past `commit` of a chapter in the direction of travel (from `rest`) it goes on
 * to the next chapter, otherwise back to the one behind. Above 5 (below the stage) nothing snaps.
 */
export function snapTargetFor(s: number, rest: number, commit: number): number {
  if (s >= 5) return s
  const dir = Math.sign(s - rest); if (!dir) return rest
  const behind = dir > 0 ? Math.floor(s) : Math.ceil(s)
  return Math.min(5, Math.max(0, Math.abs(s - behind) > commit ? behind + dir : behind))
}

/** Where a released scroll comes to rest. Past .25 of a chapter in the direction of travel commits to the next. */
export function snapTarget(s: number, rest: number): number {
  return snapTargetFor(s, rest, JOURNEY.commit.scroll)
}

/** A wheel event that reads as a mouse-wheel notch rather than a trackpad's stream of small deltas. */
export const isNotch = (delta: number, deltaMode: number) => deltaMode !== 0 || Math.abs(delta) >= JOURNEY.notchPx

/** Touch, keys, scrollbar: where a native scroll moving at vPx (px/s) would land, in chapters (U px each). */
export const project = (s: number, vPx: number, U: number) => s + (vPx * JOURNEY.projectS) / Math.max(1, U)

/**
 * A wheel gesture that began while a snap is running, once it has passed its commit (one gesture = one chapter). In the
 * direction the snap is heading (or from a target already reached) it goes on one chapter past the target; against it,
 * back to the chapter behind the current position. The spring keeps its position and velocity; only the target moves.
 */
export function wheelRetarget(sNow: number, target: number, dir: 1 | -1, lo = 0, hi = 5): number {
  const heading = Math.sign(target - sNow)
  const next = heading === 0 || heading === dir ? target + dir
    : dir > 0 ? Math.floor(sNow + 1e-6) + 1 : Math.ceil(sNow - 1e-6) - 1
  return clamp(next, lo, hi)
}

/** Where a released drag comes to rest: velocity-projected, at most one chapter (two above 2500 px/s) from rest. */
export function flickTarget(s: number, rest: number, vS: number, vPx: number): number {
  const m = Math.abs(vPx) > INPUT.flickPx ? 2 : 1
  return Math.min(4, Math.max(0, rest - m, Math.min(rest + m, Math.round(s + INPUT.flickGain * vS))))
}

/** Stage delta for a horizontal pointer delta: dragging left (Δx < 0) moves forward. */
export const dragDelta = (dxPx: number, dragW: number) => -dxPx / (INPUT.dragScale * Math.max(1, dragW))

/** The rubber band: the drag position clamped to [0, 4] plus a bounded overshoot (|over| < .5). Mutates `out`. */
export function rubberBand(sDrag: number, out: { s: number; over: number }) {
  const s = clamp(sDrag, 0, 4), excess = sDrag - s
  out.s = s
  out.over = INPUT.overshoot * Math.tanh(excess / INPUT.overshoot)
  return out
}
/** d(overshoot)/d(excess) = sech²(excess/.5): seeds the overshoot spring with the finger's velocity on release. */
export function rubberSlope(excess: number) {
  const c = Math.cosh(excess / INPUT.overshoot)
  return 1 / (c * c)
}

/**
 * Release velocity in px/s from a ring buffer of pointer samples (time ms, position px): the slope across the
 * samples inside the last `windowMs` before `nowMs`. A pointer that was held still before release reads 0.
 */
export function releaseVelocity(ts: ArrayLike<number>, xs: ArrayLike<number>, count: number, head: number,
  nowMs: number, windowMs: number = INPUT.velWindowMs): number {
  const cap = ts.length
  let newest = -1, oldest = -1
  for (let k = 0; k < Math.min(count, cap); k++) {
    const i = (head - 1 - k + cap * 2) % cap
    if (nowMs - ts[i] > windowMs) break
    if (newest < 0) newest = i
    oldest = i
  }
  if (newest < 0 || oldest === newest) return 0
  const dt = ts[newest] - ts[oldest]
  if (dt < 8) return 0
  return ((xs[newest] - xs[oldest]) / dt) * 1000
}

/** Horizontal lock after `INPUT.lockPx`: 'wait' (too short), 'drag' (within the cone) or 'reject' (vertical). */
export function lockAxis(dx: number, dy: number, touch: boolean): 'wait' | 'drag' | 'reject' {
  if (dx * dx + dy * dy < INPUT.lockPx * INPUT.lockPx) return 'wait'
  // Touch: the browser already owns vertical-dominant gestures (touch-action: pan-y), so anything it leaves us is
  // ours; a tighter cone would only create a dead wedge between 28° and 45°.
  const cone = touch ? 45 : INPUT.lockDeg
  return Math.atan2(Math.abs(dy), Math.abs(dx)) * (180 / Math.PI) <= cone ? 'drag' : 'reject'
}

/**
 * The chapter one step away. From a rest it is rest ± 1; while a snap is in flight it steps from that target (so
 * repeated keys accumulate); mid-scroll it is the next integer in the direction of travel. Clamped to [lo, hi].
 */
export function stepFrom(s: number, rest: number, target: number | null, dir: 1 | -1, lo: number, hi: number) {
  let base: number
  if (target !== null) base = target
  else if (Math.abs(s - rest) < 1e-3) base = rest
  else base = dir > 0 ? Math.floor(s + 1e-6) : Math.ceil(s - 1e-6)
  return clamp(base + dir, lo, hi)
}

/** What a scroll that is not ours should do next. */
export interface IdleIn {
  /** seconds since the last wheel / touch / key input (or since a scrollbar last moved the page) */
  quiet: number
  /** scroll velocity in px per 60 Hz frame (the unit of lenis.velocity) */
  vFrame: number
  /** a finger or button is down (no snapping while held) */
  held: boolean
  /** someone else's programmatic smooth scroll is running (an anchor travel): let it land first */
  programmatic: boolean
  /** auto-snapping allowed: not reduced motion, not ?snap=0, sRaw < 5 */
  snap: boolean
}
/**
 * Once input has been quiet for 120 ms the snap takes over at whatever speed the page is moving (it is seeded with that
 * velocity, so there is no stop before it). Without snapping the scroll runs out on its own and then rests.
 */
export function idleDecision(i: IdleIn): 'scrolling' | 'inertia' | 'snap' | 'stop' {
  if (i.quiet < JOURNEY.quietS) return 'scrolling'
  if (i.held || i.programmatic) return 'inertia'
  if (i.snap) return 'snap'
  return Math.abs(i.vFrame) < 0.02 ? 'stop' : 'inertia'
}

/** snapping → idle: within half a pixel and slower than 8 px/s. */
export const springAtRestPx = (dy: number, v: number) => Math.abs(dy) < INPUT.restPx && Math.abs(v) < INPUT.restPxPerS

/** Exclusive copy windows (§7 M1): out while turnMean − k ∈ [0, .42], in over [.58, 1]. A small dead zone at the rest
 *  end keeps the wall's spring overshoot (ζ .75, ≈ .03 of a turn) from nudging settled copy. Returns u ∈ [−1, 1]:
 *  −1 not yet in, 0 in place, +1 gone. `inP` / `outP` are the raw window coordinates (turnMean, or sDamped at the ends). */
export const COPY_WINDOW = { lo: 0.42, hi: 0.58, dead: 0.05 } as const
export function copyPhase(inP: number, outP: number): number {
  const w = COPY_WINDOW.lo - COPY_WINDOW.dead
  const pin = clamp((inP - COPY_WINDOW.hi) / w, 0, 1)
  const pout = clamp((outP - COPY_WINDOW.dead) / w, 0, 1)
  return pout > 0 ? pout : pin - 1
}

// ---- letter flips (§7 M1 flip.ts) ------------------------------------------------------------------------------------
/**
 * What a letter of era k reads. AADI arrives on the strip wave (store.wall.strip, s 0–1, origin right) and leaves on
 * the wall's own turn, so it departs on the same wave and latched origin VIRASAT arrives on; every other era reads turn.
 * Continuous at s = 1 (strip → 1, turn → 1), and the intro (turn < 1 on the cover) never leaks into AADI.
 */
export function charSource(k: number, strip: number, turn: number): number {
  return k === 1 ? Math.min(strip, 1) + Math.max(turn, 1) - 1 : turn
}
/** rotateY in degrees for t = src − k: clamp(180°·t, ±90°). The char is shown only while |t| < .5 (not edge-on). */
export const charAngle = (t: number) => (t > 0.5 ? 90 : t < -0.5 ? -90 : 180 * t)
export const charShown = (t: number) => t > -0.5 && t < 0.5

/**
 * Letter → wall u. Each char reads the prism at its x-centre over a shared reference width (the widest era title), so
 * a given screen x reads the same prism in every era: the outgoing and incoming letters there are complementary for
 * any wave origin, and only letters already near edge-on can meet at the front. (Per-word (j + .5)/len puts AADI's
 * first 'A' at u .125 and VIRASAT's 'V' at u .071 over the same pixels, so a wave from the left shows both.)
 * `lefts` / `widths`: char boxes relative to the title's left edge. Writes `out`.
 */
export function charU(lefts: ArrayLike<number>, widths: ArrayLike<number>, ref: number, out: Float32Array) {
  const r = Math.max(1, ref)
  for (let j = 0; j < out.length; j++) out[j] = clamp((lefts[j] + widths[j] / 2) / r, 0.001, 0.999)
  return out
}

/** Stagger: item i of n inside a window progress p ∈ [0, 1]. Total spread ≤ `spread` of the window. */
export function stagger(p: number, i: number, n: number, spread = 0.38) {
  if (n <= 1) return clamp(p, 0, 1)
  const d = Math.min(0.07, spread / (n - 1))
  return clamp((p - i * d) / (1 - (n - 1) * d), 0, 1)
}
