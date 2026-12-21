import { useEffect, useMemo, useRef, useState } from 'react'
import { SCORECARDS, type SportScorecard } from '../../data/scorecards'
import {
  ARCHIVE_STREAM,
  LIVE_STREAMS,
  streamForSport,
  youtubeEmbedUrl,
  type LiveStreamChannel,
} from '../../data/liveStreams'
import { displayDate, matchHref, sportLabel, useFixtures, type Fixture } from '../fixtures'
import { streamSource } from '../streams'
import './standings.css'
import './live-hub.css'

function fromFixture(f: Fixture): SportScorecard {
  const upcoming = f.status === 'scheduled'
  return {
    id: f.id,
    sportId: f.sportId,
    sport: sportLabel(f.sportId),
    stage: f.stage,
    venue: f.venue,
    status: upcoming ? 'upcoming' : f.status === 'live' ? 'live' : 'final',
    accent: 'clay',
    time: f.startsAt,
    summary: `${displayDate.format(new Date(f.startsAt))} IST`,
    home: { name: f.home || 'TBD', short: f.home || 'TBD', score: upcoming ? '–' : String(f.homeScore) },
    away: { name: f.away || 'TBD', short: f.away || 'TBD', score: upcoming ? '–' : String(f.awayScore) },
    breakdown: { kind: 'field', clock: '', stats: [], scorers: [] },
    fixtures: [],
  }
}

function numericScore(raw: string): number | null {
  const m = raw.match(/[\d.]+/)
  return m ? parseFloat(m[0]) : null
}

function leaderSide(card: SportScorecard): 'home' | 'away' | 'tie' {
  const h = numericScore(card.home.score)
  const a = numericScore(card.away.score)
  if (h === null || a === null || h === a) return 'tie'
  if (card.sportId === 'athletics') return h < a ? 'home' : 'away'
  return h > a ? 'home' : 'away'
}

function statusBadgeText(status: SportScorecard['status']): string {
  if (status === 'live') return 'LIVE'
  if (status === 'final') return 'FINAL'
  return 'UPCOMING'
}

function clockMeta(card: SportScorecard): string {
  const b = card.breakdown
  if (b.kind === 'cricket') return b.runRate
  if (b.kind === 'field' || b.kind === 'kabaddi' || b.kind === 'basketball') return b.clock || card.time
  if (b.kind === 'sets') return b.format
  return b.eventTitle
}

interface StatCell {
  label: string
  home: string | number
  away: string | number
}

function railStats(card: SportScorecard): StatCell[] {
  const b = card.breakdown
  if (b.kind === 'kabaddi' || b.kind === 'field') return b.stats.slice(0, 3)
  if (b.kind === 'cricket') {
    const top = b.batters[0]
    return [
      { label: 'Run Rate', home: b.runRate.replace('CRR ', ''), away: '' },
      { label: 'Top Batter', home: top ? `${top.r} (${top.b})` : '—', away: '' },
      { label: 'Best Bowler', home: `${b.bowler.w}/${b.bowler.r}`, away: '' },
    ]
  }
  if (b.kind === 'basketball') {
    const first = b.quarters[0]
    const last = b.quarters[b.quarters.length - 1]
    return [
      { label: first?.label ?? 'Q1', home: first?.home ?? '—', away: first?.away ?? '—' },
      { label: 'Half', home: b.quarters.slice(0, 2).reduce((s, q) => s + q.home, 0), away: b.quarters.slice(0, 2).reduce((s, q) => s + q.away, 0) },
      { label: last?.label ?? 'Q4', home: last?.home ?? '—', away: last?.away ?? '—' },
    ]
  }
  if (b.kind === 'sets') {
    return b.sets.slice(0, 3).map(s => ({ label: s.label, home: s.home, away: s.away }))
  }
  return b.rows.slice(0, 3).map(r => ({ label: `#${r.rank} ${r.team}`, home: r.mark, away: r.note ?? '' }))
}

