// The bus: one set of shared uniform objects, rewritten once per frame by F in the 'world' phase (before M3's camera),
// plus the DOM CSS variables in the 'dom' phase. DESIGN.md §2.1, §6.8.
//
// Use in a ShaderMaterial (share by reference — never clone the material, that would copy the uniforms):
//   new ShaderMaterial({ uniforms: { ...bus, uMine: { value: 0 } }, vertexShader: BUS_GLSL + …, fragmentShader: BUS_GLSL + CHUNKS + … })
// Do not redeclare bus uniforms in GLSL; BUS_GLSL (chunks.ts) declares them all. Unused ones are optimised out.
// All colours are LINEAR RGB (THREE.Color working space). Owners: F writes everything here each frame, except
// uFlood which F seeds from the palette (UDAAN weight) and M3 may overwrite after F in the 'world' phase.
import { Color, Vector2, Vector3, Vector4, type DataArrayTexture, type WebGLRenderer } from 'three'
import type { RootState } from '@react-three/fiber'
import { store } from '../core/store.ts'
import { pal, blendPalette, linearToBytes } from '../core/palette.ts'
import { WALL } from '../core/scene.ts'
import { smoothstep, clamp } from '../core/math.ts'
import { on } from '../core/events.ts'

const col = () => ({ value: new Color() })
export const bus = {
  uTime: { value: 0 }, //               store.time.t (s)
  uRes: { value: new Vector2(1, 1) }, //  drawing-buffer px (canvas CSS size × dpr)
  uDpr: { value: 1 }, //                 renderer pixel ratio
  uS: { value: 0 }, //                   stage.s
  uSDamped: { value: 0 }, //             stage.sDamped
  uEra: { value: 0 }, //                 palette era coordinate k + w ∈ [0,4] (0 cover, 1 AADI … 4 VIJAY)
  uExit: { value: 0 }, //                exit amount e ∈ [0,1]
  uSkyZenith: col(), uSkyHorizon: col(),
  uBand: col(), uBandK: { value: 0 }, // horizon band colour and strength k
  uFogColor: col(), uFogDensity: { value: 0.03 }, // exp² fog density (already × (1 + e) in the exit)
  uGround: col(), uPitch: col(),
  uKeyColor: col(), //                   key colour × intensity
  uKeyDir: { value: new Vector3(0, 1, 0) }, // unit vector toward the key light
  uFill: col(), //                       ambient fill = horizon·.35 + zenith·.25
  uRim: col(), //                        rim = glow colour (no HDR multiplier)
  uCap: col(), //                        prism caps = ink·2
  uChalk: col(), uChalkA: { value: 0.55 }, // chalk = paper; α .55 on the cover → 1 from AADI on
  uInk: col(), uPaper: col(), uAccent: col(),
  uGlow: col(), //                       glow × HDR multiplier (bloom source; photos stay ≤ 1)
  uParticle: col(),
  uExposure: { value: 0.86 }, //         × (1 − .6e) in the exit
  uBloom: { value: 0.5 }, //             bloom intensity for Post (× (1 − .5e))
  uFlood: { value: 0 }, //               UDAAN floodlight weight (M3 may override: beams ignite at 2.55)
  uMeanPhoto: col(), //                  mean colour of the photo in view (era-blended), linear
  uWall: { value: new Vector3(WALL.W, WALL.H, WALL.BASE_Y) }, // (width, height, base y)
  uTextRect: { value: new Vector4(0, 0, 0, 0) }, // copy slot in gl_FragCoord px: (minX, minY, maxX, maxY)
  uWallRect: { value: new Vector4(0, 0, 0, 0) }, // wall slot in gl_FragCoord px: (minX, minY, maxX, maxY)
  uPhotos: { value: null as DataArrayTexture | null }, // sampler2DArray, layers = ERAS order, sRGB, mipmapped
}
export type Bus = typeof bus

/** Renderer access for F's loop / Warmup / DebugHud. Set in Stage3D onCreated; null without WebGL. */
export const gfx = {
  get: null as null | (() => RootState),
  gl: null as WebGLRenderer | null,
  calls: 0, tris: 0, renders: 0,
}

/** Mean colours per era (linear), filled by assets.ts. */
export const photoMeans: Float32Array[] = []

const drawSize = new Vector2()
function setFromRect(out: Vector4, x: number, y: number, w: number, h: number, canvasH: number, dpr: number) {
  out.set(x * dpr, (canvasH - (y + h)) * dpr, (x + w) * dpr, (canvasH - y) * dpr)
}

