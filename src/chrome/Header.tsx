// M5 · Header (DESIGN.md §7): the mark, "URJA 2027", travel anchors, two skip links, and on phone a <dialog> menu.
// - Section anchors travel with the `travel` ease over travelDuration(Δy) (motion.ts) through Lenis, so the whole stage
//   rewinds / fast-forwards on the way; reduced motion (and Lenis itself) makes the jump immediate. Any wheel or
//   touch takes over mid-flight. Chapter targets ("The eras", the menu's era tiles) go through M1's navigation
//   instead (goto → its sprung snap), like the #aadi … #vijay deep links. Focus follows the jump (the section
//   heading, or the wall slider, preventScroll) for keyboard / AT users.
// - The active indicator is scrubbed by scroll: f = Σ smoothstep(around each section boundary) is a continuous
//   section index, the accent bar slides between the measured links, and the bar's backdrop fades in as the match
//   desk reaches the header. One 'dom' system, writes only when a value changes.
// - Phone menu: a modal <dialog> (focus trap, Esc via 'cancel'), opened and closed on one UI spring whose items
//   ride a positional wave off it; reduced motion = opacity only. Lenis is paused while it is open. Its four era
//   tiles are the eras' own photographs (the bytes the preloader already fetched, as object URLs, cover-fitted at each
//   photo's focus point), pre-decoded at idle on phone layouts only; they turn in on the same wave, right edge
//   forward like the wall's prisms. The nav stays low, in thumb reach; the tiles take the room above it.
// - A document-level click delegate gives every in-page link to an M5 section (e.g. M1's "Open the match desk")
//   the same travel, unless its owner already handled the click.
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent as RMouseEvent, type SyntheticEvent } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { store } from '../core/store'
import { on } from '../core/events'
import { addSystem } from '../core/loop'
import { getLenis, goto } from '../core/scroll'
import { yOf, phoneWidth } from '../core/layout'
import { assets, photoURL } from '../core/assets'
import { SPRING, EASE, travelDuration } from '../core/motion'
import { clamp, clamp01, smoothstep, smootherstep } from '../core/math'
import { MARK_PATHS, ERAS } from '../core/content'
import { PALETTES } from '../core/palette'
import { DomSpring } from '../sections/Odometer'

// ---- shared navigation helpers (also used by the sections and the footer) -------------------------------------------
/** The mark: three forward-leaning strokes (content.ts MARK_PATHS, 32×32). */
export function Mark({ className = '', title }: { className?: string; title?: string }) {
  return (
    <svg className={'mark ' + className} viewBox="0 0 32 32" fill="currentColor" aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined} aria-label={title} focusable="false">
      {MARK_PATHS.map(d => <path key={d} d={d} />)}
    </svg>
  )
}

const docTop = (el: Element) => el.getBoundingClientRect().top + window.scrollY
const maxScroll = () => Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
let travelEase: ((p: number) => number) | null = null

/** Scroll the page to document y with the `travel` ease (immediate under reduced motion / before the preloader). */
export function travelTo(y: number, onDone?: () => void) {
  const target = clamp(Math.round(y), 0, maxScroll())
  const lenis = getLenis()
  if (!lenis) { window.scrollTo(0, target); onDone?.(); return }
  const dy = target - lenis.scroll
  if (store.flags.reduced || !store.flags.preloaderDone || Math.abs(dy) < 1) {
    lenis.scrollTo(target, { immediate: true, force: true })
    onDone?.()
    return
  }
  travelEase ??= gsap.parseEase(EASE.travel.ease) as (p: number) => number
  lenis.scrollTo(target, { duration: travelDuration(dy), easing: travelEase, force: true, onComplete: () => onDone?.() })
}

/** Section targets: 'journey' = the first chapter (s = 1); 'top' = 0; everything else = the element's top. The sections
 *  sit below the stage, so a target never rounds to a hair above its end (s just under 5): the input FSM would read that
 *  landing as a scroll that stopped inside the stage and snap it back to VIJAY. */
export function sectionY(id: string): number | null {
  if (id === 'journey') return yOf(1)
  if (id === 'top') return 0
  const el = document.getElementById(id)
  if (!el) return null
  const y = docTop(el), end = yOf(5)
  return y > end - 2 ? Math.max(Math.ceil(y), Math.ceil(end)) : y
}

