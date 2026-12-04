// M1 · Journey input runtime (DESIGN.md §5.1–5.4). One FSM, one scroll writer.
//
// Systems (loop.ts): 'input' (10) derives store.pointer from the raw events of this frame; 'motion' 'fsm' (10) runs
// the FSM and is the only code that writes scroll while dragging or snapping (lenis.scrollTo immediate + force), and
// publishes stage.overshoot / mode / settled / rest / origin before F's readStage.
//
//   idle/scrolling    wheel (not while snapping), touchstart, native scroll, Space/PgDn, someone else's smooth scroll
//                                                                                                 → scrolling
//   snapping          touchstart, a scrollbar / someone else's scroll (a wheel is taken by the snap) → scrolling
//   idle/scrolling/snapping  pointerdown + 8 px horizontal lock (±28°; touch: pan-y)            → dragging
//   dragging          pointerup → flickTarget, seeded with the 100 ms release velocity           → snapping
//   scrolling/inertia 120 ms without input → snapTargetFor(where the scroll would land), seeded with the page's
//                     velocity, at any speed (no stop before the snap)                             → snapping
//   any               rail, key, slider, deep link (#aadi … #vijay), goto()                        → snapping
//   snapping          |Δy| < .5 px and |v| < 8 px/s → exact write, rest, emit('settle')            → idle
// Wheel gestures (J1/J2): wheel events run through Lenis's virtualScroll hook. Events less than 120 ms apart are one
// gesture; a gesture of mouse notches commits a chapter at .04 (one notch = one chapter), trackpads at .25. While a snap
// runs, the hook takes the wheel away from Lenis: a new gesture past its commit moves the spring's target on (same
// direction) or back (against it); the spring keeps its velocity, so a notch mid-snap never brakes it.
// Touch: 120 ms after touchend the snap takes over from the native scroll at its velocity, aiming where it would land
// (s + vPx·.3 s / U); a fling still pushing is absorbed into the spring. Keys that scroll natively (Space, PgDn, an
// arrow below the stage) let the browser's animation run out first; it is absorbed too if a snap starts meanwhile.
// No auto-snapping under reduced motion, with ?snap=0, past sRaw 5, or while a finger / button is held. Under
// reduced motion every explicit navigation (rail, keys, drag release, deep link) is an instant jump instead.
import gsap from 'gsap'
import type Lenis from 'lenis'
import type { VirtualScrollData } from 'lenis'
import { store, type Mode } from '../core/store'
import { addSystem } from '../core/loop'
import { getLenis, setGotoHandler } from '../core/scroll'
import { yOf, sOf } from '../core/layout'
import { on, emit } from '../core/events'
import { SPRING, INPUT, travelDuration } from '../core/motion'
import { springTo, clamp, clamp01 } from '../core/math'
import { SWEEP } from '../core/wave'
import { ERAS, ERA_IDS } from '../core/content'
import { snapTargetFor, flickTarget, dragDelta, rubberBand, rubberSlope, releaseVelocity, lockAxis, stepFrom,
  idleDecision, springAtRestPx, wheelRetarget, isNotch, project, JOURNEY, type IdleIn } from './fsm'

type Source = 'scroll' | 'drag' | 'key' | 'slider' | 'rail' | 'link' | 'api'

/** Shared with the M1 components (read in their 'dom' systems; never React state). */
export const jr = {
  ready: false,
  /** Slider value 1..4: the navigation target as soon as a key is pressed, otherwise the settled chapter. */
  value: 1,
  valueSeq: 0,
  /** Live region: chapter to announce, and when (store.time.t). 0 = nothing pending. */
  announceK: 0, announceAt: 0, lastAnnounced: 0,
}

// ---- FSM state (allocation-free after init) -----------------------------------------------------------------
// Input times are on the event clock (performance.now() / 1000, the clock of Event.timeStamp), so a gesture's gaps
// are measured between the events themselves even when the main thread is busy and frames are far apart.
const clock = () => performance.now() / 1000
const st = {
  mode: 'idle' as Mode,
  lastInputT: -1e9,
  /** a scrollbar (or anything with no input event of its own) last moved the page */
  lastNativeT: -1e9,
  /** a touchend or a scrolling key: the native fling / key animation that follows belongs to it (not new input) */
  nativeOwnerT: -1e9, lastKind: '' as '' | 'wheel' | 'touch' | 'key',
  /** a key that scrolls natively was pressed and the browser has not moved the page yet (its animation starts late
   *  on a busy main thread): no snap before it moves, or KEY_WAIT_S passes (a key with nothing left to scroll) */
  keyAwaitT: -1e9,
  lenisSmooth: false, // Lenis ran a smooth scroll last frame: its movement is the wheel glide, not a native scroll
  /** another module's programmatic smooth scroll (an anchor travel) ran since the last real input */
  travelled: false,
  prevY: NaN, vPx: 0,
  /** when the page last moved (event clock): vPx only describes a page that is still moving (freshV) */
  lastMoveT: -1e9,
  lastY: NaN, // end-of-frame scroll after our writes: anything else that moves it is external
  spring: { x: 0, v: 0 }, target: 0, source: 'scroll' as Source,
  /** a snap caught by a touch (touchstart): released without moving the page, it carries on to this target */
  resumeTarget: -1, resumeY: 0,
  over: { x: 0, v: 0 },
  latched: false,
  touches: 0,
  pendingThrow: false, pendingNav: -1,
  orient: '' as '' | 'both' | 'vertical',
}
/** The current wheel gesture: events less than JOURNEY.quietS apart. `sum` is in scroll px (as Lenis applies them). */
const gest = { open: false, t: -1e9, sum: 0, notch: false, applied: false }
/** A native scroll owned by its input (fling, key animation) stops counting as that input after this long. */
const OWN_S = 2
const KEY_WAIT_S = 1
const drag = {
  id: -1, touch: false, candidate: false, locked: false, released: false, cancel: false,
  x0: 0, y0: 0, t0: 0, x: 0, xRef: 0, sRef: 0, u0: 0.5, basis: 0, vPx: 0, excess: 0, clickGuardUntil: 0,
  /** dragW latched at the lock: the hero → chapter slot blend must not move a held finger's position on the wall */
  w: 1,
}
const NS = 24
const sampT = new Float64Array(NS), sampX = new Float64Array(NS)
let sampHead = 0, sampCount = 0
const rb = { s: 0, over: 0 }
const idleIn: IdleIn = { quiet: 0, vFrame: 0, held: false, programmatic: false, snap: true }
const ptr = { has: false, inside: false, x: 0, y: 0, fdx: 0, fdy: 0, grab: false }
const geom = { stageH: 0, stickyH: 0 }
let hitEl: HTMLElement | null = null, stickyEl: HTMLElement | null = null, journeyEl: HTMLElement | null = null
/** the copy column taking this wheel event (onWheel), handed to Lenis's `prevent` */
let nestedCol: HTMLElement | null = null