/** 'world' phase (F, first). */
export function busSystem(t: number) {
  const st = store.stage
  blendPalette(st.sPal)
  const b = bus
  b.uTime.value = t
  b.uS.value = st.s
  b.uSDamped.value = st.sDamped
  b.uEra.value = pal.era
  b.uExit.value = pal.exit
  const z = pal.zenith, h = pal.horizon
  b.uSkyZenith.value.setRGB(z[0], z[1], z[2])
  b.uSkyHorizon.value.setRGB(h[0], h[1], h[2])
  b.uBand.value.setRGB(pal.band[0], pal.band[1], pal.band[2]); b.uBandK.value = pal.bandK
  b.uFogColor.value.setRGB(pal.fog[0], pal.fog[1], pal.fog[2]); b.uFogDensity.value = pal.fogD
  b.uGround.value.setRGB(pal.ground[0], pal.ground[1], pal.ground[2])
  b.uPitch.value.setRGB(pal.pitch[0], pal.pitch[1], pal.pitch[2])
  b.uKeyColor.value.setRGB(pal.key[0], pal.key[1], pal.key[2])
  b.uKeyDir.value.set(pal.keyDir[0], pal.keyDir[1], pal.keyDir[2])
  b.uFill.value.setRGB(h[0] * .35 + z[0] * .25, h[1] * .35 + z[1] * .25, h[2] * .35 + z[2] * .25)
  b.uRim.value.setRGB(pal.glowBase[0], pal.glowBase[1], pal.glowBase[2])
  b.uCap.value.setRGB(pal.ink[0] * 2, pal.ink[1] * 2, pal.ink[2] * 2)
  b.uChalk.value.setRGB(pal.paper[0], pal.paper[1], pal.paper[2]); b.uChalkA.value = pal.chalkA
  b.uInk.value.setRGB(pal.ink[0], pal.ink[1], pal.ink[2])
  b.uPaper.value.setRGB(pal.paper[0], pal.paper[1], pal.paper[2])
  b.uAccent.value.setRGB(pal.accent[0], pal.accent[1], pal.accent[2])
  b.uGlow.value.setRGB(pal.glow[0], pal.glow[1], pal.glow[2])
  b.uParticle.value.setRGB(pal.particle[0], pal.particle[1], pal.particle[2])
  b.uExposure.value = pal.exposure
  b.uBloom.value = pal.bloom
  b.uFlood.value = pal.weights[3]
  // mean photo colour: era 0/1 → AADI … 4 → VIJAY
  if (photoMeans.length === 4) {
    const p = clamp(pal.era - 1, 0, 3), i = Math.min(2, Math.floor(p)), f = p - i, A = photoMeans[i], B = photoMeans[i + 1]
    b.uMeanPhoto.value.setRGB(A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, A[2] + (B[2] - A[2]) * f)
  }
  const gl = gfx.gl, get = gfx.get
  if (gl && get) {
    const dpr = gl.getPixelRatio(), size = get().size
    gl.getDrawingBufferSize(drawSize)
    b.uRes.value.copy(drawSize)
    b.uDpr.value = dpr
    const c = store.slots.copy, w = store.slots.wall
    setFromRect(b.uTextRect.value, c.x, c.y, c.w, c.h, size.height, dpr)
    setFromRect(b.uWallRect.value, w.x, w.y, w.w, w.h, size.height, dpr)
    gl.setClearColor(b.uInk.value, 1) // F acceptance: the clear colour follows the inks P0–P4
  }
}

// ---- DOM CSS variables ('dom' phase) ------------------------------------------------------------------------
// --ink-rgb / --paper-rgb / --accent-rgb ("r g b"; --ink etc. derive from them in tokens.css), --sky-z-rgb,
// --sky-h-rgb, --band-rgb, --glow-rgb (fallback gradient), --cover (cover scrim 1→0 over s .08–.55) and
// --out (1→0 as VIJAY and stage dissolve before unpinning, sRaw 4.55–4.95). Each target is written only when its quantised value changes.
//
// Where. A custom property written on :root restyles the whole document, sections included, on every frame of a
// chapter change. So the live blend goes on the layers visible while the stage plays: the sticky stage layer, the
// header and the .gl wrapper (canvas or CSS fallback); tokens.css re-derives --ink / --paper / --accent / --muted /
// --ring on them. :root (sections, footer, body) follows from each 'settle' until the palette has landed, and on
// every frame from sRaw 4 on (the sections are entering; the palette is P4 there), so it always holds a correct
// settled theme. While the palette's colours move (.pal-blend on the live layers) and while :root is rewritten
// (.pal-root on the sections and the footer), base.css limits transitions to motion properties: colours then track the
// palette exactly instead of restarting a colour transition every frame. The classes sit on those layers, not on
// <html>: a class toggled on <html> restyles the whole document (measured 826 elements vs 295 for the stage layer).
const LIVE_SEL = '.stage__sticky, .hdr, .gl'
const LIVE_COUNT = 3 // one of each once the App is mounted
const STAGE = 1, HDR = 2, GL = 4 // live layer kinds
const VARS = ['--ink-rgb', '--paper-rgb', '--accent-rgb', '--sky-z-rgb', '--sky-h-rgb', '--band-rgb', '--glow-rgb', '--cover', '--out'] as const
/** Which live layers read each var (stage.css / journey.css / the fallback): a layer only restyles for what it reads. */
const READERS = [STAGE | HDR | GL, STAGE | HDR | GL, STAGE | HDR | GL, GL, GL, GL, GL, STAGE | GL, STAGE | GL]
const SRC = [pal.ink, pal.paper, pal.accent, pal.zenith, pal.horizon, pal.band, pal.glowBase]
const NC = SRC.length // colour vars first (packed 0xRRGGBB), then --cover and --out (quantised to 1/250)
const bytes = new Uint8Array(3)
const val = new Float64Array(VARS.length)
const liveVal = new Float64Array(VARS.length).fill(NaN), rootVal = new Float64Array(VARS.length).fill(NaN)
const liveEls: HTMLElement[] = [], liveKind: number[] = []
const ROOT_SEL = '.sec, .foot' // the layers that read :root (main's sections, the footer)
const rootEls: HTMLElement[] = []
let liveDirty = true, nextQuery = 0, rootFollow = true, hooked = false, blendOn = false, rootClassOn = false

