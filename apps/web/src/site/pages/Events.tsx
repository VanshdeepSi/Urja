// URJA 2027 · Events. The nine URJA '26 sports as a filterable card grid (FLIP reflow via the Web Animations API),
// a detail dialog per sport (focus managed, Esc / backdrop / drag-down to close), "A day at URJA" as a scroll-filled
// timeline, Mid Match Madness flip cards and a closing call to register. All timings are URJA '26 timings.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent as RPointerEvent } from 'react'
import { PageHero } from '../PageHero'
import { useReveal } from '../useReveal'
import { ALSO, SPORTS, photo, REGISTER } from '../data'
import type { Sport } from '../data'
import './events.css'

type Filter = 'All' | 'Team' | 'Individual'
const FILTERS: Filter[] = ['All', 'Team', 'Individual']
const TALL = new Set([2, 4, 5, 6, 7, 13, 14, 16, 20, 21, 22, 23])
const pad = (n: number) => String(n).padStart(2, '0')
const v = (o: Record<string, string | number>) => o as CSSProperties
const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
const minutes = (t: string) => {
  const m = /(\d+):(\d+)\s*(AM|PM)/i.exec(t)
  if (!m) return 0
  return ((+m[1] % 12) + (m[3].toUpperCase() === 'PM' ? 12 : 0)) * 60 + +m[2]
}
const matchesKind = (s: Sport, f: Filter) => f === 'All' || s.kind === f || s.kind === 'Team & individual'
const matchesQuery = (s: Sport, q: string) => {
  const n = q.trim().toLowerCase()
  if (!n) return true
  return [s.name, s.venue, s.kind, ...s.madness.map(m => m.name)].some(x => x.toLowerCase().includes(n))
}
const MADNESS = SPORTS.flatMap(s => s.madness.map(m => ({ ...m, sport: s })))

function srcSet(n: number) {
  const tall = TALL.has(n)
  return `${photo(n, 'sm')} ${tall ? 400 : 600}w, ${photo(n, 'lg')} ${tall ? 1067 : 1600}w`
}

