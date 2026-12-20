import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { LIVE } from '../../core/content'
import { API_BASE } from '../apiBase'
import { copyText } from '../clipboard'
import { photo, SPORTS } from '../data'
import { ScorecardBoard } from '../../sections/ScorecardBoard'
import { MatchStream, streamSource, type StreamSource } from './MatchStream'
import './live-hub.css'

type Category = 'live' | 'scheduled' | 'final'
type Fixture = {
  id: string
  sportId: string
  stage: string
  venue: string
  startsAt: string
  status: Category | 'cancelled'
  home: string | null
  away: string | null
  homeScore: number
  awayScore: number
  streamUrl: string | null
  updatedAt: string
}
type SportName = { id: string; name: string }
type ScoreEvent = { id: number; side: 'home' | 'away' | null; delta: number; label: string | null; at: string }

const CATEGORIES: { id: Category; label: string; empty: string }[] = [
  { id: 'live', label: 'Live', empty: 'No matches are live right now.' },
  { id: 'scheduled', label: 'Upcoming', empty: 'No upcoming fixtures have been published.' },
  { id: 'final', label: 'Results', empty: 'No results have been published.' },
]
const POLL_MS = 10_000
const STREAMS_PER_BATCH = 6
const displayDate = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })
const displayTime = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })
const hasScore = (match: Fixture) => (match.status === 'live' || match.status === 'final') && Boolean(match.home && match.away)
const matchTitle = (match: Fixture, sport: string) => match.home && match.away ? `${match.home} vs ${match.away}` : `${sport} · ${match.stage}`
const statusLabel = { live: 'Live', scheduled: 'Upcoming', final: 'Final', cancelled: 'Cancelled' }
const readMatchId = () => new URLSearchParams(location.search).get('match') || null
const matchHref = (id: string) => `/live?match=${encodeURIComponent(id)}`

function previewPhoto(match: Fixture) {
  if (match.sportId === 'kabaddi') return LIVE.poster
  const gallery = match.sportId === 'football' && match.status === 'scheduled' ? 10
    : SPORTS.find(s => s.id === match.sportId)?.photo
  return gallery ? photo(gallery, 'sm') : null
}

function streamPriority(match: Fixture, source: StreamSource | null) {
  if (match.status === 'live') return source ? 0 : 1
  return source ? 2 : 3
}

function StreamCard({ match, sport, source, selected, onScorecard }: {
  match: Fixture
  sport: string
  source: StreamSource | null
  selected: boolean
  onScorecard: (event: MouseEvent<HTMLAnchorElement>) => void
}) {
  const [open, setOpen] = useState(false)
  const watch = useRef<HTMLButtonElement>(null)
  const player = useRef<HTMLDivElement>(null)
  const title = matchTitle(match, sport)
  const poster = previewPhoto(match)
  const inline = source && source.player !== 'external' ? source : null
  const watching = Boolean(inline && open)
  const watchLabel = match.status === 'final' ? 'Watch replay' : 'Watch stream'
  const artwork = (
    <>
      {poster && <img src={poster} alt="" loading="lazy" decoding="async" />}
      {source && <span className="lh-preview__play"><span aria-hidden="true">▶</span> {watchLabel}</span>}
      {!poster && !source && <span className="lh-preview__unavailable">Stream unavailable</span>}
    </>
  )
  const toggle = (active: boolean) => {
    setOpen(active)
    requestAnimationFrame(() => (active ? player.current : watch.current)?.focus({ preventScroll: true }))
  }

  return (
    <article className="lh-tile">
      {inline && watching ? (
        <div ref={player} tabIndex={-1} className="lh-player" role="group" aria-label={`Stream for ${title}`}>
          <MatchStream source={inline} title={`Stream for ${title}`} />
        </div>
      ) : inline ? (
        <button ref={watch} className="lh-preview lh-preview--watch" type="button"
          aria-label={`${watchLabel} for ${title}`} onClick={() => toggle(true)}>{artwork}</button>
      ) : source ? (
        <a className="lh-preview lh-preview--watch" href={source.url} target="_blank" rel="noopener noreferrer"
          aria-label={`${watchLabel} for ${title} (opens in a new tab)`}>{artwork}</a>
      ) : <div className="lh-preview">{artwork}</div>}

      <div className="lh-tile__info">
        <p className="lh-tile__meta">
          <span className="lh-status" data-status={match.status}>{statusLabel[match.status]}</span>
          <span>{sport}</span>
          {match.status === 'scheduled'
            ? <time dateTime={match.startsAt}>{displayDate.format(new Date(match.startsAt))} IST</time>
            : !source && match.status === 'live' && <span>Scores only</span>}
        </p>
        <h3 className="lh-tile__match">
          <a href={matchHref(match.id)} aria-controls="match-scorecard" aria-current={selected || undefined} onClick={onScorecard}
            aria-label={`View scorecard for ${title}${hasScore(match) ? `, ${match.homeScore} to ${match.awayScore}` : ''}`}>
            <span>{title}</span>
            {hasScore(match)
              ? <span className="lh-tile__score">{match.homeScore}–{match.awayScore}</span>
              : <span className="lh-tile__arrow" aria-hidden="true">→</span>}
          </a>
        </h3>
        {inline && watching && (
          <div className="lh-tile__actions">
            <a className="lh-tile__action" href={inline.url} target="_blank" rel="noopener noreferrer">Open stream ↗</a>
            <button type="button" className="lh-tile__action" onClick={() => toggle(false)}>Close player</button>
          </div>
        )}
      </div>
    </article>
  )
}

