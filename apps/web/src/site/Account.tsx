// Header account control: Google's sign-in button when signed out; the user's initial + first name when signed in,
// with a small menu (email, sign out). Keyboard: the chip is a button; Esc closes the menu.
import { useEffect, useRef, useState } from 'react'
import { getSession, onSession, renderSignIn, signOut, type Session } from './auth'

export function Account({ compact = false }: { compact?: boolean }) {
  const [s, setS] = useState<Session | null>(getSession)
  const [open, setOpen] = useState(false)
  const slot = useRef<HTMLDivElement>(null)
  useEffect(() => onSession(setS), [])
  useEffect(() => { if (!s && slot.current) renderSignIn(slot.current).catch(() => { if (slot.current) slot.current.textContent = '' }) }, [s])
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    const c = (e: MouseEvent) => { if (!(e.target as Element).closest('.acct')) setOpen(false) }
    addEventListener('keydown', k); addEventListener('click', c)
    return () => { removeEventListener('keydown', k); removeEventListener('click', c) }
  }, [open])
  if (!s) return <div className={'acct acct--out' + (compact ? ' is-compact' : '')} ref={slot} aria-label="Sign in with Google" />
  const first = s.user.name.split(' ')[0]
  return (
    <div className={'acct' + (compact ? ' is-compact' : '')}>
      <button type="button" className="acct__chip" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)}>
        {s.user.avatarUrl ? <img src={s.user.avatarUrl} width={30} height={30} alt="" referrerPolicy="no-referrer" /> : <span className="acct__init">{first[0]}</span>}
        <span className="acct__name">{first}</span>
      </button>
      {open && (
        <div className="acct__menu" role="menu">
          <p className="acct__who">{s.user.name}<br /><span>{s.user.email}</span>{s.user.isThapar && <em>Thapar student</em>}</p>
          <a role="menuitem" href="/register">My registration</a>
          <button role="menuitem" type="button" onClick={() => { signOut(); setOpen(false) }}>Sign out</button>
        </div>
      )}
    </div>
  )
}
