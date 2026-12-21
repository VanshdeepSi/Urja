import {useState} from 'react'
import {ScorecardBoard} from '../../sections/ScorecardBoard'
import {matchHref,matchTitle,sportLabel,useFixtures} from '../fixtures'
import {streamSource} from '../streams'
import {MatchStream} from './MatchStream'
import './standings.css'
import './live-hub.css'

export default function LiveHub(){
  const {fixtures,featured,retry,stale,refreshing}=useFixtures()
  const matches=fixtures?.filter(f=>f.status!=='cancelled')||[]
  const [id,setId]=useState(new URLSearchParams(location.search).get('match'))
  const match=matches.find(f=>f.id===id)??featured??matches[0]
  const streams=matches.filter(f=>f.status==='live' && streamSource(f.streamUrl))
  const broadcast=streams.find(f=>f===match)??streams[0]
  const source=broadcast && streamSource(broadcast.streamUrl)
  const title=broadcast && matchTitle(broadcast,sportLabel(broadcast.sportId))
  return <div className="wrap meet hub">
    <header><h1>Live scores &amp; streams</h1>
      <small>{!match?'Demo feed':stale?'Last known scores':'Match desk'}</small></header>
    <ScorecardBoard hub matches={matches} selected={match?.id??id??undefined}
      select={next=>{setId(next);history.replaceState(null,'',matchHref(next))}}/>
    <div className="strip" aria-live="polite">
      {source?'Now streaming · '+title:'Broadcast streams · Live on match day'}
      <button disabled={refreshing} onClick={retry}>{refreshing?'Refreshing…':'Refresh'}</button>
    </div>
    {source && (source.player==='external'?<a href={source.url}>Watch broadcast ↗</a>:
      <MatchStream source={source} title={title}/>)}
  </div>
}
