import { useEffect, useState, type FormEvent } from 'react'
import { canManage, useSession, type SessionUser } from '../auth'
import { request, useFeed } from '../feed'
import { displayDate, matchHref, matchTitle, sportLabel, useFixtures, type Fixture, type Sport } from '../fixtures'
import { streamSource } from '../streams'
import './festival.css'

type Team = { id: string; sportId: string; name: string; college: string }
type Status = Fixture['status']
const statuses: Record<Status, string> = { scheduled: 'Upcoming', live: 'Live', final: 'Final', cancelled: 'Cancelled' }
const sides = ['home', 'away'] as const

export default function Admin() {
  const session = useSession()
  const me = useFeed<{ user: SessionUser }>(session ? 'me' : null, session?.token)
  return (
    <div className="wrap festival">
      <header className="festival__head"><h1>Admin dashboard</h1><a href="/live">Open Live Hub →</a></header>
      {!session ? <p>Organiser account required. <a href="/login?next=admin">Log in →</a></p>
        : me.error ? <p role="alert">{me.error} <button className="btn btn--ghost" onClick={me.retry}>Retry</button></p>
        : !me.data ? <p>Checking access…</p>
        : !canManage(me.data.user.role) ? <p>This dashboard is for organisers and admins. <a href="/login">Your account →</a></p>
        : <Dashboard token={session.token} key={session.user.id} />}
    </div>
  )
}