const now = () => store.time.t
const lenisOk = () => { const l = getLenis(); return l && store.view.U ? l : null }
/**
 * The page's velocity (px/s), or 0 if it has not moved for 100 ms. The estimate is a per-frame EMA, so after one long
 * frame (a busy main thread) it would still hold half the speed of a scroll that has long stopped, e.g. a native PgUp
 * that the browser applied in one jump: a takeover must not project, or seed the spring, with that.
 */
const freshV = () => (clock() - st.lastMoveT < 0.1 ? st.vPx : 0)

function markInput() {
  st.lastInputT = clock()
  st.travelled = false // real input: its own velocity counts again
  store.flags.interacted = true
}

// ---- scroll writes --------------------------------------------------------------------------------------------
/** Shared options for every FSM write (Lenis only destructures them), so a drag or snap frame allocates nothing here. */
const IMMEDIATE = { immediate: true, force: true } as const
function write(y: number) {
  const l = getLenis()
  if (!l) return
  l.scrollTo(y, IMMEDIATE)
  st.lastY = l.scroll
}
function toScrolling() {
  if (st.mode === 'dragging') return
  st.mode = 'scrolling'
}

function startSnap(target: number, source: Source) {
  const l = getLenis()
  if (l) write(l.scroll) // stops a running Lenis lerp (wheel tail) and records where we start
  st.target = clamp(target, 0, 5)
  st.source = source
  st.mode = 'snapping'
  st.resumeTarget = -1
  st.keyAwaitT = -1e9
  gest.open = false // the next wheel event starts a new gesture, judged against this snap
  if (st.pendingThrow && st.target !== 4) st.pendingThrow = false
}

/** Move a running snap's target (a wheel gesture mid-snap). The spring keeps its position and velocity. */
function retarget(target: number) {
  if (target === st.target) return
  st.target = target
  st.source = 'scroll'
  if (st.pendingThrow && target !== 4) st.pendingThrow = false
}

/**
 * scrolling / inertia → snapping (J2): take over from wherever the page is, at the speed it is moving, aiming at where
 * the scroll would have come to rest: a wheel glide's own target (Lenis targetScroll), else (touch fling, keys) the
 * position .3 s ahead. A landing below the stage (s ≥ 5) is left to run out. Returns false if it did not snap.
 */
function takeOver(l: Lenis, y: number): boolean {
  const stg = store.stage, U = store.view.U
  // after another module's programmatic travel (an anchor's Lenis scrollTo that just landed) the smoothed velocity still
  // holds that travel's last frames: take over where it stopped, at rest, instead of projecting it onward (a header
  // jump to AADI must not carry on toward the cover)
  const travelled = st.travelled
  st.travelled = false
  const glide = l.isScrolling === 'smooth' && !travelled, v = travelled ? 0 : freshV()
  const land = glide ? sOf(l.targetScroll) : project(sOf(y), v, U)
  if (land >= 5) return false
  let target: number
  if (st.resumeTarget >= 0 && Math.abs(y - st.resumeY) < 2 && Math.abs(v) < 60) target = st.resumeTarget
  else {
    // a mouse-wheel gesture commits at .04 in the wheel's direction; everything else at .25
    const notch = st.lastKind === 'wheel' && gest.open && gest.notch && Math.sign(land - stg.rest) === Math.sign(gest.sum)
    target = snapTargetFor(land, stg.rest, notch ? JOURNEY.commit.notch : JOURNEY.commit.scroll)
  }
  st.spring.x = y
  st.spring.v = v
  startSnap(target, 'scroll')
  return true
}

function settle(k: number, source: Source) {
  const stg = store.stage
  st.mode = 'idle'
  st.spring.v = 0
  stg.rest = k
  st.latched = false
  st.resumeTarget = -1
  gest.open = false
  const v = clamp(k, 1, 4) // the cover shows AADI; the stage end still shows VIJAY
  if (jr.value !== v) { jr.value = v; jr.valueSeq++ }
  emit('settle', k)
  replaceHash(k)
  scheduleAnnounce(k, source)
  if (st.pendingThrow) { st.pendingThrow = false; if (k === 4) store.throw.request++ }
}

