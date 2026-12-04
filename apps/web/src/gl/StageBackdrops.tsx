// Layered 1920x1080 empty-arena architectural backdrops behind the transparent Three.js stage.
// Crossfades opacity cleanly on scroll (s 0..4), drifts subtly (±10px at 1.04 scale) with pointer parallax,
// and applies a soft left-side #0B0908 gradient mask so the left 42% copy column stays razor legible.
import { useEffect, useRef } from 'react'
import { store } from '../core/store'
import { addSystem } from '../core/loop'
import { clamp, damp, smoothstep } from '../core/math'

export const BACKDROP_URLS = [
  '/backdrops/00-hero-bg.webp',
  '/backdrops/01-aadi-bg.webp',
  '/backdrops/02-virasat-bg.webp',
  '/backdrops/03-udaan-bg.webp',
  '/backdrops/04-vijay-bg.webp',
] as const

export function StageBackdrops() {
  const rootRef = useRef<HTMLDivElement>(null)
  const imgRefs = useRef<(HTMLImageElement | null)[]>([])

  useEffect(() => {
    const root = rootRef.current
    if (!root) return

    let px = 0
    let py = 0
    let lastVis = true

    const tick = () => {
      const dt = Math.min(0.05, Math.max(0.001, store.time.dt || 0.016))
      const reduced = store.flags.reduced
      const coarse = store.view.coarse
      const sRaw = store.stage.sRaw
      const s = clamp(store.stage.sDamped, 0, 4)

      const ptr = store.pointer
      const activePtr = !reduced && !coarse && ptr.kind === 'mouse' && ptr.inStage
      const goalX = activePtr ? -clamp(ptr.nx, -1, 1) * 10 : 0
      const goalY = activePtr ? -clamp(ptr.ny, -1, 1) * 10 : 0
      px = reduced ? 0 : damp(px, goalX, 0.25, dt)
      py = reduced ? 0 : damp(py, goalY, 0.25, dt)

      const exitOp = 1 - smoothstep(4.68, 4.98, sRaw)
      root.style.opacity = exitOp.toFixed(3)
      const vis = exitOp > 0.005
      if (vis !== lastVis) {
        lastVis = vis
        root.style.visibility = vis ? '' : 'hidden'
      }

      const base = Math.min(3, Math.floor(s))
      const frac = s >= 4 ? 1 : smoothstep(0.72, 0.96, clamp(s - base, 0, 1))
      const transform = `translate3d(${px.toFixed(2)}px, ${py.toFixed(2)}px, 0) scale(1.04)`

      for (let i = 0; i < BACKDROP_URLS.length; i++) {
        const img = imgRefs.current[i]
        if (!img) continue
        let op = 0
        if (i === base) op = 1 - frac
        else if (i === base + 1) op = frac
        img.style.opacity = op.toFixed(3)
        if (op > 0.004) img.style.transform = transform
      }
    }

    tick()
    return addSystem('dom', tick, 'backdrops')
  }, [])

  return (
    <div ref={rootRef} className="stage-backdrops" aria-hidden="true">
      {BACKDROP_URLS.map((src, i) => (
        <img
          key={src}
          ref={(el) => { imgRefs.current[i] = el }}
          className="stage-backdrop__img"
          src={src}
          alt=""
          decoding="async"
          fetchPriority={i === 0 ? 'high' : 'low'}
          draggable={false}
          style={{ opacity: i === 0 ? 1 : 0 }}
        />
      ))}
      <div className="stage-backdrops__scrim" />
    </div>
  )
}
