// Leader labels for the Line (DESIGN.md §4.6): "AKHARA · THE CIRCLE", "KABADDI · THE MIDLINE", "22 YARDS · 20.12 m",
// "← 87.58 m · TOKYO 2020" and, after a desktop throw, "YOU · xx.xx m" (on phone the throw's distance strip, ThrowUI,
// shows the result instead).
//   - Anchored to world points, projected every tick in the 'dom' phase ('labels', 20) through the camera M3 publishes
//     (store.cam), placed with translate3d. Nothing here is computed in useFrame. Under the fixed camera (reduced
//     motion, no WebGL) the 87.58 anchor follows the fixed camera's arc (shapes.ts ARC_FIXED).
//   - Each label's weight is damp(eraWeight³, .15) (reduced motion: the rows' crossfade). The leader draws on by that
//     weight (DrawSVG-style: a pathLength-1 dash) once the line has arrived, and the text fades in behind it, so at half
//     steps — where the anchors' shapes have morphed away — nothing floats detached.
//   - Placement: a short elbow leader with the text on its horizontal run. Candidates are tried in order, the current one
//     first (no flicker while shown); a label that hides starts from its preferred candidate on the next arrival, so the
//     placement never depends on the direction it was reached from. A label never enters the copy slot, the wall's
//     photo, the rail column, another label or the throw's coaching pills (reserved while the grip is in play, + 16 px);
//     its text keeps 4 px off its own chalk (rows 0–2, projected each tick, the stretches hidden by the wall skipped);
//     the 87.58 / YOU labels never sit on the official arc or the user's trail; YOU keeps off the record ring. On
//     desktop the 87.58 label takes the landing reserve (x 14–36vw, y 36–48svh) whenever a candidate fits there.
//     With no valid spot, or an anchor off-screen, a label pins to the nearest clear edge as a pill with an arrow —
//     except YOU with its landing on screen, which never covers it: it sits a short leader above or below the landing,
//     on the side away from the 87.58 label. On phone the 87.58 pill pins in the photo's top band, clear of the arc.
//   - Per tick it allocates nothing: the leader is a 3-point polyline moved through its SVGPointList.
// The layer is aria-hidden: the same facts are in the chapter copy and the throw's live region.
import { useEffect, useRef } from 'react'
import { store } from '../core/store'
import { on } from '../core/events'
import { addSystem } from '../core/loop'
import { assets } from '../core/assets'
import { ERAS } from '../core/content'
import { damp, clamp, clamp01, smoothstep } from '../core/math'
import { DAMP } from '../core/motion'
import {
  labelAnchors, projectPx, arcGeom, arcParams, arcTune, parabolaY, chalkPolylines, type V3, type ArcGeom,
} from '../gl/marking/shapes'
import { tickLine, line, viewCam, VIEW } from '../gl/marking/Marking'
import { TS, KNOCK, onThrow, throwLive } from '../gl/marking/Javelin'
import { HINTS } from './hints'
import './overlay.css'

/** A placement candidate: the elbow at (ex, ey) from the anchor (px), the text on the `dir` side of it (`mid`: centred
 *  on it; `below`: under it instead of over it). `to` lifts the elbow to an absolute height instead: just above the
 *  copy ('copy') or the top of the landing reserve ('res'). `fit` slides the elbow sideways (≤ 48 px, continuously, so
 *  the mouse parallax never makes it hop) to keep the text inside the landing reserve. */
interface Cand { ex: number; ey: number; dir: 1 | -1; to?: 'copy' | 'res'; fit?: 1; mid?: 1; below?: 1 }
/** Candidates per label: [desktop, phone]. */
const CANDS: Cand[][][] = [
  [[{ ex: -34, ey: 46, dir: -1 }, { ex: 30, ey: 44, dir: 1 }, { ex: -30, ey: -40, dir: -1 }, { ex: 40, ey: 74, dir: 1 },
    { ex: -40, ey: 78, dir: -1 }, { ex: 52, ey: 18, dir: 1 }],
    [{ ex: -10, ey: -24, dir: -1 }, { ex: -10, ey: -40, dir: -1 }, { ex: 10, ey: 30, dir: 1 }, { ex: -10, ey: 30, dir: -1 }]],
  [[{ ex: -30, ey: 52, dir: -1 }, { ex: 30, ey: 50, dir: 1 }, { ex: -28, ey: -44, dir: -1 }, { ex: 54, ey: 22, dir: 1 },
    { ex: 40, ey: 84, dir: 1 }, { ex: -40, ey: 88, dir: -1 }, { ex: 60, ey: -26, dir: 1 }, { ex: -30, ey: 34, dir: -1 },
    { ex: -30, ey: 26, dir: -1 }, { ex: -40, ey: 66, dir: -1 }],
    [{ ex: -10, ey: -24, dir: -1 }, { ex: -10, ey: -40, dir: -1 }, { ex: 10, ey: 30, dir: 1 }, { ex: -10, ey: 30, dir: -1 }]],
  [[{ ex: 14, ey: -36, dir: 1 }, { ex: -12, ey: 124, dir: -1 }, { ex: -12, ey: 134, dir: -1 }, { ex: 16, ey: 60, dir: 1 },
    { ex: 40, ey: -60, dir: 1 }, { ex: 36, ey: 96, dir: 1 }, { ex: -12, ey: 160, dir: -1 }],
    [{ ex: -10, ey: -14, dir: -1 }, { ex: -10, ey: -30, dir: -1 }, { ex: 10, ey: 30, dir: 1 }]],
  // 87.58: above the ring's right half (the arc drops into the ring's centre, left of the text), then beside it, then
  // above its left half, clear of the descending arc
  [[{ ex: -14, ey: -18, dir: 1, fit: 1 }, { ex: 20, ey: -20, dir: 1 }, { ex: -14, ey: -34, dir: 1 }, { ex: 22, ey: 26, dir: 1 },
    { ex: -22, ey: -26, dir: -1 }, { ex: -44, ey: -24, dir: -1 }, { ex: -64, ey: -12, dir: -1 }],
    [{ ex: 16, ey: -22, dir: 1 }, { ex: 16, ey: 22, dir: 1 }]],
  // YOU (desktop): beside the landing; when it lands in the gap between the copy and the photo, a tall leader lifts the
  // text above the copy (or to the top of the reserve); then further up on longer leaders. (Phone: the strip.)
  [[{ ex: 22, ey: -30, dir: 1 }, { ex: -22, ey: -30, dir: -1 }, { ex: 18, ey: -62, dir: 1 }, { ex: -18, ey: -62, dir: -1 },
    { ex: 34, ey: 8, dir: 1 }, { ex: -34, ey: 8, dir: -1 }, { ex: -12, ey: 0, dir: -1, to: 'copy' },
    { ex: 12, ey: 0, dir: 1, to: 'copy' }, { ex: -12, ey: 0, dir: -1, to: 'res' }, { ex: 12, ey: 0, dir: 1, to: 'res' },
    { ex: 24, ey: -76, dir: 1 }, { ex: -24, ey: -76, dir: -1 }, { ex: 18, ey: -92, dir: 1 }, { ex: -18, ey: -92, dir: -1 }],
    []],
]
/** An on-screen anchor with no candidate free (YOU, the 87.58 label on a cramped frame): a pill centred on a short
 *  leader above the anchor, or below it — nearest first. The flight may cross these (the copy, the photo, the ring and
 *  the 87.58 label may not). */
