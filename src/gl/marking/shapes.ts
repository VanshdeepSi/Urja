// The Line's shapes (DESIGN.md §4.6): one chalk path that retraces each era, stored as an RGBA32F "rows" texture of
// S × 4 texels (xyz + w). Pure and Node-importable: no three, no DOM.
//
//   row 0  AADI     the akhara circle, r 1.6 [1.45] at (0, 0, .9)
//   row 1  VIRASAT  the kabaddi court at .36 u/m: sidelines x ±1.8, end lines z ±2.34, midline z 0, baulk ±1.35, bonus ±1.71
//   row 2  UDAAN    the cricket pitch at .2 [.14] u/m along x: edges z ±.305 between the bowling creases x ±2.012,
//                   popping creases 1.22 m inside (to z ±.61), return creases, 3 chalk stumps (.284 u) per end
//   row 3  VIJAY    the javelin arc from P0 (the tip in the photo): α, az, D from scene.ts LINE.arc (the keyframed
//                   camera) or ARC_FIXED here (reduced motion / no WebGL: the fixed 0°/10° camera),
//                   y = y0 + x·tanα − ((y0 + D·tanα)/D²)·x², then a ring around the landing point P1
//
// w: 0 = pen-up (hidden), 1 = chalk on the ground (depth-tested), 2 = glow (the arc: drawn over the wall, HDR).
// The shader mixes rows k → k+1 per sample index, so every row shares the same three index channels; matching
// channels are what make the morphs read (circle squares into the court perimeter, the court squashes into the
// pitch, the pitch peels up into the arc):
//
//   channel A [0, nA)    the main loop: circle → court perimeter → pitch rectangle → the arc. The three loops share
//                        their corner indices (25% per side) and run the same way round, starting front-right and
//                        heading left along the front, so corners morph onto corners and the front edge of the
//                        pitch is the part that peels up into the first stretch of the arc.
//   channel C [nA, nA+nC)  the landing ring (row 3); hidden in rows 0–2 at the ring's own positions, so it draws on
//                        in place behind the arc's comet.
//   channel B [nA+nC, S) the inner lines: hidden in row 0 at the court's positions (they chalk in where they land),
//                        court lines in row 1, the pitch creases and stumps in row 2, hidden in row 3 at the pitch's
//                        positions (they peel up and fade where they were).
//
// Every segment is framed by two hidden "jump" samples placed ε beyond its ends along its own tangent, so the
// ribbon never draws a connector between segments and every visible end keeps its own tangent (clean butt caps).
import type { Layout } from '../../core/store.ts'
import { LINE, WALL, p0 } from '../../core/scene.ts'

export type V3 = [number, number, number]
export const ROWS = 4
/** Channel fractions of S (B takes the rest). */
export const CHANNEL = { A: 0.76, C: 0.1 } as const
const EPS = 1e-3 // jump offset along the segment tangent (world u)

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const len = (a: V3) => Math.hypot(a[0], a[1], a[2])
const dist = (a: V3, b: V3) => len(sub(a, b))
const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const unit = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }

function polyLength(p: V3[]) { let L = 0; for (let i = 1; i < p.length; i++) L += dist(p[i - 1], p[i]); return L }

/** `n` samples uniformly by arc length along polyline p. includeEnd: the last sample is p's end; otherwise the
 *  samples stop one step short of the end (the next side of a loop starts there). */
function resample(p: V3[], n: number, includeEnd = true): V3[] {
  const out: V3[] = []
  if (n <= 0) return out
  const L = polyLength(p)
  if (L < 1e-9 || p.length < 2) { for (let i = 0; i < n; i++) out.push([...p[0]] as V3); return out }
  const steps = includeEnd ? Math.max(1, n - 1) : n
  let seg = 1, acc = 0, segLen = dist(p[0], p[1])
  for (let i = 0; i < n; i++) {
    const target = (n === 1 && includeEnd) ? 0 : (i / steps) * L
    while (seg < p.length - 1 && acc + segLen < target) { acc += segLen; seg++; segLen = dist(p[seg - 1], p[seg]) }
    const t = segLen > 0 ? Math.min(1, Math.max(0, (target - acc) / segLen)) : 0
    out.push(lerp3(p[seg - 1], p[seg], t))
  }
  return out
}