/** Scroll stopped without snapping (reduced motion, ?snap=0, or below the stage). */
function restHere(y: number) {
  st.mode = 'idle'
  st.latched = false
  st.resumeTarget = -1
  gest.open = false
  const s = sOf(y)
  if (s > 5.02) { store.stage.rest = 5; replaceHash(5); jr.lastAnnounced = 0; return }
  const k = clamp(Math.round(s), 0, 5)
  settle(k, 'scroll')
  // resting between chapters: the wave keeps the origin it was latched with (a drag's stays under the finger)
  if (Math.abs(s + st.over.x - k) > 0.002) st.latched = true
}

function scheduleAnnounce(k: number, source: Source) {
  if (k < 1 || k > 4) { jr.lastAnnounced = 0; jr.announceAt = 0; return }
  if (source === 'slider') { jr.lastAnnounced = k; jr.announceAt = 0; return } // the slider's own value speaks
  if (k === jr.lastAnnounced) return
  jr.announceK = k
  jr.announceAt = now() + 0.4
}

function replaceHash(k: number) {
  try {
    const id = k >= 1 && k <= 4 ? ERA_IDS[k - 1] : ''
    const cur = location.hash.slice(1)
    if (id) { if (cur !== id) history.replaceState(history.state, '', '#' + id) }
    else if ((ERA_IDS as string[]).includes(cur)) history.replaceState(history.state, '', location.pathname + location.search)
  } catch { /* sandboxed history */ }
}

// ---- navigation API -------------------------------------------------------------------------------------------
/** Go to rest k (0 cover … 4 VIJAY, 5 end of the stage). Sprung and velocity-continuous; instant under reduced motion. */
export function navigate(k: number, source: Source = 'api') {
  const l = lenisOk()
  if (!jr.ready || !l) { st.pendingNav = k; return }
  if (st.mode === 'dragging') return
  const target = clamp(Math.round(k), 0, 5)
  if (target >= 1 && target <= 4 && jr.value !== target) { jr.value = target; jr.valueSeq++ }
  if (store.flags.reduced) {
    st.over.x = st.over.v = 0
    store.stage.overshoot = 0
    write(yOf(target))
    st.prevY = st.lastY
    settle(target, source)
    return
  }
  if (st.mode !== 'snapping') {
    st.spring.x = l.scroll
    st.spring.v = st.mode === 'scrolling' || st.mode === 'inertia' ? freshV() : 0
  }
  startSnap(target, source)
}

/** Step one chapter from the current rest (or the in-flight target). */
export function step(dir: 1 | -1, source: Source = 'key', lo = 0, hi = 5) {
  const stg = store.stage
  const inflight = st.mode === 'snapping' ? st.target : null
  // just below the stage's end (a native ↓ nudged the match desk up a few px): ↑ goes back to VIJAY, not to the end
  if (dir < 0 && inflight === null && stg.sRaw > 4 && stg.sRaw <= 5.05) { navigate(Math.max(lo, 4), source); return }
  navigate(stepFrom(stg.sRaw, stg.rest, inflight, dir, lo, hi), source)
}

/** "Take the throw": at VIJAY it bumps throw.request (M4); elsewhere it goes to VIJAY first, then bumps on arrival. */
export function requestThrow() {
  const stg = store.stage
  if (st.mode === 'idle' && stg.rest === 4 && Math.abs(stg.sRaw - 4) < 1e-3) { store.throw.request++; return }
  st.pendingThrow = true
  navigate(4, 'key')
}

/**
 * Focus must never stay on a control that just went invisible (an inactive chapter's CTA at tabindex −1, a rail stop
 * that hid): Enter would fire it unseen. If focus is inside `container`, hand it to #wall-slider, whose ring traces
 * the wall and whose arrow keys keep stepping chapters. preventScroll: the slider lives in the sticky stage layer.
 */
export function rescueFocus(container: Element) {
  const a = document.activeElement
  if (!a || a === document.body || !container.contains(a)) return
  const s = document.getElementById('wall-slider')
  if (s && s !== a) s.focus({ preventScroll: true })
  else (a as HTMLElement).blur?.()
}

/** In-page anchor travel on the `travel` ease (§2.4), then focus the target for keyboard and screen-reader users. */
export function travelTo(hash: string): boolean {
  const l = getLenis()
  const el = hash.startsWith('#') ? document.getElementById(hash.slice(1)) : null
  if (!l || !el) return false
  const dy = el.getBoundingClientRect().top
  const done = () => {
    const f = el.querySelector<HTMLElement>('[data-focus-target]') ?? el
    if (!f.hasAttribute('tabindex') && !f.matches('a[href], button, input, select, textarea')) f.setAttribute('tabindex', '-1')
    f.focus({ preventScroll: true })
  }
  l.scrollTo(el, { duration: travelDuration(dy), easing: gsap.parseEase('travel') as (t: number) => number, force: true, onComplete: done })
  try { history.replaceState(history.state, '', hash) } catch { /* ignore */ }
  return true
}

/** Keys on #wall-slider (APG slider: Right/Up/PageUp increase, Left/Down/PageDown decrease, Home/End, 1–4). */
export function sliderKey(e: KeyboardEvent) {
  if (e.altKey || e.ctrlKey || e.metaKey) return
  const stg = store.stage
  const inflight = st.mode === 'snapping' ? st.target : null
  let target = -1
  switch (e.key) {
    case 'ArrowRight': case 'ArrowUp': case 'PageUp': target = stepFrom(stg.sRaw, stg.rest, inflight, 1, 1, 4); break
    case 'ArrowLeft': case 'ArrowDown': case 'PageDown':
      if (stg.rest === 0 && inflight === null) { e.preventDefault(); return } // the cover: nothing below AADI
      target = stepFrom(stg.sRaw, stg.rest, inflight, -1, 1, 4); break
    case 'Home': target = 1; break
    case 'End': target = 4; break
    case '1': case '2': case '3': case '4': target = +e.key; break
    default: return
  }
  e.preventDefault()
  markInput()
  // an unchanged slider value (cover → AADI) is not spoken by the slider, so let the live region say it
  navigate(target, target === jr.value ? 'key' : 'slider')
}

