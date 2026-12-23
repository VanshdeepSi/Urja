import { type CSSProperties, useLayoutEffect, useRef } from 'react'
import { ERAS } from '../src/core/content'
import { addSystem } from '../src/core/loop'
import { clamp, smoothstep } from '../src/core/math'
import { store } from '../src/core/store'
import { navigate, rescueFocus } from '../src/journey/input'
import './eras.css'

const stops = [{ n: 0, name: 'Home', subtitle: 'URJA ’27' }, ...ERAS]
const sports = ['Sprint','Archery','Hockey','Cricket','Javelin']

/** One set of controls for the two desktop stacks and the compact touch row. */
export function EraIndex() {
  const ref = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    const sticky = el.closest<HTMLElement>('.stage__sticky')!
    const rule = el.querySelector<HTMLElement>('.era-rule')!
    const controls = [...el.querySelectorAll('button')].map(button => ({
      button, label: button.querySelector('span')!, sport: button.querySelector('small')!,
      previous: NaN,
    }))
    let lastPosition = -1, lastStep = 0, lastOpacity = -1
    let row = false, gap = 0
    function measure() {
      row = getComputedStyle(el).display === 'grid'
      gap = row ? 0 : el.clientHeight - controls.length * controls[0].button.getBoundingClientRect().height
      for (const control of controls) control.previous = NaN
      lastPosition = -1
    }
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    observer.observe(controls[0].button)
    const off = addSystem('dom', () => {
      const { sRaw, sHeld } = store.stage
      const reduced = store.flags.reduced
      const opacity = reduced ? Number(sRaw < 4.55) : 1 - smoothstep(4.05, 4.55, sRaw)
      if (opacity !== lastOpacity) {
        if (!opacity) rescueFocus(el)
        sticky.toggleAttribute('inert', !opacity)
        el.style.visibility = opacity ? 'visible' : 'hidden'
        el.style.opacity = String(opacity)
        lastOpacity = opacity
      }
      if (!opacity) return
      const position = clamp(reduced ? Math.round(sRaw) : sHeld, 0, stops.length - 1)
      const base = Math.floor(position)
      // Stay with the gesture, then glide into the next stop with the scene.
      const advance = reduced ? 0 : smoothstep(.49, .981, position-base)
      const progress = base + advance
      if (progress === lastPosition) return
      lastPosition = progress
      // Move only the two changing labels, without recomputing inherited
      // styles or laying out the desktop stack on every frame.
      if (row) rule.style.transform = `translate3d(${progress * 1000 / 7}%,0,0)`
      controls.forEach((control, i) => {
        const offset = clamp(progress - i, -1, 1)
        if (control.previous === offset) return
        control.previous = offset
        const { button, label, sport } = control
        const up = Math.min(1 + offset, 1), past = Math.max(offset, 0)
        const active = up - past
        button.style.transform = row ? '' : `translate3d(0,${(1-up)*gap + active*10}px,0)`
        label.style.transform = row ? `scale(${1+.14*active})` : `translateY(${-6*active}px) scale(${1+.6*active})`
        label.style.opacity = String(.71 + .29*active - .12*past)
        if (!row) sport.style.opacity = String(active)
      })
      const step = base + Number(advance > .5)
      if (step !== lastStep) {
        controls[lastStep].button.removeAttribute('aria-current')
        controls[step].button.setAttribute('aria-current', 'step')
        el.dataset.step = String(step)
        lastStep = step
      }
    }, 'era-index')
    return () => { off(); observer.disconnect() }
  }, [])
  return <nav ref={ref} className="era-index" aria-label="Journey eras" data-step="0">
    {stops.map(stop =>
      <button key={stop.n} type="button" data-jr-drag aria-current={stop.n === 0 ? 'step' : undefined}
        style={{'--index':stop.n} as CSSProperties}
        aria-label={stop.name + ', ' + stop.subtitle + ', ' + sports[stop.n]} onClick={() => navigate(stop.n, 'rail')}>
        <span>{stop.name}</span><small>{sports[stop.n]}</small>
      </button>
    )}
    <i className="era-rule" aria-hidden="true" />
  </nav>
}