/** A closed loop of 4 sides, each side getting the same share of samples (shared corner indices across rows). */
function loopSamples(sides: V3[][], total: number): V3[] {
  const per = Math.floor((total - 1) / 4), extra = total - 1 - per * 4
  const out: V3[] = []
  for (let s = 0; s < 4; s++) out.push(...resample(sides[s], per + (s < extra ? 1 : 0), false))
  out.push([...sides[0][0]] as V3) // close the loop
  return out
}

interface Seg { pts: V3[]; presampled?: boolean }

/** Write one channel: each segment = jumpIn, samples, jumpOut. Samples are allocated ∝ length (min 2 each). */
function writeChannel(row: Float32Array, start: number, count: number, segs: Seg[], w: number) {
  const fixed = segs.reduce((a, s) => a + (s.presampled ? s.pts.length : 0), 0)
  const free = segs.filter(s => !s.presampled)
  const budget = count - 2 * segs.length - fixed
  if (budget < 2 * free.length) throw new Error(`[shapes] channel too small: ${count} samples for ${segs.length} segments`)
  const lens = free.map(s => polyLength(s.pts))
  const totalLen = lens.reduce((a, b) => a + b, 0) || 1
  // largest-remainder allocation over the budget, 2 minimum per segment
  const spare = budget - 2 * free.length
  const raw = lens.map(l => (l / totalLen) * spare)
  const alloc = raw.map(r => 2 + Math.floor(r))
  let left = budget - alloc.reduce((a, b) => a + b, 0)
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0])
  for (let j = 0; left > 0; j = (j + 1) % order.length, left--) alloc[order[j][1]]++
  let i = start, fi = 0
  const put = (p: V3, ww: number) => { const o = i * 4; row[o] = p[0]; row[o + 1] = p[1]; row[o + 2] = p[2]; row[o + 3] = ww; i++ }
  for (const s of segs) {
    const pts = s.presampled ? s.pts : resample(s.pts, alloc[fi++], true)
    const a = pts[0], b = pts[Math.min(1, pts.length - 1)], y = pts[pts.length - 1], z = pts[Math.max(0, pts.length - 2)]
    const tIn = unit(sub(b, a)), tOut = unit(sub(y, z))
    put([a[0] - tIn[0] * EPS, a[1] - tIn[1] * EPS, a[2] - tIn[2] * EPS], 0)
    for (const p of pts) put(p, w)
    put([y[0] + tOut[0] * EPS, y[1] + tOut[1] * EPS, y[2] + tOut[2] * EPS], 0)
  }
  if (i !== start + count) throw new Error(`[shapes] channel fill mismatch ${i - start} ≠ ${count}`)
}

/** Copy a channel range from one row to another with w forced to 0 (hidden at the same positions). */
function hideCopy(src: Float32Array, dst: Float32Array, start: number, count: number) {
  for (let i = start; i < start + count; i++) {
    const o = i * 4
    dst[o] = src[o]; dst[o + 1] = src[o + 1]; dst[o + 2] = src[o + 2]; dst[o + 3] = 0
  }
}

// ---- the four shapes ------------------------------------------------------------------------------------------
const L = (l: Layout) => (l === 'phone' ? 1 : 0)
const DEG = Math.PI / 180

function arcPoly(cx: number, cz: number, r: number, a0: number, a1: number, steps: number): V3[] {
  const out: V3[] = []
  for (let i = 0; i <= steps; i++) { const a = a0 + (a1 - a0) * (i / steps); out.push([cx + r * Math.cos(a), 0, cz + r * Math.sin(a)]) }
  return out
}

