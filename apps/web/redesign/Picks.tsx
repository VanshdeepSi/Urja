import { useEffect, useState } from 'react'
import { RULES } from '../src/core/content'
import { useSession } from '../src/site/auth'
import { request, useFeed } from '../src/site/feed'
import { displayDate, pickable, sportLabel, useFixtures } from '../src/site/fixtures'
import { SCORECARDS } from '../src/data/scorecards'
import { Icon } from './Icons'
import { Initials } from './Live'
import './picks.css'

type Side = 'home' | 'away'
type Prediction = { fixtureId: string; winner: Side; margin: string | null; locked: boolean }
type Choice = { id:string; sportId:string; home:string|null; away:string|null; time:string }
type Draft = { id:string; winner?:Side; margin:string }
const draftKey = 'urja27.returnPick'
function loginDraft():Draft | undefined {
  try {
    const value = sessionStorage.getItem(draftKey)
    if (!value) return
    sessionStorage.removeItem(draftKey)
    const draft = JSON.parse(value)
    if (typeof draft?.id === 'string' && ['','1','2','3','4+'].includes(draft.margin) &&
        [undefined,'home','away'].includes(draft.winner)) return draft
  } catch { /* The form also works with browser storage disabled. */ }
}
// Keep the same preview fixtures and saved picks as the homepage pick form.
const practiceFixtures:Record<string,string> = {
  football:'THAPAR vs GMC', hockey:'Falcons vs Titans', cricket:'THAPAR vs MU',
  basketball:'THAPAR vs PEC', volleyball:'THAPAR vs GMC'
}
const practice: Choice[] = SCORECARDS.flatMap(s => {
  const slot = s.fixtures.find(f => f.match === practiceFixtures[s.sportId])
  if (!slot) return []
  const [home, away] = slot.match.split(' vs ')
  return [{ id:'preview-'+s.id, sportId:s.sportId, home, away, time:slot.time+' IST' }]
})
function stored(id:string):Prediction | undefined {
  try { return JSON.parse(localStorage.getItem('urja27.pick.'+id) || 'null') ?? undefined }
  catch { return undefined }
}

function Form({match, demo, saved, token, refresh, draft}:{
  match:Choice; demo:boolean; saved?:Prediction; token?:string; refresh:()=>void; draft?:Draft
}) {
  const [last,setLast] = useState(() => demo ? stored(match.id) : saved)
  const [winner, choose] = useState(last ? last.winner : draft?.winner)
  const [margin, setMargin] = useState((last ? last.margin : draft?.margin) ?? '')
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  const [cleared, clear] = useState(false)
  const changed = winner !== last?.winner || margin !== (last?.margin ?? '')
  const points = !winner ? 0 : RULES.winner + (margin ? RULES.margin : 0)
  async function save(remove = false) {
    if (busy || (!winner && !remove)) return
    wait(true)
    fail('')
    const next = remove ? undefined : {fixtureId:match.id, winner:winner!, margin:margin || null, locked:false}
    try {
      if (demo) {
        if (remove) localStorage.removeItem('urja27.pick.'+match.id)
        else localStorage.setItem('urja27.pick.'+match.id, JSON.stringify(next))
      } else if (token) {
        await request('predictions/'+encodeURIComponent(match.id), {
          method: remove ? 'DELETE' : 'PUT', token,
          body: remove ? undefined : { winner, margin:margin || null },
        })
        refresh()
      }
      setLast(next)
      clear(remove)
      if (remove) { choose(undefined); setMargin('') }
    } catch(e) {
      fail(demo ? 'Allow browser storage to save preview picks.' : (e as Error).message)
    } finally { wait(false) }
  }
  if (saved?.locked) return <p>Your pick is locked for this match.</p>
  return <form onSubmit={e => {e.preventDefault(); void save()}}>
    <div className="choose-team" role="group" aria-label="Pick a winner">
      {(['home','away'] as const).map(side =>
        <button type="button" className="pick-team" key={side} aria-pressed={winner===side} disabled={busy}
          onClick={()=>{choose(side); clear(false)}}>
          <Initials name={match[side] || ''}/><b>{match[side]}</b>
          <span>{winner===side ? 'Your pick ✓' : 'Back team'}</span>
        </button>)}
    </div>
    <div className="pick-tail">
      <label>Winning margin
        <select value={margin} disabled={busy} onChange={e => setMargin(e.target.value)}>
          <option value="">Skip margin</option>
          {['1','2','3','4+'].map(m => <option key={m}>{m}</option>)}
        </select>
      </label>
      <div>Potential points<b key={points}>{points} / 25</b></div>
      {demo || token ? <>
        <button className="launch" disabled={!winner || busy || !changed}>{last?'Update pick':'Save pick'}</button>
        {last && <button type="button" className="inline-link" disabled={busy} onClick={()=>void save(true)}>Clear</button>}
      </> : <a href="/login?next=predictions" className="launch" onClick={()=>{
          try { sessionStorage.setItem(draftKey,JSON.stringify({id:match.id,winner,margin})) } catch { /* private browsing */ }
        }}>Log in to play</a>}
    </div>
    <p role="status">{error || (busy ? 'Saving…' : cleared ? 'Pick cleared.' : last && !changed ?
      (demo ? 'Preview pick saved on this device.' : 'Pick saved. You can change it until kick-off.') :
      demo ? 'Preview picks stay on this device and earn no points.' : token && winner ? 'Save your pick before kick-off.' : 'Picks lock at kick-off.')}</p>
  </form>
}

