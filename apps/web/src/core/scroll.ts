// Lenis + the stage read-out (DESIGN.md §6.5). Lenis is driven by the single gsap ticker (loop.ts), exposed as
// window.__lenis. While dragging or snapping, M1 is the only code that writes scroll; F only reads it here, except
// for goto() (debug / QA, or delegated to M1's handler) and keeping s across a U change.
import Lenis from 'lenis'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { store } from './store.ts'
import { damp, clamp01, smootherstep } from './math.ts'
import { DAMP, REDUCED } from './motion.ts'
import { blendSlots, yOf, onUChange } from './layout.ts'

let lenis: Lenis | null = null
export const getLenis = () => lenis

export function initScroll(): Lenis {
  gsap.registerPlugin(ScrollTrigger)
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
  // Lenis uses non-passive listeners even with syncTouch disabled. Its
  // eventsTarget only subscribes/unsubscribes listeners. Forward the actual
  // events so wheel cancellation and nested scrollers keep their native path.
  const eventsTarget = {
    addEventListener(type: string, listener: EventListener, options?: AddEventListenerOptions) {
      window.addEventListener(type, listener, type.startsWith('touch') ? { ...options, passive: true } : options)
    },
    removeEventListener: window.removeEventListener.bind(window),
  } as Window
  lenis = new Lenis({
    eventsTarget, autoRaf: false, lerp: .085, wheelMultiplier: .9, smoothWheel: true,
    syncTouch: false, respectReducedMotion: true,
    // The stopped state already locks the root via CSS. A passive touch
    // listener must never take Lenis's preventDefault path.
    virtualScroll: ({ event }) => event.type === 'wheel' || !(lenis?.isStopped || lenis?.isLocked),
  })
  window.__lenis = lenis
  ScrollTrigger.config({ ignoreMobileResize: true })
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    void document.fonts.ready.then(() => { ScrollTrigger.refresh() })
  }
  lenis.stop() // until the preloader is gone (assets.ts starts it); programmatic scrolls use force: true
  // Keep the stage position when U changes (rotation / desktop window resize).
  onUChange(() => {
    if (!lenis) return
    const s = store.stage.sRaw
    lenis.resize()
    lenis.scrollTo(yOf(s), { immediate: true, force: true })
  })
  return lenis
}

let gotoHandler: ((s: number) => void) | null = null
/** M1 registers its spring-driven navigation here; F's goto then delegates to it. Returns an unregister fn. */
export function setGotoHandler(f: (s: number) => void) {
  gotoHandler = f
  return () => { if (gotoHandler === f) gotoHandler = null }
}
/** Go to stage position s (0..5). Delegates to M1 when registered, else jumps immediately. */
export function goto(s: number) {
  if (gotoHandler) { gotoHandler(s); return }
  lenis?.scrollTo(yOf(s), { immediate: true, force: true })
}

let glOff = false
function setGlPaused(paused: boolean) {
  if (paused === glOff) return
  glOff = paused
  document.documentElement.classList.toggle('gl-off', paused) // stage.css: .gl-off .gl { visibility: hidden }
}

/** 'stage' phase (F). sRaw from scroll; s adds M1's overshoot; damped copies; renderActive; slots.wall.
 *  The rubber band past either end (overshoot) is a pose, not a stage position: sHeld (the cover and exit progressions:
 *  --cover, --out, the copy, rail and labels, the fan glow) and sPal (the palette, whose exit dims the scene) follow
 *  sRaw, so an over-drag at VIJAY or the cover never plays the exit. */
export function readStage(_t: number, dt: number) {
  const v = store.view, st = store.stage
  if (!v.U || !lenis) return
  const y = lenis.scroll - v.stageTop, a = 4 * v.U
  const sRaw = y <= a ? Math.max(0, y / v.U) : 4 + (y - a) / v.h
  st.velocity += ((sRaw - st.sRaw) / Math.max(dt, 1e-3) - st.velocity) * .5
  st.sRaw = sRaw; st.s = sRaw + st.overshoot; st.exit = clamp01(sRaw - 4)
  const reduced = store.flags.reduced
  st.sDamped = reduced ? st.s : damp(st.sDamped, st.s, DAMP.s, dt)
  // Touch already follows native inertia. A second long ease made the art
  // trail the finger, then rush to catch up at the end of a swipe.
  st.sHeld = reduced || st.onDemand ? sRaw : damp(st.sHeld, sRaw, v.coarse || st.mode === 'dragging' ? .035 : .065, dt)
  st.sPal = damp(st.sPal, sRaw, reduced ? REDUCED.palette : DAMP.palette, dt)
  // land exactly (1e-5 of a chapter is invisible) so downstream change detection goes quiet at rest
  if (Math.abs(st.sDamped - st.s) < 1e-5) st.sDamped = st.s
  if (Math.abs(st.sHeld - sRaw) < 1e-5) st.sHeld = sRaw
  if (Math.abs(st.sPal - sRaw) < 1e-5) st.sPal = sRaw
  const active = (sRaw < 5.02 && store.flags.stageInView) || store.throw.active
  store.flags.renderActive = active
  setGlPaused(!active)
  blendSlots(smootherstep(clamp01(st.sDamped)))
}
