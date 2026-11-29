// M2 runtime: owns the wall + strip simulations, registers the 'wall' (physics 10) and 'strips' (physics 11) systems
// and publishes store.wall every tick (turn, omega, turnMean, spin, moving, introDone, strip). Shared by the 3D Wall
// and the CSS fallback wall (ref-counted: the first acquire registers, the last release unregisters). Renderers read
// `wallRt` (GL uploads happen in their own useFrame; nothing here touches the DOM or GL).
// The strips are no longer drawn (LD2 removed the backdrop numerals): store.wall.strip still carries the STRIP-spring
// wave waveTarget(min(s, 4), x, 1, 0) that M1's AADI title letters flip on over s 0–1 (journey/flip.ts).
//
// Inputs read (never written): store.stage (sRaw, s, sHeld, overshoot, origin, mode, rest, target, velocity),
// store.pointer (x, y, kind, down, lastMove, tapT, tapU), store.slots.wall, store.view, store.flags (reduced,
// preloaderDone, interacted).
// The wall turns on sRaw (physics.ts driveWave: speed-limited, one sweep for jumps of 2+ chapters); the rubber band
// past either end (stage.overshoot) is not a turn: it leans the whole wall toward the pull and twists every prism a
// little (wallRt.twist, added to β at render, never to θ), and both return with the overshoot on M1's UI spring. So an
// over-drag never fans the wall, lights the exit glow, or moves store.wall.turn (the copy and the throw read it).
import { addSystem } from '../../core/loop'
import { store, STRIPS } from '../../core/store'
import { DAMP, REDUCED, TIMED, INPUT } from '../../core/motion'
import { damp, clamp, smoothstep } from '../../core/math'
import { SWEEP } from '../../core/wave'
import {
  createWallSim, stepWall, updateReveal, publishWall, seedFromTurn, addBrush, tapRipple, createWaveDrive, driveWave,
  createStrips, stepStrips, createFade, fadeTarget, stepFade, fadeTime, INTRO, HALF_PI, type WallSim, type WaveDrive,
  type WaveIn,
} from './physics'

const DEG = Math.PI / 180
/** Shimmer: a ghost brush sweeps the cover wall right → left every 7 s until the first input (time-driven). */
const SHIMMER = { period: TIMED.shimmer, sweep: 0.95, gain: 7.5, firstAfter: 1.6 } as const
const INTRO_DELAY = 0.08 // s after the preloader is gone (its crossfade already match-cut the bars into the barcode)
/** Reduced motion: faces / strip crossfade durations (DESIGN.md §5.5: .22–.35 s), 95% done at these times. */
const FADE = { wall: 0.3, strips: REDUCED.fadeLong } as const
/** Reduced motion shows whole chapters: the nearest rest (the copy, rail and line switch at the same midpoints, M1
 *  flip.stepFade / M4 tickLine), so a page left between rests never shows a double exposure next to one chapter's copy.
 *  Wall layers 0..3 = AADI..VIJAY (the cover shows AADI); strip rests 0..4 = cover..VIJAY. */
const wallRest = (s: number) => clamp(Math.round(s), 1, 4) - 1
const wordRest = (s: number) => clamp(Math.round(s), 0, 4)
/** The rubber band's pose per unit of overshoot (|overshoot| < .5): the wall yaws toward the pull, the prisms twist. */
const RUBBER = { leanDeg: -8, twistDeg: -12 } as const

export const wallRt = {
  sim: null as WallSim | null,
  /** the targets' driver: speed limit, multi-chapter sweeps, hand-overs (physics.ts driveWave) */
  drive: null as WaveDrive | null,
  strips: createStrips(STRIPS),
  /** reduced motion: wall layers 0..3 (AADI..VIJAY) and the strip rests 0..4 crossfade instead of turning */
  fade: createFade(4, 0),
  sFade: createFade(5, 0),
  reduced: false,
  /** intro: start time (sim clock), elapsed, done */
  introStart: -1, tIntro: 0, introDone: false,
  /** 0→1 fade-in of the faces under reduced motion (no flip) */
  revealAll: 0,
  /** whole-wall lean (rad, yaw: the drag's, plus the rubber band's toward the pull), spec-light tilt toward the pointer
   *  (−1..1), exit fan glow 0..1, rubber-band prism twist (rad, added to every rendered angle θ + β, never to θ) */
  lean: 0, specX: 0, specY: 0, fanGlow: 0, twist: 0,
  /** bumped whenever the sim state changed (renderers upload only then) */
  version: 0,
  /** debug: last measured brush speed (wall widths / s) */
  brushVu: 0,
  /** debug: frames in which a brush torque was applied, and pointer samples seen */
  brushFrames: 0, brushSamples: 0,
}

