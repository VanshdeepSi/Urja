// Split-Dock Kinetic Chapter Rail across all 5 URJA '27 stages:
// 00 URJA '27 -> 01 AADI -> 02 VIRASAT -> 03 UDAAN -> 04 VIJAY
// Desktop (min-width: 768px): Right-edge Split-Dock with top Visited stack, bold Active item + accent bar,
// bottom Upcoming stack, and GPU-composited vertical flight + -90deg twist synced to sHeld.
// Mobile (max-width: 767px): Single-row horizontal kinetic era bar below header with visited left codes,
// centered active era pill, upcoming right codes, and gliding accent bar.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { store } from '../core/store'
import { addSystem } from '../core/loop'
import { clamp, smootherstep, smoothstep } from '../core/math'
import { navigate, rescueFocus } from './input'

interface StageStop {
  n: 0 | 1 | 2 | 3 | 4
  code: string
  name: string
  subtitle: string
  accent: string
}

const STAGES: readonly StageStop[] = [
  { n: 0, code: '00', name: "URJA '27", subtitle: 'Thapar Sports Festival', accent: '#D98A4E' },
  { n: 1, code: '01', name: 'AADI', subtitle: 'Era of Kings', accent: '#E8743B' },
  { n: 2, code: '02', name: 'VIRASAT', subtitle: 'The Legacy', accent: '#7C7FE6' },
  { n: 3, code: '03', name: 'UDAAN', subtitle: 'The Transformation', accent: '#5B9BF2' },
  { n: 4, code: '04', name: 'VIJAY', subtitle: 'The Future', accent: '#E3AC4F' },
]

const TOTAL = STAGES.length
const VISITED_STEP = 26
const UPCOMING_STEP = 26
const ACTIVE_OFFSET = 14

