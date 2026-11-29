// Home · "Relive URJA ’26": two counter-scrolling filmstrips of last year's photos (velocity follows the page's
// scroll speed via the smooth-scroll engine), a headline and links to the Events and Gallery pages.
// Reduced motion: the strips stand still.
import { useEffect, useRef } from 'react'
import { store } from '../core/store'
import { addSystem } from '../core/loop'
import { getLenis } from '../core/scroll'

const ROW_A = [1, 10, 15, 20, 3, 12, 23, 17]
const ROW_B = [8, 13, 11, 16, 18, 2, 21, 22]
const src = (n: number) => `/gallery/urja26-${String(n).padStart(2, '0')}-sm.webp`

export function Relive() {
  const a = useRef<HTMLDivElement>(null)
  const b = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let x = 0, boost = 0
    return addSystem('dom', (_t, dt) => {
      const sec = a.current?.closest('section')
      if (!sec || store.flags.reduced) return
      const r = sec.getBoundingClientRect()
      if (r.bottom < 0 || r.top > innerHeight) return
      const v = Math.abs(getLenis()?.velocity ?? 0)
      boost += (Math.min(v, 60) * 2.4 - boost) * Math.min(1, dt * 6)
      x += (28 + boost) * dt
      const wa = (a.current!.scrollWidth / 2) || 1, wb = (b.current!.scrollWidth / 2) || 1
      a.current!.style.transform = `translate3d(${(-(x % wa)).toFixed(2)}px,0,0)`
      b.current!.style.transform = `translate3d(${((x % wb) - wb).toFixed(2)}px,0,0)`
    }, 'relive')
  }, [])
  const strip = (ns: number[], ref: React.RefObject<HTMLDivElement | null>) => (
    <div className="rl__row" aria-hidden="true"><div className="rl__track" ref={ref}>
      {[...ns, ...ns].map((n, i) => <img key={i} src={src(n)} alt="" loading="lazy" decoding="async" />)}
    </div></div>
  )
  return (
    <section id="relive" className="sec sec--relive" aria-labelledby="relive-h">
      <div className="sec__in rl__head">
        <h2 id="relive-h" className="shead__h">Relive<br />the last edition</h2>
        <p className="shead__lede">Nine sports, floodlit nights and Mid Match Madness between games. URJA 2027 picks up where it left off.</p>
        <div className="rl__ctas">
          <a className="btn btn--accent" href="/events">All events <span className="btn__arrow" aria-hidden="true">→</span></a>
          <a className="btn btn--ghost" href="/gallery">Open the gallery</a>
        </div>
      </div>
      {strip(ROW_A, a)}
      {strip(ROW_B, b)}
    </section>
  )
}