/** Go to chapter n (1 AADI … 4 VIJAY). Chapters belong to M1 (DESIGN §5.1: rail, keys and deep links snap there): its
 *  sprung, velocity-continuous navigation writes the scroll, settles, announces and sets the #hash. A Lenis travel into
 *  the stage would instead end with the input FSM taking the landing over at the travel's last speed, which on a slow
 *  frame rate carries it a chapter or more past the target. */
export function toChapter(n: number, onDone?: () => void) {
  if (onDone) { const off = on('settle', () => { off(); onDone() }) }
  goto(n)
}

/** Travel to a section and move focus there (its heading, or `focus`), without the browser scrolling on its own. */
export function travelToId(id: string, opts: { focus?: HTMLElement | null | false; onDone?: () => void } = {}) {
  const y = sectionY(id)
  if (y === null) return false
  if (id === 'journey') toChapter(1, opts.onDone)
  else travelTo(y, opts.onDone)
  const f = opts.focus === false ? null : opts.focus ?? focusTargetFor(id)
  if (f) f.focus({ preventScroll: true })
  return true
}

function focusTargetFor(id: string): HTMLElement | null {
  if (id === 'top') return null
  if (id === 'journey') return document.getElementById('wall-slider')
  const sec = document.getElementById(id)
  return sec?.querySelector<HTMLElement>('[data-focus-target]') ?? null
}

// M5's own in-page targets (M1's CTAs link to #match-desk and #predict)
const OWN = new Set(['match-desk', 'predict', 'pass', 'record', 'credits'])

const NAV = [
  { id: 'journey', label: 'The eras', n: '01' },
  { id: 'match-desk', label: 'Match desk', n: '02' },
  { id: 'predict', label: 'Predict', n: '03' },
  { id: 'pass', label: 'Fest pass', n: '04' },
  { id: 'record', label: 'Record', n: '05' },
] as const

const PAGE_TABS = [
  { href: '/', label: 'Home' }, { href: '/events', label: 'Events' }, { href: '/gallery', label: 'Gallery' },
  { href: '/team', label: 'Team' }, { href: '/faq', label: 'FAQs' }, { href: '/contact', label: 'Contact' },
] as const

