// Home-page campus section: interactive TIET Sports Quadrant map + compact Venue Command Switcher
// (Editorial Sport Dropdown + Quick Stepper) paired beside the Active Sport Spotlight Card.
import { handleRouteClick } from '../chrome/routeTransition'
import { useEffect, useMemo, useRef, useState } from 'react'
import { SPORTS, photoMeta, SPORTS_PAGE, sportHref, type Sport } from '../site/data'
import { SectionHead } from './reveal'
import { CampusBlueprint, CAMPUS_VENUES, venueForSport, type VenueId } from './CampusBlueprint'

type ArenaFilter = 'all' | 'outdoor' | 'indoor' | 'madness'
const MADNESS_COUNT = SPORTS.reduce((n, s) => n + s.madness.length, 0)

const OUTDOOR_IDS = new Set(['athletics', 'cricket', 'basketball', 'football', 'volleyball', 'tennis'])
const INDOOR_IDS = new Set(['shooting', 'badminton', 'table-tennis', 'chess', 'powerlifting'])

function CourtBlueprint({ id }: { id: string }) {
  if (id === 'tennis') {
    return (
      <svg className="arena__svg" viewBox="0 0 600 400" aria-hidden="true">
        <rect x="60" y="50" width="480" height="300" fill="none" stroke="currentColor" strokeWidth="2" opacity=".45" />
        <line x1="115" y1="50" x2="115" y2="350" stroke="currentColor" strokeWidth="2" opacity=".45" />
        <line x1="485" y1="50" x2="485" y2="350" stroke="currentColor" strokeWidth="2" opacity=".45" />
        <line x1="115" y1="125" x2="485" y2="125" stroke="currentColor" strokeWidth="2" opacity=".45" />
        <line x1="115" y1="275" x2="485" y2="275" stroke="currentColor" strokeWidth="2" opacity=".45" />
        <line x1="300" y1="36" x2="300" y2="364" stroke="var(--accent)" strokeWidth="3" />
        <line x1="115" y1="200" x2="485" y2="200" stroke="currentColor" strokeWidth="2" opacity=".45" />
        <circle cx="390" cy="162" r="14" fill="var(--accent)" />
      </svg>
    )
  }
  if (id === 'shooting') {
    return (
      <svg className="arena__svg" viewBox="0 0 600 400" aria-hidden="true">
        {[148, 114, 80, 46].map(r => (
          <circle key={r} cx="300" cy="200" r={r} fill="none" stroke="currentColor" strokeWidth="2" opacity=".45" />
        ))}
        <circle cx="300" cy="200" r="16" fill="var(--accent)" />
        <line x1="120" y1="200" x2="480" y2="200" stroke="var(--accent)" strokeWidth="1.5" strokeDasharray="6 6" />
        <line x1="300" y1="30" x2="300" y2="370" stroke="var(--accent)" strokeWidth="1.5" strokeDasharray="6 6" />
      </svg>
    )
  }
  return (
    <svg className="arena__svg" viewBox="0 0 600 400" aria-hidden="true">
      <rect x="85" y="75" width="430" height="250" rx="4" fill="none" stroke="currentColor" strokeWidth="2" opacity=".5" />
      <line x1="85" y1="200" x2="515" y2="200" stroke="currentColor" strokeWidth="1.5" opacity=".45" />
      <line x1="300" y1="60" x2="300" y2="340" stroke="var(--accent)" strokeWidth="3" />
      <circle cx="410" cy="145" r="11" fill="var(--accent)" />
    </svg>
  )
}

