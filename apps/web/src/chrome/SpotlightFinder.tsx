// Shared ⌘K Fest Spotlight (works on both Home and inner pages) + Expandable Live Campus Scorebug & Torch Roar Dock.
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { ERAS, LIVE } from '../core/content'
import { SPORTS, ALSO } from '../site/data'
import './chrome-widgets.css'

export interface SpotlightItem {
  id: string
  group: 'Hubs' | 'Eras' | 'Sports & Madness' | 'Pages'
  title: string
  meta: string
  href: string
  action?: () => void
}

export function buildSpotlightItems(onHomeJump?: (target: string) => void): SpotlightItem[] {
  const jump = (hash: string, fallbackPath: string): { href: string; action?: () => void } => {
    if (onHomeJump) return { href: '#' + hash, action: () => onHomeJump(hash) }
    return { href: fallbackPath }
  }

  const hubs: SpotlightItem[] = [
    { id: 'hub-live', group: 'Hubs', title: 'Live Match Desk & Kabaddi Feed', meta: 'Sample · Raiders 21–18 Bulls · Today fixtures', ...jump('match-desk', '/live') },
    { id: 'hub-predict', group: 'Hubs', title: 'Predictions & Venue Check-In', meta: 'Back winner (+10), margin (+15), venue check-in (+5)', ...jump('predict', '/predictions') },
    { id: 'hub-pass', group: 'Hubs', title: 'Fest Pass & Stamp Goodies', meta: 'Collect all 4 era stamps · Download pass PNG', ...jump('pass', '/goodies') },
    { id: 'hub-campus', group: 'Hubs', title: 'TIET Patiala Campus Arena', meta: 'Interactive campus grounds, courts & venues', ...jump('campus', '/campus') },
    { id: 'hub-record', group: 'Hubs', title: 'On the Record · Indian Olympic History', meta: '1928–2024 verified milestones', ...jump('record', '/#record') },
    { id: 'hub-relive', group: 'Hubs', title: 'Memories of URJA ’26 Gallery', meta: '23 campus frames · Lightbox viewer', ...jump('relive', '/#relive') },
  ]

  const eras: SpotlightItem[] = ERAS.map(e => ({
    id: `era-${e.id}`,
    group: 'Eras',
    title: `${e.name} — ${e.subtitle}`,
    meta: `${e.sports.join(' · ')}`,
    ...(onHomeJump ? { href: `#${e.id}`, action: () => onHomeJump(`era:${e.n}`) } : { href: `/#${e.id}` }),
  }))

  const sports: SpotlightItem[] = [
    ...SPORTS.map(s => ({
      id: `sport-${s.id}`,
      group: 'Sports & Madness' as const,
      title: s.name,
      meta: `${s.venue} · ${s.time} (URJA ’26)${s.madness.length ? ' · ' + s.madness.map(m => m.name).join(', ') : ''}`,
      href: `/register?sport=${encodeURIComponent(s.id)}`,
    })),
    ...ALSO.map(a => ({
      id: `also-${a.id}`,
      group: 'Sports & Madness' as const,
      title: a.name,
      meta: a.blurb,
      href: '/events',
    })),
  ]

  const pages: SpotlightItem[] = [
    { id: 'pg-events', group: 'Pages', title: 'Events & Day Schedule', meta: 'All 9 sports, full timeline & Mid Match Madness', href: '/events' },
    { id: 'pg-map', group: 'Pages', title: 'Campus Map · Architectural Blueprint', meta: 'Interactive TIET Patiala venue map & drawers', href: '/map' },
    { id: 'pg-register', group: 'Pages', title: 'Register Your Interest', meta: '4-step TIET & guest pass builder', href: '/register' },
    { id: 'pg-gallery', group: 'Pages', title: 'Photo Archive', meta: 'Filterable URJA ’26 justified gallery', href: '/gallery' },
    { id: 'pg-team', group: 'Pages', title: 'Organising Crew', meta: '39 TIET coordinators across 5 teams', href: '/team' },
    { id: 'pg-faq', group: 'Pages', title: 'FAQs & Participant Guide', meta: 'Eligibility, travel, stay & rules', href: '/faq' },
    { id: 'pg-contact', group: 'Pages', title: 'Contact & Directions', meta: 'Thapar Institute, Patiala · Write to URJA', href: '/contact' },
  ]

  return [...hubs, ...sports, ...eras, ...pages]
}

