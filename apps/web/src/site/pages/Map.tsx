// The two map scales share venue IDs and a single set of sport assignments.
import { handleRouteClick } from '../../chrome/routeTransition'
import { useEffect, useRef, useState } from 'react'
import { ALSO, SPORTS, sportHref, type Sport } from '../data'
import { CampusBlueprint, CAMPUS_VENUES, type VenueCategory, type VenueId } from '../../sections/CampusBlueprint'
import './map.css'

export default function MapPage() {
  const [selected, setSelected] = useState<VenueId | null>(null)
  const [hovered, setHovered] = useState<VenueId | null>(null)
  const [filter, setFilter] = useState<VenueCategory>('all')
  const [compact, setCompact] = useState(true)
  const dialog = useRef<HTMLDialogElement>(null)

  const venue = selected ? CAMPUS_VENUES.find(v => v.id === selected) ?? null : null
  const venueSports: Sport[] = venue ? SPORTS.filter(s => venue.sportIds.includes(s.id)) : []
  const venueAlso = venue ? ALSO.filter(a => venue.sportIds.includes(a.id)) : []

  const openVenue = (id: VenueId) => {
    setSelected(id)
  }

  useEffect(() => {
    if (venue) dialog.current?.showModal()
  }, [venue])

  return (
    <div className="map-page">
      <div className="map-shell">
        <header className="map-head">
          <div className="map-head__copy">
            <h1 className="map-head__title">Campus map</h1>
            <p className="map-head__lede">
              Pick a venue for sports and challenges. Times are from URJA ’26 until the 2027 schedule is announced.
            </p>
          </div>
          <div className="map-filters" role="group" aria-label="Highlight campus venues">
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
                onClick={() => { setHovered(null); setFilter(key) }}
              >
                {label}
              </button>
            ))}
          </div>
        </header>

        <div className="map-chips" role="group" aria-label="Select TIET sports venue">
          {CAMPUS_VENUES.filter(v => filter === 'all' || filter === v.category).map(v => {
            return (
              <button
                key={v.id}
                type="button"
                className={'map-chip' + (selected === v.id || hovered === v.id ? ' is-on' : '')}
                aria-haspopup="dialog"
                onFocus={() => setHovered(v.id)}
                onBlur={() => setHovered(null)}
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
          <div className="map-scales" role="group" aria-label="Map view">
            <button type="button" aria-pressed={compact} onClick={() => setCompact(true)}>Sports grounds</button>
            <button type="button" aria-pressed={!compact} onClick={() => setCompact(false)}>Full campus</button>
          </div>
          <CampusBlueprint
            compact={compact}
            activeVenue={selected}
            hoveredVenue={hovered}
            categoryFilter={filter}
            onHoverVenue={setHovered}
            onSelectVenue={openVenue}
          />
        </div>
      </div>

      {venue && (
          <dialog ref={dialog} className="map-drawer" aria-labelledby="map-drawer-title"
            onClose={() => setSelected(null)}
            onClick={e => {
              if (e.target !== e.currentTarget) return
              const bounds = e.currentTarget.getBoundingClientRect()
              if (e.clientX < bounds.left || e.clientY < bounds.top) e.currentTarget.close()
            }}>
            <div className="map-drawer__top">
              <div>
                <p className="map-drawer__code">{venue.code} · {venue.dims}</p>
                <h2 id="map-drawer-title" className="map-drawer__title">{venue.name}</h2>
                <p className="map-drawer__sub">{venue.sector} · URJA ’26 Timings (2027 TBA)</p>
              </div>
              <button type="button" className="map-drawer__close" onClick={() => dialog.current?.close()} aria-label="Close venue drawer">
                Close ✕
              </button>
            </div>

            <div className="map-drawer__list">
              {venueSports.map(s => (
                <article key={s.id} className="map-drawer__sport">
                  <div className="map-drawer__shead">
                    <strong>{s.name}</strong>
                    <span>{[s.time, s.kind].filter(Boolean).join(' · ')}</span>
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
                      href={sportHref(s.id)}
                      onClick={handleRouteClick(sportHref(s.id))}
                    >
                      {s.name} details →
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
                    <a className="btn btn--accent" href="/sports" onClick={handleRouteClick('/sports')}>
                      All sports →
                    </a>
                  </div>
                </article>
              ))}
            </div>
          </dialog>
      )}
    </div>
  )
}
