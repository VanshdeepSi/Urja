// Shared footer for the inner pages: same design as the home footer (sections.css .foot) with page links.
import { Mark } from './SiteHeader'
import { FEST, NAV, REGISTER } from './data'

const CREDITS = [
  ['AADI', 'Kushti.jpg', 'Artoffabhi', '4.0'], ['VIRASAT', 'Sadugudu sadugude.jpg', 'Arivazhagan89', '3.0'],
  ['UDAAN', '2015 CWC I v UAE 02-28 Kohli (10).JPG', 'Bahnfrend', '4.0'],
  ['VIJAY', 'Neeraj Chopra Of India In Action 2.jpg', 'Athletics Federation of India', '4.0'],
  ['Clip', 'Kabaddi-japan-2015-10-4.webm', 'Nesnad', '4.0'],
] as const

export function SiteFooter() {
  return (
    <footer className="foot" aria-labelledby="foot-h">
      <div className="foot__in">
        <div className="foot__row">
          <p className="foot__line">See you at the ground.<br /><em>{FEST.host}, {FEST.city}.</em></p>
          <nav className="foot__nav" aria-label="Footer">
            {[...NAV, REGISTER].map(p => <a key={p.id} href={p.href}>{p.label}</a>)}
            <a href="/privacy">Privacy</a>
          </nav>
          <button type="button" className="foot__up" aria-label="Back to top"
            onClick={() => window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}>
            <span aria-hidden="true">↑</span>
          </button>
        </div>
        <div className="foot__brand">
          <h2 id="foot-h" className="foot__word"><span className="foot__mask"><span>URJA</span></span></h2>
          <p className="foot__tag"><Mark className="foot__mark" /> 2027 · {FEST.tagline}</p>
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
