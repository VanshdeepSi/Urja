// Quality tiers, the WebGL probe and the runtime frame monitor (DESIGN.md §6.8, §8).
// Starting tier: desktop 3, phone 1, SwiftShader / software GL 1 (locked), weak devices 0. ?tier=N locks it.
// Runtime (unlocked only, full-rate frames only):
//   three consecutive 1 s windows with a mean frame interval > 20 ms → DPR −.25, else tier −1
//   four consecutive "fast" windows, ≥ 4 s after the last change → DPR +.25, else tier +1 (phone max 2)
// "Fast" = mean interval < 12 ms (high-refresh headroom), or no missed vsyncs (< 2%) with < 12 ms of JS work per
// tick (a 60 Hz display caps the interval at 16.7 ms, so headroom there is only visible as work time).
// Hysteresis: after each step down, upgrades are blocked for 8 s × the number of step-downs so far.
// Boot-only fields (never change at runtime): slats, particles, ribbon, photo. Runtime fields: tier, dpr, msaa,
// bloom, halfFloat — every change emits 'tier'.
// Anti-aliasing (amends DESIGN.md §4.8 / §8, lead decision C5): desktop keeps MSAA 4 at tier 3 (2 above DPR 1.25) and
// none below; phones get MSAA from tier 1 up (4 up to DPR 1.5, else 2) and a higher DPR cap (tier 1 1.5, tier 2 1.75),
// because a phone's long wall / monument silhouettes stair-step and crawl without it. The slow-window monitor is the
// safety net (DPR −.25, then tier −1; tier 0 has no MSAA).
// Float targets: bloom needs a renderable half-float buffer (EXT_color_buffer_half_float / _float). Without one the
// composer runs 8-bit with no bloom on every tier (World's uDither8 covers the 8-bit banding), never an empty canvas.
import { store, type Tier } from './store.ts'
import { params } from './params.ts'
import { emit } from './events.ts'

export interface TierSpec {
  dprMax: number; slats: number; ambient: number; emit: number; ribbon: number
  bloom: boolean; bloomLevels: number; noise: boolean; vignette: number; vignettePhone: number
}
/** §8 budget. particles = ambient + emit. */
export const TIERS: readonly TierSpec[] = [
  { dprMax: 1, slats: 20, ambient: 250, emit: 0, ribbon: 512, bloom: false, bloomLevels: 0, noise: false, vignette: .3, vignettePhone: .28 },
  { dprMax: 1.5, slats: 24, ambient: 450, emit: 150, ribbon: 768, bloom: false, bloomLevels: 0, noise: false, vignette: .3, vignettePhone: .28 },
  { dprMax: 1.75, slats: 24, ambient: 600, emit: 200, ribbon: 768, bloom: true, bloomLevels: 5, noise: false, vignette: .4, vignettePhone: .28 },
  { dprMax: 1.5, slats: 28, ambient: 1000, emit: 400, ribbon: 1024, bloom: true, bloomLevels: 7, noise: true, vignette: .4, vignettePhone: .28 },
]

export interface GLProbe { webgl2: boolean; gpu: string; software: boolean; maxTex: number; floatRT: boolean }

/** Half-float colour buffers are renderable (probeGL). Without them bloom is off on every tier. */
let floatRT = true

/** One throwaway 1×1 WebGL2 context: availability, renderer string, float render targets. Never logs. */
export function probeGL(): GLProbe {
  const out: GLProbe = { webgl2: false, gpu: '', software: false, maxTex: 0, floatRT: false }
  try {
    const c = document.createElement('canvas'); c.width = c.height = 1
    const gl = c.getContext('webgl2', { antialias: false, depth: false, stencil: false, failIfMajorPerformanceCaveat: false })
    if (!gl) return out
    out.webgl2 = true
    out.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number
    let gpu = String(gl.getParameter(gl.RENDERER) || '')
    // Chrome masks RENDERER ("WebKit WebGL"); Firefox exposes it (and warns on the debug extension), so only ask
    // for the unmasked string when the plain one is generic.
    if (!gpu || /^webkit webgl$/i.test(gpu)) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info')
      if (ext) gpu = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || gpu)
    }
    out.gpu = gpu
    out.software = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu)
    // The composer's HalfFloat buffers (RGBA16F) are only renderable with one of these; three enables both itself.
    out.floatRT = !!(gl.getExtension('EXT_color_buffer_half_float') || gl.getExtension('EXT_color_buffer_float'))
  } catch { /* no WebGL */ }
  floatRT = out.floatRT
  return out
}

const isPhone = () => store.view.layout === 'phone' ||
  (store.view.coarse && Math.min(screen.width, screen.height) < 768)

