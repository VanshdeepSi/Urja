// Geometry for the hero monument (LD1). The glyph outlines come from glyphs.json (written at build time by
// scripts/glyphs.mjs from public/fonts/ArchivoBlack.ttf): THREE.ShapePath → shapes (three resolves the R's and A's
// counters by nonzero winding, so the TrueType contours need no re-orientation) → ExtrudeGeometry with a small
// rounded bevel → normals creased at 35° (smooth along the curves, crisp where the bevel meets the faces) → ONE merged
// geometry (one draw call) carrying aLetter (0..3) for the per-letter pose in the vertex shader.
// Units: cap height = 1, glyph x from its pen origin, y = 0 on the ground (each glyph's lowest point, bevel included),
// z ∈ [−THICK, 0] (front cap at z 0). Built in font units first (toCreasedNormals welds at 0.01 units).
//
// glyphMask(): the four glyphs rasterised into a small R8 atlas (Path2D, nonzero) and blurred, mipmapped — the soft
// footprint / silhouette the shadow decal samples (contact AO and the key light's cast shadow).
import { DataTexture, ExtrudeGeometry, Float32BufferAttribute, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RedFormat,
  ShapePath, UnsignedByteType, ClampToEdgeWrapping, type BufferGeometry } from 'three'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import GLYPHS from './glyphs.json'
import { LETTERS, SLAB, type MonumentGlyphs } from './monumentPhysics'

type Cmd = (string | number)[]
interface Glyph { adv: number; bbox: number[]; cmds: Cmd[] }
const G = GLYPHS as unknown as { capHeight: number; word: string; glyphs: Record<string, Glyph>; kerning: Record<string, number> }
export const WORD = G.word
const CAP = G.capHeight
const glyph = (i: number) => G.glyphs[WORD[i]]

/** Per-glyph metrics in cap units, bevel included (the placement solve and the shadow decal use them). */
export function glyphMetrics(): MonumentGlyphs {
  const bs = SLAB.bevelSize
  const glyphs = Array.from({ length: LETTERS }, (_, i) => {
    const g = glyph(i)
    return { adv: g.adv / CAP, x0: g.bbox[0] / CAP - bs, x1: g.bbox[2] / CAP + bs, y0: g.bbox[1] / CAP - bs }
  })
  const kern = Array.from({ length: LETTERS }, (_, i) => (i + 1 < LETTERS ? (G.kerning[WORD[i] + WORD[i + 1]] ?? 0) / CAP : 0))
  return { glyphs, kern }
}

/** Replay a glyph's commands into a path-like sink (ShapePath or Path2D), skipping zero-length lines. */
function trace(g: Glyph, p: { moveTo(x: number, y: number): void; lineTo(x: number, y: number): void
  quadraticCurveTo(a: number, b: number, x: number, y: number): void
  bezierCurveTo(a: number, b: number, c: number, d: number, x: number, y: number): void }, close?: () => void) {
  let cx = NaN, cy = NaN
  for (const c of g.cmds) {
    const n = c as number[]
    switch (c[0]) {
      case 'M': p.moveTo(n[1], n[2]); cx = n[1]; cy = n[2]; break
      case 'L': if (n[1] !== cx || n[2] !== cy) { p.lineTo(n[1], n[2]); cx = n[1]; cy = n[2] } break
      case 'Q': p.quadraticCurveTo(n[1], n[2], n[3], n[4]); cx = n[3]; cy = n[4]; break
      case 'C': p.bezierCurveTo(n[1], n[2], n[3], n[4], n[5], n[6]); cx = n[5]; cy = n[6]; break
      case 'Z': close?.(); break
    }
  }
}

export interface MonumentGeometry { geo: BufferGeometry; tris: number; holes: number[] }

