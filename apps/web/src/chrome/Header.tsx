// M5 · Header (DESIGN.md §7): Approved Concept 1 URJA logo, 1-click festival wayfinding,
// ⌘K Fest Spotlight quick finder, Expandable Live Scorebug Dock, and <dialog> mobile menu.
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
import { UrjaLogo } from './UrjaLogo'
import { SpotlightFinder, ScorebugDock } from './SpotlightFinder'
import { handleRouteClick } from './routeTransition'

/** Fallback inline emblem (still used on stamp card canvas/SVG marks). */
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

export function sectionY(id: string): number | null {
  if (id === 'journey') return yOf(1)
  if (id === 'top') return 0
  const el = document.getElementById(id)
  if (!el) return null
  const y = docTop(el), end = yOf(5)
  return y > end - 2 ? Math.max(Math.ceil(y), Math.ceil(end)) : y
}

export function toChapter(n: number, onDone?: () => void) {
  if (onDone) { const off = on('settle', () => { off(); onDone() }) }
  goto(n)
}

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

const OWN = new Set(['match-desk', 'campus', 'predict', 'pass', 'record', 'relive', 'credits'])
const PATH_TARGET: Record<string, string> = {
  '/live': 'match-desk',
  '/predictions': 'predict',
  '/checkin': 'predict',
  '/check-in': 'predict',
  '/goodies': 'pass',
  '/campus': 'campus',
}

const NAV = [
  { id: 'journey', label: 'The eras', n: '01' },
  { id: 'match-desk', label: 'Match desk', n: '02' },
  { id: 'campus', label: 'Grounds', n: '03' },
  { id: 'predict', label: 'Predict', n: '04' },
  { id: 'pass', label: 'Fest pass', n: '05' },
  { id: 'record', label: 'Record', n: '06' },
] as const

