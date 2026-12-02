// M1 · StageHit (DESIGN.md §5.3–5.4): the transparent input layer over the whole stage (touch-action: pan-y, pinch
// allowed) and #wall-slider, the keyboard / screen-reader face of the wall. The slider sits exactly on slots.wall, so
// its focus ring traces the wall; it takes no pointer input (the hit layer does). Starts the journey input runtime.
// #jr-keys tells keyboard users what the slider takes: a caption pill inside the wall's bottom edge, shown while the
// slider is :focus-visible (journey.css), and part of the slider's description (aria-describedby, after the photo alt).
import { useEffect, useRef } from 'react'
import { store } from '../core/store'
import { addSystem } from '../core/loop'
import { ERAS } from '../core/content'
import { startJourney, sliderKey, jr } from './input'
import { UrjaLogo } from '../chrome/UrjaLogo'

export function StageHit() {
  const hit = useRef<HTMLDivElement>(null)
  const slider = useRef<HTMLDivElement>(null)
  const keys = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    const h = hit.current, sl = slider.current, kh = keys.current
    if (!h || !sl || !kh) return
    const stop = startJourney(h)
    const onKey = (e: KeyboardEvent) => sliderKey(e)
    sl.addEventListener('keydown', onKey)
    let lx = NaN, ly = NaN, lw = NaN, lh = NaN, seq = -1
    const off = addSystem('dom', () => {
      const w = store.slots.wall
      const moved = w.x !== lx || w.y !== ly || w.w !== lw || w.h !== lh
      if (w.x !== lx || w.y !== ly) { lx = w.x; ly = w.y; sl.style.transform = `translate(${w.x.toFixed(1)}px,${w.y.toFixed(1)}px)` } // 2D: an empty box, no layer
      if (w.w !== lw || w.h !== lh) { lw = w.w; lh = w.h; sl.style.width = w.w.toFixed(1) + 'px'; sl.style.height = w.h.toFixed(1) + 'px' }
      // the key hint: centred just inside the wall's bottom edge (its own translate: -50% -100% centres it there)
      if (moved) kh.style.transform = `translate(${(w.x + w.w / 2).toFixed(1)}px,${(w.y + w.h - 12).toFixed(1)}px)`
      if (jr.valueSeq !== seq) {
        seq = jr.valueSeq
        const e = ERAS[jr.value - 1]
        sl.setAttribute('aria-valuenow', String(e.n))
        sl.setAttribute('aria-valuetext', `${e.name}, ${e.subtitle}`)
        sl.setAttribute('aria-describedby', `jr-alt-${e.n} jr-keys`)
      }
    }, 'copy')
    return () => { off(); sl.removeEventListener('keydown', onKey); stop() }
  }, [])

  return (<>
    <div className="jr-ident" aria-hidden="true">
      <span className="jr-ident__lockup">
        <UrjaLogo mode="full" className="jr-ident__logo" alt="" />
        <span className="jr-ident__year">2027</span>
      </span>
      <span className="tv__s">Thapar Institute of Engineering and Technology, Patiala</span>
      <span className="tv__bars"><i /><i /><i /><i /></span>
    </div>
    <div ref={hit} className="jr-hit" aria-hidden="true" />
    <div ref={slider} id="wall-slider" className="jr-slider" role="slider" tabIndex={0}
      aria-label="Era: turn the wall" aria-orientation="horizontal" aria-valuemin={1} aria-valuemax={4}
      aria-valuenow={1} aria-valuetext={`${ERAS[0].name}, ${ERAS[0].subtitle}`} aria-describedby="jr-alt-1 jr-keys" />
    {/* must follow #wall-slider (shown by #wall-slider:focus-visible + .jr-keys). Symbols for the eye, a sentence for the
        ear: the slider's description ends "Left and right arrow keys turn the wall; keys 1 to 4 jump to a chapter." */}
    <p ref={keys} id="jr-keys" className="jr-keys">
      <span className="jr-keys__vis" aria-hidden="true">← → turn the wall · 1–4 jump</span>
      <span className="sr-only">Left and right arrow keys turn the wall; keys 1 to 4 jump to a chapter.</span>
    </p>
    <div hidden>{ERAS.map(e => <p key={e.id} id={`jr-alt-${e.n}`}>{e.alt}</p>)}</div>
  </>)
}
