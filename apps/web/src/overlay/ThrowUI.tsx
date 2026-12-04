// The Throw's DOM side (DESIGN.md §4.7): the grip, its coaching, the result, the phone distance strip, the live region.
//   grip      a button over P0 (projected every tick in the 'dom' phase; 64 px, 48 px on phone), touch-action none.
//             A gesture is classified after 10 px: a throw only when it heads up-left (15°–85° above the leftward
//             horizontal). Then the javelin pulls along its line (UI spring) and the release velocity over the last
//             100 ms sets the throw; under 400 px/s it says "Flick harder" and the javelin springs back. Anything else is
//             handed back to the stage without a word: a vertical touch drag pans the page under the finger (and flings
//             on, as a native swipe would; the journey FSM sees an outside scroll and snaps), a rightward one steps back a
//             chapter, a flat leftward one gets "Flick up and to the left" (at VIJAY there is no next chapter: on the
//             wall that swipe only rubber-bands).
//   keyboard  hold Space or Enter to charge (1.1 s ring), ↑/↓ change the angle by 2°, release to throw, Esc cancels.
//             A launch from the keyboard moves focus to a hidden "Throw in flight…" status, then to "Throw again".
//   AT click  a click with detail 0 (screen readers, voice and switch control) throws a preset, full-ish release.
//   coaching  first arrival: "Grip & flick ↖" for 2.5 s (app time) once the stage is at rest, gone at the first touch of
//             the grip; the keys pill only while the grip has keyboard focus. "Take the throw" (M1 bumps
//             throw.request) clears a shown result, brings the grip to hand and — for a pointer activation — pulses it
//             twice on the UI spring, nudges the javelin out, shows the hint again and, on phone, a toast at the grip.
//   result    desktop: "YOU · 78.40 m" (Labels) + a panel under the wall; phone: a broadcast-style distance strip in the
//             photo's bottom band (0–100 m, the 87.58 record tick; a javelin glyph flies along it in step with the
//             flight, sticks on the QUIVER spring with a puff of dust; YOU at its mark) + a bottom sheet.
//   no WebGL  the throw becomes a static record.
// Scale, visibility and the strip ride springs / damps in the loop; React state changes only on discrete events
// (landing, reset, a toast, a layout switch).
import {
  useCallback, useEffect, useLayoutEffect, useRef, useState,
  type KeyboardEvent as RKeyboardEvent, type PointerEvent as RPointerEvent, type MouseEvent as RMouseEvent,
} from 'react'
import gsap from 'gsap'
import { store } from '../core/store'
import { on } from '../core/events'
import { addSystem } from '../core/loop'
import { getLenis } from '../core/scroll'
import { SPRING, EASE, travelDuration } from '../core/motion'
import { springTo, smoothstep, clamp, damp } from '../core/math'
import { THROW } from '../core/scene'
import {
  releaseSpeed, releaseAngle, flickAlong, flickAngle, chargeToAlong, launch, resetThrow, resultText, REST_AXIS, LINE_DEG,
  SLIDE, LIFT,
} from '../gl/marking/ballistics'
import { projectPx, parabolaY } from '../gl/marking/shapes'
import { viewCam, VIEW } from '../gl/marking/Marking'
import { TS, throwCtx, onThrow, throwLive } from '../gl/marking/Javelin'
import { step as journeyStep } from '../journey/input'
import { HINTS } from './hints'
import './overlay.css'

const CHARGE_S = 1.1
/** Coaching durations (app time: the loop's clamped dt, the clock every spring here runs on). */
const HINT_S = 2.5, PULSE_UP = 0.24, PULSE_S = 0.9, NUDGE_S = 0.45
/** Gesture classes. */
const G_NONE = 0, G_THROW = 1, G_PAN = 2, G_RIGHT = 3, G_LEFT = 4, G_IGNORE = 5
const DEG = Math.PI / 180
const IMMEDIATE = { immediate: true, force: true } as const
/** QA: how the last pointer gesture was measured. */
const lastFlick = { n: 0, ms: 0, vx: 0, vy: 0, total: 0, along: 0, deg: 0, dts: [] as number[], stalled: false, cls: 0 }
const P = new Float64Array(3), Q = new Float64Array(3)
const VEL = { vx: 0, vy: 0, ms: 0, n: 0, stalled: false }
/** QA: the strip glyph's mark (px along the scale) per app frame of the last throw. */
const TRACE = new Float32Array(64)

