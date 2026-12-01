// Inner pages of the URJA 2027 site (/events, /gallery, /team, /faq, /contact, /register). Lightweight: no 3D, no
// smooth-scroll engine. Each page is a lazy chunk; the shell (header, footer) is shared.
import '../styles/tokens.css'
import '../styles/base.css'
import '../sections/sections.css'
import './site.css'
import { lazy, Suspense, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { SiteHeader } from './SiteHeader'
import { SiteFooter } from './SiteFooter'
import { playArrivalWipe } from '../chrome/routeTransition'

const PAGES: Record<string, { title: string; C: React.LazyExoticComponent<() => React.JSX.Element> }> = {
  events: { title: 'Events', C: lazy(() => import('./pages/Events')) },
  schedule: { title: 'Events', C: lazy(() => import('./pages/Events')) },
  map: { title: 'Campus Map', C: lazy(() => import('./pages/Map')) },
  gallery: { title: 'Gallery', C: lazy(() => import('./pages/Gallery')) },
  team: { title: 'Team', C: lazy(() => import('./pages/Team')) },
  faq: { title: 'FAQs', C: lazy(() => import('./pages/Faq')) },
  contact: { title: 'Contact', C: lazy(() => import('./pages/Contact')) },
  register: { title: 'Register', C: lazy(() => import('./pages/Register')) },
  privacy: { title: 'Privacy', C: lazy(() => import('./pages/Privacy')) },
}

function Site() {
  const id = location.pathname.replace(/^\/|\/$/g, '') || 'events'
  const page = PAGES[id] ?? PAGES.events
  useEffect(() => { document.title = `${page.title} · URJA 2027 · Thapar Institute`; document.body.dataset.page = id === 'schedule' ? 'events' : id }, [page, id])
  const { C } = page
  return (
    <>
      <SiteHeader current={id === 'schedule' ? 'events' : id} />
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
