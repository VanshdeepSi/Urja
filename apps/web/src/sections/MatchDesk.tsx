// M5 · Match desk (DESIGN.md §7) — everything here is SAMPLE DATA and says so.
// - Clip: <video preload="none" muted playsinline>, plays while ≥ 50% visible (never on its own under reduced motion,
//   where it waits for Play), with a Pause / Play button that the visibility logic respects. It is revealed through
//   12 prism slats scrubbed by scroll: the same wave as the wall (smootherstep, SPREAD .6, from the right edge), each
//   slat turning right-edge-forward until it is edge-on. Reduced motion: the slats crossfade.
// - "● LIVE · SAMPLE" card: RAIDERS 21–18 BULLS, Indoor court. The dot breathes on a 1.6 s sine (CSS).
// - Today / Tomorrow: a Segmented (Flip thumb); the two lists share one grid cell and swap on one UI spring whose
//   rows ride a wave. The hockey row's Predict hands the fixture to #predict (preselected) and travels there.
import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { store } from '../core/store'
import { on } from '../core/events'
import { LIVE, FIXTURES } from '../core/content'
import { PRIMARY_LIVE_SCORECARD } from '../data/scorecards'
import { SPRING } from '../core/motion'
import { SPREAD } from '../core/wave'
import { clamp01, smootherstep } from '../core/math'
import { SectionHead, useReveal, reveal } from './Record'
import { Segmented } from './Segmented'
import { DomSpring } from './Odometer'
import { predictFixture } from './Predictions'
import { ScorecardBoard } from './ScorecardBoard'

const SLATS = 12

