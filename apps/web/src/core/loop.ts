// The frame-loop bridge (DESIGN.md §6.5): ONE gsap.ticker rAF drives Lenis → phased systems → ScrollTrigger.update
// (before 'physics') → R3F advance (<Canvas frameloop="never">). Settled 30 fps throttle; visibility pause.
//
// addSystem(phase, fn, name?) — fn(t, dt) runs every tick in its phase (dt ≤ 1/20 s). Returns an unregister fn.
// Canonical names give a fixed order inside a phase (lower first; unnamed / unknown = 50, then registration order):
//   input:   'layout' 0 (F) · 'input' 10 (M1)            motion: 'fsm' 10 (M1)
//   stage:   'stage' 0 (F)
//   physics: 'wall' 10 (M2) · 'strips' 11 (M2) · 'monument' 12 (M2) · 'emitter' 20 (M3) · 'throw' 30 (M4)
//   world:   'bus' 0 (F) · 'camera' 10 (M3)
//   dom:     'copy' 10 (M1) · 'labels' 20 (M4) · 'css' 30 (F) · 'boot' 90 (F) · 'hud' 95 (F)
// store.wall (turn / strip / omega …) is published by M2's 'wall' and 'strips' systems (driver.ts, ref-counted by the 3D
// Wall and the CSS wall), so it is written on every path, with or without WebGL.
// A system that throws is logged once as "[system <phase>:<name> crashed]" and removed; the loop keeps going.
// A render that keeps throwing (a useFrame / effect inside advance()) is not retried forever: after 10 consecutive
// failures, or .5 s of them, the crash handler (Stage3D: toFallback) switches the page to the CSS stage.
// Desk rest: at the s = 5 rest the match desk covers the canvas and nothing on it can change until the stage moves,
// so advance() is skipped and the last frame stays on screen (.gl stays visible; the 5.02 visibility pause is
// separate). Any input that moves the page (the FSM leaves idle), sRaw < 4.99, a throw, or anything that invalidates
// the canvas (resize, quality change, tab shown, context restored: requestRedraw) renders again.
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { CustomEase } from 'gsap/CustomEase'
import { advance } from '@react-three/fiber'
import type Lenis from 'lenis'
import { store } from './store.ts'
import { on } from './events.ts'
import { EASE } from './motion.ts'
import { sampleFrame } from './quality.ts'
import { layoutSystem } from './layout.ts'
import { readStage } from './scroll.ts'
import { gfx, busSystem, cssVarsSystem } from '../gl/bus.ts'

export type Phase = 'input' | 'motion' | 'stage' | 'physics' | 'world' | 'dom'
type Sys = (t: number, dt: number) => void
interface Entry { f: Sys; name: string; order: number; dead: boolean }
const ORDER: Phase[] = ['input', 'motion', 'stage', 'physics', 'world', 'dom']
const sys: Record<Phase, Entry[]> = { input: [], motion: [], stage: [], physics: [], world: [], dom: [] }
const ORDER_HINT: Record<string, number> = {
  layout: 0, input: 10, fsm: 10, stage: 0, wall: 10, strips: 11, monument: 12, emitter: 20, throw: 30,
  bus: 0, camera: 10, copy: 10, labels: 20, css: 30, boot: 90, hud: 95,
}
const named = new Map<string, number>()

export function addSystem(p: Phase, f: Sys, name = '') {
  const e: Entry = { f, name, order: ORDER_HINT[name] ?? 50, dead: false }
  const l = sys[p]
  let i = l.length
  while (i > 0 && l[i - 1].order > e.order) i--
  l.splice(i, 0, e)
  if (name) named.set(name, (named.get(name) ?? 0) + 1)
  return () => kill(p, e)
}
function kill(p: Phase, e: Entry) {
  if (e.dead) return
  e.dead = true
  if (e.name) named.set(e.name, Math.max(0, (named.get(e.name) ?? 1) - 1))
  if (inTick) reaped.push({ p, e })
  else { const j = sys[p].indexOf(e); if (j >= 0) sys[p].splice(j, 1) }
}
/** True while at least one system with this name is registered. */
export const hasSystem = (name: string) => (named.get(name) ?? 0) > 0

