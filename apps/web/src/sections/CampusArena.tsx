// TIET Campus Arena Explorer — Saturnalia-inspired Thapar Institute flagship showcase on the landing page.
// Uses only verified campus venues, URJA '26 start times, Mid Match Madness challenges, and gallery photos from site/data.ts.
import { useMemo, useState } from 'react'
import { SPORTS, ALSO, photo, type Sport } from '../site/data'
import { handleRouteClick } from '../chrome/routeTransition'
import { SectionHead } from './Record'
import { CampusBlueprint, CAMPUS_VENUES, venueForSport, type VenueId } from './CampusBlueprint'

type ArenaFilter = 'all' | 'outdoor' | 'indoor' | 'madness'

const OUTDOOR_IDS = new Set(['athletics', 'cricket', 'basketball', 'football', 'volleyball', 'tennis'])
const INDOOR_IDS = new Set(['shooting', 'badminton', 'table-tennis'])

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
  const [selectedId, setSelectedId] = useState<string>(SPORTS[1].id)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [hoveredVenue, setHoveredVenue] = useState<VenueId | null>(null)

  const filteredSports = useMemo(() => {
    if (filter === 'outdoor') return SPORTS.filter(s => OUTDOOR_IDS.has(s.id))
    if (filter === 'indoor') return SPORTS.filter(s => INDOOR_IDS.has(s.id))
    if (filter === 'madness') return SPORTS.filter(s => s.madness.length > 0)
    return SPORTS
  }, [filter])

  const active: Sport = filteredSports.find(s => s.id === selectedId) ?? filteredSports[0] ?? SPORTS[0]

  const pickFilter = (next: ArenaFilter) => {
    setFilter(next)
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

  return (
    <section id="campus" className="sec sec--campus" aria-labelledby="campus-h">
      <div className="sec__in arena">
        <div className="arena__head">
          <SectionHead
            id="campus-h"
            lines={['Thapar campus', 'grounds']}
            lede="Nine inter-institute sports from 7:00 AM synthetic track heats to floodlit Patiala nights, plus Mid Match Madness between games."
          />
          <div className="arena__stats" aria-label="Festival format overview">
            <div><span className="arena__stat-n">09</span><span className="arena__stat-k">Sports</span></div>
            <div><span className="arena__stat-n">11</span><span className="arena__stat-k">Madness challenges</span></div>
            <div><span className="arena__stat-n">TIET</span><span className="arena__stat-k">Patiala, Punjab</span></div>
          </div>
        </div>

        {/* Saturnalia-inspired TIET festival culture & filter bar */}
        <div className="arena__pillars" aria-label="Thapar sports complex highlights">
          <div className="arena__pillar">
            <span className="arena__pillar-k">Track &amp; Turf</span>
            <strong>Synthetic Track (Athletics &amp; Football)</strong>
          </div>
          <div className="arena__pillar">
            <span className="arena__pillar-k">Cricket &amp; Tennis</span>
            <strong>Cricket Field, Fete Area &amp; Tennis</strong>
          </div>
          <div className="arena__pillar">
            <span className="arena__pillar-k">Complex &amp; COS</span>
            <strong>Hoops, Volleyball, Hall &amp; OAT / COS</strong>
          </div>
          <div className="arena__pillar">
            <span className="arena__pillar-k">After the Whistle</span>
            <strong>{ALSO.map(a => a.name).join(' · ')}</strong>
          </div>
        </div>

        <div className="arena__pills" role="group" aria-label="Filter campus grounds">
          {([
            ['all', `All sports (${SPORTS.length})`],
            ['outdoor', 'Outdoor grounds (6)'],
            ['indoor', 'Indoor & range (3)'],
            ['madness', '8 Sports · 11 Challenges'],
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
            <div className="arena__mapmini">
              <div className="arena__maphead">
                <span className="arena__mapk">Complex blueprint · {hoveredId ? SPORTS.find(s => s.id === hoveredId)?.venue : active.venue}</span>
                <a className="arena__maplink" href="/map" onClick={handleRouteClick('/map')}>Open Full Campus Map →</a>
              </div>
              <CampusBlueprint
                compact
                categoryFilter={filter === 'outdoor' ? 'outdoor' : filter === 'indoor' ? 'indoor' : 'all'}
                activeVenue={venueForSport(active.id)}
                hoveredVenue={hoveredVenue ?? (hoveredId ? venueForSport(hoveredId) : null)}
                onHoverVenue={setHoveredVenue}
                onSelectVenue={vId => {
                  const v = CAMPUS_VENUES.find(item => item.id === vId)
                  const matching = v?.sportIds.filter(id => SPORTS.some(s => s.id === id)) ?? []
                  if (matching.length === 0) return
                  const curIdx = matching.indexOf(active.id)
                  const next = curIdx >= 0 ? matching[(curIdx + 1) % matching.length] : (matching.find(id => filteredSports.some(s => s.id === id)) ?? matching[0])
                  if (!filteredSports.some(s => s.id === next)) setFilter('all')
                  setSelectedId(next)
                }}
              />
            </div>

            <div className="arena__list" role="tablist" aria-label="Thapar Institute sports grounds">
              {filteredSports.map((s, idx) => {
                const on = s.id === active.id
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    className={'arena__tab' + (on ? ' is-on' : '')}
                    onClick={() => setSelectedId(s.id)}
                    onMouseEnter={() => setHoveredId(s.id)}
                    onMouseLeave={() => setHoveredId(prev => (prev === s.id ? null : prev))}
                  >
                    <span className="arena__idx">{String(idx + 1).padStart(2, '0')}</span>
                    <span className="arena__tab-main">
                      <span className="arena__tab-name">{s.name}</span>
                      <span className="arena__tab-venue">{s.venue}</span>
                    </span>
                    <span className="arena__tab-time">{s.time}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <article className="arena__card" role="tabpanel" aria-label={`${active.name} venue card`}>
            <div className="arena__media">
              {active.photo !== null ? (
                <img
                  src={photo(active.photo, 'sm')}
                  srcSet={`${photo(active.photo, 'sm')} 400w, ${photo(active.photo, 'lg')} 1600w`}
                  sizes="(max-width: 767px) 92vw, 640px"
                  width={1600}
                  height={1067}
                  alt={`${active.name} at Thapar Institute`}
                  loading="lazy"
                  decoding="async"
                />
              ) : (
                <div className="arena__blueprint">
                  <CourtBlueprint id={active.id} />
                  <span className="arena__bp-tag">Schematic · {active.venue}</span>
                </div>
              )}
            </div>

            <div className="arena__body">
              <div className="arena__meta-row">
                <span className="arena__badge">{active.kind} · TIET Patiala</span>
                <span className="arena__timing">URJA ’26 start · {active.time} · 2027 TBA</span>
              </div>
              <h3 className="arena__title">{active.name}</h3>
              <p className="arena__blurb">{active.blurb}</p>

              {active.madness.length > 0 && (
                <div className="arena__madness">
                  <span className="arena__mm-k">Mid Match Madness · Courtside Challenge</span>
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
                <a className="btn btn--accent" href={`/register?sport=${encodeURIComponent(active.id)}`} onClick={handleRouteClick(`/register?sport=${encodeURIComponent(active.id)}`)}>
                  <span className="roll-lbl"><span>Register {active.name}</span><span aria-hidden="true">Register {active.name}</span></span>
                  <span className="btn__arrow" aria-hidden="true">→</span>
                </a>
                <a className="btn btn--ghost" href="/events" onClick={handleRouteClick('/events')}>
                  All events &amp; schedule
                </a>
              </div>
            </div>
          </article>
        </div>
      </div>
    </section>
  )
}