/** Circle sides: quarter arcs from front-right (45°) round through front, left, back, right (angle from +x toward +z). */
function circleSides(layout: Layout): V3[][] {
  const r = LINE.circle.r[L(layout)], c = LINE.circle.centre
  return [0, 1, 2, 3].map(q => arcPoly(c[0], c[2], r, (45 + 90 * q) * DEG, (135 + 90 * q) * DEG, 48))
}

function courtGeom() {
  const c = LINE.court, hx = c.halfX, hz = c.halfZ
  const sides: V3[][] = [
    [[hx, 0, hz], [-hx, 0, hz]], // front, right → left
    [[-hx, 0, hz], [-hx, 0, -hz]], // left, front → back
    [[-hx, 0, -hz], [hx, 0, -hz]], // back, left → right
    [[hx, 0, -hz], [hx, 0, hz]], // right, back → front
  ]
  const line = (z: number): V3[] => [[hx, 0, z], [-hx, 0, z]]
  // inner lines, right → left; the midline first (it chalks in first, under the wall)
  const inner: V3[][] = [line(c.mid), line(c.baulk), line(-c.baulk), line(c.bonus), line(-c.bonus)]
  return { sides, inner }
}

export function pitchDims(layout: Layout) {
  const p = LINE.pitch, k = p.uPerM[L(layout)] / 0.2
  const edgeZ = p.edgeZ * k, bowlX = p.bowlX * k, popX = bowlX - p.poppingInsetM * p.uPerM[L(layout)]
  const popZ = p.poppingZ * k, retX = bowlX + (bowlX - popX), stump = p.stump * k
  // three chalk stumps per end, drawn side by side (as the camera sees a set of stumps), ~2.5× life spacing
  const stumpDX = 0.06 * k
  return { k, edgeZ, bowlX, popX, popZ, retX, stump, stumpDX }
}

/** Pitch: the A loop, and the inner elements in 5 groups that match the court's 5 inner lines one-to-one. */
function pitchGeom(layout: Layout) {
  const d = pitchDims(layout), ex = d.bowlX, ez = d.edgeZ
  const sides: V3[][] = [
    [[ex, 0, ez], [-ex, 0, ez]], // front edge, right → left (the part that peels up into the arc's first stretch)
    [[-ex, 0, ez], [-ex, 0, -ez]], // left bowling crease
    [[-ex, 0, -ez], [ex, 0, -ez]], // back edge
    [[ex, 0, -ez], [ex, 0, ez]], // right bowling crease
  ]
  const pop = (sx: number): V3[] => [[sx * d.popX, 0, d.popZ], [sx * d.popX, 0, -d.popZ]]
  // return creases behind the stumps, run right → left like the court line they come from
  const tail = (sx: number, sz: number): V3[] => sx > 0
    ? [[d.retX, 0, sz * ez], [ex, 0, sz * ez]] : [[-ex, 0, sz * ez], [-d.retX, 0, sz * ez]]
  const stumps = (sx: number): V3[][] => [1, 0, -1].map(o => [[sx * ex + o * d.stumpDX, 0, 0], [sx * ex + o * d.stumpDX, d.stump, 0]] as V3[])
  const groups: V3[][][] = [
    [pop(1), pop(-1)], // ← midline
    [tail(1, 1), tail(-1, 1)], // ← front baulk line
    [tail(1, -1), tail(-1, -1)], // ← back baulk line
    stumps(1), // ← front bonus line
    stumps(-1), // ← back bonus line
  ]
  return { sides, groups }
}

