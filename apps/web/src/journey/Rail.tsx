// M1 · Rail (DESIGN.md §5.4): four 44 px stops, a 56 px glyph that morphs circle → court → pitch → arc on a paused
// MorphSVG timeline at (s − 1)/3 (only the outline morphs, one closed 4-cubic loop to another with shapeIndex 0; the
// inner marks crossfade at the ends of each step, railGlyphs.ts), and a digit-roll counter "02 / 04" on the UI spring. A thumb rides the track with
// sDamped (scrubbed). Desktop: a column at x 1324–1368 on a dark glass plate; phone: an inline row above the copy.
// Appears with AADI (sDamped .5 → .95) and leaves with the copy (--out). Reduced motion: no morph, roll or slide —
// discrete states, shown from the halfway point between the cover and AADI. If the rail hides
// while a stop has focus, focus goes to the wall slider. Transforms are 3D only while something moves.
import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { MorphSVGPlugin } from 'gsap/MorphSVGPlugin'
import { store } from '../core/store'
import { addSystem } from '../core/loop'
import { ERAS } from '../core/content'
import { SPRING } from '../core/motion'
import { clamp, smoothstep, smootherstep, springTo } from '../core/math'
import { GLYPHS, markOpacity } from './railGlyphs'
import { navigate, rescueFocus } from './input'
import { chapterLayerClear } from './flip'

const DIGITS = [0, 1, 2, 3, 4, 5]
/** Rail chapter hysteresis, in chapters past the midpoint (turnMean must reach k ± (.5 + HYST) to switch). */
const HYST = 0.06
/** The counter strip resting on digit n (2D: no compositor layer at rest). */
const DIGIT_AT = DIGITS.map(d => `translate(0,${-d}em)`)