const NEAR_UP: Cand[] = [[0, -16], [-36, -16], [36, -16], [0, -40], [-48, -40], [48, -40], [0, -64], [-64, -64], [64, -64],
  [-104, -16], [104, -16], [0, -88], [-80, -88], [80, -88], [-128, -28], [128, -28], [-112, -48], [112, -48]]
  .map(([ex, ey]) => ({ ex, ey, dir: 1 as const, mid: 1 as const }))
const NEAR_DOWN: Cand[] = [[0, 16], [-36, 16], [36, 16], [0, 40], [-48, 40], [48, 40]]
  .map(([ex, ey]) => ({ ex, ey, dir: 1 as const, mid: 1 as const, below: 1 as const }))
const N = 5, REC = 3, YOU = 4

interface LabelRT {
  root: HTMLDivElement | null; text: HTMLSpanElement | null; val: HTMLSpanElement | null
  lead: SVGPolylineElement | null; dot: SVGCircleElement | null; arrow: HTMLSpanElement | null
  w: number; tw: number; th: number; pw: number; ph: number; cand: number; pinned: boolean
  // last written
  lx: number; ly: number; lw: number; lex: number; ley: number; lrun: number; lp: number; shown: boolean; tx: number; ty: number
  arrowDeg: number; arrowOn: boolean
}
const mk = (): LabelRT => ({ root: null, text: null, val: null, lead: null, dot: null, arrow: null, w: 0, tw: 0, th: 0, pw: 0, ph: 0,
  cand: 0, pinned: false, lx: NaN, ly: NaN, lw: -1, lex: NaN, ley: NaN, lrun: NaN, lp: -1, shown: false, tx: NaN, ty: NaN,
  arrowDeg: NaN, arrowOn: false })

interface Box { x0: number; y0: number; x1: number; y1: number }
const box = (): Box => ({ x0: 0, y0: 0, x1: 0, y1: 0 })
const hit = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0
const inside = (a: Box, b: Box) => a.x0 >= b.x0 && a.x1 <= b.x1 && a.y0 >= b.y0 && a.y1 <= b.y1
const SAFE = box(), COPY = box(), WALLB = box(), RES = box(), PHOTO = box()
/** M1's rail, measured on resize (sticky-layer px); empty when absent. */
const RAIL = box()
function measureRail() {
  const rail = document.querySelector('.jr-rail'), sticky = document.querySelector('.stage__sticky')
  RAIL.x0 = RAIL.y0 = RAIL.x1 = RAIL.y1 = 0
  if (!rail || !sticky) return
  const r = rail.getBoundingClientRect(), o = sticky.getBoundingClientRect()
  if (r.width < 1 || r.height < 1) return
  RAIL.x0 = r.left - o.left - 14; RAIL.y0 = r.top - o.top - 14; RAIL.x1 = r.right - o.left + 14; RAIL.y1 = r.bottom - o.top + 14
}
const TB = box()
/** Boxes of the labels already placed this tick (labels never overlap each other). */
const PLACED: Box[] = Array.from({ length: N }, box)
let nPlaced = 0
/** The 87.58 label's box this tick (YOU keeps clear of it, and of its side). */
const RECB = box()
let recPlaced = false
const P = new Float64Array(3)
let anchors: V3[] = labelAnchors('desktop', 28), anchorsLayout = '', anchorsN = -1, anchorsRev = -1, anchorsFixed = false

