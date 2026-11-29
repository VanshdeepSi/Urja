// M5 · "On the record" (DESIGN.md §7): the light section — paper #F1E6D2, ink #120E0B, accent #A8481C (4.7:1) —
// with the five verified FACTS as rows scrubbed by ScrollTrigger: the figure rises out of its mask, the rule draws,
// the line settles, all tied to scroll position (fully reversible, nothing on a clock).
//
// Also home of M5's scroll-reveal primitives, used by every festival section:
//   useReveal(ref, apply) → apply(r), r ∈ [0, 1] scrubbed by ScrollTrigger. r = 1 while the element is still more than
//     a viewport below the fold (never seen there, so full-page captures and find-in-page show finished content),
//     drops to 0 inside that last off-screen viewport, then runs 0 → 1 as the element's top travels from the fold to
//     `end`. Pure function of scroll; reduced motion keeps the same r but callers map it to opacity only.
//   SectionHead — eyebrow, a masked h2 whose lines rise on a positional wave off r (the `reveal` curve), and a lede.
import { useRef, type ReactNode, type RefObject } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useGSAP } from '@gsap/react'
import { store } from '../core/store'
import { on } from '../core/events'
import { assets } from '../core/assets'
import { ERAS, FACTS } from '../core/content'
import { EASE } from '../core/motion'
import { clamp01, smootherstep } from '../core/math'
import { SPREAD } from '../core/wave'

gsap.registerPlugin(ScrollTrigger, useGSAP)

let revealEase: ((p: number) => number) | null = null
/** The registered CustomEase 'reveal' (F registers it at boot). */
export const reveal = (p: number) => (revealEase ??= gsap.parseEase(EASE.reveal.ease) as (p: number) => number)(p)
/** Line i of n rides the wave: starts .14 of the run after line i − 1. */
export const waveAt = (r: number, i: number, n: number, lag = .14) =>
  clamp01((r - lag * i) / Math.max(1e-3, 1 - lag * Math.max(0, n - 1)))

// Layout moves under the triggers when fonts register (after 'load'), when F re-measures U (the stage height is 4U +
// vhpx) and when the preloader hands over: one debounced ScrollTrigger.refresh() for all of them (rare, never per frame).
let refreshHooked = false, refreshTimer = 0
function hookRefresh() {
  if (refreshHooked) return
  refreshHooked = true
  const soon = () => { clearTimeout(refreshTimer); refreshTimer = window.setTimeout(() => ScrollTrigger.refresh(), 80) }
  on('resize', soon)
  on('ready', soon)
  void assets.ready.then(soon)
  void document.fonts?.ready.then(soon)
}

export function useReveal(ref: RefObject<HTMLElement | null>, apply: (r: number) => void, end = 'top 58%',
  resolve?: (own: HTMLElement) => HTMLElement | null) {
  useGSAP(() => {
    hookRefresh()
    const own = ref.current
    const el = own && resolve ? resolve(own) ?? own : own
    if (!el) return
    let last = -1
    const set = (self: ScrollTrigger) => {
      const span = self.end - self.start, vh = window.innerHeight
      const r = self.progress <= 0 ? 1 : clamp01((self.progress * span - vh) / Math.max(1, span - vh))
      if (Math.abs(r - last) < 1e-4) return
      last = r
      apply(r)
    }
    ScrollTrigger.create({
      trigger: el, start: () => `top bottom+=${window.innerHeight}`, end, invalidateOnRefresh: true,
      onUpdate: set, onRefresh: set,
    })
  }, { scope: ref })
}

/** triggerClosest: measure the reveal on the closest matching ancestor instead (e.g. when the heading itself is
 *  position: sticky, whose measured position would depend on the scroll at refresh time). Resolved from the DOM in
 *  the effect, because a parent's ref is not attached yet when a child's layout effect runs. */
