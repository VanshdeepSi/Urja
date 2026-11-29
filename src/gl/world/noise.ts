// Baked noise (DESIGN.md §4.3, judges' fix "baked noise"): one 256² RGBA8 tile, generated once at mount, sampled
// with mipmaps + anisotropy by the world shader instead of evaluating noise per pixel.
//   r  fBm, 5 octaves, base period 4 cells   — large mottling (clay patches, turf wear)
//   g  fBm, 4 octaves, base period 16 cells  — mid detail (rake warp, footprints)
//   b  white grain per texel                 — fine grain (averages to .5 in the mips → natural AA)
//   a  Worley F1, period 8, inverted         — clods / tufts
// Every channel tiles (each period divides the tile), and is stretched to the full 0..255 range.
import { DataTexture, RGBAFormat, UnsignedByteType, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping,
  NoColorSpace } from 'three'

export const NOISE_SIZE = 256

// integer hash → [0, 1)
function hash2(x: number, y: number, seed: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2246822519)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

const GX = new Float32Array(256), GY = new Float32Array(256)
for (let i = 0; i < 256; i++) { const a = (i / 256) * Math.PI * 2; GX[i] = Math.cos(a); GY[i] = Math.sin(a) }
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

/** Periodic gradient noise at (x, y) in cell units, period `p` cells. ≈ [−.7, .7]. */
function perlin(x: number, y: number, p: number, seed: number): number {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy
  const x0 = ((ix % p) + p) % p, y0 = ((iy % p) + p) % p, x1 = (x0 + 1) % p, y1 = (y0 + 1) % p
  const g00 = (hash2(x0, y0, seed) * 256) | 0, g10 = (hash2(x1, y0, seed) * 256) | 0
  const g01 = (hash2(x0, y1, seed) * 256) | 0, g11 = (hash2(x1, y1, seed) * 256) | 0
  const n00 = GX[g00] * fx + GY[g00] * fy, n10 = GX[g10] * (fx - 1) + GY[g10] * fy
  const n01 = GX[g01] * fx + GY[g01] * (fy - 1), n11 = GX[g11] * (fx - 1) + GY[g11] * (fy - 1)
  const u = fade(fx), v = fade(fy)
  const a = n00 + (n10 - n00) * u, b = n01 + (n11 - n01) * u
  return a + (b - a) * v
}

function fbm(px: number, py: number, size: number, base: number, octaves: number, seed: number): number {
  let sum = 0, amp = 1, norm = 0, p = base
  for (let o = 0; o < octaves; o++) {
    sum += amp * perlin((px / size) * p, (py / size) * p, p, seed + o * 17)
    norm += amp; amp *= 0.5; p *= 2
  }
  return sum / norm
}

/** Periodic Worley F1 distance (cell units), period `p`. */
function worley(px: number, py: number, size: number, p: number, seed: number): number {
  const x = (px / size) * p, y = (py / size) * p, ix = Math.floor(x), iy = Math.floor(y)
  let best = 9
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = ix + i, cy = iy + j, wx = ((cx % p) + p) % p, wy = ((cy % p) + p) % p
    const dx = cx + hash2(wx, wy, seed) - x, dy = cy + hash2(wx, wy, seed + 101) - y
    const d = dx * dx + dy * dy
    if (d < best) best = d
  }
  return Math.sqrt(best)
}

/** Pure: the RGBA8 bytes of the tile (row-major, size² × 4). Deterministic. */
export function bakeNoise(size = NOISE_SIZE): Uint8Array {
  const n = size * size, ch = [new Float32Array(n), new Float32Array(n), new Float32Array(n), new Float32Array(n)]
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, px = x + 0.5, py = y + 0.5
    ch[0][i] = fbm(px, py, size, 4, 5, 11)
    ch[1][i] = fbm(px, py, size, 16, 4, 37)
    ch[2][i] = hash2(x, y, 73)
    ch[3][i] = -worley(px, py, size, 8, 91)
  }
  const out = new Uint8Array(n * 4)
  for (let c = 0; c < 4; c++) {
    const a = ch[c]
    let lo = Infinity, hi = -Infinity
    for (let i = 0; i < n; i++) { const v = a[i]; if (v < lo) lo = v; if (v > hi) hi = v }
    const k = hi > lo ? 255 / (hi - lo) : 0
    for (let i = 0; i < n; i++) out[i * 4 + c] = Math.round((a[i] - lo) * k)
  }
  return out
}

/** The baked tile as a repeat-wrapped, mipmapped linear-data texture. */
export function makeNoiseTexture(anisotropy = 4): DataTexture {
  const tex = new DataTexture(bakeNoise(NOISE_SIZE), NOISE_SIZE, NOISE_SIZE, RGBAFormat, UnsignedByteType)
  tex.colorSpace = NoColorSpace
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.magFilter = LinearFilter
  tex.minFilter = LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.anisotropy = anisotropy
  tex.flipY = false
  tex.name = 'world-noise'
  tex.needsUpdate = true
  return tex
}