let refs = 0
let offs: (() => void)[] = []
let lastTapT = -1, lastMoveT = -1, lastU = NaN, vuRaw = 0, inputSeen = false, wasReduced = false
let shimmerT0 = -1, dragLean = 0
const waveIn: WaveIn = { s: 0, origin: 1, rest: 0, target: NaN, idle: true, vmax: SWEEP.vmax }
/** The sim clock: Σ dt (F caps dt at 1/20 s). Intro, shimmer and ripple run on it, so on a slow device (or SwiftShader)
 *  the choreography plays slower instead of collapsing into lockstep. */
let simT = 0

function ensureSim(n: number) {
  const w = store.wall
  if (wallRt.sim && wallRt.sim.n === n) return
  const sim = createWallSim(n)
  // A late start (HMR, WebGL → CSS fallback at runtime) continues from what is on screen instead of replaying the intro.
  if (store.flags.preloaderDone) { seedFromTurn(sim, w.turn, Math.max(1, w.n)); wallRt.introStart = -10; wallRt.introDone = true }
  wallRt.sim = sim
  wallRt.drive = createWaveDrive(n)
}

/** Use the wall simulation with n slats. Returns the release function. */
export function acquireWall(n: number): () => void {
  ensureSim(n)
  if (refs++ === 0) {
    lastTapT = store.pointer.tapT
    lastMoveT = store.pointer.lastMove
    inputSeen = false
    wasReduced = store.flags.reduced
    fadeTarget(wallRt.fade, wallRest(store.stage.s)); wallRt.fade.w.set(wallRt.fade.tg)
    fadeTarget(wallRt.sFade, wordRest(store.stage.s)); wallRt.sFade.w.set(wallRt.sFade.tg)
    offs = [addSystem('physics', wallSystem, 'wall'), addSystem('physics', stripSystem, 'strips')]
    attachDebug()
  }
  let released = false
  return () => {
    if (released) return
    released = true
    if (--refs > 0) return
    offs.forEach(f => f()); offs = []
    store.wall.n = store.quality.slats // back to the boot slat count (the CSS wall publishes 16 / 12)
  }
}