/* ------------------------------------------------------------------ sport motifs (no photo) */
function Motif({ id }: { id: string }) {
  if (id === 'tennis') return (
    <svg className="ev-art__svg" viewBox="0 0 400 500" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <g stroke="rgb(243 236 222 / .55)" strokeWidth="3" fill="none">
        <path d="M40 -10 L40 520 M360 -10 L360 520 M80 -10 L80 520 M320 -10 L320 520 M80 250 L320 250 M200 120 L200 380 M80 120 L320 120 M80 380 L320 380" />
      </g>
      <g transform="rotate(-32 200 250)">
        <ellipse cx="200" cy="170" rx="92" ry="118" fill="none" stroke="#0e0c0b" strokeWidth="16" />
        <clipPath id="ev-rk"><ellipse cx="200" cy="170" rx="84" ry="110" /></clipPath>
        <g clipPath="url(#ev-rk)" stroke="#0e0c0b" strokeWidth="3" opacity=".75">
          {Array.from({ length: 11 }, (_, i) => <path key={'a' + i} d={`M${120 + i * 16} 50 V290`} />)}
          {Array.from({ length: 14 }, (_, i) => <path key={'b' + i} d={`M100 ${66 + i * 16} H300`} />)}
        </g>
        <path d="M184 286 L192 330 H208 L216 286" fill="#0e0c0b" />
        <rect x="188" y="326" width="24" height="120" rx="8" fill="#0e0c0b" />
        <g stroke="rgb(243 236 222 / .35)" strokeWidth="3">
          {Array.from({ length: 7 }, (_, i) => <path key={i} d={`M189 ${344 + i * 14} l22 -6`} />)}
        </g>
      </g>
      <circle className="ev-art__ball" cx="300" cy="92" r="30" fill="rgb(217 115 59)" />
      <path d="M276 74 q24 18 0 40 M324 70 q-24 22 0 44" stroke="rgb(14 12 11 / .55)" strokeWidth="3" fill="none" transform="rotate(20 300 92)" />
    </svg>
  )
  if (id === 'shooting') return (
    <svg className="ev-art__svg" viewBox="0 0 400 500" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <g className="ev-art__rings" fill="none">
        {[180, 150, 120, 90, 60].map((r, i) => (
          <circle key={r} cx="200" cy="220" r={r} stroke="rgb(243 236 222 / .7)" strokeWidth={i === 4 ? 3 : 2}
            fill={i === 2 ? 'rgb(243 236 222 / .06)' : 'none'} />
        ))}
        <circle cx="200" cy="220" r="30" fill="#E8743B" />
        <circle cx="200" cy="220" r="8" fill="#0e0c0b" />
      </g>
      <g stroke="rgb(217 115 59)" strokeWidth="2.5" className="ev-art__cross">
        <path d="M200 10 V150 M200 290 V430 M-10 220 H130 M270 220 H410" />
        <circle cx="200" cy="220" r="100" fill="none" strokeDasharray="4 10" />
      </g>
      <g fill="#0e0c0b" stroke="rgb(243 236 222 / .8)" strokeWidth="2">
        <circle cx="208" cy="214" r="6" /><circle cx="190" cy="232" r="6" /><circle cx="236" cy="190" r="6" />
      </g>
      <g fill="rgb(243 236 222 / .7)" fontFamily="IBM Plex Mono, monospace" fontSize="14">
        <text x="206" y="68">8</text><text x="206" y="98">9</text><text x="206" y="128">10</text>
      </g>
    </svg>
  )
  if (id === 'table-tennis') return (
    <svg className="ev-art__svg" viewBox="0 0 400 500" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <path d="M-20 360 L120 150 H280 L420 360 Z" fill="rgb(14 12 11 / .9)" />
      <path d="M200 150 V360 M-20 360 H420 M120 150 L-20 360 M280 150 L420 360" stroke="rgb(243 236 222 / .8)" strokeWidth="3" fill="none" />
      <path d="M58 250 H342" stroke="rgb(243 236 222 / .9)" strokeWidth="2" />
      <path d="M58 228 H342 V252 H58 Z" fill="rgb(243 236 222 / .14)" stroke="rgb(243 236 222 / .7)" strokeWidth="2" />
      <path d="M40 360 V440 M360 360 V440" stroke="rgb(14 12 11 / .9)" strokeWidth="10" />
      <g transform="rotate(28 285 120)">
        <circle cx="285" cy="100" r="62" fill="#c63a2a" stroke="#0e0c0b" strokeWidth="6" />
        <rect x="273" y="158" width="24" height="70" rx="7" fill="#8a5a32" stroke="#0e0c0b" strokeWidth="4" />
      </g>
      <path className="ev-art__arc" d="M90 300 Q150 60 248 190" fill="none" stroke="rgb(14 12 11 / .45)" strokeWidth="2.5" strokeDasharray="3 9" />
      <circle className="ev-art__ball" cx="96" cy="292" r="11" fill="#fff8ec" stroke="#0e0c0b" strokeWidth="2" />
    </svg>
  )
  return (
    <svg className="ev-art__svg" viewBox="0 0 400 500" aria-hidden="true">
      <circle cx="200" cy="250" r="140" fill="none" stroke="rgb(243 236 222 / .5)" strokeWidth="3" />
    </svg>
  )
}

function Media({ s, sizes, className = '' }: { s: Sport; sizes: string; className?: string }) {
  if (s.photo != null) return (
    <span className={'ev-media ' + className}>
      <img src={photo(s.photo, 'sm')} srcSet={srcSet(s.photo)} sizes={sizes} width={400} height={500} alt="" loading="lazy" decoding="async" />
    </span>
  )
  return (
    <span className={`ev-media ev-art ev-art--${s.id} ${className}`}>
      <Motif id={s.id} />
      <span className="ev-art__word" aria-hidden="true">{s.name}</span>
    </span>
  )
}

