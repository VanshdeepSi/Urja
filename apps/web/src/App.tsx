// The page skeleton (DESIGN.md §6.7). Every module mount sits in a Guard (logs "[module <name> crashed]", renders
// null). The slot elements are measured by layout.ts; the scrim is styled by stage.css from F's CSS variables.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { store } from './core/store'
import { on } from './core/events'
import { measureSlots } from './core/layout'
import { assets } from './core/assets'
import { Guard } from './ui/Guard'
import { DebugHud } from './ui/DebugHud'
import { Header } from './chrome'
import { StageHit, CoverCopy, ChapterCopy, Rail, LiveRegion } from './journey'
import { MatchDesk, CampusArena, Predictions, FestPass, Record, Footer, Relive } from './sections'
import { Stage3D, toFallback } from './gl/Stage3D'
import { Fallback } from './gl/Fallback'

export function App() {
  const [webgl, setWebgl] = useState(store.flags.webgl)
  const stickyRef = useRef<HTMLDivElement>(null)
  useEffect(() => on('webgl', () => setWebgl(store.flags.webgl)), [])
  useLayoutEffect(() => { measureSlots() }, [])
  useEffect(() => { void assets.ready.then(() => measureSlots()) }, []) // insurance against late layout (fonts, CSS)

  const onStageMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = stickyRef.current
    if (!el || store.flags.reduced || e.pointerType !== 'mouse' || store.stage.sHeld > 0.45) return
    const r = el.getBoundingClientRect()
    const nx = ((e.clientX - r.left) / r.width) * 2 - 1
    const ny = ((e.clientY - r.top) / r.height) * 2 - 1
    el.style.setProperty('--hx', nx.toFixed(3))
    el.style.setProperty('--hy', ny.toFixed(3))
  }
  const onStageLeave = () => {
    stickyRef.current?.style.setProperty('--hx', '0')
    stickyRef.current?.style.setProperty('--hy', '0')
  }

  return (<>
    <Guard name="Header"><Header /></Guard>
    <main id="main">
      <section id="journey" className="stage" aria-label="The Evolution of Indian Sports, in four eras">
        <div
          ref={stickyRef}
          className="stage__sticky"
          onPointerMove={onStageMove}
          onPointerLeave={onStageLeave}
        >
          <div className="slot slot--hero" data-slot="wallHero" aria-hidden="true" />
          <div className="slot slot--chapter" data-slot="wallChapter" aria-hidden="true" />
          <div className="slot slot--copy" data-slot="copy" aria-hidden="true" />
          <div className="scrim" aria-hidden="true" />
          <Guard name="StageHit"><StageHit /></Guard>
          <Guard name="CoverCopy"><CoverCopy /></Guard>
          <Guard name="ChapterCopy"><ChapterCopy /></Guard>
          <Guard name="Rail"><Rail /></Guard>
          <Guard name="LiveRegion"><LiveRegion /></Guard>
        </div>
      </section>
      <Guard name="MatchDesk"><MatchDesk /></Guard>
      <Guard name="CampusArena"><CampusArena /></Guard>
      <Guard name="Predictions"><Predictions /></Guard>
      <Guard name="FestPass"><FestPass /></Guard>
      <Guard name="Record"><Record /></Guard>
      <Guard name="Relive"><Relive /></Guard>
    </main>
    <Guard name="Footer"><Footer /></Guard>
    {webgl
      ? <Guard name="Stage3D" onError={() => toFallback('the 3D layer crashed')}><Stage3D /></Guard>
      : <Guard name="Fallback"><Fallback /></Guard>}
    <svg className="film-grain" aria-hidden="true">
      <filter id="urja-grain">
        <feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="3" stitchTiles="stitch" />
      </filter>
      <rect width="100%" height="100%" filter="url(#urja-grain)" />
    </svg>
    {store.flags.debug && <Guard name="DebugHud"><DebugHud /></Guard>}
  </>)
}