// ---- Header ---------------------------------------------------------------------------------------------------------
export function Header() {
  const root = useRef<HTMLElement>(null)
  const nav = useRef<HTMLElement>(null)
  const ind = useRef<HTMLSpanElement>(null)
  const links = useRef<(HTMLAnchorElement | null)[]>([])
  const dlg = useRef<HTMLDialogElement>(null)
  const menuBtn = useRef<HTMLButtonElement>(null)
  const items = useRef<(HTMLElement | null)[]>([])
  const tiles = useRef<(HTMLAnchorElement | null)[]>([])
  const tileImgs = useRef<(HTMLImageElement | null)[]>([])
  const [open, setOpen] = useState(false)
  const [photos, setPhotos] = useState<string[] | null>(null)
  const menu = useRef<{ sp: DomSpring; lenisWasRunning: boolean; after: (() => void) | null } | null>(null)

  // ---- scroll-scrubbed indicator + bar backdrop ('dom' system; measured on layout changes only) ----
  useEffect(() => {
    const tops = new Float64Array(NAV.length)
    const ix = new Float64Array(NAV.length), iw = new Float64Array(NAV.length)
    let okTops = false, okNav = false, lastF = -1, lastK = -1, lastCur = -2
    const measure = () => {
      okTops = okNav = false
      lastF = -1; lastK = -1
      // the top scrim ends 4 px above the wall's chapter slot, so the photo stays pixel-faithful at every rest
      const r = root.current, wall = store.slots.wallChapter
      if (r && wall.h > 0) {
        const ext = clamp(Math.floor(wall.y - r.offsetHeight - 4), 0, 56)
        r.style.setProperty('--hdr-scrim', ext + 'px')
      }
      for (let i = 0; i < NAV.length; i++) {
        const y = NAV[i].id === 'journey' ? 0 : sectionY(NAV[i].id)
        if (y === null) return
        tops[i] = y
      }
      okTops = true
      // the header shows page tabs now (no in-page section indicator); okNav stays false
    }
    const sys = () => {
      if (!okTops) return
      const lenis = getLenis()
      const y = lenis ? lenis.scroll : window.scrollY, h = store.view.h || window.innerHeight
      const line = y + h * .42
      let f = 0
      for (let i = 1; i < NAV.length; i++) f += smoothstep(tops[i] - h * .3, tops[i] + h * .02, line)
      if (okNav && Math.abs(f - lastF) > 1e-4) {
        lastF = f
        const i0 = Math.min(NAV.length - 1, Math.floor(f)), i1 = Math.min(NAV.length - 1, i0 + 1), w = f - i0
        const x = ix[i0] + (ix[i1] - ix[i0]) * w, wd = iw[i0] + (iw[i1] - iw[i0]) * w
        if (ind.current) ind.current.style.transform = `translate3d(${x.toFixed(2)}px,0,0) scaleX(${(wd / 100).toFixed(4)})`
        const cur = Math.round(f)
        if (cur !== lastCur) {
          lastCur = cur
          for (let i = 0; i < NAV.length; i++) {
            const a = links.current[i]
            if (!a) continue
            if (i === cur) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current')
          }
        }
      }
      // backdrop: 0 while the live 3D is behind the bar → 1 once the match desk is under it. The desk is opaque from
      // its top edge (its 120 px blend sits above it, over the stage's end, sections.css), so the bar starts when that
      // edge is .1h below the top and is solid by −.02h (= sRaw 5.02, where the canvas pauses). The blur (--hdr-b)
      // only comes in over the last 15%.
      const k = Math.round((1 - smoothstep(-h * .02, h * .1, tops[1] - y)) * 200) / 200
      if (k !== lastK) {
        const r = root.current
        if (r) {
          r.style.setProperty('--hdr-k', String(k))
          r.style.setProperty('--hdr-b', smoothstep(.85, 1, k).toFixed(3))
          r.classList.toggle('is-solid', k > .85)
        }
        lastK = k
      }
    }
    const remeasure = () => { measure(); sys() }
    remeasure()
    const offSys = addSystem('dom', sys, 'm5-header')
    const offResize = on('resize', remeasure)
    const offReady = on('ready', remeasure)
    void assets.ready.then(() => setTimeout(remeasure, 0))
    ScrollTrigger.addEventListener('refresh', remeasure)
    void document.fonts?.ready.then(remeasure)
    return () => { offSys(); offResize(); offReady(); ScrollTrigger.removeEventListener('refresh', remeasure) }
  }, [])

  // ---- in-page links to M5 sections (delegate), and deep links (#match-desk …) after the preloader ----
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest?.('a[href^="#"]')
      if (!a || root.current?.contains(a)) return
      const id = a.getAttribute('href')!.slice(1)
      if (!OWN.has(id)) return
      e.preventDefault()
      travelToId(id)
    }
    document.addEventListener('click', onClick)
    const offReady = on('ready', () => {
      const hash = decodeURIComponent(location.hash.slice(1))
      // returning visitors skip the hero journey and land on the match desk (index.html sets __urjaBoot.returning)
      const id = hash || ((window as unknown as { __urjaBoot?: { returning?: boolean } }).__urjaBoot?.returning ? 'match-desk' : '')
      if (!OWN.has(id)) return
      const y = sectionY(id)
      if (y !== null) getLenis()?.scrollTo(y, { immediate: true, force: true })
    })
    return () => { document.removeEventListener('click', onClick); offReady() }
  }, [])

  // ---- phone menu: era tile photos. Only where the menu exists (a narrow viewport: the header switches on width alone,
  // unlike the stage's phone layout, which also needs portrait — a landscape phone has the menu and a side-by-side
  // stage); the object URLs are the bytes the
  // preloader already holds (no second download), and each <img> is decoded while the page is idle, so the first open
  // never shows a blank tile or stalls its spring on a decode ----
  useEffect(() => {
    let asked = false
    const want = () => {
      if (asked || !phoneWidth(window.innerWidth)) return
      asked = true
      void assets.ready.then(() => setPhotos(ERAS.map(e => photoURL(e.id))))
    }
    want()
    const offResize = on('resize', want)
    const offReady = on('ready', want)
    return () => { offResize(); offReady() }
  }, [])
  useEffect(() => {
    if (!photos) return
    const warm = () => { for (const im of tileImgs.current) im?.decode().catch(() => { /* painted on open instead */ }) }
    if (typeof requestIdleCallback === 'function') {
      const id = requestIdleCallback(warm, { timeout: 2500 })
      return () => cancelIdleCallback(id)
    }
    const id = window.setTimeout(warm, 600)
    return () => clearTimeout(id)
  }, [photos])

  // ---- phone menu: one UI spring p ∈ [0, 1]; items ride a wave off it ----
  useEffect(() => {
    const d = dlg.current
    if (!d) return
    // closing: the dialog leaves the top layer the moment it is fully hidden (the spring's first pass through 0, about
    // .19 s), not when the spring's small overshoot has died away (.55 s) — an invisible modal must never eat a tap
    const finishClose = () => {
      const m = menu.current
      if (!m || m.sp.target !== 0) return
      if (d.open) d.close()
      const after = m.after
      m.after = null
      after?.()
    }
    const write = (p: number) => {
      const reduced = store.flags.reduced, q = clamp01(p)
      d.style.opacity = reduced ? String(q) : String(Math.min(1, q * 2.2))
      d.style.clipPath = reduced ? 'none' : `inset(0 0 ${((1 - Math.min(1, p)) * 100).toFixed(2)}% 0)`
      const n = items.current.length
      for (let i = 0; i < n; i++) {
        const el = items.current[i]
        if (!el) continue
        const w = smootherstep(clamp01((p - .06 * i) / (1 - .06 * (n - 1))))
        el.style.opacity = String(clamp01(w))
        el.style.transform = reduced ? 'none' : `translate3d(0, ${((1 - w) * 36).toFixed(2)}px, 0)`
      }
      // the era tiles turn in left → right on the same wave, right edge forward like the wall's prisms (an edge-on
      // tile is never interactive: the menu only takes input once it is open)
      for (let i = 0; i < tiles.current.length; i++) {
        const el = tiles.current[i]
        if (!el) continue
        const w = smootherstep(clamp01((p - .08 - .06 * i) / .62))
        el.style.transform = reduced || w >= 1 ? '' : `perspective(720px) rotateY(${((w - 1) * 58).toFixed(2)}deg)`
      }
      if (p <= 0 && d.open) finishClose()
    }
    const sp = new DomSpring(SPRING.UI, 0, write, 1e-3, finishClose)
    menu.current = { sp, lenisWasRunning: false, after: null }
    write(0)
    const offResize = on('resize', () => { if (!phoneWidth(window.innerWidth) && d.open) closeMenu(null, true) })
    return () => { sp.stop(); offResize(); if (d.open) d.close() }
  }, []) // closeMenu only touches refs and a state setter, so the first render's closure stays valid

  function openMenu() {
    const d = dlg.current, m = menu.current
    if (!d || !m) return
    if (!d.open) d.showModal()
    const lenis = getLenis() // pause the page behind (also when reopening mid-close)
    if (!m.lenisWasRunning && lenis && !lenis.isStopped) { lenis.stop(); m.lenisWasRunning = true }
    m.after = null
    setOpen(true)
    m.sp.to(1)
  }
  function closeMenu(after: (() => void) | null, immediate = false) {
    const m = menu.current
    if (!m) return
    if (m.lenisWasRunning) { getLenis()?.start(); m.lenisWasRunning = false }
    m.after = after
    setOpen(false)
    m.sp.to(0, immediate || store.flags.reduced)
  }
  const onCancel = (e: SyntheticEvent<HTMLDialogElement>) => { e.preventDefault(); closeMenu(() => menuBtn.current?.focus()) }
  const onClose = () => { // closed by the browser (e.g. a second Esc): keep state honest
    const m = menu.current
    if (m && m.sp.target !== 0) { if (m.lenisWasRunning) { getLenis()?.start(); m.lenisWasRunning = false } setOpen(false); m.sp.to(0, true) }
  }

  const go = (id: string) => (e: RMouseEvent) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    if (dlg.current?.open) {
      // the dialog restores focus to the Menu button as it closes, so the jump's focus waits for that
      closeMenu(() => focusTargetFor(id)?.focus({ preventScroll: true }))
      travelToId(id, { focus: false })
      return
    }
    travelToId(id)
  }
  // phone menu: straight to a chapter (s = n, M1's navigation, like the #era deep link the tile's href names), focus on
  // the wall slider once the dialog has closed
  const goEra = (n: number) => (e: RMouseEvent) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    closeMenu(() => document.getElementById('wall-slider')?.focus({ preventScroll: true }))
    toChapter(n)
  }
  const skipToContent = (e: RMouseEvent) => {
    e.preventDefault()
    const main = document.getElementById('main')
    const first = document.getElementById('wall-slider') ??
      main?.querySelector<HTMLElement>('button:not([tabindex="-1"]), a[href], input, [tabindex="0"]') ?? null
    travelToId('top', { focus: first })
  }

  return (
    <header className={'hdr' + (open ? ' is-menu' : '')} ref={root}>
      <a className="skip" href="#main" onClick={skipToContent}>Skip to content</a>
      <a className="skip" href="#match-desk" onClick={go('match-desk')}>Skip to the festival</a>
      <div className="hdr__bar">
        <a className="hdr__brand" href="#top" onClick={go('top')} aria-label="URJA 2027 — back to the top">
          <Mark className="hdr__mark" />
          <span className="hdr__word">URJA</span>
          <span className="hdr__year">2027</span>
        </a>
        <nav className="hdr__nav" ref={nav} aria-label="Main">
          <ul>
            {PAGE_TABS.map((t, i) => (
              <li key={t.href}>
                <a href={t.href} ref={el => { links.current[i] = el }} aria-current={t.href === '/' ? 'page' : undefined}>{t.label}</a>
              </li>
            ))}
            <li><a className="hdr__cta" href="/register">Register</a></li>
          </ul>
          <span className="hdr__ind" ref={ind} aria-hidden="true" hidden />
        </nav>
        <button ref={menuBtn} type="button" className="hdr__menu" aria-haspopup="dialog" aria-expanded={open}
          aria-controls="hdr-menu" onClick={openMenu}>
          <span>Menu</span>
          <span className="hdr__burger" aria-hidden="true"><i /><i /></span>
        </button>
      </div>
      <dialog id="hdr-menu" ref={dlg} className="menu" aria-label="Menu" onCancel={onCancel} onClose={onClose} data-lenis-prevent>
        <div className="menu__top" ref={el => { items.current[0] = el }}>
          <span className="hdr__brand" aria-hidden="true">
            <Mark className="hdr__mark" />
            <span className="hdr__word">URJA</span>
            <span className="hdr__year">2027</span>
          </span>
          <button type="button" className="menu__close" onClick={() => closeMenu(() => menuBtn.current?.focus())}>
            <span>Close</span><span className="menu__x" aria-hidden="true" />
          </button>
        </div>
        <div className="menu__eras" ref={el => { items.current[1] = el }}>
          <p className="menu__k" id="menu-eras">The four eras</p>
          <ul aria-labelledby="menu-eras">
            {ERAS.map((e, i) => (
              <li key={e.id}>
                <a href={'#' + e.id} onClick={goEra(e.n)} ref={el => { tiles.current[i] = el }}
                  style={{ '--era': PALETTES[e.n].accent } as CSSProperties} aria-label={`Chapter ${e.n}: ${e.name}, ${e.subtitle}`}>
                  {photos && (
                    <img className="menu__img" src={photos[i]} alt="" decoding="async" draggable={false}
                      ref={el => { tileImgs.current[i] = el }}
                      style={{ objectPosition: `${(e.focus[0] * 100).toFixed(1)}% ${(e.focus[1] * 100).toFixed(1)}%` }} />
                  )}
                  <span className="menu__en">0{e.n}</span><span className="menu__name">{e.name}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
        <nav aria-label="Sections">
          <ol className="menu__list">
            {[...PAGE_TABS, { href: '/register', label: 'Register' }].map((t, i) => (
              <li key={t.href} ref={el => { items.current[i + 2] = el }}>
                <a href={t.href} aria-current={t.href === '/' ? 'page' : undefined}>
                  <span className="menu__n" aria-hidden="true">0{i + 1}</span>{t.label}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        <p className="menu__note" ref={el => { items.current[PAGE_TABS.length + 3] = el }}>
          URJA 2027 · The Evolution of Indian Sports<br />Fixtures, picks and the pass are sample data · demo
        </p>
      </dialog>
    </header>
  )
}
