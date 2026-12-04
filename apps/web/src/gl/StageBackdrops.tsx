// Layered 1920x1080 empty-arena architectural backdrops behind the transparent Three.js stage.
// Priority-loads 00-hero-bg.webp immediately, then sequentially preloads & decodes Eras 1-4 off-thread
// (img.decode()) inside requestIdleCallback (150ms setTimeout fallback) so crossfades never hitch.
import { useEffect, useRef, useState } from 'react'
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

const VELVET_DIM = [0.42, 0.28, 0.28, 0.62, 0.70] as const

const backdropJobs: (Promise<void> | null)[] = [null, null, null, null, null]
const backdropReady = [false, false, false, false, false]

function scheduleIdle(cb: () => void): number {
  if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
    return (window as unknown as { requestIdleCallback: (fn: () => void, opts?: { timeout: number }) => number })
      .requestIdleCallback(cb, { timeout: 600 })
  }
  return globalThis.setTimeout(cb, 150) as unknown as number
}

function cancelIdle(id: number) {
  if (!id) return
  if (typeof window !== 'undefined' && 'cancelIdleCallback' in window) {
    ;(window as unknown as { cancelIdleCallback: (n: number) => void }).cancelIdleCallback(id)
  } else {
    clearTimeout(id)
  }
}

export function StageBackdrops() {
  const rootRef = useRef<HTMLDivElement>(null)
  const imgRefs = useRef<(HTMLImageElement | null)[]>([])
  const [readyMask, setReadyMask] = useState<boolean[]>([true, backdropReady[1], backdropReady[2], backdropReady[3], backdropReady[4]])
  const prioritizeRef = useRef<(idx: number) => void>(() => {})

  useEffect(() => {
    let alive = true
    let idleId = 0

    const preloadAndDecode = (idx: number): Promise<void> => {
      if (idx <= 0 || idx >= BACKDROP_URLS.length) return Promise.resolve()
      if (backdropReady[idx]) return Promise.resolve()
      if (backdropJobs[idx]) return backdropJobs[idx]!

      const loader = new Image()
      loader.decoding = 'async'
      loader.src = BACKDROP_URLS[idx]

      const job = loader
        .decode()
        .catch(() => {})
        .then(() => {
          backdropReady[idx] = true
          if (!alive) return
          setReadyMask((prev) => {
            if (prev[idx]) return prev
            const next = prev.slice()
            next[idx] = true
            return next
          })
        })
      backdropJobs[idx] = job
      return job
    }

    prioritizeRef.current = (idx: number) => {
      if (!backdropReady[idx]) void preloadAndDecode(idx)
    }

    const startSequentialQueue = async () => {
      const heroEl = imgRefs.current[0]
      if (heroEl && typeof heroEl.decode === 'function') {
        await heroEl.decode().catch(() => {})
      }
      if (!alive) return

      let nextIdx = 1
      const step = () => {
        if (!alive) return
        while (nextIdx < BACKDROP_URLS.length && backdropReady[nextIdx]) {
          nextIdx++
        }
        if (nextIdx >= BACKDROP_URLS.length) return
        const idx = nextIdx++
        void preloadAndDecode(idx).then(() => {
          if (alive && nextIdx < BACKDROP_URLS.length) idleId = scheduleIdle(step)
        })
      }

      idleId = scheduleIdle(step)
    }

    void startSequentialQueue()

    return () => {
      alive = false
      cancelIdle(idleId)
    }
  }, [])

  useEffect(() => {
    const root = rootRef.current
    if (!root) return

    const isTouchDevice =
      typeof window !== 'undefined' &&
      (window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0)
    let px = 0
    let py = 0
    let lastVis = true
    let lastOpStr = ''
    let lastTf = ''
    let lastDimStr = ''
    const imgOps = new Float32Array(BACKDROP_URLS.length).fill(-1)

    const tick = () => {
      const dt = Math.min(0.05, Math.max(0.001, store.time.dt || 0.016))
      const reduced = store.flags.reduced
      const coarse = store.view.coarse
      const sRaw = store.stage.sRaw
      const s = clamp(store.stage.sHeld, 0, 4)

      const exitOp = store.flags.renderActive ? 1 - smoothstep(4.55, 4.95, sRaw) : 0
      const exitStr = exitOp.toFixed(3)
      if (exitStr !== lastOpStr) {
        lastOpStr = exitStr
        root.style.opacity = exitStr
      }
      const vis = exitOp > 0.005
      if (vis !== lastVis) {
        lastVis = vis
        root.style.visibility = vis ? '' : 'hidden'
      }
      if (!vis) return

      const ptr = store.pointer
      const activePtr = !reduced && !isTouchDevice && !coarse && ptr.kind === 'mouse' && ptr.inStage
      const goalX = activePtr ? -clamp(ptr.nx, -1, 1) * 10 : 0
      const goalY = activePtr ? -clamp(ptr.ny, -1, 1) * 10 : 0
      px = reduced ? 0 : damp(px, goalX, 0.25, dt)
      py = reduced ? 0 : damp(py, goalY, 0.25, dt)

      const base = Math.min(3, Math.floor(s))
      const frac = s >= 4 ? 1 : smoothstep(0.56, 0.92, clamp(s - base, 0, 1))
      const nextIdx = s >= 4 ? 4 : Math.min(4, base + 1)

      // Prioritize upcoming backdrop immediately if user scrolls fast into an era before idle queue reached it
      if (!backdropReady[base]) prioritizeRef.current(base)
      if (!backdropReady[nextIdx] && s > base + 0.05) prioritizeRef.current(nextIdx)

      const dimVal = VELVET_DIM[base] + (VELVET_DIM[nextIdx] - VELVET_DIM[base]) * frac
      const dimStr = dimVal.toFixed(3)
      if (dimStr !== lastDimStr) {
        lastDimStr = dimStr
        root.style.setProperty('--ath-dim', dimStr)
      }

      const transform = `translate3d(${px.toFixed(2)}px, ${py.toFixed(2)}px, 0) scale(1.04)`
      const tfChanged = transform !== lastTf
      if (tfChanged) lastTf = transform

      for (let i = 0; i < BACKDROP_URLS.length; i++) {
        const img = imgRefs.current[i]
        if (!img) continue
        let op = 0
        if (i === base) op = 1 - frac
        else if (i === base + 1) op = frac
        const opRounded = Math.round(op * 1000) / 1000
        if (opRounded !== imgOps[i]) {
          imgOps[i] = opRounded
          img.style.opacity = opRounded.toFixed(3)
        }
        if (opRounded > 0.004 && tfChanged) img.style.transform = transform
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
          src={readyMask[i] ? src : undefined}
          alt=""
          decoding="async"
          fetchPriority={i === 0 ? 'high' : 'low'}
          draggable={false}
          style={{ opacity: i === 0 ? 1 : 0 }}
        />
      ))}
      <div className="stage-backdrops__scrim" />
      <div className="stage-backdrops__velvet" />
    </div>
  )
}
