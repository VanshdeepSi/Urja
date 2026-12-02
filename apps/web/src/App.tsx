// The page skeleton (DESIGN.md §6.7). Every module mount sits in a Guard (logs "[module <name> crashed]", renders
// null). The slot elements are measured by layout.ts; the scrim is styled by stage.css from F's CSS variables.
import { useEffect, useLayoutEffect, useState } from 'react'
import { store } from './core/store'
import { on } from './core/events'
import { measureSlots } from './core/layout'
import { assets } from './core/assets'
import { Guard } from './ui/Guard'
import { DebugHud } from './ui/DebugHud'
import { Header } from './chrome'
import { StageHit, CoverCopy, ChapterCopy, Rail, LiveRegion } from './journey'
import { Labels, ThrowUI } from './overlay'
import { MatchDesk, CampusArena, Predictions, FestPass, Record, Footer, Relive } from './sections'
import { Stage3D, toFallback } from './gl/Stage3D'
import { Fallback } from './gl/Fallback'

export function App() {
  const [webgl, setWebgl] = useState(store.flags.webgl)
  useEffect(() => on('webgl', () => setWebgl(store.flags.webgl)), [])
  useLayoutEffect(() => { measureSlots() }, [])
  useEffect(() => { void assets.ready.then(() => measureSlots()) }, []) // insurance against late layout (fonts, CSS)

  return (<>
    <Guard name="Header"><Header /></Guard>
    <main id="main">
      <section id="journey" className="stage" aria-label="The Evolution of Indian Sports, in four eras">
        <div className="stage__sticky">
          <div className="slot slot--hero" data-slot="wallHero" aria-hidden="true" />
          <div className="slot slot--chapter" data-slot="wallChapter" aria-hidden="true" />
          <div className="slot slot--copy" data-slot="copy" aria-hidden="true" />
          <div className="scrim" aria-hidden="true" />
          <Guard name="StageHit"><StageHit /></Guard>
          <Guard name="Labels"><Labels /></Guard>
          <Guard name="CoverCopy"><CoverCopy /></Guard>
          <Guard name="ChapterCopy"><ChapterCopy /></Guard>
          <Guard name="ThrowUI"><ThrowUI /></Guard>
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
    {store.flags.debug && <Guard name="DebugHud"><DebugHud /></Guard>}
  </>)
}