/** Smooth anchor jump with the 'travel' ease (time-driven, allowed for anchor jumps). */
function travelTo(hash: string) {
  const el = document.querySelector<HTMLElement>(hash)
  if (!el) return false
  const lenis = getLenis()
  const dy = el.getBoundingClientRect().top
  const focus = () => { if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1'); el.focus({ preventScroll: true }) }
  if (lenis && !store.flags.reduced) {
    const ease = gsap.parseEase(EASE.travel.ease)
    lenis.scrollTo(el, { duration: travelDuration(dy), easing: (t: number) => ease(t), force: true, onComplete: focus })
  } else {
    if (lenis) lenis.scrollTo(el, { immediate: true, force: true }); else el.scrollIntoView()
    focus()
  }
  history.replaceState(null, '', hash)
  return true
}

/** The gesture class once it has moved 10 px: (dx, dy) screen px, y down. */
function classify(dx: number, dy: number, touch: boolean) {
  const deg = Math.atan2(-dy, -dx) / DEG // 0 = flat to the left, 90 = straight up
  if (dx < 0 && dy < 0 && deg >= 15 && deg <= 85) return G_THROW
  if (Math.abs(dy) > Math.abs(dx)) return touch ? G_PAN : G_IGNORE // a mouse drag never scrolls a page
  return dx > 0 ? G_RIGHT : G_LEFT
}

export function ThrowUI() {
  const [webgl, setWebgl] = useState(store.flags.webgl)
  useEffect(() => on('webgl', () => setWebgl(store.flags.webgl)), [])
  return webgl ? <ThrowLive /> : <ThrowRecord />
}

// ---- the live throw ----------------------------------------------------------------------------------------------
/** A toast keeps its text and style while it fades out (`on` false), so it never shrinks to an empty pill. */
type Toast = { text: string; n: number; coach: boolean; on: boolean }
function ThrowLive() {
  const root = useRef<HTMLDivElement>(null)
  const grip = useRef<HTMLButtonElement>(null)
  const ring = useRef<SVGCircleElement>(null)
  const aim = useRef<HTMLDivElement>(null)
  const aimDeg = useRef<HTMLSpanElement>(null)
  const hint = useRef<HTMLParagraphElement>(null)
  const hintPtr = useRef<HTMLSpanElement>(null)
  const hintKeys = useRef<HTMLSpanElement>(null)
  const toastEl = useRef<HTMLParagraphElement>(null)
  const live = useRef<HTMLParagraphElement>(null)
  const status = useRef<HTMLParagraphElement>(null)
  const again = useRef<HTMLButtonElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  const scale = useRef<HTMLDivElement>(null)
  const mark = useRef<HTMLDivElement>(null)
  const jav = useRef<HTMLSpanElement>(null)
  const dust = useRef<HTMLSpanElement>(null)
  const you = useRef<HTMLSpanElement>(null)
  const [result, setResult] = useState<number | null>(null)
  const [armedUi, setArmedUi] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [toast, setToast] = useState<Toast | null>(null)
  const [phone, setPhone] = useState(store.view.layout === 'phone')
  // interaction state (never React state)
  const s = useRef({
    pid: -1, x0: 0, y0: 0, xs: new Float64Array(16), ys: new Float64Array(16), ts: new Float64Array(16), n: 0,
    cls: G_NONE, touch: false, yStart: 0, momV: 0, momY: 0,
    charging: false, chargeT0: 0, charge: 0, angle: THROW.angleDeg as number, viaKey: false,
    hover: false, focus: false, scale: { x: 1, v: 0 }, vis: 0, pxPerU: 180, half: 32,
    gx: NaN, gy: NaN, lastScale: -1, lastVis: -1, armedUI: false, lastCharge: -1, lastAim: NaN, lastReq: store.throw.request,
    aimVis: 0, lastAimVis: -1, raw: false,
    // coaching (app-time clocks)
    clock: 0, pending: 0, refocus: 0, pulseMax: 0, hintT0: -1, hintDone: false, coachUntil: -1, pulseT: -1, gx1: NaN, gy1: NaN, still: 0,
    hintMeasured: false, hintCls: '', hintOff: [new Float64Array(4), new Float64Array(4)], toastW: 0, toastH: 0,
    lastTx: NaN, lastTy: NaN, toastOn: false,
    // the phone strip
    traceThrow: -1, traceN: 0,
    stripVis: 0, lastStripVis: -1, lastMark: NaN, lastJy: NaN, lastJa: NaN, lastYou: NaN, youOn: false, stripW: 0, youW: 0,
    stripSlot: new Float64Array(4).fill(-1),
  })

  // landing / reset → React (rare)
  useEffect(() => onThrow(e => {
    if (e === 'landed') {
      setResult(TS.result)
      if (live.current) live.current.textContent = resultText(TS.result)
      const y = you.current
      if (y) { y.textContent = `YOU · ${TS.result.toFixed(2)} m`; s.current.youW = y.offsetWidth }
      // the strip's dust puff (time-driven, like the 3D burst); restarted per landing
      const d = dust.current
      if (d && !store.flags.reduced) { d.classList.remove('is-puff'); void d.offsetWidth; d.classList.add('is-puff') }
    } else if (e === 'reset') {
      setResult(null)
      // left VIJAY mid-flight: focus must not stay on the hidden flight status — the wall slider takes it (as M1 does)
      if (document.activeElement === status.current) document.getElementById('wall-slider')?.focus({ preventScroll: true })
    }
  }), [])
  // a keyboard / assistive throw hands focus to the result's first action
  useEffect(() => { if (result !== null && s.current.viaKey) again.current?.focus({ preventScroll: true }) }, [result])

  useEffect(() => {
    if (!toast) return
    // shown → fades (text kept) → cleared once faded, so the same message again is a change the status region speaks
    const id = toast.on ? window.setTimeout(() => setToast(t => t && { ...t, on: false }), toast.coach ? 3200 : 1800)
      : window.setTimeout(() => setToast(null), 400)
    return () => clearTimeout(id)
  }, [toast])
  // the toast is placed by the loop (above the grip, clamped into the frame): measure it when its text changes
  useLayoutEffect(() => {
    const el = toastEl.current, st = s.current
    st.toastOn = !!toast?.on
    if (el && toast?.on) { st.toastW = el.offsetWidth; st.toastH = el.offsetHeight; st.lastTx = NaN }
  }, [toast])

  // layout (desktop / phone) and the result panel / record position follow the chapter slot (resize only)
  useEffect(() => {
    const put = () => {
      const r = root.current, w = store.slots.wallChapter
      setPhone(store.view.layout === 'phone')
      s.current.hintMeasured = false
      if (grip.current) s.current.half = (grip.current.offsetWidth || 64) / 2
      if (!r) return
      r.style.setProperty('--wall-cx', `${(w.x + w.w / 2).toFixed(1)}px`)
      r.style.setProperty('--wall-top', `${w.y.toFixed(1)}px`)
      r.style.setProperty('--wall-bottom', `${(w.y + w.h).toFixed(1)}px`)
      r.style.setProperty('--wall-w', `${w.w.toFixed(1)}px`)
    }
    put()
    void document.fonts?.ready.then(() => { s.current.hintMeasured = false })
    return on('resize', put)
  }, [])
  useEffect(() => { s.current.half = (grip.current?.offsetWidth || 64) / 2; s.current.hintMeasured = false }, [phone])

  // any new scroll input ends a fling we started
  useEffect(() => {
    const stop = () => { s.current.momV = 0 }
    const o = { passive: true } as const
    window.addEventListener('wheel', stop, o); window.addEventListener('touchstart', stop, o); window.addEventListener('keydown', stop, o)
    return () => { window.removeEventListener('wheel', stop); window.removeEventListener('touchstart', stop); window.removeEventListener('keydown', stop) }
  }, [])

  // per tick: place the grip over P0, springs, coaching, charge ring, aim readout, the phone strip
  useEffect(() => {
    const st = s.current
    /** Hint pill offsets from the grip centre (px), measured once per layout / font load (one forced layout). */
    const measureHint = () => {
      const h = hint.current
      if (!h) return
      const o = h.getBoundingClientRect()
      const spans = [hintPtr.current, hintKeys.current]
      for (let k = 0; k < 2; k++) {
        const e = spans[k], off = st.hintOff[k]
        if (!e) continue
        const r = e.getBoundingClientRect()
        off[0] = r.left - o.left; off[1] = r.top - o.top; off[2] = r.right - o.left; off[3] = r.bottom - o.top
      }
      st.hintMeasured = true
    }
    return addSystem('dom', (t, dt) => {
      const g = grip.current
      if (!g) return
      st.clock += dt
      viewCam()
      const armed = throwLive.on && (TS.phase === 'ready' || TS.phase === 'aim')
      const reduced = store.flags.reduced, isPhone = store.view.layout === 'phone'
      const visT = armed ? (reduced ? TS.fade : smoothstep(0.45, 1, TS.out.x)) : 0
      st.vis = reduced ? visT : damp(st.vis, visT, 0.06, dt)
      if (st.vis < 0.003 && visT === 0) st.vis = 0
      const p0 = throwCtx.p0
      const ok = VIEW.ok && projectPx(VIEW.m, p0[0], p0[1], p0[2], VIEW.W, VIEW.H, P)
      if (ok) {
        projectPx(VIEW.m, p0[0] + REST_AXIS[0] * 0.5, p0[1] + REST_AXIS[1] * 0.5, p0[2], VIEW.W, VIEW.H, Q)
        st.pxPerU = Math.max(20, Math.hypot(Q[0] - P[0], Q[1] - P[1]) * 2)
      }
      // the grip's scale: pressed .9, hover / keyboard focus 1.12, and the coach's two pulses (1 → 1.3 → 1, twice)
      let scaleT = st.pid >= 0 || st.charging ? 0.9 : st.hover || st.focus ? 1.12 : 1
      if (st.pulseT >= 0) {
        st.pulseT += dt
        const k = st.pulseT, idle = st.pid < 0 && !st.charging
        if (st.scale.x > st.pulseMax) st.pulseMax = st.scale.x
        if (k >= PULSE_S) { st.pulseT = -1; if (idle && !reduced) TS.pullTarget = 0 }
        else if (idle) {
          const up = k < PULSE_UP || (k >= 2 * PULSE_UP - 0.04 && k < 3 * PULSE_UP - 0.04)
          scaleT = reduced ? 1.12 : up ? 1.3 : 1 // reduced motion: a steady highlight, no flashing
          if (!reduced) TS.pullTarget = k < NUDGE_S ? 0.1 : 0 // the javelin edges out of the photo, and back
        }
      }
      if (reduced) { st.scale.x = scaleT; st.scale.v = 0 } else springTo(st.scale, scaleT, SPRING.UI, dt)
      const gx = Math.round(P[0] * 4) / 4, gy = Math.round(P[1] * 4) / 4, sc = Math.round(st.scale.x * 1000) / 1000
      if (ok && (gx !== st.gx || gy !== st.gy || sc !== st.lastScale)) {
        st.gx = gx; st.gy = gy; st.lastScale = sc
        g.style.transform = `translate3d(${gx - st.half}px,${gy - st.half}px,0) scale(${sc})`
        if (aim.current) aim.current.style.transform = `translate3d(${gx}px,${gy}px,0)`
        if (hint.current) hint.current.style.transform = `translate3d(${gx}px,${gy}px,0)`
      }
      const vis = Math.round(st.vis * 200) / 200
      if (vis !== st.lastVis) { st.lastVis = vis; g.style.opacity = String(vis) }
      const usable = armed && ok && visT > 0.5
      if (usable !== st.armedUI) {
        st.armedUI = usable
        setArmedUi(usable)
        g.tabIndex = usable ? 0 : -1
        g.toggleAttribute('data-live', usable)
        g.setAttribute('aria-hidden', usable ? 'false' : 'true')
        if (!usable && (st.charging || (st.pid >= 0 && st.cls !== G_PAN))) cancel()
        if (!usable && document.activeElement === g) g.blur() // never leave focus on a control that just hid
        root.current?.classList.toggle('is-armed', usable)
        if (!usable) { st.hintT0 = -1; st.still = 0 }
      }
      // first arrival: the pointer hint, for HINT_S once the grip has come to rest on screen (the stage settled)
      const moved = Math.abs(gx - st.gx1) + Math.abs(gy - st.gy1)
      st.gx1 = gx; st.gy1 = gy
      st.still = usable && moved < 0.5 && store.stage.mode === 'idle' ? st.still + dt : 0
      if (usable && st.hintT0 < 0 && !st.hintDone && TS.throws === 0 && st.still > 0.15) st.hintT0 = st.clock
      if (TS.throws > 0) st.hintDone = true
      const coach = st.clock < st.coachUntil
      const coachToast = isPhone && st.toastOn
      const ptrOn = usable && !st.focus && !coachToast &&
        (coach || (st.hintT0 >= 0 && !st.hintDone && st.clock - st.hintT0 < HINT_S))
      const keysOn = usable && st.focus
      const hc = ptrOn ? (keysOn ? 'is-on is-ptr is-keys' : 'is-on is-ptr') : keysOn ? 'is-on is-keys' : ''
      if (hc !== st.hintCls && hint.current) { st.hintCls = hc; hint.current.className = 'throw-hint' + (hc ? ' ' + hc : '') }
      // the pills' boxes, reserved for the labels while the grip is in play (shown or not)
      if (!st.hintMeasured && ok && Number.isFinite(gx)) measureHint()
      HINTS.on = throwLive.on && ok && st.hintMeasured && Math.abs(store.stage.sDamped - 4) < 0.6
      HINTS.n = 3
      for (let k = 0; k < 2; k++) {
        const b = HINTS.boxes[k], o = st.hintOff[k]
        b.x0 = gx + o[0]; b.y0 = gy + o[1]; b.x1 = gx + o[2]; b.y1 = gy + o[3]
      }
      // the toast: above the grip, clamped into the frame
      const tb = HINTS.boxes[2]
      if (st.toastOn && toastEl.current && ok) {
        const W = store.view.w, tx = Math.round(clamp(gx - st.toastW / 2, 12, W - 12 - st.toastW)), ty = Math.round(gy - st.half - 10 - st.toastH)
        if (tx !== st.lastTx || ty !== st.lastTy) { st.lastTx = tx; st.lastTy = ty; toastEl.current.style.transform = `translate3d(${tx}px,${ty}px,0)` }
        tb.x0 = tx; tb.y0 = ty; tb.x1 = tx + st.toastW; tb.y1 = ty + st.toastH
      } else { tb.x0 = tb.y0 = tb.x1 = tb.y1 = 0 }
      // "Take the throw" (M1 increments throw.request): clear a shown result, bring the grip to hand, coach a pointer
      if (store.throw.request !== st.lastReq) {
        st.lastReq = store.throw.request; st.pending = 4
        if (TS.phase === 'landed') throwAgain(false)
      }
      if (st.pending > 0) {
        st.pending -= dt
        if (usable) {
          st.pending = 0; st.refocus = 0
          g.focus({ preventScroll: true })
          if (!g.matches(':focus-visible')) coachNow() // a pointer activation: show, don't just move focus
        }
      } else if (st.refocus > 0) {
        st.refocus -= dt
        if (usable) { st.refocus = 0; if (!document.activeElement || document.activeElement === document.body) g.focus({ preventScroll: true }) }
      }
      // a touch pan we took over flings on, then hands back to the journey (it snaps once the page slows)
      if (st.momV !== 0) {
        const l = getLenis(), mode = store.stage.mode
        if (!l || st.pid >= 0 || mode === 'snapping' || mode === 'dragging') st.momV = 0
        else {
          st.momY = clamp(st.momY + st.momV * dt, 0, l.limit)
          l.scrollTo(st.momY, IMMEDIATE)
          st.momV *= Math.exp(-dt / 0.4)
          if (Math.abs(st.momV) < 24 || st.momY <= 0 || st.momY >= l.limit) st.momV = 0
        }
      }
      // keyboard charge: the ring fills over 1.1 s; the javelin draws back into the photo as it charges
      if (st.charging) {
        st.charge = Math.min(1, (t - st.chargeT0) / CHARGE_S)
        TS.pullTarget = -0.12 * st.charge
      }
      const ch = st.charging ? Math.round(st.charge * 400) / 400 : 0
      if (ch !== st.lastCharge && ring.current) { st.lastCharge = ch; ring.current.style.strokeDashoffset = String(1 - ch) }
      const aimT = usable && (st.focus || st.charging) ? 1 : 0
      st.aimVis = reduced ? aimT : damp(st.aimVis, aimT, 0.06, dt)
      const av = Math.round(st.aimVis * 100) / 100
      if (av !== st.lastAimVis && aim.current) { st.lastAimVis = av; aim.current.style.opacity = String(av) }
      const deg = Math.round(st.angle) // compared as a number: nothing is allocated unless the angle changes
      if (deg !== st.lastAim && aim.current) {
        st.lastAim = deg
        const screen = LINE_DEG + 2 * (st.angle - THROW.angleDeg)
        aim.current.style.setProperty('--aim', `${-(180 - screen)}deg`)
        if (aimDeg.current) aimDeg.current.textContent = `${deg}°`
      }
      stripTick(dt, reduced, isPhone)
    })
  }, [])

  /** Phone: the distance strip. The glyph's x follows the flight (trail head / D × range), its height the flight's own
   *  parabola (normalised to 14 px), its angle the tangent; stuck, it quivers on TS.quiver (the QUIVER spring). */
  function stripTick(dt: number, reduced: boolean, isPhone: boolean) {
    const st = s.current, el = strip.current, sc = scale.current, mk = mark.current, jv = jav.current
    if (!el || !sc || !mk || !jv) return
    const flying = TS.phase === 'flight', landed = TS.phase === 'landed' && TS.result > 0
    const target = isPhone && throwLive.on && (flying || landed) && TS.D > 0 ? 1 : 0
    st.stripVis = reduced ? target : damp(st.stripVis, target, 0.07, dt)
    if (st.stripVis < 0.004 && target === 0) st.stripVis = 0
    const v = Math.round(st.stripVis * 100) / 100
    if (v !== st.lastStripVis) {
      st.lastStripVis = v
      el.style.opacity = String(v); el.style.visibility = v > 0 ? 'visible' : 'hidden'
      if (v > 0 && !st.stripW) st.stripW = sc.offsetWidth
    }
    if (v <= 0) { if (st.youOn) { st.youOn = false; you.current?.classList.remove('is-on') } return }
    // the band: the chapter slot's bottom edge, 12 px in (written only when the slot changes)
    const w = store.slots.wallChapter, sl = st.stripSlot
    if (w.x !== sl[0] || w.y !== sl[1] || w.w !== sl[2] || w.h !== sl[3]) {
      sl[0] = w.x; sl[1] = w.y; sl[2] = w.w; sl[3] = w.h
      el.style.left = `${(w.x + 12).toFixed(1)}px`; el.style.width = `${(w.w - 24).toFixed(1)}px`
      el.style.top = `${(w.y + w.h - 12).toFixed(1)}px`
      st.stripW = sc.offsetWidth
    }
    const W = st.stripW || sc.offsetWidth
    const R = landed ? TS.result : TS.R, u = landed ? 1 : Math.min(1, TS.trailX / Math.max(1e-6, TS.D))
    const xm = Math.min(100, Math.max(0, R * u)), x = Math.round(((W * xm) / 100) * 4) / 4
    if (x !== st.lastMark) { st.lastMark = x; mk.style.transform = `translate3d(${x}px,0,0)` }
    // QA: the mark per frame of this throw (flight frames, then the landing)
    if (TS.throws !== st.traceThrow) { st.traceThrow = TS.throws; st.traceN = 0 }
    if (st.traceN < TRACE.length && (flying || st.traceN === 0 || TRACE[st.traceN - 1] !== x)) TRACE[st.traceN++] = x
    // the flight's own parabola, its peak scaled to 14 px over the line; the glyph pitches with the real flight angle
    // (×.8: the strip's path is flattened, a broadcast graphic, and a javelin reads by its pitch), stuck tip-down
    const y0 = TS.sy, D = Math.max(1e-6, TS.D), tA = TS.tanA, xPeak = Math.min(D, Math.max(0, (tA * D * D) / (2 * (y0 + D * tA))))
    const yPeak = Math.max(1e-3, parabolaY(xPeak, y0, D, tA))
    const yNow = landed ? 0 : parabolaY(D * u, y0, D, tA)
    const slope = tA - (2 * (y0 + D * tA) * D * u) / (D * D) // dy/dx (world) at the head
    const quiver = landed ? (TS.quiver.x / DEG) * 1.6 : 0 // the QUIVER spring (ω 44, ζ .08), seen at strip scale
    const ty = Math.round((-yNow * (14 / yPeak) + (landed ? 2 : 0)) * 4) / 4
    const ang = Math.round((-Math.atan(slope) / DEG * 0.8 + quiver) * 10) / 10 // + = clockwise (tip down)
    if (ty !== st.lastJy || ang !== st.lastJa) { st.lastJy = ty; st.lastJa = ang; jv.style.transform = `translate3d(0,${ty}px,0) rotate(${ang}deg)` }
    const yu = you.current
    if (yu) {
      if (landed !== st.youOn) { st.youOn = landed; yu.classList.toggle('is-on', landed) }
      if (landed) {
        // beside the stuck glyph: right of the mark, or left of the glyph's tail when the strip ends first
        const yx = Math.round(x + 8 + st.youW <= W ? x + 8 : Math.max(0, x - 30 - st.youW))
        if (yx !== st.lastYou) { st.lastYou = yx; yu.style.transform = `translate3d(${yx}px,0,0)` }
      }
    }
  }

  useEffect(() => {
    const st = s.current
    window.__urja = window.__urja ?? ({} as NonNullable<typeof window.__urja>)
    const R = (x: number) => Math.round(x * 10) / 10
    const rect = (e: Element | null | undefined) => {
      const r = e?.getBoundingClientRect()
      return r ? { x0: R(r.left), y0: R(r.top), x1: R(r.right), y1: R(r.bottom) } : null
    }
    window.__urja.m4 = {
      ...(window.__urja.m4 ?? {}),
      /** Grip centre in viewport px (QA: drag from here). */
      grip: () => { const r = grip.current?.getBoundingClientRect(); return r ? { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), w: Math.round(r.width), live: st.armedUI } : null },
      state: () => ({ phase: TS.phase, out: +TS.out.x.toFixed(3), result: TS.result, distance: store.throw.distance,
        active: store.throw.active, throws: TS.throws, D: +TS.D.toFixed(2), v: +TS.v.toFixed(2), a: +TS.aDeg.toFixed(2),
        az: TS.azDeg, azNominal: TS.azNominal, flick: { ...lastFlick } }),
      /** QA: release with an explicit speed (m/s) and angle (deg), as a flick would — from the javelin at rest in hand (the
       *  slide-out finished, no pull), so a repeated launch lands on the same spot. */
      launch: (v = 29.8, a = 36) => {
        if (TS.phase === 'ready' || TS.phase === 'aim') {
          const p = throwCtx.p0
          TS.out.x = 1; TS.out.v = 0; TS.pull.x = 0; TS.pull.v = 0; TS.pullTarget = 0
          TS.tip[0] = p[0] + REST_AXIS[0] * SLIDE; TS.tip[1] = p[1] + REST_AXIS[1] * SLIDE; TS.tip[2] = p[2] + LIFT
        }
        return launch(TS, v, a, throwCtx)
      },
      /** QA: the coaching state (app-time clock: the loop's summed dt). */
      hint: () => ({ cls: st.hintCls, clock: +st.clock.toFixed(3), shownAt: st.hintT0, coachUntil: st.coachUntil,
        pulse: st.pulseT, pulseMax: +st.pulseMax.toFixed(3), scale: +st.scale.x.toFixed(3), pointer: rect(hintPtr.current), keys: rect(hintKeys.current),
        toast: st.toastOn ? rect(toastEl.current) : null, reserved: HINTS.on }),
      /** QA (phone): the distance strip — the scale's x0 / width, the glyph's mark, the record tick, the YOU label. */
      strip: () => {
        const sc = rect(scale.current), mk = mark.current?.getBoundingClientRect(), rec = strip.current?.querySelector('.throw-strip__rec')
        return { on: st.lastStripVis > 0, opacity: st.lastStripVis, scale: sc, x0: sc?.x0 ?? 0, width: sc ? R(sc.x1 - sc.x0) : 0,
          glyphX: mk ? R(mk.left) : null, recX: rec ? R(rec.getBoundingClientRect().left) : null, you: st.youOn ? rect(you.current) : null,
          youText: you.current?.textContent ?? '', result: TS.result, trace: Array.from(TRACE.subarray(0, st.traceN)) }
      },
    }
    return () => { const m4 = window.__urja?.m4; if (m4) { delete m4.grip; delete m4.state; delete m4.launch; delete m4.hint; delete m4.strip } }
  }, [])

  // flick sampling straight from the input stream (pointerrawupdate is dispatched on arrival, not once per frame)
  useEffect(() => {
    const g = grip.current
    if (!g) return
    const raw = (ev: Event) => {
      const e = ev as PointerEvent, st = s.current
      if (e.pointerId !== st.pid) return
      st.raw = true
      push(e.clientX, e.clientY, e.timeStamp)
    }
    g.addEventListener('pointerrawupdate', raw)
    return () => g.removeEventListener('pointerrawupdate', raw)
  }, [])

  function cancel() {
    const st = s.current
    st.charging = false; st.charge = 0
    if (st.pid >= 0) { try { grip.current?.releasePointerCapture(st.pid) } catch { /* already released */ } }
    st.pid = -1; st.cls = G_NONE
    TS.pullTarget = 0
    if (TS.phase === 'aim') TS.phase = 'ready'
  }

  /** M1's coach: two pulses, a nudge of the javelin, the hint again; on phone a toast at the grip. */
  function coachNow() {
    const st = s.current
    st.pulseT = 0; st.pulseMax = 0
    st.coachUntil = st.clock + HINT_S
    if (store.view.layout === 'phone') setToast({ text: 'Drag the javelin up and to the left, then let go', n: Date.now(), coach: true, on: true })
  }

  function throwWith(along: number, angleDeg: number, viaKey: boolean) {
    const st = s.current
    st.viaKey = viaKey
    if (along < THROW.flickMin) {
      TS.pullTarget = 0
      if (TS.phase === 'aim') TS.phase = 'ready'
      setToast({ text: viaKey ? 'Hold longer' : 'Flick harder', n: Date.now(), coach: false, on: true })
      return
    }
    if (launch(TS, releaseSpeed(along), angleDeg, throwCtx)) {
      setResult(null)
      setToast(t => t && { ...t, on: false })
      st.coachUntil = -1; st.pulseT = -1
      if (live.current) live.current.textContent = ''
      // keyboard / assistive launch: focus waits on the flight status (the grip is about to hide), then "Throw again"
      if (viaKey && document.activeElement === grip.current) status.current?.focus({ preventScroll: true })
    }
  }

  // pointer: grip, pull along the line, flick — or hand the gesture back to the stage
  const push = (x: number, y: number, t: number) => {
    const st = s.current, i = st.n % 16
    st.xs[i] = x; st.ys[i] = y; st.ts[i] = t; st.n++
  }
  /** Release velocity over the last 100 ms of samples into VEL (px/s). Moving pointers report at ≥ 60 Hz; when most
   *  intervals are > 60 ms the timestamps measure stalled delivery (a page that cannot keep up), not the hand, so count
   *  samples instead (≈ 16.7 ms each, the last ~100 ms of motion). */
  function releaseVel() {
    const st = s.current
    const m = Math.min(st.n, 16), last = (st.n - 1) % 16
    let slow = 0
    for (let q = 1; q < m; q++) { const a = (st.n - q) % 16, b = (st.n - 1 - q) % 16; if (st.ts[a] - st.ts[b] > 60) slow++ }
    const stalled = m >= 4 && slow * 2 > m - 1
    let j = last, k = 0, dtMs: number, end = last
    if (stalled) {
      // drop a release that sits on the last move, then take up to 6 sample steps
      const pe = (last + 15) % 16
      if (m > 2 && Math.hypot(st.xs[last] - st.xs[pe], st.ys[last] - st.ys[pe]) < 1) end = pe
      j = end
      while (k < Math.min(6, m - 2)) { j = (j + 15) % 16; k++ }
      dtMs = k * 16.7
    } else {
      const tEnd = st.ts[last]
      while (k < m - 1) {
        const pj = (j + 15) % 16
        if (tEnd - st.ts[pj] > 100) break
        j = pj; k++
      }
      dtMs = tEnd - st.ts[j]
    }
    VEL.vx = dtMs > 4 ? ((st.xs[end] - st.xs[j]) / dtMs) * 1000 : 0
    VEL.vy = dtMs > 4 ? ((st.ys[end] - st.ys[j]) / dtMs) * 1000 : 0
    VEL.ms = dtMs; VEL.n = k + 1; VEL.stalled = stalled
    lastFlick.n = k + 1; lastFlick.ms = Math.round(dtMs); lastFlick.vx = Math.round(VEL.vx); lastFlick.vy = Math.round(VEL.vy)
    lastFlick.stalled = stalled; lastFlick.total = st.n; lastFlick.cls = st.cls
    lastFlick.dts = Array.from({ length: Math.max(0, m - 1) }, (_, q) => Math.round(st.ts[(st.n - 1 - q + 16) % 16] - st.ts[(st.n - 2 - q + 16) % 16]))
    lastFlick.along = Math.round(flickAlong(VEL.vx, VEL.vy)); lastFlick.deg = Math.round(flickAngle(VEL.vx, VEL.vy))
  }
  const onDown = (e: RPointerEvent<HTMLButtonElement>) => {
    const st = s.current
    if (!st.armedUI || st.charging || (e.pointerType === 'mouse' && e.button !== 0)) return
    e.preventDefault(); e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    st.pid = e.pointerId; st.x0 = e.clientX; st.y0 = e.clientY; st.n = 0; st.raw = false; st.cls = G_NONE
    st.touch = e.pointerType !== 'mouse'; st.momV = 0
    st.yStart = getLenis()?.scroll ?? window.scrollY
    push(e.clientX, e.clientY, e.timeStamp)
    TS.phase = 'aim'
    st.hintDone = true; st.coachUntil = -1; st.pulseT = -1 // the hand is on it: the coaching has done its job
  }
  const onMove = (e: RPointerEvent<HTMLButtonElement>) => {
    const st = s.current
    if (e.pointerId !== st.pid) return
    e.stopPropagation()
    // velocity samples: pointerrawupdate when the browser sends it (not frame-aligned), else every coalesced move
    if (!st.raw) {
      const list = e.nativeEvent.getCoalescedEvents?.()
      if (list && list.length) for (let q = 0; q < list.length; q++) push(list[q].clientX, list[q].clientY, list[q].timeStamp)
      else push(e.clientX, e.clientY, e.timeStamp)
    }
    const dx = e.clientX - st.x0, dy = e.clientY - st.y0
    if (st.cls === G_NONE && dx * dx + dy * dy >= 100) {
      st.cls = classify(dx, dy, st.touch)
      // not a throw: let go, quietly (a mouse drag that heads up or down never scrolls: it keeps the javelin, so a
      // wind-up — pulled back, then flicked — still throws)
      if (st.cls !== G_THROW && st.cls !== G_IGNORE) { TS.pullTarget = 0; if (TS.phase === 'aim') TS.phase = 'ready' }
    }
    if (st.cls === G_NONE || st.cls === G_THROW || st.cls === G_IGNORE) {
      // pull along the javelin's line (rubber band past the ends)
      const along = flickAlong(dx, dy) / st.pxPerU
      const lim = along > 0 ? 0.3 : -0.12
      TS.pullTarget = lim * Math.tanh(along / lim)
    } else if (st.cls === G_PAN) {
      // the page moves with the finger, as a native touch scroll would
      const l = getLenis()
      if (l) l.scrollTo(clamp(st.yStart - dy, 0, l.limit), IMMEDIATE)
    }
  }
  const onUp = (e: RPointerEvent<HTMLButtonElement>) => {
    const st = s.current
    if (e.pointerId !== st.pid) return
    e.stopPropagation()
    push(e.clientX, e.clientY, e.timeStamp)
    st.pid = -1
    const cls = st.cls, dx = e.clientX - st.x0
    releaseVel()
    st.cls = G_NONE
    if (cls === G_NONE || cls === G_THROW) {
      throwWith(flickAlong(VEL.vx, VEL.vy), releaseAngle(flickAngle(VEL.vx, VEL.vy)), false)
      return
    }
    if (cls === G_IGNORE && classify(VEL.vx, VEL.vy, false) === G_THROW && flickAlong(VEL.vx, VEL.vy) >= THROW.flickMin) {
      throwWith(flickAlong(VEL.vx, VEL.vy), releaseAngle(flickAngle(VEL.vx, VEL.vy)), false) // the wind-up's flick
      return
    }
    TS.pullTarget = 0
    if (TS.phase === 'aim') TS.phase = 'ready'
    if (cls === G_PAN) {
      const l = getLenis()
      if (l) { st.momY = l.scroll; st.momV = -VEL.vy } // fling on with the finger's speed
    } else if (cls === G_RIGHT && dx > 40) journeyStep(-1, 'key') // as a swipe on the wall: back a chapter
    else if (cls === G_LEFT && dx < -40) setToast({ text: 'Flick up and to the left', n: Date.now(), coach: false, on: true })
  }
  const onCancel = (e: RPointerEvent<HTMLButtonElement>) => { if (e.pointerId === s.current.pid) cancel() }
  // screen readers (browse mode), VoiceOver / TalkBack double-tap, Voice Control and switch access send a bare click
  // (detail 0; real keys never get here, their keydown / keyup are taken): throw a preset release at the set angle
  const onClick = (e: RMouseEvent<HTMLButtonElement>) => {
    const st = s.current
    if (e.detail !== 0 || !st.armedUI || st.charging || st.pid >= 0) return
    e.preventDefault()
    throwWith(chargeToAlong(0.85), st.angle, true)
  }

  // keyboard: hold Space / Enter to charge, ↑/↓ angle, release to throw, Esc cancels
  const onKeyDown = (e: RKeyboardEvent<HTMLButtonElement>) => {
    const st = s.current
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault(); e.stopPropagation()
      if (e.repeat || st.charging || !st.armedUI) return
      st.charging = true; st.chargeT0 = store.time.t; st.charge = 0; st.focus = true
      st.pulseT = -1
      TS.phase = 'aim'
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault(); e.stopPropagation()
      st.focus = true
      st.angle = clamp(st.angle + (e.key === 'ArrowUp' ? 2 : -2), THROW.angleMinDeg, THROW.angleMaxDeg)
    } else if (e.key === 'Escape' && st.charging) {
      e.preventDefault(); e.stopPropagation()
      cancel()
    }
  }
  const onKeyUp = (e: RKeyboardEvent<HTMLButtonElement>) => {
    const st = s.current
    if (e.key !== ' ' && e.key !== 'Enter') return
    e.preventDefault(); e.stopPropagation()
    if (!st.charging) return
    st.charging = false
    const c = st.charge
    st.charge = 0
    throwWith(c < 0.04 ? 0 : chargeToAlong(c), st.angle, true)
  }

  /** Back to the photo; focus returns to the grip once the javelin is in hand (if focus would otherwise be lost). */
  function throwAgain(refocus = true) {
    resetThrow(TS)
    setResult(null)
    if (live.current) live.current.textContent = ''
    if (refocus) s.current.refocus = 4
  }
  const backYourPick = (e: RMouseEvent<HTMLAnchorElement>) => { if (travelTo('#predict')) e.preventDefault() }

  const shareThrowCard = async () => {
    if (result === null || sharing) return
    setSharing(true)
    try {
      const blob = await renderThrowCardPng(result)
      const url = URL.createObjectURL(blob), a = document.createElement('a')
      a.href = url
      a.download = `urja-2027-javelin-${result.toFixed(2)}m.png`
      document.body.appendChild(a); a.click(); a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 15000)
    } finally {
      setSharing(false)
    }
  }

  const short = result !== null ? Math.max(0, THROW.record - result) : 0
  return (
    <div className="throw" ref={root}>
      {armedUi && result === null && (
        <div className="throw-target" aria-hidden="true">
          <span className="throw-target__dot" />
          <span className="throw-target__k">Tokyo 2020</span>
          <strong>Beat {THROW.record.toFixed(2)} m</strong>
        </div>
      )}
      <div className="throw-aim" ref={aim} aria-hidden="true" style={{ opacity: 0 }}>
        <span className="throw-aim__line" />
        <span className="throw-aim__deg" ref={aimDeg}>36°</span>
      </div>
      <p className="throw-hint" ref={hint} aria-hidden="true">
        <span className="throw-hint__pointer" ref={hintPtr}>Grip &amp; flick ↖</span>
        <span className="throw-hint__keys" ref={hintKeys}>Hold Space · ↑↓ angle</span>
      </p>
      <button ref={grip} type="button" className="throw-grip" tabIndex={-1} aria-hidden="true" style={{ opacity: 0 }}
        aria-label="Throw the javelin" aria-describedby="throw-grip-how"
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onCancel}
        onLostPointerCapture={onCancel} onKeyDown={onKeyDown} onKeyUp={onKeyUp} onClick={onClick}
        onPointerEnter={() => { s.current.hover = true }} onPointerLeave={() => { s.current.hover = false }}
        onFocus={e => { s.current.focus = e.currentTarget.matches(':focus-visible') }}
        onBlur={() => { s.current.focus = false; if (s.current.charging) cancel() }}>
        <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">
          <circle className="throw-grip__halo" cx="32" cy="32" r="22" />
          <circle className="throw-grip__ring" cx="32" cy="32" r="17" />
          <circle className="throw-grip__charge" ref={ring} cx="32" cy="32" r="27" pathLength={1} />
          <circle className="throw-grip__dot" cx="32" cy="32" r="3.5" />
        </svg>
      </button>
      <p className="sr-only" id="throw-grip-how">
        Drag it up and to the left and let go to throw. Or hold Space to charge, use the up and down arrows to set the
        angle, and release.
      </p>
      <p className={`throw-toast${toast?.on ? ' is-on' : ''}${toast?.coach ? ' throw-toast--coach' : ''}`} role="status" ref={toastEl}>
        {toast?.text ?? ''}
      </p>
      <p className="sr-only throw-status" tabIndex={-1} ref={status}>Throw in flight…</p>
      <div className="throw-strip" ref={strip} aria-hidden="true" style={{ opacity: 0, visibility: 'hidden' }}>
        <div className="throw-strip__scale" ref={scale}>
          <span className="throw-strip__n">0</span>
          <span className="throw-strip__rec"><span>Tokyo 2020 · 87.58</span></span>
          <div className="throw-strip__mark" ref={mark}>
            <span className="throw-strip__jav" ref={jav} />
            <span className="throw-strip__dust" ref={dust}><i /><i /><i /><i /><i /></span>
          </div>
          <span className="throw-strip__you" ref={you}>YOU</span>
        </div>
      </div>
      {result !== null && (
        <div className="throw-result" role="group" aria-label="Your throw">
          <p className="throw-result__kicker">Your throw</p>
          <p className="throw-result__num">{result.toFixed(2)}<span> m</span></p>
          <p className="throw-result__cmp">
            {short > 0 ? `${short.toFixed(2)} m short of 87.58 m · Neeraj Chopra, Tokyo 2020` : 'Past 87.58 m · Neeraj Chopra, Tokyo 2020'}
          </p>
          <div className="throw-result__ctas">
            <button ref={again} type="button" className="throw-btn" onClick={() => throwAgain()}>Throw again</button>
            <button type="button" className="throw-btn" onClick={shareThrowCard} aria-busy={sharing}>Share Throw Card</button>
            {/* desktop: the copy's lime "Back your pick" stays the one primary; the phone sheet covers it, so it leads */}
            <a className={`throw-btn${phone ? ' throw-btn--primary' : ''}`} href="#predict" onClick={backYourPick}>Back your pick →</a>
          </div>
        </div>
      )}
      <p className="sr-only" aria-live="polite" ref={live} />
    </div>
  )
}