async function fetchJson<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(API_BASE + path, { signal, cache: 'no-store' })
  if (!response.ok) throw new Error(`Match feed returned ${response.status}`)
  return response.json() as Promise<T>
}

function useFixtures() {
  const [fixtures, setFixtures] = useState<Fixture[] | null>(null)
  const [stale, setStale] = useState(false)
  const [request, setRequest] = useState(0)

  useEffect(() => {
    let disposed = false
    let next = 0
    let current: AbortController
    async function refresh() {
      current = new AbortController()
      const timeout = window.setTimeout(() => current.abort(), 8_000)
      try {
        const data = await fetchJson<Fixture[]>('/v1/fixtures?include=cancelled', current.signal)
        if (!disposed) { setFixtures(data); setStale(false) }
      } catch {
        if (!disposed) setStale(true)
      } finally {
        window.clearTimeout(timeout)
        if (!disposed) next = window.setTimeout(refresh, POLL_MS)
      }
    }
    void refresh()
    return () => {
      disposed = true
      current.abort()
      window.clearTimeout(next)
    }
  }, [request])

  return { fixtures, stale, retry: () => setRequest(n => n + 1) }
}

function LatestUpdates({ match }: { match: Fixture }) {
  const { id, updatedAt } = match
  const [events, setEvents] = useState<ScoreEvent[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const request = new AbortController()
    fetchJson<{ events: ScoreEvent[] }>(`/v1/fixtures/${encodeURIComponent(id)}/events?limit=5`, request.signal).then(
      result => { if (!request.signal.aborted) { setEvents(result.events); setFailed(false) } },
      () => { if (!request.signal.aborted) setFailed(true) },
    )
    return () => request.abort()
  }, [id, updatedAt])

  return (
    <div className="lh-updates">
      <h3>Recent updates</h3>
      {events?.length ? (
        <ol>
          {events.map(e => (
            <li key={e.id}>
              <time dateTime={e.at}>{displayTime.format(new Date(e.at))}</time>
              <span>{e.label || (e.side ? (e.side === 'home' ? match.home : match.away) : null) || 'Score update'}</span>
              {e.delta !== 0 && <strong>{e.delta > 0 ? '+' : ''}{e.delta}</strong>}
            </li>
          ))}
        </ol>
      ) : <p>{failed ? 'Match updates are unavailable.' : events ? 'No match updates yet.' : 'Loading match updates…'}</p>}
    </div>
  )
}

function Scorecard({ match, sport }: { match: Fixture; sport: string }) {
  return (
    <div className="lh-scorecard">
      <div className="lh-scorecard__meta">
        <span className="lh-status" data-status={match.status}>{statusLabel[match.status]}</span>
        <span>{sport} · {match.stage}</span>
      </div>
      {hasScore(match) ? (
        <div className="lh-score" aria-live="polite" aria-atomic="true">
          <span>{match.home}<strong>{match.homeScore}</strong></span>
          <span>{match.away}<strong>{match.awayScore}</strong></span>
        </div>
      ) : <h3 className="lh-scorecard__name">{matchTitle(match, sport)}</h3>}
      <p className="lh-scorecard__venue">{match.venue}{match.status === 'scheduled' && <> · <time dateTime={match.startsAt}>{displayDate.format(new Date(match.startsAt))} IST</time></>}</p>
      {(match.status === 'live' || match.status === 'final') && <LatestUpdates key={match.id} match={match} />}
    </div>
  )
}