function applyTier(t: Tier, boot: boolean) {
  const q = store.quality, spec = TIERS[t]
  q.tier = t
  q.dprMax = spec.dprMax
  q.dpr = Math.min(q.dpr, q.dprMax)
  q.bloom = q.halfFloat = spec.bloom && floatRT
  q.msaa = t === 3 ? (q.dpr <= 1.25 ? 4 : 2) : t >= 1 && isPhone() ? (q.dpr <= 1.5 ? 4 : 2) : 0
  if (boot) {
    q.slats = spec.slats
    q.particles = spec.ambient + spec.emit
    q.ribbon = spec.ribbon
    store.wall.n = spec.slats
  }
}

/** Boot: decide the tier. Call after layout.initView() (needs view.layout) and probeGL(). */
export function initQuality(probe: GLProbe) {
  const q = store.quality
  q.gpu = probe.gpu
  q.photo = window.__urjaBoot?.photoQ ?? 'sd'
  const dev = Math.max(1, window.devicePixelRatio || 1)
  q.dprMin = 1
  const nav = navigator as Navigator & { deviceMemory?: number }
  const weak = (nav.deviceMemory !== undefined && nav.deviceMemory <= 2) || (nav.hardwareConcurrency || 8) <= 2
  let t: Tier
  if (params.tier !== null) { t = params.tier; q.locked = true }
  else if (probe.software) { t = 1; q.locked = true } // SwiftShader: lock, never fall back on fps
  else if (weak) t = 0
  else t = isPhone() ? 1 : 3
  q.dpr = Math.min(dev, TIERS[t].dprMax)
  applyTier(t, true)
}

/** Runtime change (unlocked). Emits 'tier'. */
function change(dpr: number, t: Tier) {
  const q = store.quality
  q.dpr = Math.round(dpr * 100) / 100
  applyTier(t, false)
  emit('tier', q.tier)
}

// ---- monitor ------------------------------------------------------------------------------------------------
const mon = { t0: -1, n: 0, sumI: 0, sumW: 0, late: 0, minI: 1e9, period: 1000 / 60, slow: 0, fast: 0,
  lastChange: 0, degrades: 0, blockedUntil: 0 }

function resetWindow(now: number) { mon.t0 = now; mon.n = 0; mon.sumI = 0; mon.sumW = 0; mon.late = 0; mon.minI = 1e9 }

/**
 * Feed one full-rate rendered frame: now (s, store.time.t), interval since the previous tick (ms), JS work of this
 * tick (ms). Called by the loop only when the frame rendered at full rate, visible, after the preloader.
 */
export function sampleFrame(now: number, intervalMs: number, workMs: number) {
  const q = store.quality
  if (q.locked) return
  if (intervalMs > 100) { resetWindow(now); return } // a gap (tab switch, long task): not representative
  if (mon.t0 < 0) resetWindow(now)
  mon.n++; mon.sumI += intervalMs; mon.sumW += workMs
  if (intervalMs < mon.minI) mon.minI = intervalMs
  if (intervalMs > mon.period * 1.35) mon.late++ // a missed vsync
  if (now - mon.t0 < 1) return
  const n = mon.n, meanI = mon.sumI / n, meanW = mon.sumW / n, lateRatio = mon.late / n
  // Refresh period = shortest interval seen, clamped to a ≥ 57 Hz display: a uniformly slow (GPU-bound) window must
  // never pass for a slow display.
  if (mon.minI < 1e8) mon.period = Math.min(17.5, Math.max(4, mon.minI))
  resetWindow(now)
  const slow = meanI > 20 // three windows over 20 ms → step down
  const fast = !slow && (meanI < 12 || (lateRatio < .02 && meanW < 12)) // headroom: high-refresh, or vsync-locked with light work
  if (slow) { mon.slow++; mon.fast = 0 } else if (fast) { mon.fast++; mon.slow = 0 } else { mon.slow = 0; mon.fast = 0 }

  const maxTier: Tier = isPhone() ? 2 : 3
  const devMax = Math.max(1, window.devicePixelRatio || 1)
  if (mon.slow >= 3) {
    mon.slow = 0; mon.fast = 0; mon.lastChange = now; mon.degrades++
    mon.blockedUntil = now + 8 * mon.degrades
    if (q.dpr - 0.25 >= q.dprMin - 1e-6) change(q.dpr - 0.25, q.tier)
    else if (q.tier > 0) change(q.dpr, (q.tier - 1) as Tier)
  } else if (mon.fast >= 4 && now - mon.lastChange >= 4 && now >= mon.blockedUntil) {
    mon.fast = 0; mon.lastChange = now
    if (q.dpr + 0.25 <= Math.min(q.dprMax, devMax) + 1e-6) change(q.dpr + 0.25, q.tier)
    else if (q.tier < maxTier) change(q.dpr, (q.tier + 1) as Tier)
  }
}

/** Debug / QA: force a tier (locks the monitor). */
export function forceTier(t: Tier) {
  store.quality.locked = true
  change(Math.min(Math.max(1, window.devicePixelRatio || 1), TIERS[t].dprMax), t)
}
