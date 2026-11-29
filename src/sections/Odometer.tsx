// M5 · motion primitives for DOM controls, and the points Odometer (DESIGN.md §2.4, §7).
//
// DomSpring — one motion.ts spring token (UI, BRUSH …) integrated at 120 Hz with math.springTo inside ONE shared
//   'dom' system ('m5-springs') that is registered only while at least one spring is moving, so a page at rest
//   costs nothing. write(x) runs once per stepped frame and writes the DOM directly (transform / opacity / canvas);
//   React state is never touched per frame. Under reduced motion to() lands at once (callers crossfade instead).
// springEase / cssSpring — the analytic step response of a token: the GSAP ease used for Flip (Segmented), and a
//   CSS linear() curve for hover / press transitions, so even micro-interactions follow the same spring.
// Odometer — two (or more) digit wheels, each on the UI spring. Digits roll in the direction of the change, like a
//   mechanical counter; the figure is mirrored into an sr-only text for assistive tech (the caller owns aria-live).
import { useEffect, useLayoutEffect, useRef } from 'react'
import { store } from '../core/store'
import { addSystem } from '../core/loop'
import { SPRING, EASE, type SpringToken } from '../core/motion'
import { springTo } from '../core/math'

// ---- DomSpring -------------------------------------------------------------------------------------------------
export class DomSpring {
  x: number
  v = 0
  target: number
  awake = false
  token: SpringToken
  write: (x: number) => void
  eps: number
  onRest?: () => void
  /** eps: rest tolerance in the spring's own units (px → .3, degrees → .01, 0..1 → 1e-3). */
  constructor(token: SpringToken, x0: number, write: (x: number) => void, eps = 1e-3, onRest?: () => void) {
    this.token = token; this.x = this.target = x0; this.write = write; this.eps = eps; this.onRest = onRest
  }
  /** Spring toward target. immediate (default: under reduced motion) lands at once and writes once. */
  to(target: number, immediate = store.flags.reduced) {
    this.target = target
    if (immediate) {
      this.x = target; this.v = 0
      if (!this.awake) { this.write(target); this.onRest?.() } // an awake spring writes + rests on its next step
      return
    }
    if (!this.awake && Math.abs(target - this.x) < this.eps && Math.abs(this.v) < this.eps * 8) return
    wake(this)
  }
  /** Add velocity (units/s): a physical nudge. Ignored under reduced motion. */
  kick(v: number) {
    if (store.flags.reduced) return
    this.v += v
    wake(this)
  }
  /** Teleport without motion (and without writing). */
  set(x: number) { this.x = this.target = x; this.v = 0 }
  /** Leave the loop without writing again (unmount). */
  stop() {
    if (!this.awake) return
    this.awake = false
    const i = live.indexOf(this)
    if (i >= 0) { live[i] = live[live.length - 1]; live.pop() }
    if (!live.length && unregister) { unregister(); unregister = null }
  }
}

const live: DomSpring[] = []
let unregister: null | (() => void) = null

function wake(s: DomSpring) {
  if (s.awake) return
  s.awake = true
  live.push(s)
  if (!unregister) unregister = addSystem('dom', stepSprings, 'm5-springs')
}

function stepSprings(_t: number, dt: number) {
  for (let i = live.length - 1; i >= 0; i--) {
    const s = live[i]
    let done = true
    try {
      springTo(s, s.target, s.token, dt)
      done = Math.abs(s.target - s.x) < s.eps && Math.abs(s.v) < s.eps * 8
      if (done) { s.x = s.target; s.v = 0 }
      s.write(s.x)
    } catch (err) {
      console.error('[m5 spring crashed]', err) // drop this spring only; the others keep running
      done = true
    }
    if (done) {
      s.awake = false
      live[i] = live[live.length - 1]
      live.pop()
      try { s.onRest?.() } catch (err) { console.error('[m5 spring onRest crashed]', err) }
    }
  }
  if (!live.length && unregister) { unregister(); unregister = null }
}