export function Rail() {
  const root = useRef<HTMLElement>(null)
  const dockRef = useRef<HTMLDivElement>(null)
  const deskItemsRef = useRef<(HTMLButtonElement | null)[]>([])
  const mobTrackRef = useRef<HTMLDivElement>(null)
  const mobItemsRef = useRef<(HTMLButtonElement | null)[]>([])
  const mobGlideRef = useRef<HTMLSpanElement>(null)
  const measureMobRef = useRef<() => void>(() => {})
  const [activeIdx, setActiveIdx] = useState(0)

  useLayoutEffect(() => {
    measureMobRef.current()
  }, [activeIdx])

  useEffect(() => {
    const el = root.current
    const dock = dockRef.current
    if (!el || !dock) return

    let dockH = dock.clientHeight || 640
    let mobXs: number[] = []
    let mobWs: number[] = []

    const measureMob = () => {
      const tr = mobTrackRef.current
      if (!tr) return
      const trRect = tr.getBoundingClientRect()
      mobXs = STAGES.map((_, i) => {
        const b = mobItemsRef.current[i]
        if (!b) return 0
        const r = b.getBoundingClientRect()
        return r.left - trRect.left
      })
      mobWs = STAGES.map((_, i) => mobItemsRef.current[i]?.getBoundingClientRect().width ?? 32)
      const glide = mobGlideRef.current
      if (glide && mobWs.length === TOTAL) {
        const sNow = clamp(store.stage.sHeld, 0, TOTAL - 1)
        const a = clamp(Math.floor(sNow), 0, TOTAL - 1)
        const b = clamp(a + 1, 0, TOTAL - 1)
        const f = sNow - a
        const gx = mobXs[a] * (1 - f) + mobXs[b] * f
        const gw = mobWs[a] * (1 - f) + mobWs[b] * f
        glide.style.transform = `translate3d(${gx.toFixed(2)}px, 0, 0) scaleX(${(gw / 100).toFixed(4)})`
        const accent = STAGES[clamp(Math.round(sNow), 0, TOTAL - 1)].accent
        glide.style.backgroundColor = accent
        glide.style.boxShadow = `0 0 12px ${accent}`
      }
    }
    measureMobRef.current = measureMob

    const measureDock = () => {
      dockH = dock.clientHeight || 640
      measureMob()
    }

    measureDock()
    const ro = new ResizeObserver(() => measureDock())
    ro.observe(dock)
    if (mobTrackRef.current) ro.observe(mobTrackRef.current)

    let lastVis = NaN
    let current = 0
    let phone = store.view.layout === 'phone'
    let lastSig = ''
    let fadeOp = 1

    const off = addSystem('dom', (_t, dt) => {
      const sHeld = clamp(store.stage.sHeld, 0, 4)
      const sRaw = store.stage.sRaw
      const reduced = store.flags.reduced

      const ph = store.view.layout === 'phone'
      if (ph !== phone) {
        phone = ph
        lastVis = NaN
        lastSig = ''
        requestAnimationFrame(measureDock)
      }

      // Smooth fade-out before #match-desk (sRaw 4.55 -> 4.95); visible from s = 0 hero onward
      let vis: number
      if (reduced) {
        const goal = sRaw < 4.75 ? 1 : 0
        fadeOp = goal + (fadeOp - goal) * Math.exp(-dt / (goal > fadeOp ? 0.09 : 0.06))
        if (Math.abs(fadeOp - goal) < 0.004) fadeOp = goal
        vis = fadeOp
      } else {
        vis = fadeOp = clamp(1 - smoothstep(4.55, 4.95, sRaw), 0, 1)
      }

      if (vis !== lastVis) {
        const hide = vis <= 0.002
        if (hide && !(lastVis <= 0.002)) rescueFocus(el)
        lastVis = vis
        el.style.setProperty('--jr-rail-o', vis.toFixed(3))
        el.style.visibility = hide ? 'hidden' : 'visible'
      }
      if (vis <= 0.002) return

      // Determine discrete active era (used for aria-current + mobile pill swap)
      const snapIdx = clamp(Math.round(sHeld), 0, TOTAL - 1)
      if (snapIdx !== current) {
        current = snapIdx
        setActiveIdx(snapIdx)
        requestAnimationFrame(measureMob)
      }

      const k = Math.min(TOTAL - 2, Math.floor(sHeld))
      const frac = sHeld - k
      const rawT = reduced ? (frac >= 0.5 ? 1 : 0) : clamp((frac - 0.15) / 0.7, 0, 1)
      const e = reduced ? rawT : smootherstep(rawT)

      const sig = `${phone ? 'p' : 'd'}:${sHeld.toFixed(4)}:${dockH}:${reduced ? 1 : 0}`
      if (sig === lastSig) return
      lastSig = sig

      if (!phone) {
        // Desktop Split-Dock transform-only layout
        const minUpBase = k * VISITED_STEP + 96
        for (let i = 0; i < TOTAL; i++) {
          const btn = deskItemsRef.current[i]
          if (!btn) continue

          const yVis = i * VISITED_STEP
          const yAct = i * VISITED_STEP + ACTIVE_OFFSET
          const yUp = Math.max(minUpBase, dockH - (TOTAL - i) * UPCOMING_STEP)

          let y = yUp
          let x = 0
          let rot = 0
          let sc = 0.54
          let actMix = 0
          let visMix = 0

          if (i < k) {
            y = yVis
            sc = 0.54
            visMix = 1
          } else if (i === k) {
            // Outgoing active -> settles cleanly into top Visited stack
            y = yAct * (1 - e) + yVis * e
            sc = 1 - 0.46 * e
            actMix = 1 - e
            visMix = e
          } else if (i === k + 1) {
            // Incoming upcoming -> flies up with mid-flight -90deg twist into Active position
            y = yUp * (1 - e) + yAct * e
            const arc = reduced ? 0 : Math.sin(Math.PI * e)
            rot = -90 * arc
            x = -12 * arc
            sc = 0.54 + 0.46 * e
            actMix = e
          } else {
            y = yUp
            sc = 0.54
          }

          btn.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotate(${rot.toFixed(2)}deg) scale(${sc.toFixed(4)})`
          const alpha = actMix > 0.01 ? 0.42 + 0.58 * actMix : visMix > 0.5 ? 0.38 : 0.44
          btn.style.opacity = alpha.toFixed(3)
          btn.style.setProperty('--act', actMix.toFixed(3))
          btn.dataset.state = actMix >= 0.5 ? 'active' : visMix >= 0.5 ? 'visited' : 'upcoming'
        }
      } else {
        // Mobile horizontal kinetic gliding indicator (translate3d + scaleX)
        const glide = mobGlideRef.current
        if (glide && mobWs.length === TOTAL) {
          const a = clamp(Math.floor(sHeld), 0, TOTAL - 1)
          const b = clamp(a + 1, 0, TOTAL - 1)
          const f = sHeld - a
          const gx = mobXs[a] * (1 - f) + mobXs[b] * f
          const gw = mobWs[a] * (1 - f) + mobWs[b] * f
          glide.style.transform = `translate3d(${gx.toFixed(2)}px, 0, 0) scaleX(${(gw / 100).toFixed(4)})`
          const accent = STAGES[snapIdx].accent
          glide.style.backgroundColor = accent
          glide.style.boxShadow = `0 0 12px ${accent}`
        }
      }
    }, 'copy')

    return () => {
      off()
      ro.disconnect()
    }
  }, [])

  return (
    <nav ref={root} className="jr-rail" aria-label="Journey Eras">
      {/* Desktop Split-Dock Right Rail */}
      <div ref={dockRef} className="jr-dock">
        {STAGES.map((st, idx) => (
          <button
            key={st.n}
            ref={el => { deskItemsRef.current[idx] = el }}
            type="button"
            className="jr-dock__item"
            data-jr-drag
            aria-current={activeIdx === idx ? 'step' : undefined}
            aria-label={`${st.code} ${st.name}: ${st.subtitle}`}
            style={{ '--stage-accent': st.accent } as React.CSSProperties}
            onClick={() => navigate(st.n, 'rail')}
          >
            <span className="jr-dock__meta">
              <span className="jr-dock__code">{st.code} //</span>
              <span className="jr-dock__name">{st.name}</span>
            </span>
            <span className="jr-dock__bar" aria-hidden="true" />
          </button>
        ))}
      </div>

      {/* Mobile Compact Horizontal Kinetic Era Bar */}
      <div ref={mobTrackRef} className="jr-mrail">
        <span ref={mobGlideRef} className="jr-mrail__glide" aria-hidden="true" />
        {STAGES.map((st, idx) => {
          const state = idx < activeIdx ? 'visited' : idx === activeIdx ? 'active' : 'upcoming'
          return (
            <button
              key={st.n}
              ref={el => { mobItemsRef.current[idx] = el }}
              type="button"
              className={`jr-mrail__btn is-${state}`}
              data-jr-drag
              aria-current={activeIdx === idx ? 'step' : undefined}
              aria-label={`${st.code} ${st.name}: ${st.subtitle}`}
              style={{ '--stage-accent': st.accent } as React.CSSProperties}
              onClick={() => navigate(st.n, 'rail')}
            >
              {state === 'active' ? (
                <>
                  <span className="jr-mrail__dot" aria-hidden="true" />
                  <span className="jr-mrail__label">{`${st.code} · ${st.name}`}</span>
                </>
              ) : (
                <span className="jr-mrail__code">{st.code}</span>
              )}
            </button>
          )
        })}
      </div>
    </nav>
  )
}
