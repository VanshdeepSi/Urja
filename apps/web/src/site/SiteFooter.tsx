// Shared minimal footer for inner pages: crisp navigation, sports-photo clipped URJA centerpiece, and credits.
import { useRef, useState } from 'react'
import { ERA_LETTERS } from '../sections/FooterSportsArt'
import { FEST, NAV, REGISTER } from './data'

const CREDITS = [
  ['AADI', 'Kushti.jpg', 'Artoffabhi', '4.0'], ['VIRASAT', 'Sadugudu sadugude.jpg', 'Arivazhagan89', '3.0'],
  ['UDAAN', '2015 CWC I v UAE 02-28 Kohli (10).JPG', 'Bahnfrend', '4.0'],
  ['VIJAY', 'Neeraj Chopra Of India In Action 2.jpg', 'Athletics Federation of India', '4.0'],
  ['Clip', 'Kabaddi-japan-2015-10-4.webm', 'Nesnad', '4.0'],
] as const

export function SiteFooter() {
  const letters = useRef<(HTMLSpanElement | null)[]>([])
  const [activeEra, setActiveEra] = useState<number | null>(null)

  const onWordMove = (e: React.PointerEvent<HTMLHeadingElement>) => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || e.pointerType !== 'mouse') return
    for (const sp of letters.current) {
      if (!sp) continue
      const r = sp.getBoundingClientRect()
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2)
      const k = Math.max(0, 1 - Math.hypot(dx, dy) / 280)
      sp.style.transform = `translate3d(${(-dx * 0.08 * k).toFixed(2)}px, ${(-22 * k - dy * 0.04 * k).toFixed(2)}px, 0) rotate(${((dx / 180) * 5 * k).toFixed(2)}deg) scale(${(1 + 0.06 * k).toFixed(3)})`
    }
  }
  const onWordLeave = () => {
    for (const sp of letters.current) if (sp) sp.style.transform = ''
    setActiveEra(null)
  }

  return (
    <footer className="foot" aria-labelledby="foot-h">
      <div className="foot__in">
        <div className="foot__row">
          <p className="foot__line">See you at the ground.<br /><em>{FEST.host}, {FEST.city}.</em></p>
          <nav className="foot__nav" aria-label="Footer">
            {[...NAV.filter(p => p.id !== 'home'), REGISTER].map(p => <a key={p.id} href={p.href}>{p.label}</a>)}
            <a href="/privacy">Privacy</a>
          </nav>
          <button type="button" className="foot__up" aria-label="Back to top"
            onClick={() => window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}>
            <span aria-hidden="true">↑</span>
          </button>
        </div>

        <div className="foot__brand">
          <div className="foot__arena">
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
                    <span
                      key={era.ch}
                      ref={el => { letters.current[idx] = el }}
                      className={`foot__ch foot__ch--${idx}` + (activeEra === idx ? ' is-lit' : '')}
                      style={{
                        backgroundImage: `url(${era.photo})`,
                        backgroundPosition: era.pos,
                      }}
                      onMouseEnter={() => setActiveEra(idx)}
                      onClick={() => window.location.assign(`/#${era.id}`)}
                      title={`${era.era} · ${era.sport}`}
                    >
                      {era.ch}
                    </span>
                  ))}
                </span>
              </span>
            </h2>
          </div>
        </div>

        <div className="foot__base">
          <span className="foot__contact">{FEST.email} · {FEST.phone}</span>
          <span>{FEST.host}</span>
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
              <p className="foot__fine">URJA 2027 dates, fees and fixtures are to be announced. Interactive features on the home page use sample data.</p>
            </div>
          </details>
        </div>
      </div>
    </footer>
  )
}