// screen polylines the 87.58 / YOU labels keep off: the official arc (whole) and the user's flight (whole, while shown);
// YOU also keeps off the record's ring
const NP = 25, NR = 24
const ARC_PTS = new Float64Array(2 * NP), TRAIL_PTS = new Float64Array(2 * NP), RING_PTS = new Float64Array(2 * (NR + 1))
let arcN = 0, trailN = 0, ringN = 0
let arcG: ArcGeom = arcGeom('desktop', 28)
function projectPolys() {
  arcN = 0; trailN = 0; ringN = 0
  const W = VIEW.W, H = VIEW.H, g = arcG
  if (line.op[3] > 0.01 || line.arc > 0) {
    for (let k = 0; k < NP; k++) {
      const x = (g.D * k) / (NP - 1)
      if (projectPx(VIEW.m, g.P0[0] + g.dirX * x, parabolaY(x, g.P0[1], g.D, g.tanA), g.P0[2] + g.dirZ * x, W, H, P)) {
        ARC_PTS[2 * arcN] = P[0]; ARC_PTS[2 * arcN + 1] = P[1]; arcN++
      }
    }
    for (let k = 0; k <= NR; k++) {
      const t = (k / NR) * Math.PI * 2
      if (projectPx(VIEW.m, g.P1[0] + g.ringR * Math.cos(t), 0, g.P1[2] + g.ringR * Math.sin(t), W, H, P)) {
        RING_PTS[2 * ringN] = P[0]; RING_PTS[2 * ringN + 1] = P[1]; ringN++
      }
    }
  }
  if (TS.trailA > 0.01 && TS.D > 0) {
    for (let k = 0; k < NP; k++) {
      const x = (TS.D * k) / (NP - 1)
      if (projectPx(VIEW.m, TS.sx + TS.dirX * x, parabolaY(x, TS.sy, TS.D, TS.tanA), TS.sz + TS.dirZ * x, W, H, P)) {
        TRAIL_PTS[2 * trailN] = P[0]; TRAIL_PTS[2 * trailN + 1] = P[1]; trailN++
      }
    }
  }
}

// the chalk of rows 0–2 (world polylines subdivided to ≤ .25 u, built once per layout), projected for one row per tick
const CH_MAX = 320
const CH = new Float64Array(2 * CH_MAX), CHB = new Uint8Array(CH_MAX) // CHB 1 = starts a polyline
let chN = 0, chRow = -1, chFrame = -1, chalkLayout = '', CHALK: Float64Array[][] = []
function buildChalk(layout: 'desktop' | 'phone') {
  CHALK = chalkPolylines(layout).map(row => row.map(pl => {
    const pts: number[] = []
    for (let k = 0; k < pl.length; k++) {
      if (k > 0) {
        const a = pl[k - 1], b = pl[k], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.25))
        for (let j = 1; j < n; j++) pts.push(a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n, a[2] + ((b[2] - a[2]) * j) / n)
      }
      pts.push(pl[k][0], pl[k][1], pl[k][2])
    }
    return new Float64Array(pts)
  }))
}
function projectChalk(row: number) {
  if (chRow === row && chFrame === store.time.frame) return
  chRow = row; chFrame = store.time.frame; chN = 0
  const polys = CHALK[row]
  if (!polys) return
  for (let q = 0; q < polys.length; q++) {
    const pl = polys[q]
    let first = 1
    for (let k = 0; k < pl.length; k += 3) {
      if (chN >= CH_MAX) return
      const z = pl[k + 2]
      if (!projectPx(VIEW.m, pl[k], pl[k + 1], z, VIEW.W, VIEW.H, P)) { first = 1; continue }
      // behind the wall plane and over the photo: the wall hides it, nothing to keep clear of
      if (z < -0.03 && P[0] > PHOTO.x0 && P[0] < PHOTO.x1 && P[1] > PHOTO.y0 && P[1] < PHOTO.y1) { first = 1; continue }
      CH[2 * chN] = P[0]; CH[2 * chN + 1] = P[1]; CHB[chN] = first; chN++; first = 0
    }
  }
}
function chalkHits(b: Box) {
  for (let k = 1; k < chN; k++) if (!CHB[k] && segHits(CH[2 * k - 2], CH[2 * k - 1], CH[2 * k], CH[2 * k + 1], b)) return true
  return false
}

/** Segment (ax, ay)–(bx, by) against box b (Liang–Barsky). */
function segHits(ax: number, ay: number, bx: number, by: number, b: Box) {
  let t0 = 0, t1 = 1
  const dx = bx - ax, dy = by - ay
  const clip = (p: number, q: number) => {
    if (Math.abs(p) < 1e-9) return q >= 0
    const r = q / p
    if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r } else { if (r < t0) return false; if (r < t1) t1 = r }
    return true
  }
  return clip(-dx, ax - b.x0) && clip(dx, b.x1 - ax) && clip(-dy, ay - b.y0) && clip(dy, b.y1 - ay) && t0 <= t1
}
function polyHits(pts: Float64Array, n: number, b: Box) {
  for (let k = 1; k < n; k++) if (segHits(pts[2 * k - 2], pts[2 * k - 1], pts[2 * k], pts[2 * k + 1], b)) return true
  return false
}
const PB = box()
/** The text box (padded) or the outer half of the diagonal leader touches the official arc (or, withTrail, the user's
 *  flight). */
