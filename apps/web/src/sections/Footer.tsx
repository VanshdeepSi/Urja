// M5 · Footer (DESIGN.md §7): photo and clip credits with links (CC BY-SA; "Cropped and colour-graded; adaptations
// CC BY-SA"), the typefaces' SIL Open Font Licence links, the sample-data notice, and Back to top (travel ease).
// A direct child of #root after <main> (F's CSS lifts it above the fixed canvas).
import { useRef } from 'react'
import { store } from '../core/store'
import { CREDITS } from '../core/content'
import { Mark, travelToId } from '../chrome/Header'
import { useReveal, reveal, waveAt } from './Record'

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
  const tag = useRef<HTMLParagraphElement>(null)
  // the wordmark rises out of its mask, the tagline follows on the wave (scrubbed; reduced motion: opacity only)
  useReveal(brand, r => {
    const reduced = store.flags.reduced, a = reveal(waveAt(r, 0, 2, .25)), b = reveal(waveAt(r, 1, 2, .25))
    if (word.current) {
      word.current.style.transform = reduced ? 'none' : `translate3d(0, ${((1 - a) * 104).toFixed(2)}%, 0)`
      word.current.style.opacity = reduced ? a.toFixed(3) : '1'
    }
    if (tag.current) {
      tag.current.style.opacity = b.toFixed(3)
      tag.current.style.transform = reduced ? 'none' : `translate3d(0, ${((1 - b) * 16).toFixed(2)}px, 0)`
    }
  }, 'top 66%')
  const top = () => {
    const first = document.getElementById('wall-slider') ?? document.querySelector<HTMLElement>('.hdr__brand')
    travelToId('top', { focus: first })
  }
  return (
    <footer id="credits" className="foot" aria-labelledby="foot-h">
      <div className="foot__in">
        <div className="foot__row">
          <p className="foot__line">See you at the ground.<br /><em>Four eras, one festival.</em></p>
          <nav className="foot__nav" aria-label="Footer">
            {[['/events', 'Events'], ['/gallery', 'Gallery'], ['/team', 'Team'], ['/faq', 'FAQs'], ['/contact', 'Contact'], ['/register', 'Register'], ['/privacy', 'Privacy']].map(([h, l]) =>
              <a key={h} href={h}>{l}</a>)}
          </nav>
          <button type="button" className="foot__up" onClick={top} aria-label="Back to top">
            <span aria-hidden="true">↑</span>
          </button>
        </div>

        <div className="foot__brand" ref={brand}>
          <h2 id="foot-h" className="foot__word"><span className="foot__mask"><span ref={word}>URJA</span></span></h2>
          <p className="foot__tag" ref={tag}><Mark className="foot__mark" /> 2027 · The Evolution of Indian Sports</p>
        </div>

        <div className="foot__base">
          <span>URJA 2027 · College sports festival</span>
          <span>Demo · scores, picks and the pass are sample data</span>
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
