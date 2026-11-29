// The hero monument (lead directive LD1): four extruded Archivo Black letters U R J A standing on the clay behind the
// wall, spaced so the wall covers the R–J gap and the word reads "UR | JA" from the hero camera on desktop and phone.
// Pure, allocation-free per step, Node-importable (tests/wall.test.ts imports it with the .ts extension).
//
// Placement (placeMonument, on mount / resize): the hero camera is rebuilt from the hero slot the same way M3's rig
// fits it (yaw 0, the §3.2 cover elevation, the wall's frontal face filling store.slots.wallHero), then
//   B   = half-width of the band the wall hides at the letters' plane (similar triangles from the lens),
//   c   = cap height: the largest that keeps "JA" right of the wall and "UR" left of it inside the screen margins,
//         with the R and the J tucked `tuck`·c behind the wall's edges (the wall stands in the R–J gap),
//   x_i = each glyph's pen origin (advances + kerning; UR right-aligned to −(B − tuck·c), JA left-aligned to +(…)).
//
// Motion (stepMonument, 'physics' phase, 120 Hz semi-implicit Euler like the wall):
//   φ  topple angle about the letter's rear-bottom edge (0 upright → π/2 on its back). A spring toward φ*(s) plus a
//      gravity torque G·sin(φ − φc) (stable upright below the tipping angle φc, accelerating past it), with hard
//      stops at 0 and π/2 that bounce (restitution) — the impact speed is reported for the dust.
//   σ  sink (0 at the surface → 1 fully under the clay), a critically damped spring toward σ*(s, intro).
//   Targets: letter i falls over p_i = (s − a_i)/W, a_i = A0 + DELAY·(distance of the letter from the wave origin,
//   in wall widths — scroll: the right edge, drag: under the finger); the clay takes it from mid-fall on. Every
//   letter is gone (σ = 1) by s ≈ .6 and stands again at s = 0: the rest state is a pure function of s (K > G, one
//   equilibrium), so scrolling back reverses it exactly; the springs only add lag, overshoot into the stops and dust.
//   Intro: the letters rise out of the clay with the barcode flip-in, from the wall outward.
//   Reduced motion: no topple, no rise — a damped opacity fade over s 0 → .5 (and in with the faces).
import { WALL, CAMERA, slatWidth } from '../../core/scene.ts'
import { smootherstep } from '../../core/wave.ts'
import { CAM_KEYS } from '../world/cameraKeys.ts'

export const LETTERS = 4
const HALF_PI = Math.PI / 2
const DEG = Math.PI / 180

/** Glyph metrics in cap-height units (from glyphs.json; filled by the geometry builder or the tests). */
export interface GlyphRow { adv: number; x0: number; x1: number; y0: number }
export interface MonumentGlyphs { glyphs: GlyphRow[]; kern: number[] }

/** Shape of the extruded letters, in cap-height units. Th = total thickness (front cap to back cap, bevels included).
 *  Curve / bevel segments: [tier ≥ 2, tier ≤ 1] (≈ 3.0k / 1.9k triangles for the four letters). */
export const SLAB = { depth: 0.36, bevelThickness: 0.035, bevelSize: 0.026, bevelSegments: [3, 2] as const,
  curveSegments: [6, 4] as const } as const
export const THICK = SLAB.depth + 2 * SLAB.bevelThickness

/** Per-layout composition (desktop, phone). z = the letters' front plane; margin px from the screen edges;
 *  tuck = how far (× cap height) the R and the J tuck behind the wall's edges; cMax caps the size (world units);
 *  track = extra letter spacing inside each pair (× cap height, negative = tighter). */
export const MONUMENT = {
  z: [-7.6, -8.5] as const,
  margin: [30, 5] as const,
  tuck: [0.14, 0.2] as const,
  cMax: [2.6, 1.6] as const,
  track: [-0.035, -0.05] as const,
} as const

export interface Placement {
  /** cap height (world units) */
  c: number
  /** front-plane z of the letters (world) */
  z: number
  /** pen origin x of each glyph (world, glyph x 0 → here) */
  x: Float64Array
  /** each letter's centre in wall u (0 left edge … 1 right edge of the wall's band at the letters' plane) */
  u: Float64Array
  /** half-width of the wall's band at the letters' plane (world) */
  band: number
  /** screen px per world unit at the letters' plane (hero camera) */
  pxPerU: number
}
export const createPlacement = (): Placement => ({ c: 1, z: -6, x: new Float64Array(LETTERS), u: new Float64Array(LETTERS), band: 1, pxPerU: 1 })