function crossesFlight(t: Box, ax: number, ay: number, ex: number, ey: number, withTrail: boolean) {
  PB.x0 = t.x0 - 8; PB.y0 = t.y0 - 6; PB.x1 = t.x1 + 8; PB.y1 = t.y1 + 6
  if (polyHits(ARC_PTS, arcN, PB) || (withTrail && polyHits(TRAIL_PTS, trailN, PB))) return true
  // the leader's outer half (its inner end sits on the line it labels)
  const mx = ax + ex * 0.5, my = ay + ey * 0.5
  for (let pass = 0; pass < (withTrail ? 2 : 1); pass++) {
    const pts = pass ? TRAIL_PTS : ARC_PTS, n = pass ? trailN : arcN
    for (let k = 1; k < n; k++) {
      const x0 = pts[2 * k - 2], y0 = pts[2 * k - 1], x1 = pts[2 * k], y1 = pts[2 * k + 1]
      // proper segment intersection of (m → elbow) with the polyline segment
      const d = (ax + ex - mx) * (y1 - y0) - (ay + ey - my) * (x1 - x0)
      if (Math.abs(d) < 1e-9) continue
      const u = ((x0 - mx) * (y1 - y0) - (y0 - my) * (x1 - x0)) / d, v = ((x0 - mx) * (ay + ey - my) - (y0 - my) * (ax + ex - mx)) / d
      if (u >= 0 && u <= 1 && v >= 0 && v <= 1) return true
    }
  }
  return false
}
/** The box (padded 8 px) touches the record ring's projected ellipse. */
function ringHits(t: Box) {
  if (ringN < 3) return false
  PB.x0 = t.x0 - 8; PB.y0 = t.y0 - 8; PB.x1 = t.x1 + 8; PB.y1 = t.y1 + 8
  return polyHits(RING_PTS, ringN, PB)
}
/** The box (padded 16 px) or a point of the leader sits on a reserved coaching pill of the throw. */
function hintHits(t: Box, ax: number, ay: number, ex: number, ey: number) {
  if (!HINTS.on) return false
  for (let k = 0; k < HINTS.n; k++) {
    const h = HINTS.boxes[k]
    if (h.x1 <= h.x0) continue
    if (t.x0 < h.x1 + 16 && t.x1 > h.x0 - 16 && t.y0 < h.y1 + 16 && t.y1 > h.y0 - 16) return true
    for (let q = 1; q <= 6; q++) {
      const px = ax + (ex * q) / 6, py = ay + (ey * q) / 6
      if (px > h.x0 && px < h.x1 && py > h.y0 && py < h.y1) return true
    }
  }
  return false
}

function measureFrame() {
  const v = store.view, phone = v.layout === 'phone', hdr = v.header || (phone ? 56 : 72) // the measured bar
  SAFE.x0 = phone ? 8 : 28; SAFE.x1 = v.w - (phone ? 8 : 24); SAFE.y0 = hdr + 10; SAFE.y1 = VIEW.H > 0 ? Math.min(VIEW.H, v.h) - 12 : v.h - 12
  const c = store.slots.copy, pad = phone ? 6 : 12
  COPY.x0 = c.x - pad; COPY.y0 = c.y - pad; COPY.x1 = c.x + c.w + pad; COPY.y1 = c.y + c.h + pad
  const w = store.slots.wall
  WALLB.x0 = w.x - 4; WALLB.y0 = w.y - 4; WALLB.x1 = w.x + w.w + 4; WALLB.y1 = w.y + w.h + 4
  PHOTO.x0 = w.x + 2; PHOTO.y0 = w.y + 2; PHOTO.x1 = w.x + w.w - 2; PHOTO.y1 = w.y + w.h - 2
  RES.x0 = 0.14 * v.w; RES.x1 = 0.36 * v.w; RES.y0 = 0.36 * v.h; RES.y1 = 0.48 * v.h
}

/** Resolve candidate c for an anchor at (ax, ay) into RC (absolute heights become offsets, `fit` slides into the
 *  reserve). False when it can't apply. */
const RC: Cand = { ex: 0, ey: 0, dir: 1 }
function resolve(L: LabelRT, c: Cand, ax: number, ay: number) {
  RC.ex = c.ex; RC.dir = c.dir; RC.ey = c.ey; RC.mid = c.mid; RC.below = c.below
  if (c.to) {
    const y = c.to === 'copy' ? COPY.y0 - 2 : RES.y0 + L.th + 5
    RC.ey = y - ay
    if (RC.ey > -24) return false // only ever lifts the label, and only when that takes a real leader
  }
  if (c.fit) {
    const x0 = c.dir > 0 ? ax + c.ex : ax + c.ex - L.tw, x1 = x0 + L.tw
    if (x1 > RES.x1) RC.ex -= Math.min(48, x1 - RES.x1)
    else if (x0 < RES.x0) RC.ex += Math.min(48, RES.x0 - x0)
  }
  return true
}
/** Text box of the resolved candidate for an anchor at (ax, ay). */
function textBox(L: LabelRT, c: Cand, ax: number, ay: number, out: Box) {
  const ex = ax + c.ex, ey = ay + c.ey
  out.x0 = c.mid ? ex - L.tw / 2 : c.dir > 0 ? ex : ex - L.tw; out.x1 = out.x0 + L.tw
  if (c.below) { out.y0 = ey + 3; out.y1 = out.y0 + L.th } else { out.y1 = ey - 3; out.y0 = out.y1 - L.th }
  return out
}
/** The resolved candidate's box against the frame, the copy, the photo, the rail and the labels already placed. */
function fits(i: number, ax: number, ay: number) {
  if (TB.x0 < SAFE.x0 || TB.x1 > SAFE.x1 || TB.y0 < SAFE.y0 || TB.y1 > SAFE.y1) return false
  const phone = store.view.layout === 'phone' // phone: the wall fills the width; pills may sit on the photo's edge
  if (hit(TB, COPY) || (!phone && hit(TB, WALLB)) || hit(TB, RAIL)) return false
  for (let k = 0; k < nPlaced; k++) {
    const b = PLACED[k]
    if (hit(TB, b)) return false
    // the diagonal leader may not cut through another label
    for (let q = 1; q <= 6; q++) {
      const px = ax + (RC.ex * q) / 6, py = ay + (RC.ey * q) / 6
      if (px > b.x0 && px < b.x1 && py > b.y0 && py < b.y1) return false
    }
  }
  const ex = ax + RC.ex, ey = ay + RC.ey // the elbow stays out of the copy (and, on desktop, the photo) too
  if (ex > COPY.x0 && ex < COPY.x1 && ey > COPY.y0 && ey < COPY.y1) return false
  if (!phone && ex > WALLB.x0 && ex < WALLB.x1 && ey > WALLB.y0 && ey < WALLB.y1) return false
  if (hintHits(TB, ax, ay, RC.ex, RC.ey)) return false
  if (i === YOU && (ringHits(TB) || (recPlaced && hit(TB, RECB)))) return false
  return true
}
function valid(L: LabelRT, i: number, c: Cand, ax: number, ay: number, inRes: boolean) {
  if (!resolve(L, c, ax, ay)) return false
  textBox(L, RC, ax, ay, TB)
  if (inRes && !inside(TB, RES)) return false
  if (!fits(i, ax, ay)) return false
  // the label's own chalk: its text keeps 4 px clear of the lines it names
  if (i <= 2) {
    projectChalk(i)
    PB.x0 = TB.x0 - 4; PB.y0 = TB.y0 - 4; PB.x1 = TB.x1 + 4; PB.y1 = TB.y1 + 4
    if (chalkHits(PB)) return false
  }
  // the 87.58 label is anchored to the record and never moves for a throw (the trail knocks out under it instead)
  if ((i === REC || i === YOU) && crossesFlight(TB, ax, ay, RC.ex, RC.ey, i === YOU)) return false
  return true
}