export function SectionHead({ id, lines, lede, className = '', triggerClosest }:
  { id: string; eyebrow?: ReactNode; lines: string[]; lede?: ReactNode; className?: string; triggerClosest?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const lineEls = useRef<(HTMLSpanElement | null)[]>([])
  const fades = useRef<(HTMLElement | null)[]>([])
  useReveal(ref, r => {
    const reduced = store.flags.reduced, n = lineEls.current.length
    for (let i = 0; i < n; i++) {
      const el = lineEls.current[i]
      if (!el) continue
      const w = reveal(waveAt(r, i, n))
      if (reduced) { el.style.transform = 'none'; el.style.opacity = w.toFixed(3) }
      else { el.style.opacity = '1'; el.style.transform = `translate3d(0, ${((1 - w) * 108).toFixed(2)}%, 0)` }
    }
    for (let i = 0; i < fades.current.length; i++) {
      const el = fades.current[i]
      if (!el) continue
      const w = reveal(waveAt(r, i === 0 ? 0 : n + 1, n + 2, .12))
      el.style.opacity = w.toFixed(3)
      el.style.transform = reduced ? 'none' : `translate3d(0, ${((1 - w) * 14).toFixed(2)}px, 0)`
    }
  }, 'top 62%', triggerClosest ? own => own.closest<HTMLElement>(triggerClosest) : undefined)
  return (
    <div className={'shead ' + className} ref={ref}>
      <h2 id={id} className="shead__h" tabIndex={-1} data-focus-target="">
        {lines.map((l, i) => (
          <span className="shead__mask" key={i}>
            <span className="shead__line" ref={el => { lineEls.current[i] = el }}>{l}</span>
            {i < lines.length - 1 ? ' ' : null}
          </span>
        ))}
      </h2>
      {lede != null && <p className="shead__lede" ref={el => { fades.current[1] = el }}>{lede}</p>}
    </div>
  )
}

// ---- the Record ------------------------------------------------------------------------------------------------------
const eraOf = (f: { num: string; text: string }) => ERAS.find(e => e.records.includes(f))!

function FactRow({ f, i }: { f: { num: string; text: string }; i: number }) {
  const row = useRef<HTMLLIElement>(null)
  const num = useRef<HTMLSpanElement>(null)
  const rule = useRef<HTMLSpanElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const era = eraOf(f)
  useReveal(row, r => {
    const reduced = store.flags.reduced
    const a = reveal(waveAt(r, 0, 3, .18)), b = reveal(waveAt(r, 1, 3, .18)), c = reveal(waveAt(r, 2, 3, .18))
    if (rule.current) rule.current.style.transform = `scaleX(${(reduced ? 1 : a).toFixed(4)})`
    if (num.current) {
      if (reduced) { num.current.style.transform = 'none'; num.current.style.opacity = b.toFixed(3) }
      else { num.current.style.opacity = '1'; num.current.style.transform = `translate3d(0, ${((1 - b) * 104).toFixed(2)}%, 0)` }
    }
    if (body.current) {
      body.current.style.opacity = c.toFixed(3)
      body.current.style.transform = reduced ? 'none' : `translate3d(0, ${((1 - c) * 18).toFixed(2)}px, 0)`
    }
  }, 'top 66%')
  return (
    <li className="rec__row" ref={row}>
      <span className="rec__rule" ref={rule} aria-hidden="true" />
      <span className="rec__idx" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
      <span className="rec__nummask"><span className="rec__num" ref={num}>{f.num}</span></span>
      <div className="rec__body" ref={body}>
        <p className="rec__text">{f.text}</p>
        <p className="rec__era">{String(era.n).padStart(2, '0')} · {era.name} · {era.subtitle}</p>
      </div>
    </li>
  )
}

/** The seam into the light section: prism slats carrying the dark page above turn edge-on as the paper arrives
 *  (the wall's wave, from the right edge, scrubbed by scroll; reduced motion: they fade). */
const LIP = 16
function Lip() {
  const ref = useRef<HTMLDivElement>(null)
  const slats = useRef<(HTMLSpanElement | null)[]>([])
  useReveal(ref, r => {
    const reduced = store.flags.reduced
    for (let j = 0; j < LIP; j++) {
      const el = slats.current[j]
      if (!el) continue
      const q = smootherstep(clamp01((r - SPREAD * (1 - (j + .5) / LIP)) / (1 - SPREAD)))
      if (reduced) { el.style.transform = 'none'; el.style.opacity = (1 - r).toFixed(3) }
      else { el.style.opacity = '1'; el.style.transform = `rotateY(${(-90 * q).toFixed(2)}deg)` }
      el.style.visibility = (reduced ? r : q) >= .999 ? 'hidden' : 'visible'
    }
  }, 'top 40%')
  return (
    <div className="rec__lip" ref={ref} aria-hidden="true">
      {Array.from({ length: LIP }, (_, j) => <span key={j} ref={el => { slats.current[j] = el }} />)}
    </div>
  )
}

export function Record() {
  return (
    <section id="record" className="sec sec--record" aria-labelledby="record-h">
      <Lip />
      <div className="sec__in rec">
        <div className="rec__aside">
          <SectionHead id="record-h" eyebrow={<>On the record · <span>verified history</span></>} lines={['On the', 'record']}
            lede="Five results that carried Indian sport from the akhara to the podium." triggerClosest=".rec" />
        </div>
        <ol className="rec__list">
          {FACTS.map((f, i) => <FactRow key={f.num} f={f} i={i} />)}
        </ol>
      </div>
    </section>
  )
}
