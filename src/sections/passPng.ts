// M5 · the fest pass, drawn in 2D: the lenticular photo window shared by the live card (FestPass.tsx) and the PNG
// download (DESIGN.md §7: "The PNG download uses toBlob").
// drawLenticular() is the wall's prism read-out in miniature (DESIGN.md §4.2 strips): N vertical strips, each a prism
// turning by a = (π/2)·q on the shared wave (smootherstep, SPREAD); the outgoing era fills the left part of the strip
// up to cos a/(cos a + sin a), the incoming era the rest, each compressed and shaded mix(.55, 1, cos a | sin a), with a
// lit edge at the split. Allocation-free per call (no strings, no arrays).
import { PALETTES } from '../core/palette'
import { ERAS, ERA_IDS, MARK_PATHS } from '../core/content'
import { photoURL } from '../core/assets'
import { SPREAD } from '../core/wave'
import { clamp01, smootherstep } from '../core/math'

export const PASS_STRIPS = 14
export const PASS_W = 1080, PASS_H = 1620 // 2:3, the card's own proportions (100u × 150u)

export type RGB = [number, number, number]
const hexRGB = (h: string): RGB => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
/** P1..P4 (AADI … VIJAY) colours as sRGB bytes. */
export const ERA_RGB = [1, 2, 3, 4].map(i => ({ ink: hexRGB(PALETTES[i].ink), paper: hexRGB(PALETTES[i].paper), accent: hexRGB(PALETTES[i].accent) }))
export const rgbStr = (c: RGB) => `${c[0]} ${c[1]} ${c[2]}`
/** Mix two byte colours (for the card's live era blend). */
export function mixRGB(a: RGB, b: RGB, t: number, out: RGB): RGB {
  out[0] = Math.round(a[0] + (b[0] - a[0]) * t); out[1] = Math.round(a[1] + (b[1] - a[1]) * t); out[2] = Math.round(a[2] + (b[2] - a[2]) * t)
  return out
}

export interface Src { img: CanvasImageSource; w: number; h: number }

/**
 * Lenticular window. e ∈ [0, 3] is the era coordinate (0 AADI … 3 VIJAY); origin ∈ [0, 1] is where the wave starts.
 * srcs[i] may be null (not decoded yet): that era is drawn as its ink.
 */
export function drawLenticular(ctx: CanvasRenderingContext2D, srcs: readonly (Src | null)[], e: number, origin: number,
  x0: number, y0: number, W: number, H: number, N = PASS_STRIPS, inks?: readonly string[]) {
  const ec = e < 0 ? 0 : e > 3 ? 3 : e
  const k = Math.min(2, Math.floor(ec)), f = ec - k
  const span = Math.max(origin, 1 - origin, 1e-3)
  ctx.save()
  for (let j = 0; j < N; j++) {
    const xa = Math.round(x0 + (W * j) / N), xb = Math.round(x0 + (W * (j + 1)) / N), sw = xb - xa
    const d = Math.abs((j + .5) / N - origin) / span
    const q = smootherstep(clamp01((f - SPREAD * d) / (1 - SPREAD)))
    const a = q * Math.PI * .5, c = Math.cos(a), s = Math.sin(a)
    const split = (sw * c) / (c + s)
    const u0 = (xa - x0) / W, u1 = (xb - x0) / W
    if (split > .25) slice(ctx, srcs[k], inks?.[k], u0, u1, xa, y0, split, H, 1 - (.55 + .45 * c))
    if (sw - split > .25) slice(ctx, srcs[k + 1], inks?.[k + 1], u0, u1, xa + split, y0, sw - split, H, 1 - (.55 + .45 * s))
    if (q > .002 && q < .998) { // the prism's lit edge where the two faces meet
      ctx.globalAlpha = .38 * Math.sin(2 * a)
      ctx.fillStyle = '#fff'
      ctx.fillRect(xa + split - .5, y0, 1, H)
    }
    if (j > 0) { // hairline seam between prisms
      ctx.globalAlpha = .2
      ctx.fillStyle = '#000'
      ctx.fillRect(xa - .5, y0, 1, H)
    }
  }
  ctx.restore()
}