// ---- 'wall' (physics 10) -----------------------------------------------------------------------------------------
function wallSystem(now: number, dt: number) {
  const sim = wallRt.sim
  if (!sim) return
  simT += dt
  const t = simT // sim clock (intro, shimmer, ripple); pointer timing stays on the ticker clock (`now`)
  const st = store.stage, f = store.flags, p = store.pointer, w = store.wall
  const reduced = f.reduced
  // intro clock
  // the intro starts once the preloader is gone AND the 3D barcode is on screen: the preloader exits by ~3.2 s even
  // when shaders compile late, and the flip must not play to a canvas that has not drawn yet (no canvas: CSS wall)
  if (wallRt.introStart < 0 && wallRt.introStart !== -10 && f.preloaderDone && (f.firstFrame || !f.webgl)) {
    wallRt.introStart = t + INTRO_DELAY
  }
  const tIntro = wallRt.introStart === -10 ? 99 : wallRt.introStart < 0 ? 0 : Math.max(0, t - wallRt.introStart)
  wallRt.tIntro = tIntro
  // the shimmer invites a first touch: it stops for good on real engagement (M1's input flag, scrolling, a tap, or a
  // mouse brushing the wall), not on a mouse merely crossing the page
  if (!inputSeen) inputSeen = f.interacted || st.sRaw > 0.01 || st.mode !== 'idle' || p.tapT !== lastTapT ||
    (p.overWall && p.lastMove !== lastMoveT && p.lastMove > 0)

  // live switch between reduced and full motion: continue from what is on screen
  if (reduced !== wasReduced) {
    if (reduced) {
      fadeTarget(wallRt.fade, clamp(w.turnMean - 1, 0, 3)); wallRt.fade.w.set(wallRt.fade.tg)
      fadeTarget(wallRt.sFade, clamp(store.stage.s, 0, 4)); wallRt.sFade.w.set(wallRt.sFade.tg)
    } else {
      const th = -HALF_PI * wallRt.fade.mean
      sim.th.fill(th); sim.om.fill(0); sim.be.fill(0); sim.bv.fill(0); sim.reveal.fill(1)
      wallRt.introDone = true
      if (wallRt.drive) wallRt.drive.s = NaN // the turn resumes from the stage as it is (no sweep from a stale input)
    }
    wasReduced = reduced
  }
  wallRt.reduced = reduced

  if (reduced) {
    // θ stays 0; the rest layers crossfade to the nearest chapter (critically damped, 95% in .3 s). turn publishes the
    // displayed era so the copy (M1) still follows the wall.
    fadeTarget(wallRt.fade, wallRest(st.sRaw))
    stepFade(wallRt.fade, dt, fadeTime(FADE.wall))
    if (f.preloaderDone) wallRt.revealAll = damp(wallRt.revealAll, 1, REDUCED.fade / 2, dt)
    if (wallRt.revealAll > 0.999) wallRt.revealAll = 1
    const turn = wallRt.fade.mean + 1, n = sim.n
    for (let i = 0; i < n; i++) { w.turn[i] = turn; w.omega[i] = 0 }
    w.n = n; w.turnMean = turn; w.spin = 0
    w.moving = wallRt.fade.moving || (f.preloaderDone && wallRt.revealAll < 1)
    wallRt.lean = 0; wallRt.specX = 0; wallRt.specY = 0
    wallRt.fanGlow = 0; wallRt.twist = 0
    if (!wallRt.introDone && wallRt.revealAll >= 1) wallRt.introDone = true
    w.introDone = wallRt.introDone
    wallRt.version++
    return
  }

  // the targets: from sRaw (the rubber band is the pose below, not a turn); a snap's target lets a jump of 2+ chapters
  // sweep once instead of stacking a wave per chapter
  const wi = waveIn
  wi.s = st.sRaw; wi.origin = st.origin; wi.rest = st.rest; wi.target = st.mode === 'snapping' ? st.target : NaN
  wi.idle = st.mode === 'idle'
  wi.vmax = st.mode === 'snapping' ? SWEEP.vmax : SWEEP.vmaxFree
  if (!wallRt.drive || wallRt.drive.p.length !== sim.n) wallRt.drive = createWaveDrive(sim.n)
  driveWave(sim, wallRt.drive, wi, tIntro, dt)

  // brush: a mouse sweeping over the wall twists the slats under it (β). M1 hit-tests the wall (overWall, wallU);
  // the speed is measured here in wall widths / s between pointer samples (ticker clock)
  let vu = 0
  if (p.kind === 'mouse' && !p.down && p.overWall) {
    const u = p.wallU
    if (p.lastMove !== lastMoveT) {
      const gap = p.lastMove - lastMoveT
      vuRaw = !Number.isNaN(lastU) && gap > 1e-4 ? (u - lastU) / gap : 0 // a long pause just reads as a slow first sample
      lastU = u; lastMoveT = p.lastMove; wallRt.brushSamples++
    } else if (now - p.lastMove > 0.06) vuRaw = 0
    vu = clamp(vuRaw, -12, 12)
    if (vu) { addBrush(sim, u, vu); wallRt.brushFrames++ }
  } else { lastU = NaN; lastMoveT = p.lastMove; vuRaw = 0 }
  wallRt.brushVu = vu

  // tap ripple (M1 writes tapT = store.time.t and tapU = wall u)
  if (p.tapT !== lastTapT) {
    lastTapT = p.tapT
    if (p.tapT >= 0 && p.tapU > -0.05 && p.tapU < 1.05 && wallRt.introDone) tapRipple(sim, t, clamp(p.tapU, 0, 1))
  }

  // shimmer: every 7 s on the cover until the first input (a ghost brush, right → left: the next era peeks through)
  if (wallRt.introDone && !inputSeen && st.sRaw < 0.01) {
    if (shimmerT0 < 0) shimmerT0 = t + SHIMMER.firstAfter
    const ts = t - shimmerT0
    if (ts >= 0) {
      const ph = ts % SHIMMER.period
      if (ph < SHIMMER.sweep) {
        const span = 1.3, vsh = -span / SHIMMER.sweep
        addBrush(sim, 1.15 - span * (ph / SHIMMER.sweep), vsh, SHIMMER.gain)
      }
    }
  }

  const fan = smoothstep(4, 4.35, st.sRaw)
  stepWall(sim, dt, fan, t)
  updateReveal(sim, tIntro >= INTRO.end + 0.6)
  if (!wallRt.introDone && tIntro >= INTRO.end && (sim.maxOmega < 0.3 || tIntro > INTRO.end + 0.8)) wallRt.introDone = true
  publishWall(sim, w)
  w.introDone = wallRt.introDone
  if (wallRt.introStart >= 0 && tIntro < INTRO.end) w.moving = true

  // drag lean: the whole wall yaws ≤ 3° with the drag (damp .2 s); spec light tilts toward the mouse (damp .4 s)
  const leanT = st.mode === 'dragging' ? clamp(-INPUT.leanGain * st.velocity, -INPUT.leanDeg * DEG, INPUT.leanDeg * DEG) : 0
  dragLean = damp(dragLean, leanT, DAMP.lean, dt)
  if (Math.abs(dragLean) < 1e-5 && leanT === 0) dragLean = 0
  // the rubber band (M1's overshoot, already on the UI spring): a yaw toward the pull and a twist of every prism
  const ov = st.overshoot
  wallRt.lean = dragLean + RUBBER.leanDeg * DEG * ov
  wallRt.twist = RUBBER.twistDeg * DEG * ov
  const v = store.view, mouse = p.kind === 'mouse' && p.x >= 0 && v.w > 0
  const sx = mouse ? clamp((p.x / v.w) * 2 - 1, -1, 1) : 0, sy = mouse ? clamp(1 - (p.y / v.h) * 2, -1, 1) : 0
  wallRt.specX = damp(wallRt.specX, sx, DAMP.parallax, dt)
  wallRt.specY = damp(wallRt.specY, sy, DAMP.parallax, dt)
  wallRt.fanGlow = smoothstep(4.02, 4.5, st.sHeld)
  if (wallRt.lean !== 0 || wallRt.twist !== 0) w.moving = true
  wallRt.version++
}