export function SpotlightFinder({
  open,
  onClose,
  onHomeJump,
}: {
  open: boolean
  onClose: () => void
  onHomeJump?: (target: string) => void
}) {
  const dlg = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [cursor, setCursor] = useState(0)
  const inputId = useId()

  const items = useMemo(() => buildSpotlightItems(onHomeJump), [onHomeJump])
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return items.slice(0, 14)
    return items.filter(it => (it.title + ' ' + it.meta + ' ' + it.group).toLowerCase().includes(q)).slice(0, 14)
  }, [items, query])

  useEffect(() => {
    const d = dlg.current
    if (!d) return
    if (open) {
      setQuery('')
      setCursor(0)
      if (!d.open) d.showModal()
      requestAnimationFrame(() => input.current?.focus())
    } else if (d.open) {
      d.close()
    }
  }, [open])

  const selectItem = (it: SpotlightItem) => {
    onClose()
    if (it.action) {
      it.action()
      return
    }
    window.location.assign(it.href)
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      onClose()
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      setCursor(c => (filtered.length ? (c + 1) % filtered.length : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setCursor(c => (filtered.length ? (c - 1 + filtered.length) % filtered.length : 0))
    } else if (e.key === 'Enter' && filtered[cursor]) {
      e.preventDefault()
      selectItem(filtered[cursor])
    }
  }

  return (
    <dialog
      ref={dlg}
      className="spot"
      aria-label="URJA Spotlight quick finder"
      onCancel={e => { e.preventDefault(); onClose() }}
      onClick={e => { if (e.target === dlg.current) onClose() }}
      data-lenis-prevent=""
    >
      <div className="spot__box" onKeyDown={onKeyDown}>
        <div className="spot__bar">
          <label htmlFor={inputId} className="sr-only">Search sports, venues, live hub, or pages</label>
          <svg className="spot__ico" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="m16 16 4.5 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <input
            id={inputId}
            ref={input}
            type="search"
            aria-label="Search sports, venues, live hub, or pages"
            className="spot__input"
            value={query}
            onChange={e => { setQuery(e.target.value); setCursor(0) }}
            placeholder="Jump to cricket, schedule, live score, check-in, pass…"
            autoComplete="off"
            spellCheck={false}
          />
          <button type="button" className="spot__esc" onClick={onClose} aria-label="Close quick finder">
            Esc
          </button>
        </div>

        <ul className="spot__list" role="listbox" aria-label="Matching destinations">
          {filtered.map((it, idx) => (
            <li key={it.id} role="option" aria-selected={idx === cursor}>
              <button
                type="button"
                className={'spot__item' + (idx === cursor ? ' is-cur' : '')}
                onMouseEnter={() => setCursor(idx)}
                onClick={() => selectItem(it)}
              >
                <span className="spot__grp">{it.group}</span>
                <span className="spot__main">
                  <span className="spot__title">{it.title}</span>
                  <span className="spot__meta">{it.meta}</span>
                </span>
                <span className="spot__go" aria-hidden="true">→</span>
              </button>
            </li>
          ))}
          {filtered.length === 0 && (
            <li className="spot__empty">
              No festival match for “{query}”. Try “cricket”, “schedule”, “pass”, or “check-in”.
            </li>
          )}
        </ul>

        <div className="spot__foot">
          <span><kbd>↑</kbd><kbd>↓</kbd> Navigate</span>
          <span><kbd>↵</kbd> Open</span>
          <span><kbd>⌘K</kbd> / <kbd>Ctrl+K</kbd> Toggle</span>
        </div>
      </div>
    </dialog>
  )
}

const ROAR_KEY = 'urja27.campus.roar'

export function ScorebugDock({
  visible,
  onJump,
}: {
  visible: boolean
  onJump: (id: string) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const [roars, setRoars] = useState<number>(() => {
    try { return Number(localStorage.getItem(ROAR_KEY) || '0') || 0 } catch { return 0 }
  })
  const [sparking, setSparking] = useState(false)

  const ignite = () => {
    setRoars(r => {
      const next = r + 1
      try { localStorage.setItem(ROAR_KEY, String(next)) } catch { /* private mode */ }
      return next
    })
    setSparking(true)
    window.setTimeout(() => setSparking(false), 380)
  }

  if (!visible) return null

  const links = [
    { id: 'match-desk', label: 'Match desk', c: 'clay' },
    { id: 'predict', label: 'Pick & check in', c: 'indigo' },
    { id: 'pass', label: 'Fest pass', c: 'blue' },
    { id: 'campus', label: 'Grounds', c: 'gold' },
  ] as const

  return (
    <aside className={'dock' + (expanded ? ' is-open' : '')} aria-label="Live scores">
      {expanded && (
        <div className="dock__panel" id="dock-panel">
          <div className="dock__top">
            <span className="dock__tag"><span className="dock__live">Live</span> Kabaddi · sample</span>
            <button type="button" className="dock__min" onClick={() => setExpanded(false)} aria-label="Close live scores">
              <span aria-hidden="true">×</span>
            </button>
          </div>
          <div className="dock__score" aria-label={`${LIVE.home} ${LIVE.score[0]}, ${LIVE.away} ${LIVE.score[1]}`}>
            <span className="dock__team">{LIVE.home}</span>
            <span className="dock__nums" aria-hidden="true">{LIVE.score[0]}<i>–</i>{LIVE.score[1]}</span>
            <span className="dock__team dock__team--away">{LIVE.away}</span>
          </div>
          <p className="dock__venue">{LIVE.venue} · Thapar Institute</p>
          <div className="dock__links">
            {links.map(l => (
              <button key={l.id} type="button" className={'dock__act dock__act--' + l.c}
                onClick={() => { setExpanded(false); onJump(l.id) }}>
                {l.label}<span className="dock__act-go" aria-hidden="true">→</span>
              </button>
            ))}
          </div>
          <div className="dock__torch">
            <button type="button" className={'dock__roar' + (sparking ? ' is-spark' : '')} onClick={ignite}>
              Ignite the torch
            </button>
            <span className="dock__count">{roars} {roars === 1 ? 'spark' : 'sparks'} on this device</span>
          </div>
        </div>
      )}

      <button
        type="button"
        className="dock__pill"
        aria-expanded={expanded}
        aria-controls="dock-panel"
        onClick={() => setExpanded(e => !e)}
      >
        <span className="dock__live">Live</span>
        <span className="dock__pill-txt">
          <span className="dock__pill-team">{LIVE.home}</span> <b>{LIVE.score[0]}<i>–</i>{LIVE.score[1]}</b> <span className="dock__pill-team">{LIVE.away}</span>
        </span>
        <span className="dock__pill-act" aria-hidden="true">{expanded ? '×' : '↑'}</span>
      </button>
    </aside>
  )
}
