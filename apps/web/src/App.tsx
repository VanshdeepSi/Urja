// The page skeleton (DESIGN.md §6.7). Every module mount sits in a Guard (logs "[module <name> crashed]", renders
// null). The slot elements are measured by layout.ts; the scrim is styled by stage.css from F's CSS variables.
import { useEffect, useLayoutEffect, useState } from 'react'
import { HomeFixtures, useFixtures } from './site/fixtures'
import { store } from './core/store'
import { on } from './core/events'
import { measureSlots } from './core/layout'
import { assets } from './core/assets'
import { Guard } from './ui/Guard'
import { DebugHud } from './ui/DebugHud'
import { Header } from './chrome'
import { StageHit, CoverCopy, ChapterCopy, Rail, LiveRegion } from './journey'
import { MatchDesk, CampusArena, Predictions, Goodies, Record, Footer, Relive } from './sections'
import { Stage3D, toFallback } from './gl/Stage3D'
import { Fallback } from './gl/Fallback'

// Only the desk, score dock and prediction form need the ten-second fixture updates.
function MatchFeed({ children }: { children: React.ReactNode }) {
  const matches = useFixtures()
  return <HomeFixtures.Provider value={matches}>{children}</HomeFixtures.Provider>
}

export function App() {
  const [pickId, setPickId] = useState('')
  const [webgl, setWebgl] = useState(store.flags.webgl)
  useEffect(() => on('webgl', () => setWebgl(store.flags.webgl)), [])
  useLayoutEffect(() => { measureSlots() }, [])
  useEffect(() => { void assets.ready.then(() => measureSlots()) }, []) // insurance against late layout (fonts, CSS)

  return (<MatchFeed>
    <Guard name="Header"><Header /></Guard>
    <main id="main">
      <section id="journey" className="stage" aria-label="The Evolution of Indian Sports, in four eras">
        <div className="stage__sticky">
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
      <Guard name="MatchDesk"><MatchDesk onPredict={setPickId} /></Guard>
      <Guard name="CampusArena"><CampusArena /></Guard>
      <Guard name="Predictions"><Predictions selected={pickId} onSelect={setPickId} /></Guard>
      <Guard name="Goodies"><Goodies /></Guard>
      <Guard name="Record"><Record /></Guard>
      <Guard name="Relive"><Relive /></Guard>
    </main>
    <Guard name="Footer"><Footer /></Guard>
    {webgl
      ? <Guard name="Stage3D" onError={() => toFallback('the 3D layer crashed')}><Stage3D /></Guard>
      : <Guard name="Fallback"><Fallback /></Guard>}
    <div className="film-grain" aria-hidden="true" />
    {store.flags.debug && <Guard name="DebugHud"><DebugHud /></Guard>}
  </MatchFeed>)
}
