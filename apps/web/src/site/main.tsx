// Inner pages of the URJA 2027 site (/live, /sports, /map, /gallery, /contact, /login). Lightweight: no 3D, no
// smooth-scroll engine. Each page is a lazy chunk; the shell (header, footer) is shared.
import '../styles/tokens.css'
import '../styles/base.css'
import '../sections/sections.css'
import './site.css'
import { lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { SiteHeader } from './SiteHeader'
import { SiteFooter } from './SiteFooter'
import { playArrivalWipe } from '../chrome/routeTransition'

const PAGES: Record<string, { title: string; C: React.LazyExoticComponent<() => React.JSX.Element> }> = {
  goodies: { title: 'Goodies', C: lazy(() => import('./pages/Goodies')) },
  admin: { title: 'Admin dashboard', C: lazy(() => import('./pages/Admin')) },
  move: { title: 'URJA Move', C: lazy(() => import('./pages/Move')) },
  leaderboard: { title: 'Leaderboard', C: lazy(() => import('./pages/Leaderboard')) },
  live: { title: 'Live Hub', C: lazy(() => import('./pages/LiveHub')) },
  sports: { title: 'Sports', C: lazy(() => import('./pages/Sports')) },
  map: { title: 'Campus Map', C: lazy(() => import('./pages/Map')) },
  gallery: { title: 'Gallery', C: lazy(() => import('./pages/Gallery')) },
  contact: { title: 'Contact & FAQs', C: lazy(() => import('./pages/Contact')) },
  login: { title: 'Log in', C: lazy(() => import('./pages/Login')) },
  privacy: { title: 'Privacy', C: lazy(() => import('./pages/Privacy')) },
}

const route = location.pathname.replace(/^\/|\/$/g, '')
const id = route === 'schedule' || !Object.prototype.hasOwnProperty.call(PAGES, route) ? 'sports' : route
const { title, C } = PAGES[id]
document.title = `${title} · URJA 2027 · Thapar Institute`
document.body.dataset.page = id

function Site() {
  return (
    <>
      <SiteHeader current={id} />
      <main id="main" className="site-main">
        <Suspense fallback={<div className="site-loading" aria-hidden="true" />}><C /></Suspense>
      </main>
      <SiteFooter />
    </>
  )
}
// mark the visit so Home, opened next from here, skips the loader and hero and lands on the match desk
try { sessionStorage.setItem('urja27.fromPage', '1') } catch { /* private mode */ }
createRoot(document.getElementById('root')!).render(<Site />)
playArrivalWipe()
