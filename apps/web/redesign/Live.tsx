import { useEffect, useRef, useState } from 'react'
import type { SportScorecard } from '../src/data/scorecards'
import { LIVE_STREAMS, streamForSport, youtubeEmbedUrl } from '../src/data/liveStreams'
import { DRIVE_VIDEOS } from '../src/data/galleryMedia'
import { LIVE } from '../src/core/content'
import { copyText } from '../src/site/clipboard'
import { useFeed } from '../src/site/feed'
import { matchHref, pickable } from '../src/site/fixtures'
import { MatchStream } from '../src/site/pages/MatchStream'
import { streamSource } from '../src/site/streams'
import { Icon } from './Icons'
import { type Game, SmallScore, SportIcon, useScores } from './Scores'
import './live.css'

function Stats({card}: {card:SportScorecard}) {
  const b = card.breakdown
  if (b.kind === 'cricket') return <>
    <p>{b.runRate} · {b.reqRate}</p>
    <div className="table-wrap"><table>
      <thead><tr>{['Batter','R','B','4s','6s','SR'].map(k => <th key={k}>{k}</th>)}</tr></thead>
      <tbody>{b.batters.map(p => <tr key={p.name}><th>{p.name}{p.onStrike?' *':''}</th>
        <td>{p.r}</td><td>{p.b}</td><td>{p.fours}</td><td>{p.sixes}</td><td>{p.sr}</td></tr>)}</tbody>
    </table></div>
    <p>{b.bowler.name} · {b.bowler.w}/{b.bowler.r} in {b.bowler.o} overs · Econ {b.bowler.econ}</p>
    <p>Last over &nbsp; {b.recentBalls.join(' · ')}</p>
  </>
  if (b.kind === 'leaderboard') return <>
    <p>{b.eventTitle} · {b.unitLabel}</p>
    {b.rows.map(r => <div className="update-row" key={r.rank+r.participant}><small>#{r.rank}</small>
      <span>{r.participant} · {r.team} {r.note && ' · '+r.note}</span><b>{r.mark}</b></div>)}
  </>
  const rows = b.kind === 'sets' ? b.sets : b.kind === 'basketball' ? b.quarters : b.stats
  return <>
    {rows.map(stat => {
      const left = parseFloat(String(stat.home)), right = parseFloat(String(stat.away))
      return <div key={stat.label} className="comparison">
        <div><b>{stat.home}</b>{stat.label}<b>{stat.away}</b></div>
        <div aria-hidden="true"><i style={{width:(left+right ? left/(left+right)*100 : 50)+'%'}}/></div>
      </div>
    })}
    {b.kind === 'field' && b.scorers.map(p => <div className="update-row" key={p.time+p.player}><small>{p.time}</small><span>{p.player}</span><b>{card[p.side].short}</b></div>)}
    {b.kind === 'basketball' && b.topScorers.map(p => <div className="update-row" key={p.player}><span>{p.player} · {card[p.side].short}</span><b>{p.stat}</b></div>)}
  </>
}