export function CampusArena() {
  const [filter, setFilter] = useState<ArenaFilter>('all')
  const [selectedId, setSelectedId] = useState<string>('cricket')
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [hoveredVenue, setHoveredVenue] = useState<VenueId | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const cmdRef = useRef<HTMLDivElement>(null)

  const filteredSports = useMemo(() => {
    if (filter === 'outdoor') return SPORTS.filter(s => OUTDOOR_IDS.has(s.id))
    if (filter === 'indoor') return SPORTS.filter(s => INDOOR_IDS.has(s.id))
    if (filter === 'madness') return SPORTS.filter(s => s.madness.length > 0)
    return SPORTS
  }, [filter])

  const activeIndex = Math.max(0, filteredSports.findIndex(s => s.id === selectedId))
  const active: Sport = filteredSports[activeIndex] ?? filteredSports[0] ?? SPORTS[0]

  useEffect(() => {
    if (!menuOpen) {
      setHoveredId(null)
      return
    }
    const onDown = (e: PointerEvent) => {
      if (!cmdRef.current?.contains(e.target as Node)) setMenuOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])

  const pickFilter = (next: ArenaFilter) => {
    setFilter(next)
    setMenuOpen(false)
    setHoveredId(null)
    setHoveredVenue(null)
    const list =
      next === 'outdoor'
        ? SPORTS.filter(s => OUTDOOR_IDS.has(s.id))
        : next === 'indoor'
          ? SPORTS.filter(s => INDOOR_IDS.has(s.id))
          : next === 'madness'
            ? SPORTS.filter(s => s.madness.length > 0)
            : SPORTS
    if (!list.some(s => s.id === selectedId) && list[0]) setSelectedId(list[0].id)
  }

  const stepSport = (dir: -1 | 1) => {
    if (!filteredSports.length) return
    const nextIdx = (activeIndex + dir + filteredSports.length) % filteredSports.length
    setSelectedId(filteredSports[nextIdx].id)
    setHoveredId(null)
    setHoveredVenue(null)
    setMenuOpen(false)
  }

  return (
    <section id="campus" className="sec sec--campus" aria-labelledby="campus-h">
      <div className="sec__in arena">
        <div className="arena__head">
          <SectionHead
            id="campus-h"
            lines={['Thapar campus', 'grounds']}
            lede={`${SPORTS.length} sports on the Thapar campus, with Mid Match Madness challenges between games.`}
          />
          <div className="arena__stats">
            <div><span className="arena__stat-n">{String(SPORTS.length).padStart(2, '0')}</span><span className="arena__stat-k">Sports</span></div>
            <div><span className="arena__stat-n">{MADNESS_COUNT}</span><span className="arena__stat-k">Challenges</span></div>
            <div><span className="arena__stat-n">TIET</span><span className="arena__stat-k">Patiala</span></div>
          </div>
        </div>

        <div className="arena__pills" role="group" aria-label="Filter campus grounds">
          {([
            ['all', `All sports (${SPORTS.length})`],
            ['outdoor', `Outdoor (${SPORTS.filter(s => OUTDOOR_IDS.has(s.id)).length})`],
            ['indoor', `Indoor & range (${SPORTS.filter(s => INDOOR_IDS.has(s.id)).length})`],
            ['madness', `Mid Match Madness (${MADNESS_COUNT})`],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={'arena__pill' + (filter === key ? ' is-on' : '')}
              aria-pressed={filter === key}
              onClick={() => pickFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="arena__grid">
          <div className="arena__navcol">
            {/* Venue Command Switcher: Editorial Sport Dropdown + Quick Stepper above Campus Map */}
            <div ref={cmdRef} className={'arena-cmd' + (menuOpen ? ' is-open' : '')}>
              <div className="arena-cmd__bar">
                <button
                  type="button"
                  className="arena-select"
                  aria-haspopup="listbox"
                  aria-expanded={menuOpen}
                  aria-controls="arena-sport-listbox"
                  onClick={() => setMenuOpen(o => !o)}
                >
                  <span className="arena-select__dot" aria-hidden="true" />
                  <span className="arena-select__text">
                    <span className="arena-select__name">{active.name}</span>
                    <span className="arena-select__venue">{active.venue}</span>
                  </span>
                  <span className="arena-select__count mono" aria-hidden="true">
                    {String(activeIndex + 1).padStart(2, '0')}/{String(filteredSports.length).padStart(2, '0')}
                  </span>
                  <svg className="arena-select__chev" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M5 7.5l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>

                <div className="arena-step" role="group" aria-label="Cycle sports">
                  <button
                    type="button"
                    className="arena-step__btn"
                    aria-label="Previous sport"
                    onClick={() => stepSport(-1)}
                  >
                    ←
                  </button>
                  <button
                    type="button"
                    className="arena-step__btn"
                    aria-label="Next sport"
                    onClick={() => stepSport(1)}
                  >
                    →
                  </button>
                </div>
              </div>

              {menuOpen && (
                <div
                  id="arena-sport-listbox"
                  className="arena-popover"
                  role="listbox"
                  aria-label="Choose a sport to highlight on the campus map"
                  data-lenis-prevent=""
                  data-lenis-prevent-wheel=""
                  data-lenis-prevent-touch=""
                  onWheel={e => e.stopPropagation()}
                  onTouchMove={e => e.stopPropagation()}
                >
                  {filteredSports.map(s => {
                    const on = s.id === active.id
                    return (
                      <button
                        key={s.id}
                        type="button"
                        role="option"
                        aria-selected={on}
                        className={'arena-opt' + (on ? ' is-on' : '')}
                        onMouseEnter={() => setHoveredId(s.id)}
                        onMouseLeave={() => setHoveredId(prev => (prev === s.id ? null : prev))}
                        onClick={() => {
                          setSelectedId(s.id)
                          setHoveredId(null)
                          setHoveredVenue(null)
                          setMenuOpen(false)
                        }}
                      >
                        <span className="arena-opt__top">
                          <span className="arena-opt__name">{s.name}</span>
                          <span className="arena-opt__time mono">{s.time ?? 'TBA'}</span>
                        </span>
                        <span className="arena-opt__venue">{s.venue}</span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="arena__mapmini">
              <div className="arena__maphead">
                <span className="arena__mapk">{(menuOpen && hoveredId ? SPORTS.find(s => s.id === hoveredId)?.venue : null) ?? active.venue}</span>
                <a className="arena__maplink" href="/map" onClick={handleRouteClick('/map')}>Campus map ↗</a>
              </div>
              <div className="arena__diagram">
                <CampusBlueprint
                  compact
                  categoryFilter={filter === 'outdoor' ? 'outdoor' : filter === 'indoor' ? 'indoor' : 'all'}
                  activeVenue={venueForSport(active.id)}
                  hoveredVenue={hoveredVenue ?? (menuOpen && hoveredId ? venueForSport(hoveredId) : null)}
                  onHoverVenue={setHoveredVenue}
                  onSelectVenue={vId => {
                    const v = CAMPUS_VENUES.find(item => item.id === vId)
                    const matching = v?.sportIds.filter(id => SPORTS.some(s => s.id === id)) ?? []
                    if (matching.length === 0) return
                    const curIdx = matching.indexOf(active.id)
                    const next = curIdx >= 0 ? matching[(curIdx + 1) % matching.length] : (matching.find(id => filteredSports.some(s => s.id === id)) ?? matching[0])
                    if (!filteredSports.some(s => s.id === next)) setFilter('all')
                    setSelectedId(next)
                    setHoveredId(null)
                    setMenuOpen(false)
                  }}
                />
              </div>
            </div>
          </div>

          <article className="arena__card" role="tabpanel" aria-label={`${active.name} venue card`}>
            <div className="arena__media">
              {active.photo !== null ? (() => {
                const m = photoMeta(active.photo)
                return (
                  <img
                    src={m.sm}
                    srcSet={`${m.sm} ${m.smWidth}w, ${m.lg} ${m.width}w`}
                    sizes="(max-width: 767px) 92vw, 640px"
                    width={m.width}
                    height={m.height}
                    alt={active.name}
                    loading="lazy"
                    decoding="async"
                  />
                )
              })() : (
                <div className="arena__blueprint">
                  {active.id !== 'powerlifting' && <CourtBlueprint id={active.id} />}
                  <span className="arena__bp-tag">{active.venue}</span>
                </div>
              )}
            </div>

            <div className="arena__body">
              <div className="arena__meta-row">
                <span className="arena__badge">{active.kind}</span>
                <span className="arena__timing">2027 times TBA</span>
              </div>
              <h3 className="arena__title">{active.name}</h3>
              <p className="arena__blurb">{active.blurb}</p>

              {active.madness.length > 0 && (
                <div className="arena__madness">
                  <span className="arena__mm-k">Mid Match Madness</span>
                  <ul className="arena__mm-list">
                    {active.madness.map(m => (
                      <li key={m.name}>
                        <strong>{m.name}</strong>
                        <span>{m.tagline}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="arena__actions">
                <a className="btn btn--accent" href={sportHref(active.id)} onClick={handleRouteClick(sportHref(active.id))}>
                  <span className="roll-lbl"><span>{active.name} details</span><span aria-hidden="true">{active.name} details</span></span>
                  <span className="btn__arrow" aria-hidden="true">→</span>
                </a>
                <a className="btn btn--ghost" href={SPORTS_PAGE.href} onClick={handleRouteClick(SPORTS_PAGE.href)}>
                  All sports
                </a>
              </div>
            </div>
          </article>
        </div>
      </div>
    </section>
  )
}
