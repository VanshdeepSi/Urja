// Palettes P0–P4 (DESIGN.md §2.1) and the per-frame blend. Pure and allocation-free after init; Node-importable.
// Blend rule: sPal = damp(s, .25); k = floor(sPal), w = smoothstep(.15, .85, fract(sPal)); P[k] and P[k+1] are mixed
// in LINEAR RGB by w; direction vectors are re-normalised. Exit (e = sPal − 4 ∈ [0,1]): exposure ×(1 − .6e),
// fog density ×(1 + e), bloom ×(1 − .5e). The DOM CSS variables use the same blend (converted back to sRGB).
import { srgbToLinear, linearToSrgb, smoothstep, clamp } from './math.ts'

interface PalSrc {
  zenith: string; horizon: string; band: string; bandK: number; fog: string; fogD: number; ground: string; pitch: string
  key: string; keyI: number; keyDir: [number, number, number]; ink: string; paper: string; accent: string
  glow: string; glowI: number; particle: string; exposure: number; bloom: number; chalkA: number
}

/** Source table, sRGB hex as authored. Index 0 = cover, 1..4 = AADI, VIRASAT, UDAAN, VIJAY. */
export const PALETTES: readonly PalSrc[] = [
  { zenith: '#0D0A0E', horizon: '#4A2A22', band: '#C9774A', bandK: .25, fog: '#22161A', fogD: .030, ground: '#2B1B14', pitch: '#2B1B14',
    key: '#FFB27A', keyI: .35, keyDir: [.78, .10, .62], ink: '#0B0908', paper: '#F3EADB', accent: '#E58A55',
    glow: '#FFB27A', glowI: 1.6, particle: '#C98A5E', exposure: .86, bloom: .50, chalkA: .55 },
  { zenith: '#251917', horizon: '#D9925E', band: '#FFC48F', bandK: .55, fog: '#6B4532', fogD: .026, ground: '#6B3A22', pitch: '#6B3A22',
    key: '#FFC48F', keyI: 1, keyDir: [.78, .30, .55], ink: '#15100D', paper: '#F3EADB', accent: '#E8743B',
    glow: '#FF9A5C', glowI: 2, particle: '#D9A27A', exposure: 1, bloom: .45, chalkA: 1 },
  { zenith: '#0A0C26', horizon: '#3D3A86', band: '#E39A45', bandK: .70, fog: '#1B1C48', fogD: .030, ground: '#2A2440', pitch: '#2A2440',
    key: '#9EA8FF', keyI: .8, keyDir: [-.45, .22, -.86], ink: '#0D0F2E', paper: '#ECEBFA', accent: '#9EA4FF',
    glow: '#8F9BFF', glowI: 2, particle: '#7C86FF', exposure: 1, bloom: .60, chalkA: 1 },
  { zenith: '#02060F', horizon: '#0B2554', band: '#5BA6FF', bandK: .15, fog: '#0A1A33', fogD: .034, ground: '#16263A', pitch: '#A88B5E',
    key: '#F2F7FF', keyI: 1.25, keyDir: [.15, .92, .36], ink: '#05122A', paper: '#EAF2FF', accent: '#6FA6FF',
    glow: '#EAF3FF', glowI: 2.6, particle: '#DCEBFF', exposure: 1, bloom: .90, chalkA: 1 },
  // VIJAY: a golden dawn of victory (antique gold, no green, no neon)
  { zenith: '#120C08', horizon: '#B9793A', band: '#F0C27A', bandK: .55, fog: '#3A2614', fogD: .024, ground: '#3A2818', pitch: '#3A2818',
    key: '#FFE2B0', keyI: .95, keyDir: [-.35, .25, -.90], ink: '#140E08', paper: '#F5EBDA', accent: '#E0A64B',
    glow: '#F0B860', glowI: 2.1, particle: '#E8B66A', exposure: 1, bloom: .80, chalkA: 1 },
]

/** The light Record section (static, not blended). */
export const LIGHT = { paper: '#F1E6D2', ink: '#120E0B', accent: '#A8481C' } as const

const COLORS = ['zenith', 'horizon', 'band', 'fog', 'ground', 'pitch', 'key', 'ink', 'paper', 'accent', 'glow', 'glowBase', 'particle'] as const
export type PalColor = typeof COLORS[number]
const SCALARS = ['bandK', 'fogD', 'exposure', 'bloom', 'chalkA'] as const

