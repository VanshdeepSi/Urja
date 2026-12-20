// Gallery (/gallery): the URJA '26 photos. A slow filmstrip reel, sport filter chips (the grid re-flows with a FLIP
// animation through the Web Animations API), a justified layout that keeps every photo's aspect ratio (blur-up from
// the small file), and a full-screen lightbox that zooms out of its thumbnail, follows the finger on swipe, springs
// back, and zooms home on close. Reduced motion: no reel drift, no FLIP, fades instead of zooms.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { PageHero } from '../PageHero'
import { GALLERY, HIGHLIGHT_VIDEOS, photo, photoMeta, type Shot } from '../data'
import type { GalleryVideo } from '../../data/galleryMedia'
import './gallery.css'

const getPageSize = () => (typeof window !== 'undefined' && window.innerWidth <= 767 ? 12 : 16)

const EASE = 'cubic-bezier(.16, 1, .3, 1)'
const ratio = (s: Shot) => s.width / Math.max(1, s.height)
const pad2 = (n: number) => String(n).padStart(2, '0')
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Spring from `from` to `to` (px) sampled into keyframe values for WAAPI (linear easing between samples). */
function spring(from: number, to: number, v0 = 0, k = 260, c = 26) {
  const dt = 1 / 120, out: number[] = [from]
  let x = from - to, v = v0 * 1000 // px/ms -> px/s
  for (let t = 0; t < 1.6; t += dt) {
    const a = -k * x - c * v
    v += a * dt; x += v * dt
    out.push(to + x)
    if (Math.abs(x) < .3 && Math.abs(v) < 8) break
  }
  out.push(to)
  return { values: out, duration: Math.round(out.length * dt * 1000) }
}

/* ------------------------------------------------------------------ justified layout */
interface Box { x: number; y: number; w: number; h: number }
function justify(items: Shot[], W: number, target: number, gap: number) {
  const pos = new Map<number, Box>()
  let y = 0, row: Shot[] = [], sum = 0
  const place = (r: Shot[], h: number) => {
    let x = 0
    r.forEach(s => { const w = h * ratio(s); pos.set(s.n, { x, y, w, h }); x += w + gap })
    y += h + gap
  }
  items.forEach(s => {
    row.push(s); sum += ratio(s)
    const n = row.length
    if (sum * target + gap * (n - 1) >= W) {
      const hWith = (W - gap * (n - 1)) / sum
      const last = row[n - 1], sumW = sum - ratio(last)
      const hWithout = n > 1 ? (W - gap * (n - 2)) / sumW : Infinity
      if (n > 1 && Math.abs(hWithout - target) < Math.abs(hWith - target)) {
        place(row.slice(0, -1), hWithout); row = [last]; sum = ratio(last)
      } else { place(row, hWith); row = []; sum = 0 }
    }
  })
  if (row.length) place(row, Math.min(target, (W - gap * (row.length - 1)) / sum))
  return { pos, height: Math.max(0, y - gap) }
}