export function Labels() {
  const rt = useRef<LabelRT[]>(Array.from({ length: N }, mk))

  useEffect(() => {
    const L = rt.current
    const measure = () => {
      for (const l of L) if (l.text) { l.tw = l.text.offsetWidth; l.th = l.text.offsetHeight; l.pw = 0; l.lex = NaN; l.lp = -1 }
      measureRail()
    }
    measure()
    void assets.ready.then(measure)
    void document.fonts?.ready.then(measure)
    const offR = on('resize', measure)
    const offT = onThrow(e => {
      const val = L[YOU].val
      if (e === 'landed' && val) { val.textContent = `YOU · ${TS.result.toFixed(2)} m`; measure() }
    })
    const off = addSystem('dom', (_t, dt) => {
      tickLine()
      viewCam()
      const v = store.view, n = store.wall.n
      if (v.layout !== anchorsLayout || n !== anchorsN || arcTune.rev !== anchorsRev || line.fixed !== anchorsFixed) {
        anchorsLayout = v.layout; anchorsN = n; anchorsRev = arcTune.rev; anchorsFixed = line.fixed
        anchors = labelAnchors(v.layout, n, line.fixed); arcG = arcGeom(v.layout, n, line.fixed)
      }
      if (v.layout !== chalkLayout) { chalkLayout = v.layout; buildChalk(v.layout) }
      measureFrame()
      nPlaced = 0; recPlaced = false; chRow = -1
      KNOCK.x0 = KNOCK.y0 = KNOCK.x1 = KNOCK.y1 = 0 // the 87.58 label re-publishes its box when it is placed
      const sD = store.stage.sHeld, out = 1 - smoothstep(4.55, 4.95, store.stage.sRaw), reduced = store.flags.reduced // no rubber band
      const st = reduced ? 0.08 : DAMP.labels
      let polys = false
      for (let i = 0; i < N; i++) {
        const l = L[i]
        if (!l.root) continue
        let target: number
        if (i === YOU) target = throwLive.on && v.layout !== 'phone' && TS.phase === 'landed' && TS.result > 0 ? 1 : 0
        else {
          const ew = reduced ? line.op[i] : clamp01(1 - Math.abs(line.morph - i))
          target = ew * ew * ew
          if (i === 0) target *= smoothstep(0.55, 0.95, sD)
          if (i === REC) target *= reduced ? 1 : smoothstep(0.78, 1, line.arc + (line.morph >= 3 ? 1 : 0))
        }
        target *= out * (VIEW.ok ? 1 : 0)
        l.w = damp(l.w, target, st, dt)
        if (l.w < 0.004 && target === 0) l.w = 0
        if (i === YOU && target === 0) l.cand = 0 // a new result is placed afresh (the same throw lands the same way)
        if ((i === REC || i === YOU) && l.w > 0.002 && !polys) { projectPolys(); polys = true }
        place(l, i)
      }
    }, 'labels')
    // QA: window.__urja.m4.gate() — the desktop arc gate, measured through the live camera
    const u = window.__urja
    if (u) u.m4 = { ...(u.m4 ?? {}), gate: () => gate(L[REC]),
      /** QA: the YOU label against its landing (projected), the record ring (+8 px) and the 87.58 label. */
      you: () => {
        const l = L[YOU], r = l.text?.getBoundingClientRect(), q = L[REC].text?.getBoundingClientRect()
        if (!r || !l.shown) return null
        anchorOf(YOU, A); projectPx(VIEW.m, A[0], A[1], A[2], VIEW.W, VIEW.H, P)
        const R = (x: number) => Math.round(x * 10) / 10, b = { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }
        projectPolys()
        const dx = Math.max(b.x0 - P[0], 0, P[0] - b.x1), dy = Math.max(b.y0 - P[1], 0, P[1] - b.y1)
        return { rect: { x0: R(b.x0), y0: R(b.y0), x1: R(b.x1), y1: R(b.y1) }, anchor: [R(P[0]), R(P[1])], dist: R(Math.hypot(dx, dy)),
          ringHit: ringHits(b), recHit: !!q && L[REC].shown && hit(b, { x0: q.left, y0: q.top, x1: q.right, y1: q.bottom }),
          pinned: l.pinned, cand: l.cand, w: R(l.w) }
      },
      /** QA: why each candidate of label i is (not) taken right now. */
      why: (i: number) => {
        const l = L[i]
        anchorOf(i, A); projectPx(VIEW.m, A[0], A[1], A[2], VIEW.W, VIEW.H, P)
        const ax = P[0], ay = P[1], R = (x: number) => Math.round(x)
        measureFrame(); projectPolys(); chRow = -1
        return CANDS[i][store.view.layout === 'phone' ? 1 : 0].map(c => {
          if (!resolve(l, c, ax, ay)) return 'unresolved'
          textBox(l, RC, ax, ay, TB)
          const box = [R(TB.x0), R(TB.y0), R(TB.x1), R(TB.y1)].join(',')
          if (TB.x0 < SAFE.x0 || TB.x1 > SAFE.x1 || TB.y0 < SAFE.y0 || TB.y1 > SAFE.y1) return box + ' frame'
          if (hit(TB, COPY)) return box + ' copy'
          if (store.view.layout !== 'phone' && hit(TB, WALLB)) return box + ' photo'
          if (hit(TB, RAIL)) return box + ' rail'
          if (hintHits(TB, ax, ay, RC.ex, RC.ey)) return box + ' hint'
          if (i === YOU && (ringHits(TB) || (recPlaced && hit(TB, RECB)))) return box + ' ring/87.58'
          if (i <= 2) { projectChalk(i); PB.x0 = TB.x0 - 4; PB.y0 = TB.y0 - 4; PB.x1 = TB.x1 + 4; PB.y1 = TB.y1 + 4; if (chalkHits(PB)) return box + ' chalk' }
          if ((i === REC || i === YOU) && crossesFlight(TB, ax, ay, RC.ex, RC.ey, i === YOU)) return box + ' flight'
          return box + ' ok'
        }).concat([`anchor ${R(ax)},${R(ay)}`, `cand ${l.cand} pinned ${l.pinned}`])
      } }
    return () => { off(); offR(); offT() }
  }, [])

  return (
    <div className="mlabels" aria-hidden="true">
      {Array.from({ length: N }, (_, i) => (
        <div key={i} className={`mlabel mlabel--${i}${i === REC ? ' mlabel--record' : ''}${i === YOU ? ' mlabel--you' : ''}`}
          ref={el => { rt.current[i].root = el }} style={{ visibility: 'hidden' }}>
          <svg className="mlabel__svg" width="1" height="1" focusable="false">
            <polyline className="mlabel__lead" points="0,0 0,0 0,0" pathLength={1} ref={el => { rt.current[i].lead = el }} />
            <circle className="mlabel__dot" r="2.5" ref={el => { rt.current[i].dot = el }} />
          </svg>
          <span className="mlabel__text" ref={el => { rt.current[i].text = el }}>
            <span className="mlabel__arrow" ref={el => { rt.current[i].arrow = el }}>→</span>
            <span className="mlabel__val" ref={el => { rt.current[i].val = el }}>{i < 4 ? ERAS[i].label : 'YOU'}</span>
          </span>
        </div>
      ))}
    </div>
  )
}

