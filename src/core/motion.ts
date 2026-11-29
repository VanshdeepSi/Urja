// Motion tokens (DESIGN.md §2.4). Pure data, Node-importable. Every spring maps 1:1 to a Figma Smart Animate
// custom spring (mass 1, stiffness k = ω², damping c = 2ζω). Integrate with math.ts springTo / springStep.
// GSAP eases 'reveal' and 'travel' are registered by F at boot (loop.ts registerEases) — use them by name.

export interface SpringToken { readonly w: number; readonly z: number; readonly k: number; readonly c: number }
const spring = (w: number, z: number): SpringToken => ({ w, z, k: w * w, c: 2 * z * w })

export const SPRING = {
  TURN: spring(14, 0.75), //   k 196, c 21     slats
  BRUSH: spring(12, 0.5), //   k 144, c 12     hover / tap tilt
  STRIP: spring(10, 0.7), //   k 100, c 14     backdrop strips
  SCROLL: spring(8, 1), //     k 64,  c 16     snap, keys, rail (velocity-seeded)
  UI: spring(18, 0.7), //      k 324, c 25.2   controls, odometer, rubber band, javelin
  QUIVER: spring(44, 0.08), // k 1936, c 7.04  javelin landing
} as const

/** TURN extras: neighbour coupling and the 4-fold detent (θ̈ += … + 60(θ[i−1]+θ[i+1]−2θ) − 10(1−fan)·sin4θ). */
export const TURN_COUPLING = 60, TURN_DETENT = 10

/** damp() smoothTimes in seconds (math.ts damp). */
export const DAMP = { s: 0.12, palette: 0.25, camera: 0.3, line: 0.18, labels: 0.15, parallax: 0.4, lean: 0.2 } as const
/** Reduced motion: palette damps slower; faces / backdrop / line / labels crossfade over 0.22–0.35 s. */
export const REDUCED = { palette: 0.45, fade: 0.22, fadeLong: 0.35 } as const

/** Curves. `ease` = GSAP ease name (registered at boot), `css` = the same curve for CSS transitions. */
export const EASE = {
  reveal: { ease: 'reveal', path: 'M0,0 C0.16,0.84 0.3,1 1,1', css: 'cubic-bezier(.16,.84,.3,1)' },
  travel: { ease: 'travel', path: 'M0,0 C0.7,0 0.3,1 1,1', css: 'cubic-bezier(.7,0,.3,1)' },
} as const
/** Anchor-jump duration for the `travel` ease: clamp(.6 + |Δy|/4000, .8, 1.6) s. */
export const travelDuration = (dy: number) => Math.min(1.6, Math.max(0.8, 0.6 + Math.abs(dy) / 4000))

/** Time-driven motion (the only motion allowed to run on the clock rather than on input). Seconds. */
export const TIMED = {
  shimmer: 7, //        wall shimmer period until the first input
  liveDot: 1.6, //      LIVE dot sine period
  throwTimeScale: 0.55, // javelin flight runs ×.55
  beamOn: 0.4, beamStagger: 0.12, // beam flicker-on per beam, stagger between beams
  preloaderExit: 0.6, // preloader crossfade into the 3D barcode
  rippleStep: 0.04, rippleSlats: 3, rippleDeg: 8, // tap ripple: 8° β, 3 slats per 40 ms
} as const

/** Interaction constants (DESIGN.md §5). */
export const INPUT = {
  lockPx: 8, lockDeg: 28, //            horizontal drag lock
  dragScale: 0.85, //                    Δs = −Δx / (.85·dragW)
  overshoot: 0.5, //                     overshoot = .5·tanh(excess/.5)
  velWindowMs: 100, //                   release velocity window
  flickPx: 2500, flickGain: 0.22, //     flickTarget
  // scrolling → snapping: superseded by journey/fsm.ts JOURNEY (120 ms quiet at any speed, velocity-seeded takeover)
  restPx: 0.5, restPxPerS: 8, //         snapping → idle
  leanDeg: 3, leanGain: 0.05, //         drag lean: damp(clamp(−.05·velocity, ±3°))
  brushMaxDeg: 14, //                    |β| ≤ 14°
  specTilt: 0.25, //                     uSpecDir tilts ±.25 toward the pointer
  parallaxYawDeg: 1.2, parallaxElDeg: 0.8,
} as const