function slice(ctx: CanvasRenderingContext2D, src: Src | null, ink: string | undefined, u0: number, u1: number,
  dx: number, dy: number, dw: number, dh: number, shade: number) {
  ctx.globalAlpha = 1
  if (src) ctx.drawImage(src.img, u0 * src.w, 0, (u1 - u0) * src.w, src.h, dx, dy, dw, dh)
  else { ctx.fillStyle = ink ?? '#111'; ctx.fillRect(dx, dy, dw, dh) }
  if (shade > .002) { ctx.globalAlpha = shade; ctx.fillStyle = '#000'; ctx.fillRect(dx, dy, dw, dh) }
}

/**
 * Reduced motion: a plain crossfade into era `to`. `from` is a snapshot of what was on screen when the change began
 * (null = no fade: draw `to` alone), so a second change mid-fade continues from the blend that is actually visible.
 */
export function drawCrossfade(ctx: CanvasRenderingContext2D, srcs: readonly (Src | null)[], from: CanvasImageSource | null,
  to: number, t: number, x0: number, y0: number, W: number, H: number, inks?: readonly string[]) {
  const a = from ? clamp01(t) : 1
  ctx.save()
  if (from && a < 1) { ctx.globalAlpha = 1; ctx.drawImage(from, x0, y0, W, H) }
  if (a > 0) {
    ctx.globalAlpha = a
    const s = srcs[to]
    if (s) ctx.drawImage(s.img, 0, 0, s.w, s.h, x0, y0, W, H)
    else { ctx.fillStyle = inks?.[to] ?? '#111'; ctx.fillRect(x0, y0, W, H) }
  }
  ctx.restore()
}

export function loadImage(url: string): Promise<HTMLImageElement> {
  const img = new Image()
  img.decoding = 'async'
  img.src = url
  return img.decode().then(() => img)
}

const markPath = typeof Path2D !== 'undefined' ? new Path2D(MARK_PATHS.join(' ')) : null

function fitFont(ctx: CanvasRenderingContext2D, text: string, weightFamily: string, size: number, maxW: number) {
  let s = size
  for (let i = 0; i < 40; i++) {
    ctx.font = `${weightFamily.replace('{s}', String(Math.round(s)))}`
    if (ctx.measureText(text).width <= maxW) break
    s *= .94
  }
  return s
}
function tracked(ctx: CanvasRenderingContext2D, em: number) {
  const c = ctx as CanvasRenderingContext2D & { letterSpacing?: string }
  if ('letterSpacing' in c) c.letterSpacing = em + 'em'
}