function Clip() {
  const frame = useRef<HTMLDivElement>(null)
  const media = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const card = useRef<HTMLElement>(null)
  const slatEls = useRef<(HTMLSpanElement | null)[]>([])
  const setters = useRef<{ ry: (v: number) => void; op: (v: number) => void }[]>([])
  const [playing, setPlaying] = useState(false)
  const [poster, setPoster] = useState<string | undefined>(store.flags.preloaderDone ? LIVE.poster : undefined)
  const [clipSrc, setClipSrc] = useState<string | undefined>(undefined)
  const ctl = useRef({ userPaused: false, userPlayed: false, visible: false })

  // the scrubbed 12-slat reveal (+ the clip settling from a slight push-in, + the card rising)
  useReveal(frame, r => {
    const reduced = store.flags.reduced
    if (setters.current.length !== SLATS) {
      setters.current = slatEls.current.map(el => ({
        ry: gsap.quickSetter(el, 'rotationY', 'deg') as (v: number) => void,
        op: gsap.quickSetter(el, 'opacity') as (v: number) => void,
      }))
    }
    for (let j = 0; j < SLATS; j++) {
      const s = setters.current[j], el = slatEls.current[j]
      if (!s || !el) continue
      const d = 1 - (j + .5) / SLATS // distance from the right edge (the scroll wave's origin)
      const q = smootherstep(clamp01((r - SPREAD * d) / (1 - SPREAD)))
      if (reduced) { s.ry(0); s.op(1 - r) }
      else { s.ry(-90 * q); s.op(1) }
      el.style.visibility = (reduced ? r >= .999 : q >= .999) ? 'hidden' : 'visible'
    }
    const e = reveal(r)
    if (media.current) media.current.style.transform = reduced ? 'none' : `scale(${(1.08 - .08 * e).toFixed(4)})`
    if (card.current) {
      const c = reveal(clamp01((r - .35) / .65))
      card.current.style.opacity = (reduced ? c : Math.min(1, c * 1.6)).toFixed(3)
      card.current.style.transform = reduced ? 'none' : `translate3d(0, ${((1 - c) * 28).toFixed(2)}px, 0)`
    }
  }, 'center 62%')

  // playback: ≥ 50% visible, not paused by the user, not hidden; reduced motion waits for Play
  useEffect(() => {
    const v = video.current, f = frame.current
    if (!v || !f) return
    const c = ctl.current
    const sync = () => {
      const allowed = !store.flags.reduced || c.userPlayed
      const want = c.visible && !c.userPaused && allowed && store.flags.preloaderDone && !document.hidden
      if (want && v.paused) v.play().catch(() => { /* autoplay refused: the Play button still works */ })
      else if (!want && !v.paused) v.pause()
    }
    const io = new IntersectionObserver(es => {
      for (const e of es) {
        c.visible = e.isIntersecting && e.intersectionRatio >= .5
        if (e.isIntersecting) setClipSrc(LIVE.clip)
      }
      sync()
    }, { threshold: [0, .25, .5, .75, 1] })
    io.observe(f)
    const onPlay = () => setPlaying(true), onPause = () => setPlaying(false)
    v.addEventListener('playing', onPlay)
    v.addEventListener('play', onPlay)
    v.addEventListener('pause', onPause)
    v.addEventListener('ended', onPause)
    document.addEventListener('visibilitychange', sync)
    const offReady = on('ready', () => { setPoster(LIVE.poster); sync() })
    const mq = matchMedia('(prefers-reduced-motion: reduce)')
    mq.addEventListener('change', sync)
    const m5 = window.__urja && (window.__urja.m5 ??= {})
    if (m5) m5.clip = () => ({ ...c, paused: v.paused, time: +v.currentTime.toFixed(2), ready: v.readyState })
    return () => {
      io.disconnect(); offReady(); mq.removeEventListener('change', sync)
      document.removeEventListener('visibilitychange', sync)
      v.removeEventListener('playing', onPlay); v.removeEventListener('play', onPlay)
      v.removeEventListener('pause', onPause); v.removeEventListener('ended', onPause)
    }
  }, [])

  const toggle = () => {
    const v = video.current, c = ctl.current
    if (!v) return
    if (v.paused) { c.userPaused = false; c.userPlayed = true; v.play().catch(() => {}) }
    else { c.userPaused = true; v.pause() }
  }

  return (
    <figure className="clip">
      <div className="clip__box">
        <div className="clip__frame" ref={frame}>
          <div className="clip__media" ref={media}>
            <video ref={video} className="clip__video" src={clipSrc} poster={poster} preload="none" muted playsInline loop
              disablePictureInPicture aria-label="Sample clip: a kabaddi raid on an indoor court (silent, 11 seconds)" />
          </div>
          <div className="clip__slats" aria-hidden="true">
            {Array.from({ length: SLATS }, (_, j) => <span key={j} className="clip__slat" ref={el => { slatEls.current[j] = el }} />)}
          </div>
          <p className="clip__tag" aria-hidden="true">Sample clip · 0:11</p>
        </div>
        <button type="button" className="clip__toggle" onClick={toggle}
          aria-label={playing ? 'Pause the sample clip' : 'Play the sample clip'}>
          <span className={'clip__icon' + (playing ? ' is-pause' : '')} aria-hidden="true"><i /><i /></span>
          <span className="clip__toggle-t" aria-hidden="true">{playing ? 'Pause' : 'Play'}</span>
        </button>
        <article className="live" ref={card} aria-label="Live match, sample data">
          <p className="live__head"><span className="live__dot" aria-hidden="true" />Live · Sample<span className="live__sport">{PRIMARY_LIVE_SCORECARD.sport}</span></p>
          <p className="live__score">
            <span className="live__team">{PRIMARY_LIVE_SCORECARD.home.name}</span>
            <span className="live__nums"><span className="live__num">{PRIMARY_LIVE_SCORECARD.home.score}</span><span className="live__dash">–</span><span className="live__num">{PRIMARY_LIVE_SCORECARD.away.score}</span></span>
            <span className="live__team">{PRIMARY_LIVE_SCORECARD.away.name}</span>
          </p>
          <p className="live__venue">{PRIMARY_LIVE_SCORECARD.venue}</p>
        </article>
      </div>
      <figcaption className="clip__cap">Silent sample clip · “Kabaddi-japan-2015-10-4” by Nesnad · CC BY-SA 4.0</figcaption>
    </figure>
  )
}

type Day = 'today' | 'tomorrow'
type Fixture = (typeof FIXTURES.today)[number]
const DAYS: Day[] = ['today', 'tomorrow']