export function Rail() {
  const root = useRef<HTMLElement>(null)
  const path = useRef<SVGPathElement>(null)
  const marks = useRef<(SVGPathElement | null)[]>([])
  const strip = useRef<HTMLSpanElement>(null)
  const thumb = useRef<HTMLSpanElement>(null)
  const list = useRef<HTMLOListElement>(null)

  useEffect(() => {
    const el = root.current, p = path.current, st = strip.current, th = thumb.current, ol = list.current
    if (!el || !p || !st || !th || !ol) return
    gsap.registerPlugin(MorphSVGPlugin)
    const tl = gsap.timeline({ paused: true })
    // equal segment counts, same start anchor and direction: pair them as authored (no 'auto' rotation guess)
    for (let i = 1; i < GLYPHS.length; i++) tl.to(p, { morphSVG: { shape: GLYPHS[i].outline, shapeIndex: 0 }, duration: 1, ease: 'none' })
    const markEls = marks.current, markOp = new Float32Array(GLYPHS.length).fill(NaN)
    const stops = [...ol.querySelectorAll<HTMLButtonElement>('.jr-stop')]
    const roll = { x: 1, v: 0 }
    let lastVis = NaN, lastP = NaN, lastRoll = NaN, lastThumb = NaN, current = 0, phone = store.view.layout === 'phone'
    let fadeOp = 0 // reduced motion: the rail crossfades like the copy (in τ .09 s, out τ .06 s) instead of popping

    const off = addSystem('dom', (_t, dt) => {
      const sD = store.stage.sHeld, reduced = store.flags.reduced // single canonical scroll progress source
      // a layout switch (a window resized across 767 px, a phone rotated to landscape) swaps the column for the row:
      // the cached transforms are on the other axis, so write them all again
      const ph = store.view.layout === 'phone'
      if (ph !== phone) { phone = ph; lastVis = NaN; lastThumb = NaN }
      // appear with AADI, leave with the copy
      let vis: number
      if (reduced) {
        const goal = store.stage.sRaw < 4.75 && chapterLayerClear() ? 1 : 0
        fadeOp = goal + (fadeOp - goal) * Math.exp(-dt / (goal > fadeOp ? 0.09 : 0.06))
        if (Math.abs(fadeOp - goal) < 0.004) fadeOp = goal
        vis = fadeOp
      } else vis = fadeOp = smoothstep(0.5, 0.95, sD) * (1 - smoothstep(4.55, 4.95, store.stage.sRaw))
      if (vis !== lastVis) {
        const hide = vis <= 0.001
        if (hide && !(lastVis <= 0.001)) rescueFocus(el) // before it stops being focusable
        lastVis = vis
        el.style.setProperty('--jr-rail-o', vis.toFixed(3))
        el.style.visibility = hide ? 'hidden' : 'visible'
        el.style.transform = reduced || vis >= 1 || hide ? '' : `translate3d(${phone ? 0 : ((1 - vis) * 14).toFixed(2)}px,${phone ? ((1 - vis) * 10).toFixed(2) : 0}px,0)`
      }
      if (vis <= 0.001) return
      // glyph: the marking in miniature, eased into each rest like the line
      const x = clamp(sD - 1, 0, 3), k = Math.min(2, Math.floor(x)), f = x - k
      const pr = reduced ? Math.round(x) / 3 : (k + smootherstep(f)) / 3
      if (!(Math.abs(pr - lastP) <= 1e-4)) { lastP = pr; tl.progress(pr) }
      // inner marks: out over the first .2 of a step, in over its last .2 (reduced motion: the rest's marks only)
      for (let j = 0; j < markEls.length; j++) {
        const m = markEls[j]
        if (!m) continue
        const o = reduced ? (j === Math.round(x) ? 1 : 0) : Math.round(markOpacity(j, x, smootherstep) * 1000) / 1000
        if (o !== markOp[j]) { markOp[j] = o; m.style.opacity = String(o); m.style.visibility = o > 0 ? '' : 'hidden' }
      }
      // the chapter in view (the copy's own switch point) → counter, aria-current
      // reduced motion: the same discrete chapter the copy crossfades to (flip.ts stepFade)
      // hysteresis: the chapter changes only once the wall has turned clearly past the midpoint, so a drag held (or a
      // ?snap=0 rest) at a half step, where turnMean drifts across k + .5 as the slats settle, never flickers the counter
      const held = current || 1
      const sCanon = clamp(sD, 1, 4)
      const n = reduced ? clamp(Math.round(sD), 1, 4) : sD < 1 ? 1
        : Math.abs(sCanon - held) > 0.5 + HYST ? clamp(Math.round(sCanon), 1, 4) : held
      if (n !== current) {
        if (current) stops[current - 1]?.removeAttribute('aria-current')
        current = n
        stops[n - 1]?.setAttribute('aria-current', 'step')
      }
      if (reduced) { roll.x = n; roll.v = 0 } else springTo(roll, n, SPRING.UI, dt)
      if (Math.abs(roll.x - n) < 1e-3 && Math.abs(roll.v) < 1e-2) { roll.x = n; roll.v = 0 }
      if (roll.x !== lastRoll) {
        lastRoll = roll.x
        st.style.transform = roll.x === n ? DIGIT_AT[n] : `translate3d(0,${(-roll.x).toFixed(4)}em,0)`
      }
      // thumb rides the track (3 stop gaps of 44 px); 2D once it sits on a stop
      const tp = reduced ? n - 1 : clamp(sD, 1, 4) - 1
      if (tp !== lastThumb) {
        lastThumb = tp
        const px = (tp * 44).toFixed(2), rest = tp === Math.round(tp)
        th.style.transform = phone ? (rest ? `translate(${px}px,0)` : `translate3d(${px}px,0,0)`)
          : (rest ? `translate(0,${px}px)` : `translate3d(0,${px}px,0)`)
      }
    }, 'copy')
    return () => { off(); tl.kill() }
  }, [])

  return (
    <nav ref={root} className="jr-rail" aria-label="Eras">
      <svg className="jr-rail__glyph" viewBox="0 0 56 56" aria-hidden="true" focusable="false">
        <path ref={path} d={GLYPHS[0].outline} />
        {GLYPHS.map((g, j) => g.marks
          ? <path key={j} ref={el => { marks.current[j] = el }} d={g.marks} style={{ opacity: 0, visibility: 'hidden' }} />
          : null)}
      </svg>
      <p className="jr-count" aria-hidden="true">
        <span>0</span>
        <span className="jr-count__roll"><span ref={strip} className="jr-count__strip" style={{ transform: DIGIT_AT[1] }}>
          {DIGITS.map(d => <span key={d}>{d}</span>)}
        </span></span>
        <span className="jr-count__of">/ 04</span>
      </p>
      <div className="jr-rail__stops">
        <span className="jr-rail__track" aria-hidden="true" />
        <span ref={thumb} className="jr-rail__thumb" aria-hidden="true" />
        <ol ref={list} className="jr-rail__list">
          {ERAS.map(e => (
            <li key={e.id}>
              <button type="button" className="jr-stop" data-jr-drag aria-label={`Chapter ${e.n} of 4: ${e.name}, ${e.subtitle}`}
                onClick={() => navigate(e.n, 'rail')}>
                <span className="jr-stop__tick" aria-hidden="true" />
                <span className="jr-stop__label" aria-hidden="true">{`0${e.n} ${e.name}`}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </nav>
  )
}