export interface HeroView { W: number; H: number; slot: { x: number; y: number; w: number; h: number }; phone: boolean; n: number }

/** Solve the letters' size and x positions for the hero view (see the header). Writes and returns `out`. */
export function placeMonument(g: MonumentGlyphs, v: HeroView, out: Placement = createPlacement()): Placement {
  const L = v.phone ? 1 : 0
  // the hero camera: M3's cover key (§3.2: yaw 0, el 5° / 6°) and FOV
  const fov = CAMERA.fov[L] * DEG, el = CAM_KEYS[L][0].el * DEG, tanH = Math.tan(fov / 2)
  const H = Math.max(1, v.H), W = Math.max(1, v.W), sh = Math.max(1, v.slot.h)
  const d = (WALL.H * H) / (2 * tanH * sh) // the rig's fit distance (its refinement moves it < 1%)
  const cy = WALL.T[1] + d * Math.sin(el), cz = d * Math.cos(el), dy = -Math.sin(el), dz = -Math.cos(el)
  const f = H / 2 / tanH
  const depth = (y: number, z: number) => (y - cy) * dy + (z - cz) * dz
  const z = MONUMENT.z[L], zf = slatWidth(v.n) / 2
  // letters' mid-height ≈ 1 u: close enough for the band (the el tilt changes it by < 1%)
  const dL = depth(1, z), dW = depth(1, zf)
  const B = (WALL.W / 2) * dL / dW
  const cx = v.slot.x + v.slot.w / 2, m = MONUMENT.margin[L]
  const XR = (W - m - cx) * dL / f, XL = (cx - m) * dL / f
  const tuck = MONUMENT.tuck[L], tr = MONUMENT.track[L]
  const G = g.glyphs, k = g.kern
  // pair widths (cap units): ink left of the first → ink right of the second, with tracking and kerning
  const pairUR = (G[0].adv + k[0] + tr - G[0].x0) + G[1].x1
  const pairJA = (G[2].adv + k[2] + tr - G[2].x0) + G[3].x1
  const c = Math.max(0.2, Math.min(MONUMENT.cMax[L], (XR - B) / (pairJA - tuck), (XL - B) / (pairUR - tuck)))
  const e = B - tuck * c // inner ink edges at ±e
  // UR: R's ink right edge at −e; JA: J's ink left edge at +e
  out.x[1] = -e - G[1].x1 * c
  out.x[0] = out.x[1] - (G[0].adv + k[0] + tr) * c
  out.x[2] = e - G[2].x0 * c
  out.x[3] = out.x[2] + (G[2].adv + k[2] + tr) * c
  for (let i = 0; i < LETTERS; i++) {
    const mid = out.x[i] + ((G[i].x0 + G[i].x1) / 2) * c
    out.u[i] = 0.5 + mid / (2 * B)
  }
  out.c = c; out.z = z; out.band = B; out.pxPerU = f / dL
  return out
}

// ---- motion ------------------------------------------------------------------------------------------------------
/** Topple spring (ω 11, ζ .62 — heavier than a slat), gravity past the tipping angle, stop restitution. */
export const TOPPLE = { k: 121, c: 13.6, g: 46, bounce: 0.28, bounceUp: 0.18 } as const
/** Sink / rise spring (ω 9, ζ 1: into the clay without popping back). */
export const SINK = { k: 81, c: 18 } as const
/** Scroll windows (in s): the first letter starts falling at A0; each wall width from the origin delays by DELAY;
 *  a topple takes W; the clay starts taking the letter at SIN·W (mid-fall: gravity lands it at ≈ .7 W) and has it
 *  after SW — it is swallowed as it lands instead of lying there. The last letter is gone by s ≈ .57. */
export const EXIT = { a0: 0, delay: 0.16, w: 0.22, sin: 0.5, sw: 0.15 } as const
/** Intro: letter i rises over [t0 + step·rank, … + dur] of the wall's intro clock (rank 0 = beside the wall). */
export const RISE = { t0: 0.3, step: 0.2, dur: 0.6 } as const
/** Dust: impacts faster than this (rad/s at the stop) shed dust. Slower than REST_V a stop is resting contact. */
export const DUST_MIN = 1.2, REST_V = 0.3
const HZ = 120, MAX_SUB = 8

