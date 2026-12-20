// Broadcast Match Desk (#match-desk): monumental header + ESPN/Olympic-style ScorecardBoard right below VIJAY.
import { handleRouteClick } from '../chrome/routeTransition'
import { LIVE_HUB } from '../site/data'
import { ScorecardBoard } from './ScorecardBoard'

export function MatchDesk() {
  return (
    <section id="match-desk" className="sec sec--desk" aria-labelledby="desk-h">
      <div className="sec__in desk">
        <header className="desk-bhead">
          <div className="desk-bhead__l">
            <h2 id="desk-h" className="desk-bhead__title" tabIndex={-1} data-focus-target="">
              Live Scoreboard
            </h2>
          </div>
          <div className="desk-bhead__r">
            <p className="desk-bhead__sub">Live scores across every URJA arena</p>
            <div className="desk-bhead__acts">
              <span className="desk-bhead__tag">Demo Feed</span>
              <a className="btn btn--ghost desk-bhead__cta" href={LIVE_HUB.href} onClick={handleRouteClick(LIVE_HUB.href)}>
                Open Live Hub <span className="btn__arrow" aria-hidden="true">→</span>
              </a>
            </div>
          </div>
        </header>
        <ScorecardBoard />
      </div>
    </section>
  )
}