/** sRGB hex → linear RGB triple. */
export function hexToLinear<T extends Float32Array | number[] = Float32Array>(hex: string, out: T = new Float32Array(3) as T): T {
  const n = parseInt(hex.slice(1), 16)
  out[0] = srgbToLinear(((n >> 16) & 255) / 255); out[1] = srgbToLinear(((n >> 8) & 255) / 255); out[2] = srgbToLinear((n & 255) / 255)
  return out
}

// Precomputed linear sources: key = colour × I, glow = colour × I (HDR), glowBase = colour; keyDir normalised.
type Lin = Record<PalColor, Float32Array> & Record<typeof SCALARS[number], number> & { keyDir: Float32Array }
const LIN: Lin[] = PALETTES.map(p => {
  const o = {} as Lin
  for (const c of COLORS) o[c] = hexToLinear(c === 'glowBase' ? p.glow : (p as unknown as Record<string, string>)[c])
  for (let i = 0; i < 3; i++) { o.key[i] *= p.keyI; o.glow[i] *= p.glowI }
  for (const s of SCALARS) o[s] = p[s]
  const d = p.keyDir, l = Math.hypot(d[0], d[1], d[2]) || 1
  o.keyDir = new Float32Array([d[0] / l, d[1] / l, d[2] / l])
  return o
})

const f3 = () => new Float32Array(3)
/** The blended palette, rewritten in place by blendPalette(). Colours are LINEAR RGB. */
export const pal = {
  zenith: f3(), horizon: f3(), band: f3(), fog: f3(), ground: f3(), pitch: f3(),
  key: f3(), keyDir: f3(), ink: f3(), paper: f3(), accent: f3(), glow: f3(), glowBase: f3(), particle: f3(),
  bandK: 0, fogD: 0, exposure: 1, bloom: .5, chalkA: .55,
  /** k + w ∈ [0, 4]: 0 cover, 1 AADI … 4 VIJAY (the smoothed era coordinate every blend uses). */
  era: 0, k: 0, w: 0,
  /** Exit amount e ∈ [0, 1] (sPal − 4). */
  exit: 0,
  /** Weights of P0..P4 (two neighbours non-zero). weights[3] is the UDAAN (floodlight) weight. */
  weights: new Float32Array(5),
}
export type Pal = typeof pal

export function blendPalette(sPal: number, out: Pal = pal): Pal {
  const s = clamp(sPal, 0, 5)
  let k: number, w: number
  if (s >= 4) { k = 3; w = 1 } else { k = Math.floor(s); w = smoothstep(.15, .85, s - k) }
  const a = LIN[k], b = LIN[k + 1], iw = 1 - w
  for (let i = 0; i < COLORS.length; i++) {
    const c = COLORS[i], o = out[c], A = a[c], B = b[c]
    o[0] = A[0] * iw + B[0] * w; o[1] = A[1] * iw + B[1] * w; o[2] = A[2] * iw + B[2] * w
  }
  for (let i = 0; i < SCALARS.length; i++) { const sc = SCALARS[i]; out[sc] = a[sc] * iw + b[sc] * w }
  const d = out.keyDir, A = a.keyDir, B = b.keyDir
  d[0] = A[0] * iw + B[0] * w; d[1] = A[1] * iw + B[1] * w; d[2] = A[2] * iw + B[2] * w
  const l = Math.hypot(d[0], d[1], d[2])
  if (l > 1e-5) { d[0] /= l; d[1] /= l; d[2] /= l } else { d[0] = 0; d[1] = 1; d[2] = 0 }
  const e = clamp(s - 4, 0, 1)
  out.exit = e
  out.exposure *= 1 - .6 * e
  out.fogD *= 1 + e
  out.bloom *= 1 - .5 * e
  out.k = k; out.w = w; out.era = Math.min(4, k + w)
  out.weights.fill(0); out.weights[k] = iw; out.weights[k + 1] = w
  return out
}

/** Linear RGB triple → sRGB bytes (0..255), written into `out`. */
export function linearToBytes(lin: ArrayLike<number>, out: Uint8Array | number[]) {
  for (let i = 0; i < 3; i++) out[i] = Math.round(clamp(linearToSrgb(clamp(lin[i], 0, 1)), 0, 1) * 255)
  return out
}
