// Split-Dock Kinetic Chapter Rail (desktop) & Split-Horizon Kinetic Ribbon (mobile <= 767px)
// Stages: URJA '27 -> AADI -> VIRASAT -> UDAAN -> VIJAY (zero numeric prefixes on desktop or mobile).
import { useEffect, useRef, useState } from 'react'
import { store } from '../core/store'
import { addSystem } from '../core/loop'
import { clamp, smootherstep, smoothstep } from '../core/math'
import { navigate, rescueFocus } from './input'

interface StageStop {
  n: 0 | 1 | 2 | 3 | 4
  name: string
  subtitle: string
  accent: string
}

const STAGES: readonly StageStop[] = [
  { n: 0, name: "URJA '27", subtitle: 'Thapar Sports Festival', accent: '#D98A4E' },
  { n: 1, name: 'AADI', subtitle: 'Era of Kings', accent: '#E8743B' },
  { n: 2, name: 'VIRASAT', subtitle: 'The Legacy', accent: '#7C7FE6' },
  { n: 3, name: 'UDAAN', subtitle: 'The Transformation', accent: '#5B9BF2' },
  { n: 4, name: 'VIJAY', subtitle: 'The Future', accent: '#E3AC4F' },
]

const TOTAL = STAGES.length
const VISITED_STEP = 26
const UPCOMING_STEP = 26
const ACTIVE_OFFSET = 14