function anchorOf(i: number, out: Float64Array) {
  if (i === YOU) {
    out[0] = TS.sx + TS.dirX * TS.D; out[1] = 0; out[2] = TS.sz + TS.dirZ * TS.D
  } else { const a = anchors[i]; out[0] = a[0]; out[1] = a[1]; out[2] = a[2] }
}
const A = new Float64Array(3)

function setLeader(l: LabelRT, ex: number, ey: number, run: number) {
  if (ex === l.lex && ey === l.ley && run === l.lrun) return
  l.lex = ex; l.ley = ey; l.lrun = run
  const pts = l.lead?.points
  if (!pts || pts.numberOfItems < 3) return
  const e = pts.getItem(1), r = pts.getItem(2)
  e.x = ex; e.y = ey; r.x = ex + run; r.y = ey
}

/** An on-screen anchor with no candidate free (YOU, or the 87.58 label on a cramped frame): a short straight leader
 *  to a pill above or below the anchor — never over it. YOU takes the side away from the 87.58 label; the record label
 *  goes up first (the copy is below). The first that fits, else that side clamped into the frame. Writes RC / TB. */
function nearPlace(l: LabelRT, i: number, ax: number, ay: number) {
  const down = i === YOU ? recPlaced && (RECB.y0 + RECB.y1) / 2 < ay : false
  for (let k = 0; k < 2; k++) {
    const list = (k === 0) === down ? NEAR_DOWN : NEAR_UP
    for (let c = 0; c < list.length; c++) {
      resolve(l, list[c], ax, ay); textBox(l, RC, ax, ay, TB)
      if (fits(i, ax, ay)) return true
    }
  }
  return false
}

