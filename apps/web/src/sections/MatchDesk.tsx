import { useContext } from 'react'
import { HomeFixtures } from '../site/fixtures'
// Broadcast Match Desk (#match-desk): monumental header + ESPN/Olympic-style ScorecardBoard right below VIJAY.
import { handleRouteClick } from '../chrome/routeTransition'
import { LIVE_HUB } from '../site/data'
import { ScorecardBoard } from './ScorecardBoard'

export function MatchDesk() {
  const { fixtures, stale } = useContext(HomeFixtures)
  const scores = fixtures?.filter(f=>f.status==='live'||f.status==='final') ?? []
  const matches = Array.from(new Set(scores.map(f=>f.sportId)), sport =>
    scores.find(f=>f.sportId===sport && f.status==='live') ?? scores.filter(f=>f.sportId===sport).at(-1)!)
    .sort((a,b)=>Number(b.status==='live')-Number(a.status==='live'))
  return (
    <section id="match-desk" className="sec sec--desk" aria-labelledby="desk-h">
      <div className="sec__in desk">
        <header className="desk-bhead">
          <div className="desk-bhead__l">
            <h2 id="desk-h" className="desk-bhead__title" tabIndex={-1} data-focus-target="">
              The Match Desk
            </h2>
          </div>
          <div className="desk-bhead__r">
            <p className="desk-bhead__sub">Multi-sport scorecards</p>
            <div className="desk-bhead__acts">
              <span className="desk-bhead__tag">{matches.length?stale?'Last known scores':'Scores':'Demo Feed'}</span>
              <a className="btn btn--ghost desk-bhead__cta" href={LIVE_HUB.href} onClick={handleRouteClick(LIVE_HUB.href)}>
                Open Live Hub <span className="btn__arrow" aria-hidden="true">→</span>
              </a>
            </div>
          </div>
        </header>
        <ScorecardBoard matches={matches}/>
      </div>
    </section>
  )
}
