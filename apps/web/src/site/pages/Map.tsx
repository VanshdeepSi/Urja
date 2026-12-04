// Dedicated /map page: full-screen spatially accurate TIET Patiala architectural blueprint + highlight filter + slide-over drawer.
import { useEffect, useRef, useState } from 'react'
import { ALSO, SPORTS, type Sport } from '../data'
import { CampusBlueprint, CAMPUS_VENUES, type VenueCategory, type VenueId } from '../../sections/CampusBlueprint'
import { handleRouteClick } from '../../chrome/routeTransition'
import './map.css'

export default function MapPage() {
  const [selected, setSelected] = useState<VenueId | null>(null)
  const [hovered, setHovered] = useState<VenueId | null>(null)
  const [filter, setFilter] = useState<VenueCategory>('all')
  const closeRef = useRef<HTMLButtonElement>(null)
  const lastTriggerRef = useRef<HTMLElement | null>(null)

  const venue = selected ? CAMPUS_VENUES.find(v => v.id === selected) ?? null : null
  const venueSports: Sport[] = venue ? SPORTS.filter(s => venue.sportIds.includes(s.id)) : []
  const venueAlso = venue ? ALSO.filter(a => venue.sportIds.includes(a.id)) : []

  const openVenue = (id: VenueId) => {
    lastTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setSelected(id)
  }

  const closeDrawer = () => {
    setSelected(null)
    lastTriggerRef.current?.focus({ preventScroll: true })
  }

  useEffect(() => {
    if (!venue) return
    closeRef.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeDrawer()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [venue])

  return (
    <div className="map-page">
      <div className="map-shell">
        <header className="map-head">
          <div className="map-head__copy">
            <p className="sect__k">TIET Patiala · Architectural Campus Map</p>
            <h1 className="map-head__title">Campus complex grounds</h1>
            <p className="map-head__lede">
              Spatially mapped from Polytechnic Gate to Main Entrance. Hover or select any active sports zone to inspect events, Madness challenges, and start timings.
            </p>
          </div>
          <div className="map-filters" role="group" aria-label="Highlight campus venues">
            <span className="map-filters__k">Highlight:</span>
            {([
              ['all', 'All Venues'],
              ['outdoor', 'Outdoor'],
              ['indoor', 'Indoor'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={'map-filter' + (filter === key ? ' is-on' : '')}
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </header>

        <div className="map-chips" role="group" aria-label="Select TIET sports venue">
          {CAMPUS_VENUES.map(v => {
            const dimmed = filter !== 'all' && filter !== v.category
            return (
              <button
                key={v.id}
                type="button"
                className={'map-chip' + (selected === v.id ? ' is-on' : '') + (dimmed ? ' is-dim' : '')}
                aria-pressed={selected === v.id}
                onMouseEnter={() => setHovered(v.id)}
                onMouseLeave={() => setHovered(prev => (prev === v.id ? null : prev))}
                onClick={() => openVenue(v.id)}
              >
                <span>{v.code}</span>
                <strong>{v.name}</strong>
              </button>
            )
          })}
        </div>

        <div className="map-board">
          <CampusBlueprint
            activeVenue={selected}
            hoveredVenue={hovered}
            categoryFilter={filter}
            onHoverVenue={setHovered}
            onSelectVenue={openVenue}
          />
        </div>
      </div>

      {venue && (
        <>
          <button type="button" className="map-drawer-backdrop" onClick={closeDrawer} aria-label="Close venue drawer" />
          <aside className="map-drawer" role="dialog" aria-modal="true" aria-labelledby="map-drawer-title">
            <div className="map-drawer__top">
              <div>
                <p className="map-drawer__code">{venue.code} · {venue.dims}</p>
                <h2 id="map-drawer-title" className="map-drawer__title">{venue.name}</h2>
                <p className="map-drawer__sub">{venue.sector} · URJA ’26 Timings (2027 TBA)</p>
              </div>
              <button ref={closeRef} type="button" className="map-drawer__close" onClick={closeDrawer} aria-label="Close venue drawer">
                Close ✕
              </button>
            </div>

            <div className="map-drawer__list">
              {venueSports.map(s => (
                <article key={s.id} className="map-drawer__sport">
                  <div className="map-drawer__shead">
                    <strong>{s.name}</strong>
                    <span>{s.time} · {s.kind}</span>
                  </div>
                  <p>{s.blurb}</p>
                  {s.madness.length > 0 && (
                    <div className="map-drawer__mm">
                      <span className="map-drawer__mmk">Mid Match Madness</span>
                      <ul>
                        {s.madness.map(m => (
                          <li key={m.name}>
                            <strong>{m.name}</strong>
                            <em>{m.tagline}</em>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div className="map-drawer__acts">
                    <a
                      className="btn btn--accent"
                      href={`/register?sport=${encodeURIComponent(s.id)}`}
                      onClick={handleRouteClick(`/register?sport=${encodeURIComponent(s.id)}`)}
                    >
                      Register {s.name} →
                    </a>
                    <a
                      className="btn btn--ghost"
                      href={`/events?q=${encodeURIComponent(s.id)}`}
                      onClick={handleRouteClick(`/events?q=${encodeURIComponent(s.id)}`)}
                    >
                      {s.name} Fixtures
                    </a>
                  </div>
                </article>
              ))}
              {venueAlso.map(item => (
                <article key={item.id} className="map-drawer__sport">
                  <div className="map-drawer__shead">
                    <strong>{item.name}</strong>
                    <span>OAT / COS Central Hub</span>
                  </div>
                  <p>{item.blurb}</p>
                  <div className="map-drawer__acts">
                    <a className="btn btn--ghost" href="/events" onClick={handleRouteClick('/events')}>
                      Full Schedule &amp; Madness →
                    </a>
                  </div>
                </article>
              ))}
            </div>
          </aside>
        </>
      )}
    </div>
  )
}