/** Stage3D / Fallback call this on mount: the .gl wrapper changed, look the live layers up again next frame. */
export function refreshLiveLayers() { liveDirty = true; nextQuery = 0 }

function queryLive() {
  liveEls.length = 0; liveKind.length = 0
  document.querySelectorAll<HTMLElement>(LIVE_SEL).forEach(el => {
    liveEls.push(el)
    liveKind.push(el.classList.contains('stage__sticky') ? STAGE : el.classList.contains('hdr') ? HDR : GL)
  })
  liveVal.fill(NaN) // a new layer receives every value
  for (let j = 0; j < liveEls.length; j++) liveEls[j].classList.toggle('pal-blend', blendOn)
  rootEls.length = 0
  document.querySelectorAll<HTMLElement>(ROOT_SEL).forEach(el => { rootEls.push(el); el.classList.toggle('pal-root', rootClassOn) })
  liveDirty = liveEls.length < LIVE_COUNT || !rootEls.length // not all mounted yet (first frames): look again shortly
  nextQuery = store.time.frame + 30
}

const str = (i: number, v: number) => (i < NC ? ((v >> 16) & 255) + ' ' + ((v >> 8) & 255) + ' ' + (v & 255) : String(v))

export function cssVarsSystem() {
  const st = store.stage, html = document.documentElement
  if (!hooked) {
    hooked = true
    on('settle', () => { rootFollow = true })
    on('ready', refreshLiveLayers)
    on('webgl', refreshLiveLayers)
  }
  let stale = false
  for (let i = 0; i < liveEls.length; i++) if (!liveEls[i].isConnected) { stale = true; break }
  for (let i = 0; !stale && i < rootEls.length; i++) if (!rootEls[i].isConnected) stale = true
  if (stale || (liveDirty && store.time.frame >= nextQuery)) queryLive()

  // The palette's colours move only while its blend weight does (busSystem ran blendPalette earlier this tick):
  // w = smoothstep(.15, .85, fract(sPal)) is exactly 0 or 1 near the rests and from sPal 4 on. So the class is on for
  // exactly the frames whose colours can change, and hover transitions work again the moment the colours settle.
  const blend = pal.w > 0 && pal.w < 1
  if (blend !== blendOn) {
    blendOn = blend
    for (let j = 0; j < liveEls.length; j++) liveEls[j].classList.toggle('pal-blend', blend) // same pass as the writes
  }

  for (let i = 0; i < NC; i++) { linearToBytes(SRC[i], bytes); val[i] = (bytes[0] << 16) | (bytes[1] << 8) | bytes[2] }
  const sD = st.sHeld // damped sRaw: the rubber band past either end never moves the cover or the exit
  val[NC] = Math.round((1 - smoothstep(.08, .55, sD)) * 250) / 250
  val[NC + 1] = Math.round((1 - smoothstep(4.55, 4.95, st.sRaw)) * 250) / 250

  for (let i = 0; i < VARS.length; i++) {
    const v = val[i]
    if (v === liveVal[i]) continue
    liveVal[i] = v
    const text = str(i, v), readers = READERS[i]
    for (let j = 0; j < liveEls.length; j++) if (liveKind[j] & readers) liveEls[j].style.setProperty(VARS[i], text)
  }

  // a settle's follow ends when the palette lands, or as soon as a new move begins (that move's settle takes over)
  if (rootFollow && st.mode !== 'idle') rootFollow = false
  let rootWrites = 0
  if (rootFollow || st.sRaw >= 4) {
    const rs = html.style
    for (let i = 0; i < VARS.length; i++) {
      const v = val[i]
      if (v === rootVal[i]) continue
      rootVal[i] = v
      rs.setProperty(VARS[i], str(i, v))
      rootWrites++
    }
    if (rootFollow && st.sPal === st.s && st.sDamped === st.s) rootFollow = false // landed: the settled theme is in
  }
  // .pal-root (sections + footer): set in the same style pass as a :root rewrite, and kept while the sections are
  // off-screen (sRaw < 4), where their transitions are invisible anyway: a settle then costs one restyle, not two.
  const rc = rootWrites > 0 || (rootClassOn && st.sRaw < 4)
  if (rc !== rootClassOn) {
    rootClassOn = rc
    for (let j = 0; j < rootEls.length; j++) rootEls[j].classList.toggle('pal-root', rc)
  }
}
