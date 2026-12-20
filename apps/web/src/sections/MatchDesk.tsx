import { useContext, useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { store } from '../core/store'
import { on } from '../core/events'
import { LIVE } from '../core/content'
import { HomeFixtures, matchHref, pickable, sportLabel, type Fixture } from '../site/fixtures'
import { streamSource } from '../site/streams'
import { photo, SPORTS } from '../site/data'
import { travelToId } from '../chrome/Header'
import { SPREAD } from '../core/wave'
import { clamp01, smootherstep } from '../core/math'
import { SectionHead, useReveal, reveal } from './Record'
import { ScorecardBoard } from './ScorecardBoard'
import { Segmented } from './Segmented'

const SLATS = 12

function Clip() {
  const frame = useRef<HTMLDivElement>(null)
  const media = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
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
      </div>
      <figcaption className="clip__cap">Silent sample clip · “Kabaddi-japan-2015-10-4” by Nesnad · CC BY-SA 4.0</figcaption>
    </figure>
  )
}

const date = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata' })
const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' })

function Featured({ match, stale }: { match: Fixture; stale: boolean }) {
  const source = streamSource(match.streamUrl)
  const poster = SPORTS.find(s => s.id === match.sportId)?.photo
  return (
    <figure className="clip">
      <div className="clip__box">
        <div className="clip__frame">
          <img className="clip__fallback" alt="" src={match.sportId === 'kabaddi' ? LIVE.poster : photo(poster ?? 22)} />
        </div>
        <article className="live" aria-live="polite">
          <p className="live__head">{stale ? 'Last score' : <><span className="live__dot" /> Live</>}
            <span className="live__sport">{sportLabel(match.sportId)}</span></p>
          {match.home && match.away ? <p className="live__score">
            <span className="live__team">{match.home}</span>
            <span className="live__nums"><span className="live__num">{match.homeScore}</span><span className="live__dash">–</span><span className="live__num">{match.awayScore}</span></span>
            <span className="live__team">{match.away}</span>
          </p> : <h3>{match.stage}</h3>}
          <p className="live__venue">{match.venue} · <a href={matchHref(match.id)}>Scorecard →</a></p>
        </article>
        {source?.player === 'external'
          ? <a className="clip__toggle" href={source.url} target="_blank" rel="noopener noreferrer">▶ Watch ↗</a>
          : source && <a className="clip__toggle" href={matchHref(match.id) + '&watch=1'}>▶ Watch</a>}
      </div>
    </figure>
  )
}

export function MatchDesk({ onPredict }: { onPredict: (id: string) => void }) {
  const { fixtures, stale, retry, featured } = useContext(HomeFixtures)
  const [day, setDay] = useState<'today' | 'tomorrow'>('today')
  const target = date.format(Date.now() + (day === 'today' ? 0 : 86400000))
  const rows = fixtures?.filter(f => f.status === 'scheduled' && date.format(Date.parse(f.startsAt)) === target)
  return (
    <section id="match-desk" className="sec sec--desk" aria-labelledby="desk-h">
      <div className="sec__in desk">
        <SectionHead id="desk-h" className="desk__head"
          lines={['The match desk']} lede="Follow live scores and upcoming fixtures. All times are in IST." />
        <div className="desk__grid">
          {featured ? <Featured match={featured} stale={stale} /> : <Clip />}
          <div className="fx">
            <div className="fx__head">
              <Segmented label="Show fixtures for" hideLabel className="seg--day" value={day} onChange={setDay}
                options={[{ value: 'today', label: 'Today' }, { value: 'tomorrow', label: 'Tomorrow' }]} />
              <span className="fx__count">{import.meta.env.DEV ? 'Demo · IST' : 'IST'}</span>
            </div>
            {stale && <p role="alert">Feed unavailable. <button className="btn btn--ghost" onClick={retry}>Retry</button></p>}
            {!rows && !stale && <p>Loading matches…</p>}
            {rows?.length === 0 && <p>No upcoming fixtures for {day}.</p>}
            <ul className="fx__list">
              {rows?.slice(0, 4).map(f => (
                <li className="fx__row" key={f.id}>
                  <time className="fx__time" dateTime={f.startsAt}>{time.format(Date.parse(f.startsAt))}</time>
                  <a href={matchHref(f.id)} className="fx__body">
                    <span className="fx__title">{f.home && f.away ? f.home + ' vs ' + f.away : f.stage}</span>
                    <span className="fx__meta">{sportLabel(f.sportId)} · {f.venue}</span>
                  </a>
                  {pickable(f) && <button type="button" className="btn btn--accent fx__cta" onClick={() => {
                    onPredict(f.id)
                    travelToId('predict')
                  }}>Predict →</button>}
                </li>
              ))}
            </ul>
            <a href="/live">All matches &amp; streams →</a>
          </div>
        </div>
        {fixtures && !featured && !stale && <ScorecardBoard />}
      </div>
    </section>
  )
}
