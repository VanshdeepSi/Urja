// The single mutable store (DESIGN.md §6.2). Plain data, mutated in place, never replaced.
// - Written by exactly one owner per field (see the comments). Everyone else reads.
// - Read it anywhere (systems, useFrame, event handlers). Never copy it into React state per frame.
// - All times are store.time.t seconds (the gsap ticker clock), e.g. pointer.lastMove = store.time.t.
// Node-importable (tests): no DOM access at import time, type-only imports only.
import type Lenis from 'lenis'

export type Tier = 0 | 1 | 2 | 3 // LOW · MID · MID+ (phone + bloom) · HIGH
export type Layout = 'desktop' | 'phone'
export type Mode = 'idle' | 'scrolling' | 'dragging' | 'inertia' | 'snapping'
export interface Rect { x: number; y: number; w: number; h: number }
export const N_MAX = 28, STRIPS = 24
const r = (): Rect => ({ x: 0, y: 0, w: 0, h: 0 })

export const store = {
  // F (loop): t = ticker seconds, dt = clamped frame delta (≤ 1/20 s), frame = tick counter
  time: { t: 0, dt: 0, frame: 0 },
  // F (layout): w/h = layout viewport px (h latched with U), U = px per chapter, dpr = device pixel ratio,
  // stageTop = document y of #journey, coarse = primary pointer is coarse (touch), header = the fixed header bar's
  // height in px (measured: --header + the safe-area inset). layout = the STAGE layout: 'phone' only on a narrow
  // portrait viewport (layout.ts phoneLayout); the header and sections switch on width alone.
  view: { w: 0, h: 0, U: 0, dpr: 1, layout: 'desktop' as Layout, stageTop: 0, coarse: false, header: 0 },
  // F (layout): CSS px relative to the sticky stage layer (= viewport while pinned). wall = blend(hero → chapter)
  slots: { wallHero: r(), wallChapter: r(), wall: r(), copy: r() },
  // F (scroll.readStage): s = sRaw + overshoot (the rubber band past either end); sDamped = damp(s, .12);
  // sHeld follows sRaw without the rubber band, with a shorter delay on touch: the cover / exit progression (--cover, --out, the copy,
  // rail and labels leaving, the fan glow) reads it, so pulling past VIJAY or the cover never plays the exit.
  stage: { sRaw: 0, s: 0, sDamped: 0, sHeld: 0, sPal: 0, velocity: 0, exit: 0,
    // On severely constrained compositors draw only in response to input.
    onDemand: false,
    // M1: overshoot, mode, settled, rest, origin; target = the rest a snap is heading for (NaN unless snapping)
    overshoot: 0, mode: 'idle' as Mode, settled: true, rest: 0, origin: 1, target: NaN },
  wall: { n: 28, turn: new Float32Array(N_MAX).fill(1), omega: new Float32Array(N_MAX), // M2 (driver.ts)
    turnMean: 1, spin: 0, moving: false, introDone: false, strip: new Float32Array(STRIPS) },
  pointer: { x: -1, y: -1, nx: 0, ny: 0, vx: 0, vy: 0, down: false, kind: 'mouse' as 'mouse' | 'touch' | 'pen', // M1
    inStage: false, overWall: false, wallU: .5, wallV: .5, lastMove: 0, tapT: -1, tapU: .5 },
  cam: { viewProj: new Float32Array(16), pos: new Float32Array(3), fov: 34, ready: false }, // M3
  // F (quality). slats / particles / ribbon / photo are fixed at boot; tier, dpr, msaa, bloom, halfFloat may change
  // at runtime (emit 'tier'). gpu = renderer string, for the debug HUD only.
  quality: { tier: 3 as Tier, locked: false, dpr: 1, dprMin: 1, dprMax: 1.5, msaa: 2, bloom: true, halfFloat: true,
    slats: 28, particles: 1400, ribbon: 1024, photo: 'sd' as 'sd' | 'hd', gpu: '' },
  // F. reduced is live (matchMedia). renderActive: canvas on-screen (sRaw < 5.02 && stageInView, or a throw in flight).
  flags: { webgl: true, reduced: false, snap: true, debug: false, visible: true, stageInView: true, renderActive: true, fontsReady: false,
    assetsReady: false, compiled: false, firstFrame: false, preloaderDone: false, interacted: false },
  load: { progress: 0, error: '' }, // F: 0..1 weighted progress (fonts .15, photos .65, decode .1, compile .1)
  throw: { request: 0, active: false, distance: 0 }, // request: M1 (increment); rest: M4
  fx: { burst: new Float32Array(8 * 5), head: 0 }, // ring of [x, y, z, count, kind]; writers bump head (mod 8)
}
export type Store = typeof store

/** Debug surface. F sets store/goto/debug; modules attach helpers to their own key (m1 … m5). */
export interface UrjaDebug {
  store: Store
  goto: (s: number) => void
  debug: () => Record<string, unknown>
  /** ?debug only: loop.addSystem, for QA probes. */
  addSystem?: (p: 'input' | 'motion' | 'stage' | 'physics' | 'world' | 'dom', f: (t: number, dt: number) => void, name?: string) => () => void
  m1?: Record<string, unknown>; m2?: Record<string, unknown>; m3?: Record<string, unknown>
  m4?: Record<string, unknown>; m5?: Record<string, unknown>
}

/** Contract with the inline boot script in index.html (see the comment block there). */
export interface UrjaBoot {
  photoQ: 'sd' | 'hd'
  slats: number
  fonts: Promise<ArrayBuffer[]> // FONT_FILES order (assets.ts)
  photos: Promise<Blob[]> // ERAS order: aadi, virasat, udaan, vijay
  nowebgl: boolean // the user chose "Continue without 3D"
  report: (key: 'decode' | 'compile', frac: number) => void
  progress: () => number
  /** The assets that have fully arrived so far, in FONT_FILES / ERAS order (undefined = not (yet) arrived). */
  arrived?: (kind: 'fonts' | 'photos') => (ArrayBuffer | Blob | undefined)[]
  attach: () => void // the app took over: the boot rAF stops, the app calls frame() from its ticker
  setSlats: (n: number) => void // match the bar count to quality.slats (the 3D barcode it crossfades into)
  frame: (dt: number) => void
  done: () => Promise<void> // start the exit crossfade; resolves when the preloader is gone
  fail: (msg: string) => void // show [Retry] [Continue without 3D]
  onContinue: null | (() => void)
}

declare global {
  interface Window { __urja?: UrjaDebug; __lenis?: Lenis; __urjaBoot?: UrjaBoot }
}