/** The PNG: the pass at 1080 × 1620 for the committed era, with the name. Resolves to a PNG Blob (canvas.toBlob). */
export async function renderPassPng(name: string, era: number): Promise<Blob> {
  const W = PASS_W, H = PASS_H, u = W / 100
  const col = ERA_RGB[era], eraInfo = ERAS[era]
  const ink = `rgb(${col.ink.join(',')})`, paper = `rgb(${col.paper.join(',')})`, accent = `rgb(${col.accent.join(',')})`
  await Promise.all([
    document.fonts.load(`800 ${Math.round(10 * u)}px "Barlow Condensed"`),
    document.fonts.load(`500 ${Math.round(2.4 * u)}px "IBM Plex Mono"`),
    document.fonts.load(`400 ${Math.round(3.6 * u)}px "Archivo Black"`),
  ]).catch(() => { /* fall back to whatever is available */ })
  let photo: Src | null = null
  try { const img = await loadImage(photoURL(ERA_IDS[era])); photo = { img, w: img.naturalWidth, h: img.naturalHeight } } catch { photo = null }

  const cv = document.createElement('canvas')
  cv.width = W; cv.height = H
  const ctx = cv.getContext('2d')
  if (!ctx) throw new Error('2D canvas unavailable')
  // card body (rounded, transparent corners)
  const r = 3.2 * u
  ctx.beginPath()
  ctx.roundRect(0, 0, W, H, r)
  ctx.clip()
  const g = ctx.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, ink); g.addColorStop(1, `rgb(${col.ink.map(v => Math.min(255, v + 14)).join(',')})`)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  // top bar: mark + URJA 2027 · FEST PASS
  if (markPath) {
    ctx.save(); ctx.translate(6 * u, 5.2 * u); ctx.scale((5.4 * u) / 32, (5.4 * u) / 32); ctx.fillStyle = accent; ctx.fill(markPath); ctx.restore()
  }
  ctx.fillStyle = paper
  ctx.textBaseline = 'alphabetic'
  ctx.font = `400 ${Math.round(3.5 * u)}px "Archivo Black", "Arial Black", sans-serif`
  tracked(ctx, .02)
  ctx.fillText('URJA 2027', 12.6 * u, 9.6 * u)
  ctx.font = `500 ${Math.round(2.3 * u)}px "IBM Plex Mono", ui-monospace, monospace`
  tracked(ctx, .14)
  ctx.textAlign = 'right'
  ctx.globalAlpha = .82
  ctx.fillText('FEST PASS', 94 * u, 9.3 * u)
  ctx.globalAlpha = 1
  ctx.textAlign = 'left'
  // photo window (the committed era, flat), with the prism seams
  const px = 6 * u, py = 13.5 * u, pw = 88 * u, ph = pw / .85
  ctx.save()
  ctx.beginPath(); ctx.roundRect(px, py, pw, ph, 1.2 * u); ctx.clip()
  drawLenticular(ctx, [0, 1, 2, 3].map(i => (i === era ? photo : null)), era, 1, px, py, pw, ph, PASS_STRIPS, [ink, ink, ink, ink])
  ctx.restore()
  // era line (as on the live card): number · name on the left, the era's subtitle on the right
  const ly = py + ph + 4.6 * u
  ctx.font = `500 ${Math.round(2.5 * u)}px "IBM Plex Mono", ui-monospace, monospace`
  tracked(ctx, .1)
  ctx.fillStyle = accent
  ctx.fillText(`${String(eraInfo.n).padStart(2, '0')} · ${eraInfo.name}`, 6 * u, ly)
  ctx.textAlign = 'right'
  ctx.fillStyle = paper
  ctx.globalAlpha = .6
  ctx.fillText(eraInfo.subtitle.toUpperCase(), 94 * u, ly)
  ctx.globalAlpha = 1
  ctx.textAlign = 'left'
  // the name
  const nm = (name.trim() || 'Your name').toUpperCase()
  tracked(ctx, 0)
  const size = fitFont(ctx, nm, '800 {s}px "Barlow Condensed", "Arial Narrow", sans-serif', 11.5 * u, 88 * u)
  ctx.font = `800 ${Math.round(size)}px "Barlow Condensed", "Arial Narrow", sans-serif`
  ctx.fillStyle = paper
  ctx.globalAlpha = name.trim() ? 1 : .45
  ctx.fillText(nm, 5.6 * u, ly + 3.2 * u + size * .78)
  ctx.globalAlpha = 1
  // the band: DEMO — NOT A TICKET
  const by = H - 9 * u
  ctx.fillStyle = accent
  ctx.fillRect(0, by, W, 9 * u)
  ctx.fillStyle = ink
  ctx.font = `500 ${Math.round(2.9 * u)}px "IBM Plex Mono", ui-monospace, monospace`
  tracked(ctx, .16)
  ctx.textAlign = 'center'
  ctx.fillText('DEMO — NOT A TICKET', W / 2, by + 5.6 * u)
  // hairline border
  ctx.textAlign = 'left'
  ctx.globalAlpha = .16
  ctx.strokeStyle = paper
  ctx.lineWidth = 2
  ctx.beginPath(); ctx.roundRect(1, 1, W - 2, H - 2, r); ctx.stroke()

  return new Promise<Blob>((resolve, reject) => cv.toBlob(b => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png'))
}