function FixtureRow({ f }: { f: Fixture }) {
  const teams = f.home && f.away ? `${f.home} vs ${f.away}` : null
  const summary = teams ? `${f.sport} · ${f.stage} · ${f.home} vs ${f.away} · ${f.venue} · ${f.time}` : `${f.sport} · ${f.stage} · ${f.venue} · ${f.time}`
  return (
    <li className="fx__row" data-fx-row="">
      <span className="sr-only">{summary}</span>
      <time className="fx__time" aria-hidden="true">{f.time}</time>
      <span className="fx__body" aria-hidden="true">
        <span className="fx__title">{teams ?? f.sport}</span>
        {/* one nowrap item per fact, so a line never breaks inside "Main ground" or after a separator */}
        <span className="fx__meta"><span className="fx__items">
          {(teams ? [f.sport, f.stage, f.venue] : [f.stage, f.venue]).map(t => <span key={t}>{t}</span>)}
        </span></span>
      </span>
      {f.predict
        ? <button type="button" className="btn btn--accent fx__cta" onClick={() => predictFixture('hockey')}
            aria-label={`Predict ${f.home} versus ${f.away}`}>Predict<span className="btn__arrow" aria-hidden="true">→</span></button>
        : <span className="fx__status" aria-hidden="true">Upcoming</span>}
    </li>
  )
}

function Fixtures() {
  const [day, setDay] = useState<Day>('today')
  const lists = useRef<Record<Day, HTMLUListElement | null>>({ today: null, tomorrow: null })
  const sp = useRef<DomSpring | null>(null)

  useEffect(() => {
    // k: 0 = today, 1 = tomorrow. Each list's rows ride a wave off its weight; outgoing rows lift away, incoming rise.
    const write = (k: number) => {
      const reduced = store.flags.reduced
      for (const d of DAYS) {
        const ul = lists.current[d]
        if (!ul) continue
        const wt = d === 'today' ? 1 - k : k, rows = ul.children, n = rows.length
        let any = false
        for (let i = 0; i < n; i++) {
          const el = rows[i] as HTMLElement
          const w = smootherstep(clamp01((wt - .1 * i) / (1 - .1 * Math.max(0, n - 1))))
          if (w > .001) any = true
          el.style.opacity = clamp01(w).toFixed(3)
          el.style.transform = reduced ? 'none' : `translate3d(0, ${((1 - w) * (d === 'today' ? -16 : 16)).toFixed(2)}px, 0)`
        }
        ul.style.visibility = any ? 'visible' : 'hidden'
      }
    }
    sp.current = new DomSpring(SPRING.UI, 0, write, 1e-3)
    write(0)
    return () => sp.current?.stop()
  }, [])

  const choose = (d: Day) => { setDay(d); sp.current?.to(d === 'today' ? 0 : 1) }
  const count = (d: Day) => FIXTURES[d].length
  return (
    <div className="fx">
      <div className="fx__head">
        <Segmented label="Show fixtures for" hideLabel className="seg--day" value={day} onChange={choose}
          options={[{ value: 'today', label: 'Today' }, { value: 'tomorrow', label: 'Tomorrow' }]} />
        <p className="fx__count" aria-live="polite">{count(day)} {count(day) === 1 ? 'fixture' : 'fixtures'} · sample</p>
      </div>
      <div className="fx__lists">
        {DAYS.map(d => (
          <ul key={d} className="fx__list" data-day={d} ref={el => { lists.current[d] = el }}
            aria-label={d === 'today' ? 'Today’s fixtures' : 'Tomorrow’s fixtures'} aria-hidden={d !== day} inert={d !== day}>
            {FIXTURES[d].map(f => <FixtureRow key={f.time + f.sport} f={f as Fixture} />)}
          </ul>
        ))}
      </div>
    </div>
  )
}

export function MatchDesk() {
  return (
    <section id="match-desk" className="sec sec--desk" aria-labelledby="desk-h">
      <div className="sec__in desk">
        <SectionHead id="desk-h" className="desk__head" eyebrow={<>Match desk · <span className="tag">Sample data · Demo</span></>}
          lines={['The match desk']} lede="Live scores and today’s fixtures, at a glance. Everything on this desk is sample data." />
        <div className="desk__grid">
          <Clip />
          <Fixtures />
        </div>
        <ScorecardBoard />
      </div>
    </section>
  )
}
