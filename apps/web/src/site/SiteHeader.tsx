// Shared header for inner pages (/events, /gallery, /team, /faq, /contact, /register, /privacy):
// Approved Concept 1 URJA logo, unified page-level navigation matching Home,
// ⌘K Spotlight quick finder, Google Account control, and solid accent Register CTA.
import { useEffect, useRef, useState } from 'react'
import { NAV, REGISTER } from './data'
import { Account } from './Account'
import { UrjaLogo } from '../chrome/UrjaLogo'
import { SpotlightFinder } from '../chrome/SpotlightFinder'
import { handleRouteClick } from '../chrome/routeTransition'

export function Mark({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true" fill="currentColor">
      <path d="M6 24h5l5-12h-5z" /><path d="M13 27h5l7-21h-5z" /><path d="M20 23h5l5-13h-5z" />
    </svg>
  )
}

const INNER_TABS: readonly { id: string; href: string; label: string }[] = NAV

export function SiteHeader({ current }: { current: string }) {
  const [solid, setSolid] = useState(false)
  const [open, setOpen] = useState(false)
  const [spotOpen, setSpotOpen] = useState(false)
  const dlg = useRef<HTMLDialogElement>(null)
  const btn = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const on = () => setSolid(window.scrollY > 24)
    on(); window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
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
    const d = dlg.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  return (
    <>
      <header className={'sh' + (solid ? ' is-solid' : '')}>
        <a className="skip" href="#main">Skip to content</a>
        <div className="sh__bar">
          <a className="sh__brand" href="/" onClick={handleRouteClick('/')} aria-label="URJA 2027 home">
            <UrjaLogo mode="nav" className="sh__logo" alt="URJA" />
            <span className="sh__year">2027</span>
          </a>
          <nav className="sh__nav" aria-label="Main">
            {INNER_TABS.map(p => (
              <a key={p.id} href={p.href} onClick={handleRouteClick(p.href)} aria-current={p.id === current ? 'page' : undefined}>{p.label}</a>
            ))}
          </nav>
          <div className="sh__right">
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
            <Account />
            <a className={'sh__cta' + (current === 'register' ? ' is-on' : '')} href={REGISTER.href} onClick={handleRouteClick(REGISTER.href)}>
              <span className="roll-lbl"><span>{REGISTER.label}</span><span aria-hidden="true">{REGISTER.label}</span></span>
            </a>
            <button ref={btn} type="button" className="sh__menu" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
              Menu<span className="sh__burger" aria-hidden="true"><i /><i /></span>
            </button>
          </div>
        </div>
        <dialog ref={dlg} className="sm" aria-label="Menu" onClose={() => { setOpen(false); btn.current?.focus() }}
          onClick={e => { if (e.target === dlg.current) setOpen(false) }}>
          <div className="sm__top">
            <span className="sh__brand"><UrjaLogo mode="nav" className="sh__logo" alt="" /><span className="sh__year">2027</span></span>
            <button type="button" className="sm__close" onClick={() => setOpen(false)}>Close</button>
          </div>
          <div className="sm__acct"><Account compact /></div>
          <nav className="sm__nav" aria-label="Main">
            {[
              ...NAV,
              { id: 'live', href: '/live', label: 'Live Match Desk' },
              { id: 'predictions', href: '/predictions', label: 'Predictions' },
              { id: 'goodies', href: '/goodies', label: 'Fest Pass' },
              REGISTER,
            ].map((p, i) => (
              <a key={p.id} href={p.href} onClick={handleRouteClick(p.href, () => setOpen(false))} aria-current={p.id === current ? 'page' : undefined} style={{ '--i': i } as React.CSSProperties}>
                <span>{String(i + 1).padStart(2, '0')}</span>{p.label}
              </a>
            ))}
          </nav>
        </dialog>
      </header>
      <SpotlightFinder open={spotOpen} onClose={() => setSpotOpen(false)} />
    </>
  )
}
