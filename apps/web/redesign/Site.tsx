import '../src/styles/tokens.css'
import '../src/styles/base.css'
import '../src/sections/sections.css'
import '../src/site/site.css'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { useSession } from '../src/site/auth'
import { FAQS, NAV } from '../src/site/data'
import { CREDITS } from '../src/core/content'
import { ERA_LETTERS } from '../src/sections/FooterSportsArt'
import { SpotlightFinder } from '../src/chrome/SpotlightFinder'
import { ThemeSwitch } from '../src/chrome/ThemeSwitch'
import { playArrivalWipe } from '../src/chrome/routeTransition'
import { Icon } from './Icons'
import './festival.css'
import './pages.css'

const pages = {
  home: () => null,
  live: lazy(() => import('./Live')),
  predictions: lazy(() => import('./Picks')),
  leaderboard: lazy(() => import('../src/site/pages/Leaderboard')),
  move: lazy(() => import('../src/site/pages/Move')),
  sports: lazy(() => import('../src/site/pages/Sports')),
  goodies: lazy(() => import('../src/site/pages/Goodies')),
  map: lazy(() => import('../src/site/pages/Map')),
  gallery: lazy(() => import('../src/site/pages/Gallery')),
  contact: lazy(() => import('../src/site/pages/Contact')),
  login: lazy(() => import('../src/site/pages/Login')),
  privacy: lazy(() => import('../src/site/pages/Privacy')),
  admin: lazy(() => import('../src/site/pages/Admin')),
}
const extras = [
  { id: 'predictions', label: 'Predictions', href: '/predictions' },
  { id: 'map', label: 'Campus map', href: '/map' },
  { id: 'journey', label: 'The four eras', href: '/#aadi' },
  { id: 'zone', label: 'Match desk', href: '/#match-desk' },
]
const path = location.pathname.replace(/^\/|\/$/g, '')
const redirects: Record<string,string> = {
  campus: '/#campus', checkin: '/#campus', 'check-in': '/#campus', schedule: '/sports#day',
  team: '/contact', faq: '/contact#faq', events: '/sports', register: '/login',
}
const route = (Object.hasOwn(pages,path) ? path : 'home') as keyof typeof pages
const Page = pages[route]
const title = [...NAV, ...extras].find(p => p.id === route)?.label ?? path
if (route !== 'home') document.title = title.charAt(0).toUpperCase() + title.slice(1) + ' · URJA ’27'
document.body.dataset.page = route
const timing = FAQS.find(item => item.q === 'When is URJA 2027?')
if (timing) timing.a = 'URJA takes place in February 2027 at Thapar Institute, Patiala. Exact dates will be announced here.'

function Header() {
  const [search, setSearch] = useState(false)
  const menu = useRef<HTMLDialogElement>(null)
  const account = useSession() ? 'Account' : 'Log in'
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        menu.current?.close()
        setSearch(s => !s)
      }
    }
    window.addEventListener('keydown', keys)
    return () => { window.removeEventListener('keydown', keys) }
  }, [])
  const links = (mobile = false) => (mobile ? [...NAV, ...extras] : NAV).map(p =>
    <a key={p.id} href={p.href} aria-current={p.id === route ? 'page' : undefined} onClick={() => menu.current?.close()}>
      {p.id === 'live' && <span className="signal" />}{p.label}
      {mobile && <Icon name="upRight" size={17} />}
    </a>)
  return <>
    <header className="mast">
      <a className="skip" href="#main">Skip to content</a>
      <div className="mast-line frame">
        <a className="brand" href="/" aria-label="URJA 2027 home">
          <img src="/images/urja27-official-logo.webp" width="132" height="74" alt="URJA ’27" />
        </a>
        <nav aria-label="Main">{links()}</nav>
        <div className="tools">
          <button className="tool" aria-label="Search festival" title="Search (Ctrl or ⌘ K)" onClick={() => setSearch(true)}><Icon name="search" /></button>
          <ThemeSwitch />
          <a href="/login" className="account">{account}<Icon name="upRight" size={16} /></a>
          <button className="tool menu-toggle" aria-label="Open menu" aria-haspopup="dialog" onClick={() => menu.current?.showModal()}><Icon name="menu" size={24} /></button>
        </div>
      </div>
    </header>
    <dialog className="nav-drawer" aria-label="Festival menu" ref={menu}>
      <div><b>URJA ’27</b><button className="tool" aria-label="Close menu" onClick={() => menu.current?.close()}><Icon name="close" /></button></div>
      <nav aria-label="Festival">{links(true)}</nav>
      <a href="/login">{account}<Icon name="person" /></a>
    </dialog>
    <SpotlightFinder open={search} onClose={() => setSearch(false)} />
    <nav className="shortcut-row" aria-label="Match day">
      {([['home','home','Home'],['live','radio','Live Hub'],['predictions','pick','Predict'],
        ['leaderboard','prize','Ranks'],['sports','ball','Sports']] as const).map(([id,icon,label]) =>
        <a key={id} href={id==='home' ? '/' : '/'+id} aria-current={id===route ? 'page' : undefined}><Icon name={icon} size={19}/>{label}</a>)}
    </nav>
  </>
}