// ---- events -----------------------------------------------------------------------------------------------------
const FIELD = 'input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="radiogroup"], [role="radio"], ' +
  '[role="tablist"], [role="tab"], [role="slider"]:not(#wall-slider), [role="spinbutton"], [role="listbox"], [role="menu"], ' +
  '[role="menubar"], [role="grid"], [role="combobox"], dialog, [data-journey-keys="off"]'
const ACTIVATES = 'button, a[href], summary, [role="button"], [role="link"], [role="checkbox"], [role="switch"], label'

function onKey(e: KeyboardEvent) {
  if (!jr.ready || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
  const tgt = e.target instanceof Element ? e.target : null
  if (e.key === 'Escape' && st.mode === 'dragging') { drag.cancel = true; drag.released = true; return }
  if (tgt && tgt.closest(FIELD)) return
  if (tgt && tgt.id === 'wall-slider') return // handled by sliderKey on the element
  const k = e.key
  if (k === ' ' || k === 'PageDown' || k === 'PageUp' || k === 'Home' || k === 'End') {
    if (k === ' ' && tgt && tgt.closest(ACTIVATES)) return
    markInput()
    st.lastKind = 'key'; st.nativeOwnerT = st.keyAwaitT = clock() // the browser's scroll animation that follows is this key's
    toScrolling() // native scroll, then snap
    return
  }
  const sRaw = store.stage.sRaw
  const inStage = sRaw < 4.5 || (k === 'ArrowUp' && sRaw < 5.05)
  if (!inStage) {
    // the browser scrolls (and animates) this arrow itself: that movement is this key's, so a snap started by the
    // next key absorbs it instead of being cancelled by it (↓ then a quick ↑ at the stage's end)
    if (k === 'ArrowDown' || k === 'ArrowUp') { st.lastKind = 'key'; st.nativeOwnerT = st.keyAwaitT = clock() }
    return
  }
  switch (k) {
    // → turns the wall and stops at VIJAY, like the slider; ↓ (like Space / PgDn) goes on out of the stage
    case 'ArrowRight': markInput(); step(1, 'key', 0, 4); break
    case 'ArrowDown': markInput(); step(1, 'key'); break
    case 'ArrowLeft': case 'ArrowUp': markInput(); step(-1, 'key'); break
    case '1': case '2': case '3': case '4': markInput(); navigate(+k, 'key'); break
    default: return
  }
  e.preventDefault()
}

/**
 * Every wheel event, through Lenis's virtualScroll hook (it runs before Lenis acts on the event). Bookkeeping of the
 * current gesture; while a snap runs (or a drag holds the page) the event is taken from Lenis: returning false makes
 * Lenis ignore it, and preventDefault stops the browser's own scroll.
 */
function onWheel(d: VirtualScrollData): boolean {
  const e = d.event
  if (e.type !== 'wheel' || !jr.ready || e.ctrlKey) return true // touches; pinch-zoom on a trackpad
  // a scrolling copy column (ChapterCopy 'is-scroll') takes the wheel while it can still scroll that way (Lenis then
  // leaves the event to the browser through `prevent`); at its ends the wheel is the page's, as anywhere on the stage
  nestedCol = null
  const col = e.target instanceof Element ? e.target.closest<HTMLElement>('.jr-chapters.is-scroll') : null
  if (col && d.deltaY !== 0) {
    const room = d.deltaY > 0 ? col.scrollHeight - col.clientHeight - col.scrollTop : col.scrollTop
    if (room > 0.5) { nestedCol = col; return true }
  }
  const l = getLenis()
  if (!l) return true
  const w = e as WheelEvent
  // the delta Lenis scrolls by (deltaMode and wheelMultiplier applied): the dominant axis while side-swipes turn the wall
  const both = l.options.gestureOrientation === 'both'
  const side = both && Math.abs(d.deltaX) > Math.abs(d.deltaY)
  if (!both && d.deltaY === 0) return true // a sideways wheel below the stage: Lenis ignores it too
  const delta = side ? d.deltaX : d.deltaY
  markInput()
  st.lastKind = 'wheel'
  const t = w.timeStamp > 0 ? w.timeStamp / 1000 : clock()
  if (!gest.open || t - gest.t >= JOURNEY.quietS) {
    // a new gesture. If the previous one has not been handed to the snap yet (no frame ran in the quiet gap: a busy
    // main thread), hand it over now, so this gesture is judged against that snap exactly as on a fast device.
    if (gest.open && (st.mode === 'scrolling' || st.mode === 'inertia')) idleCheck(l, l.scroll, JOURNEY.quietS)
    gest.open = true; gest.sum = 0; gest.notch = false; gest.applied = false
  }
  gest.t = t
  gest.sum += delta
  if (isNotch(side ? w.deltaX : w.deltaY, w.deltaMode)) gest.notch = true
  if (st.mode === 'dragging' || (st.mode === 'snapping' && wheelDuringSnap(l, delta))) {
    if (w.cancelable) w.preventDefault()
    return false
  }
  toScrolling()
  return true
}

/**
 * A wheel gesture while a snap runs (J2). Until it passes its commit it only keeps the target; past it, once per
 * gesture, the target moves on or back (fsm.wheelRetarget) and the spring carries its velocity into the new target.
 * Returns false to hand the event to Lenis instead: going on down past the stage's end (the page scrolls on into the
 * match desk, with the spring's speed folded into the glide).
 */
function wheelDuringSnap(l: Lenis, delta: number): boolean {
  if (gest.applied) return true
  const commit = (gest.notch ? JOURNEY.commit.notch : JOURNEY.commit.scroll) * store.view.U
  if (Math.abs(gest.sum) <= commit) return true
  gest.applied = true
  const dir = gest.sum > 0 ? 1 : -1
  if (dir > 0 && st.target >= 5) {
    // leave the stage: a Lenis glide from here whose starting speed is the spring's plus this event's
    const lam = Math.max(0.01, l.options.lerp) * 60, v = Math.max(0, st.spring.v)
    st.mode = 'scrolling'
    l.scrollTo(l.scroll + v / lam + delta, { programmatic: false, lerp: l.options.lerp })
    return true
  }
  retarget(wheelRetarget(sOf(st.spring.x), st.target, dir))
  return true
}

function onTouch(e: TouchEvent) {
  st.touches = e.touches.length
  if (!jr.ready) return
  markInput()
  st.lastKind = 'touch'
  if (e.type === 'touchstart') {
    // the finger catches a running snap (the page stops under it); released without moving the page, it carries on
    if (st.mode === 'snapping' && st.resumeTarget < 0) { st.resumeTarget = st.target; st.resumeY = getLenis()?.scroll ?? 0 }
    toScrolling()
  } else if (st.touches === 0) st.nativeOwnerT = clock() // the fling that follows is this touch's
}

function wallUAt(x: number, y: number) {
  const w = store.slots.wall
  return { u: w.w > 0 ? (x - w.x) / w.w : 0.5, v: w.h > 0 ? (y - stickyTop() - w.y) / w.h : 0.5 }
}

function pushSample(tMs: number, x: number) {
  sampT[sampHead] = tMs; sampX[sampHead] = x
  sampHead = (sampHead + 1) % NS
  if (sampCount < NS) sampCount++
}

function onPointerDown(e: PointerEvent) {
  if (!jr.ready || !e.isPrimary) return
  if (drag.id !== -1) { if (drag.locked) return; drag.id = -1 } // a stale candidate (lost pointerup): start over
  if (e.pointerType === 'mouse' && e.button !== 0) return
  const tgt = e.target instanceof Element ? e.target : null
  if (!tgt || !(tgt === hitEl || tgt.closest('[data-jr-drag]'))) return
  markInput()
  drag.id = e.pointerId
  drag.touch = e.pointerType !== 'mouse'
  drag.candidate = true; drag.locked = false; drag.released = false; drag.cancel = false
  drag.x0 = drag.x = e.clientX; drag.y0 = e.clientY; drag.t0 = e.timeStamp
  // the chapter a flick counts from: the in-flight target if we caught a snap (touchstart cancels the spring before
  // the lock, so read it now), else the rest
  drag.basis = st.mode === 'snapping' ? st.target : store.stage.rest
  const w = wallUAt(e.clientX, e.clientY)
  drag.u0 = clamp01(w.u)
  sampHead = 0; sampCount = 0
  pushSample(e.timeStamp, e.clientX)
  store.pointer.down = true
  store.pointer.kind = e.pointerType as 'mouse' | 'touch' | 'pen'
  if (tgt === hitEl && e.pointerType === 'mouse') {
    e.preventDefault() // no text selection (and no compat mousedown)…
    // …which also cancels the browser's own blur: a press on the bare stage leaves whatever had focus (the wall slider
    // with its ring and key hint), exactly as a click on any non-focusable part of a page would
    const a = document.activeElement
    if (a instanceof HTMLElement && a !== document.body) a.blur()
  }
}

function lock(e: PointerEvent) {
  const stg = store.stage
  if (stg.sRaw >= 4.2) { drag.candidate = false; return } // the stage is leaving: drags only while s < 4.2
  drag.locked = true
  drag.candidate = false
  drag.xRef = e.clientX
  // one scale for the whole gesture: as s moves, the wall slot grows from its hero to its chapter size, and a live width
  // would slide the page under a finger held perfectly still
  drag.w = dragWidth()
  st.resumeTarget = -1
  // grab exactly where the wall is: un-rubber a returning overshoot (over = .5·tanh(excess/.5))
  const o = clamp(st.over.x / INPUT.overshoot, -0.999, 0.999)
  drag.sRef = stg.sRaw + INPUT.overshoot * Math.atanh(o)
  drag.excess = 0
  st.mode = 'dragging'
  st.source = 'drag'
  try { hitEl?.setPointerCapture(e.pointerId) } catch { /* not capturable (already released) */ }
  document.documentElement.classList.add('jr-grabbing')
}

function onPointerMove(e: PointerEvent) {
  if (e.pointerType !== 'touch' || drag.id === e.pointerId) {
    if (ptr.has) { ptr.fdx += e.clientX - ptr.x; ptr.fdy += e.clientY - ptr.y }
    ptr.x = e.clientX; ptr.y = e.clientY; ptr.has = true; ptr.inside = true
    store.pointer.kind = e.pointerType as 'mouse' | 'touch' | 'pen'
    store.pointer.lastMove = now()
  }
  if (e.pointerId !== drag.id) return
  drag.x = e.clientX
  // every sample the browser coalesced into this event (rAF-aligned pointermove), for an honest release velocity
  const co = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : null
  if (co && co.length > 1) for (let i = 0; i < co.length; i++) pushSample(co[i].timeStamp, co[i].clientX)
  else pushSample(e.timeStamp, e.clientX)
  if (drag.candidate && !drag.locked) {
    const r = lockAxis(e.clientX - drag.x0, e.clientY - drag.y0, drag.touch)
    if (r === 'drag') lock(e)
    else if (r === 'reject') drag.candidate = false
  }
}

function endPointer(e: PointerEvent, cancelled: boolean) {
  if (e.pointerId !== drag.id) return
  const P = store.pointer
  if (drag.locked) {
    drag.vPx = cancelled ? 0 : releaseVelocity(sampT, sampX, sampCount, sampHead, e.timeStamp)
    drag.released = true
    drag.clickGuardUntil = performance.now() + 350
  } else if (!cancelled && drag.candidate) {
    const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0
    if (dx * dx + dy * dy < 64 && e.timeStamp - drag.t0 < 350) {
      const w = wallUAt(e.clientX, e.clientY)
      if (w.u >= 0 && w.u <= 1 && w.v >= 0 && w.v <= 1) { P.tapT = now(); P.tapU = clamp01(w.u) }
    }
  }
  drag.id = -1
  drag.candidate = false
  P.down = false
  if (e.pointerType === 'touch') ptr.inside = false
  document.documentElement.classList.remove('jr-grabbing')
}
const onPointerUp = (e: PointerEvent) => endPointer(e, false)
const onPointerCancel = (e: PointerEvent) => endPointer(e, true)
const onLostCapture = (e: PointerEvent) => { if (drag.locked && e.pointerId === drag.id) endPointer(e, true) }
const onClickGuard = (e: MouseEvent) => {
  if (performance.now() < drag.clickGuardUntil) { e.preventDefault(); e.stopPropagation(); drag.clickGuardUntil = 0 }
}
const onLeave = () => { ptr.inside = false }
const onBlur = () => {
  st.touches = 0
  if (drag.id !== -1) {
    if (drag.locked) { drag.vPx = 0; drag.released = true }
    drag.id = -1; drag.candidate = false; store.pointer.down = false
    document.documentElement.classList.remove('jr-grabbing')
  }
}

function eraFromHash(): number {
  const i = (ERA_IDS as string[]).indexOf(location.hash.slice(1).toLowerCase())
  return i < 0 ? 0 : i + 1
}
const onHash = () => { const k = eraFromHash(); if (k) navigate(k, 'link') }

// ---- geometry ---------------------------------------------------------------------------------------------------
function measure() {
  geom.stageH = journeyEl?.offsetHeight ?? 0
  geom.stickyH = stickyEl?.offsetHeight ?? window.innerHeight
}
/** Viewport y of the sticky stage layer (0 while pinned, negative once the stage scrolls away). */
function stickyTop() {
  const l = getLenis(), y = l ? l.scroll : window.scrollY, top = store.view.stageTop
  return Math.max(top - y, Math.min(0, top + geom.stageH - geom.stickyH - y))
}
const dragWidth = () => store.view.layout === 'phone' ? store.view.w : Math.max(120, store.slots.wall.w || store.view.w * 0.32)

// ---- systems ------------------------------------------------------------------------------------------------------
function inputSystem(_t: number, dt: number) {
  const P = store.pointer
  if (dt > 1e-4) {
    const k = 1 - Math.exp(-dt / 0.045)
    P.vx += (ptr.fdx / dt - P.vx) * k
    P.vy += (ptr.fdy / dt - P.vy) * k
    if (Math.abs(P.vx) < 0.5) P.vx = 0
    if (Math.abs(P.vy) < 0.5) P.vy = 0
  }
  ptr.fdx = 0; ptr.fdy = 0
  if (!ptr.has) return
  const v = store.view
  P.x = ptr.x; P.y = ptr.y
  P.nx = ptr.inside && v.w ? clamp((ptr.x / v.w) * 2 - 1, -1, 1) : 0
  P.ny = ptr.inside && v.h ? clamp(1 - (ptr.y / v.h) * 2, -1, 1) : 0
  const ys = ptr.y - stickyTop()
  P.inStage = ptr.inside && ys >= 0 && ys <= geom.stickyH && store.stage.sRaw < 5
  const w = store.slots.wall
  const u = w.w > 0 ? (ptr.x - w.x) / w.w : 0.5, vv = w.h > 0 ? (ys - w.y) / w.h : 0.5
  P.overWall = P.inStage && u >= 0 && u <= 1 && vv >= 0 && vv <= 1
  P.wallU = clamp01(u); P.wallV = clamp01(vv)
  const grab = jr.ready && P.overWall && P.kind === 'mouse' && store.stage.sRaw < 4.2
  if (grab !== ptr.grab && hitEl) { ptr.grab = grab; hitEl.classList.toggle('is-grab', grab) }
}

function fsmSystem(_t: number, dt: number) {
  const l = lenisOk()
  if (!l) return
  const flags = store.flags
  const y = l.scroll
  if (st.prevY !== st.prevY) st.prevY = st.lastY = y
  const inst = dt > 1e-4 ? (y - st.prevY) / dt : 0
  if (Math.abs(y - st.prevY) > 0.5) st.lastMoveT = clock()
  st.prevY = y
  st.vPx += (inst - st.vPx) * 0.5
  if (Math.abs(st.vPx) < 0.05) st.vPx = 0
  if (!jr.ready) { publish(y); return }

  // Someone else moved the page under us: a native scroll (touch, keys, scrollbar) shows up as a position change;
  // a wheel or another module's smooth scroll as a running Lenis animation ('smooth' is never set by our writes,
  // which reset Lenis, nor by native scroll events).
  const ext = Math.abs(y - st.lastY)
  const smooth = l.isScrolling === 'smooth', glided = smooth || st.lenisSmooth
  st.lenisSmooth = smooth
  // A native scroll that follows a touchend or a scrolling key is that input's own fling or animation: while a snap runs
  // it is absorbed, never a reason to cancel. Before the snap: a touch fling is taken over 120 ms after the touchend
  // (J2), but a key's animation (Space, PgDn: the browser knows where it lands) and any other native scroll (a
  // scrollbar) count as input while they move, so the snap waits for them to run out.
  const ownerAge = clock() - st.nativeOwnerT
  const owned = (st.lastKind === 'touch' || st.lastKind === 'key') && ownerAge < OWN_S
  if (ext > 0.5 && !glided) st.keyAwaitT = -1e9 // the key's scroll has begun: from here on it is waited out as it moves
  if (ext > 0.5 && !glided && !(st.lastKind === 'touch' && ownerAge < OWN_S)) st.lastNativeT = clock()
  if (st.mode === 'snapping') {
    if (smooth) toScrolling() // another module's smooth scroll (an anchor travel): it wins
    else if (ext > 1) {
      if (owned) st.spring.x = y // a fling still pushing: absorbed, the spring keeps its target and velocity
      else toScrolling()
    }
  } else if (st.mode === 'idle' && ext > 0.5) toScrolling()

  switch (st.mode) {
    case 'dragging': {
      if (drag.released) { release(y); break }
      const sDrag = drag.sRef + dragDelta(drag.x - drag.xRef, drag.w)
      rubberBand(sDrag, rb)
      drag.excess = sDrag - rb.s
      st.over.x = rb.over; st.over.v = 0
      write(yOf(rb.s))
      break
    }
    case 'snapping': {
      const yT = yOf(st.target), x0 = st.spring.x
      springTo(st.spring, yT, SPRING.SCROLL, dt)
      // a jump of two chapters or more (rail, digit keys, links, a retarget) travels at most SWEEP.vmax chapters/s: the
      // pace the wall's prisms sweep at (M2 slew-limits its input to the same speed), so page and wall move together.
      // A flick's own release speed is left alone (the wall limits itself; braking the page would read as a snag).
      const vmax = SWEEP.vmax * store.view.U
      if (st.source !== 'drag' && Math.abs(st.target - store.stage.rest) >= 2 && Math.abs(st.spring.v) > vmax) {
        st.spring.v = Math.sign(st.spring.v) * vmax
        st.spring.x = x0 + st.spring.v * dt
      }
      const overRest = Math.abs(st.over.x) < 1e-4 && Math.abs(st.over.v) < 2e-3
      if (springAtRestPx(yT - st.spring.x, st.spring.v) && overRest) {
        st.spring.x = yT; st.over.x = 0; st.over.v = 0
        write(yT)
        settle(st.target, st.source)
      } else write(st.spring.x)
      break
    }
    case 'scrolling': case 'inertia':
      idleCheck(l, y, clock() - Math.max(st.lastInputT, st.lastNativeT))
      break
    default: break
  }

  // the rubber band returns on the UI spring
  if (st.mode !== 'dragging' && (st.over.x !== 0 || st.over.v !== 0)) {
    if (flags.reduced) { st.over.x = 0; st.over.v = 0 }
    else {
      springTo(st.over, 0, SPRING.UI, dt)
      if (Math.abs(st.over.x) < 1e-4 && Math.abs(st.over.v) < 2e-3) { st.over.x = 0; st.over.v = 0 }
    }
  }
  publish(l.scroll)
}

/** scrolling / inertia: keep scrolling, run out, rest, or hand over to the snap (takeOver). `quiet` in seconds. */
function idleCheck(l: Lenis, y: number, quiet: number) {
  const flags = store.flags, sRaw = sOf(y)
  const q = idleIn
  q.quiet = clock() - st.keyAwaitT < KEY_WAIT_S ? 0 : quiet
  q.vFrame = freshV() / 60
  q.held = st.touches > 0 || store.pointer.down
  // an anchor travel (Lenis keeps targetScroll on the animated value for programmatic scrolls; a wheel lerp
  // keeps its far target) must land before anything snaps
  q.programmatic = l.isScrolling === 'smooth' && Math.abs(l.targetScroll - l.animatedScroll) < 1
  if (q.programmatic) st.travelled = true
  // On touch/coarse devices, never hijack native touch momentum across the sRaw >= 4.02 unpin boundary into #match-desk.
  const touchBoundary = (st.lastKind === 'touch' || store.view.coarse) && sRaw >= 4.02
  q.snap = flags.snap && !flags.reduced && sRaw < 5 && !touchBoundary
  const d = idleDecision(q)
  if (d === 'scrolling' || d === 'inertia') st.mode = d
  else if (d === 'snap') { if (!takeOver(l, y)) st.mode = 'inertia' } // a landing below the stage runs out first
  else restHere(y)
}

function release(y: number) {
  drag.released = false
  drag.locked = false
  const flags = store.flags, U = store.view.U
  const vPx = drag.vPx
  const vS = -vPx / (INPUT.dragScale * drag.w)
  const sVis = sOf(y) + st.over.x
  st.spring.x = y
  if (Math.abs(drag.excess) > 1e-6) { st.over.v = vS * rubberSlope(drag.excess); st.spring.v = 0 }
  else { st.over.v = 0; st.spring.v = vS * U }
  const target = drag.cancel ? drag.basis : flickTarget(sVis, drag.basis, vS, vPx)
  drag.cancel = false
  if (flags.reduced) {
    st.over.x = 0; st.over.v = 0
    write(yOf(target))
    settle(target, 'drag')
    return
  }
  if (!flags.snap) { st.mode = 'scrolling'; st.lastInputT = clock(); return } // ?snap=0: stay where released
  startSnap(target, 'drag')
}

function publish(y: number) {
  st.lastY = y
  const stg = store.stage
  stg.overshoot = st.over.x
  const sNow = sOf(y) + st.over.x
  // wave origin: latched when s leaves its rest; wallU under the finger when dragging, else the right edge
  if (!st.latched && Math.abs(sNow - stg.rest) > 0.002) {
    st.latched = true
    stg.origin = st.mode === 'dragging' ? drag.u0 : 1
  }
  stg.mode = st.mode
  stg.target = st.mode === 'snapping' ? st.target : NaN // the wall sweeps jumps of 2+ chapters once (M2)
  stg.settled = st.mode === 'idle' && Math.abs(sNow - stg.rest) < 1e-4
  // trackpad side-swipes turn the wall while the stage is in view
  const l = getLenis()
  const o = sNow < 4.5 ? 'both' : 'vertical'
  if (l && o !== st.orient) { st.orient = o; l.options.gestureOrientation = o }
}

// ---- lifecycle ----------------------------------------------------------------------------------------------------
let started = 0
/** Start the journey input (called by StageHit on mount). Returns a cleanup. Idempotent. */
export function startJourney(hit: HTMLElement): () => void {
  started++
  hitEl = hit
  stickyEl = hit.closest('.stage__sticky')
  journeyEl = document.getElementById('journey')
  measure()
  const host = stickyEl ?? hit
  const opts = { passive: true } as const
  host.addEventListener('pointerdown', onPointerDown)
  window.addEventListener('pointermove', onPointerMove, opts)
  window.addEventListener('pointerup', onPointerUp, opts)
  window.addEventListener('pointercancel', onPointerCancel, opts)
  hit.addEventListener('lostpointercapture', onLostCapture)
  window.addEventListener('click', onClickGuard, true)
  document.documentElement.addEventListener('pointerleave', onLeave)
  window.addEventListener('blur', onBlur)
  // wheels go through Lenis's virtualScroll hook (chained after any hook already installed): it runs before Lenis acts
  const lenis = getLenis()
  const prevHook = lenis?.options.virtualScroll
  const hook = (d: VirtualScrollData) => (prevHook && prevHook(d) === false ? false : onWheel(d))
  if (lenis && started === 1) lenis.options.virtualScroll = hook
  const prevPrevent = lenis?.options.prevent
  const prevent = (node: HTMLElement) => node === nestedCol || (typeof prevPrevent === 'function' && prevPrevent(node))
  if (lenis && started === 1) lenis.options.prevent = prevent
  window.addEventListener('touchstart', onTouch, opts)
  window.addEventListener('touchend', onTouch, opts)
  window.addEventListener('touchcancel', onTouch, opts)
  window.addEventListener('keydown', onKey)
  window.addEventListener('hashchange', onHash)
  const offs = [
    addSystem('input', inputSystem, 'input'),
    addSystem('motion', fsmSystem, 'fsm'),
    setGotoHandler(s => {
      if (Math.abs(s - Math.round(s)) < 1e-6) { navigate(Math.round(s), 'api'); return }
      // a fractional goto (debug scrubber): jump there and stay
      st.mode = 'idle'; st.over.x = st.over.v = 0
      write(yOf(clamp(s, 0, 5)))
    }),
    on('resize', () => {
      measure()
      const l = getLenis()
      if (l && st.mode === 'snapping') { st.spring.x = l.scroll; st.spring.v = 0 }
      if (l) { st.prevY = l.scroll; st.lastY = l.scroll }
    }),
  ]
  const begin = () => {
    if (jr.ready) return
    jr.ready = true
    const l = getLenis()
    if (l) { st.prevY = l.scroll; st.lastY = l.scroll }
    const k = eraFromHash()
    const pending = st.pendingNav
    st.pendingNav = -1
    if (k) navigate(k, 'link')
    else if (pending >= 0) navigate(pending, 'api')
  }
  if (store.flags.preloaderDone) begin()
  else offs.push(on('ready', begin))

  const w = window as Window
  w.__urja = w.__urja ?? ({} as NonNullable<Window['__urja']>)
  w.__urja.m1 = {
    navigate, step, requestThrow,
    state: () => ({ mode: st.mode, rest: store.stage.rest, target: st.target, source: st.source,
      overshoot: +st.over.x.toFixed(4), s: +store.stage.s.toFixed(4), sRaw: +store.stage.sRaw.toFixed(4),
      origin: store.stage.origin, settled: store.stage.settled, value: jr.value, vPx: Math.round(st.vPx),
      gesture: { open: gest.open, sum: Math.round(gest.sum), notch: gest.notch, applied: gest.applied } }),
    eras: ERAS.map(e => e.id),
  }

  return () => {
    if (--started > 0) return
    host.removeEventListener('pointerdown', onPointerDown)
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', onPointerUp)
    window.removeEventListener('pointercancel', onPointerCancel)
    hit.removeEventListener('lostpointercapture', onLostCapture)
    window.removeEventListener('click', onClickGuard, true)
    document.documentElement.removeEventListener('pointerleave', onLeave)
    window.removeEventListener('blur', onBlur)
    if (lenis && lenis.options.virtualScroll === hook) lenis.options.virtualScroll = prevHook
    if (lenis && lenis.options.prevent === prevent) lenis.options.prevent = prevPrevent
    window.removeEventListener('touchstart', onTouch)
    window.removeEventListener('touchend', onTouch)
    window.removeEventListener('touchcancel', onTouch)
    window.removeEventListener('keydown', onKey)
    window.removeEventListener('hashchange', onHash)
    offs.forEach(f => f())
    hitEl = null
  }
}