export interface MonumentSim {
  phi: Float64Array; om: Float64Array; sink: Float64Array; sv: Float64Array
  /** reduced-motion opacity */
  alpha: Float64Array
  /** tipping angle per letter (rad): atan(thickness / height of its centre of mass ×2) */
  tip: Float64Array
  /** last impact this step: >0 = landed on its back (speed rad/s), <0 = came down on its base; 0 = none */
  impact: Float64Array
  /** rose out of the clay this step (1) */
  emerged: Uint8Array
  phiT: Float64Array; sinkT: Float64Array
  moving: boolean
  /** all four letters gone (σ = 1, or faded out) */
  gone: boolean
  /** the mode of the last step (a live switch continues from what is on screen) */
  wasReduced: boolean
}

export function createMonumentSim(): MonumentSim {
  const f = () => new Float64Array(LETTERS)
  const sim: MonumentSim = { phi: f(), om: f(), sink: f().fill(1), sv: f(), alpha: f(), tip: f().fill(Math.atan(THICK)),
    impact: f(), emerged: new Uint8Array(LETTERS), phiT: f(), sinkT: f().fill(1), moving: false, gone: true,
    wasReduced: false }
  return sim
}

const sstep = (a: number, b: number, x: number) => { const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a); return t * t * (3 - 2 * t) }
const c01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)

export interface MonumentIn {
  s: number
  /** wave origin in wall u (store.stage.origin) */
  origin: number
  /** the wall's intro clock (s since the flip-in started; ≥ 99 once it is long over; 0 before it starts) */
  tIntro: number
  reduced: boolean
  /** reduced motion: the faces' fade-in (0..1) */
  reveal: number
  /** letter centres in wall u (Placement.u) */
  u: ArrayLike<number>
}

/** Targets for stage position s (scroll part only): topple angle and sink, written into sim.phiT / sim.sinkT. */
export function exitTargets(sim: MonumentSim, s: number, origin: number, u: ArrayLike<number>) {
  for (let i = 0; i < LETTERS; i++) {
    const dist = Math.abs(u[i] - origin)
    const a = EXIT.a0 + EXIT.delay * dist
    const p = c01((s - a) / EXIT.w)
    sim.phiT[i] = HALF_PI * smootherstep(p)
    sim.sinkT[i] = smootherstep(c01((s - a - EXIT.sin * EXIT.w) / EXIT.sw))
  }
}

/** The intro rise target (1 = still under the clay) of letter i, from the wall's intro clock. */
export function riseTarget(i: number, tIntro: number, u: ArrayLike<number>): number {
  // rank: the letters beside the wall (R, J) first, then the outer ones
  const rank = Math.abs(u[i] - 0.5) > 1 ? 1 : 0
  return 1 - smootherstep(c01((tIntro - RISE.t0 - RISE.step * rank) / RISE.dur))
}