export default function Picks() {
  const {fixtures, stale} = useFixtures()
  const session = useSession()
  const [draft, setDraft] = useState(() => session ? loginDraft() : undefined)
  const [selected,select] = useState(() => new URLSearchParams(location.search).get('match') || draft?.id)
  useEffect(() => {
    if (selected) history.replaceState(null,'','/predictions?match='+encodeURIComponent(selected))
  },[selected])
  const open = fixtures?.filter(pickable) ?? []
  const loading = !fixtures && !stale
  const demo = !open.length
  const choices: Choice[] = demo ? practice : open.map(f => ({...f, time:displayDate.format(Date.parse(f.startsAt))+' IST'}))
  const match = choices.find(m=>m.id===selected) ?? choices[0]
  const feed = useFeed<{predictions:Prediction[]}>(!demo && session ? 'me' : null, session?.token)
  const saved = feed.data?.predictions.find(p=>p.fixtureId===match.id)
  return <div className="frame picks-page">
    <header className="hub-head">
      <div><p className="micro">Fan zone &nbsp; / &nbsp; Predictions</p><h1>Back <em>your pick</em></h1></div>
      <a className="inline-link" href="/leaderboard"><Icon name="prize"/> Leaderboard</a>
    </header>
    <div className="pick-grid">
      {loading ? <div className="pick-surface" role="status">Checking for open fixtures…</div> : <div className="pick-surface">
        <label className="pick-list">
          <span className="micro">{demo ? 'Preview fixtures' : 'Open fixtures'}</span>
          <select aria-label="Fixture" value={match.id} onChange={e=>{
            setDraft(undefined)
            select(e.target.value)
          }}>
            {choices.map(m=><option key={m.id} value={m.id}>{sportLabel(m.sportId)} · {m.home} vs {m.away}</option>)}
          </select>
          <span className="pick-time"><Icon name="calendar" size={15}/>{match.time}</span>
        </label>
        {selected && selected !== match.id && <p role="status">That match is unavailable for picks. Check the selected fixture before playing.</p>}
        {stale && !demo && <p>Showing the last available fixtures. Check your connection before saving.</p>}
        {feed.error ? <p role="alert">{feed.error} <button onClick={feed.retry}>Retry</button></p>
          : session && !demo && !feed.data ? <p>Loading your picks…</p>
          : <Form key={JSON.stringify([match.id,session?.user.id,saved])} match={match} token={session?.token} demo={demo} saved={saved}
              draft={!demo && draft?.id===match.id ? draft : undefined}
              refresh={()=>{setDraft(undefined); feed.retry()}}/>}
      </div>}
      <aside>
        <p className="micro">How to play</p>
        <h2>From the stands</h2>
        <p>Choose a team before kick-off. You can change your pick until play starts.</p>
        <div><b>+{RULES.winner}</b> Pick the winning team</div>
        <div><b>+{RULES.margin}</b> Get the winning margin right too</div>
        <a href="/goodies" className="inline-link">Explore rewards <Icon name="upRight" size={16}/></a>
      </aside>
    </div>
  </div>
}
