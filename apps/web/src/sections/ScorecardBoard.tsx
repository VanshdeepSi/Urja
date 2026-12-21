// ESPN / Olympic Broadcast Command Board:
// - Full-width horizontal Broadcast Tab Bar (uppercase IBM Plex Mono, razor 2px bottom indicator)
// - Asymmetric 2-column laptop layout: Left Hero Broadcast Stage (~64%) + Right "All Arenas" Switcher Rail (~36%)
// - Zero random thumbnails, zero pulsing dots, zero repeated "Sample Data" badges.
import { useMemo, useState } from 'react'
import { SCORECARDS, type SportScorecard } from '../data/scorecards'
import './scorecard.css'
import { displayDate, sportLabel, type Fixture } from '../site/fixtures'

function fromFixture(f:Fixture):SportScorecard {
  const upcoming = f.status==='scheduled'
  return {
    id:f.id, sportId:f.sportId, sport:sportLabel(f.sportId), stage:f.stage, venue:f.venue,
    status:upcoming?'upcoming':f.status==='live'?'live':'final',
    accent:'clay',time:f.startsAt,summary:displayDate.format(new Date(f.startsAt))+' IST',
    home:{name:f.home||'TBD',short:f.home||'TBD',score:upcoming?'–':String(f.homeScore)},
    away:{name:f.away||'TBD',short:f.away||'TBD',score:upcoming?'–':String(f.awayScore)},
    breakdown:{kind:'field',clock:'',stats:[],scorers:[]},fixtures:[]
  }
}
function Insights({card}:{card:SportScorecard}){
  const b=card.breakdown
  const players=b.kind==='cricket'?b.batters.map(p=>p.name+' · '+p.r+' runs'):
    b.kind==='kabaddi'?['Aman Gill · 8 raid points','R. Singh · 4 tackles']:
    b.kind==='basketball'?b.topScorers.map(p=>p.player+' · '+p.stat):
    b.kind==='field'?b.scorers.map(p=>p.player+' · '+p.time):
    b.kind==='leaderboard'?b.rows.map(p=>p.participant+' · '+p.mark):[]
  return <aside className="insights">
    <small>Venue</small><h3>{card.venue}</h3>
    <small>Match insights</small><p>{card.stage} · {card.summary}</p>
    {players.length>0 && <><small>Top performers</small>{players.slice(0,3).map((p,i)=><p key={i}>{p}</p>)}</>}
    {!players.length && card.fixtures.length>0 && <><small>On the schedule</small><p>{card.fixtures[0].match} · {card.fixtures[0].time}</p></>}
  </aside>
}

type RailFilter = 'all' | 'live' | 'final'

function numericScore(raw: string): number | null {
  const m = raw.match(/[\d.]+/)
  return m ? parseFloat(m[0]) : null
}

function leaderSide(card: SportScorecard): 'home' | 'away' | 'tie' {
  const h = numericScore(card.home.score)
  const a = numericScore(card.away.score)
  if (h === null || a === null || h === a) return 'tie'
  // Lower time wins in track events (e.g. 10.84s vs 11.02s)
  if (card.sportId === 'athletics') return h < a ? 'home' : 'away'
  return h > a ? 'home' : 'away'
}

function clockMeta(card: SportScorecard): string {
  const b = card.breakdown
  if (b.kind === 'cricket') return `${b.runRate} · ${b.reqRate}`
  if (b.kind === 'field' || b.kind === 'kabaddi' || b.kind === 'basketball') return b.clock
  if (b.kind === 'sets') return b.format
  return b.eventTitle
}

function statusBadgeText(status: SportScorecard['status']): string {
  if (status === 'live') return 'LIVE'
  if (status === 'final') return 'FINAL'
  return 'UPCOMING'
}