// ---- the arc's tunables ----------------------------------------------------------------------------------------
/** The row-3 arc's tunables for one layout: release angle, lane azimuth, horizontal length, landing ring radius. */
export interface ArcParams { alphaDeg: number; azDeg: number; D: number; ringR: number }
type Tun = number | readonly number[]
const pickTun = (v: Tun, li: number) => (typeof v === 'number' ? v : (v[li] ?? v[0]))
/**
 * The arc under the FIXED camera — reduced motion (M3's 0°/10° pose) and no WebGL (the same pose fitted to the CSS
 * wall) — [desktop, phone]. scene.ts LINE.arc is tuned (LD3) for the keyframed VIJAY camera (7°/3° [4°/5°]); seen from
 * the fixed pose, which looks down 10° from straight ahead, that arc leaves through the top of the frame and lands left
 * of the reserve. Tuned through both fixed cameras (M3's fitted rig and the plain §4.4 fit; they differ by ~20 px at the
 * ring) with the 87.58 label's own placement rules, at 1440×900: launch 47–48° on screen; the ring at x 207–345 /
 * y 394–420 inside the reserve (202–518 × 324–432) — r .55 at D 10 projects ≈ 115 px wide, as large as the default
 * camera's r 1 at D 24.5 —; the label above its right half, clear of the descending arc by ≥ 16 px and of the copy;
 * the apex at y 81–90 under the 72 px header (a short viewport, 1366×657, puts it ~8 px into the header band). A ring
 * landing D 10 / 36° is a nearer, steeper arc than the default one: from straight ahead the far lane would sit on the
 * horizon, above the reserve. Phone (390×844, 360×740, 430×932): launch ≈ 50°, the apex at y 81–100 (clear of the
 * 56 px header; the old 32° / 18 peaked at −12), the ring off-screen left as with the default camera (edge-pinned label).
 */
export const ARC_FIXED = { alphaDeg: [36, 26], azDeg: [45, 62], D: [10, 12], ringR: [0.55, 0.9] } as const
/** QA only (window.__urja.m4.arc): arc tunables tried live before they are written into scene.ts (or ARC_FIXED). Each
 *  field is a number or a [desktop, phone] pair and applies to whichever camera is active; unset fields come from the
 *  defaults. `rev` bumps on every change. */
export const arcTune = { over: null as Partial<Record<keyof ArcParams, Tun>> | null, rev: 0 }
const arcListeners = new Set<() => void>()
export function setArcOverride(o: Partial<Record<keyof ArcParams, Tun>> | null) {
  arcTune.over = o; arcTune.rev++
  arcListeners.forEach(f => f())
}
export const onArcTune = (f: () => void) => { arcListeners.add(f); return () => { arcListeners.delete(f) } }
/** The arc tunables for this layout: scene.ts LINE.arc (the keyframed camera) or ARC_FIXED (`fixed`: reduced motion or
 *  no WebGL), plus any QA override. alphaDeg etc. may be one number or a [desktop, phone] pair. */
export function arcParams(layout: Layout, fixed = false, out: ArcParams = { alphaDeg: 0, azDeg: 0, D: 0, ringR: 0 }): ArcParams {
  const a = (fixed ? ARC_FIXED : LINE.arc) as unknown as Record<keyof ArcParams, Tun>, o = arcTune.over, li = L(layout)
  out.alphaDeg = pickTun(o?.alphaDeg ?? a.alphaDeg, li); out.azDeg = pickTun(o?.azDeg ?? a.azDeg, li)
  out.D = pickTun(o?.D ?? a.D, li); out.ringR = pickTun(o?.ringR ?? a.ringR, li)
  return out
}

export interface ArcGeom { P0: V3; P1: V3; dirX: number; dirZ: number; D: number; tanA: number; ringR: number }
export function arcGeom(layout: Layout, slats: number, fixed = false): ArcGeom {
  const P0 = p0(slats) as V3, a = arcParams(layout, fixed), az = a.azDeg * DEG
  const D = a.D, dirX = -Math.cos(az), dirZ = -Math.sin(az)
  return { P0, P1: [P0[0] + D * dirX, 0, P0[2] + D * dirZ], dirX, dirZ, D, tanA: Math.tan(a.alphaDeg * DEG), ringR: a.ringR }
}
/** Height of the row-3 parabola (and the throw's) at horizontal distance x ∈ [0, D]. */
export const parabolaY = (x: number, y0: number, D: number, tanA: number) => y0 + x * tanA - ((y0 + D * tanA) / (D * D)) * x * x
export const parabolaSlope = (x: number, y0: number, D: number, tanA: number) => tanA - 2 * ((y0 + D * tanA) / (D * D)) * x

