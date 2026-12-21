import { useState } from 'react'
import { useSession } from '../auth'
import { useFeed } from '../feed'
import { SPORTS } from '../data'
import { ActiveBoard, Standings, useLogs, type Category } from './Standings'

type Entry = { rank:number; points:number; college:string|null; displayName?:string; fans?:number; isMe?:boolean; isMine?:boolean; won?:number; drawn?:number; lost?:number }
type Board = { entries:Entry[]; me?:{rank:number|null;points:number} }

function Results(){
  const [view,setView]=useState('standings')
  const session=useSession()
  const fans=view==='leaderboard?limit=100'
  const colleges=view==='leaderboard/colleges'
  const {data,error,retry}=useFeed<Board>(view,session?.token,30000)
  const entries=data?.entries||[]
  const rows=entries.map(e=>({
    name:e.displayName||e.college||'Independent',rank:e.rank,value:e.points,mine:e.isMe||e.isMine,
    dept:fans?e.college||'Independent':colleges?e.fans+' fans':e.won+' W · '+e.drawn+' D · '+e.lost+' L'
  }))
  const offset=SPORTS.findIndex(s=>view.endsWith('='+s.id))+1
  const schools=['TIET Patiala','PEC Chandigarh','IIT Ropar','BITS Pilani','NIT Jalandhar']
  const sample=schools.map((_,i)=>{
    const school=schools[(i+offset)%schools.length]
    return {name:fans?['Karan S.','Noor G.','Ira M.','Dev K.','Naina P.'][i]:school,
      dept:fans?school:colleges?(42-i*6)+' fans':(5-i)+' W · 1 D · '+i+' L',
      value:fans?140-i*15:colleges?850-i*95:16-i*3}
  })
  return <>
    <div className="rankLine"><select aria-label="Ranking category" value={view} onChange={e=>setView(e.target.value)}>
      <option value="standings">Overall · Inter-college</option>
      <option value="leaderboard?limit=100">Predictions · Individual</option>
      <option value="leaderboard/colleges">Predictions · College</option>
      <optgroup label="Sports">{SPORTS.map(s=><option key={s.id} value={'standings?sport='+s.id}>{s.name}</option>)}</optgroup>
    </select>
    {fans||colleges?<a href="/predictions">Make a pick →</a>:<small>Win 3 · Draw 1 · Loss 0</small>}</div>
    {data?.me && <p>Your rank {data.me.rank||'—'} · {data.me.points} pts</p>}
    {error && <button onClick={retry}>Rankings offline · Retry</button>}
    <Standings rows={rows.length?rows:sample} unit="Pts" demo={!rows.length}/>
  </>
}
export default function Leaderboard(){
  const [active,toggle]=useState(location.hash==='#move')
  const [category,choose]=useState<Category>('Cycling')
  const {logs}=useLogs()
  return <div className="wrap meet">
    <h1>Leaderboard</h1>
    <div className="lanes">
      <button aria-pressed={!active} onClick={()=>toggle(false)}>Overall &amp; Sports</button>
      <button aria-pressed={active} onClick={()=>toggle(true)}>Active URJA (Move)</button>
    </div>
    {active?<><ActiveBoard logs={logs} category={category} choose={choose}/><a className="join" href="/move">Join Move →</a></>:<Results/>}
  </div>
}
