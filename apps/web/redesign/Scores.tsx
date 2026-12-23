import { useEffect, useMemo, useState } from 'react'
import { SCORECARDS, type SportScorecard } from '../src/data/scorecards'
import { displayDate, sportLabel, useFixtures, type Fixture } from '../src/site/fixtures'
import { Icon } from './Icons'
import './scores.css'

export type Game = Pick<SportScorecard, 'id'|'sportId'|'sport'|'stage'|'venue'|'status'|'home'|'away'|'summary'> & {
  fixture?: Fixture
  sample?: SportScorecard
}

const previews: Game[] = SCORECARDS.map(sample => ({...sample, sample}))
const priority = { live: 0, upcoming: 1, final: 2 }

function game(f: Fixture): Game {
  const side = (team: 'home' | 'away') => ({
    name: f[team] || 'To be decided', short: f[team] || 'TBD',
    score: f.status === 'scheduled' ? '–' : String(team === 'home' ? f.homeScore : f.awayScore)
  })
  return {
    id: f.id, sportId: f.sportId, sport: sportLabel(f.sportId), venue: f.venue, stage: f.stage,
    status: f.status === 'scheduled' ? 'upcoming' : f.status === 'live' ? 'live' : 'final',
    home: side('home'), away: side('away'), fixture: f,
    summary: displayDate.format(Date.parse(f.startsAt)) + ' IST'
  }
}

// Keep previews and official fixture IDs in separate lists on this device.
function readSaved(key:string):string[] {
  try {
    const saved:unknown = JSON.parse(localStorage.getItem(key) || '[]')
    return Array.isArray(saved) ? saved.filter(id => typeof id === 'string') : []
  } catch { return [] }
}

export function useFavourites(samples:boolean){
  const key = samples ? 'urja27.saved.samples' : 'urja27.saved.matches'
  const [saved,setSaved] = useState(() => readSaved(key))
  const [storageIssue,setIssue] = useState(false)
  useEffect(() => {
    const sync = () => setSaved(readSaved(key))
    sync()
    window.addEventListener('storage',sync)
    return () => window.removeEventListener('storage',sync)
  },[key])
  function toggle(id:string) {
    const next = saved.includes(id) ? saved.filter(v=>v!==id) : [id,...saved]
    setSaved(next)
    try { localStorage.setItem(key,JSON.stringify(next)); setIssue(false) }
    catch { setIssue(true) }
  }
  return {saved, toggle, storageIssue}
}

// A fixture list is all-or-nothing. Never mix sample matches into a real fixture list.
export function useScores() {
  const feed = useFixtures()
  const { fixtures, stale } = feed
  const scheduled = useMemo(() => fixtures?.filter(f => f.status !== 'cancelled').map(game)
    .sort((a,b) => priority[a.status] - priority[b.status] ||
      (Date.parse(a.fixture!.startsAt) - Date.parse(b.fixture!.startsAt)) * (a.status === 'final' ? -1 : 1)), [fixtures])
  const loading = !fixtures && !stale
  const demo = !loading && !fixtures?.length
  const {saved,toggle,storageIssue}=useFavourites(demo)
  const games = useMemo(() => {
    const source = demo ? previews : scheduled ?? []
    const pinned = saved.map(id => source.find(g => g.id===id)).filter((g):g is Game=>!!g)
    return [...pinned, ...source.filter(g=>!saved.includes(g.id))]
  },[saved,demo,scheduled])
  return { ...feed, games, demo, loading, saved, toggle, storageIssue }
}

const sportPaths: Record<string, string> = {
  football: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M12 7l5 4-2 5H9l-2-5zM12 7V3M7 11 3 9m14 2 4-2M9 16l-2 4m8-4 2 4',
  cricket: 'M13 6 2 17l5 5L18 11zM16 8l6-6m-11 6 5 5M7 5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
  hockey: 'M4 2l12 18q1 2 3 1l2-1q2-2-1-3l-4 1M20 2 8 20q-1 2-3 1l-2-1q-2-2 1-3l4 1M11 21h2',
  kabaddi: 'M9 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M19 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0M2 20l2-5 2-6 6 3 6-3 2 6 2 5 M5 14l4 2-1 5m11-7-4 2 1 5',
  athletics:'M4 22l6-5 1-4 4-6 3 5h4M5 12l4-5 6 1M11 13l6 3-1 6M18 3a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  basketball:'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M12 2v20M2 12h20M5 5c5 4 5 10 0 14M19 5c-5 4-5 10 0 14',
  tennis:'M19 4c-4-4-11 0-12 5-2 8 5 10 10 6 4-3 5-8 2-11ZM2 22l6-7M5 19l2-8M5 19l8-2M10 7l7 7M14 4l6 6M8 12l9-9M12 15l8-8',
  powerlifting:'M2 8v8M5 5v14M19 5v14M22 8v8M2 12h20',
  shooting:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 1v7m0 8v7M1 12h7m8 0h7M13 12a1 1 0 1 1-2 0 1 1 0 0 1 2 0',
  chess:'M5 21h14l-2-4H7zM9 17l1-7h4l1 7M9 10 7 6h10l-2 4M12 1v5M10 3h4',
  volleyball:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 12Q9 7 12 2m0 10q6 0 8 6m-8-6q-4 5-9 3M8 3Q5 7 8 15m7-12q-1 3 0 6 5 1 7 4M6 20q5 0 9-6',
}
export function SportIcon({id}:{id:string}) {
  return <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
    <path d={sportPaths[id] ?? sportPaths.tennis} />
  </svg>
}

export function SmallScore({g, saved}:{g: Game; saved?:boolean}) {
  return <>
    <span className="game-k">{saved ? <span className="starred" aria-label="Saved"><Icon name="star" size={15}/></span> : <SportIcon id={g.sportId} />}{g.sport}<small className={'state-'+g.status}>{g.status === 'upcoming' ? 'Next' : g.status}</small></span>
    {(['home','away'] as const).map(k => <span className="game-line" key={k}>
      <span>{g[k].name}</span>
      <strong key={g[k].score}>{g[k].score}</strong>
    </span>)}
  </>
}
