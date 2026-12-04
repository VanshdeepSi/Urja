// Home · "Relive URJA ’26": interactive counter-scrolling filmstrips of authentic TIET festival photography.
// Clicking any frame opens an accessible full-screen lightbox right on the home page.
import { useEffect, useRef, useState } from 'react'
import { store } from '../core/store'
import { addSystem } from '../core/loop'
import { getLenis } from '../core/scroll'
import { GALLERY } from '../site/data'
import { handleRouteClick } from '../chrome/routeTransition'

const ROW_A = [1, 10, 15, 20, 3, 12, 23, 17]
const ROW_B = [8, 13, 11, 16, 18, 2, 21, 22]
const TALL = new Set([2, 4, 5, 6, 7, 13, 14, 16, 20, 21, 22, 23])
const srcSm = (n: number) => `/gallery/urja26-${String(n).padStart(2, '0')}-sm.webp`
const srcLg = (n: number) => `/gallery/urja26-${String(n).padStart(2, '0')}-lg.webp`
const metaOf = (n: number) => GALLERY.find(g => g.n === n) ?? { n, sport: 'URJA ’26', caption: 'Thapar Institute campus', tall: TALL.has(n) }

export function Relive() {
  const a = useRef<HTMLDivElement>(null)
  const b = useRef<HTMLDivElement>(null)
  const pausedA = useRef(false)
  const pausedB = useRef(false)
  const [openIdx, setOpenIdx] = useState<number | null>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)
  const frames = [...ROW_A, ...ROW_B]

  useEffect(() => {
    const trackA = a.current
    const trackB = b.current
    const sec = trackA?.closest('section') ?? trackB?.closest('section')
    if (!sec) return

    let xa = 0, xb = 0, boost = 0
    let wa = (trackA?.scrollWidth ?? 2) / 2 || 1
    let wb = (trackB?.scrollWidth ?? 2) / 2 || 1
    let inView = true

    const measure = () => {
      if (trackA) wa = (trackA.scrollWidth / 2) || 1
      if (trackB) wb = (trackB.scrollWidth / 2) || 1
    }

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    if (ro) {
      if (trackA) ro.observe(trackA)
      if (trackB) ro.observe(trackB)
    }

    const io = typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(
          (entries) => {
            const e = entries[0]
            if (e) inView = e.isIntersecting
          },
          { rootMargin: '120px 0px' }
        )
      : null
    io?.observe(sec)

    const off = addSystem('dom', (_t, dt) => {
      if (!inView || store.flags.reduced || openIdx !== null) return
      const v = Math.abs(getLenis()?.velocity ?? 0)
      boost += (Math.min(v, 60) * 2.4 - boost) * Math.min(1, dt * 6)
      const step = (24 + boost) * dt
      if (!pausedA.current && trackA) {
        xa += step
        trackA.style.transform = `translate3d(${(-(xa % wa)).toFixed(2)}px,0,0)`
      }
      if (!pausedB.current && trackB) {
        xb += step
        trackB.style.transform = `translate3d(${((xb % wb) - wb).toFixed(2)}px,0,0)`
      }
    }, 'relive')

    return () => {
      off()
      ro?.disconnect()
      io?.disconnect()
    }
  }, [openIdx])

  useEffect(() => {
    if (openIdx === null) return
    closeBtn.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); setOpenIdx(null) }
      else if (e.key === 'ArrowRight') { e.preventDefault(); setOpenIdx(i => (i === null ? 0 : (i + 1) % frames.length)) }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); setOpenIdx(i => (i === null ? 0 : (i - 1 + frames.length) % frames.length)) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [openIdx, frames.length])

  const strip = (ns: number[], ref: React.RefObject<HTMLDivElement | null>, offset: number, pauseRef: React.MutableRefObject<boolean>) => (
    <div
      className="rl__row"
      onMouseEnter={() => { pauseRef.current = true }}
      onMouseLeave={() => { pauseRef.current = false }}
    >
      <div className="rl__track" ref={ref}>
        {[...ns, ...ns].map((n, i) => {
          const info = metaOf(n)
          const tall = TALL.has(n)
          const dup = i >= ns.length
          const idx = offset + (i % ns.length)
          return (
            <button
              key={i}
              type="button"
              className="rl__btn"
              tabIndex={dup ? -1 : 0}
              aria-hidden={dup || undefined}
              aria-label={dup ? undefined : `Inspect ${info.sport}: ${info.caption}`}
              onClick={() => setOpenIdx(idx)}
            >
              <img
                src={srcSm(n)}
                width={tall ? 400 : 600}
                height={tall ? 600 : 400}
                alt={dup ? '' : `${info.sport} — ${info.caption}`}
                decoding="async"
              />
              <span className="rl__cap" aria-hidden="true">{info.sport}</span>
            </button>
          )
        })}
      </div>
    </div>
  )

  const cur = openIdx !== null ? metaOf(frames[openIdx]) : null

  return (
    <section id="relive" className="sec sec--relive" aria-labelledby="relive-h">
      <div className="sec__in rl__head">
        <h2 id="relive-h" className="shead__h">Relive<br />the last edition</h2>
        <p className="shead__lede">Nine sports, floodlit nights and Mid Match Madness between games at Thapar Institute. Tap any photograph to inspect it full screen.</p>
        <div className="rl__ctas">
          <a className="btn btn--accent" href="/events" onClick={handleRouteClick('/events')}>
            <span className="roll-lbl"><span>All events</span><span aria-hidden="true">All events</span></span>
            <span className="btn__arrow" aria-hidden="true">→</span>
          </a>
          <a className="btn btn--ghost" href="/gallery" onClick={handleRouteClick('/gallery')}>Open the gallery</a>
        </div>
      </div>
      {strip(ROW_A, a, 0, pausedA)}
      {strip(ROW_B, b, ROW_A.length, pausedB)}

      {cur && openIdx !== null && (
        <div className="rl-lb" role="dialog" aria-modal="true" aria-label={`${cur.sport}: ${cur.caption}`}>
          <button type="button" className="rl-lb__backdrop" aria-label="Close photo preview" onClick={() => setOpenIdx(null)} />
          <div className="rl-lb__in">
            <div className="rl-lb__top">
              <span className="rl-lb__count">{String(openIdx + 1).padStart(2, '0')} / {String(frames.length).padStart(2, '0')} · {cur.sport}</span>
              <button ref={closeBtn} type="button" className="rl-lb__close" onClick={() => setOpenIdx(null)} aria-label="Close photo preview">Close</button>
            </div>
            <img
              className="rl-lb__img"
              src={srcLg(cur.n)}
              width={cur.tall ? 1067 : 1600}
              height={cur.tall ? 1600 : 1067}
              alt={`${cur.sport}: ${cur.caption}`}
            />
            <div className="rl-lb__foot">
              <p className="rl-lb__cap">{cur.caption}</p>
              <div className="rl-lb__nav">
                <button type="button" className="rl-lb__btn" onClick={() => setOpenIdx((openIdx - 1 + frames.length) % frames.length)} aria-label="Previous photo">←</button>
                <button type="button" className="rl-lb__btn" onClick={() => setOpenIdx((openIdx + 1) % frames.length)} aria-label="Next photo">→</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
