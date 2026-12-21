import { useContext, useState } from 'react'
import { RULES } from '../core/content'
import { SCORECARDS } from '../data/scorecards'
import { useSession } from '../site/auth'
import { request, useFeed } from '../site/feed'
import { displayDate, HomeFixtures, pickable, sportLabel } from '../site/fixtures'
import { SectionHead } from './reveal'
import { Odometer } from './Odometer'

type Side = 'home' | 'away'
type Pick = { fixtureId: string; winner: Side; margin: string | null; locked: boolean }
type Match = { id: string; sportId: string; home: string | null; away: string | null; label: string }

// Reuse the original festival schedule without publishing demo matches to the feed.
const localPreview = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname)
const previewMatches: Match[] = SCORECARDS.flatMap(card => {
  if (!['hockey', 'football', 'cricket', 'basketball', 'volleyball'].includes(card.sportId)) return []
  const slot = card.fixtures.find(f => /^(THAPAR|Falcons) vs \w+$/i.test(f.match))
  if (!slot) return []
  const [home, away] = slot.match.split(' vs ')
  return [{ id: 'preview-' + card.id, sportId: card.sportId, home, away,
    label: card.sport + ' · ' + slot.match + ' · ' + slot.time + ' IST' }]
})

function PreviewPick({ match }: { match: Match }) {
  const key = 'urja27.pick.' + match.id
  const [saved, setSaved] = useState<Pick | undefined>(() => {
    try { return JSON.parse(localStorage.getItem(key) || 'null') ?? undefined }
    catch { return undefined }
  })
  function save(pick?: Pick) {
    if (pick) localStorage.setItem(key, JSON.stringify(pick))
    else localStorage.removeItem(key)
    setSaved(pick)
  }
  return <PickForm match={match} saved={saved} previewSave={save} />
}

function PickForm({ match, token, saved, refresh, previewSave }: {
  match: Match; token?: string; saved?: Pick; refresh?: () => void; previewSave?: (pick?: Pick) => void
}) {
  const [winner, setWinner] = useState<Side | undefined>(saved?.winner)
  const [margin, setMargin] = useState(saved?.margin ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const points = winner ? RULES.winner + (margin ? RULES.margin : 0) : 0
  const changed = winner !== saved?.winner || margin !== (saved?.margin ?? '')

  async function submit(remove = false) {
    if (busy || (!remove && !winner)) return
    if (previewSave) {
      try {
        if (remove) { previewSave(); setWinner(undefined); setMargin('') }
        else if (winner) previewSave({ fixtureId: match.id, winner, margin: margin || null, locked: false })
        setError('')
      } catch { setError('Allow browser storage to save preview picks.') }
      return
    }
    if (!token || !refresh) return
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
            <span className="faceoff__cta">
              <span aria-hidden={winner === side}>Back side →</span>
              <span aria-hidden={winner !== side}>Backed ✓</span>
            </span>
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
              {token || previewSave ? <>
                <button className="btn btn--accent" disabled={!winner || busy || !changed}>{saved ? 'Update pick' : 'Save pick'}</button>
                {saved && <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => submit(true)}>Clear</button>}
              </> : <a className="btn btn--accent" href="/login?next=predictions">Log in to play</a>}
            </div>
          </div>
        </div>
      </div>
      <p className="pick__status" role="status">{error || (previewSave
        ? saved && !changed ? 'Preview pick saved on this device.' : 'Preview picks stay on this device and earn no points.'
        : busy ? 'Saving…' : saved && !changed ? 'Pick saved. You can change it until kick-off.' : 'Picks lock at kick-off.')}</p>
    </form>
  )
}

export function Predictions({ selected, onSelect }: { selected: string; onSelect: (id: string) => void }) {
  const { fixtures, stale } = useContext(HomeFixtures)
  const session = useSession()
  const me = useFeed<{ predictions: Pick[] }>(session ? 'me' : null, session?.token)
  const open = fixtures?.filter(pickable)
  const preview = localPreview && !open?.length
  const choices = preview ? previewMatches : open?.map(f => ({
    ...f, label: sportLabel(f.sportId) + ' · ' + f.home + ' vs ' + f.away + ' · ' + displayDate.format(Date.parse(f.startsAt)) + ' IST',
  }))
  const match = choices?.find(f => f.id === selected) ?? choices?.[0]
  const saved = me.data?.predictions.find(p => p.fixtureId === match?.id)
  return (
    <section id="predict" className="sec sec--predict" aria-labelledby="predict-h">
      <div className="pitch" aria-hidden="true"><span className="pitch__half" /><span className="pitch__box pitch__box--l" /><span className="pitch__box pitch__box--r" /><span className="pitch__spot" /></div>
      <div className="sec__in pv">
        <header className="pv__head">
          <SectionHead id="predict-h" eyebrow="Predictions" lines={['Back your pick']} lede="Earn 10 points for the winner and 15 more for the right margin." />
          <a href="/leaderboard">Leaderboard →</a>
        </header>
        {match ? <>
          <select className="pv__matches" aria-label="Fixture" value={match.id} onChange={e => onSelect(e.target.value)}>
            {choices?.map(f => <option value={f.id} key={f.id}>{f.label}</option>)}
          </select>
          <div className="pv__trackline">{preview && <b>Preview fixtures</b>}<span>Winner +10</span><span>Winner &amp; margin +25</span></div>
          {preview ? <PreviewPick key={match.id} match={match} />
            : me.error ? <p role="alert">{me.error} <button className="btn btn--ghost" onClick={me.retry}>Retry</button></p>
            : session && !me.data ? <p>Loading your picks…</p>
            : <PickForm key={JSON.stringify([session?.user.id, match.id, saved])} match={match} token={session?.token} saved={saved} refresh={me.retry} />}
        </> : <p>{fixtures ? 'No fixtures are open for predictions.' : stale ? 'Fixtures unavailable.' : 'Loading matches…'}</p>}
      </div>
    </section>
  )
}