function SplitStat({ label, home, away }: { label: string; home: string | number; away: string | number }) {
  const hn = numericScore(String(home)) ?? 0
  const an = numericScore(String(away)) ?? 0
  const total = hn + an
  const pct = total > 0 ? Math.max(8, Math.min(92, (hn / total) * 100)) : 50
  const lead = hn > an ? 'home' : an > hn ? 'away' : 'tie'
  return (
    <div className="sc-stat">
      <span className="sc-stat__k">{label}</span>
      <div className="sc-stat__vals">
        <span className={'sc-stat__n' + (lead === 'home' ? ' is-lead' : '')}>{home}</span>
        <span className={'sc-stat__n' + (lead === 'away' ? ' is-lead' : '')}>{away}</span>
      </div>
      <div className="sc-stat__bar" aria-hidden="true">
        <span className="sc-stat__fill" style={{ width: `${pct.toFixed(1)}%` }} />
      </div>
    </div>
  )
}

function BreakdownView({ card, expanded }: { card: SportScorecard; expanded: boolean }) {
  const b = card.breakdown

  if (b.kind === 'cricket') {
    const batters = expanded ? b.batters : b.batters.slice(0, 2)
    return (
      <div className="sc-matrix sc-matrix--stack">
        <div className="sc-balls" aria-label="Last over balls">
          <span className="sc-balls__k">Last Over</span>
          <div className="sc-balls__row">
            {b.recentBalls.map((ball, i) => (
              <span
                key={i}
                className={
                  'sc-ball' +
                  (ball === 'W' ? ' is-w' : ball === '6' ? ' is-6' : ball === '4' ? ' is-4' : '')
                }
              >
                {ball}
              </span>
            ))}
          </div>
        </div>

        <div className="sc-twrap">
          <table className="sc-table" aria-label="Batting scorecard">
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
              {batters.map(bt => (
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

        <div className="sc-twrap">
          <table className="sc-table" aria-label="Current bowler">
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
    )
  }

  if (b.kind === 'kabaddi' || b.kind === 'field') {
    return (
      <div className="sc-matrix sc-matrix--stack">
        <div className="sc-stats3">
          {b.stats.map(st => (
            <SplitStat key={st.label} label={st.label} home={st.home} away={st.away} />
          ))}
        </div>
        {b.kind === 'field' && b.scorers.length > 0 && (
          <div className="sc-scorers" aria-label="Goal scorers">
            <span className="sc-scorers__k">Scorers</span>
            <p className="sc-scorers__list">
              {b.scorers.map((g, i) => (
                <span key={i} className="sc-scorer">
                  {g.player} <strong>{g.time}</strong>
                  {i < b.scorers.length - 1 ? <span className="sc-scorer__sep" aria-hidden="true">·</span> : null}
                </span>
              ))}
            </p>
          </div>
        )}
      </div>
    )
  }

  if (b.kind === 'basketball') {
    return (
      <div className="sc-matrix sc-matrix--stack">
        <div className="sc-twrap">
          <table className="sc-table" aria-label="Quarter-by-quarter score">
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
                {b.quarters.map(q => (
                  <td key={q.label} className={'is-num' + (q.home > q.away ? ' is-win' : '')}>{q.home}</td>
                ))}
                <td className="is-num is-em">{card.home.score}</td>
              </tr>
              <tr>
                <td className="is-name">{card.away.name}</td>
                {b.quarters.map(q => (
                  <td key={q.label} className={'is-num' + (q.away > q.home ? ' is-win' : '')}>{q.away}</td>
                ))}
                <td className="is-num is-em">{card.away.score}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="sc-scorers" aria-label="Top scorers">
          <span className="sc-scorers__k">Leaders</span>
          <p className="sc-scorers__list">
            {b.topScorers.map((p, i) => (
              <span key={i} className="sc-scorer">
                {p.player} <strong>{p.stat}</strong>
                {i < b.topScorers.length - 1 ? <span className="sc-scorer__sep" aria-hidden="true">·</span> : null}
              </span>
            ))}
          </p>
        </div>
      </div>
    )
  }

  if (b.kind === 'sets') {
    return (
      <div className="sc-matrix">
        <div className="sc-twrap">
          <table className="sc-table sc-table--sets" aria-label={`${card.sport} set-by-set score`}>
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
                {b.sets.map(s => (
                  <td key={s.label} className={'is-num' + (s.home > s.away ? ' is-win' : '')}>{s.home}</td>
                ))}
                <td className="is-num is-em">{card.home.score}</td>
              </tr>
              <tr>
                <td className="is-name">{card.away.name}</td>
                {b.sets.map(s => (
                  <td key={s.label} className={'is-num' + (s.away > s.home ? ' is-win' : '')}>{s.away}</td>
                ))}
                <td className="is-num is-em">{card.away.score}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  return (
    <div className="sc-matrix">
      <div className="sc-twrap">
        <table className="sc-table" aria-label={`${b.eventTitle} standings`}>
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
                <td className={'is-rank' + (r.rank === 1 ? ' is-win' : '')}>{r.rank}</td>
                <td className="is-name">{r.participant}</td>
                <td>{r.team}</td>
                <td className={'is-num is-em' + (r.rank === 1 ? ' is-win' : '')}>{r.mark}</td>
                <td className="is-num is-muted">{r.note ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function ScorecardBoard({ hub=false, matches=[], selected, select }: {
  hub?:boolean; matches?:Fixture[]; selected?:string; select?:(id:string)=>void
}) {
  const cards = useMemo(()=>matches.length?matches.map(fromFixture):SCORECARDS,[matches])
  const [activeId, setActiveId] = useState('')
  const [railFilter, setRailFilter] = useState<RailFilter>('all')
  const [expanded, setExpanded] = useState(hub)
  const card = cards.find(c => c.id === (selected||activeId)) ?? cards[0]
  const lead = leaderSide(card)
  const wideScore = card.home.score.length > 3 || card.away.score.length > 3

  const liveCount = cards.filter(c=>c.status==='live').length
  const railRows = cards.filter(c=>railFilter==='all'||c.status===railFilter)
  const pickSport = (id:string) => {
    setActiveId(id)
    const index = cards.findIndex(c=>c.id===id)
    const ribbon = document.querySelector('.sc-tabs')
    const tab = ribbon?.children[index] as HTMLElement | undefined
    if (ribbon && tab) ribbon.scrollLeft += tab.getBoundingClientRect().left - ribbon.getBoundingClientRect().left - (ribbon.clientWidth-tab.offsetWidth)/2
    select?.(id)
    setExpanded(hub)
    if(hub) document.querySelector('.scboard')?.scrollIntoView({block:'start'})
  }

  return (
    <div className="scboard" aria-label="Multi-sport scoreboard">
      {/* Architectural Sport Navigation Ribbon */}
      <div className="sc-tabs" role="tablist" aria-label="Select sport">
        {cards.map(item => {
          const on = item.id === card.id
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={on}
              className={'sc-tab' + (on ? ' is-on' : '')}
              onClick={() => pickSport(item.id)}
            >
              <span>{item.sport}</span>
              {item.status === 'live' && <span className="sc-tab__live" aria-label="live">LIVE</span>}
            </button>
          )
        })}
      </div>

      {/* Asymmetric 2-Column Broadcast Layout */}
      <div className="sc-grid">
        <article
          className={'sc-hero' + (card.status === 'live' ? ' is-live' : '')}
          role="tabpanel"
          aria-label={`${card.sport} scoreboard`}
        >
          <div className="sc-meta">
            <div className="sc-meta__l">
              <span className={'sc-badge is-' + card.status}>
                {statusBadgeText(card.status)}
              </span>
              <span className="sc-meta__txt">
                {card.sport} · {card.stage} · {card.venue}
              </span>
            </div>
            <span className="sc-meta__clock">{clockMeta(card)}</span>
          </div>

          <div className={'sc-stage' + (wideScore ? ' is-wide' : '')}>
            <div className="sc-team sc-team--home">
              <span className="sc-team__name">{card.home.name}</span>
              {card.home.sub && <span className="sc-team__sub">{card.home.sub}</span>}
            </div>

            <div className={'sc-scoreline' + (wideScore ? ' is-wide' : '')} aria-label={`${card.home.name} ${card.home.score}, ${card.away.name} ${card.away.score}`}>
              <span className={'sc-score' + (lead === 'away' ? ' is-trail' : lead === 'home' ? ' is-lead' : '')}>
                {card.home.score}
              </span>
              <span className="sc-score__sep" aria-hidden="true">–</span>
              <span className={'sc-score' + (lead === 'home' ? ' is-trail' : lead === 'away' ? ' is-lead' : '')}>
                {card.away.score}
              </span>
            </div>

            <div className="sc-team sc-team--away">
              <span className="sc-team__name">{card.away.name}</span>
              {card.away.sub && <span className="sc-team__sub">{card.away.sub}</span>}
            </div>
          </div>

          {!matches.length && <BreakdownView card={card} expanded={expanded} />}

          <div className="sc-foot">
            <p className="sc-foot__note">{card.summary}</p>
            {!hub && !matches.length && <button
              type="button"
              className="sc-expand"
              aria-expanded={expanded}
              onClick={() => setExpanded(e => !e)}
            >
              {expanded ? 'Close scorecard ↑' : 'Full Scorecard ▾'}
            </button>}
          </div>

          {!hub && expanded && (
            <div className="sc-drawer">
              <h3 className="sc-drawer__h">{card.sport} Schedule · {card.venue}</h3>
              <ul className="sc-fxlist">
                {card.fixtures.map((fx, i) => (
                  <li key={i} className="sc-fxrow">
                    <span className="sc-fxrow__when">{fx.day} · {fx.time}</span>
                    <span className="sc-fxrow__match">{fx.match}</span>
                    <span className="sc-fxrow__venue">{fx.stage} · {fx.venue}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </article>

        {/* Right Column: Around The Grounds Live Multi-Sport Switcher Rail */}
        {hub ? <Insights card={card}/> : <aside className="sc-rail" aria-label="All arenas scoreboard switcher">
          <div className="sc-rail__head">
            <div className="sc-rail__title-row">
              <h3 className="sc-rail__title">All Arenas</h3>
              <span className="sc-rail__count">{new Set(cards.map(c=>c.sportId)).size} Sports</span>
            </div>
            <div className="sc-rail__filters" role="group" aria-label="Filter arenas">
              {([
                ['all', 'All'],
                ['live', `Live (${liveCount})`],
                ['final', 'Final'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={'sc-rfilt' + (railFilter === key ? ' is-on' : '')}
                  aria-pressed={railFilter === key}
                  onClick={() => setRailFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="sc-rail__body">
            <div
              className="sc-rail__list"
              data-lenis-prevent=""
              data-lenis-prevent-wheel=""
              data-lenis-prevent-touch=""
              onWheel={e => e.stopPropagation()}
              onTouchMove={e => e.stopPropagation()}
            >
              {!railRows.length && <p>No {railFilter} matches right now.</p>}
              {railRows.map(item => {
                const on = item.id === card.id
                const rowLead = leaderSide(item)
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={'sc-row' + (on ? ' is-on' : '')}
                    aria-pressed={on}
                    onClick={() => pickSport(item.id)}
                  >
                    <div className="sc-row__top">
                      <span className="sc-row__sport">{item.sport}</span>
                      <span className={'sc-row__state is-' + item.status}>
                        {statusBadgeText(item.status)}
                      </span>
                    </div>
                    <div className="sc-row__body">
                      <span className="sc-row__teams">
                        <span className={rowLead === 'home' ? 'is-lead' : undefined}>{item.home.short}</span>
                        <span className="sc-row__vs">v</span>
                        <span className={rowLead === 'away' ? 'is-lead' : undefined}>{item.away.short}</span>
                      </span>
                      <span className="sc-row__score">
                        <span className={rowLead === 'away' ? 'is-trail' : undefined}>{item.home.score}</span>
                        <span className="sc-row__sep">–</span>
                        <span className={rowLead === 'home' ? 'is-trail' : undefined}>{item.away.score}</span>
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        </aside>}
      </div>
      {hub && <section><h2>All sports</h2><div className="arenaGrid">
        {cards.map(c=><button key={c.id} aria-pressed={card.id===c.id} onClick={()=>pickSport(c.id)}>
          <small>{c.sport} · {statusBadgeText(c.status)}</small>
          <span>{c.home.name} <b>{c.home.score}</b></span>
          <span>{c.away.name} <b>{c.away.score}</b></span>
        </button>)}
      </div></section>}
    </div>
  )
}
