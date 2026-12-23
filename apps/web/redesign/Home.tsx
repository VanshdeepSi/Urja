import '../src/styles/tokens.css'
import '../src/styles/base.css'
import '../src/styles/stage.css'
import {useContext,useEffect,useLayoutEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {store} from '../src/core/store'
import {params} from '../src/core/params'
import {initView, measureSlots} from '../src/core/layout'
import {initQuality} from '../src/core/quality'
import {initScroll, getLenis, goto} from '../src/core/scroll'
import {startLoop, registerEases, debugSnapshot, addSystem} from '../src/core/loop'
import {assets,bootSequence,FONT_FILES} from '../src/core/assets'
import {HomeFixtures,useFixtures,matchHref} from '../src/site/fixtures'
import {playArrivalWipe} from '../src/chrome/routeTransition'
import {Header} from '../src/chrome'
import {travelToId} from '../src/chrome/Header'
import {StageHit, ChapterCopy, LiveRegion} from '../src/journey'
import {EraIndex} from './EraIndex'
import {CampusArena, Predictions, Footer, Relive} from '../src/sections'
import {ScorecardBoard} from '../src/sections/ScorecardBoard'
import {Guard} from '../src/ui/Guard'
import {SectionHead} from '../src/sections/reveal'
import {useFeed} from '../src/site/feed'
import type {Shop} from '../src/site/GoodieArt'
import {ALL_DEFAULT_DROPS,MERCH_IMAGE_BY_VARIANT,inferVariant} from '../src/data/goodiesCatalog'
import {SPRING} from '../src/core/motion'
import {smoothstep} from '../src/core/math'
import {Icon} from './Icons'
import {useFavourites} from './Scores'
import {SCORECARDS} from '../src/data/scorecards'
import Theatre from './Theatre'
import {intro} from './intro'
import './home.css'

function Opening(){
  const el=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{
    const root=el.current!
    const mid=root.querySelector<HTMLElement>('.jr-cover__mid')!
    let last=-1
    return addSystem('dom',()=>{
      const k=smoothstep(.01,store.view.w<768?.315:.432,store.stage.sHeld)
      if(k===last)return
      last=k
      root.inert=k>.62
      root.style.opacity=String(1-k)
      root.style.visibility=k===1?'hidden':''
      mid.style.translate=store.flags.reduced?'none':'0 '+(-k*42)+'px'
    },'opening')
  },[])
  return <>
    <h1 className="sr-only">Daastan-e URJA ’27 · Thapar Institute Annual Sports Festival</h1>
    <div ref={el} className="opening">
      <div className="jr-cover">
        <div className="jr-cover__logo-slot" aria-hidden="true" />
        <div className="jr-cover__mid">
          <p className="jr-cover__eyebrow"><span>February 2027</span><i/>Thapar Institute, Patiala</p>
          <div className="jr-cover__acts">
            <a className="jr-btn jr-btn--primary" href="/live"><Icon name="radio" size={21}/>Live scores</a>
            <a className="jr-btn" href="#campus" onClick={e=>{e.preventDefault(); travelToId('campus')}}>Explore grounds <span className="jr-btn__arrow">→</span></a>
          </div>
        </div>
      </div>
      <button className="jr-hint jr-hint--hero" onClick={()=>goto(1)}><span className="jr-hint__rule" aria-hidden="true"><i/></span>Scroll to explore <span>↓</span></button>
    </div>
  </>
}

function Goodies(){
  const {data}=useFeed<Shop>('shop')
  const items=data?.items.length?data.items.slice(0,3).map(item=>({
    ...item,image:MERCH_IMAGE_BY_VARIANT[inferVariant(item.icon,item.name)]
  })):ALL_DEFAULT_DROPS.slice(0,3)
  return <section id="pass" className="sec sec--pass" aria-labelledby="goodies-h">
    <div className="sec__in rewards">
      <div>
        <SectionHead id="goodies-h" lines={['Goodies']} lede="Use your points to reserve URJA gear. Show your QR pass at the merch desk to collect it."/>
        <a href="/goodies" className="btn btn--accent">Browse goodies <span className="btn__arrow">→</span></a>
      </div>
      <div className="rewards__preview">
        {items.map(item=><a key={item.id} href="/goodies">
          <img src={item.image} alt="" loading="lazy"/><span>{item.name}</span>
        </a>)}
      </div>
    </div>
  </section>
}

