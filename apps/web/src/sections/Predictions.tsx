import { useContext, useState } from 'react'
import { RULES } from '../core/content'
import { useSession } from '../site/auth'
import { request, useFeed } from '../site/feed'
import { displayDate, HomeFixtures, pickable, sportLabel, type Fixture } from '../site/fixtures'
import { SectionHead } from './Record'
import { Odometer } from './Odometer'

type Side = 'home' | 'away'
type Pick = { fixtureId: string; winner: Side; margin: string | null; locked: boolean }

function PickForm({ match, token, saved, refresh }: {
  match: Fixture; token?: string; saved?: Pick; refresh: () => void
}) {
  const [winner, setWinner] = useState<Side | undefined>(saved?.winner)
  const [margin, setMargin] = useState(saved?.margin ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const points = winner ? RULES.winner + (margin ? RULES.margin : 0) : 0
  const changed = winner !== saved?.winner || margin !== (saved?.margin ?? '')

  async function submit(remove = false) {
    if (busy || !token) return
    setBusy(true)
    setError('')
    try {
      await request('predictions/' + encodeURIComponent(match.id), {
        token, method: remove ? 'DELETE' : 'PUT', body: remove ? undefined : { winner, margin: margin || null },
      })
      if (remove) { setWinner(undefined); setMargin('') }
      refresh()
    } catch (e) {
      setError((e as Error).message)
      refresh()
    } finally { setBusy(false) }
  }

  if (saved?.locked) return <p>This pick is locked.</p>
  return (
    <form className="pv__form" aria-label="Your pick" onSubmit={e => { e.preventDefault(); void submit() }}>
      <div className={'faceoff' + (winner ? ' has-pick' : '')} role="group" aria-label="Pick a winner">
        {(['home', 'away'] as const).map(side => (
          <button key={side} type="button" aria-pressed={winner === side} disabled={busy}
            className={'faceoff__side faceoff__side--' + side + (winner === side ? ' is-on' : '')}
            onClick={() => setWinner(side)}>
            <span className="faceoff__k">{side}</span>
            <span className="faceoff__name">{match[side]}</span>
            <span className="faceoff__cta">{winner === side ? 'Backed ✓' : 'Back side →'}</span>
          </button>
        ))}
        <div className="faceoff__vs" aria-hidden="true"><span>vs</span><small>{sportLabel(match.sportId)}</small></div>
      </div>
      <div className="slip">
        <label className="slip__cell">
          <span className="seg__label">Winning margin <b>+{RULES.margin}</b></span>
          <select value={margin} disabled={busy} onChange={e => setMargin(e.target.value)}>
            <option value="">No margin pick</option>
            {['1', '2', '3', '4+'].map(m => <option key={m}>{m}</option>)}
          </select>
        </label>
        <div className="slip__cell">
          <span className="seg__label">Potential points</span>
          <div className="slip__go">
            <div className="slip__score"><Odometer value={points} className="pred__odo" /><span className="pred__of"> / 25 pts</span></div>
            <div className="slip__actions">
              {token ? <>
                <button className="btn btn--accent" disabled={!winner || busy || !changed}>{saved ? 'Update pick' : 'Save pick'}</button>
                {saved && <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => submit(true)}>Clear</button>}
              </> : <a className="btn btn--accent" href="/login?next=predictions">Log in to play</a>}
            </div>
          </div>
        </div>
      </div>
      <p className="pick__status" role="status">{error || (busy ? 'Saving…' : saved && !changed ? 'Pick saved. You can change it until kick-off.' : 'Picks lock at kick-off.')}</p>
    </form>
  )
}

export function Predictions({ selected, onSelect }: { selected: string; onSelect: (id: string) => void }) {
  const { fixtures, stale } = useContext(HomeFixtures)
  const session = useSession()
  const me = useFeed<{ predictions: Pick[] }>(session ? 'me' : null, session?.token)
  const choices = fixtures?.filter(pickable)
  const match = choices?.find(f => f.id === selected) ?? choices?.[0]
  const saved = me.data?.predictions.find(p => p.fixtureId === match?.id)
  return (
    <section id="predict" className="sec sec--predict" aria-labelledby="predict-h">
      <div className="pitch" aria-hidden="true"><span className="pitch__half" /><span className="pitch__box pitch__box--l" /><span className="pitch__box pitch__box--r" /><span className="pitch__spot" /></div>
      <div className="sec__in pv">
        <header className="pv__head">
          <SectionHead id="predict-h" eyebrow="Predictions" lines={['Back your pick']} lede="Earn 10 points for the winner and 15 more for the right margin." />
          <a href="/live#leaderboard">Leaderboard →</a>
        </header>
        {match ? <>
          <select className="pv__matches" aria-label="Fixture" value={match.id} onChange={e => onSelect(e.target.value)}>
            {choices?.map(f => <option value={f.id} key={f.id}>{sportLabel(f.sportId)} · {f.home} vs {f.away} · {displayDate.format(Date.parse(f.startsAt))} IST</option>)}
          </select>
          <div className="pv__trackline"><span>Winner +10</span><span>Winner &amp; margin +25</span></div>
          {me.error ? <p role="alert">{me.error} <button className="btn btn--ghost" onClick={me.retry}>Retry</button></p>
            : session && !me.data ? <p>Loading your picks…</p>
            : <PickForm key={JSON.stringify([session?.user.id, match.id, saved])} match={match} token={session?.token} saved={saved} refresh={me.retry} />}
        </> : <p>{fixtures ? 'No fixtures are open for predictions.' : stale ? 'Fixtures unavailable.' : 'Loading matches…'}</p>}
      </div>
    </section>
  )
}