const PAGE_TABS: readonly { href: string; label: string; hash?: string; current?: boolean }[] = [
  { href: '#top', label: 'Home', hash: 'top', current: true },
  { href: '/events', label: 'Events' },
  { href: '/map', label: 'Campus Map' },
  { href: '/gallery', label: 'Gallery' },
  { href: '/faq', label: 'FAQs' },
  { href: '/contact', label: 'Contact' },
]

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
  const [spotOpen, setSpotOpen] = useState(false)
  const [dockVisible, setDockVisible] = useState(false)
  const [photos, setPhotos] = useState<string[] | null>(null)
  const menu = useRef<{ sp: DomSpring; lenisWasRunning: boolean; after: (() => void) | null } | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSpotOpen(s => !s)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    const r = root.current
    if (!r) return
    const brandEl = r.querySelector<HTMLElement>('.hdr__bar > .hdr__brand')
    const logoEl = brandEl?.querySelector<HTMLElement>('.hdr__logo') ?? null
    if (!brandEl || !logoEl) return

    gsap.registerPlugin(ScrollTrigger)
    let tl: gsap.core.Timeline | null = null
    let alive = true

    const calcMorph = () => {
      const slot = document.querySelector<HTMLElement>('.jr-cover__logo-slot')
      const br = brandEl.getBoundingClientRect()
      if (!slot || br.width < 10) return { dx: 0, dy: 0, sStart: 0.12063, sEnd: Math.max(0.07, br.width / 560) }
      const sr = slot.getBoundingClientRect()
      if (sr.width < 10) return { dx: 0, dy: 0, sStart: 0.12063, sEnd: br.width / 560 }
      return {
        dx: sr.left - br.left,
        dy: (sr.top + sr.height / 2) - (br.top + br.height / 2),
        sStart: sr.width / 560,
        sEnd: br.width / 560,
      }
    }

    const setup = () => {
      if (!alive) return
      tl?.scrollTrigger?.kill()
      tl?.kill()
      tl = null

      const stage = document.querySelector<HTMLElement>('.stage')
      if (!stage) return

      if (store.flags.reduced) {
        const m = calcMorph()
        gsap.set(brandEl, { opacity: 1, filter: 'blur(0px)' })
        gsap.set(logoEl, { x: 0, y: 0, scale: m.sEnd, opacity: 1 })
        return
      }

      const lowPower = !store.flags.webgl || store.quality.tier === 0
      const init = calcMorph()
      gsap.set(brandEl, { opacity: 1, filter: 'blur(0px)' })
      gsap.set(logoEl, {
        x: init.dx,
        y: init.dy,
        scale: init.sStart,
        opacity: !store.flags.preloaderDone && window.scrollY < 40 ? 0 : 1,
      })

      tl = gsap.timeline({
        scrollTrigger: {
          trigger: stage,
          start: 'top top',
          end: () => '+=' + Math.max(320, Math.round((yOf(1) || window.innerHeight) * 0.92)),
          scrub: 1,
          invalidateOnRefresh: true,
        },
      })

      // 0.15 -> 0.60: Hero Logo elevates & focus-pulls out cleanly, then settles compactly into navbar for AADI+
      tl.to(logoEl, {
        x: () => calcMorph().dx,
        y: () => calcMorph().dy - 54,
        scale: () => calcMorph().sStart,
        duration: 0.45,
        ease: 'power2.inOut',
        immediateRender: false,
      }, 0.15)
      tl.to(brandEl, lowPower ? {
        opacity: 0,
        duration: 0.45,
        ease: 'power2.inOut',
      } : {
        opacity: 0,
        filter: 'blur(10px)',
        duration: 0.45,
        ease: 'power2.inOut',
      }, 0.15)
      tl.set(logoEl, { x: 0, y: 0, scale: () => calcMorph().sEnd }, 0.64)
      tl.to(brandEl, { opacity: 1, filter: 'blur(0px)', duration: 0.24, ease: 'power2.out' }, 0.68)
      tl.set({}, {}, 1.0)
      ScrollTrigger.refresh()
    }

    void assets.ready.then(() => document.fonts?.ready).then(() => {
      if (alive) requestAnimationFrame(setup)
    })
    const offResize = on('resize', () => { if (alive) setup() })
    const offReady = on('ready', () => {
      if (!alive) return
      ScrollTrigger.refresh()
      gsap.fromTo(
        logoEl,
        { opacity: 0 },
        { opacity: 1, duration: 0.9, ease: 'power3.out', overwrite: 'auto' }
      )
    })

    return () => {
      alive = false
      offResize()
      offReady()
      tl?.scrollTrigger?.kill()
      tl?.kill()
    }
  }, [])

  useEffect(() => {
    const tops = new Float64Array(NAV.length)
    let okTops = false, lastK = -1, lastDock = false
    const measure = () => {
      okTops = false
      lastK = -1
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
    }
    const sys = () => {
      if (!okTops) return
      const lenis = getLenis()
      const y = lenis ? lenis.scroll : window.scrollY, h = store.view.h || window.innerHeight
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
      const wantDock = k > 0.45
      if (wantDock !== lastDock) {
        lastDock = wantDock
        setDockVisible(wantDock)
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
      const pathTarget = PATH_TARGET[location.pathname.replace(/\/$/, '')]
      const hash = decodeURIComponent(location.hash.slice(1))
      const id = hash || pathTarget || ((window as unknown as { __urjaBoot?: { returning?: boolean } }).__urjaBoot?.returning ? 'match-desk' : '')
      if (!OWN.has(id)) return
      const y = sectionY(id)
      if (y !== null) getLenis()?.scrollTo(y, { immediate: true, force: true })
    })
    return () => { document.removeEventListener('click', onClick); offReady() }
  }, [])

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
    const warm = () => { for (const im of tileImgs.current) im?.decode().catch(() => { /* painted on open */ }) }
    if (typeof requestIdleCallback === 'function') {
      const id = requestIdleCallback(warm, { timeout: 2500 })
      return () => cancelIdleCallback(id)
    }
    const id = window.setTimeout(warm, 600)
    return () => clearTimeout(id)
  }, [photos])

  useEffect(() => {
    const d = dlg.current
    if (!d) return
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
  }, [])

  function openMenu() {
    const d = dlg.current, m = menu.current
    if (!d || !m) return
    if (!d.open) d.showModal()
    const lenis = getLenis()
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
  const onClose = () => {
    const m = menu.current
    if (m && m.sp.target !== 0) { if (m.lenisWasRunning) { getLenis()?.start(); m.lenisWasRunning = false } setOpen(false); m.sp.to(0, true) }
  }

  const go = (id: string) => (e: RMouseEvent) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    if (dlg.current?.open) {
      closeMenu(() => focusTargetFor(id)?.focus({ preventScroll: true }))
      travelToId(id, { focus: false })
      return
    }
    travelToId(id)
  }
  const goEra = (n: number) => (e: RMouseEvent) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    closeMenu(() => document.getElementById('wall-slider')?.focus({ preventScroll: true }))
    toChapter(n)
  }
  const handleHomeJump = (target: string) => {
    if (target.startsWith('era:')) toChapter(Number(target.slice(4)))
    else travelToId(target)
  }
  const skipToContent = (e: RMouseEvent) => {
    e.preventDefault()
    const main = document.getElementById('main')
    const first = document.getElementById('wall-slider') ??
      main?.querySelector<HTMLElement>('button:not([tabindex="-1"]), a[href], input, [tabindex="0"]') ?? null
    travelToId('top', { focus: first })
  }

  return (
    <>
      <header className={'hdr' + (open ? ' is-menu' : '')} ref={root}>
        <a className="skip" href="#main" onClick={skipToContent}>Skip to content</a>
        <a className="skip" href="#match-desk" onClick={go('match-desk')}>Skip to the festival</a>
        <div className="hdr__bar">
          <a className="hdr__brand" href="#top" onClick={go('top')} aria-label="URJA 2027 — back to the top">
            <UrjaLogo mode="nav" className="hdr__logo" alt="DAASTAN-E URJA'27" />
          </a>
          <nav className="hdr__nav" ref={nav} aria-label="Main">
            <ul>
              {PAGE_TABS.map((t, i) => (
                <li key={t.label}>
                  <a
                    href={t.href}
                    ref={el => { links.current[i] = el }}
                    aria-current={t.current ? 'page' : undefined}
                    onClick={t.hash ? go(t.hash) : handleRouteClick(t.href)}
                  >
                    {t.label}
                  </a>
                </li>
              ))}
            </ul>
            <span className="hdr__ind" ref={ind} aria-hidden="true" hidden />
          </nav>
          <div className="hdr__actions">
            <button
              type="button"
              className="hdr__spot"
              onClick={() => setSpotOpen(true)}
              aria-label="Open quick finder (Command+K)"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" /><path d="m16 16 4.5 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
              <span className="hdr__spot-t">Search</span>
              <kbd className="hdr__kbd" aria-hidden="true">⌘K</kbd>
            </button>
            <a className="hdr__cta" href="/register" onClick={handleRouteClick('/register')}>
              <span className="roll-lbl"><span>Register</span><span aria-hidden="true">Register</span></span>
            </a>
            <button ref={menuBtn} type="button" className="hdr__menu" aria-haspopup="dialog" aria-expanded={open}
              aria-controls="hdr-menu" onClick={openMenu}>
              <span>Menu</span>
              <span className="hdr__burger" aria-hidden="true"><i /><i /></span>
            </button>
          </div>
        </div>
        <dialog id="hdr-menu" ref={dlg} className="menu" aria-label="Menu" onCancel={onCancel} onClose={onClose} data-lenis-prevent>
          <div className="menu__top" ref={el => { items.current[0] = el }}>
            <span className="hdr__brand" aria-hidden="true">
              <UrjaLogo mode="nav" className="hdr__logo" alt="" />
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
                      <img className="menu__img" src={photos[i]} width={480} height={565} alt="" decoding="async" draggable={false}
                        ref={el => { tileImgs.current[i] = el }}
                        style={{ objectPosition: `${(e.focus[0] * 100).toFixed(1)}% ${(e.focus[1] * 100).toFixed(1)}%` }} />
                    )}
                    <span className="menu__en">0{e.n}</span><span className="menu__name">{e.name}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
          <nav aria-label="Pages">
            <ol className="menu__list">
              {[
                { href: '/events', label: 'Events & Schedule' },
                { href: '/map', label: 'Campus Map' },
                { href: '/gallery', label: 'Gallery' },
                { href: '/faq', label: 'FAQs' },
                { href: '/contact', label: 'Contact' },
                { href: '/register', label: 'Register' },
              ].map((t, i) => (
                <li key={t.label} ref={el => { items.current[i + 2] = el }}>
                  <a href={t.href} onClick={handleRouteClick(t.href, () => closeMenu(null, true))}>
                    <span className="menu__n" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>{t.label}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
          <nav className="menu__subnav" aria-labelledby="menu-onpage">
            <p className="menu__k menu__k--sub" id="menu-onpage" ref={el => { items.current[8] = el }}>On This Page</p>
            <ol className="menu__list menu__list--sub">
              {[
                { href: '#match-desk', label: 'Live Match Desk', hash: 'match-desk' },
                { href: '#campus', label: 'TIET Grounds', hash: 'campus' },
                { href: '#predict', label: 'Predictions & Check-In', hash: 'predict' },
                { href: '#pass', label: 'Fest Pass & Goodies', hash: 'pass' },
              ].map((t, i) => (
                <li key={t.label} ref={el => { items.current[i + 9] = el }}>
                  <a href={t.href} onClick={go(t.hash)}>
                    <span className="menu__n" aria-hidden="true">→</span>{t.label}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
          <p className="menu__note" ref={el => { items.current[13] = el }}>
            URJA 2027 · Thapar Institute, Patiala<br />Fixtures, picks and the pass are sample data · demo
          </p>
        </dialog>
      </header>
      <SpotlightFinder open={spotOpen} onClose={() => setSpotOpen(false)} onHomeJump={handleHomeJump} />
      <ScorebugDock visible={dockVisible} onJump={id => travelToId(id)} />
    </>
  )
}