function Footer(){
  const [hover,setHover] = useState<number|null>(null)
  const active = hover === null ? null : ERA_LETTERS[hover]
  const ticker = 'Aadi  ·  Virasat  ·  Udaan  ·  Vijay  ·  Thapar Institute, Patiala  ·  URJA ’27  ·  '
  return <footer className="foot">
    <div className="foot__ticker" aria-hidden="true">
      <div className="foot__ticker-track"><span>{ticker.repeat(3)}</span><span>{ticker.repeat(3)}</span></div>
    </div>
    <div className="foot__in">
      <div className="foot__row">
        <p className="foot__line">See you in February.<br/><em>Thapar Institute, Patiala.</em></p>
        <nav className="foot__nav" aria-label="Footer">
          {[...NAV, ...extras, {id:'login',href:'/login',label:'Account'}].map(p => <a key={p.id} href={p.href}>{p.label}</a>)}
        </nav>
        <button className="foot__up" aria-label="Back to top" onClick={()=>window.scrollTo({top:0})}><Icon name="up" size={24}/></button>
      </div>
      <div className="foot__brand">
        <div className="foot__arena">
          <div className="foot__word"><div className="foot__mask"><div className="foot__letters">
            {ERA_LETTERS.map((era,i)=><a key={era.id} aria-label={'Open '+era.era} className={'foot__ch foot__ch--'+i}
              href={'/#'+era.id} onFocus={()=>setHover(i)} onBlur={()=>setHover(null)}
              onMouseEnter={()=>setHover(i)} onMouseLeave={()=>setHover(null)}
              style={{backgroundImage:'url('+era.photo+')',backgroundPosition:era.pos}}>{era.ch}</a>)}
          </div></div></div>
        </div>
        <p className="foot__caption">{active ? active.era+' · '+active.sub : 'Select a letter to enter an era'}</p>
      </div>
      <div className="foot__base">
        <span>URJA ’27 · Annual sports festival</span>
        <a href="/privacy">Privacy</a>
        <details className="foot__credits">
          <summary>Credits &amp; licences</summary>
          <div className="foot__cols">
            <ul className="credits">{CREDITS.map(c=><li key={c.era} className="credit"><span>{c.era}</span>
              <span><a href={c.source}>{c.work}</a> by {c.by} · <a href={c.licenceUrl}>{c.licence}</a></span></li>)}
              <li className="foot__fine">Crops and colour grading under the respective CC BY-SA licences. Festival photos from URJA ’26.</li>
            </ul>
            <p className="foot__fine">Barlow Condensed, DM Sans, Instrument Serif, Archivo Black and IBM Plex Mono · SIL Open Font License</p>
          </div>
        </details>
      </div>
    </div>
  </footer>
}

function Site() {
  return <>
    <Header />
    <main id="main" className="site-main" tabIndex={-1}>
      <Suspense fallback={<div className="waiting" role="status">Loading {title}…</div>}><Page /></Suspense>
    </main>
    <Footer />
  </>
}

if (route==='home' && !Object.hasOwn(redirects,path)) {
  location.replace('/')
} else if (Object.hasOwn(redirects,path)) {
  const url = new URL(redirects[path], location.origin)
  url.search = location.search
  location.replace(url)
} else if (route === 'live' && location.hash === '#leaderboard') {
  location.replace('/leaderboard')
} else {
  createRoot(document.getElementById('root')!).render(<Site />)
  playArrivalWipe()
}