function Desk(){
  const {fixtures,stale,featured}=useContext(HomeFixtures)
  const [choice,select]=useState('')
  const matches=fixtures?.filter(f=>f.status!=='cancelled').sort((a,b)=>
    Number(b.id===featured?.id)-Number(a.id===featured?.id) || Number(b.status==='live')-Number(a.status==='live')) ?? []
  const {saved}=useFavourites(!fixtures?.length)
  const available=fixtures?.length?matches:SCORECARDS
  const selected=available.find(m=>m.id===choice)?.id || saved.find(id=>available.some(m=>m.id===id)) || available[0]?.id
  return <section id="match-desk" className="sec sec--desk" aria-labelledby="desk-h">
    <div className="sec__in desk">
      <header className="desk-bhead">
        <h2 id="desk-h" className="desk-bhead__title" data-focus-target="" tabIndex={-1}>The Match Desk</h2>
        <div className="desk-bhead__acts">
          {stale && matches.length>0 && <span>Last known scores</span>}
          <a className="btn btn--accent" href={selected?matchHref(selected):'/live'}>Open Live Hub <span className="btn__arrow">→</span></a>
        </div>
      </header>
      {!fixtures && !stale ? <p>Checking for scores…</p> :
        fixtures?.length && !matches.length ? <p>No active fixtures.</p> :
        <ScorecardBoard matches={matches} selected={selected||undefined} select={select}/>}
    </div>
  </section>
}

function Festival(){
  const feed=useFixtures()
  // Start the hand-off after the header and journey have registered deep links.
  useEffect(()=>{void bootSequence()},[])
  const [pick,setPick]=useState('')
  useLayoutEffect(()=>{
    measureSlots()
    void assets.ready.then(()=>measureSlots())
  },[])
  return <HomeFixtures.Provider value={feed}>
    <Header animateLogo={false}/>
    <main id="main">
      <section className="stage" id="journey" aria-label="The evolution of Indian sports">
        <div className="stage__sticky">
          <div className="slot slot--hero" data-slot="wallHero"/>
          <div className="slot slot--chapter" data-slot="wallChapter"/>
          <div className="slot slot--copy" data-slot="copy"/>
          <StageHit/><Opening/><ChapterCopy/><EraIndex/><LiveRegion/>
        </div>
      </section>
      <Guard name="Match Desk"><Desk/></Guard>
      <Guard name="Campus"><CampusArena/></Guard>
      <Guard name="Predictions"><Predictions selected={pick} onSelect={setPick}/></Guard>
      <Guard name="Goodies"><Goodies/></Guard>
      <Guard name="Relive"><Relive/></Guard>
    </main>
    <Footer/>
    <Theatre/>
  </HomeFixtures.Provider>
}

const reduce=matchMedia('(prefers-reduced-motion: reduce)')
store.flags.reduced=reduce.matches
reduce.addEventListener('change',e=>{store.flags.reduced=e.matches})
store.flags.snap=params.snap
initView()
// Theatre owns its renderer independently. Let the shared bootstrap
// register fonts and enable the journey controls without fetching unused plates.
store.flags.webgl=false
initQuality({webgl2:false,gpu:'',software:false,maxTex:0,floatRT:false})
// Register before the first layout. URL-backed faces reuse the font preloads
// and do not need a second fetch or a later registration by the shared boot.
const faces=FONT_FILES.map(f=>{
  const face=new FontFace(f.family,'url('+f.url+')',{weight:f.weight,style:f.style,display:'swap'})
  document.fonts.add(face)
  return face.load()
})
const fonts=Promise.race([Promise.allSettled(faces),new Promise(r=>setTimeout(r,3500))])
  .then(()=>[])
window.__urjaBoot={
  photoQ:'sd', slats:store.quality.slats, nowebgl:false, onContinue:null,
  photos:Promise.resolve([]),
  fonts,
  progress:()=>1, report(){}, attach(){}, setSlats(){}, frame(){},
  done:async()=>{
    await intro.finish()
    await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()))
    getLenis()?.resize()
  }, fail:()=>window.__urjaBoot?.onContinue?.()
}
// Tune the original wheel/drag spring only for this standalone document.
const frequency=store.view.coarse?9:6.5
Object.assign(SPRING.SCROLL,{w:frequency,k:frequency**2,c:frequency*2})
registerEases()
startLoop(initScroll(),'theatre')
window.__urja={...window.__urja,store,goto,debug:debugSnapshot}
createRoot(document.getElementById('root')!).render(<Festival/>)
requestAnimationFrame(playArrivalWipe)