function place(l: LabelRT, i: number) {
  const root = l.root!
  const show = l.w > 0.002 && VIEW.ok
  if (show !== l.shown) { l.shown = show; root.style.visibility = show ? 'visible' : 'hidden' }
  if (!show) { l.cand = 0; return } // the next arrival starts from the preferred candidate
  anchorOf(i, A)
  const inFront = projectPx(VIEW.m, A[0], A[1], A[2], VIEW.W, VIEW.H, P)
  let ax = P[0], ay = P[1]
  const phone = store.view.layout === 'phone'
  const cands = CANDS[i][phone ? 1 : 0]
  const onScreen = inFront && ax >= SAFE.x0 && ax <= SAFE.x1 && ay >= SAFE.y0 && ay <= SAFE.y1
  let ci = -1, near = false
  if (onScreen) {
    // desktop: the record label takes the landing reserve whenever a candidate fits there
    // until its text shows (it fades in behind the leader), a label re-picks from its preferred candidate every frame,
    // so where it settles never depends on the camera's path in; once legible it holds its place (no hopping)
    const sticky = l.w > 0.6
    for (let pass = i === REC && !phone ? 0 : 1; pass < 2 && ci < 0; pass++) {
      const inRes = pass === 0
      if (sticky && l.cand < cands.length && valid(l, i, cands[l.cand], ax, ay, inRes)) ci = l.cand
      else for (let c = 0; c < cands.length; c++) if (valid(l, i, cands[c], ax, ay, inRes)) { ci = c; break }
    }
    if (ci < 0 && (i === YOU || i === REC)) near = nearPlace(l, i, ax, ay)
  }
  const pinned = ci < 0 && !near
  // the record label carries its own "←"; the others show a rotated arrow while pinned (set before measuring the pill)
  const arrowOn = pinned && i !== REC
  if (arrowOn !== l.arrowOn && l.arrow) { l.arrowOn = arrowOn; l.arrow.style.display = arrowOn ? 'inline-block' : 'none'; l.pw = 0 }
  let tx: number, ty: number, arrowDeg = NaN
  if (!pinned) {
    if (!near) {
      l.cand = ci
      resolve(l, cands[ci], ax, ay)
      textBox(l, RC, ax, ay, TB)
    }
    tx = TB.x0 - ax; ty = TB.y0 - ay
    // leader: anchor → elbow → along under the text (a centred pill: a straight leader to its edge)
    setLeader(l, Math.round(RC.ex), Math.round(RC.ey), RC.mid ? 0 : RC.dir * l.tw)
    if (l.lp !== 0) { l.lp = 0; l.lw = -1 }
  } else {
    // pin to the nearest clear edge, outside the copy (and, on desktop, the photo); the arrow points at the anchor
    if (!l.pinned) { l.pinned = true; root.classList.add('is-pinned') }
    if (!l.pw && l.text) { l.pw = l.text.offsetWidth; l.ph = l.text.offsetHeight }
    const pw = l.pw || l.tw, ph = l.ph || l.th
    let bx: number, by: number
    if (phone && i === REC) {
      // phone: the photo's top band (over the stands, never at head height), on the side the arc leaves clear
      const w = store.slots.wall
      by = w.y + 12
      bx = SAFE.x0
      TB.x0 = bx; TB.x1 = bx + pw; TB.y0 = by; TB.y1 = by + ph
      PB.x0 = TB.x0 - 6; PB.y0 = TB.y0 - 6; PB.x1 = TB.x1 + 6; PB.y1 = TB.y1 + 6
      if (polyHits(ARC_PTS, arcN, PB)) bx = Math.max(SAFE.x0, Math.min(SAFE.x1, w.x + w.w - 12) - pw)
    } else {
      // an anchor on screen is never covered: the pill sits ph + 14 px above it (the arrow points down at it)
      bx = clamp(inFront ? ax - pw / 2 : (ax < VIEW.W / 2 ? -1e4 : 1e4), SAFE.x0, SAFE.x1 - pw)
      by = clamp(inFront ? (onScreen ? ay - ph - 14 : ay - ph / 2) : SAFE.y0, SAFE.y0, SAFE.y1 - ph)
      TB.x0 = bx; TB.x1 = bx + pw; TB.y0 = by; TB.y1 = by + ph
      if (!phone && hit(TB, WALLB)) {
        // beside the photo, on the side the anchor is
        const left = WALLB.x0 - pw - 6, right = WALLB.x1 + 6
        bx = (ax < (WALLB.x0 + WALLB.x1) / 2 && left >= SAFE.x0) || right + pw > SAFE.x1 ? Math.max(SAFE.x0, left) : right
        TB.x0 = bx; TB.x1 = bx + pw
      }
      if (hit(TB, COPY)) by = Math.max(SAFE.y0, COPY.y0 - ph - 4)
    }
    // stack under (or over) any label already pinned / placed there
    for (let tries = 0; tries < 4; tries++) {
      TB.y0 = by; TB.y1 = by + ph
      let clash = -1
      for (let k = 0; k < nPlaced; k++) if (hit(TB, PLACED[k])) { clash = k; break }
      if (clash < 0) break
      const b = PLACED[clash], down = b.y1 + 2, up = b.y0 - ph - 2
      TB.y0 = down; TB.y1 = down + ph
      by = down + ph <= SAFE.y1 && !hit(TB, COPY) ? down : Math.max(SAFE.y0, up)
    }
    // a landing on screen keeps clear of its pill (≥ 12 px): slide the pill sideways, toward the roomier side
    if (onScreen && ax > bx - 12 && ax < bx + pw + 12 && ay > by - 12 && ay < by + ph + 12) {
      const left = ax - 12 - pw, right = ax + 12
      bx = left >= SAFE.x0 && (right + pw > SAFE.x1 || ax - SAFE.x0 > SAFE.x1 - ax) ? left : Math.min(right, SAFE.x1 - pw)
    }
    tx = 0; ty = 0
    const cx = bx + pw / 2, cy = by + ph / 2
    arrowDeg = Math.atan2(ay - cy, ax - cx) * 180 / Math.PI
    ax = bx; ay = by
    if (l.lp !== 1) { l.lp = 1; l.lw = -1 }
  }
  if (!pinned && l.pinned) { l.pinned = false; root.classList.remove('is-pinned') }
  const rx = Math.round(ax * 4) / 4, ry = Math.round(ay * 4) / 4
  if (rx !== l.lx || ry !== l.ly) { l.lx = rx; l.ly = ry; root.style.transform = `translate3d(${rx}px,${ry}px,0)` }
  const qtx = Math.round(tx), qty = Math.round(ty)
  if (qtx !== l.tx || qty !== l.ty) { l.tx = qtx; l.ty = qty; if (l.text) l.text.style.transform = `translate3d(${qtx}px,${qty}px,0)` }
  const ad = arrowOn ? Math.round(arrowDeg) : NaN
  if (arrowOn && ad !== l.arrowDeg && l.arrow) { l.arrowDeg = ad; l.arrow.style.transform = `rotate(${ad}deg)` }
  // remember where this label's text sits (pinned or not) so later labels keep clear of it
  if (l.w > 0.05 && nPlaced < PLACED.length) {
    const b = PLACED[nPlaced++], bw = pinned ? (l.pw || l.tw) : l.tw, bh = pinned ? (l.ph || l.th) : l.th
    b.x0 = ax + tx - 4; b.y0 = ay + ty - 3; b.x1 = ax + tx + bw + 4; b.y1 = ay + ty + bh + 3
    if (i === REC) {
      KNOCK.x0 = b.x0; KNOCK.y0 = b.y0; KNOCK.x1 = b.x1; KNOCK.y1 = b.y1
      RECB.x0 = b.x0; RECB.y0 = b.y0; RECB.x1 = b.x1; RECB.y1 = b.y1; recPlaced = true
    }
  }
  const w = Math.round(l.w * 400) / 400
  if (w !== l.lw) {
    l.lw = w
    // the leader draws on once the line has (nearly) arrived; the text follows it
    const draw = smoothstep(0.3, 0.85, w), text = smoothstep(0.42, 1, w)
    if (l.lead) l.lead.style.strokeDashoffset = String(1 - draw)
    if (l.dot) l.dot.style.opacity = String(smoothstep(0.3, 0.55, w))
    if (l.text) l.text.style.opacity = String(text)
  }
}