/* ------------------------------------------------------------------ page */
export default function Gallery() {
  const sports = useMemo(() => {
    const m = new Map<string, number>()
    GALLERY.forEach(s => m.set(s.sport, (m.get(s.sport) ?? 0) + 1))
    return [...m]
  }, [])
  const [filter, setFilter] = useState('All')
  const [pageSize, setPageSize] = useState(getPageSize)
  const [visibleCount, setVisibleCount] = useState(getPageSize)

  useEffect(() => {
    const onResize = () => setPageSize(getPageSize())
    window.addEventListener('resize', onResize, { passive: true })
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const list = useMemo(() => GALLERY.filter(s => filter === 'All' || s.sport === filter), [filter])
  const paginatedList = useMemo(() => list.slice(0, visibleCount), [list, visibleCount])
  const visible = useMemo(() => new Set(paginatedList.map(s => s.n)), [paginatedList])
  const remaining = Math.max(0, list.length - paginatedList.length)

  // width of the grid (ResizeObserver)
  const gridRef = useRef<HTMLUListElement>(null)
  const [W, setW] = useState(0)
  useLayoutEffect(() => {
    const el = gridRef.current!
    const ro = new ResizeObserver(() => setW(el.clientWidth))
    ro.observe(el); setW(el.clientWidth)
    return () => ro.disconnect()
  }, [])
  const narrow = W < 640
  const gap = narrow ? 8 : 12
  const target = W < 640 ? 160 : W < 1100 ? 240 : 290
  const layout = useMemo(() => justify(paginatedList, W, target, gap), [paginatedList, W, target, gap])

  const items = useRef(new Map<number, HTMLLIElement>())
  const choose = (f: string) => {
    if (f === filter) return
    setFilter(f)
    setVisibleCount(getPageSize())
    const g = gridRef.current
    if (g) {
      const top = g.getBoundingClientRect().top - 150
      if (top < 0) window.scrollBy({ top, behavior: reduced() ? 'auto' : 'smooth' })
    }
  }

  // Reveal grid tiles as they enter the viewport (runs cleanly for initial + newly appended Show More batches).
  useEffect(() => {
    const els = [...items.current.values()].filter(e => !e.classList.contains('is-in'))
    if (!('IntersectionObserver' in window)) { els.forEach(e => e.classList.add('is-in')); return }
    const io = new IntersectionObserver(es => {
      es.filter(e => e.isIntersecting).forEach((e, i) => {
        const el = e.target as HTMLElement
        el.style.setProperty('--d', `${Math.min(i, 8) * 45}ms`); el.classList.add('is-in'); io.unobserve(el)
      })
    }, { rootMargin: '0px 0px -4% 0px' })
    els.forEach(e => io.observe(e))
    return () => io.disconnect()
  }, [W > 0, paginatedList.length, filter]) // eslint-disable-line react-hooks/exhaustive-deps

  // Sliding indicator under the active chip.
  const chipsRef = useRef<HTMLDivElement>(null)
  const pillRef = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const place = (scroll: boolean) => {
      const box = chipsRef.current, pill = pillRef.current
      const on = box?.querySelector<HTMLElement>('[aria-pressed="true"]')
      if (!box || !pill || !on) return
      pill.style.width = on.offsetWidth + 'px'
      pill.style.transform = `translateX(${on.offsetLeft}px)`
      if (scroll) box.scrollTo({ left: on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2, behavior: reduced() ? 'auto' : 'smooth' })
    }
    place(true)
    let live = true
    document.fonts?.ready.then(() => live && place(false)) // re-measure once the display face is in
    return () => { live = false }
  }, [filter, W])

  // Lightbox (images + single lazy video player)
  const [open, setOpen] = useState<number | null>(null) // index into list
  const [activeVideo, setActiveVideo] = useState<GalleryVideo | null>(null)
  const thumbOf = useCallback((n: number) => items.current.get(n)?.querySelector<HTMLElement>('.gl-item') ?? null, [])
  void visible

  return (
    <>
      <PageHero eyebrow="Gallery · URJA ’26" title={['Relive', 'URJA ’26']} photos={[5, 10]}
        lede="Floodlit nights, quiet chess rooms and everything between the first whistle and the last. The best of last year, while we build the next one.">
        <p className="gl-meta mono"><span>{GALLERY.length} frames</span><span>{HIGHLIGHT_VIDEOS.length} reels</span><span>{sports.length} categories</span><span>Thapar Institute, Patiala</span></p>
      </PageHero>

      <Reel />

      <section className="sect gl-sect" aria-labelledby="gl-h">
        <div className="wrap">
          <div className="sect__head">
            <div>
              <h2 id="gl-h" className="sect__h">Every <em className="gl-serif">frame</em></h2>
            </div>
            <p className="sect__p">Filter by sport, then open any photo. Use the arrow keys or swipe to move through them.</p>
          </div>
        </div>

        <div className="gl-bar">
          <div className="wrap gl-bar__in">
            <div className="gl-chips" ref={chipsRef} role="group" aria-label="Filter photos by sport">
              <span className="gl-chips__pill" ref={pillRef} aria-hidden="true" />
              {[['All', GALLERY.length] as const, ...sports].map(([s, c]) => (
                <button key={s} type="button" className="gl-chip" aria-pressed={filter === s} onClick={() => choose(s)}>
                  {s}<span className="gl-chip__n">{pad2(c)}</span>
                </button>
              ))}
            </div>
            <p className="gl-count mono" aria-live="polite">{pad2(paginatedList.length)} <span>/ {pad2(list.length)}</span></p>
          </div>
        </div>

        <div className="wrap">
          <ul ref={gridRef} className="gl-grid" style={{ height: layout.height || undefined }}>
            {paginatedList.map((s, idx) => {
              const b = layout.pos.get(s.n)
              return (
                <li key={s.n} ref={el => { if (el) items.current.set(s.n, el); else items.current.delete(s.n) }}
                  className="gl-cell"
                  style={b ? { left: b.x, top: b.y, width: b.w, height: b.h } : { visibility: 'hidden' }}>
                  <button type="button" className="gl-item" onClick={() => setOpen(idx)}>
                    <Thumb s={s} />
                    <span className="gl-id mono" aria-hidden="true">{s.mediaId} · {s.sport}</span>
                    <span className="gl-cap">
                      <span className="gl-cap__k mono">{s.mediaId} · {s.sport}</span>
                      <span className="gl-cap__t">{s.caption}</span>
                    </span>
                    <span className="gl-item__zoom" aria-hidden="true">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 9V4h5M20 15v5h-5M15 4h5v5M9 20H4v-5" /></svg>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
          {remaining > 0 && (
            <div className="gl-more">
              <button
                type="button"
                className="gl-more__btn"
                onClick={() => setVisibleCount(c => Math.min(list.length, c + pageSize))}
              >
                SHOW MORE ({remaining} remaining)
              </button>
            </div>
          )}
          <p className="gl-foot"><span className="tag tag--accent">URJA 2027</span> Photos from the 2027 edition land here after the fest.</p>
        </div>
      </section>

      {HIGHLIGHT_VIDEOS.length > 0 && (
        <section className="sect gl-vsect" aria-labelledby="gl-v-h">
          <div className="wrap">
            <div className="sect__head">
              <div><h2 id="gl-v-h" className="sect__h">Match <em className="gl-serif">reels</em></h2></div>
              <p className="sect__p">Compact 720p highlights loaded cleanly on demand. Tap any reel to open the player.</p>
            </div>
            <div className="gl-vgrid">
              {HIGHLIGHT_VIDEOS.map(v => (
                <button
                  key={v.mediaId}
                  type="button"
                  className="gl-vcard"
                  aria-label={`Play highlight video: ${v.caption}`}
                  onClick={() => setActiveVideo(v)}
                >
                  <div className="gl-vframe">
                    <span className="gl-vbadge">{v.mediaId}</span>
                    <img
                      className="gl-vposter"
                      src={v.poster}
                      width={v.width}
                      height={v.height}
                      alt={v.caption}
                      loading="lazy"
                      decoding="async"
                    />
                    <span className="gl-vplay" aria-hidden="true">
                      <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l10-6.5-10-6.5z" /></svg>
                    </span>
                  </div>
                  <div className="gl-vmeta">
                    <span className="gl-vcap">{v.caption}</span>
                    <span className="gl-vcat">{v.category} · 0:08</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {open !== null && list[open] && (
        <Lightbox list={list} start={open} thumbOf={thumbOf} onClose={() => setOpen(null)} />
      )}

      {activeVideo && (
        <VideoLightbox video={activeVideo} onClose={() => setActiveVideo(null)} />
      )}
    </>
  )
}

/* ------------------------------------------------------------------ thumbnail (grid uses -sm.webp only; -lg loads in Lightbox) */
function Thumb({ s }: { s: Shot }) {
  const [lo, setLo] = useState(false)
  return (
    <span className={'gl-img' + (lo ? ' lo hi' : '')}>
      <img className="gl-img__hi" src={photo(s.n, 'sm')} alt="" loading="lazy" decoding="async"
        width={s.smWidth} height={s.smHeight} onLoad={() => setLo(true)} />
    </span>
  )
}

/* ------------------------------------------------------------------ single shared on-demand video lightbox */
function VideoLightbox({ video, onClose }: { video: GalleryVideo; onClose: () => void }) {
  const vidRef = useRef<HTMLVideoElement>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)

  const handleClose = useCallback(() => {
    const v = vidRef.current
    if (v) {
      v.pause()
      v.removeAttribute('src')
      v.load()
    }
    onClose()
  }, [onClose])

  useEffect(() => {
    const html = document.documentElement
    const prevO = html.style.overflow
    html.style.overflow = 'hidden'
    closeBtn.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); handleClose() }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      html.style.overflow = prevO
      const v = vidRef.current
      if (v) { v.pause(); v.removeAttribute('src'); v.load() }
    }
  }, [handleClose])

  return createPortal(
    <div className="vlb" role="dialog" aria-modal="true" aria-label={video.caption}>
      <button type="button" className="vlb__back" aria-label="Close video player" onClick={handleClose} />
      <div className="vlb__in">
        <div className="vlb__top">
          <span className="vlb__meta mono">{video.mediaId} · {video.category} · {video.caption}</span>
          <button ref={closeBtn} type="button" className="vlb__close mono" onClick={handleClose} aria-label="Close video player">
            Close ✕
          </button>
        </div>
        <div className="vlb__stage">
          <video
            ref={vidRef}
            className="vlb__video"
            src={video.src}
            poster={video.poster}
            controls
            autoPlay
            playsInline
            preload="metadata"
            aria-label={video.caption}
          />
        </div>
      </div>
    </div>,
    document.body,
  )
}

/* ------------------------------------------------------------------ reel (filmstrip marquee — lightweight 24-frame loop) */
function Reel() {
  const shots = useMemo(() => GALLERY.slice(0, 24), [])
  const durS = Math.max(120, Math.round(shots.length * 8.5))
  return (
    <section className="gl-reel" aria-label="Filmstrip of URJA ’26 photos">
      <div className="gl-reel__track" style={{ animationDuration: `${durS}s` }} aria-hidden="true">
        {[0, 1].map(k => (
          <div className="gl-reel__set" key={k}>
            {shots.map(s => (
              <span className={'gl-reel__f' + (s.tall ? ' is-tall' : '')} key={s.n}>
                <img src={photo(s.n, 'sm')} width={s.smWidth} height={s.smHeight} alt="" loading="lazy" decoding="async" />
                <span className="gl-reel__n mono">{pad2(s.n)}</span>
              </span>
            ))}
          </div>
        ))}
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ lightbox */
function Lightbox({ list, start, thumbOf, onClose }: {
  list: Shot[]; start: number; thumbOf: (n: number) => HTMLElement | null; onClose: () => void
}) {
  const len = list.length
  const [i, setI] = useState(start)
  const iRef = useRef(i); iRef.current = i
  const root = useRef<HTMLDivElement>(null)
  const back = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)
  // The running slide / spring animation and how to settle it at once (rapid keys finish the previous slide first).
  const busy = useRef<{ a: Animation; done: () => void } | null>(null)
  const settle = () => { const b = busy.current; if (!b) return; busy.current = null; b.a.onfinish = null; b.done() }
  const closing = useRef(false)
  const restore = useRef<HTMLElement | null>(null) // focused once the page is interactive again
  const wrap = (k: number) => ((k % len) + len) % len
  const cur = list[i]

  const frameEl = () => root.current?.querySelector<HTMLElement>('.lb__slide.is-cur .lb__frame') ?? null
  const hideThumb = (n: number, hide: boolean) => { const t = thumbOf(n); if (t) t.style.visibility = hide ? 'hidden' : '' }

  // Mount: lock scroll, make the page inert, zoom out of the thumbnail.
  useLayoutEffect(() => {
    const html = document.documentElement
    const sbw = window.innerWidth - html.clientWidth
    const prev = { o: html.style.overflow, p: document.body.style.paddingRight }
    html.style.overflow = 'hidden'; if (sbw) document.body.style.paddingRight = sbw + 'px'
    const host = root.current!.parentElement
    const others = [...document.body.children].filter(c => c !== host && !c.hasAttribute('inert')) as HTMLElement[]
    others.forEach(c => { c.inert = true })
    closeBtn.current?.focus({ preventScroll: true })

    const n = list[start].n, thumb = thumbOf(n), f = frameEl()
    const rm = reduced()
    back.current!.animate([{ opacity: 0 }, { opacity: 1 }], { duration: rm ? 150 : 420, easing: 'ease-out', fill: 'backwards' })
    root.current!.querySelectorAll('.lb__ui').forEach((el, k) =>
      el.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }],
        { duration: rm ? 150 : 500, delay: rm ? 0 : 220 + k * 50, easing: EASE, fill: 'backwards' }))
    if (thumb && f && !rm) {
      const a = thumb.getBoundingClientRect(), b = f.getBoundingClientRect()
      hideThumb(n, true)
      const anim = f.animate([
        { transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})`, borderRadius: '8px' },
        { transform: 'none', borderRadius: '2px' },
      ], { duration: 560, easing: EASE })
      anim.onfinish = anim.oncancel = () => hideThumb(n, false)
    } else if (f) f.animate([{ opacity: 0, transform: 'scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 200 })

    return () => {
      html.style.overflow = prev.o; document.body.style.paddingRight = prev.p
      others.forEach(c => { c.inert = false })
      restore.current?.focus({ preventScroll: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const close = useCallback(() => {
    if (closing.current) return
    closing.current = true
    settle()
    const n = list[iRef.current].n, f = frameEl(), thumb = thumbOf(n)
    restore.current = thumb
    const done = () => { hideThumb(n, false); onClose() }
    const rm = reduced()
    if (thumb) { // make sure the thumbnail is on screen (instantly, behind the lightbox)
      const r = thumb.getBoundingClientRect()
      if (r.top < 80 || r.bottom > innerHeight) window.scrollTo({ top: scrollY + r.top - (innerHeight - r.height) / 2, behavior: 'instant' })
    }
    root.current!.querySelectorAll('.lb__ui').forEach(el => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' }))
    const bOp = parseFloat(getComputedStyle(back.current!).opacity)
    back.current!.animate([{ opacity: bOp }, { opacity: 0 }], { duration: rm ? 150 : 420, easing: 'ease-in-out', fill: 'forwards' })
    if (!f || !thumb || rm) {
      const a = (f ?? back.current!).animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' })
      a.onfinish = done; return
    }
    const now = f.getBoundingClientRect()
    f.getAnimations().forEach(a => a.cancel()); f.style.transform = ''
    const lay = f.getBoundingClientRect(), t = thumb.getBoundingClientRect()
    const tf = (r: DOMRect) => `translate(${r.left - lay.left}px, ${r.top - lay.top}px) scale(${r.width / lay.width}, ${r.height / lay.height})`
    hideThumb(n, true)
    const a = f.animate([{ transform: tf(now), borderRadius: '2px' }, { transform: tf(t), borderRadius: '8px' }],
      { duration: 480, easing: EASE, fill: 'forwards' })
    a.onfinish = done
  }, [list, onClose, thumbOf])

  const go = useCallback((dir: number, fromPx = 0, v = 0) => {
    if (closing.current || len < 2) return
    settle()
    const t = track.current!
    if (reduced()) { t.style.transform = ''; setI(k => wrap(k + dir)); return }
    const step = t.clientWidth + gapPx()
    const to = -dir * step
    const dur = Math.max(260, Math.min(520, Math.abs(to - fromPx) / Math.max(1.4, Math.abs(v)) ))
    const a = t.animate([{ transform: `translateX(${fromPx}px)` }, { transform: `translateX(${to}px)` }],
      { duration: dur, easing: 'cubic-bezier(.2, .8, .2, 1)', fill: 'forwards' })
    const done = () => { flushSync(() => setI(k => wrap(k + dir))); t.style.transform = ''; a.cancel() }
    busy.current = { a, done }
    a.onfinish = () => { if (busy.current?.a === a) busy.current = null; done() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [len])

  // keyboard + focus trap
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); close() }
    else if (e.key === 'ArrowRight') { e.preventDefault(); go(1) }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1) }
    else if (e.key === 'Tab') {
      const f = [...root.current!.querySelectorAll<HTMLElement>('button:not([disabled])')]
      if (!f.length) return
      const first = f[0], lastEl = f[f.length - 1]
      if (e.shiftKey && (document.activeElement === first || !root.current!.contains(document.activeElement))) { e.preventDefault(); lastEl.focus() }
      else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); first.focus() }
    }
  }

  // drag / swipe: horizontal follows the finger (neighbours slide in), vertical drags the photo away to close.
  const drag = useRef<{ id: number; x0: number; y0: number; axis: '' | 'x' | 'y'; dx: number; dy: number; s: { t: number; x: number; y: number }[] } | null>(null)
  const onDown = (e: React.PointerEvent) => {
    if (closing.current || (e.target as HTMLElement).closest('button') || e.button !== 0) return
    settle()
    drag.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, axis: '', dx: 0, dy: 0, s: [{ t: e.timeStamp, x: e.clientX, y: e.clientY }] }
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    d.dx = e.clientX - d.x0; d.dy = e.clientY - d.y0
    d.s.push({ t: e.timeStamp, x: e.clientX, y: e.clientY }); if (d.s.length > 6) d.s.shift()
    if (!d.axis && Math.hypot(d.dx, d.dy) > 8) d.axis = Math.abs(d.dx) >= Math.abs(d.dy) ? 'x' : 'y'
    if (d.axis === 'x') {
      const dx = len < 2 ? d.dx * .25 : d.dx
      track.current!.style.transform = `translateX(${dx}px)`
    } else if (d.axis === 'y') {
      const f = frameEl(); if (!f) return
      const p = Math.min(1, Math.abs(d.dy) / (innerHeight * .6))
      f.style.transform = `translate(${d.dx * .4}px, ${d.dy}px) scale(${1 - p * .25})`
      back.current!.style.opacity = String(1 - p * .85)
    }
  }
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    const s0 = d.s[0], s1 = d.s[d.s.length - 1], dt = Math.max(1, s1.t - s0.t)
    const vx = (s1.x - s0.x) / dt, vy = (s1.y - s0.y) / dt
    const t = track.current!
    if (!d.axis) { // a tap: on the backdrop it closes, on the photo it does nothing
      if (e.type === 'pointerup' && !(e.target as HTMLElement).closest('.lb__frame')) close()
      return
    }
    if (d.axis === 'x') {
      const W = t.clientWidth
      const dx = len < 2 ? d.dx * .25 : d.dx
      if (len > 1 && (Math.abs(dx) > W * .18 || (Math.abs(vx) > .45 && Math.sign(vx) === Math.sign(dx)))) go(dx < 0 ? 1 : -1, dx, vx)
      else springBack(t, dx, vx, v => `translateX(${v}px)`)
      return
    }
    const f = frameEl()!
    if (Math.abs(d.dy) > 120 || Math.abs(vy) > .6) { back.current!.style.opacity = ''; close(); return }
    back.current!.animate([{ opacity: back.current!.style.opacity }, { opacity: 1 }], { duration: 300, easing: EASE })
    back.current!.style.opacity = ''
    springBack(f, d.dy, vy, v => {
      const p = Math.min(1, Math.abs(v) / (innerHeight * .6))
      return `translate(${d.dx * .4 * (v / (d.dy || 1))}px, ${v}px) scale(${1 - p * .25})`
    })
  }
  const springBack = (el: HTMLElement, from: number, v: number, tf: (v: number) => string) => {
    el.style.transform = ''
    if (reduced()) return
    const sp = spring(from, 0, v)
    const a = el.animate(sp.values.map(x => ({ transform: tf(x) })), { duration: sp.duration, easing: 'linear' })
    busy.current = { a, done: () => a.cancel() }
    a.onfinish = () => { if (busy.current?.a === a) busy.current = null }
  }

  const slides = len === 1 ? [0] : [-1, 0, 1]
  return createPortal(
    <div className="lb-host">
      <div ref={root} className="lb" role="dialog" aria-modal="true" aria-label="Photo viewer" onKeyDown={onKey}>
        <div ref={back} className="lb__back" aria-hidden="true" />
        <div className="lb__stage" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <div ref={track} className="lb__track">
            {slides.map(k => {
              const s = list[wrap(i + k)]
              const key = len === 2 && k === -1 ? `${s.n}p` : String(s.n)
              return (
                <figure key={key} className={'lb__slide' + (k === 0 ? ' is-cur' : '')} aria-hidden={k !== 0 || undefined}
                  style={{ '--k': k, '--ar': ratio(s) } as React.CSSProperties}>
                  <div className="lb__frame">
                    <img className="lb__lo" src={photo(s.n, 'sm')} width={s.smWidth} height={s.smHeight} alt="" draggable={false} />
                    <LbImg n={s.n} tall={!!s.tall} alt={k === 0 ? `${s.sport}: ${s.caption}` : ''} />
                  </div>
                </figure>
              )
            })}
          </div>
        </div>

        <div className="lb__top lb__ui">
          <p className="lb__count mono"><b>{pad2(i + 1)}</b> / {pad2(len)} · {cur.mediaId}</p>
          <button ref={closeBtn} type="button" className="lb__btn lb__close" onClick={close} aria-label="Close photo viewer">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        {len > 1 && <>
          <button type="button" className="lb__btn lb__nav lb__prev lb__ui" onClick={() => go(-1)} aria-label="Previous photo">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
          </button>
          <button type="button" className="lb__btn lb__nav lb__next lb__ui" onClick={() => go(1)} aria-label="Next photo">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
          </button>
        </>}
        <div className="lb__cap lb__ui" aria-live="polite">
          <span className="tag tag--accent">{cur.sport}</span>
          <p className="lb__t" key={cur.n}>{cur.caption}</p>
          <span className="sr-only">Photo {i + 1} of {len}</span>
          <p className="lb__hint mono" aria-hidden="true">← → to browse · Esc to close</p>
        </div>
      </div>
    </div>,
    document.body,
  )
}

const gapPx = () => parseFloat(getComputedStyle(document.documentElement).fontSize) * 2.5 // matches --lb-gap: 2.5rem

function LbImg({ n, tall: _tall, alt }: { n: number; tall: boolean; alt: string }) {
  const [ok, setOk] = useState(false)
  const m = photoMeta(n)
  return <img className={'lb__hi' + (ok ? ' is-ok' : '')} src={m.lg} width={m.width} height={m.height} alt={alt} draggable={false}
    decoding="async" onLoad={() => setOk(true)} />
}
