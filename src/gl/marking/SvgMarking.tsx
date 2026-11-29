// No-WebGL marking (DESIGN.md §5.6): the same four shapes (shapes.ts rows, with the fixed camera's arc, ARC_FIXED),
// projected once per resize with the fixed 0°/10° camera fitted to the chapter slot, drawn as SVG under/over M2's CSS
// wall. Scrubbed by the same line state: each row draws on (dash offset, pathLength 1) and fades with its weight; the
// arc draws on from the tip after the pitch lets go. Lines behind the wall plane are masked by the wall's rect, so the
// court reads as standing under it.
//   - Runs: a polyline continues only between adjacent samples of one segment (pen-ups and projection failures end
//     it), so no connector is ever drawn between segments; a closed loop that ends where it began is joined into one
//     run, so the akhara circle is one front and one back path.
//   - The chalk knocks out of the copy (store.slots.copy + 12 px, feathered), as the ribbon does with uTextRect, while a
//     chapter's copy can be up (the cover keeps its circle).
//   - Its own compositing layer (overlay.css: isolation, z above the CSS wall, clipped to the stage) and masks sized to
//     the stage: with the old ±1e4 mask the preserve-3d CSS wall and the masked SVG composited into stray arcs.
// Per frame it writes only a group transform (hero → chapter slot), four opacities / offsets and the knockout weight,
// and only on change.
import { useEffect, useRef, useState } from 'react'
import { store, type Rect } from '../../core/store'
import { on } from '../../core/events'
import { addSystem } from '../../core/loop'
import { CAMERA } from '../../core/scene'
import { clamp01, smoothstep } from '../../core/math'
import { buildRows, staticCam, makeCam, projectPx, onArcTune } from './shapes'
import { tickLine, line } from './Marking'

interface RowPaths { front: string; back: string; glow: string }
interface Geo { W: number; H: number; cx: number; cy: number; h: number; wall: Rect; copy: Rect; rows: RowPaths[] }
type Kind = keyof RowPaths

const cam = makeCam(), pt = new Float64Array(3)
/** One run of a segment: its kind and its projected points. */
interface Run { kind: Kind; pts: string[] }
function buildGeo(): Geo | null {
  const v = store.view, slot = store.slots.wallChapter
  const box = document.querySelector('.gl') as HTMLElement | null
  const W = v.w, H = box?.clientHeight || v.h
  if (!slot.h || !W) return null
  const cx = slot.x + slot.w / 2, cy = slot.y + slot.h / 2
  staticCam(cam, 0, 10, 1, CAMERA.fov[v.layout === 'phone' ? 1 : 0], cx, cy, slot.h, W, H)
  const S = 512, rows = buildRows(S, v.layout, store.wall.n, true), d = rows.data
  const out: RowPaths[] = []
  for (let r = 0; r < 4; r++) {
    const parts: Record<Kind, string[]> = { front: [], back: [], glow: [] }
    // segments = maximal stretches of visible, projectable, adjacent samples; each splits into runs by kind
    let seg: Run[] = [], cur = null as Run | null, segStart = -1, segEnd = -1
    const endSeg = () => {
      if (seg.length > 1) {
        // a closed loop (the circle, a rectangle) whose first and last runs share a kind: one run across the seam
        const a = seg[0], b = seg[seg.length - 1], o0 = (r * S + segStart) * 4, o1 = (r * S + segEnd) * 4
        const closed = Math.hypot(d[o0] - d[o1], d[o0 + 1] - d[o1 + 1], d[o0 + 2] - d[o1 + 2]) < 1e-4
        if (closed && a.kind === b.kind) { b.pts.push(...a.pts.slice(1)); seg.shift() }
      }
      for (const run of seg) if (run.pts.length > 1) parts[run.kind].push('M' + run.pts.join('L'))
      seg = []; cur = null; segStart = -1
    }
    for (let i = 0; i < S; i++) {
      const o = (r * S + i) * 4, w = d[o + 3]
      if (w <= 0 || !projectPx(cam.viewProj, d[o], d[o + 1], d[o + 2], W, H, pt)) { endSeg(); continue }
      const kind: Kind = w > 1.5 ? 'glow' : d[o + 2] <= 0.002 ? 'back' : 'front'
      const p = pt[0].toFixed(1) + ' ' + pt[1].toFixed(1)
      if (segStart < 0) segStart = i
      segEnd = i
      if (!cur || cur.kind !== kind) {
        // a kind change inside one segment: the new run starts on the previous sample, so the line stays continuous
        const last = cur ? cur.pts[cur.pts.length - 1] : null
        cur = { kind, pts: last && kind !== 'glow' ? [last] : [] }
        seg.push(cur)
      }
      cur.pts.push(p)
    }
    endSeg()
    out.push({ front: parts.front.join(''), back: parts.back.join(''), glow: parts.glow.join('') })
  }
  return { W, H, cx, cy, h: slot.h, wall: { ...slot }, copy: { ...store.slots.copy }, rows: out }
}

