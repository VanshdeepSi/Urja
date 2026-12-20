// Shared scroll-reveal primitives used by festival sections (MatchDesk, CampusArena, Predictions, Footer).
import { useRef, type ReactNode, type RefObject } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useGSAP } from '@gsap/react'
import { store } from '../core/store'
import { on } from '../core/events'
import { assets } from '../core/assets'
import { EASE } from '../core/motion'
import { clamp01 } from '../core/math'

gsap.registerPlugin(ScrollTrigger, useGSAP)

let revealEase: ((p: number) => number) | null = null
/** The registered CustomEase 'reveal'. */
export const reveal = (p: number) => (revealEase ??= gsap.parseEase(EASE.reveal.ease) as (p: number) => number)(p)
/** Line i of n rides the wave: starts .14 of the run after line i - 1. */
export const waveAt = (r: number, i: number, n: number, lag = .14) =>
  clamp01((r - lag * i) / Math.max(1e-3, 1 - lag * Math.max(0, n - 1)))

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

export function useReveal(
  ref: RefObject<HTMLElement | null>,
  apply: (r: number) => void,
  end = 'top 58%',
  resolve?: (own: HTMLElement) => HTMLElement | null,
) {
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

export function SectionHead({
  id,
  lines,
  lede,
  className = '',
  triggerClosest,
}: {
  id: string
  eyebrow?: ReactNode
  lines: string[]
  lede?: ReactNode
  className?: string
  triggerClosest?: string
}) {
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