function arcPolyline(g: ArcGeom): V3[] {
  const out: V3[] = [], n = 600
  for (let i = 0; i <= n; i++) {
    const x = (i / n) * g.D
    out.push([g.P0[0] + g.dirX * x, parabolaY(x, g.P0[1], g.D, g.tanA), g.P0[2] + g.dirZ * x])
  }
  return out
}
function ringPolyline(g: ArcGeom): V3[] {
  // starts on the side facing the camera (+z), runs once round
  return arcPoly(g.P1[0], g.P1[2], g.ringR, 90 * DEG, 450 * DEG, 96)
}

// ---- the rows texture ------------------------------------------------------------------------------------------
export interface Rows {
  S: number; layout: Layout
  /** Built for the fixed camera (ARC_FIXED: reduced motion / no WebGL). */
  fixed: boolean
  /** S × 4 texels × RGBA, row r at offset r·S·4. */
  data: Float32Array
  nA: number; nC: number; nB: number
  /** Last aT of channel A (loops / arc) and of channel C (ring): heads are scaled to these. aT = i / (S − 1). */
  endA: number; endC: number
  arc: ArcGeom
  /** Length of the official arc (world u), for converting distances along it to aT. */
  arcLen: number
}

export function channelSizes(S: number) {
  const nA = Math.round(CHANNEL.A * S), nC = Math.round(CHANNEL.C * S)
  return { nA, nC, nB: S - nA - nC }
}

export function buildRows(S: number, layout: Layout, slats: number, fixed = false): Rows {
  const { nA, nC, nB } = channelSizes(S)
  const data = new Float32Array(S * ROWS * 4)
  const row = (r: number) => data.subarray(r * S * 4, (r + 1) * S * 4)
  const R0 = row(0), R1 = row(1), R2 = row(2), R3 = row(3)
  const court = courtGeom(), pitch = pitchGeom(layout), arc = arcGeom(layout, slats, fixed)
  const loopN = nA - 2
  const arcPts = arcPolyline(arc)
  // channel A
  writeChannel(R0, 0, nA, [{ pts: loopSamples(circleSides(layout), loopN), presampled: true }], 1)
  writeChannel(R1, 0, nA, [{ pts: loopSamples(court.sides, loopN), presampled: true }], 1)
  writeChannel(R2, 0, nA, [{ pts: loopSamples(pitch.sides, loopN), presampled: true }], 1)
  writeChannel(R3, 0, nA, [{ pts: arcPts }], 2)
  // channel C: the ring, hidden in place in rows 0–2
  writeChannel(R3, nA, nC, [{ pts: ringPolyline(arc) }], 2)
  for (const R of [R0, R1, R2]) hideCopy(R3, R, nA, nC)
  // channel B: 5 groups — each court line (row 1) splits into its own pitch elements (row 2); hidden copies either side
  // each group needs 4 samples per segment (2 jump + 2 points) in its busier row; the spare is shared out evenly
  const b0 = nA + nC, need = pitch.groups.map(gr => 4 * Math.max(1, gr.length))
  const spare = nB - need.reduce((a, b) => a + b, 0)
  if (spare < 0) throw new Error(`[shapes] ribbon too short for the inner lines: S = ${S}`)
  for (let g = 0, at = b0; g < 5; g++) {
    const n = need[g] + Math.floor(spare / 5) + (g < spare % 5 ? 1 : 0)
    writeChannel(R1, at, n, [{ pts: court.inner[g] }], 1)
    writeChannel(R2, at, n, pitch.groups[g].map(pts => ({ pts })), 1)
    at += n
  }
  hideCopy(R1, R0, b0, nB)
  hideCopy(R2, R3, b0, nB)
  const s1 = S - 1
  return { S, layout, fixed, data, nA, nC, nB, endA: (nA - 1) / s1, endC: (nA + nC - 1) / s1, arc, arcLen: polyLength(arcPts) }
}

