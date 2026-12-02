// Boot (F): flags → view/U → WebGL probe + tier → eases → Lenis → the single loop → React → assets/preloader.
import './styles/tokens.css'
import './styles/base.css'
import './styles/stage.css'
import { createRoot } from 'react-dom/client'
import { store } from './core/store'
import { params } from './core/params'
import { initView } from './core/layout'
import { probeGL, initQuality } from './core/quality'
import { initScroll, goto } from './core/scroll'
import { startLoop, registerEases, debugSnapshot, addSystem } from './core/loop'
import { bootSequence } from './core/assets'
import { playArrivalWipe } from './chrome/routeTransition'
import { App } from './App'

const f = store.flags
f.debug = params.debug
f.snap = params.snap
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
f.reduced = reduced.matches
reduced.addEventListener('change', e => { f.reduced = e.matches })

initView()
const probe = probeGL()
f.webgl = probe.webgl2 && !params.nowebgl && !window.__urjaBoot?.nowebgl
initQuality(probe)
registerEases()
const lenis = initScroll()
startLoop(lenis)
window.__urja = { ...window.__urja, store, goto, debug: debugSnapshot }
if (params.debug) window.__urja.addSystem = addSystem

createRoot(document.getElementById('root')!).render(<App />)
// open the shutter straight away (the TV loader, if it plays, is underneath; it must not wait behind a black veil)
requestAnimationFrame(playArrivalWipe)
void bootSequence()