// ---- no WebGL: the throw becomes a static record -------------------------------------------------------------------------
function ThrowRecord() {
  const root = useRef<HTMLDivElement>(null)
  const live = useRef<HTMLParagraphElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  /** Close the phone sheet; give focus back to what opened it (if it is still visible and focusable). */
  const close = useCallback((restore: boolean) => {
    const el = root.current
    if (!el) return
    const hadFocus = el.contains(document.activeElement)
    el.classList.remove('is-open')
    const o = opener.current
    opener.current = null
    if (restore && hadFocus && o && o.isConnected && o.tabIndex >= 0) o.focus({ preventScroll: true })
  }, [])
  useEffect(() => {
    const put = () => {
      const r = root.current, w = store.slots.wallChapter
      if (!r) return
      r.style.setProperty('--wall-cx', `${(w.x + w.w / 2).toFixed(1)}px`)
      r.style.setProperty('--wall-top', `${w.y.toFixed(1)}px`)
      r.style.setProperty('--wall-bottom', `${(w.y + w.h).toFixed(1)}px`)
      r.style.setProperty('--wall-w', `${w.w.toFixed(1)}px`)
    }
    put()
    const offR = on('resize', put)
    let lastReq = store.throw.request, lastOp = -1
    const off = addSystem('dom', () => {
      const el = root.current
      if (!el) return
      const op = Math.round((1 - smoothstep(0.06, 0.3, Math.abs(store.stage.sHeld - 4))) * 100) / 100
      if (op !== lastOp) {
        lastOp = op; el.style.opacity = String(op); el.style.visibility = op > 0 ? 'visible' : 'hidden'
        if (op <= 0 && el.classList.contains('is-open')) close(false) // left VIJAY: the phone sheet goes with it
      }
      if (store.throw.request !== lastReq) {
        lastReq = store.throw.request
        // phone: the record is a sheet over the copy, so it opens only on request ("Take the throw"); desktop: always
        // under the wall. Either way focus moves to it and the live region says why there is no throw.
        const a = document.activeElement
        opener.current = a instanceof HTMLElement && a !== document.body ? a : null
        el.classList.add('is-open')
        el.querySelector<HTMLElement>('.throw-record__card')?.focus({ preventScroll: true })
        if (live.current) live.current.textContent = 'The throw needs 3D. The record to beat: 87.58 m, Neeraj Chopra, Tokyo 2020 gold.'
      }
    })
    return () => { off(); offR() }
  }, [close])
  return (
    <div className="throw throw--static" ref={root} style={{ opacity: 0, visibility: 'hidden' }}>
      <div className="throw-record__card throw-result" tabIndex={-1} role="group" aria-label="The record"
        onKeyDown={e => { if (e.key === 'Escape' && root.current?.classList.contains('is-open')) { e.stopPropagation(); close(true) } }}>
        <p className="throw-result__kicker">The record</p>
        <p className="throw-result__num">87.58<span> m</span></p>
        <p className="throw-result__cmp">Neeraj Chopra · javelin gold, Tokyo 2020</p>
        <p className="throw-result__ctas throw-record__ctas">
          <button type="button" className="throw-btn" onClick={() => close(true)}>Close</button>
        </p>
      </div>
      <p className="sr-only" aria-live="polite" ref={live} />
    </div>
  )
}

