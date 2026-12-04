// M1 · CoverCopy: Official DAASTAN-E URJA'27 crest lockup, editorial hairline divider, mono kicker, CTA pills,
// sequential power3.out entrance choreography, and scrub: 1 focus-pull exit (y + blur(10px) across 0.15 -> 0.60).
import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { store } from '../core/store'
import { addSystem } from '../core/loop'
import { on } from '../core/events'
import { assets } from '../core/assets'
import { yOf } from '../core/layout'
import { COVER } from '../core/content'
import { travelToId } from '../chrome/Header'
import { handleRouteClick } from '../chrome/routeTransition'
import { RUBBER_PX } from './flip'

export function CoverCopy() {
  const root = useRef<HTMLDivElement>(null)
  const hintRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    const el = root.current
    const hint = hintRef.current
    if (!el || !hint) return

    gsap.registerPlugin(ScrollTrigger)

    let alive = true
    let lastOver = 0
    let lastActive = true

    const rule = el.querySelector<HTMLElement>('.jr-cover__rule')
    const mid = el.querySelector<HTMLElement>('.jr-cover__mid')
    const eyebrow = el.querySelector<HTMLElement>('.jr-cover__eyebrow')
    const acts = el.querySelector<HTMLElement>('.jr-cover__acts')
    const hintInner = hint.querySelectorAll<HTMLElement>('.jr-hint__rule, .jr-hint__fine, .jr-hint__coarse')

    let introTl: gsap.core.Timeline | null = null
    let exitTl: gsap.core.Timeline | null = null
    const offs: (() => void)[] = []

    const buildExit = () => {
      exitTl?.scrollTrigger?.kill()
      exitTl?.kill()
      exitTl = null

      const stage = document.querySelector<HTMLElement>('.stage')
      if (!stage) return

      const targets = [rule, mid, hint].filter(Boolean) as HTMLElement[]
      const lowPower = store.flags.reduced || !store.flags.webgl || store.quality.tier === 0
      gsap.set(targets, { y: 0, opacity: 1, filter: 'blur(0px)' })

      if (store.flags.reduced) return

      exitTl = gsap.timeline({
        scrollTrigger: {
          trigger: stage,
          start: 'top top',
          end: () => '+=' + Math.max(320, Math.round((yOf(1) || window.innerHeight) * 0.92)),
          scrub: 1,
          invalidateOnRefresh: true,
        },
      })

      // Map 0..1 timeline exact positions: 0.15 -> 0.60 UI focus-pull exit
      exitTl.to(
        targets,
        lowPower
          ? { opacity: 0, y: -24, duration: 0.45, ease: 'power2.inOut' }
          : { y: -52, opacity: 0, filter: 'blur(10px)', duration: 0.45, ease: 'power2.inOut', stagger: 0.02 },
        0.15
      )
      exitTl.set({}, {}, 1.0)
    }

    const frame = () => {
      const sD = store.stage.sHeld
      const activeNow = sD < 0.28
      if (activeNow !== lastActive) {
        lastActive = activeNow
        el.classList.toggle('is-off', !activeNow)
        hint.classList.toggle('is-off', !activeNow)
        el.inert = !activeNow
      }

      const ov = store.flags.reduced ? 0 : Math.round(store.stage.overshoot * 1e3) / 1e3
      if (ov !== lastOver) {
        lastOver = ov
        const tx = ov === 0 ? '' : `translate3d(${(-ov * RUBBER_PX).toFixed(2)}px,0,0)`
        el.style.transform = tx
        hint.style.transform = tx
      }
    }

    const playEntrance = () => {
      if (!alive) return
      if (store.flags.reduced) {
        gsap.set([rule, eyebrow, acts, hintInner], { opacity: 1, y: 0, yPercent: 0 })
        return
      }
      introTl?.kill()
      gsap.set([rule, eyebrow, acts, hintInner], { y: 18, opacity: 0 })

      // Sequential entrance on inner children (zero conflict with outer ScrollTrigger exit wrappers)
      introTl = gsap.timeline()
      introTl.to([rule, eyebrow, acts, hintInner], {
        y: 0,
        opacity: 1,
        duration: 0.85,
        ease: 'power3.out',
        stagger: 0.06,
      }, 0.35)
    }

    void assets.ready.then(() => document.fonts.ready).then(() => {
      if (!alive) return
      el.style.visibility = ''
      hint.style.visibility = ''
      buildExit()
      if (store.flags.preloaderDone) playEntrance()
      frame()
      offs.push(addSystem('dom', frame, 'copy'))
      offs.push(on('resize', () => { if (alive) buildExit() }))
    })

    if (!store.flags.preloaderDone) {
      offs.push(on('ready', playEntrance))
    }

    return () => {
      alive = false
      offs.forEach(f => f())
      introTl?.kill()
      exitTl?.scrollTrigger?.kill()
      exitTl?.kill()
    }
  }, [])

  return (<>
    <h1 className="sr-only">URJA ’27 — Thapar Institute Annual Sports Festival</h1>
    <div ref={root} className="jr-cover" style={{ visibility: 'hidden' }}>
      <div className="jr-cover__logo">
        <div className="jr-cover__logo-slot" aria-hidden="true" />
      </div>
      <span className="jr-cover__rule" aria-hidden="true" />
      <div className="jr-cover__mid">
        <p className="jr-cover__eyebrow">THAPAR INSTITUTE, PATIALA · ANNUAL SPORTS FESTIVAL</p>
        <div className="jr-cover__acts">
          <a
            className="jr-btn jr-btn--primary"
            href="#campus"
            onClick={e => { e.preventDefault(); travelToId('campus') }}
          >
            <span>Explore TIET grounds</span>
            <span className="jr-btn__arrow" aria-hidden="true">→</span>
          </a>
          <a className="jr-btn" href="/register" onClick={handleRouteClick('/register')}>Enter URJA ’27</a>
        </div>
      </div>
    </div>

    <p ref={hintRef} className="jr-hint jr-hint--hero" style={{ visibility: 'hidden' }}>
      <span className="jr-hint__rule" aria-hidden="true"><i /></span>
      <span className="jr-hint__fine">{COVER.hint.desktop}</span>
      <span className="jr-hint__coarse">{COVER.hint.phone}</span>
    </p>
  </>)
}