// ---- QA gate -----------------------------------------------------------------------------------------------------
const GQ = new Float64Array(3), GA = new Float64Array(3)
function gate(rec: LabelRT) {
  const v = store.view, g = arcGeom(v.layout, store.wall.n, line.fixed), W = VIEW.W, H = VIEW.H
  const at = (x: number, out: Float64Array) =>
    projectPx(VIEW.m, g.P0[0] + g.dirX * x, parabolaY(x, g.P0[1], g.D, g.tanA), g.P0[2] + g.dirZ * x, W, H, out)
  at(0.05, GQ); at(0.6, GA)
  const launchDeg = Math.atan2(GQ[1] - GA[1], GQ[0] - GA[0]) * 180 / Math.PI
  let apexY = Infinity, apexX = 0
  for (let k = 0; k <= 200; k++) if (at((g.D * k) / 200, GA) && GA[1] < apexY) { apexY = GA[1]; apexX = GA[0] }
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
  for (let k = 0; k < 32; k++) {
    const t = (k / 32) * Math.PI * 2
    projectPx(VIEW.m, g.P1[0] + g.ringR * Math.cos(t), 0, g.P1[2] + g.ringR * Math.sin(t), W, H, GA)
    x0 = Math.min(x0, GA[0]); x1 = Math.max(x1, GA[0]); y0 = Math.min(y0, GA[1]); y1 = Math.max(y1, GA[1])
  }
  projectPx(VIEW.m, g.P1[0], 0, g.P1[2], W, H, GA)
  const r = rec.text?.getBoundingClientRect(), R = (x: number) => Math.round(x)
  const res = { x0: R(0.14 * v.w), x1: R(0.36 * v.w), y0: R(0.36 * v.h), y1: R(0.48 * v.h) }
  const ring = { x0: R(x0), x1: R(x1), y0: R(y0), y1: R(y1), cx: R(GA[0]), cy: R(GA[1]) }
  const label = r && rec.shown ? { x0: R(r.left), y0: R(r.top), x1: R(r.right), y1: R(r.bottom) } : null
  const inRes = (b: { x0: number; x1: number; y0: number; y1: number }) => b.x0 >= res.x0 && b.x1 <= res.x1 && b.y0 >= res.y0 && b.y1 <= res.y1
  return {
    launchDeg: Math.round(launchDeg * 10) / 10, ring, apex: { x: R(apexX), y: R(apexY) }, label, reserve: res,
    copyTop: R(store.slots.copy.y), camera: VIEW.standIn ? 'stand-in' : store.flags.webgl ? 'M3' : 'fixed (no WebGL)',
    fixed: line.fixed, arc: arcParams(v.layout, line.fixed), override: !!arcTune.over, pinned: rec.pinned,
    pass: { launch: launchDeg >= 45 && launchDeg <= 58, ring: inRes(ring), label: !!label && inRes(label), apexOnScreen: apexY >= 0,
      apexClearOfHeader: apexY >= (v.header || (v.layout === 'phone' ? 56 : 72)) },
  }
}
