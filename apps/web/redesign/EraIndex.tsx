import { type CSSProperties, useLayoutEffect, useRef, useState } from 'react'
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
  const [active, setActive] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current!
    const sticky = el.closest<HTMLElement>('.stage__sticky')!
    let lastPosition = -1, lastStep = 0, lastOpacity = -1
    return addSystem('dom', () => {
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
      if (position === lastPosition) return
      lastPosition = position
      const base = Math.floor(position)
      // Stay with the gesture, then glide into the next stop with the scene.
      const advance = reduced ? 0 : smoothstep(.49, .981, position-base)
      el.style.setProperty('--position', (base + advance).toFixed(4))
      const step = base + Number(advance > .5)
      if (step !== lastStep) {
        lastStep = step
        setActive(step)
      }
    }, 'era-index')
  }, [])
  return <nav ref={ref} className="era-index" aria-label="Journey eras" data-step={active}>
    {stops.map(stop =>
      <button key={stop.n} type="button" data-jr-drag aria-current={stop.n === active ? 'step' : undefined}
        style={{'--index':stop.n} as CSSProperties}
        aria-label={stop.name + ', ' + stop.subtitle + ', ' + sports[stop.n]} onClick={() => navigate(stop.n, 'rail')}>
        <span>{stop.name}</span><small>{sports[stop.n]}</small>
      </button>
    )}
  </nav>
}
