// Shared header for the inner pages: the URJA mark, page tabs with a sliding underline, a Register CTA, a solid bar
// once the page scrolls, and a full-screen menu on phones (Esc and backdrop close it; focus returns to the button).
import { useEffect, useRef, useState } from 'react'
import { NAV, REGISTER } from './data'
import { Account } from './Account'

export function Mark({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true" fill="currentColor">
      <path d="M6 24h5l5-12h-5z" /><path d="M13 27h5l7-21h-5z" /><path d="M20 23h5l5-13h-5z" />
    </svg>
  )
}

export function SiteHeader({ current }: { current: string }) {
  const [solid, setSolid] = useState(false)
  const [open, setOpen] = useState(false)
  const dlg = useRef<HTMLDialogElement>(null)
  const btn = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const on = () => setSolid(window.scrollY > 24)
    on(); window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  useEffect(() => {
    const d = dlg.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <header className={'sh' + (solid ? ' is-solid' : '')}>
      <a className="skip" href="#main">Skip to content</a>
      <div className="sh__bar">
        <a className="sh__brand" href="/" aria-label="URJA 2027 home">
          <Mark className="sh__mark" /><span className="sh__word">URJA</span><span className="sh__year">2027</span>
        </a>
        <nav className="sh__nav" aria-label="Main">
          {NAV.map(p => (
            <a key={p.id} href={p.href} aria-current={p.id === current ? 'page' : undefined}>{p.label}</a>
          ))}
        </nav>
        <Account />
        <a className={'sh__cta' + (current === 'register' ? ' is-on' : '')} href={REGISTER.href}>{REGISTER.label}<span aria-hidden="true">→</span></a>
        <button ref={btn} type="button" className="sh__menu" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
          Menu<span className="sh__burger" aria-hidden="true"><i /><i /></span>
        </button>
      </div>
      <dialog ref={dlg} className="sm" aria-label="Menu" onClose={() => { setOpen(false); btn.current?.focus() }}
        onClick={e => { if (e.target === dlg.current) setOpen(false) }}>
        <div className="sm__top">
          <span className="sh__brand"><Mark className="sh__mark" /><span className="sh__word">URJA</span><span className="sh__year">2027</span></span>
          <button type="button" className="sm__close" onClick={() => setOpen(false)}>Close</button>
        </div>
        <div className="sm__acct"><Account compact /></div>
        <nav className="sm__nav" aria-label="Main">
          {[...NAV, REGISTER].map((p, i) => (
            <a key={p.id} href={p.href} aria-current={p.id === current ? 'page' : undefined} style={{ '--i': i } as React.CSSProperties}>
              <span>0{i + 1}</span>{p.label}
            </a>
          ))}
        </nav>
      </dialog>
    </header>
  )
}
