// Home · "Relive URJA ’26": interactive counter-scrolling filmstrips of authentic TIET festival photography.
// Clicking any frame opens an accessible full-screen lightbox right on the home page.
import { handleRouteClick } from '../chrome/routeTransition'
import { useEffect, useRef, useState } from 'react'
import { store } from '../core/store'
import { addSystem } from '../core/loop'
import { getLenis } from '../core/scroll'
import { GALLERY, HIGHLIGHT_VIDEOS, photo, photoMeta } from '../site/data'

const ROW_A = [2, 5, 10, 29, 20, 31, 3, 1]
const ROW_B = [11, 24, 30, 15, 34, 38, 13, 17]
const metaOf = (n: number) => GALLERY.find(g => g.n === n) ?? GALLERY[0] ?? {
  n, sport: 'URJA ’26', caption: 'Thapar Institute campus', tall: false,
  width: 1600, height: 1067, smWidth: 640, smHeight: 427,
}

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
      boost += (Math.min(v, 36) * 0.9 - boost) * Math.min(1, dt * 6)
      const step = (18 + boost) * dt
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
                src={photo(n, 'sm')}
                width={info.smWidth}
                height={info.smHeight}
                alt={dup ? '' : `${info.sport} — ${info.caption}`}
                loading="lazy"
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
          <a className="btn btn--accent" href="/sports" onClick={handleRouteClick('/sports')}>
            <span className="roll-lbl"><span>All sports</span><span aria-hidden="true">All sports</span></span>
            <span className="btn__arrow" aria-hidden="true">→</span>
          </a>
          <a className="btn btn--ghost" href="/gallery" onClick={handleRouteClick('/gallery')}>Open the gallery</a>
        </div>
      </div>
      {strip(ROW_A, a, 0, pausedA)}
      {strip(ROW_B, b, ROW_A.length, pausedB)}

      {HIGHLIGHT_VIDEOS.length > 0 && (
        <div className="sec__in rl__videos" aria-label="URJA ’26 Highlight Clips">
          {HIGHLIGHT_VIDEOS.map(v => (
            <article key={v.mediaId} className="rl__vcard">
              <div className="rl__vframe">
                <span className="rl__vid-tag">{v.mediaId}</span>
                <video
                  src={v.src}
                  poster={v.poster}
                  preload="none"
                  muted
                  loop
                  playsInline
                  aria-label={v.caption}
                  onMouseEnter={e => { void e.currentTarget.play().catch(() => {}) }}
                  onMouseLeave={e => { e.currentTarget.pause() }}
                  onClick={e => { if (e.currentTarget.paused) void e.currentTarget.play().catch(() => {}); else e.currentTarget.pause() }}
                />
              </div>
              <div className="rl__vcap">
                <span>{v.category}</span>
                <span>720p · Tap / Hover</span>
              </div>
            </article>
          ))}
        </div>
      )}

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
              src={photo(cur.n)}
              width={photoMeta(cur.n).width}
              height={photoMeta(cur.n).height}
              alt={`${cur.sport}: ${cur.caption}`}
              decoding="async"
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
