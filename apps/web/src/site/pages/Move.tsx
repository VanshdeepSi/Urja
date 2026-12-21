import {useEffect,useRef,useState} from 'react'
import {activities,connectStrava,day,importTrack,readLogs,storageKey,type Activity,type Log} from '../../lib/healthSync'
import {ActiveBoard,Numbers,totals,useLogs,type Category} from './Standings'

const client = import.meta.env.VITE_STRAVA_CLIENT_ID
export default function Move(){
  const {logs,setLogs}=useLogs()
  const {km,steps,people}=totals(logs)
  const [category,choose]=useState<Category>('All')
  const [type,setType]=useState<Activity>('Walking')
  const [name,setName]=useState(logs.find(l=>l.source!=='Demo')?.name||'')
  const [dept,setDept]=useState(logs.find(l=>l.source!=='Demo')?.dept||'')
  const [error,fail]=useState('')
  const [message,notify]=useState('')
  const [busy,setBusy]=useState(false)
  const dialog=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const q=new URLSearchParams(location.search)
    if(!q.has('state')) return
    const ok=q.get('state')===sessionStorage.getItem('move.state') && q.has('code')
    sessionStorage.removeItem('move.state')
    history.replaceState(null,'','/move')
    notify(ok?'Strava authorization returned. Server sync is pending. Import your export below.':'Strava did not connect. Try a file import.')
  },[])
  function save(entry:Omit<Log,'name'|'dept'|'steps'>,steps?:number){
    const row={...entry,name:name.trim()||'You',dept:dept.trim()||'TIET',
      steps:steps??(entry.type==='Cycling'?0:Math.round(entry.km*(entry.type==='Walking'?1333:1050)))}
    const current=readLogs()
    if(row.track && current.some(l=>l.track===row.track)) return fail('This track is already on your board.')
    const next=[row,...current]
    try {localStorage.setItem(storageKey,JSON.stringify(next))}
    catch {return fail('Unable to save. Allow browser storage or free some space.')}
    setLogs(next)
    choose(entry.type)
    fail('')
    notify([row.source,row.type,row.km.toFixed(2)+' km',row.minutes.toFixed(1)+' min',
      row.type==='Cycling'?(60*row.km/row.minutes).toFixed(1)+' km/h':(row.minutes/row.km).toFixed(2)+' min/km',
      row.steps?row.steps+' steps'+(steps?'':' (estimated)'):''].filter(Boolean).join(' · '))
    dialog.current?.close()
  }
  async function upload(file?:File){
    if(!file||busy)return
    setBusy(true)
    try {save(await importTrack(file))}
    catch(e){fail(e instanceof Error?e.message:'Unable to read this track.')}
    finally{setBusy(false)}
  }
  return <div className="wrap meet">
    <section className="moveBand">
      <div><h1>URJA <em>Move</em> <small>· Every step counts</small></h1>
      <p>Built for everyone at TIET—whether you play varsity or walk from Hostel M to COS. Sync your health data and climb the board.</p>
      <button className="join" onClick={()=>{fail('');if(category!=='All')setType(category);dialog.current?.showModal()}}>Sync health data</button></div>
      <div><small>Campus collective · Demo data</small>
        <Numbers items={[['Total campus km',km.toFixed(2)],['Active participants',people],['Combined steps',steps]]}/>
      </div>
    </section>
    <p role="status">{message}</p>
    <ActiveBoard logs={logs} category={category} choose={choose}/>
    <dialog ref={dialog} aria-label="Sync health data" data-lenis-prevent>
      <div className="rankLine"><h2>Sync health data</h2><button onClick={()=>dialog.current?.close()}>Close ×</button></div>
      <p>Saved on this browser only. GPS coordinates stay out of storage. Steps from distance are estimates.</p>
      <form onSubmit={e=>{
        e.preventDefault()
        const data=new FormData(e.currentTarget)
        const distance=Number(data.get('km')), count=Number(data.get('steps'))
        if(!distance && !count) return fail('Enter distance or steps.')
        if(!name.trim()||!dept.trim()) return fail('Enter your name and hostel or department.')
        save({type,km:distance||count/(type==='Running'?1050:1333),minutes:Number(data.get('minutes')),source:'Quick log',date:day()},count||undefined)
      }}>
        <div className="pair"><label>Name<input required maxLength={48} value={name} placeholder="You" onChange={e=>setName(e.target.value)}/></label>
        <label>Hostel / Dept<input required maxLength={48} value={dept} placeholder="TIET" onChange={e=>setDept(e.target.value)}/></label></div>
        <label className="drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();void upload(e.dataTransfer.files[0])}}>
          {busy?'Reading track…':'Drop or choose a GPX / TCX file'}
          <input disabled={busy} type="file" accept=".gpx,.tcx" onChange={e=>{void upload(e.target.files?.[0]);e.target.value=''}}/>
        </label>
        <h3>Connect Strava / Apple Health / Google Fit</h3>
        <p>Import an exported track above from Strava, Apple Health, Google Fit, Health Connect or Garmin. Unlabelled tracks use average speed to estimate activity.</p>
        {client && <button type="button" onClick={()=>connectStrava(client)}>Authorize Strava ↗</button>}
        <button type="button" className="join" onClick={()=>save({type,km:type==='Cycling'?12:3,minutes:type==='Walking'?36:24,date:day(),source:'Simulated'})}>Simulate Health Sync</button>
        <h3>Quick log</h3>
        <div className="pair">
          <label>Activity<select value={type} onChange={e=>setType(e.target.value as Activity)}>{activities.map(a=><option key={a}>{a}</option>)}</select></label>
          <label>Duration (min)<input name="minutes" type="number" step="any" min="0.01" required/></label>
          <label>Distance (km)<input name="km" type="number" min="0.001" step="any"/></label>
          {type!=='Cycling' && <label>Or steps<input name="steps" type="number" min="1"/></label>}
        </div>
        <button className="join">Log activity</button>
      </form>
      <p role="alert">{error}</p>
    </dialog>
  </div>
}