/* ------------------------------------------------------------------ the grid with FLIP filtering */
type Box = { x: number; y: number; w: number; h: number }

function useFlip(gridRef: React.RefObject<HTMLUListElement | null>, items: React.RefObject<Map<string, HTMLLIElement>>,
  key: string) {
  const snap = useRef<{ boxes: Map<string, Box>; h: number } | null>(null)
  const capture = useCallback(() => {
    const g = gridRef.current
    if (!g) return
    const gr = g.getBoundingClientRect()
    const boxes = new Map<string, Box>()
    items.current.forEach((el, id) => {
      if (el.dataset.gone != null) return
      const r = el.getBoundingClientRect()
      boxes.set(id, { x: r.left - gr.left, y: r.top - gr.top, w: r.width, h: r.height })
    })
    snap.current = { boxes, h: gr.height }
  }, [gridRef, items])

  useLayoutEffect(() => {
    const g = gridRef.current, s = snap.current
    snap.current = null
    if (!g || !s) return
    const still = reduced()
    items.current.forEach(el => el.getAnimations().forEach(a => a.cancel()))
    g.getAnimations().forEach(a => a.cancel())
    const gr = g.getBoundingClientRect()
    let enter = 0
    items.current.forEach((el, id) => {
      const before = s.boxes.get(id)
      const gone = el.dataset.gone != null
      if (gone) {
        if (!before) return
        Object.assign(el.style, { left: before.x + 'px', top: before.y + 'px', width: before.w + 'px', height: before.h + 'px' })
        if (still) return
        el.animate([
          { opacity: 1, transform: 'scale(1)', visibility: 'visible' },
          { opacity: 0, transform: 'scale(.86)', visibility: 'visible' },
        ], { duration: 320, easing: 'cubic-bezier(.4,0,.2,1)' })
        return
      }
      el.style.left = el.style.top = el.style.width = el.style.height = ''
      if (still) return
      const r = el.getBoundingClientRect()
      const now = { x: r.left - gr.left, y: r.top - gr.top }
      if (!before) {
        el.animate([
          { opacity: 0, transform: 'translateY(28px) scale(.92)' },
          { opacity: 1, transform: 'none' },
        ], { duration: 620, delay: 120 + enter++ * 55, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' })
        return
      }
      const dx = before.x - now.x, dy = before.y - now.y
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return
      el.animate([
        { transform: `translate(${dx}px, ${dy}px)` },
        { transform: 'none' },
      ], { duration: 640, easing: 'cubic-bezier(.16,1,.3,1)' })
    })
    if (!still && Math.abs(s.h - gr.height) > 1) {
      g.animate([{ height: s.h + 'px' }, { height: gr.height + 'px' }], { duration: 560, easing: 'cubic-bezier(.16,1,.3,1)' })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return capture
}

function SportCard({ s, i, gone, onOpen, setRef }: {
  s: Sport; i: number; gone: boolean; onOpen: (s: Sport) => void; setRef: (el: HTMLLIElement | null) => void
}) {
  return (
    <li ref={setRef} className="ev-card" data-gone={gone ? '' : undefined} aria-hidden={gone || undefined} inert={gone}>
      <button type="button" className="ev-card__btn" aria-haspopup="dialog" onClick={() => onOpen(s)}
        aria-label={`${s.name}: ${s.kind}, ${s.venue}, URJA ’26 start ${s.time}. Open details`}>
        <Media s={s} sizes="(max-width: 767px) 92vw, (max-width: 1100px) 46vw, 30vw" className="ev-card__media" />
        <span className="ev-card__shade" aria-hidden="true" />
        <span className="ev-card__top" aria-hidden="true">
          <span className="ev-card__n">{pad(i + 1)}<i>/{pad(SPORTS.length)}</i></span>
          <span className="tag ev-card__kind">{s.kind}</span>
        </span>
        <span className="ev-card__corner" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M7 17 17 7M9 7h8v8" fill="none" stroke="currentColor" strokeWidth="2.4" /></svg>
        </span>
        <span className="ev-card__body" aria-hidden="true">
          <span className="ev-card__name">{s.name}</span>
          <span className="ev-card__meta">
            <span className="ev-card__time"><b>{s.time}</b><small>URJA ’26 timing</small></span>
            <span className="ev-card__venue">{s.venue}</span>
          </span>
          {s.madness.length > 0 && <span className="ev-card__mm">+{s.madness.length} Mid Match Madness</span>}
        </span>
      </button>
    </li>
  )
}

/* ------------------------------------------------------------------ dialog */
function SportDialog({ sport, list, onNav, onClosed }: {
  sport: Sport | null; list: Sport[]; onNav: (s: Sport) => void; onClosed: () => void
}) {
  const dlg = useRef<HTMLDialogElement>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)
  const closing = useRef(false)
  const drag = useRef<{ y0: number; t0: number; dy: number; id: number } | null>(null)
  const [shown, setShown] = useState<Sport | null>(sport)
  if (sport && sport !== shown) setShown(sport)

  useEffect(() => {
    const d = dlg.current
    if (!d) return
    if (sport && !d.open) {
      d.showModal()
      closeBtn.current?.focus()
      document.documentElement.classList.add('ev-locked')
    }
  }, [sport])

  const finish = useCallback(() => {
    const d = dlg.current
    closing.current = false
    if (d?.open) d.close()
  }, [])

  const close = useCallback(() => {
    const d = dlg.current
    if (!d || !d.open || closing.current) return
    if (reduced()) { finish(); return }
    closing.current = true
    const phone = matchMedia('(max-width: 767px)').matches
    const from = drag.current?.dy ?? 0
    d.style.transform = ''
    const a = d.animate(phone
      ? [{ transform: `translateY(${from}px)` }, { transform: 'translateY(105%)' }]
      : [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(18px) scale(.97)' }],
    { duration: phone ? 340 : 260, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' })
    try { d.animate({ opacity: [1, 0] }, { duration: 300, pseudoElement: '::backdrop', fill: 'forwards' }) } catch { /* older engines */ }
    a.onfinish = () => { finish(); d.getAnimations({ subtree: true }).forEach(x => x.cancel()) }
  }, [finish])

  const idx = shown ? list.findIndex(x => x.id === shown.id) : -1
  const go = (step: number) => {
    if (idx < 0 || list.length < 2) return
    onNav(list[(idx + step + list.length) % list.length])
  }

  const down = (e: RPointerEvent<HTMLElement>) => {
    if (e.pointerType === 'mouse' || !matchMedia('(max-width: 767px)').matches) return
    if ((e.target as HTMLElement).closest('button, a')) return
    drag.current = { y0: e.clientY, t0: performance.now(), dy: 0, id: e.pointerId }
    e.currentTarget.setPointerCapture(e.pointerId)
    dlg.current!.style.transition = 'none'
  }
  const move = (e: RPointerEvent<HTMLElement>) => {
    const s = drag.current
    if (!s || s.id !== e.pointerId) return
    const dy = e.clientY - s.y0
    s.dy = dy > 0 ? dy : dy / 6
    dlg.current!.style.transform = `translateY(${s.dy}px)`
  }
  const up = (e: RPointerEvent<HTMLElement>) => {
    const s = drag.current
    if (!s || s.id !== e.pointerId) return
    const d = dlg.current!
    const vel = s.dy / Math.max(1, performance.now() - s.t0)
    if (s.dy > Math.min(140, d.offsetHeight * .25) || (vel > .6 && s.dy > 30)) { close(); drag.current = null; return }
    drag.current = null
    d.style.transition = 'transform .45s cubic-bezier(.34,1.4,.64,1)'
    d.style.transform = ''
  }

  const s = shown
  return (
    <dialog ref={dlg} className="ev-dlg" aria-labelledby="ev-dlg-title"
      onCancel={e => { e.preventDefault(); close() }}
      onClose={() => { closing.current = false; drag.current = null; if (dlg.current) { dlg.current.style.transform = ''; dlg.current.style.transition = '' } document.documentElement.classList.remove('ev-locked'); onClosed() }}
      onClick={e => { if (e.target === dlg.current) close() }}
      onKeyDown={e => {
        if ((e.target as HTMLElement).tagName === 'INPUT') return
        if (e.key === 'ArrowRight') { e.preventDefault(); go(1) } else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1) }
      }}>
      {s && (
        <div className="ev-dlg__in" key={s.id}>
          <div className="ev-dlg__grab" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
            <span className="ev-dlg__handle" aria-hidden="true" />
            <Media s={s} sizes="(max-width: 767px) 100vw, 50vw" className="ev-dlg__media" />
            <span className="ev-dlg__count mono" aria-hidden="true">{pad(SPORTS.indexOf(s) + 1)} / {pad(SPORTS.length)}</span>
          </div>
          <div className="ev-dlg__body">
            <div className="ev-dlg__bar">
              <span className="tag">{s.kind}</span>
              <button ref={closeBtn} type="button" className="ev-dlg__close" onClick={close}>
                <span>Close</span>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" strokeWidth="2.2" /></svg>
              </button>
            </div>
            <h2 id="ev-dlg-title" className="ev-dlg__title">{s.name}</h2>
            <p className="ev-dlg__blurb">{s.blurb}</p>
            <dl className="ev-dlg__facts">
              <div><dt>Start time</dt><dd>{s.time}<small>URJA ’26 timing · 2027 TBA</small></dd></div>
              <div><dt>Venue</dt><dd>{s.venue}<small>Thapar Institute campus</small></dd></div>
              <div><dt>Format</dt><dd>{s.kind}<small>Rules with registration</small></dd></div>
            </dl>
            {s.madness.length > 0 && (
              <section className="ev-dlg__mm" aria-labelledby="ev-dlg-mm">
                <h3 id="ev-dlg-mm" className="mono">Mid Match Madness</h3>
                <ul>
                  {s.madness.map(m => (
                    <li key={m.name}><b>{m.name}</b><em>{m.tagline}</em></li>
                  ))}
                </ul>
                <p className="ev-dlg__note">Open to anyone at the venue, between matches.</p>
              </section>
            )}
            <div className="ev-dlg__actions">
              <a className="ev-btn ev-btn--accent" href={`${REGISTER.href}?sport=${encodeURIComponent(s.id)}`}>
                Register for {s.name}<span aria-hidden="true">→</span>
              </a>
              {list.length > 1 && (
                <span className="ev-dlg__nav">
                  <button type="button" className="ev-round" onClick={() => go(-1)} aria-label={`Previous sport: ${list[(idx - 1 + list.length) % list.length]?.name}`}>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 8 12l7 7" fill="none" stroke="currentColor" strokeWidth="2.2" /></svg>
                  </button>
                  <button type="button" className="ev-round" onClick={() => go(1)} aria-label={`Next sport: ${list[(idx + 1) % list.length]?.name}`}>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.2" /></svg>
                  </button>
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </dialog>
  )
}

/* ------------------------------------------------------------------ timeline */
function DayTimeline() {
  const slots = useMemo(() => {
    const sorted = [...SPORTS].sort((a, b) => minutes(a.time) - minutes(b.time))
    const out: { time: string; m: number; sports: Sport[] }[] = []
    sorted.forEach(s => {
      const last = out[out.length - 1]
      if (last && last.time === s.time) last.sports.push(s)
      else out.push({ time: s.time, m: minutes(s.time), sports: [s] })
    })
    return out
  }, [])
  const track = useRef<HTMLOListElement>(null)
  const fill = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const t = track.current, f = fill.current
    if (!t || !f) return
    const items = [...t.querySelectorAll<HTMLElement>('.tl__slot')]
    let raf = 0
    const tick = () => {
      raf = 0
      const r = t.getBoundingClientRect()
      const line = innerHeight * .6
      const p = Math.min(1, Math.max(0, (line - r.top) / r.height))
      f.style.setProperty('--p', String(p))
      items.forEach(el => {
        const dot = el.getBoundingClientRect().top + 30
        el.classList.toggle('is-lit', dot <= line)
      })
    }
    const on = () => { if (!raf) raf = requestAnimationFrame(tick) }
    tick()
    addEventListener('scroll', on, { passive: true })
    addEventListener('resize', on)
    return () => { removeEventListener('scroll', on); removeEventListener('resize', on); cancelAnimationFrame(raf) }
  }, [])

  let lastHalf = ''
  return (
    <section className="sect tl" id="day" aria-labelledby="tl-h">
      <div className="wrap tl__grid">
        <header className="tl__head">
          <h2 id="tl-h" className="sect__h">A day at <span className="ev-serif">URJA</span></h2>
          <p className="sect__p">First whistle at seven, last rally under the hall lights. This is how the day ran at URJA ’26.</p>
          <p className="tl__note" role="note">
                        These are <strong>URJA ’26 timings</strong>. The URJA 2027 schedule is to be announced with the dates.
          </p>
        </header>
        <div className="tl__body">
          <span className="tl__rail" aria-hidden="true"><span className="tl__fill" ref={fill} /></span>
          <ol className="tl__track" ref={track}>
            {slots.map((slot, i) => {
              const half = slot.m < 12 * 60 ? 'Morning' : 'Afternoon'
              const label = half !== lastHalf ? half : ''
              lastHalf = half
              return (
                <li key={slot.time} className="tl__slot reveal" style={v({ '--d': i })}>
                  {label && <span className="tl__half mono" aria-hidden="true">{label}</span>}
                  <span className="tl__dot" aria-hidden="true" />
                  <time className="tl__time">{slot.time.replace(/\s*(AM|PM)/, '')}<small>{/PM/.test(slot.time) ? 'PM' : 'AM'}</small></time>
                  <div className="tl__cards">
                    {slot.sports.map(s => (
                      <div key={s.id} className="tl__card">
                        <Media s={s} sizes="120px" className="tl__thumb" />
                        <div>
                          <h3 className="tl__name">{s.name}</h3>
                          <p className="tl__meta">{s.venue} · {s.kind}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </li>
              )
            })}
          </ol>
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ Mid Match Madness */
function Madness() {
  const [flipped, setFlipped] = useState<Set<string>>(() => new Set())
  const toggle = (k: string) => setFlipped(p => { const n = new Set(p); if (n.has(k)) n.delete(k); else n.add(k); return n })
  return (
    <section className="sect mm" id="madness" aria-labelledby="mm-h">
      <div className="wrap">
        <div className="sect__head">
          <div>
            <h2 id="mm-h" className="sect__h">Mid Match <span className="ev-serif">Madness</span></h2>
          </div>
          <p className="sect__p">{MADNESS.length} quick-fire skill challenges, run courtside while the teams catch their breath. No team, no registration: step up and have a go. Tap a card to flip it.</p>
        </div>
        <ul className="mm__grid">
          {MADNESS.map((m, i) => {
            const k = m.sport.id + ':' + m.name
            const on = flipped.has(k)
            return (
              <li key={k} className="mm__item reveal" style={v({ '--d': i % 4 })}>
                <button type="button" className={'mm__card' + (on ? ' is-flipped' : '')} aria-pressed={on} onClick={() => toggle(k)}>
                  <span className="mm__in">
                    <span className="mm__face mm__front">
                      <span className="mm__n mono">{pad(i + 1)}</span>
                      <span className="mm__name">{m.name}</span>
                      <span className="mm__tag">{m.tagline}</span>
                      <span className="mm__foot mono">{m.sport.name}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.7M20 4v4.7h-4.7M20 12a8 8 0 0 1-13.7 5.6L4 15.3M4 20v-4.7h4.7" fill="none" stroke="currentColor" strokeWidth="2" /></svg></span>
                    </span>
                    <span className="mm__face mm__back">
                      <span className="mm__n mono">{m.name}</span>
                      <span className="mm__sport">{m.sport.name}</span>
                      <span className="mm__open">Open to anyone at the venue</span>
                      <span className="mm__foot mono">{m.sport.venue} · URJA ’26 from {m.sport.time}</span>
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ page */
export default function Events() {
  const [filter, setFilter] = useState<Filter>('All')
  const [query, setQuery] = useState(() => new URLSearchParams(location.search).get('q') ?? '')
  const [active, setActive] = useState<Sport | null>(null)
  const gridRef = useRef<HTMLUListElement>(null)
  const barRef = useRef<HTMLDivElement>(null)
  const items = useRef(new Map<string, HTMLLIElement>())
  const visible = useMemo(() => SPORTS.filter(s => matchesKind(s, filter) && matchesQuery(s, query)), [filter, query])
  const key = visible.map(s => s.id).join(',')
  const capture = useFlip(gridRef, items, key)
  const counts = useMemo(() => Object.fromEntries(FILTERS.map(f => [f, SPORTS.filter(s => matchesKind(s, f)).length])) as Record<Filter, number>, [])
  const opener = useRef<string | null>(null)
  useReveal([])

  // When the bar is stuck and the grid top has scrolled away, bring the grid back under the bar so the reflow is seen.
  const toTop = () => {
    const g = gridRef.current, bar = barRef.current
    if (!g || !bar) return
    const top = g.getBoundingClientRect().top, under = bar.getBoundingClientRect().bottom + 16
    if (top < under - 2) scrollTo({ top: scrollY + top - under, behavior: reduced() ? 'auto' : 'smooth' })
  }
  const pick = (f: Filter) => { if (f === filter) return; capture(); setFilter(f); toTop() }
  const search = (q: string) => { capture(); setQuery(q); toTop() }
  const reset = () => { capture(); setQuery(''); setFilter('All'); toTop() }
  const open = (s: Sport) => { opener.current = s.id; setActive(s) }
  const closed = () => {
    const id = opener.current
    setActive(null)
    const btn = id ? items.current.get(id)?.querySelector('button') : null
    btn?.focus({ preventScroll: true })
  }
  const nav = (s: Sport) => { opener.current = s.id; setActive(s) }

  const fi = FILTERS.indexOf(filter)
  return (
    <div className="ev">
      <PageHero eyebrow="URJA 2027 · Events" title={['Nine sports.', 'One arena.']} photos={[10, 16, 22]}
        lede={<>From the 7 AM track to floodlit football, every game URJA plays on the Thapar campus. Pick a sport, see when it ran at URJA ’26, and get your team ready for <em className="ev-serif">2027</em>.</>}>
        <div className="ev-hero__row">
          <dl className="ev-hero__stats">
            <div><dt>Sports</dt><dd>{pad(SPORTS.length)}</dd></div>
            <div><dt>Challenges</dt><dd>{pad(MADNESS.length)}</dd></div>
            <div><dt>First whistle ’26</dt><dd>7:00<small>AM</small></dd></div>
          </dl>
          <nav className="ev-hero__jump" aria-label="On this page">
            <a href="#sports">Sports</a><a href="#day">Schedule</a><a href="#madness">Madness</a>
          </nav>
        </div>
      </PageHero>

      <section className="ev-sports" id="sports" aria-labelledby="sports-h">
        <div className="wrap">
          <div className="sect__head ev-sports__head">
            <div>
              <h2 id="sports-h" className="sect__h">Pick your <span className="ev-serif">game</span></h2>
            </div>
            <p className="sect__p">The nine sports of URJA ’26. The URJA 2027 line-up is confirmed with the schedule; open any card for details and registration.</p>
          </div>
        </div>

        <div className="ev-bar" role="search" ref={barRef}>
          <div className="wrap ev-bar__in">
            <div className="ev-seg" role="group" aria-label="Filter by format" style={v({ '--i': fi })}>
              <span className="ev-seg__pill" aria-hidden="true" />
              {FILTERS.map(f => (
                <button key={f} type="button" className="ev-seg__btn" aria-pressed={filter === f} onClick={() => pick(f)}>
                  {f}<span className="ev-seg__n">{counts[f]}</span>
                </button>
              ))}
            </div>
            <label className="ev-search" htmlFor="ev-q">
              <span className="sr-only">Search sports</span>
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" /><path d="m16 16 4.5 4.5" stroke="currentColor" strokeWidth="2" /></svg>
              <input id="ev-q" aria-label="Search sports" type="search" placeholder="Search sport, venue, challenge" value={query} onChange={e => search(e.target.value)}
                onKeyDown={e => { if (e.key === 'Escape' && query) { e.preventDefault(); search('') } }} autoComplete="off" spellCheck={false} />
              {query && (
                <button type="button" className="ev-search__clear" onClick={() => search('')} aria-label="Clear search">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17" stroke="currentColor" strokeWidth="2.2" /></svg>
                </button>
              )}
            </label>
            <p className="ev-bar__count mono" aria-live="polite">
              <b>{pad(visible.length)}</b> / {pad(SPORTS.length)} <span className="ev-bar__ct-l">sports</span>
            </p>
          </div>
        </div>

        <div className="wrap">
          <ul className="ev-grid" ref={gridRef}>
            {SPORTS.map((s, i) => (
              <SportCard key={s.id} s={s} i={i} gone={!visible.includes(s)} onOpen={open}
                setRef={el => { if (el) items.current.set(s.id, el); else items.current.delete(s.id) }} />
            ))}
          </ul>
          {visible.length === 0 && (
            <div className="ev-empty">
              <p className="ev-empty__h">No sport matches <span className="ev-serif">“{query.trim()}”</span>{filter !== 'All' ? ` in ${filter.toLowerCase()}` : ''}.</p>
              <button type="button" className="ev-btn ev-btn--ghost" onClick={reset}>Show all sports</button>
            </div>
          )}

          <div className="ev-also reveal">
            <ul>
              {ALSO.map(a => (
                <li key={a.id} className="ev-also__item">
                  <img src={photo(a.photo, 'sm')} width={112} height={112} alt="" loading="lazy" decoding="async" />
                  <span><b>{a.name}</b><em>{a.blurb}</em></span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <DayTimeline />
      <Madness />

      <section className="ev-cta" aria-labelledby="cta-h">
        <div className="ev-cta__media" aria-hidden="true">
          <img src={photo(1)} width={1600} height={1067} alt="" loading="lazy" decoding="async" />
          <img src={photo(12)} width={1600} height={1067} alt="" loading="lazy" decoding="async" />
        </div>
        <div className="wrap ev-cta__in reveal">
          <h2 id="cta-h" className="ev-cta__h">Your game.<br />Your <span className="ev-serif">arena.</span></h2>
          <p className="sect__p">Registration opens when the 2027 dates are announced. Leave your details now and we will tell you the moment it does.</p>
          <div className="ev-cta__actions">
            <a className="ev-btn ev-btn--accent ev-btn--lg" href={REGISTER.href}>Register for URJA 2027<span aria-hidden="true">→</span></a>
            <a className="ev-btn ev-btn--ghost" href="/faq">Read the FAQs</a>
          </div>
        </div>
      </section>

      <SportDialog sport={active} list={visible.length ? visible : [...SPORTS]} onNav={nav} onClosed={closed} />
    </div>
  )
}