function CopyMatchLink({ id }: { id: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle')
  const url = new URL(matchHref(id), location.origin).href
  return (
    <div className="lh-share">
      <button type="button" onClick={async () => setState(await copyText(url) ? 'copied' : 'manual')}>
        Copy link
      </button>
      <span role="status" className="lh-share__status">{state === 'copied' ? 'Link copied' : ''}</span>
      {state === 'manual' &&
        <input type="text" aria-label="Match link" value={url} readOnly onFocus={e => e.currentTarget.select()} />}
    </div>
  )
}

export default function LiveHub() {
  const { fixtures, stale, retry } = useFixtures()
  const [sports, setSports] = useState<SportName[]>([])
  const [filter, setFilter] = useState<Category | null>(null)
  const [selected, setSelected] = useState(readMatchId)
  const [streamLimit, setStreamLimit] = useState(STREAMS_PER_BATCH)
  const scoreHeading = useRef<HTMLHeadingElement>(null)
  const focusedMatch = useRef<string | null>(null)

  useEffect(() => {
    const request = new AbortController()
    fetchJson<SportName[]>('/v1/sports', request.signal).then(setSports, () => {})
    return () => request.abort()
  }, [])

  useEffect(() => {
    const restore = () => {
      setSelected(readMatchId())
      setFilter(null)
    }
    window.addEventListener('popstate', restore)
    return () => window.removeEventListener('popstate', restore)
  }, [])

  useEffect(() => {
    if (!fixtures || focusedMatch.current === selected) return
    focusedMatch.current = selected
    if (selected) scoreHeading.current?.focus()
  }, [fixtures, selected])

  const sportName = (id: string) => sports.find(s => s.id === id)?.name ?? SPORTS.find(s => s.id === id)?.name ?? id.replaceAll('-', ' ')
  const live = fixtures?.filter(f => f.status === 'live') ?? []
  const match = selected ? fixtures?.find(f => f.id === selected) : live.find(f => f.streamUrl) ?? live[0]
  const category = filter ?? (match && match.status !== 'cancelled' ? match.status : 'live')
  const rows = fixtures?.filter(f => f.status === category) ?? []
  if (category === 'final') rows.reverse()
  const streams = (fixtures ?? []).flatMap(f => {
    const source = streamSource(f.streamUrl)
    return f.status === 'cancelled' || (f.status === 'final' && !source) ? [] : [{ match: f, source, priority: streamPriority(f, source) }]
  }).sort((a, b) => a.priority - b.priority)
  const showScorecard = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    if (id === selected) {
      scoreHeading.current?.focus()
      return
    }
    history.pushState(null, '', matchHref(id))
    setFilter(null)
    setSelected(id)
  }

  return (
    <div className="wrap lh">
      <header className="lh-head">
        <div className="lh-head__l">
          <h1>Live Hub</h1>
          <p className="lh-head__sub">Broadcast scores across every URJA arena</p>
        </div>
        <span className="lh-head__tag">Demo Feed</span>
      </header>

      {(stale || streams.length === 0) && (
        <div className="lh-status-bar" role="status">
          <span className="lh-status-bar__msg">
            {stale
              ? (fixtures ? 'Live feed connection lost — showing last available scores.' : 'External stream feed offline — showing broadcast demo scoreboard.')
              : (fixtures ? 'No live video streams active right now — broadcast scoreboard active below.' : 'Connecting to live stream feed…')}
          </span>
          {stale && (
            <button type="button" className="lh-status-bar__btn" onClick={retry}>Retry</button>
          )}
        </div>
      )}

      <section className="lh-board" aria-label="Broadcast scoreboard">
        <ScorecardBoard />
      </section>

      {match && (
        <section id="match-scorecard" className="lh-api-card" aria-labelledby="scorecard-heading">
          <h2 id="scorecard-heading" ref={scoreHeading} tabIndex={-1}>Selected Live Fixture</h2>
          <Scorecard match={match} sport={sportName(match.sportId)} />
          <CopyMatchLink key={match.id} id={match.id} />
        </section>
      )}

      {(streams.length > 0 || rows.length > 0) && (
        <div className="lh-extra">
          {streams.length > 0 && (
            <section className="lh-streams" aria-labelledby="streams-heading">
              <div className="lh-section-head">
                <h2 id="streams-heading">Streams</h2>
              </div>
              <div className="lh-grid">
                {streams.slice(0, streamLimit).map(({ match: fixture, source }) => (
                  <StreamCard key={`${fixture.id}:${source?.url ?? ''}`} match={fixture} sport={sportName(fixture.sportId)} source={source}
                    selected={fixture.id === match?.id} onScorecard={e => showScorecard(e, fixture.id)} />
                ))}
              </div>
              {streams.length > streamLimit && <button type="button" className="lh-more"
                onClick={() => setStreamLimit(n => n + STREAMS_PER_BATCH)}>Show more streams</button>}
            </section>
          )}

          {rows.length > 0 && (
            <section className="lh-matches" aria-labelledby="matches-heading">
              <div className="lh-matches__head">
                <h2 id="matches-heading">Feed Fixtures</h2>
                <div className="lh-filters" role="group" aria-label="Filter matches">
                  {CATEGORIES.map(c => (
                    <button key={c.id} type="button" aria-pressed={category === c.id} onClick={() => setFilter(c.id)}>
                      {c.label}{c.id === 'live' && live.length > 0 && <span>{live.length}</span>}
                    </button>
                  ))}
                </div>
              </div>
              <ul className="lh-list">
                {rows.map(row => (
                  <li key={row.id}>
                    <a href={matchHref(row.id)} aria-current={match?.id === row.id || undefined} onClick={e => showScorecard(e, row.id)}>
                      <span className="lh-list__name">
                        <strong>{matchTitle(row, sportName(row.sportId))}</strong>
                        <span>{[row.home && row.away ? sportName(row.sportId) : null, row.venue].filter(Boolean).join(' · ')}</span>
                      </span>
                      {hasScore(row) ? <span className="lh-list__score">{row.homeScore} – {row.awayScore}</span>
                        : row.status === 'scheduled' ? <time dateTime={row.startsAt}>{displayDate.format(new Date(row.startsAt))} IST</time> : <span>—</span>}
                      <span className="lh-list__arrow" aria-hidden="true">→</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  )
}
