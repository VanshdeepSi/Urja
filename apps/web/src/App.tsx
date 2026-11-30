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
import { Labels, ThrowUI } from './overlay'
import { MatchDesk, CampusArena, Predictions, FestPass, Record, Footer, Relive } from './sections'
import { Stage3D, toFallback } from './gl/Stage3D'
import { Fallback } from './gl/Fallback'

const HERO_BLADES = [
  { src: '/gallery/urja26-22-lg.webp', w: 1067, h: 1600, pos: '50% 38%', tag: '01 · TRACK', rgb: '217 115 59', depth: 1.0 },
  { src: '/gallery/urja26-23-lg.webp', w: 1067, h: 1600, pos: '48% 34%', tag: '02 · FLIGHT', rgb: '124 127 230', depth: -1.4 },
  { src: '/gallery/urja26-03-lg.webp', w: 1600, h: 1067, pos: '44% 38%', tag: '03 · CREASE', rgb: '91 155 242', depth: 1.6 },
  { src: '/gallery/urja26-12-lg.webp', w: 1600, h: 1065, pos: '50% 36%', tag: '04 · ROAR', rgb: '227 172 79', depth: -0.9 },
] as const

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
          <div className="hero-veil" aria-hidden="true" />
          <svg className="hero-arcs" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <path d="M-80 790 Q 520 590 1520 680" fill="none" stroke="rgb(229 138 85 / .16)" strokeWidth="1.25" />
            <path d="M-80 835 Q 540 635 1520 735" fill="none" stroke="rgb(243 234 219 / .09)" strokeWidth="1" strokeDasharray="6 10" />
          </svg>
          <div className="hero-mosaic" aria-hidden="true">
            <div className="hero-mosaic__grid">
              {HERO_BLADES.map((pane, idx) => (
                <div
                  key={pane.src}
                  className={`hero-blade hero-blade--${idx}`}
                  data-blade={idx + 1}
                  style={{ '--idx': idx, '--depth': pane.depth, '--era-rgb': pane.rgb } as React.CSSProperties}
                >
                  <img
                    src={pane.src}
                    width={pane.w}
                    height={pane.h}
                    alt=""
                    loading="eager"
                    decoding="async"
                    style={{ objectPosition: pane.pos }}
                  />
                  <span className="hero-blade__cap">{pane.tag}</span>
                </div>
              ))}
            </div>
            <div className="hero-mosaic__base">
              <span>TIET PATIALA · 400M SYNTHETIC TRACK</span>
              <span>LANE 01 — 08</span>
            </div>
          </div>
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