// ---- 'strips' (physics 11) ---------------------------------------------------------------------------------------
function stripSystem(_t: number, dt: number) {
  const out = store.wall.strip, s = store.stage.s
  if (store.flags.reduced) {
    const sf = wallRt.sFade
    fadeTarget(sf, wordRest(s))
    stepFade(sf, dt, fadeTime(FADE.strips))
    for (let j = 0; j < STRIPS; j++) out[j] = sf.mean
    return
  }
  const st = wallRt.strips
  stepStrips(st, s, dt)
  for (let j = 0; j < STRIPS; j++) out[j] = st.p[j]
  if (st.moving) store.wall.moving = true
}

// ---- debug (window.__urja.m2) ------------------------------------------------------------------------------------
let pinOff: (() => void) | null = null
function attachDebug() {
  const u = window.__urja
  if (!u) return
  u.m2 = {
    rt: wallRt,
    /** angles in degrees (θ, β) and reveal per slat */
    slats: () => {
      const s = wallRt.sim
      if (!s) return null
      const r = (a: Float64Array, k = 1) => Array.from(a, x => Math.round(x * k * 10) / 10)
      return { n: s.n, theta: r(s.th, 1 / DEG), beta: r(s.be, 1 / DEG), reveal: r(s.reveal), moving: s.moving }
    },
    /** count of slats more than `deg` degrees from a face */
    turning: (deg = 10) => {
      const s = wallRt.sim
      if (!s) return 0
      let c = 0
      for (let i = 0; i < s.n; i++) {
        const q = -(s.th[i] + s.be[i]) / HALF_PI, fr = q - Math.floor(q)
        if (Math.min(fr, 1 - fr) * 90 > deg) c++
      }
      return c
    },
    /** QA: a tap ripple at wall u (what M1's tap does) */
    tap: (u = 0.5) => { const s = wallRt.sim; if (s) tapRipple(s, simT, u) },
    /** QA: a brush sweep (wall widths / s) across u0 → u1 over ms */
    brush: (u0 = 0.1, u1 = 0.9, ms = 300) => {
      const t0 = simT, dur = ms / 1000, vu = (u1 - u0) / dur
      const off = addSystem('physics', () => {
        const k = (simT - t0) / dur, s = wallRt.sim
        if (k > 1 || !s) { off(); return }
        addBrush(s, u0 + (u1 - u0) * k, vu)
      }, 'm2-brush')
    },
    /** QA probe: hold every slat at its chapter rest + deg (β 0) until pin(null) — the seam test at small angles */
    pin: (deg: number | null = null) => {
      pinOff?.(); pinOff = null
      if (deg === null) return
      const off = DEG * deg
      pinOff = addSystem('physics', () => {
        const s = wallRt.sim
        if (!s) return
        for (let i = 0; i < s.n; i++) { s.th[i] = s.wave[i] + off; s.om[i] = 0; s.be[i] = 0; s.bv[i] = 0 }
        wallRt.version++
      }, 'm2-pin')
    },
    state: () => ({
      introDone: wallRt.introDone, tIntro: +wallRt.tIntro.toFixed(3), reduced: wallRt.reduced,
      lean: +(wallRt.lean / DEG).toFixed(3), twist: +(wallRt.twist / DEG).toFixed(3), fanGlow: +wallRt.fanGlow.toFixed(3),
      moving: store.wall.moving,
      drive: wallRt.drive && { s: +wallRt.drive.s.toFixed(4), lo: wallRt.drive.lo, hi: wallRt.drive.hi, dir: wallRt.drive.dir, hold: wallRt.drive.hold },
      turnMean: +store.wall.turnMean.toFixed(4), spin: +store.wall.spin.toFixed(4), n: store.wall.n,
      strip: Array.from(store.wall.strip, x => +x.toFixed(3)),
      fade: { a: wallRt.fade.a, b: wallRt.fade.b, mix: +wallRt.fade.mix.toFixed(3) },
    }),
  }
}