function Dashboard({ token }: { token: string }) {
  const { fixtures, featured, stale, retry } = useFixtures()
  const [selected, setSelected] = useState('')
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [updated, setUpdated] = useState<Fixture>()
  const list = fixtures?.slice() ?? []
  if (updated) {
    const index = list.findIndex(f => f.id === updated.id)
    if (index < 0) list.unshift(updated)
    else if (updated.updatedAt > list[index].updatedAt) list[index] = updated
  }
  const match = list.find(f => f.id === selected) ?? featured ?? list[0]
  // Keep the desk on the same match when another live broadcast takes the featured slot.
  useEffect(() => {
    if (match && !selected) setSelected(match.id)
  }, [match, selected])

  async function publish(body: object, mode: 'create' | 'event' | 'edit') {
    if (busy) return
    setBusy(true)
    setNotice('')
    try {
      const path = 'admin/fixtures' + (mode === 'create' ? '' : '/' + encodeURIComponent(match.id))
      const result = mode === 'event'
        ? (await request<{ fixture: Fixture }>(path + '/events', { method: 'POST', body, token })).fixture
        : await request<Fixture>(path, { method: mode === 'create' ? 'POST' : 'PATCH', body, token })
      setUpdated(result)
      setSelected(result.id)
      setCreating(false)
      setNotice(mode === 'create' ? 'Fixture published.' : 'Match updated.')
    } catch (e) { setNotice((e as Error).message) }
    finally { setBusy(false); retry() }
  }

  return (
    <>
      <div className="festival__line">
        <p>{list.filter(f => f.status === 'live').length} live · {list.filter(f => f.status === 'scheduled').length} upcoming · {list.length} total</p>
        <button className="btn btn--accent" disabled={busy} onClick={() => { setCreating(!creating); setNotice('') }}>
          {creating ? 'Back to matches' : '+ New fixture'}
        </button>
      </div>
      {stale && <p role="alert">Couldn’t refresh matches. <button className="btn btn--ghost" onClick={retry}>Retry</button></p>}
      {notice && <p role="status" className="festival__highlight">{notice}</p>}
      <fieldset className="admin" disabled={busy || stale}>
        <legend className="sr-only">Manage fixtures</legend>
        {creating ? <NewFixture token={token} create={body => publish(body, 'create')} /> : match ? <>
          <label>Fixture
            <select value={match.id} onChange={e => { setSelected(e.target.value); setNotice('') }}>
              {(Object.keys(statuses) as Status[]).map(status => (
                <optgroup label={statuses[status]} key={status}>
                  {list.filter(f => f.status === status).map(f =>
                    <option key={f.id} value={f.id}>{sportLabel(f.sportId)} · {f.home && f.away ? matchTitle(f, f.stage) : f.stage} · {displayDate.format(Date.parse(f.startsAt))} IST</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          <Editor key={match.id} match={match} publish={publish} />
        </> : <p>{fixtures ? 'Create a fixture to start scoring.' : 'Loading matches…'}</p>}
      </fieldset>
    </>
  )
}

function Editor({ match, publish }: { match: Fixture; publish: (body: object, mode: 'event' | 'edit') => void }) {
  const [label, setLabel] = useState('')
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => { setUrl(null) }, [match.streamUrl])
  const stream = (url ?? match.streamUrl ?? '').trim()
  const source = streamSource(stream)
  const live = match.status === 'live'
  const hasSides = match.home && match.away
  const score = (side: typeof sides[number]) => side === 'home' ? match.homeScore : match.awayScore

  function correct(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    if (match.status === 'final' && !confirm('Correct the final result and recalculate points?')) return
    publish({ homeScore: Number(form.get('home')), awayScore: Number(form.get('away')), label: label.trim() || 'Correction' }, 'edit')
  }

  return (
    <div className="admin__grid">
      <section>
        <div className="festival__line">
          <h2>{sportLabel(match.sportId)} · {match.stage}</h2>
          <a href={matchHref(match.id)}>Scorecard ↗</a>
        </div>
        <p>{match.venue} · {displayDate.format(Date.parse(match.startsAt))} IST</p>
        {hasSides && <>
          <div className="admin__scores">
            {sides.map(side => <div key={side}>
              <b>{match[side]}</b><strong>{score(side)}</strong>
              {live && <div className="admin__keys">
                {[-1, 1, 2, 3].map(delta => <button key={delta} disabled={score(side) + delta < 0}
                  aria-label={match[side] + ' ' + (delta > 0 ? '+' : '') + delta}
                  onClick={() => publish({ side, delta, label: label.trim() || undefined }, 'event')}>{delta > 0 && '+'}{delta}</button>)}
              </div>}
            </div>)}
          </div>
          {(live || match.status === 'final') && <>
            <label>Event label (optional)<input maxLength={40} placeholder="e.g. Penalty" value={label} onChange={e => setLabel(e.target.value)} /></label>
            <details>
              <summary>Correct score</summary>
              <form key={match.updatedAt} onSubmit={correct}>
                {sides.map(side => <label key={side}>{match[side]}<input name={side} type="number" min="0" required defaultValue={score(side)} /></label>)}
                <button className="btn btn--ghost">Save correction</button>
              </form>
            </details>
          </>}
        </>}
      </section>
      <section>
        <h2>Match status · {statuses[match.status]}</h2>
        <form key={match.status} onSubmit={e => {
          e.preventDefault()
          const status = new FormData(e.currentTarget).get('status')
          if (status === match.status) return
          if (confirm('Change status to ' + status + '? Starting a match locks picks. Final results update fan points.')) publish({ status }, 'edit')
        }}>
          <select aria-label="Match status" name="status" defaultValue={match.status}>
            {Object.entries(statuses).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
          </select>
          <button className="btn btn--ghost">Update status</button>
        </form>
        <h2>Broadcast</h2>
        <form onSubmit={e => { e.preventDefault(); publish({ streamUrl: stream || null }, 'edit') }}>
          <label>YouTube or stream URL<input type="url" value={url ?? match.streamUrl ?? ''} onChange={e => setUrl(e.target.value)} placeholder="https://www.youtube.com/live/…" /></label>
          <p>{stream ? source?.player === 'youtube' ? 'YouTube player ready. Enable embedding on YouTube.' : source?.player === 'external' ? 'Opens in a new tab.' : source ? 'Inline video' : 'Enter a valid HTTPS URL.' : 'Leave blank to remove the stream.'}</p>
          <button className="btn btn--accent" disabled={stream === (match.streamUrl ?? '') || (!!stream && !source)}>Save stream</button>
        </form>
      </section>
    </div>
  )
}

function NewFixture({ token, create }: { token: string; create: (body: object) => void }) {
  const sports = useFeed<Sport[]>('sports')
  const teams = useFeed<Team[]>('teams')
  const [sport, setSport] = useState('')
  const [error, setError] = useState('')
  const available = teams.data?.filter(t => t.sportId === sport)
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const field = (name: string) => String(form.get(name) ?? '').trim()
    const homeTeamId = field('homeTeamId') || undefined
    const awayTeamId = field('awayTeamId') || undefined
    const home = homeTeamId ? undefined : field('home') || undefined
    const away = awayTeamId ? undefined : field('away') || undefined
    const predictable = form.has('predictable')
    if (!field('venue') || !field('stage')) return setError('Enter the venue and stage.')
    if ((homeTeamId && homeTeamId === awayTeamId) || (home && home === away)) return setError('Choose different opponents.')
    if (Boolean(homeTeamId || home) !== Boolean(awayTeamId || away) || (predictable && !homeTeamId && !home)) return setError('Enter both opponents for a head-to-head match.')
    create({ sportId: sport, stage: field('stage'), venue: field('venue'), startsAt: new Date(field('start') + '+05:30').toISOString(),
      homeTeamId, awayTeamId, home, away, predictable })
  }
  return (
    <>
      <details>
        <summary>Add a college team</summary>
        <NewTeam sports={sports.data ?? []} token={token} refresh={teams.retry} />
      </details>
      <form onSubmit={submit}>
        <h2>New fixture</h2>
        {(sports.error || teams.error) && <p role="alert">Couldn’t load sports or teams. <button type="button" className="btn btn--ghost" onClick={() => { sports.retry(); teams.retry() }}>Retry</button></p>}
        <div className="admin__grid">
          <label>Sport<select required value={sport} onChange={e => setSport(e.target.value)}>
            <option value="">Choose sport</option>
            {sports.data?.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select></label>
          <label>Start time (IST)<input type="datetime-local" name="start" required /></label>
          <label>Stage<input name="stage" maxLength={60} required /></label>
          <label>Venue<input key={sport} name="venue" maxLength={80} required defaultValue={sports.data?.find(s => s.id === sport)?.venue} /></label>
          {sides.map(side => <Opponent key={side + sport} side={side} teams={available ?? []} />)}
        </div>
        <p>Choose teams or enter names. Leave both sides blank for an individual event.</p>
        <label className="admin__check"><input type="checkbox" name="predictable" /> Allow predictions</label>
        {error && <p role="alert">{error}</p>}
        <button className="btn btn--accent">Publish fixture</button>
      </form>
    </>
  )
}

function NewTeam({ sports, token, refresh }: { sports: Sport[]; token: string; refresh: () => void }) {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const fields = new FormData(form)
    const name = String(fields.get('name')).trim()
    const college = String(fields.get('college')).trim()
    if (!name || college.length < 2) return setNote('Enter a team and college name.')
    setBusy(true)
    try {
      await request('admin/teams', { token, method: 'POST', body: { name, college, sportId: fields.get('sport') } })
      form.reset()
      refresh()
      setNote(name + ' added. Choose the team in a new fixture below.')
    } catch (e) { setNote((e as Error).message) }
    finally { setBusy(false) }
  }
  return (
    <form onSubmit={save}>
      <label>Team sport<select name="sport" required>
        <option value="">Choose sport</option>
        {sports.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select></label>
      <label>College<input name="college" minLength={2} maxLength={120} required /></label>
      <label>Team name<input name="name" maxLength={60} required /></label>
      <button className="btn btn--ghost" disabled={busy}>Add team</button>
      <p role="status">{note}</p>
    </form>
  )
}

function Opponent({ side, teams }: { side: string; teams: Team[] }) {
  const [team, setTeam] = useState('')
  const name = side === 'home' ? 'Home' : 'Away'
  return (
    <div>
      <label>{name} team<select name={side + 'TeamId'} value={team} onChange={e => setTeam(e.target.value)}>
        <option value="">Custom or individual</option>
        {teams.map(t => <option key={t.id} value={t.id}>{t.name} · {t.college}</option>)}
      </select></label>
      {!team && <input aria-label={name + ' name'} name={side} placeholder="Name (optional)" maxLength={60} />}
    </div>
  )
}