// ---- spring curves -------------------------------------------------------------------------------------------------
/** Step response x(t) of a spring released from rest at 0 toward 1 (underdamped or critical). */
export function springStepResponse(sp: SpringToken, t: number) {
  const w = sp.w, z = sp.z
  if (z < 1) {
    const wd = w * Math.sqrt(1 - z * z)
    return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + (z * w / wd) * Math.sin(wd * t))
  }
  return 1 - Math.exp(-w * t) * (1 + w * t)
}
/** Seconds until the envelope is within tol of rest. UI: .55 s; BRUSH: 1.15 s. */
export const springSettle = (sp: SpringToken, tol = 1e-3) => -Math.log(tol) / (sp.z * sp.w)

/** A GSAP ease (progress → value, exact at 0 and 1) that follows the token's step response over springSettle(sp). */
export function springEase(sp: SpringToken) {
  const T = springSettle(sp), tail = 1 - springStepResponse(sp, T)
  return (p: number) => (p <= 0 ? 0 : p >= 1 ? 1 : springStepResponse(sp, p * T) + p * tail)
}
/** CSS linear() timing function + duration (s) for the token, for transitions on hover / press / colour. */
export function cssSpring(sp: SpringToken, n = 36) {
  const T = springSettle(sp), ease = springEase(sp), pts: string[] = []
  for (let i = 0; i <= n; i++) pts.push((Math.round(ease(i / n) * 1e4) / 1e4).toString())
  return { duration: T, easing: `linear(${pts.join(', ')})` }
}
export const UI_EASE = springEase(SPRING.UI)
export const UI_T = springSettle(SPRING.UI)

/** Reduced-motion crossfade for a text change (opacity only, .22 s on the reveal curve). */
export function fadeIn(el: Element | null | undefined) {
  if (!el || !(el as HTMLElement).animate) return
  ;(el as HTMLElement).animate([{ opacity: .2 }, { opacity: 1 }], { duration: 220, easing: EASE.reveal.css })
}

// ---- Odometer ------------------------------------------------------------------------------------------------------
const CELLS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0] // the trailing 0 lets 9 → 0 roll forward continuously
const mod10 = (x: number) => ((x % 10) + 10) % 10
const digitOf = (v: number, place: number) => Math.floor(Math.abs(v) / 10 ** place) % 10

export function Odometer({ value, digits = 2, className = '' }: { value: number; digits?: number; className?: string }) {
  const root = useRef<HTMLSpanElement>(null)
  const strips = useRef<(HTMLSpanElement | null)[]>([])
  const springs = useRef<DomSpring[]>([])
  const shown = useRef(value)

  useLayoutEffect(() => {
    // one spring per wheel; x = unwrapped wheel position in cells (display = x mod 10)
    springs.current = Array.from({ length: digits }, (_, i) => {
      const place = digits - 1 - i
      const write = (x: number) => {
        const el = strips.current[i]
        if (el) el.style.transform = `translate3d(0, ${(-mod10(x) / CELLS.length) * 100}%, 0)`
      }
      const sp = new DomSpring(SPRING.UI, digitOf(shown.current, place), write, .002)
      write(sp.x)
      return sp
    })
    return () => { for (const sp of springs.current) sp.stop() }
  }, [digits])

  useEffect(() => {
    const from = shown.current
    if (from === value) return
    shown.current = value
    const up = value > from, reduced = store.flags.reduced
    for (let i = 0; i < digits; i++) {
      const sp = springs.current[i]
      if (!sp) continue
      const place = digits - 1 - i, dOld = Math.round(mod10(sp.target)) % 10, dNew = digitOf(value, place)
      if (dOld === dNew) continue
      let target = sp.target + (up ? (dNew - dOld + 10) % 10 : -((dOld - dNew + 10) % 10))
      if (Math.abs(target) > 1000) { const k = Math.round(target / 10) * 10; sp.set(sp.x - k); target -= k } // keep it bounded
      sp.to(target, reduced)
    }
    if (reduced) fadeIn(root.current)
  }, [value, digits])

  return (
    <span ref={root} className={'odo ' + className} aria-hidden="true">
      {Array.from({ length: digits }, (_, i) => (
        <span className="odo__wheel" key={i}>
          <span className="odo__strip" ref={el => { strips.current[i] = el }}>
            {CELLS.map((d, j) => <span className="odo__cell" key={j}>{d}</span>)}
          </span>
        </span>
      ))}
    </span>
  )
}
