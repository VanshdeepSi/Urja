// Assets (DESIGN.md §6.8): fonts and photos arrive as bytes from the inline boot script (index.html,
// window.__urjaBoot) with real byte progress. Here: FontFace from the fetched bytes (no FOUT), photos via
// createImageBitmap → OffscreenCanvas → getImageData → one sRGB, mipmapped DataArrayTexture (layer = era index),
// 64×76 thumbnails, mean colours and object URLs. Then the preloader hand-off (bootSequence).
//
// Contract for modules:
//   - Inside the Canvas, every module mounts only after assets are ready: `assets.photos` (and bus.uPhotos.value)
//     are set, fonts are registered (document.fonts is ready), thumbs / means / urls are filled.
//   - DOM modules: await `assets.ready` (or check store.flags.assetsReady) before reading thumbs / urls;
//     photoURL(id) is always safe (object URL when loaded, else the static file).
//   - assets.ready is never left pending once the preloader is gone. After a failed load, "Continue without 3D" brings
//     the page up with whatever arrived (recover): the fonts that arrived are registered (the rest stay on their
//     fallbacks), assets.urls stays empty (photoURL serves the static files) and thumbs / means stay empty.
import { DataArrayTexture, RGBAFormat, UnsignedByteType, SRGBColorSpace, LinearFilter, LinearMipmapLinearFilter,
  ClampToEdgeWrapping } from 'three'
import { store, type UrjaBoot } from './store.ts'
import { ERA_IDS, photo, type EraId } from './content.ts'
import { srgbToLinear, linearToSrgb } from './math.ts'
import { emit, on } from './events.ts'
import { addSystem } from './loop.ts'
import { getLenis } from './scroll.ts'
import { bus, photoMeans } from '../gl/bus.ts'

/** Must match FONTS in index.html (same order). */
export const FONT_FILES = [
  { url: '/fonts/barlow-condensed-700.woff2', family: 'Barlow Condensed', weight: '700', style: 'normal' },
  { url: '/fonts/barlow-condensed-800.woff2', family: 'Barlow Condensed', weight: '800', style: 'normal' },
  { url: '/fonts/dm-sans.woff2', family: 'DM Sans', weight: '100 1000', style: 'normal' },
  { url: '/fonts/instrument-serif-italic.woff2', family: 'Instrument Serif', weight: '400', style: 'italic' },
  { url: '/fonts/ArchivoBlack.woff2', family: 'Archivo Black', weight: '400 900', style: 'normal' },
  { url: '/fonts/PlexMono.woff2', family: 'IBM Plex Mono', weight: '400 700', style: 'normal' }, // the file is Medium (500)
] as const

export const PHOTO_SIZE = { sd: [870, 1024], hd: [1224, 1440] } as const
export const THUMB_W = 64, THUMB_H = 76

let resolveReady!: () => void
let resolveFirstFrame!: () => void
const firstFrame = new Promise<void>(r => { resolveFirstFrame = r })

export const assets = {
  /** sampler2DArray source: layers 0..3 = aadi, virasat, udaan, vijay; sRGB, mipmaps, anisotropy 4, flipY false
   *  (row 0 = top of the photo, so sample v = 1 − uvY). null without WebGL. */
  photos: null as DataArrayTexture | null,
  width: 0, height: 0,
  /** 64×76 RGBA (sRGB bytes, row 0 = top), per era. */
  thumbs: [] as Uint8ClampedArray[],
  /** Mean colour per era, LINEAR RGB (also feeds bus.uMeanPhoto). */
  means: photoMeans,
  /** Mean colour per era, sRGB hex. */
  meanHex: [] as string[],
  /** Object URLs of the original photo bytes, per era (for <img>, CSS backgrounds, canvas). */
  urls: [] as string[],
  /** Resolves when fonts are registered and photos decoded. Never rejects. */
  ready: new Promise<void>(r => { resolveReady = r }),
}

/** Photo URL for DOM use: the already-downloaded bytes when available, else the static file. */
export const photoURL = (id: EraId) => assets.urls[ERA_IDS.indexOf(id)] || photo(id, store.quality.photo)

/** Warmup calls this after the first frame rendered with everything compiled. */
export const markFirstFrame = () => resolveFirstFrame()

