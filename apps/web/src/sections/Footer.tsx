// M5 · Clean editorial Footer: single row navigation, pure sports-photo clipped URJA wordmark centerpiece, and credits.
import { handleRouteClick } from '../chrome/routeTransition'
import { useRef, useState } from 'react'
import { store } from '../core/store'
import { CREDITS } from '../core/content'
import { toChapter, travelToId } from '../chrome/Header'
import { useReveal, reveal, waveAt } from './Record'
import { ERA_LETTERS } from './FooterSportsArt'
import { UrjaLogo } from '../chrome/UrjaLogo'
import { NAV, LOGIN } from '../site/data'

const FONTS = [
  { name: 'Barlow Condensed', file: '/fonts/BARLOW-LICENSE.txt' },
  { name: 'DM Sans', file: '/fonts/DM-SANS-LICENSE.txt' },
  { name: 'Instrument Serif', file: '/fonts/INSTRUMENT-SERIF-LICENSE.txt' },
  { name: 'Archivo Black', file: '/fonts/ArchivoBlack-OFL.txt' },
  { name: 'IBM Plex Mono', file: '/fonts/PlexMono-OFL.txt' },
]

export function Footer() {
  const brand = useRef<HTMLDivElement>(null)
  const word = useRef<HTMLSpanElement>(null)
  const letters = useRef<(HTMLAnchorElement | null)[]>([])
  const [activeEra, setActiveEra] = useState<number | null>(null)

  useReveal(brand, r => {
    const reduced = store.flags.reduced, a = reveal(waveAt(r, 0, 2, .25))
    if (word.current) {
      word.current.style.transform = reduced ? 'none' : `translate3d(0, ${((1 - a) * 104).toFixed(2)}%, 0)`
      word.current.style.opacity = reduced ? a.toFixed(3) : '1'
    }
  }, 'top 66%')

  const onWordMove = (e: React.PointerEvent<HTMLHeadingElement>) => {
    if (store.flags.reduced || e.pointerType !== 'mouse') return
    letters.current.forEach((sp, idx) => {
      if (!sp) return
      const era = ERA_LETTERS[idx]
      const r = sp.getBoundingClientRect()
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2
      const dx = e.clientX - cx, dy = e.clientY - cy
      const dist = Math.hypot(dx, dy)
      const k = Math.max(0, 1 - dist / 280)
      const tx = (-dx * 0.08 * k).toFixed(2)
      const ty = (-22 * k - dy * 0.04 * k).toFixed(2)
      const rot = ((dx / 180) * 5 * k).toFixed(2)
      sp.style.transform = `translate3d(${tx}px, ${ty}px, 0) rotate(${rot}deg) scale(${(1 + 0.06 * k).toFixed(3)})`
      const nx = Math.max(-1, Math.min(1, dx / Math.max(1, r.width * 0.5)))
      const ny = Math.max(-1, Math.min(1, dy / Math.max(1, r.height * 0.5)))
      sp.style.backgroundPosition = `${(era.bx + nx * 8 * k).toFixed(1)}% ${(era.by + ny * 8 * k).toFixed(1)}%`
    })
  }
  const onWordLeave = () => {
    letters.current.forEach((sp, idx) => {
      if (!sp) return
      sp.style.transform = ''
      sp.style.backgroundPosition = ERA_LETTERS[idx].pos
    })
    setActiveEra(null)
  }

  const top = () => {
    const first = document.getElementById('wall-slider') ?? document.querySelector<HTMLElement>('.hdr__brand')
    travelToId('top', { focus: first })
  }

  const tickerText = '01 AADI \u00B7 02 VIRASAT \u00B7 03 UDAAN \u00B7 04 VIJAY \u00B7 THAPAR INSTITUTE, PATIALA \u00B7 URJA \u201927 \u00B7 '
  const active = activeEra !== null ? ERA_LETTERS[activeEra] : null

  return (
    <footer id="credits" className="foot" aria-labelledby="foot-h">
      <div className="foot__ticker" aria-hidden="true">
        <div className="foot__ticker-track">
          <span>{tickerText.repeat(3)}</span>
          <span>{tickerText.repeat(3)}</span>
        </div>
      </div>
      <div className="foot__in">
        <div className="foot__row">
          <div className="foot__intro">
            <UrjaLogo mode="full" lazy className="foot__crest" />
            <p className="foot__line">See you at the ground.<br /><em>Thapar Institute, Patiala.</em></p>
          </div>
          <nav className="foot__nav" aria-label="Footer">
            {[...NAV.filter(p => p.id !== 'home'), LOGIN, { href: '/privacy', label: 'Privacy' }].map(({ href, label }) =>
              <a key={href} href={href} onClick={handleRouteClick(href)}>{label}</a>)}
          </nav>
          <button type="button" className="foot__up" onClick={top} aria-label="Back to top">
            <span aria-hidden="true">↑</span>
          </button>
        </div>

        <div className="foot__brand" ref={brand}>
          <div
            className={'foot__arena' + (active ? ' is-lit' : '')}
            style={active ? ({ '--era-rgb': active.rgb } as React.CSSProperties) : undefined}
          >
            <h2
              id="foot-h"
              className="foot__word"
              onPointerMove={onWordMove}
              onPointerLeave={onWordLeave}
              aria-label="URJA"
            >
              <span className="foot__mask">
                <span ref={word} className="foot__letters">
                  {ERA_LETTERS.map((era, idx) => (
                    <a
                      key={era.ch}
                      href={'#' + era.id}
                      ref={el => { letters.current[idx] = el }}
                      className={`foot__ch foot__ch--${idx}` + (activeEra === idx ? ' is-lit' : '')}
                      style={{
                        backgroundImage: `url(${era.photo})`,
                        backgroundPosition: era.pos,
                      }}
                      onMouseEnter={() => setActiveEra(idx)}
                      onFocus={() => setActiveEra(idx)}
                      onBlur={() => setActiveEra(null)}
                      onClick={e => { e.preventDefault(); toChapter(era.n) }}
                      title={`${era.era} · ${era.sub}`}
                      aria-label={`Jump to 0${era.n} ${era.era} — ${era.sub}`}
                    >
                      {era.ch}
                    </a>
                  ))}
                </span>
              </span>
            </h2>
          </div>
          <p
            className={'foot__caption' + (active ? ' is-on' : '')}
            style={active ? { color: active.accent } : undefined}
            aria-live="polite"
          >
            {active
              ? `0${active.n} // ${active.era} — ${active.sub} · JUMP TO CHAPTER \u2192`
              : 'HOVER OR TAP ANY LETTER TO ENTER AN ERA \u00B7 01\u201404'}
          </p>
        </div>

        <div className="foot__base">
          <span>URJA 2027 · Dates TBA · Thapar Institute, Patiala</span>
          <div className="foot__social" aria-label="URJA social channels">
            <a className="foot__slink" href="https://www.instagram.com/" target="_blank" rel="noopener noreferrer" aria-label="Instagram" title="Instagram · channel TBA">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r=".8" fill="currentColor" stroke="none" />
              </svg>
            </a>
            <a className="foot__slink" href="https://www.youtube.com/" target="_blank" rel="noopener noreferrer" aria-label="YouTube" title="YouTube · channel TBA">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="2.5" y="5" width="19" height="14" rx="4" /><polygon points="10 9 16 12 10 15 10 9" fill="currentColor" stroke="none" />
              </svg>
            </a>
          </div>
          <details className="foot__credits">
            <summary>Credits &amp; licences</summary>
            <div className="foot__cols">
              <ul className="credits" aria-label="Photo and clip credits">
                {CREDITS.map(c => (
                  <li key={c.work} className="credit">
                    <span className="credit__era">{c.era}</span>
                    <span><a href={c.source} target="_blank" rel="noopener noreferrer">“{c.work}”</a> by {c.by} ·{' '}
                      <a href={c.licenceUrl} target="_blank" rel="noopener noreferrer license">{c.licence}</a></span>
                  </li>
                ))}
                <li className="foot__fine">Cropped and colour-graded; adaptations CC BY-SA. Via Wikimedia Commons.</li>
              </ul>
              <ul className="fonts" aria-label="Typefaces">
                {FONTS.map(f => <li key={f.name}>{f.name} · <a href={f.file} target="_blank" rel="noopener license">SIL OFL</a></li>)}
              </ul>
              <p className="foot__fine">The match desk, scores, fixtures, predictions, points, goodies and the fest pass are sample data for a demo. Nothing is submitted, sold or booked; picks stay on this device.</p>
            </div>
          </details>
        </div>
      </div>
    </footer>
  )
}
