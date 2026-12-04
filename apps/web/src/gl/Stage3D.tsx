// The Canvas skeleton (DESIGN.md §6.7). frameloop="never": F's loop calls R3F advance() from the gsap ticker.
// Modules mount only after assets are ready (photos decoded, fonts registered), each in its own Guard, and
// Warmup mounts last. Quality changes ('tier') re-render this component only (rare).
// Falls back to the CSS stage (toFallback) when the context stays lost for 2 s of visible time (a hidden tab's loss
// is only judged once the tab is shown again, so a phone that drops a background tab's context recovers the 3D), or
// when the render loop keeps crashing (loop.ts setRenderCrashHandler).
import { useEffect, useLayoutEffect, useState } from 'react'
import { Canvas, type RootState } from '@react-three/fiber'
import type { WebGLRenderer } from 'three'
import { store } from '../core/store'
import { on, emit } from '../core/events'
import { assets } from '../core/assets'
import { setRenderCrashHandler, requestRedraw } from '../core/loop'
import { Guard } from '../ui/Guard'
import { StageWorlds } from './worlds/StageWorlds'
import { acquireWall } from './wall/driver'
import { EmberCloud } from './cloud/EmberCloud'
import { loadHeroCloud } from './cloud/cloudLoader'
import { StageBackdrops } from './StageBackdrops'
import { Warmup } from './Warmup'
import { gfx, refreshLiveLayers } from './bus'

/** Switch the page to <Fallback/> (WebGL lost for > 2 s, or the 3D layer crashed). Never on low fps. */
export function toFallback(reason: string) {
  if (!store.flags.webgl) return
  console.error(`[webgl off] ${reason}`)
  store.flags.webgl = false
  gfx.get = null; gfx.gl = null
  emit('webgl', 0)
}

/** The CSS stage takes over after 2 s of a lost context, counted only while the page is visible: a loss while hidden
 *  (mobile browsers drop background tabs' contexts) arms a fresh 2 s window when the tab is shown again, and a restore
 *  clears it. Returns a disposer. */
export function watchContextLoss(gl: WebGLRenderer) {
  const c = gl.domElement
  let timer = 0, lost = false
  const arm = () => {
    clearTimeout(timer); timer = 0
    if (lost && !document.hidden) timer = window.setTimeout(() => toFallback('context lost for more than 2 s'), 2000)
  }
  const onLost = (e: Event) => { e.preventDefault(); lost = true; arm() } // preventDefault: allow a restore
  const onRestored = () => { lost = false; arm(); requestRedraw() }
  const onVis = () => { if (lost) arm() } // hidden: the window pauses; shown with the context still lost: a fresh 2 s
  c.addEventListener('webglcontextlost', onLost)
  c.addEventListener('webglcontextrestored', onRestored)
  document.addEventListener('visibilitychange', onVis)
  return () => {
    clearTimeout(timer)
    c.removeEventListener('webglcontextlost', onLost)
    c.removeEventListener('webglcontextrestored', onRestored)
    document.removeEventListener('visibilitychange', onVis)
  }
}

let unwatch: (() => void) | null = null
function onCreated(state: RootState) {
  gfx.get = state.get
  gfx.gl = state.gl
  state.gl.info.autoReset = false // F's loop resets once per frame, so calls/tris include post passes
  state.gl.setClearColor(0x000000, 0)
  unwatch?.()
  unwatch = watchContextLoss(state.gl)
}

export function Stage3D() {
  const [q, setQ] = useState(() => ({ ...store.quality }))
  const [ready, setReady] = useState(store.flags.assetsReady)
  useEffect(() => on('tier', () => setQ({ ...store.quality })), []) // rare decisions only
  useEffect(() => {
    if (ready) return
    let alive = true
    void assets.ready.then(() => { if (alive) setReady(true) })
    return () => { alive = false }
  }, [ready])
  useEffect(() => {
    let alive = true
    void loadHeroCloud().catch(() => {
      if (alive) toFallback('the hero point-cloud asset could not load')
    })
    return () => { alive = false }
  }, [])
  useEffect(() => () => {
    unwatch?.(); unwatch = null
    gfx.gl?.dispose()
    gfx.get = null; gfx.gl = null
  }, [])
  useEffect(() => acquireWall(store.wall.n || 10), [])
  useEffect(() => setRenderCrashHandler(reason => toFallback(reason)), [])
  useEffect(() => {
    const stageEl = document.querySelector('.stage')
    if (!stageEl || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (!entry) return
        const inView = entry.isIntersecting || entry.boundingClientRect.bottom > 0
        if (inView !== store.flags.stageInView) {
          store.flags.stageInView = inView
          if (inView) requestRedraw(0.25)
        }
      },
      { threshold: 0 }
    )
    io.observe(stageEl)
    return () => {
      io.disconnect()
      store.flags.stageInView = true
    }
  }, [])
  useLayoutEffect(() => { refreshLiveLayers() }, []) // the palette's live layers include this .gl wrapper
  const isMobile = store.view.layout === 'phone' || store.view.coarse || (typeof window !== 'undefined' && window.innerWidth <= 767)
  const cappedDpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : q.dpr || 1, 1.5)
  void isMobile
  return (
    <div className="gl" aria-hidden="true">
      <StageBackdrops />
      <Canvas frameloop="never" dpr={cappedDpr} resize={{ debounce: { resize: 200, scroll: 0 }, scroll: false }}
        gl={{ antialias: true, alpha: true, stencil: false, depth: true, powerPreference: 'high-performance' }}
        camera={{ fov: 38, near: .1, far: 120, position: [0, 1.1, 5.8] }}
        style={{ position: 'relative', zIndex: 1, pointerEvents: 'none' }}
        onCreated={onCreated}>
        {ready && <>
          <ambientLight intensity={0.65} color="#F3EADB" />
          <directionalLight position={[4.5, 5.5, 5]} intensity={2.2} color="#FFB27A" />
          <directionalLight position={[-5.5, 3.2, -4.5]} intensity={2.8} color="#E5B26B" />
          <Guard name="StageWorlds"><StageWorlds /></Guard>
          <Guard name="EmberCloud"><EmberCloud /></Guard>
          <Guard name="Warmup"><Warmup /></Guard>
        </>}
      </Canvas>
    </div>
  )
}
