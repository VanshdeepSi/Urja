// Shared minimal footer for inner pages: crisp navigation, sports-photo clipped URJA centerpiece, and credits.
import { handleRouteClick } from '../chrome/routeTransition'
import { useRef, useState } from 'react'
import { ERA_LETTERS } from '../sections/FooterSportsArt'
import { UrjaLogo } from '../chrome/UrjaLogo'
import { FEST, NAV, LOGIN } from './data'

const CREDITS = [
  ['Shooting', 'Air-rifle-shooting.jpg', 'Wittkowsky', '3.0'], ['AADI', 'Kushti.jpg', 'Artoffabhi', '4.0'], ['VIRASAT', 'Sadugudu sadugude.jpg', 'Arivazhagan89', '3.0'],
  ['UDAAN', '2015 CWC I v UAE 02-28 Kohli (10).JPG', 'Bahnfrend', '4.0'],
  ['VIJAY', 'Neeraj Chopra Of India In Action 2.jpg', 'Athletics Federation of India', '4.0'],
] as const

export function SiteFooter() {
  const letters = useRef<(HTMLAnchorElement | null)[]>([])
  const [activeEra, setActiveEra] = useState<number | null>(null)

  const onWordMove = (e: React.PointerEvent<HTMLHeadingElement>) => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || e.pointerType !== 'mouse') return
    letters.current.forEach((sp, idx) => {
      if (!sp) return
      const era = ERA_LETTERS[idx]
      const r = sp.getBoundingClientRect()
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2)
      const k = Math.max(0, 1 - Math.hypot(dx, dy) / 280)
      sp.style.transform = `translate3d(${(-dx * 0.08 * k).toFixed(2)}px, ${(-22 * k - dy * 0.04 * k).toFixed(2)}px, 0) rotate(${((dx / 180) * 5 * k).toFixed(2)}deg) scale(${(1 + 0.06 * k).toFixed(3)})`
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

  const tickerText = '01 AADI \u00B7 02 VIRASAT \u00B7 03 UDAAN \u00B7 04 VIJAY \u00B7 THAPAR INSTITUTE, PATIALA \u00B7 URJA \u201927 \u00B7 '
  const active = activeEra !== null ? ERA_LETTERS[activeEra] : null

  return (
    <footer className="foot" aria-labelledby="foot-h">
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
            <p className="foot__line">See you at the ground.<br /><em>{FEST.host}, {FEST.city}.</em></p>
          </div>
          <nav className="foot__nav" aria-label="Footer">
            {[...NAV.filter(p => p.id !== 'home'), LOGIN].map(p => <a key={p.id} href={p.href} onClick={handleRouteClick(p.href)}>{p.label}</a>)}
            <a href="/privacy" onClick={handleRouteClick('/privacy')}>Privacy</a>
          </nav>
          <button type="button" className="foot__up" aria-label="Back to top"
            onClick={() => window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}>
            <span aria-hidden="true">↑</span>
          </button>
        </div>

        <div className="foot__brand">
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
                <span className="foot__letters">
                  {ERA_LETTERS.map((era, idx) => (
                    <a
                      key={era.ch}
                      href={`/#${era.id}`}
                      ref={el => { letters.current[idx] = el }}
                      className={`foot__ch foot__ch--${idx}` + (activeEra === idx ? ' is-lit' : '')}
                      style={{
                        backgroundImage: `url(${era.photo})`,
                        backgroundPosition: era.pos,
                      }}
                      onMouseEnter={() => setActiveEra(idx)}
                      onFocus={() => setActiveEra(idx)}
                      onBlur={() => setActiveEra(null)}
                      onClick={handleRouteClick(`/#${era.id}`)}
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
          <span className="foot__contact">{FEST.email} · {FEST.phone}</span>
          <span>URJA 2027 · Dates TBA · {FEST.host}</span>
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
              <ul className="credits" aria-label="Photo credits">
                {CREDITS.map(([era, work, by, v]) => (
                  <li key={work} className="credit"><span className="credit__era">{era}</span>
                    <span><a href={'https://commons.wikimedia.org/wiki/File:' + work.replaceAll(' ', '_')} target="_blank" rel="noopener noreferrer">“{work}”</a> by {by} · <a href={`https://creativecommons.org/licenses/by-sa/${v}/`} target="_blank" rel="noopener noreferrer license">CC BY-SA {v}</a></span></li>
                ))}
                <li className="foot__fine">Cropped and colour-graded; adaptations CC BY-SA. Event photos: URJA ’26.</li>
              </ul>
              <ul className="fonts" aria-label="Typefaces">
                {['Barlow Condensed', 'DM Sans', 'Instrument Serif', 'Archivo Black', 'IBM Plex Mono'].map(f => <li key={f}>{f} · SIL OFL</li>)}
              </ul>
              <p className="foot__fine">URJA 2027 dates and fees are to be announced. Follow the Live Hub for fixtures.</p>
            </div>
          </details>
        </div>
      </div>
    </footer>
  )
}