// ---- chalk polylines (for keeping labels off their own lines) --------------------------------------------------------
/** The chalk of rows 0–2 as world polylines (straight runs as 2-point segments, the circle sampled every 7.5°): what a
 *  leader label must not sit on. Pure; built once per layout. */
export function chalkPolylines(layout: Layout): V3[][][] {
  const circle = circleSides(layout).map(side => side.filter((_, i) => i % 4 === 0 || i === side.length - 1))
  const court = courtGeom(), pitch = pitchGeom(layout)
  return [circle, [...court.sides, ...court.inner], [...pitch.sides, ...pitch.groups.flat()]]
}

// ---- label anchors -------------------------------------------------------------------------------------------------
/** World anchors of the four marking labels (AKHARA, MIDLINE, 22 YARDS, 87.58), per layout. On phone the wall fills
 *  the width and the copy sits under it, so the anchors are the bits of line that show beside the wall's base. */
export function labelAnchors(layout: Layout, slats: number, fixed = false): V3[] {
  const c = LINE.circle, r = c.r[L(layout)], d = pitchDims(layout), g = arcGeom(layout, slats, fixed)
  const phone = layout === 'phone'
  const cx = phone ? 1.4 : r * Math.cos(12 * DEG)
  const cz = phone ? c.centre[2] - Math.sqrt(Math.max(0, r * r - cx * cx)) : c.centre[2] + r * Math.sin(12 * DEG)
  return [
    [c.centre[0] + cx, 0, cz], // the circle, beside the wall's right edge
    [phone ? 1.45 : LINE.court.halfX - 0.22, 0, LINE.court.mid], // the midline, just right of the wall
    [d.bowlX + d.stumpDX, d.stump, 0], // the top of the right-hand stumps
    [g.P1[0] + g.ringR, 0, g.P1[2]], // the landing ring's near-right edge
  ]
}

// ---- static camera (no-WebGL fallback, and a stand-in until M3's camera system is registered) -------------------
export interface CamOut { viewProj: Float32Array; pos: Float32Array; fov: number; ready: boolean }
export const makeCam = (): CamOut => ({ viewProj: new Float32Array(16), pos: new Float32Array(3), fov: 34, ready: false })

const V = new Float64Array(16), P = new Float64Array(16)
/**
 * DESIGN.md §4.4 placement, in plain math (mirrors three's lookAt + setViewOffset + makePerspective):
 *   d = distMul·H·canvasH / (2·tan(fov/2)·slot.h);  pos = T + d(sin yaw cos el, sin el, cos yaw cos el);  lookAt(T)
 *   lens shift: setViewOffset(W, H, W/2 − slot.cx, H/2 − slot.cy, W, H)
 * Writes out.viewProj (column-major, world → clip) and out.pos. Allocation-free.
 */
