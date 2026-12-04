// Multi-sport sample scorecards driven strictly by repo/sheet fixtures and matched gallery thumbnails.
import { useState } from 'react'
import { SCORECARDS, type SportScorecard } from '../data/scorecards'
import { photoMeta } from '../site/data'
import './scorecard.css'

function BreakdownView({ card, expanded }: { card: SportScorecard; expanded: boolean }) {
  const b = card.breakdown

  if (b.kind === 'cricket') {
    const batters = expanded ? b.batters : b.batters.slice(0, 2)
    return (
      <div className="scboard__detail">
        <div className="scboard__table-wrap">
          <table className="scboard__table" aria-label="Batting and bowling scorecard">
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
                  <td className="is-strong">{bt.name}{bt.onStrike ? ' *' : ''}</td>
                  <td className="is-num is-strong">{bt.r}</td>
                  <td className="is-num">{bt.b}</td>
                  <td className="is-num">{bt.fours}</td>
                  <td className="is-num">{bt.sixes}</td>
                  <td className="is-num">{bt.sr}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="scboard__table-wrap">
          <table className="scboard__table" aria-label="Current bowler">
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
                <td className="is-strong">{b.bowler.name}</td>
                <td className="is-num">{b.bowler.o}</td>
                <td className="is-num">{b.bowler.m}</td>
                <td className="is-num">{b.bowler.r}</td>
                <td className="is-num is-strong">{b.bowler.w}</td>
                <td className="is-num">{b.bowler.econ}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="scboard__balls" aria-label="Recent over balls">
          <span className="scboard__balls-k">Last over</span>
          {b.recentBalls.map((ball, i) => (
            <span
              key={i}
              className={
                'scboard__ball' +
                (ball === 'W' ? ' is-w' : ball === '4' || ball === '6' ? ' is-b' : '')
              }
            >
              {ball}
            </span>
          ))}
        </div>
      </div>
    )
  }

  if (b.kind === 'field') {
    return (
      <div className="scboard__detail">
        <div className="scboard__metrics">
          {b.stats.map(st => (
            <div key={st.label} className="scboard__metric">
              <span className="scboard__metric-k">{st.label}</span>
              <span className="scboard__metric-v">
                <span>{st.home}</span>
                <span>{st.away}</span>
              </span>
            </div>
          ))}
        </div>
        {b.scorers.length > 0 && (
          <div className="scboard__scorers" aria-label="Goal scorers">
            {b.scorers.map((g, i) => (
              <span key={i} className="scboard__chip">
                {g.side === 'home' ? card.home.short : card.away.short} · {g.player}
                <strong>{g.time}</strong>
              </span>
            ))}
          </div>
        )}
      </div>
    )
  }

  if (b.kind === 'kabaddi') {
    return (
      <div className="scboard__detail">
        <div className="scboard__metrics">
          {b.stats.map(st => (
            <div key={st.label} className="scboard__metric">
              <span className="scboard__metric-k">{st.label}</span>
              <span className="scboard__metric-v">
                <span>{st.home}</span>
                <span>{st.away}</span>
              </span>
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (b.kind === 'basketball') {
    return (
      <div className="scboard__detail">
        <div className="scboard__table-wrap">
          <table className="scboard__table" aria-label="Quarter-by-quarter score">
            <thead>
              <tr>
                <th>Team</th>
                {b.quarters.map(q => <th key={q.label} className="is-num">{q.label}</th>)}
                <th className="is-num">Total</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="is-strong">{card.home.name}</td>
                {b.quarters.map(q => <td key={q.label} className="is-num">{q.home}</td>)}
                <td className="is-num is-strong">{card.home.score}</td>
              </tr>
              <tr>
                <td className="is-strong">{card.away.name}</td>
                {b.quarters.map(q => <td key={q.label} className="is-num">{q.away}</td>)}
                <td className="is-num is-strong">{card.away.score}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="scboard__scorers" aria-label="Top scorers">
          {b.topScorers.map((p, i) => (
            <span key={i} className="scboard__chip">
              {p.side === 'home' ? card.home.short : card.away.short} · {p.player}
              <strong>{p.stat}</strong>
            </span>
          ))}
        </div>
      </div>
    )
  }

  if (b.kind === 'sets') {
    return (
      <div className="scboard__detail">
        <div className="scboard__table-wrap">
          <table className="scboard__table" aria-label={`${card.sport} set-by-set score`}>
            <thead>
              <tr>
                <th>Side</th>
                {b.sets.map(s => <th key={s.label} className="is-num">{s.label}</th>)}
                <th className="is-num">Match</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="is-strong">{card.home.name}</td>
                {b.sets.map(s => <td key={s.label} className="is-num">{s.home}</td>)}
                <td className="is-num is-strong">{card.home.score}</td>
              </tr>
              <tr>
                <td className="is-strong">{card.away.name}</td>
                {b.sets.map(s => <td key={s.label} className="is-num">{s.away}</td>)}
                <td className="is-num is-strong">{card.away.score}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  return (
    <div className="scboard__detail">
      <div className="scboard__table-wrap">
        <table className="scboard__table" aria-label={`${b.eventTitle} standings`}>
          <thead>
            <tr>
              <th>#</th>
              <th>Athlete / Side</th>
              <th>Institution</th>
              <th className="is-num">{b.unitLabel}</th>
              <th className="is-num">Detail</th>
            </tr>
          </thead>
          <tbody>
            {b.rows.map(r => (
              <tr key={`${r.rank}-${r.participant}`}>
                <td>{String(r.rank).padStart(2, '0')}</td>
                <td className="is-strong">{r.participant}</td>
                <td>{r.team}</td>
                <td className="is-num is-strong">{r.mark}</td>
                <td className="is-num">{r.note ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function ScorecardBoard({ initialSportId }: { initialSportId?: string }) {
  const startId = initialSportId
    ? (SCORECARDS.find(c => c.sportId === initialSportId)?.id ?? SCORECARDS[0].id)
    : SCORECARDS[0].id
  const [activeId, setActiveId] = useState(startId)
  const [expanded, setExpanded] = useState(false)

  const card = SCORECARDS.find(c => c.id === activeId) ?? SCORECARDS[0]
  const thumb = card.photoId ? photoMeta(card.photoId) : null

  return (
    <div className="scboard" aria-label="Multi-sport sample scorecards">
      <div className="scboard__bar">
        <div className="scboard__bar-l">
          <h3 className="scboard__title">Multi-Sport Scorecards</h3>
          <span className="scboard__badge">Sample · Demo Data</span>
        </div>
      </div>

      <div className="scboard__tabs" role="tablist" aria-label="Choose sport scorecard">
        {SCORECARDS.map(item => {
          const on = item.id === card.id
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={on}
              className={`scboard__tab scboard__tab--${item.accent}` + (on ? ' is-on' : '')}
              onClick={() => setActiveId(item.id)}
            >
              {item.status === 'live' && <span className="scboard__tab-dot" aria-hidden="true" />}
              <span>{item.sport}</span>
            </button>
          )
        })}
      </div>

      <article className="scboard__card" data-accent={card.accent} role="tabpanel" aria-label={`${card.sport} scorecard`}>
        <div className="scboard__head">
          <div>
            <div className="scboard__meta">
              <span className={'scboard__pill' + (card.status === 'live' ? ' is-live' : '')}>
                {card.status === 'live' ? '● Live · Sample' : 'Sample · Demo Data'}
              </span>
              <span>{card.sport}</span>
              <span>{card.stage}</span>
              <span>{card.time}</span>
              <span>{card.venue}</span>
            </div>

            <div className="scboard__matchup">
              <div className="scboard__side">
                <span className="scboard__team">{card.home.name}</span>
                {card.home.sub && <span className="scboard__sub">{card.home.sub}</span>}
              </div>

              <div className="scboard__scorepair" aria-label={`${card.home.name} ${card.home.score}, ${card.away.name} ${card.away.score}`}>
                <span>{card.home.score}</span>
                <span className="scboard__dash" aria-hidden="true">–</span>
                <span>{card.away.score}</span>
              </div>

              <div className="scboard__side scboard__side--away">
                <span className="scboard__team">{card.away.name}</span>
                {card.away.sub && <span className="scboard__sub">{card.away.sub}</span>}
              </div>
            </div>

            <p className="scboard__summary">{card.summary}</p>
          </div>

          {thumb && (
            <div className="scboard__thumb">
              <img
                src={thumb.sm}
                width={thumb.smWidth}
                height={thumb.smHeight}
                alt={thumb.alt}
                loading="lazy"
                decoding="async"
              />
            </div>
          )}
        </div>

        <BreakdownView card={card} expanded={expanded} />

        <div className="scboard__foot">
          <span className="scboard__sub">{card.fixtures.length} fixture slot{card.fixtures.length === 1 ? '' : 's'} from URJA schedule · Sample Data</span>
          <button
            type="button"
            className="scboard__expand"
            aria-expanded={expanded}
            onClick={() => setExpanded(e => !e)}
          >
            {expanded ? 'Hide full scorecard ↑' : 'Full scorecard ▾'}
          </button>
        </div>

        {expanded && (
          <div className="scboard__drawer">
            <h4 className="scboard__drawer-h">{card.sport} Fixtures &amp; Schedule ({card.venue})</h4>
            <ul className="scboard__fxlist">
              {card.fixtures.map((fx, i) => (
                <li key={i} className="scboard__fxitem">
                  <span className="scboard__fxday">{fx.day}</span>
                  <span className="scboard__fxtime">{fx.time}</span>
                  <span className="scboard__fxmatch">{fx.match}</span>
                  <span className="scboard__fxvenue">{fx.stage} · {fx.venue}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </article>
    </div>
  )
}