type ScoreEvent = { id:number; side:'home'|'away'|null; delta:number; label:string|null; homeScore:number; awayScore:number; at:string }
function Timeline({g}:{g:Game}) {
  const {data, error, retry} = useFeed<{events:ScoreEvent[]}>('fixtures/'+encodeURIComponent(g.id)+'/events', undefined, 10_000)
  return <>
    {error && <p role="status">Updates unavailable. <button onClick={retry}>Retry</button></p>}
    {!data && !error && <p>Loading plays…</p>}
    {data?.events.length === 0 && <p>Scoring plays will appear here as they happen.</p>}
    {data?.events.map(e => <div key={e.id} className="update-row">
      <small>{new Date(e.at).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kolkata'})}</small>
      <span>{e.side && g[e.side].name+' · '}{e.label || 'Score update'} {e.delta > 0 ? '+' : ''}{e.delta}</span>
      <b>{e.homeScore} – {e.awayScore}</b>
    </div>)}
  </>
}

function Broadcast({g,onChannel}:{g:Game;onChannel:(sport:string)=>void}){
  const [channel,setChannel]=useState(streamForSport(g.sportId))
  const [online,connect]=useState(false)
  const video=useRef<HTMLVideoElement>(null)
  const official=streamSource(g.fixture?.streamUrl ?? null)
  const film=DRIVE_VIDEOS.find(v=>v.category.toLowerCase().replaceAll(' ','-')===g.sportId)
  const local=g.sportId==='kabaddi'?LIVE:film?{clip:film.src,poster:film.poster}:null
  const title=g.home.name+' vs '+g.away.name+' · '+g.sport
  const screen=useRef<HTMLElement>(null)
  useEffect(()=>{
    const el=video.current
    if(!el)return
    el.muted=true
    void el.play().catch(()=>{/* native controls stay available */})
  },[local?.clip,online])
  return <section ref={screen} className="airing" aria-label="Broadcast">
    <div className="air-head">
      <span><Icon name="radio" size={17}/>{g.sport}</span>
      <a href={official?.url ?? channel.watchUrl} target="_blank" rel="noreferrer">{official?'Open stream':'YouTube'} <Icon name="upRight" size={15}/></a>
    </div>
    <div className="telecast">
      {official ? official.player==='external'?<a href={official.url} className="launch" target="_blank" rel="noreferrer">Open broadcast <Icon name="upRight" size={16}/></a>
        : official.player==='youtube'?<iframe src={official.embed+'?autoplay=1&mute=1&playsinline=1&rel=0'} allow="autoplay; encrypted-media; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen title={title}/>
        : official.player==='video'?<video src={official.url} ref={video} muted autoPlay controls playsInline aria-label={title}/>
        : <MatchStream source={official} title={title}/>
      : local && !online ? <video src={local.clip} poster={local.poster} aria-label={g.sport} ref={video} muted autoPlay playsInline loop controls onError={()=>connect(true)}/>
      : <iframe key={channel.id} src={youtubeEmbedUrl(channel.videoId,channel.startSeconds)} title={channel.shortLabel} referrerPolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen/>}
    </div>
    {!official && <div className="channels">
      {LIVE_STREAMS.map(ch=><button key={ch.id} aria-pressed={channel.id===ch.id && (online || ch.sportId===g.sportId || !local)} onClick={()=>{
        if (ch.sportId && ch.sportId!==g.sportId) onChannel(ch.sportId)
        setChannel(ch)
        connect(ch.sportId!==g.sportId || !local)
      }}><small>{ch.channel}</small>{ch.shortLabel}</button>)}
    </div>}
  </section>
}

export function Initials({name}:{name:string}) {
  const words = name.toUpperCase().split(/\s+/)
  return <span className="shield" aria-hidden="true">{words.length === 1 ? words[0].slice(0,3) : words.map(x=>x[0]).join('').slice(0,3)}</span>
}
function Scorecard({g,stale,saved,toggle,storageIssue}:{g:Game;stale:boolean;saved:boolean;toggle:()=>void;storageIssue:boolean}) {
  const [tab, setTab] = useState('Scorecard')
  const [copied,setCopied] = useState('')
  const sample = g.sample, b = sample?.breakdown
  const time = b && ('clock' in b ? b.clock : b.kind === 'sets' ? b.format : b.kind === 'cricket' ? b.runRate : b.eventTitle)
  const upcoming = g.status === 'upcoming'
  const label = stale && !sample ? 'Last known' : g.status
  return <article className="score-feature">
    <div className="night-match">
      <div className="fixture-title"><span><SportIcon id={g.sportId}/>{g.sport} · {g.stage}</span>
        <button aria-label="Save match" className="save-game" title={saved ? 'Remove from saved' : 'Save to the top of your Match Desk'} aria-pressed={saved} onClick={toggle}><Icon name="star" size={18}/>{saved?'Saved':'Save'}</button>
        <button aria-label="Copy match link" onClick={async () => {
          setCopied(await copyText(location.origin+matchHref(g.id)) ? 'Link copied' : 'Copy the link from your address bar')
        }}><Icon name="link" size={18}/></button>
      </div>
      {copied && <p role="status">{copied}</p>}
      {storageIssue && <p role="status">Allow browser storage to keep your saved matches.</p>}
      <p className="score-clock"><b>{label}</b>{time && '  ·  '+time}</p>
      <div className="versus">
        <div><Initials name={g.home.short}/><h2>{g.home.name}</h2>{g.home.sub && <small>{g.home.sub}</small>}</div>
        <div aria-live="polite" aria-atomic="true" className={'digits'+(Math.max(g.home.score.length,g.away.score.length)>3 ? ' long' : '')}>
          {upcoming ? 'VS' : <><strong key={'h'+g.home.score}>{g.home.score}</strong><span>–</span><strong key={'a'+g.away.score}>{g.away.score}</strong></>}
        </div>
        <div><Initials name={g.away.short}/><h2>{g.away.name}</h2>{g.away.sub && <small>{g.away.sub}</small>}</div>
      </div>
      <p>{g.summary}</p>
      <a href="/map"><Icon name="pin" size={16}/>{g.venue}</a>
    </div>
    <div className="score-detail">
      <div className="match-options">
        <button aria-pressed={tab==='Scorecard'} onClick={()=>setTab('Scorecard')}>{upcoming?'Fixture':'Scorecard'}</button>
        {sample && sample.fixtures.length>0 && <button aria-pressed={tab==='Schedule'} onClick={()=>setTab('Schedule')}>Schedule</button>}
      </div>
      <div className="match-info" key={tab}>
        {tab==='Schedule' && sample ? sample.fixtures.map((f,i) =>
          <div key={i} className="update-row"><small>{f.day} · {f.time}</small><span>{f.match}<small>{f.stage} · {f.venue}</small></span></div>)
          : sample ? <Stats card={sample}/> : upcoming ? <>
            <p>{g.sport} · {g.stage} · {g.summary}</p>
            {g.fixture && pickable(g.fixture) && <a className="inline-link" href={'/predictions?match='+encodeURIComponent(g.id)}>Pick a winner <Icon name="upRight" size={16}/></a>}
          </> : <Timeline g={g}/>}
      </div>
    </div>
  </article>
}

const groups = ['All','Live','Upcoming','Final','Saved']
export default function Live() {
  const {games, loading, featured, retry, refreshing, stale, fixtures, saved, toggle, storageIssue} = useScores()
  const [selection,select] = useState(new URLSearchParams(location.search).get('match'))
  const [group,setGroup] = useState('All')
  const [query,search] = useState('')
  const list = useRef<HTMLDivElement>(null)
  function change(id:string, top=true){
    select(id)
    history.replaceState(null,'',matchHref(id))
    if(top)window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
  }
  const choice = games.find(g => g.id === selection)
  const active = choice ?? games.find(g=>saved.includes(g.id)) ?? games.find(g => g.id === featured?.id) ?? games[0]
  const filtered = games.filter(g => (group === 'All' || g.status === group.toLowerCase() || (group === 'Saved' && saved.includes(g.id))) &&
    [g.sport,g.home.name,g.away.name,g.venue].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  useEffect(()=>{
    const bar=list.current, item=bar?.querySelector<HTMLElement>('button[aria-pressed=true]')
    if(bar && item) bar.scrollLeft=item.offsetLeft-(bar.clientWidth-item.offsetWidth)/2
  },[active?.id])
  return <div className="frame hub">
    <header className="hub-head">
      <div><h1>Live <em>hub</em></h1></div>
      <div>
        <a href="/predictions" className="inline-link"><Icon name="pick"/>Make a pick</a>
        <button aria-label="Refresh scores" className="circle" disabled={refreshing || loading} onClick={retry}><Icon name="refresh" size={17}/></button>
      </div>
    </header>
    {stale && !!fixtures?.length && <p className="feed-note" role="status">Showing the last available scores. Reconnecting…</p>}
    {selection && !choice && (fixtures || stale) && <p className="feed-note">That fixture is unavailable. Choose another match below.</p>}
    {loading ? <p className="feed-note" role="status">Checking for scores…</p> : <div className="hub-grid">
      {active && <>
        <div className="sports-bar" role="group" aria-label="Select sport" ref={list}>
          {games.map(g=><button key={g.id} aria-pressed={g.id===active.id} onClick={()=>change(g.id,false)}>
            <SportIcon id={g.sportId}/>{g.sport}{g.status==='live' && <i className="signal" />}
          </button>)}
        </div>
        <Broadcast g={active} key={active.id} onChannel={sport=>{
          const match=games.find(g=>g.sportId===sport)
          if(match)change(match.id,false)
        }}/>
      </>}
      {active ? <Scorecard key={active.id} g={active} stale={stale} saved={saved.includes(active.id)} storageIssue={storageIssue}
        toggle={()=>{select(active.id); toggle(active.id)}}/> : <p>No active fixtures. Check the <a href="/sports#day">festival schedule</a>.</p>}
      <aside className="fixture-list" id="matches" aria-label="Find a match">
        <h2>Match desk <small>{filtered.length} {filtered.length === 1 ? 'match' : 'matches'}</small></h2>
        <label><Icon name="search" size={18}/><input type="search" value={query} onChange={e=>search(e.target.value)} aria-label="Filter matches" placeholder="Team, sport or venue"/></label>
        <div className="match-options">
          {groups.map(f=><button key={f} onClick={()=>setGroup(f)} aria-pressed={group===f}>{f}</button>)}
        </div>
        <div className="fixture-scroll">
          {filtered.map(g => <button key={g.id} className="mini-score" aria-pressed={active.id===g.id}
            onClick={()=>change(g.id)}><SmallScore g={g} saved={saved.includes(g.id)}/></button>)}
          {!filtered.length && <p>{group==='Saved' && !query ? 'Use the star on a scorecard to show that match first on your home page.' : 'No matching fixtures.'} <button onClick={()=>{search('');setGroup('All')}}>Show all</button></p>}
        </div>
      </aside>
      <a className="find-game" href="#matches">All matches <Icon name="search" size={16}/></a>
    </div>}
  </div>
}