const IDLE_SETTLE_S = 0.12 // 120ms epsilon settle -> throttle idle cadence (~15 fps), deep-sleep past 0.85s
const IDLE_GL_INTERVAL_S = 0.066 // ~15 fps when recently settled
const DEEP_IDLE_DELAY_S = 0.85
const DEEP_IDLE_INTERVAL_S = 1.0 // 1 fps resting heartbeat (essentially 0% idle CPU); instant 0ms wakeup on input

let lastMotionAt = 0
let lastIdleGlAt = -1
let wakeWallMs = 0
const isSettledIdle = (t: number) => {
  const st = store.stage
  return performance.now() >= wakeWallMs &&
    st.mode === 'idle' &&
    Math.abs(st.s - st.sDamped) < 0.0005 &&
    Math.abs(st.s - st.sPal) < 0.0005 &&
    Math.abs(st.velocity) < 0.0005 &&
    Math.abs(st.overshoot) < 0.0005 &&
    !store.throw.active &&
    t - store.pointer.lastMove > IDLE_SETTLE_S &&
    t >= redrawUntil
}

let glTime = 0, pendingGl = 0, inTick = false
const reaped: { p: Phase; e: Entry }[] = []

function runPhase(p: Phase, t: number, dt: number) {
  const l = sys[p]
  for (let i = 0; i < l.length; i++) {
    const e = l[i]
    if (e.dead) continue
    try { e.f(t, dt) } catch (err) {
      console.error(`[system ${p}:${e.name || 'anonymous'} crashed]`, err)
      kill(p, e)
    }
  }
}

let advanceErrors = 0, libErrors = 0
// consecutive advance() failures: count and the time of the first (performance.now ms)
let failRun = 0, failSince = 0
let renderCrash: ((reason: string) => void) | null = null
/** Stage3D registers the switch to the CSS stage here (a callback, not an import: no loop → Stage3D → assets → loop
 *  cycle). Returns an unregister fn. */
export function setRenderCrashHandler(f: (reason: string) => void) {
  renderCrash = f
  return () => { if (renderCrash === f) renderCrash = null }
}

function renderGL() {
  const get = gfx.get, gl = gfx.gl
  if (!get || !gl) return
  const st = get()
  if (!st.internal.active || !st.gl) return
  gl.info.reset()
  try { advance(glTime, true, st) } catch (err) {
    if (advanceErrors++ < 3) console.error('[render crashed]', err)
    const now = performance.now()
    if (failRun++ === 0) failSince = now
    if (failRun >= 10 || now - failSince >= 500) { failRun = 0; renderCrash?.('the render loop keeps crashing') }
    return
  }
  failRun = 0
  gfx.calls = gl.info.render.calls; gfx.tris = gl.info.render.triangles; gfx.renders++
  const c = gl.domElement
  drawnW = c.width; drawnH = c.height
}

// ---- desk rest (see the header) ------------------------------------------------------------------------------------
let redrawUntil = 0, drawnW = 0, drawnH = 0, deskRested = false
/** Render for a moment even at the desk rest: the canvas content is stale or was cleared. */
export function requestRedraw(seconds = .5) { redrawUntil = Math.max(redrawUntil, store.time.t + seconds) }
function deskRest(): boolean {
  const st = store.stage, c = gfx.gl?.domElement
  return st.sRaw >= 4.99 && st.mode === 'idle' && !store.wall.moving && !store.throw.active &&
    st.sDamped === st.s && st.sPal === st.s && store.flags.firstFrame && store.time.t >= redrawUntil &&
    !!c && c.width === drawnW && c.height === drawnH // a resized canvas is blank until drawn again
}