/** One frame. Writes sim.impact / sim.emerged for this step (the caller turns them into dust). */
export function stepMonument(sim: MonumentSim, inp: MonumentIn, dt: number) {
  const { s, reduced } = inp
  sim.impact.fill(0); sim.emerged.fill(0)
  exitTargets(sim, s, inp.origin, inp.u)
  let moving = false, gone = true
  // reduced motion switched live: continue from what is on screen — a letter under the clay starts faded out (no
  // flash); back to full motion, every letter takes its rest pose for this s at once (no letter seen sinking at s 2)
  if (reduced && !sim.wasReduced) for (let i = 0; i < LETTERS; i++) sim.alpha[i] = sim.sink[i] >= 1 ? 0 : 1 - sim.sink[i]
  if (!reduced && sim.wasReduced) for (let i = 0; i < LETTERS; i++) {
    sim.phi[i] = sim.phiT[i]; sim.om[i] = 0; sim.sink[i] = sim.alpha[i] <= 2e-3 ? 1 : sim.sinkT[i]; sim.sv[i] = 0
  }
  sim.wasReduced = reduced
  if (reduced) {
    // no topple, no rise: a damped fade over s 0 → .5 (time constant .1 s), in with the faces
    const k = 1 - Math.exp(-Math.max(0, dt) / 0.1)
    const aT = (1 - sstep(0, 0.5, s)) * inp.reveal
    for (let i = 0; i < LETTERS; i++) {
      sim.phi[i] = 0; sim.om[i] = 0; sim.sink[i] = 0; sim.sv[i] = 0
      let a = sim.alpha[i] + (aT - sim.alpha[i]) * k
      if (Math.abs(a - aT) < 1e-3) a = aT; else moving = true
      sim.alpha[i] = a
      if (a > 2e-3) gone = false
    }
    sim.moving = moving; sim.gone = gone
    return
  }
  for (let i = 0; i < LETTERS; i++) {
    sim.alpha[i] = 1
    sim.sinkT[i] = Math.max(sim.sinkT[i], riseTarget(i, inp.tIntro, inp.u))
  }
  if (dt > 0) {
    const steps = Math.min(MAX_SUB, Math.max(1, Math.ceil(dt * HZ - 1e-6))), h = dt / steps
    for (let q = 0; q < steps; q++) {
      for (let i = 0; i < LETTERS; i++) {
        // topple: spring + gravity about the rear-bottom edge (stable below the tipping angle, falling past it)
        let ph = sim.phi[i], om = sim.om[i]
        const push = TOPPLE.k * (sim.phiT[i] - ph) + TOPPLE.g * Math.sin(ph - sim.tip[i])
        const resting = (ph >= HALF_PI && push >= 0 && om >= 0 && om <= REST_V) ||
          (ph <= 0 && push <= 0 && om <= 0 && om >= -REST_V)
        if (resting) om = 0 // lying on a stop, (nearly) still and pressed into it: it stays (no integration chatter)
        else {
          om += (push - TOPPLE.c * om) * h; ph += om * h
          // stops: an impact bounces (restitution); a slow arrival is resting contact
          if (ph >= HALF_PI) { // the top edge hits the clay
            if (om > REST_V) { if (om > Math.abs(sim.impact[i])) sim.impact[i] = om; om = -om * TOPPLE.bounce }
            else if (om > 0) om = 0
            ph = HALF_PI
          } else if (ph <= 0) { // back on its base
            if (om < -REST_V) { if (-om > Math.abs(sim.impact[i])) sim.impact[i] = om; om = -om * TOPPLE.bounceUp }
            else if (om < 0) om = 0
            ph = 0
          }
        }
        sim.phi[i] = ph; sim.om[i] = om
        // sink / rise (σ ∈ [0, 1])
        let sk = sim.sink[i], sv = sim.sv[i]
        const was = sk
        sv += (SINK.k * (sim.sinkT[i] - sk) - SINK.c * sv) * h; sk += sv * h
        if (sk <= 0) { sk = 0; if (sv < 0) sv = 0 } else if (sk >= 1) { sk = 1; if (sv > 0) sv = 0 }
        if (was > 0.9 && sk <= 0.9 && sv < 0) sim.emerged[i] = 1
        sim.sink[i] = sk; sim.sv[i] = sv
      }
    }
  }
  for (let i = 0; i < LETTERS; i++) {
    // at rest: no speed and no net force — or held against a stop by it (the equilibrium sits off φ* by the gravity
    // term mid-topple, so the test is on the force, not on the distance to the target)
    const ph = sim.phi[i], acc = TOPPLE.k * (sim.phiT[i] - ph) + TOPPLE.g * Math.sin(ph - sim.tip[i])
    const held = (ph >= HALF_PI && acc >= 0) || (ph <= 0 && acc <= 0)
    if (Math.abs(sim.om[i]) < 2e-3 && (held || Math.abs(acc) < 2e-2)) sim.om[i] = 0
    else moving = true
    const st = Math.abs(sim.sink[i] - sim.sinkT[i]) < 5e-4 && Math.abs(sim.sv[i]) < 2e-3
    if (st) { sim.sink[i] = sim.sinkT[i]; sim.sv[i] = 0 } else moving = true
    if (sim.sink[i] < 1) gone = false
  }
  sim.moving = moving; sim.gone = gone
}

/** Height of letter i's highest point above its pivot (cap units) at topple angle φ: what a full sink must bury. */
export const extent = (phi: number, top: number) => top * Math.cos(phi) + THICK * Math.sin(phi)
