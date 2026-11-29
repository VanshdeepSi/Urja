// M1 · CoverCopy (DESIGN.md §3.2, §7 M1): kicker, the page title and the input hint, bottom-left over the cover scrim.
// Rises in once the preloader is gone (the time-driven intro), then exits on the `reveal` ease over s 0–.42, scrubbed
// by sDamped and fully reversible. Reduced motion: opacity only, on the shared sequential crossfade.
import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { SplitText } from 'gsap/SplitText'
import { store } from '../core/store'
import { addSystem } from '../core/loop'
import { on } from '../core/events'
import { assets } from '../core/assets'
import { clamp } from '../core/math'
import { COVER } from '../core/content'
import { Reveal, MASK, FADE, RUBBER_PX, fade, stepFade } from './flip'

const EXIT = 0.42

export function CoverCopy() {
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = root.current
    if (!el) return
    gsap.registerPlugin(SplitText)
    const reveal = gsap.parseEase('reveal') as (x: number) => number
    let alive = true, split: SplitText | null = null, items: Reveal | null = null
    let lastPin = NaN, lastPout = NaN, wasReduced = false, lastOp = NaN, lastOver = 0
    const intro = { p: store.flags.preloaderDone ? 1 : 0 }
    const offs: (() => void)[] = []

    const build = () => {
      split?.revert()
      const title = el.querySelector<HTMLElement>('.jr-cover__title')
      split = null
      void title
      items = new Reveal()
      items.add(el.querySelector<HTMLElement>('.jr-kicker .jr-mask__in'), MASK)
      el.querySelectorAll<HTMLElement>('.jr-cover__pre > .jr-mask__in, .jr-cover__big > .jr-mask__in').forEach(l => items!.add(l, MASK))
      items.add(el.querySelector<HTMLElement>('.jr-hint'), FADE)
      lastPin = lastPout = NaN
    }

    const frame = () => {
      if (!items) return
      const sD = store.stage.sHeld
      if (store.flags.reduced) {
        stepFade()
        if (!wasReduced) { wasReduced = true; items.flat() }
        const op = fade.op[0]
        if (op !== lastOp) { lastOp = op; el.style.opacity = op === 1 ? '' : op.toFixed(3) }
        return
      }
      if (wasReduced) { wasReduced = false; lastOp = NaN; el.style.opacity = ''; lastPin = NaN }
      const ov = Math.round(store.stage.overshoot * 1e3) / 1e3
      if (ov !== lastOver) { lastOver = ov; el.style.transform = ov === 0 ? '' : `translate3d(${(-ov * RUBBER_PX).toFixed(2)}px,0,0)` }
      const pin = intro.p, pout = clamp(sD / EXIT, 0, 1)
      if (pin === lastPin && pout === lastPout) return
      lastPin = pin; lastPout = pout
      items.apply(pin, pout, reveal) // fully out = clipped by the masks / opacity 0, still in the accessibility tree
    }

    void assets.ready.then(() => document.fonts.ready).then(() => {
      if (!alive) return
      build()
      frame()
      el.style.visibility = ''
      offs.push(addSystem('dom', frame, 'copy'))
      offs.push(on('resize', () => { if (alive) build() }))
    })
    const startIntro = () => {
      if (store.flags.reduced) { intro.p = 1; return }
      gsap.to(intro, { p: 1, duration: 1.5, ease: 'none', delay: 0.15 })
    }
    if (store.flags.preloaderDone) intro.p = 1
    else offs.push(on('ready', startIntro))

    return () => { alive = false; offs.forEach(f => f()); gsap.killTweensOf(intro); split?.revert() }
  }, [])

  return (
    <div ref={root} className="jr-cover" style={{ visibility: 'hidden' }}>
      <hgroup>
        <h1 className="jr-cover__title" aria-label={COVER.title}>
          <span className="jr-mask jr-cover__pre"><span className="jr-mask__in">The Evolution of</span></span>
          <span className="jr-mask jr-cover__big"><span className="jr-mask__in">Indian Sports</span></span>
        </h1>
      </hgroup>
      <p className="jr-hint">
        <span className="jr-hint__rule" aria-hidden="true"><i /></span>
        <span className="jr-hint__fine">{COVER.hint.desktop}</span>
        <span className="jr-hint__coarse">{COVER.hint.phone}</span>
      </p>
    </div>
  )
}