// ---- boot bridge ---------------------------------------------------------------------------------------------
/** The inline boot script's API, or a minimal self-fetching stand-in when it is missing. */
function getBoot(): UrjaBoot {
  if (window.__urjaBoot) return window.__urjaBoot
  const get = (u: string) => fetch(u).then(r => { if (!r.ok) throw new Error(`${r.status} ${u}`); return r })
  const shim: UrjaBoot = {
    photoQ: 'sd', slats: 28, nowebgl: false, onContinue: null,
    fonts: Promise.all(FONT_FILES.map(f => get(f.url).then(r => r.arrayBuffer()))),
    photos: Promise.all(ERA_IDS.map(id => get(photo(id, 'sd')).then(r => r.blob()))),
    report: () => {}, progress: () => 1, attach: () => {}, setSlats: () => {}, frame: () => {}, done: () => Promise.resolve(),
    // no preloader to offer [Retry]: continue without 3D straight away, so the page still comes up
    fail: (m: string) => { console.error('[boot]', m); shim.nowebgl = true; shim.onContinue?.() },
  }
  window.__urjaBoot = shim
  return shim
}

function report(boot: UrjaBoot, key: 'decode' | 'compile', frac: number) {
  boot.report(key, frac)
  store.load.progress = boot.progress()
}
/** Warmup reports shader compile progress through this. */
export const reportCompile = (frac: number) => { const b = window.__urjaBoot; if (b) report(b, 'compile', frac) }

// ---- fonts -----------------------------------------------------------------------------------------------------
/** One job per FONT_FILES entry, so the boot path and recover() never register a face twice. */
const fontJobs: (Promise<void> | undefined)[] = []
function registerFont(i: number, buf: ArrayBuffer) {
  return fontJobs[i] ??= (async () => {
    const f = FONT_FILES[i]
    const face = new FontFace(f.family, buf, { weight: f.weight, style: f.style, display: 'block' })
    await face.load()
    document.fonts.add(face)
  })()
}
/** Register the fonts whose bytes are present (holes are skipped). strict: any failure rejects (the boot path shows
 *  the preloader error); otherwise failures are skipped (recover: those families stay on their fallbacks). */
async function registerFonts(bufs: readonly (ArrayBuffer | undefined)[], strict: boolean) {
  const jobs: Promise<void>[] = []
  for (let i = 0; i < FONT_FILES.length; i++) { const b = bufs[i]; if (b) jobs.push(registerFont(i, b)) }
  if (strict) await Promise.all(jobs)
  else await Promise.allSettled(jobs)
}

// ---- photos ----------------------------------------------------------------------------------------------------
type Ctx2D = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D
function ctx2d(w: number, h: number): Ctx2D {
  if (typeof OffscreenCanvas !== 'undefined') {
    const c = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })
    if (c) return c
  }
  const el = document.createElement('canvas'); el.width = w; el.height = h
  return el.getContext('2d', { willReadFrequently: true })!
}
const yieldFrame = () => new Promise<void>(r => setTimeout(r, 0))
const LIN = new Float32Array(256).map((_, i) => srgbToLinear(i / 255))
const hex2 = (n: number) => n.toString(16).padStart(2, '0')

async function decodePhotos(blobs: Blob[], onStep: (i: number) => void) {
  const q = store.quality.photo, [W, H] = PHOTO_SIZE[q]
  const needFullTex = store.flags.debug && typeof location !== 'undefined' && /probe/.test(location.search)
  const opts: ImageBitmapOptions = needFullTex && q === 'hd' ? { resizeWidth: W, resizeHeight: H, resizeQuality: 'high' } : {}
  const bitmaps = await Promise.all(blobs.map(b => createImageBitmap(b, opts)))
  const data = needFullTex ? new Uint8Array(W * H * 4 * bitmaps.length) : null
  const big = data ? ctx2d(W, H) : null, small = ctx2d(THUMB_W, THUMB_H)
  small.imageSmoothingQuality = 'high'
  for (let i = 0; i < bitmaps.length; i++) {
    const bm = bitmaps[i]
    if (big && data) {
      big.clearRect(0, 0, W, H)
      big.drawImage(bm, 0, 0, W, H)
      data.set(big.getImageData(0, 0, W, H).data, i * W * H * 4)
    }
    small.clearRect(0, 0, THUMB_W, THUMB_H)
    small.drawImage(bm, 0, 0, THUMB_W, THUMB_H)
    const px = small.getImageData(0, 0, THUMB_W, THUMB_H).data
    assets.thumbs[i] = px
    let r = 0, g = 0, b = 0
    for (let p = 0; p < px.length; p += 4) { r += LIN[px[p]]; g += LIN[px[p + 1]]; b += LIN[px[p + 2]] }
    const n = px.length / 4, mean = new Float32Array([r / n, g / n, b / n])
    photoMeans[i] = mean
    assets.meanHex[i] = '#' + hex2(Math.round(linearToSrgb(mean[0]) * 255)) + hex2(Math.round(linearToSrgb(mean[1]) * 255)) +
      hex2(Math.round(linearToSrgb(mean[2]) * 255))
    assets.urls[i] = URL.createObjectURL(blobs[i])
    bm.close()
    onStep(i + 1)
    await yieldFrame() // keep the preloader animating between photos
  }
  if (data) {
    const tex = new DataArrayTexture(data, W, H, bitmaps.length)
    tex.format = RGBAFormat
    tex.type = UnsignedByteType
    tex.colorSpace = SRGBColorSpace
    tex.generateMipmaps = true
    tex.minFilter = LinearMipmapLinearFilter
    tex.magFilter = LinearFilter
    tex.wrapS = tex.wrapT = ClampToEdgeWrapping
    tex.anisotropy = 4
    tex.flipY = false
    tex.unpackAlignment = 4
    tex.name = `photos-${q}`
    tex.needsUpdate = true
    assets.photos = tex
    bus.uPhotos.value = tex
  }
  assets.width = W; assets.height = H
}