function tick(time: number, deltaMs: number) {
  if (!store.flags.visible) return
  const t0 = performance.now()
  const dt = Math.min(deltaMs / 1000, 1 / 20)
  store.time.t = time; store.time.dt = dt; store.time.frame++

  const f = store.flags
  const settled = isSettledIdle(time)
  if (!settled) {
    lastMotionAt = time
  } else if (time - lastMotionAt >= IDLE_SETTLE_S) {
    const interval = (time - lastMotionAt >= DEEP_IDLE_DELAY_S) ? DEEP_IDLE_INTERVAL_S : IDLE_GL_INTERVAL_S
    if (lastIdleGlAt >= 0 && time - lastIdleGlAt < interval) return
    lastIdleGlAt = time
  }

  inTick = true
  try { lenisRef!.raf(time * 1000) } catch (err) { if (libErrors++ < 3) console.error('[lenis crashed]', err) }
  for (let pi = 0; pi < ORDER.length; pi++) {
    const p = ORDER[pi]
    if (p === 'physics') {
      try { ScrollTrigger.update() } catch (err) { if (libErrors++ < 3) console.error('[ScrollTrigger crashed]', err) }
    }
    runPhase(p, time, dt)
  }
  inTick = false
  if (reaped.length) {
    for (let i = 0; i < reaped.length; i++) { const { p, e } = reaped[i], j = sys[p].indexOf(e); if (j >= 0) sys[p].splice(j, 1) }
    reaped.length = 0
  }
  pendingGl += dt
  deskRested = false
  if (!f.webgl || !f.renderActive || !f.visible) return
  if ((deskRested = deskRest())) return
  glTime += Math.min(pendingGl, 1 / 12) // R3F useFrame delta = time since last rendered frame
  pendingGl = 0
  renderGL()
  if (!settled && f.preloaderDone) sampleFrame(time, deltaMs, performance.now() - t0)
}

let lenisRef: Lenis | null = null
let started = false

/** Register the GSAP eases 'reveal' and 'travel' (motion.ts EASE). */
export function registerEases() {
  gsap.registerPlugin(CustomEase)
  CustomEase.create(EASE.reveal.ease, EASE.reveal.path)
  CustomEase.create(EASE.travel.ease, EASE.travel.path)
}

export function startLoop(lenis: Lenis) {
  if (started) return
  started = true
  lenisRef = lenis
  addSystem('input', layoutSystem, 'layout')
  addSystem('stage', readStage, 'stage')
  addSystem('world', busSystem, 'bus')
  addSystem('dom', cssVarsSystem, 'css')
  gsap.ticker.lagSmoothing(0) // the page's only rAF
  gsap.ticker.add(tick)
  const vis = () => { store.flags.visible = !document.hidden; if (!document.hidden) { wakeWallMs = performance.now() + 250; requestRedraw() } }
  document.addEventListener('visibilitychange', vis)
  vis()
  const wake = () => { wakeWallMs = performance.now() + 250; lastIdleGlAt = -1 }
  for (const ev of ['wheel', 'scroll', 'pointermove', 'pointerdown', 'touchstart', 'keydown'] as const) {
    window.addEventListener(ev, wake, { passive: true })
  }
  const redraw = () => { wake(); requestRedraw() }
  on('resize', redraw); on('tier', redraw); on('ready', redraw)
}

/** Snapshot for QA (window.__urja.debug()). */
export function debugSnapshot(): Record<string, unknown> {
  const st = store.stage, q = store.quality, f = store.flags
  return {
    s: +st.s.toFixed(4), sRaw: +st.sRaw.toFixed(4), sDamped: +st.sDamped.toFixed(4), sPal: +st.sPal.toFixed(4), mode: st.mode,
    tier: q.tier, locked: q.locked, dpr: q.dpr, msaa: q.msaa, bloom: q.bloom, slats: q.slats, photo: q.photo, gpu: q.gpu,
    calls: gfx.calls, tris: gfx.tris, renders: gfx.renders, frame: store.time.frame, deskRest: deskRested,
    webgl: f.webgl, reduced: f.reduced, snap: f.snap, compiled: f.compiled, firstFrame: f.firstFrame,
    preloaderDone: f.preloaderDone, assetsReady: f.assetsReady, fontsReady: f.fontsReady, renderActive: f.renderActive,
    U: store.view.U, h: store.view.h, layout: store.view.layout, progress: +store.load.progress.toFixed(3),
    wall: hasSystem('wall'),
    systems: Object.fromEntries(ORDER.map(p => [p, sys[p].map(e => e.name || 'anonymous')])),
  }
}