export function staticCam(out: CamOut, yawDeg: number, elDeg: number, distMul: number, fovDeg: number,
  slotCx: number, slotCy: number, slotH: number, W: number, H: number, near = 0.1, far = 200): CamOut {
  const yaw = yawDeg * DEG, el = elDeg * DEG, t = Math.tan((fovDeg * DEG) / 2)
  const d = (distMul * WALL.H * H) / (2 * t * Math.max(1, slotH))
  const T = WALL.T
  const ex = T[0] + d * Math.sin(yaw) * Math.cos(el), ey = T[1] + d * Math.sin(el), ez = T[2] + d * Math.cos(yaw) * Math.cos(el)
  // camera basis (three's Matrix4.lookAt for a camera: z = eye − target)
  let zx = ex - T[0], zy = ey - T[1], zz = ez - T[2]
  let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l
  let xx = zz, xz = -zx // x = up × z with up = (0, 1, 0)
  const xy = 0
  l = Math.hypot(xx, xz) || 1; xx /= l; xz /= l
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx
  V[0] = xx; V[4] = xy; V[8] = xz; V[12] = -(xx * ex + xy * ey + xz * ez)
  V[1] = yx; V[5] = yy; V[9] = yz; V[13] = -(yx * ex + yy * ey + yz * ez)
  V[2] = zx; V[6] = zy; V[10] = zz; V[14] = -(zx * ex + zy * ey + zz * ez)
  V[3] = 0; V[7] = 0; V[11] = 0; V[15] = 1
  // projection with the view offset
  const aspect = W / Math.max(1, H)
  let top = near * t, height = 2 * top, width = aspect * height, left = -0.5 * width
  left += ((W / 2 - slotCx) * width) / W
  top -= ((H / 2 - slotCy) * height) / H
  const right = left + width, bottom = top - height
  P.fill(0)
  P[0] = (2 * near) / (right - left); P[5] = (2 * near) / (top - bottom)
  P[8] = (right + left) / (right - left); P[9] = (top + bottom) / (top - bottom)
  P[10] = -(far + near) / (far - near); P[11] = -1; P[14] = (-2 * far * near) / (far - near)
  const m = out.viewProj
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    m[c * 4 + r] = P[r] * V[c * 4] + P[4 + r] * V[c * 4 + 1] + P[8 + r] * V[c * 4 + 2] + P[12 + r] * V[c * 4 + 3]
  }
  out.pos[0] = ex; out.pos[1] = ey; out.pos[2] = ez; out.fov = fovDeg; out.ready = true
  return out
}

/**
 * World → canvas CSS px through a column-major viewProj. Writes out[0] = x (right), out[1] = y (down), out[2] = clip.w
 * (≤ 0: behind the camera). Returns false when behind the camera.
 */
export function projectPx(m: ArrayLike<number>, x: number, y: number, z: number, W: number, H: number, out: Float64Array | number[]): boolean {
  const cx = m[0] * x + m[4] * y + m[8] * z + m[12]
  const cy = m[1] * x + m[5] * y + m[9] * z + m[13]
  const cw = m[3] * x + m[7] * y + m[11] * z + m[15]
  out[2] = cw
  if (cw <= 1e-6) { out[0] = -1e5; out[1] = -1e5; return false }
  out[0] = (cx / cw * 0.5 + 0.5) * W
  out[1] = (0.5 - cy / cw * 0.5) * H
  return true
}

/** Stand-in camera keys (DESIGN.md §3.2): yaw°, el°, distMul at s = 0..5, [desktop, phone]. */
const KEYS: readonly (readonly (readonly [number, number, number, number])[])[] = [
  [[0, 0, 5, 1], [1, -8, 11, 1], [2, 10, 9, 1], [3, -12, 17, 1], [4, 7, 3, 1], [4.5, 4, 4, 0.8], [5, 2, 4, 0.62]],
  [[0, 0, 6, 1], [1, -4, 12, 1], [2, 5, 10, 1], [3, -6, 16, 1], [4, 4, 5, 1], [4.5, 4, 4, 0.8], [5, 2, 4, 0.62]],
]
const ss = (x: number) => x * x * (3 - 2 * x)
/** Pose on the stand-in path (smoothstep between keys; reduced motion: the fixed 0°/10° camera). */
export function standInPose(s: number, layout: Layout, reduced: boolean, out: { yaw: number; el: number; dist: number }) {
  if (reduced) { out.yaw = 0; out.el = 10; out.dist = 1; return out }
  const K = KEYS[L(layout)], sc = Math.min(5, Math.max(0, s))
  let i = 0
  while (i < K.length - 2 && sc > K[i + 1][0]) i++
  const a = K[i], b = K[i + 1], u = ss(Math.min(1, Math.max(0, (sc - a[0]) / (b[0] - a[0]))))
  out.yaw = a[1] + (b[1] - a[1]) * u; out.el = a[2] + (b[2] - a[2]) * u; out.dist = a[3] + (b[3] - a[3]) * u
  return out
}