function topPerformers(card: SportScorecard): string[] {
  const b = card.breakdown
  if (b.kind === 'kabaddi') return ['Aman Gill · 8 raid pts', 'R. Singh · 4 tackles']
  if (b.kind === 'cricket') return b.batters.slice(0, 2).map(p => `${p.name} · ${p.r} (${p.b})`)
  if (b.kind === 'basketball') return b.topScorers.slice(0, 2).map(p => `${p.player} · ${p.stat}`)
  if (b.kind === 'field') return b.scorers.slice(0, 2).map(p => `${p.player} · ${p.time}`)
  if (b.kind === 'leaderboard') return b.rows.slice(0, 2).map(p => `${p.participant} · ${p.mark}`)
  return []
}

function FullScorecardDrawer({ card }: { card: SportScorecard }) {
  const b = card.breakdown
  return (
    <section className="lh-drawer" aria-label={`Full ${card.sport} scorecard`}>
      <div className="lh-drawer__head">
        <div>
          <span className="lh-kicker">{card.sport} · Full Scorecard</span>
          <h2>{card.home.name} vs {card.away.name}</h2>
        </div>
        <span className="lh-drawer__meta">{card.stage} · {card.venue}</span>
      </div>

      {b.kind === 'cricket' && (
        <div className="lh-drawer__grid">
          <div className="lh-twrap">
            <table className="lh-table" aria-label="Batting scorecard">
              <thead>
                <tr>
                  <th>Batter</th>
                  <th className="is-num">R</th>
                  <th className="is-num">B</th>
                  <th className="is-num">4s</th>
                  <th className="is-num">6s</th>
                  <th className="is-num">SR</th>
                </tr>
              </thead>
              <tbody>
                {b.batters.map(bt => (
                  <tr key={bt.name}>
                    <td className="is-name">{bt.name}{bt.onStrike ? ' *' : ''}</td>
                    <td className="is-num is-em">{bt.r}</td>
                    <td className="is-num">{bt.b}</td>
                    <td className="is-num">{bt.fours}</td>
                    <td className="is-num">{bt.sixes}</td>
                    <td className="is-num">{bt.sr}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="lh-drawer__side">
            <div className="lh-balls">
              <span className="lh-kicker">Last Over</span>
              <div className="lh-balls__row">
                {b.recentBalls.map((ball, i) => (
                  <span key={i} className={'lh-ball' + (ball === 'W' ? ' is-w' : ball === '6' ? ' is-6' : ball === '4' ? ' is-4' : '')}>
                    {ball}
                  </span>
                ))}
              </div>
            </div>
            <div className="lh-twrap">
              <table className="lh-table" aria-label="Bowling figures">
                <thead>
                  <tr>
                    <th>Bowler</th>
                    <th className="is-num">O</th>
                    <th className="is-num">M</th>
                    <th className="is-num">R</th>
                    <th className="is-num">W</th>
                    <th className="is-num">Econ</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="is-name">{b.bowler.name}</td>
                    <td className="is-num">{b.bowler.o}</td>
                    <td className="is-num">{b.bowler.m}</td>
                    <td className="is-num">{b.bowler.r}</td>
                    <td className="is-num is-em">{b.bowler.w}</td>
                    <td className="is-num">{b.bowler.econ}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {b.kind === 'basketball' && (
        <div className="lh-twrap">
          <table className="lh-table" aria-label="Quarter-by-quarter score">
            <thead>
              <tr>
                <th>Team</th>
                {b.quarters.map(q => <th key={q.label} className="is-num">{q.label}</th>)}
                <th className="is-num">Total</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="is-name">{card.home.name}</td>
                {b.quarters.map(q => <td key={q.label} className={'is-num' + (q.home > q.away ? ' is-win' : '')}>{q.home}</td>)}
                <td className="is-num is-em">{card.home.score}</td>
              </tr>
              <tr>
                <td className="is-name">{card.away.name}</td>
                {b.quarters.map(q => <td key={q.label} className={'is-num' + (q.away > q.home ? ' is-win' : '')}>{q.away}</td>)}
                <td className="is-num is-em">{card.away.score}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {b.kind === 'sets' && (
        <div className="lh-twrap">
          <table className="lh-table" aria-label={`${card.sport} sets breakdown`}>
            <thead>
              <tr>
                <th>Side</th>
                {b.sets.map(s => <th key={s.label} className="is-num">{s.label}</th>)}
                <th className="is-num">Match</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="is-name">{card.home.name}</td>
                {b.sets.map(s => <td key={s.label} className={'is-num' + (s.home > s.away ? ' is-win' : '')}>{s.home}</td>)}
                <td className="is-num is-em">{card.home.score}</td>
              </tr>
              <tr>
                <td className="is-name">{card.away.name}</td>
                {b.sets.map(s => <td key={s.label} className={'is-num' + (s.away > s.home ? ' is-win' : '')}>{s.away}</td>)}
                <td className="is-num is-em">{card.away.score}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {b.kind === 'leaderboard' && (
        <div className="lh-twrap">
          <table className="lh-table" aria-label={`${b.eventTitle} standings`}>
            <thead>
              <tr>
                <th>Rank</th>
                <th>Athlete / Side</th>
                <th>Institution</th>
                <th className="is-num">{b.unitLabel}</th>
                <th className="is-num">Detail</th>
              </tr>
            </thead>
            <tbody>
              {b.rows.map(r => (
                <tr key={`${r.rank}-${r.participant}`}>
                  <td className={'is-num' + (r.rank === 1 ? ' is-win' : '')}>{r.rank}</td>
                  <td className="is-name">{r.participant}</td>
                  <td>{r.team}</td>
                  <td className={'is-num is-em' + (r.rank === 1 ? ' is-win' : '')}>{r.mark}</td>
                  <td className="is-num">{r.note ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {(b.kind === 'kabaddi' || b.kind === 'field') && b.stats.length > 0 && (
        <div className="lh-drawer__summary">
          {b.stats.map(st => (
            <div key={st.label} className="lh-drawer__stat">
              <span className="lh-kicker">{st.label}</span>
              <span className="lh-drawer__nums">
                <strong>{st.home}</strong>
                <span className="lh-sep">–</span>
                <strong>{st.away}</strong>
              </span>
            </div>
          ))}
        </div>
      )}

      {card.fixtures.length > 0 && (
        <div className="lh-fx">
          <span className="lh-kicker">{card.sport} Schedule</span>
          <ul className="lh-fx__list">
            {card.fixtures.map((fx, i) => (
              <li key={i} className="lh-fx__row">
                <span className="lh-fx__when">{fx.day} · {fx.time}</span>
                <span className="lh-fx__match">{fx.match}</span>
                <span className="lh-fx__venue">{fx.stage} · {fx.venue}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

export default function LiveHub() {
  const { fixtures, featured, retry, stale, refreshing } = useFixtures()
  const liveFixtures = useMemo(() => fixtures?.filter(f => f.status !== 'cancelled') ?? [], [fixtures])
  const cards = useMemo(
    () => (liveFixtures.length ? liveFixtures.map(fromFixture) : [...SCORECARDS]),
    [liveFixtures],
  )

  const initialMatchParam = new URLSearchParams(location.search).get('match')
  const [selectedId, setSelectedId] = useState<string>(() => {
    if (initialMatchParam) return initialMatchParam
    return featured?.id ?? SCORECARDS[0].id
  })
  const [manualStreamId, setManualStreamId] = useState<string | null>(null)
  const [expanded, setExpanded] = useState(false)
  const [muted, setMuted] = useState(true)
  const [frameLoaded, setFrameLoaded] = useState(false)

  const consoleRef = useRef<HTMLDivElement>(null)
  const ribbonRef = useRef<HTMLDivElement>(null)
  const iframeRef = useRef<HTMLIFrameElement>(null)

  const card = useMemo(() => {
    return cards.find(c => c.id === selectedId)
      ?? (featured ? cards.find(c => c.id === featured.id) : undefined)
      ?? cards[0]
  }, [cards, featured, selectedId])

  const lead = leaderSide(card)
  const wideScore = card.home.score.length > 3 || card.away.score.length > 3
  const stats = railStats(card)
  const performers = topPerformers(card)

  const activeFixture = liveFixtures.find(f => f.id === card.id)
  const apiStream = activeFixture ? streamSource(activeFixture.streamUrl) : null

  const activeChannel: LiveStreamChannel = useMemo(() => {
    if (manualStreamId) {
      return LIVE_STREAMS.find(s => s.id === manualStreamId) ?? ARCHIVE_STREAM
    }
    return streamForSport(card.sportId)
  }, [card.sportId, manualStreamId])

  const usingApiYouTube = !manualStreamId && apiStream?.player === 'youtube'
  const activeVideoId = usingApiYouTube
    ? apiStream.embed.split('/').pop()?.split('?')[0] ?? activeChannel.videoId
    : activeChannel.videoId
  const activeStart = usingApiYouTube ? 0 : activeChannel.startSeconds
  const activeEmbedUrl = youtubeEmbedUrl(activeVideoId, activeStart)
  const activeWatchUrl = usingApiYouTube ? apiStream.url : activeChannel.watchUrl
  const activeStreamTitle = usingApiYouTube
    ? `${card.home.name} vs ${card.away.name} · ${card.sport}`
    : activeChannel.title
  const isLiveBroadcast = !activeChannel.isArchive && (card.status === 'live' || activeChannel.sportId === card.sportId)
  const isPreviewForNonLiveSport = !usingApiYouTube && activeChannel.isArchive

  useEffect(() => {
    setMuted(true)
    setFrameLoaded(false)
  }, [activeVideoId])

  const sendPlayerCommand = (func: string) => {
    iframeRef.current?.contentWindow?.postMessage(
      JSON.stringify({ event: 'command', func, args: [] }),
      '*',
    )
  }

  const toggleSound = () => {
    if (muted) {
      sendPlayerCommand('unMute')
      sendPlayerCommand('playVideo')
      setMuted(false)
    } else {
      sendPlayerCommand('mute')
      setMuted(true)
    }
  }

  useEffect(() => {
    const ribbon = ribbonRef.current
    if (!ribbon) return
    const idx = cards.findIndex(c => c.id === card.id)
    const tab = ribbon.children[idx] as HTMLElement | undefined
    if (tab) {
      ribbon.scrollLeft +=
        tab.getBoundingClientRect().left -
        ribbon.getBoundingClientRect().left -
        (ribbon.clientWidth - tab.offsetWidth) / 2
    }
  }, [card.id, cards])

  const selectCard = (id: string, scrollToConsole = false) => {
    setSelectedId(id)
    setManualStreamId(null)
    setExpanded(false)
    history.replaceState(null, '', matchHref(id))
    if (scrollToConsole) {
      consoleRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  const selectChannel = (channel: LiveStreamChannel) => {
    setManualStreamId(channel.id)
    if (channel.sportId) {
      const matched = cards.find(c => c.sportId === channel.sportId)
      if (matched) {
        setSelectedId(matched.id)
        setExpanded(false)
        history.replaceState(null, '', matchHref(matched.id))
      }
    }
  }

  const feedLabel = liveFixtures.length ? (stale ? 'LAST KNOWN SCORES' : 'LIVE FEED') : 'DEMO FEED'

  return (
    <div className="wrap meet lh-page">
      <header className="lh-head">
        <h1>Live scores &amp; streams</h1>
        <div className="lh-head__meta">
          <span className="lh-feed-tag">{feedLabel}</span>
          {liveFixtures.length > 0 && (
            <button type="button" className="lh-refresh" disabled={refreshing} onClick={retry}>
              {refreshing ? 'Refreshing…' : 'Refresh'}
            </button>
          )}
        </div>
      </header>

      {/* Full-width Sport Switcher Ribbon */}
      <div className="lh-ribbon" ref={ribbonRef} role="tablist" aria-label="Select sport">
        {cards.map(item => {
          const on = item.id === card.id
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={on}
              className={'lh-tab' + (on ? ' is-on' : '')}
              onClick={() => selectCard(item.id)}
            >
              <span>{item.sport}</span>
              {item.status === 'live' && <span className="lh-tab__live">LIVE</span>}
            </button>
          )
        })}
      </div>

      {/* 12-Column Broadcast Console (7fr Stream Stage / 5fr Synced Scorecard Rail) */}
      <div className="lh-console" ref={consoleRef}>
        <section className="lh-stage" aria-label="Live broadcast player">
          <div className="lh-chrome">
            <div className="lh-chrome__l">
              <span className={'lh-badge ' + (isLiveBroadcast ? 'is-live' : 'is-preview')}>
                {isLiveBroadcast ? 'LIVE' : 'PREVIEW'}
              </span>
              <span className="lh-chrome__label">
                {isPreviewForNonLiveSport
                  ? `${activeChannel.label} · LIVE ON MATCH DAY`
                  : `SAMPLE BROADCAST · ${activeChannel.label}`}
              </span>
            </div>
            <div className="lh-chrome__r">
              <button
                type="button"
                className={'lh-sound' + (muted ? '' : ' is-on')}
                aria-pressed={!muted}
                onClick={toggleSound}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                  {muted ? (
                    <>
                      <line x1="23" y1="9" x2="17" y2="15" />
                      <line x1="17" y1="9" x2="23" y2="15" />
                    </>
                  ) : (
                    <>
                      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                    </>
                  )}
                </svg>
                <span>{muted ? 'Muted · Tap for sound' : 'Sound on'}</span>
              </button>
              <a
                className="lh-yt-link"
                href={activeWatchUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Open on YouTube ↗
              </a>
            </div>
          </div>

          <div className="lh-player-wrap">
            <div className={'lh-player' + (frameLoaded ? ' is-ready' : '')}>
              <div className="lh-player__backdrop" aria-hidden="true">
                <img
                  src={`https://i.ytimg.com/vi/${activeVideoId}/hqdefault.jpg`}
                  alt=""
                  className="lh-player__poster"
                />
                <span className="lh-player__scrim" />
                <span className="lh-player__loading">Connecting feed…</span>
              </div>
              <iframe
                ref={iframeRef}
                key={activeVideoId}
                src={activeEmbedUrl}
                title={activeStreamTitle}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
                onLoad={() => setFrameLoaded(true)}
                style={{ width: '100%', height: '100%', border: 0, display: 'block' }}
              />
            </div>
          </div>

          <div className="lh-channels">
            <div className="lh-channels__list" role="group" aria-label="Broadcast channels">
              {LIVE_STREAMS.map(ch => {
                const on = ch.id === activeChannel.id
                return (
                  <button
                    key={ch.id}
                    type="button"
                    className={'lh-ch' + (on ? ' is-on' : '')}
                    aria-pressed={on}
                    onClick={() => selectChannel(ch)}
                  >
                    <span className="lh-ch__code">{ch.channel}</span>
                    <span>{ch.shortLabel}</span>
                  </button>
                )
              })}
            </div>
            <span className="lh-channels__now">{activeStreamTitle}</span>
          </div>
        </section>

        <aside
          className={'lh-rail' + (card.status === 'live' ? ' is-live' : '')}
          role="tabpanel"
          aria-label={`${card.sport} live scorecard`}
        >
          <div className="lh-rail__meta">
            <div className="lh-rail__meta-l">
              <span className={'lh-badge is-' + card.status}>
                {statusBadgeText(card.status)}
              </span>
              <span className="lh-rail__round">{card.sport} · {card.stage}</span>
            </div>
            <span className="lh-rail__clock">{clockMeta(card)}</span>
          </div>

          <div className={'lh-score' + (wideScore ? ' is-wide' : '')}>
            <div className="lh-team lh-team--home">
              <span className="lh-team__name">{card.home.name}</span>
              {card.home.sub && <span className="lh-team__sub">{card.home.sub}</span>}
            </div>
            <div className="lh-nums" aria-label={`${card.home.name} ${card.home.score}, ${card.away.name} ${card.away.score}`}>
              <span className={lead === 'away' ? 'is-trail' : undefined}>{card.home.score}</span>
              <span className="lh-nums__sep" aria-hidden="true">–</span>
              <span className={lead === 'home' ? 'is-trail' : undefined}>{card.away.score}</span>
            </div>
            <div className="lh-team lh-team--away">
              <span className="lh-team__name">{card.away.name}</span>
              {card.away.sub && <span className="lh-team__sub">{card.away.sub}</span>}
            </div>
          </div>

          <p className="lh-summary">{card.summary}</p>

          {stats.length > 0 && (
            <div className="lh-stats" aria-label="Match statistics">
              {stats.slice(0, 3).map(st => (
                <div key={st.label} className="lh-stat">
                  <span className="lh-stat__k">{st.label}</span>
                  <div className="lh-stat__v">
                    <span>{st.home}</span>
                    {st.away !== '' && st.away !== '—' && (
                      <>
                        <span className="lh-stat__sep">–</span>
                        <span>{st.away}</span>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="lh-rail__foot">
            <div className="lh-insights">
              <div className="lh-insight">
                <span className="lh-kicker">Venue</span>
                <p className="lh-insight__val">{card.venue}</p>
              </div>
              <div className="lh-insight">
                <span className="lh-kicker">Top Performers</span>
                {performers.length > 0 ? (
                  <p className="lh-insight__val">{performers.join(' · ')}</p>
                ) : (
                  <p className="lh-insight__val">{card.fixtures[0]?.match ?? card.stage}</p>
                )}
              </div>
            </div>
            <button
              type="button"
              className="lh-expand"
              aria-expanded={expanded}
              onClick={() => setExpanded(e => !e)}
            >
              {expanded ? 'Hide Scorecard ↑' : 'Full Scorecard ▾'}
            </button>
          </div>
        </aside>
      </div>

      {/* Expanded Full Scorecard sits cleanly BELOW the 7/5 row so console height never distorts */}
      {expanded && <FullScorecardDrawer card={card} />}

      {/* 3-Column ALL SPORTS Grid */}
      <section className="lh-all" aria-label="All sports scoreboards">
        <div className="lh-all__head">
          <h2>All sports</h2>
          <span className="lh-all__count">{cards.length} Arenas</span>
        </div>
        <div className="lh-grid3">
          {cards.map(c => {
            const on = c.id === card.id
            const cLead = leaderSide(c)
            return (
              <button
                key={c.id}
                type="button"
                className={'lh-card' + (on ? ' is-on' : '')}
                aria-pressed={on}
                onClick={() => selectCard(c.id, true)}
              >
                <div className="lh-card__top">
                  <span className="lh-card__sport">{c.sport}</span>
                  <span className={'lh-card__state is-' + c.status}>
                    {statusBadgeText(c.status)}
                  </span>
                </div>
                <div className="lh-card__row">
                  <span className={'lh-card__team' + (cLead === 'home' ? ' is-lead' : '')}>{c.home.name}</span>
                  <span className={'lh-card__score' + (cLead === 'away' ? ' is-trail' : '')}>{c.home.score}</span>
                </div>
                <div className="lh-card__row">
                  <span className={'lh-card__team' + (cLead === 'away' ? ' is-lead' : '')}>{c.away.name}</span>
                  <span className={'lh-card__score' + (cLead === 'home' ? ' is-trail' : '')}>{c.away.score}</span>
                </div>
              </button>
            )
          })}
        </div>
      </section>
    </div>
  )
}