// ---- the boot sequence ---------------------------------------------------------------------------------------------
let continued = false
function continueWithout3D() {
  if (continued) return
  continued = true
  store.flags.webgl = false
  emit('webgl', 0)
}

function markReady() {
  if (store.flags.assetsReady) return
  store.flags.assetsReady = true
  resolveReady()
}

/**
 * "Continue without 3D" after a failed load (or the boot script reporting that choice at boot): bring the page up
 * with whatever arrived instead of waiting on assets that will never come. The fonts that arrived are registered;
 * missing families stay on their CSS fallbacks (fontsReady is set anyway, so document.fonts.ready resolves on them).
 * assets.urls stays empty, so photoURL() serves the static photo files (a photo that failed again shows the ink face).
 * If the stalled loads finish later, the normal path still registers the late fonts (registerFont is idempotent).
 */
async function recover(boot: UrjaBoot) {
  continueWithout3D()
  const got = boot.arrived?.('fonts') ?? []
  await registerFonts(got.map(b => (b instanceof ArrayBuffer ? b : undefined)), false)
  store.flags.fontsReady = true
  markReady()
  await finish(boot)
}

/** Called by main.tsx after the App is rendered. Loads, decodes, waits for the first frame, exits the preloader. */
export async function bootSequence() {
  const boot = getBoot()
  boot.attach() // the boot script's own rAF stops; F's 'boot' dom system drives the preloader from now on
  boot.setSlats(store.quality.slats) // one bar per slat of the 3D barcode the preloader crossfades into
  const offBoot = addSystem('dom', (_t, dt) => boot.frame(dt), 'boot')
  void preloaderGone.then(offBoot)
  boot.onContinue = () => { void recover(boot) }
  if (boot.nowebgl) void recover(boot) // "Continue without 3D" was chosen (after a failure) before the app attached
  try {
    const fontBufs = await boot.fonts
    await registerFonts(fontBufs, true)
    store.flags.fontsReady = true
    report(boot, 'decode', .1)
    const blobs = await boot.photos
    await decodePhotos(blobs, i => report(boot, 'decode', .1 + .9 * i / blobs.length))
  } catch (err) {
    console.error('[assets failed]', err)
    store.load.error = String((err as Error)?.message ?? err)
    boot.fail(store.load.error) // shows [Retry] [Continue without 3D]; Retry reloads, Continue → recover()
    return
  }
  markReady()
  if (store.flags.webgl) {
    // Wait for Warmup's first frame, but start the exit by ~3.2 s after navigation (≥ 1.2 s after decode) so the
    // preloader is gone by 4.5 s even when shaders compile slowly (counter roll ≈ .25 s + .65 s crossfade).
    const wait = Math.max(1200, 3200 - performance.now())
    await Promise.race([firstFrame, new Promise<void>(r => setTimeout(r, wait)), webglOff()])
  }
  await finish(boot)
}

const webglOff = () => new Promise<void>(r => {
  if (!store.flags.webgl) { r(); return }
  const off = on('webgl', () => { off(); r() })
})

let resolveGone!: () => void
/** Resolves once the preloader is gone (flags.preloaderDone, 'ready' emitted, scrolling enabled). */
export const preloaderGone = new Promise<void>(r => { resolveGone = r })
let finishing: Promise<void> | null = null
function finish(boot: UrjaBoot) {
  if (finishing) return finishing
  finishing = (async () => {
    if (!store.flags.assetsReady) { store.flags.fontsReady = true; markReady() } // never strand the DOM modules
    await boot.done()
    store.flags.preloaderDone = true
    getLenis()?.start()
    emit('ready', 0)
    resolveGone()
  })()
  return finishing
}