/** Generate a 1200×675 branded URJA 2027 throw card PNG comparing user's distance vs Neeraj Chopra's 87.58 m mark. */
async function renderThrowCardPng(distance: number): Promise<Blob> {
  const W = 1200, H = 675, c = document.createElement('canvas')
  c.width = W; c.height = H
  const g = c.getContext('2d')!
  await document.fonts.ready

  g.fillStyle = '#0B0908'
  g.fillRect(0, 0, W, H)
  const eras = ['#D9733B', '#7C7FE6', '#5B9BF2', '#E3AC4F']
  eras.forEach((col, i) => {
    g.fillStyle = col
    g.fillRect((W / 4) * i, 0, W / 4 + 1, 8)
  })
  g.strokeStyle = 'rgba(243,234,219,0.14)'
  g.lineWidth = 2
  g.strokeRect(36, 40, W - 72, H - 80)

  const logoImg = new Image()
  logoImg.src = '/images/urja27-official-logo.png'
  await logoImg.decode().catch(() => undefined)
  if (logoImg.complete && logoImg.naturalWidth > 0) {
    g.drawImage(logoImg, 72, 64, 184, 104)
  } else {
    g.fillStyle = '#F3EADB'
    g.font = '800 54px "Barlow Condensed"'
    g.fillText('URJA', 72, 128)
  }
  g.fillStyle = '#E3AC4F'
  g.font = '500 22px "IBM Plex Mono"'
  g.fillText('VIJAY · JAVELIN THROW CHALLENGE', 72, 178)

  g.fillStyle = '#F3EADB'
  g.font = '400 132px "Archivo Black"'
  g.fillText(`${distance.toFixed(2)} M`, 72, 336)

  const diff = distance - THROW.record
  g.fillStyle = diff >= 0 ? '#E3AC4F' : 'rgba(243,234,219,0.82)'
  g.font = '500 24px "IBM Plex Mono"'
  g.fillText(
    diff >= 0
      ? `PAST NEERAJ CHOPRA’S ${THROW.record.toFixed(2)} M TOKYO RECORD (+${diff.toFixed(2)} M)`
      : `${Math.abs(diff).toFixed(2)} M SHORT OF NEERAJ CHOPRA · ${THROW.record.toFixed(2)} M (TOKYO 2020)`,
    72,
    388,
  )

  const barX = 72, barY = 446, barW = W - 144, barH = 18
  const maxM = Math.max(100, Math.ceil(distance + 5))
  g.fillStyle = 'rgba(243,234,219,0.12)'
  g.fillRect(barX, barY, barW, barH)
  const youW = Math.min(barW, Math.max(12, (distance / maxM) * barW))
  g.fillStyle = '#E58A55'
  g.fillRect(barX, barY, youW, barH)
  const recX = barX + (THROW.record / maxM) * barW
  g.fillStyle = '#E3AC4F'
  g.fillRect(recX - 2, barY - 12, 4, barH + 24)

  g.font = '500 18px "IBM Plex Mono"'
  g.fillStyle = '#F3EADB'
  g.fillText(`YOU · ${distance.toFixed(2)} M`, barX, barY + 46)
  g.textAlign = 'right'
  g.fillStyle = '#E3AC4F'
  g.fillText(`TOKYO 2020 · ${THROW.record.toFixed(2)} M`, recX, barY - 20)
  g.textAlign = 'left'

  g.fillStyle = 'rgba(243,234,219,0.58)'
  g.font = '500 18px "IBM Plex Mono"'
  g.fillText('URJA 2027 · THAPAR INSTITUTE OF ENGINEERING & TECHNOLOGY, PATIALA', 72, H - 68)

  return new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('toBlob'))), 'image/png'))
}
