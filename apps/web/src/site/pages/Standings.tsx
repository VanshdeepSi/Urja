import { useEffect, useState } from 'react'
import { activities, day, readLogs, type Log, type Activity } from '../../lib/healthSync'
import './standings.css'

export type Row = { name:string; dept:string; value:number; source?:string; streak?:number; mine?:boolean; badge?:string; rank?:number }
export function Standings({ rows, unit, demo, activity=false }: { rows:Row[]; unit:string; demo:boolean; activity?:boolean }) {
  const [query, search] = useState('')
  const format = (r:Row) => r.value.toLocaleString('en-IN',{maximumFractionDigits:2})
  const filtered = rows.map((r,i)=>({...r,rank:r.rank??i+1})).filter(r =>
    (r.name+' '+r.dept+' '+(r.source||'')).toLowerCase().includes(query.trim().toLowerCase()))
  return <>
    <div className="rankLine"><h2>Winner spotlight</h2>{demo && <small>{activity?'Demo data · Sync to join':'Demo data'}</small>}</div>
    <div className="podium">{rows.slice(0,3).map((r,i)=>
      <article key={i}>
        <small>#{r.rank??i+1} · {i?'Runner-up':'Champion'}</small>
        <h3>{r.name}</h3><p>{r.dept}</p>
        <strong>{format(r)} <small>{unit}</small></strong>
        {r.badge && <small>{r.badge}</small>}
      </article>)}</div>
    <div className="rankLine"><h2>Live rankings</h2>
      <input type="search" value={query} aria-label="Search rankings" placeholder="Search rankings" onChange={e=>search(e.target.value)}/>
    </div>
    <table className="standings"><thead><tr><th>Rank</th><th>Participant</th><th>{activity?'Hostel / Dept':'Affiliation'}</th><th>{unit}</th>
      {activity && <><th>Streak</th><th>Sync source</th></>}</tr></thead>
      <tbody>{filtered.map((r,i)=><tr key={i} className={r.mine?'mine':''}>
        <td>{r.rank}</td><th scope="row">{r.name}{r.mine && ' · You'}<small>{r.dept}</small></th>
        <td>{r.dept}</td><td>{format(r)}</td>
        {activity && <><td>{r.streak}d</td><td><small>{r.source}</small></td></>}
      </tr>)}</tbody></table>
    {!filtered.length && <p role="status">No matches. Try a different name or department.</p>}
  </>
}

const names = ['Mehar Gill','Ishaan Rao','Diya Sethi','Kabir Singh','Ananya Jain','Arjun Verma','Simran Kaur','Nikhil Das','Riya Batra']
const groups = ['Hostel M · ENC','Hostel J · COE','Hostel PG · Biotech','Faculty · ECE','Hostel Q · CSE','Hostel H · ME','Faculty · Maths','Hostel B · Civil','Hostel E · EE']
const demoSources = ['Strava','Apple Health','Google Fit','GPX'] as const
const demoSourceMap = new Map<string, string>(names.map((n, i) => [n.toLowerCase(), demoSources[i % demoSources.length]]))
const examples = names.flatMap((name,i) => Array.from({length:7-Math.floor(i/3)*2},(_,j):Log=>{
  const type=activities[i%3]
  const km=[8,4,3][i%3]+(j%3)*0.65
  return { name,dept:groups[i],type,km,minutes:km*[3,5.5,12][i%3],date:day(Date.now()-86400000*j),
    steps:i%3?Math.round(km*1300):0,source:'Demo' }
}))
export function useLogs(){
  const [logs,setLogs]=useState(readLogs)
  useEffect(()=>{
    const update=()=>setLogs(readLogs())
    window.addEventListener('storage',update)
    return ()=>window.removeEventListener('storage',update)
  },[])
  return {logs:[...logs,...examples],setLogs}
}
function key(l:Log){return [l.name,l.dept,l.source==='Demo'].join('|').toLowerCase()}
export function totals(logs:Log[]) {
  return {km:logs.reduce((s,l)=>s+l.km,0),minutes:logs.reduce((s,l)=>s+l.minutes,0),
    steps:logs.reduce((s,l)=>s+l.steps,0),people:new Set(logs.map(key)).size}
}
export function Numbers({items}:{items:[string,string|number][]}){
  return <dl className="numbers">{items.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value.toLocaleString('en-IN')}</dd></div>)}</dl>
}
export type Category = Activity|'All'
export function ActiveBoard({logs,category,choose}:{logs:Log[];category:Category;choose:(c:Category)=>void}){
  const list=logs.filter(l=>category==='All'||l.type===category)
  const walking=category==='Walking'
  const rows=Array.from(new Set(list.map(key)),id=>{
    const records=list.filter(l=>key(l)===id)
    const {name,dept,source}=records[0]
    const {km,steps}=totals(records)
    const dates=new Set(records.map(l=>l.date))
    let streak=0
    const start=dates.has(day())?0:1
    while(dates.has(day(Date.now()-(start+streak)*86400000))) streak++
    const isDemo = source === 'Demo'
    const displaySource = isDemo ? (demoSourceMap.get(name.toLowerCase()) ?? 'Strava') : source
    const badge=streak>=7?streak+'-Day Streak':records[0].type==='Running'?isDemo?'Dawn Runner':'Campus Runner':records[0].type==='Cycling'?'Campus Commuter':'Campus Walker'
    return {name,dept,source:displaySource,mine:!isDemo,value:walking?steps:km,streak,badge}
  }).sort((a,b)=>b.value-a.value)
  const {km,minutes,steps}=totals(list)
  const distance:[string,string]=['Total km',km.toFixed(2)]
  return <>
    <div className="lanes">{(['All',...activities] as const).map(c=>
      <button key={c} aria-pressed={category===c} onClick={()=>choose(c)}>{c}</button>)}</div>
    <Numbers items={walking?[['Total steps',steps],distance,['Best day streak',Math.max(...rows.map(r=>r.streak))]]:
      category==='Running'?[distance,['Avg pace · min/km',(minutes/km).toFixed(2)],['Longest run · km',Math.max(...list.map(l=>l.km)).toFixed(2)]]:
      category==='Cycling'?[distance,['Avg speed · km/h',(km*60/minutes).toFixed(1)],['Rides',list.length]]:
      [distance,['Activities',list.length],['Total hours',(minutes/60).toFixed(1)]]}/>
    <Standings rows={rows} unit={walking?'Steps':'km'} demo activity/>
  </>
}