export function SvgMarking() {
  const [geo, setGeo] = useState<Geo | null>(null)
  const g = useRef<SVGGElement>(null), gArc = useRef<SVGGElement>(null)
  const rowEls = useRef<(SVGGElement | null)[]>([])
  const glow = useRef<SVGPathElement>(null)
  const knock = useRef<SVGRectElement>(null)
  useEffect(() => {
    const make = () => setGeo(buildGeo())
    make()
    const offR = on('resize', make)
    const offW = on('webgl', make) // runtime switch: the fallback mounts after the stage was measured
    const offA = onArcTune(make) // QA: arc tunables tried live
    return () => { offR(); offW(); offA() }
  }, [])
  useEffect(() => {
    if (!geo) return
    const last = new Float32Array(10).fill(-1)
    const lastSlot = new Float32Array(4).fill(-1)
    return addSystem('dom', () => {
      tickLine()
      const s = store.slots.wall
      if (g.current && (s.x !== lastSlot[0] || s.y !== lastSlot[1] || s.w !== lastSlot[2] || s.h !== lastSlot[3])) {
        lastSlot[0] = s.x; lastSlot[1] = s.y; lastSlot[2] = s.w; lastSlot[3] = s.h
        const k = s.h / geo.h
        const tr = `translate(${(s.x + s.w / 2).toFixed(1)} ${(s.y + s.h / 2).toFixed(1)}) ` +
          `scale(${k.toFixed(4)}) translate(${(-geo.cx).toFixed(1)} ${(-geo.cy).toFixed(1)})`
        g.current.setAttribute('transform', tr)
        gArc.current?.setAttribute('transform', tr)
      }
      const sD = store.stage.sDamped, cover = 0.55 + 0.45 * smoothstep(0.2, 0.9, sD)
      for (let r = 0; r < 4; r++) {
        const el = rowEls.current[r]
        if (!el) continue
        const w = r === 3 ? Math.min(line.op[3], 1) : line.op[r]
        const op = Math.round(clamp01(w * (r === 0 ? cover : 1) * line.fade) * 500) / 500
        if (op !== last[r]) { last[r] = op; el.style.opacity = String(op); el.style.setProperty('--draw', String(1 - smoothstep(0, 0.85, w))) }
      }
      const arc = Math.round(clamp01(line.reduced ? line.op[3] : line.arc) * 500) / 500
      if (arc !== last[8] && glow.current) { last[8] = arc; glow.current.style.strokeDashoffset = String(1 - arc) }
      // the copy knockout follows the chapter copy in (the cover copy sits lower and never meets the circle)
      const kn = Math.round(smoothstep(0.45, 0.8, sD) * 100) / 100
      if (kn !== last[9] && knock.current) { last[9] = kn; knock.current.setAttribute('fill-opacity', String(kn)) }
    })
  }, [geo])
  if (!geo) return null
  const { W, H, wall, copy } = geo
  // the transformed group spans at most the stage scaled by hero/chapter (≥ .5): masks cover 3× the stage, not ±1e4
  return (
    <svg className="svgmark" viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true" focusable="false">
      <defs>
        <mask id="svgmark-wall" maskUnits="userSpaceOnUse" x={-W} y={-H} width={3 * W} height={3 * H}>
          <rect x={-W} y={-H} width={3 * W} height={3 * H} fill="#fff" />
          <rect x={wall.x} y={wall.y} width={wall.w} height={wall.h} fill="#000" />
        </mask>
        <filter id="svgmark-feather" x={-0.25} y={-0.25} width={1.5} height={1.5}>
          <feGaussianBlur stdDeviation={6} />
        </filter>
        <mask id="svgmark-copy" maskUnits="userSpaceOnUse" x={0} y={0} width={W} height={H}>
          <rect x={0} y={0} width={W} height={H} fill="#fff" />
          <rect ref={knock} x={copy.x - 12} y={copy.y - 12} width={copy.w + 24} height={copy.h + 24} rx={10} fill="#000"
            fillOpacity={0} filter="url(#svgmark-feather)" />
        </mask>
      </defs>
      <g mask="url(#svgmark-copy)">
        <g ref={g}>
          {geo.rows.slice(0, 3).map((r, i) => (
            <g key={i} ref={el => { rowEls.current[i] = el }} className={`svgmark__row svgmark__row--${i}`} style={{ opacity: 0 }}>
              {r.back && <path className="svgmark__chalk" d={r.back} mask="url(#svgmark-wall)" pathLength={1} />}
              {r.front && <path className="svgmark__chalk" d={r.front} pathLength={1} />}
            </g>
          ))}
        </g>
      </g>
      <g ref={gArc}>
        <g ref={el => { rowEls.current[3] = el }} className="svgmark__row svgmark__row--3" style={{ opacity: 0 }}>
          {geo.rows[3].glow && <path ref={glow} className="svgmark__glow" d={geo.rows[3].glow} pathLength={1} />}
        </g>
      </g>
    </svg>
  )
}