export function Rail() {
  const root = useRef<HTMLElement>(null)
  const dockRef = useRef<HTMLDivElement>(null)
  const deskItemsRef = useRef<(HTMLButtonElement | null)[]>([])
  const ribbonFillRef = useRef<HTMLSpanElement>(null)
  const ribbonCenterRef = useRef<HTMLButtonElement>(null)
  const [activeIdx, setActiveIdx] = useState(0)
  const [jumpOpen, setJumpOpen] = useState(false)

  // Close mobile quick-jump strip on outside tap
  useEffect(() => {
    if (!jumpOpen) return
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setJumpOpen(false)
    }
    window.addEventListener('pointerdown', onDown, true)
    return () => window.removeEventListener('pointerdown', onDown, true)
  }, [jumpOpen])

  useEffect(() => {
    const el = root.current
    const dock = dockRef.current
    if (!el || !dock) return

    let dockH = dock.clientHeight || 640
    const measureDock = () => {
      dockH = dock.clientHeight || 640
    }
    measureDock()
    const ro = new ResizeObserver(measureDock)
    ro.observe(dock)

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
      }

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
        if (hide && !(lastVis <= 0.002)) {
          rescueFocus(el)
          setJumpOpen(false)
        }
        lastVis = vis
        el.style.setProperty('--jr-rail-o', vis.toFixed(3))
        el.style.visibility = hide ? 'hidden' : 'visible'
      }
      if (vis <= 0.002) return

      const snapIdx = clamp(Math.round(sHeld), 0, TOTAL - 1)
      if (snapIdx !== current) {
        current = snapIdx
        setActiveIdx(snapIdx)
      }

      const k = Math.min(TOTAL - 2, Math.floor(sHeld))
      const frac = sHeld - k
      const rawT = reduced ? (frac >= 0.5 ? 1 : 0) : clamp((frac - 0.15) / 0.7, 0, 1)
      const e = reduced ? rawT : smootherstep(rawT)

      const sig = `${phone ? 'p' : 'd'}:${sHeld.toFixed(4)}:${dockH}:${reduced ? 1 : 0}`
      if (sig === lastSig) return
      lastSig = sig

      if (!phone) {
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
            y = yAct * (1 - e) + yVis * e
            sc = 1 - 0.46 * e
            actMix = 1 - e
            visMix = e
          } else if (i === k + 1) {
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
        // Mobile Split-Horizon Kinetic Ribbon: scrubbed bottom progress filament + subtle kinetic glide
        const fill = ribbonFillRef.current
        if (fill) {
          const prog = clamp(Math.max(0.05, sHeld / (TOTAL - 1)), 0.05, 1)
          const accent = STAGES[snapIdx].accent
          fill.style.transform = `scaleX(${prog.toFixed(4)})`
          fill.style.backgroundColor = accent
          fill.style.boxShadow = `0 0 8px ${accent}`
        }
        const centerBtn = ribbonCenterRef.current
        if (centerBtn) {
          const delta = reduced ? 0 : clamp(sHeld - snapIdx, -0.5, 0.5)
          const shiftX = -delta * 36
          const sc = reduced ? 1 : 1 - Math.abs(delta) * 0.14
          centerBtn.style.transform = `translate3d(${shiftX.toFixed(2)}px, 0, 0) scale(${sc.toFixed(3)})`
          centerBtn.style.opacity = (1 - Math.abs(delta) * 0.35).toFixed(3)
        }
      }
    }, 'copy')

    return () => {
      off()
      ro.disconnect()
    }
  }, [])

  const prevStage = activeIdx > 0 ? STAGES[activeIdx - 1] : null
  const activeStage = STAGES[activeIdx]
  const nextStage = activeIdx < TOTAL - 1 ? STAGES[activeIdx + 1] : null

  return (
    <nav ref={root} className="jr-rail" aria-label="Journey Eras">
      {/* Desktop Split-Dock Right Rail (no numeric prefixes) */}
      <div ref={dockRef} className="jr-dock">
        {STAGES.map((st, idx) => (
          <button
            key={st.n}
            ref={el => { deskItemsRef.current[idx] = el }}
            type="button"
            className="jr-dock__item"
            data-jr-drag
            aria-current={activeIdx === idx ? 'step' : undefined}
            aria-label={`${st.name}: ${st.subtitle}`}
            style={{ '--stage-accent': st.accent } as React.CSSProperties}
            onClick={() => navigate(st.n, 'rail')}
          >
            <span className="jr-dock__meta">
              <span className="jr-dock__name">{st.name}</span>
            </span>
            <span className="jr-dock__bar" aria-hidden="true" />
          </button>
        ))}
      </div>

      {/* Mobile Split-Horizon Kinetic Ribbon (borderless top-below-header, prev/active/next + 1-tap strip) */}
      <div className="jr-ribbon" style={{ '--stage-accent': activeStage.accent } as React.CSSProperties}>
        <div className="jr-ribbon__row">
          <div className="jr-ribbon__side jr-ribbon__side--l">
            {prevStage && (
              <button
                type="button"
                className="jr-ribbon__adj is-prev"
                data-jr-drag
                aria-label={`Jump to previous era ${prevStage.name}`}
                onClick={() => { setJumpOpen(false); navigate(prevStage.n, 'rail') }}
              >
                {prevStage.name}
              </button>
            )}
          </div>

          <button
            ref={ribbonCenterRef}
            type="button"
            className="jr-ribbon__active"
            data-jr-drag
            aria-expanded={jumpOpen}
            aria-controls="jr-ribbon-jump"
            aria-label={`Current era: ${activeStage.name}. Tap to switch era`}
            onClick={() => setJumpOpen(v => !v)}
          >
            <span className="jr-ribbon__dot" aria-hidden="true" />
            <span className="jr-ribbon__name">{activeStage.name}</span>
          </button>

          <div className="jr-ribbon__side jr-ribbon__side--r">
            {nextStage && (
              <button
                type="button"
                className="jr-ribbon__adj is-next"
                data-jr-drag
                aria-label={`Jump to next era ${nextStage.name}`}
                onClick={() => { setJumpOpen(false); navigate(nextStage.n, 'rail') }}
              >
                {nextStage.name}
              </button>
            )}
          </div>
        </div>

        <span className="jr-ribbon__track" aria-hidden="true">
          <span ref={ribbonFillRef} className="jr-ribbon__fill" />
        </span>

        {jumpOpen && (
          <div id="jr-ribbon-jump" className="jr-ribbon__jump" role="group" aria-label="Select era">
            {STAGES.map((st, idx) => (
              <button
                key={st.n}
                type="button"
                className={'jr-ribbon__jbtn' + (idx === activeIdx ? ' is-on' : '')}
                style={{ '--stage-accent': st.accent } as React.CSSProperties}
                onClick={() => { setJumpOpen(false); navigate(st.n, 'rail') }}
              >
                {st.name}
              </button>
            ))}
          </div>
        )}
      </div>
    </nav>
  )
}
