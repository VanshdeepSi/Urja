// The no-WebGL wall (DESIGN.md §5.6): 16 CSS 3D prisms (12 on phone), each with the four era photos on its faces,
// driven by the same physics as the 3D wall (driver.ts runs a 16 / 12-slat sim and publishes store.wall, so the copy
// and the rail behave exactly as with WebGL). Placed on store.slots.wall every frame (translate + scale only: no
// layout per frame). Per slat: rotateY(θ + β) with the same prism size (physics.ts prismScale: no see-through channel
// between neighbours) and lift as the shader, and a per-face shade from the face's turn. Intro: dark faces with lit bevels (the barcode) that flip in.
// Reduced motion: θ stays 0 and the front faces crossfade (two stacked photos).
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { store } from '../../core/store'
import { addSystem } from '../../core/loop'
import { assets, photoURL } from '../../core/assets'
import { ERA_IDS } from '../../core/content'
import { wallRt, acquireWall } from './driver'
import { prismScale } from './physics'
import './cssWall.css'

const HALF_PI = Math.PI / 2

export function CssWall() {
  const n = store.view.layout === 'phone' ? 12 : 16
  const [ready, setReady] = useState(store.flags.assetsReady)
  useEffect(() => {
    if (ready) return
    let alive = true
    void assets.ready.then(() => { if (alive) setReady(true) })
    return () => { alive = false }
  }, [ready])
  useEffect(() => acquireWall(n), [n])
  return ready ? <CssPrisms n={n} /> : null
}

function CssPrisms({ n }: { n: number }) {
  const pos = useRef<HTMLDivElement>(null)
  const urls = useMemo(() => ERA_IDS.map(id => `url("${photoURL(id)}")`), [])
  const slats = useMemo(() => Array.from({ length: n }, (_, i) => i), [n])

  useEffect(() => {
    const el = pos.current
    if (!el) return
    const slatEls = Array.from(el.querySelectorAll<HTMLElement>('.cw__slat'))
    const faceEls = slatEls.map(s => Array.from(s.querySelectorAll<HTMLElement>('.cw__face')))
    const fronts = slatEls.map(s => s.querySelector<HTMLElement>('.cw__face--0')!)
    const overlays = slatEls.map(s => s.querySelector<HTMLElement>('.cw__fade')!)
    let baseW = 0, baseH = 0, lastV = -1, lastX = NaN, lastY = NaN, lastK = NaN, lastA = -1, lastB = -1, lastMix = -1
    let lastRM = -1
    // per-slat cache: only slats whose angle / reveal changed are written (a resting wall costs no DOM writes)
    const lastTh = new Float64Array(n).fill(NaN), lastRv = new Float64Array(n).fill(NaN)
    const measure = () => {
      const c = store.slots.wallChapter
      baseW = c.w || 459; baseH = c.h || 540
      el.style.width = baseW + 'px'; el.style.height = baseH + 'px'
      el.style.setProperty('--w', (baseW / n) + 'px')
      el.style.setProperty('--persp', Math.round(baseW * 3.2) + 'px')
      lastX = NaN
    }
    measure()
    return addSystem('dom', () => {
      const sl = store.slots.wall
      if (!baseW || Math.abs((store.slots.wallChapter.w || baseW) - baseW) > 0.5) measure()
      const k = sl.w / baseW
      if (sl.x !== lastX || sl.y !== lastY || k !== lastK) {
        lastX = sl.x; lastY = sl.y; lastK = k
        el.style.transform = `translate3d(${sl.x.toFixed(2)}px, ${sl.y.toFixed(2)}px, 0) scale(${k.toFixed(5)})`
      }
      if (wallRt.version === lastV) return
      lastV = wallRt.version
      const sim = wallRt.sim
      if (!sim || sim.n !== n) return
      const rm = wallRt.reduced ? 1 : 0
      if (rm !== lastRM) { lastRM = rm; el.classList.toggle('cw--reduced', !!rm); lastA = -1; lastTh.fill(NaN) }
      if (rm) {
        const f = wallRt.fade
        if (f.a !== lastA || f.b !== lastB) {
          lastA = f.a; lastB = f.b
          for (let i = 0; i < n; i++) { fronts[i].style.backgroundImage = urls[f.a]; overlays[i].style.backgroundImage = urls[f.b] }
        }
        const mix = Math.round(f.mix * 1000) / 1000
        if (mix !== lastMix) { lastMix = mix; for (let i = 0; i < n; i++) overlays[i].style.opacity = String(mix) }
        const rv = wallRt.revealAll
        for (let i = 0; i < n; i++) {
          if (lastTh[i] === 0 && lastRv[i] === rv) continue
          lastTh[i] = 0; lastRv[i] = rv
          slatEls[i].style.transform = 'none'
          slatEls[i].style.setProperty('--rv', rv.toFixed(3))
          faceEls[i][0].style.setProperty('--sh', '0')
        }
        return
      }
      if (lastA !== -2) { lastA = -2; for (let i = 0; i < n; i++) { fronts[i].style.backgroundImage = urls[0]; overlays[i].style.opacity = '0' } }
      for (let i = 0; i < n; i++) {
        const th = sim.th[i] + sim.be[i] + wallRt.twist, rv = sim.reveal[i]
        if (Math.abs(th - lastTh[i]) < 1e-5 && rv === lastRv[i]) continue
        lastTh[i] = th; lastRv[i] = rv
        const f = prismScale(th), lift = 0.5 * Math.abs(Math.sin(2 * th))
        const slat = slatEls[i]
        // same order as the shader: size (xz), rotate about y, lift toward the viewer
        slat.style.transform = `translateZ(calc(var(--w) * ${lift.toFixed(4)})) rotateY(${th.toFixed(5)}rad) scale3d(${f.toFixed(5)}, 1, ${f.toFixed(5)})`
        slat.style.setProperty('--rv', rv.toFixed(3))
        const faces = faceEls[i]
        for (let fi = 0; fi < 4; fi++) {
          // the face's facing toward the viewer: nz = cos(θ + fi·π/2); home face = the photo, turned faces darken
          const nz = Math.cos(th + fi * HALF_PI), front = nz > 0 ? nz * nz * nz * nz : 0
          faces[fi].style.setProperty('--sh', (nz > 0 ? 0.62 * (1 - front) : 0.9).toFixed(3))
        }
      }
    }, 'm2-csswall')
  }, [n, urls])

  return (
    <div className="cw" aria-hidden="true">
      <div className="cw__pos" ref={pos}>
        <div className="cw__persp">
          <div className="cw__slats">
            {slats.map(i => (
              <div className="cw__slat" key={i} style={{ left: `calc(var(--w) * ${i})`, '--rv': 0 } as CSSProperties}>
                {[0, 1, 2, 3].map(f => (
                  <div key={f} className={`cw__face cw__face--${f}`}
                    style={{ backgroundImage: urls[f], backgroundSize: `${n * 100}% 100%`, backgroundPosition: `${(n > 1 ? i / (n - 1) : 0) * 100}% 0` }}>
                    {f === 0 && <div className="cw__fade" style={{ backgroundSize: `${n * 100}% 100%`, backgroundPosition: `${(n > 1 ? i / (n - 1) : 0) * 100}% 0` }} />}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