/** lite: tier ≤ 1 (fewer curve and bevel segments). */
export function buildMonumentGeometry(lite = false): MonumentGeometry {
  const parts: BufferGeometry[] = [], holes: number[] = [], q = lite ? 1 : 0
  const depth = SLAB.depth * CAP, bt = SLAB.bevelThickness * CAP, bs = SLAB.bevelSize * CAP
  for (let i = 0; i < LETTERS; i++) {
    const g = glyph(i), path = new ShapePath()
    trace(g, path)
    const shapes = path.toShapes()
    holes.push(shapes.reduce((a, s) => a + s.holes.length, 0))
    const ex = new ExtrudeGeometry(shapes, { depth, steps: 1, bevelEnabled: true, bevelThickness: bt, bevelSize: bs,
      bevelOffset: 0, bevelSegments: SLAB.bevelSegments[q], curveSegments: SLAB.curveSegments[q] })
    ex.deleteAttribute('uv')
    const geo = toCreasedNormals(ex, (35 * Math.PI) / 180) // non-indexed already: modified in place
    // front cap to z 0, the glyph's lowest point (bevel included) to y 0, then cap units
    geo.translate(0, -(g.bbox[1] - bs), -(depth + bt))
    geo.scale(1 / CAP, 1 / CAP, 1 / CAP)
    geo.setAttribute('aLetter', new Float32BufferAttribute(new Float32Array(geo.attributes.position.count).fill(i), 1))
    parts.push(geo)
  }
  const geo = mergeGeometries(parts)
  parts.forEach(p => p.dispose())
  if (!geo) throw new Error('[monument] merge failed')
  geo.computeBoundingSphere()
  return { geo, tris: geo.attributes.position.count / 3, holes }
}

// ---- the soft glyph masks ----------------------------------------------------------------------------------------
/** Atlas layout: LETTERS cells side by side, each MASK.cell px square, covering glyph x ∈ [x0 − pad, x0 − pad + span]
 *  and y ∈ [−pad, span − pad] in cap units (rows stored bottom-up, so v grows with y). */
export const MASK = { cell: 128, pad: 0.2, span: 1.5, blur: 4 } as const

export function glyphMask(): DataTexture {
  const C = MASK.cell, W = C * LETTERS, H = C, k = C / MASK.span // px per cap unit
  const data = new Uint8Array(W * H)
  const tex = new DataTexture(data, W, H, RedFormat, UnsignedByteType)
  tex.generateMipmaps = true
  tex.minFilter = LinearMipmapLinearFilter; tex.magFilter = LinearFilter
  tex.wrapS = tex.wrapT = ClampToEdgeWrapping
  tex.colorSpace = NoColorSpace; tex.flipY = false; tex.unpackAlignment = 1
  tex.name = 'monument-mask'
  try {
    const cv = document.createElement('canvas')
    cv.width = W; cv.height = H
    const ctx = cv.getContext('2d', { willReadFrequently: true })
    if (ctx) {
      const m = glyphMetrics()
      ctx.fillStyle = '#fff'
      for (let i = 0; i < LETTERS; i++) {
        const g = glyph(i), y0f = g.bbox[1] - SLAB.bevelSize * CAP // the geometry puts this font y on the ground
        // font units (fx, fy) → cell px: X = i·C + (fx/CAP − (x0 − pad))·k, Y = H − ((fy − y0f)/CAP + pad)·k
        ctx.setTransform(k / CAP, 0, 0, -k / CAP, i * C + (MASK.pad - m.glyphs[i].x0) * k, H + (y0f / CAP - MASK.pad) * k)
        const p = new Path2D()
        trace(g, p, () => p.closePath())
        ctx.fill(p, 'nonzero')
      }
      const px = ctx.getImageData(0, 0, W, H).data
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) data[(H - 1 - y) * W + x] = px[(y * W + x) * 4]
      cv.width = cv.height = 0
      blur(data, W, H, MASK.blur)
    }
  } catch (err) { console.error('[monument mask]', err) }
  tex.needsUpdate = true
  return tex
}

/** Three separable box passes ≈ a Gaussian (σ ≈ r). In place. */
function blur(d: Uint8Array, W: number, H: number, r: number) {
  const tmp = new Float32Array(Math.max(W, H)), src = new Float32Array(Math.max(W, H)), n = 2 * r + 1
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < H; y++) { // rows
      for (let x = 0; x < W; x++) src[x] = d[y * W + x]
      let acc = 0
      for (let x = -r; x <= r; x++) acc += src[Math.min(W - 1, Math.max(0, x))]
      for (let x = 0; x < W; x++) {
        tmp[x] = acc / n
        acc += src[Math.min(W - 1, x + r + 1)] - src[Math.max(0, x - r)]
      }
      for (let x = 0; x < W; x++) d[y * W + x] = Math.round(tmp[x])
    }
    for (let x = 0; x < W; x++) { // columns
      for (let y = 0; y < H; y++) src[y] = d[y * W + x]
      let acc = 0
      for (let y = -r; y <= r; y++) acc += src[Math.min(H - 1, Math.max(0, y))]
      for (let y = 0; y < H; y++) {
        tmp[y] = acc / n
        acc += src[Math.min(H - 1, y + r + 1)] - src[Math.max(0, y - r)]
      }
      for (let y = 0; y < H; y++) d[y * W + x] = Math.round(tmp[y])
    }
  }
}
