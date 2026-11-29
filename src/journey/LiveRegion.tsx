// M1 · LiveRegion (DESIGN.md §5.4): polite, 400 ms after a settle — "Chapter 2 of 4: VIRASAT, The Legacy". Never
// mid-scrub: a pending announcement is dropped the moment the stage moves again (and re-armed at the next settle).
import { useEffect, useRef } from 'react'
import { store } from '../core/store'
import { addSystem } from '../core/loop'
import { ERAS } from '../core/content'
import { jr } from './input'

export function LiveRegion() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let flip = false
    return addSystem('dom', t => {
      if (!jr.announceAt) return
      if (store.stage.mode !== 'idle') { jr.announceAt = 0; return }
      if (t < jr.announceAt || !ref.current) return
      const e = ERAS[jr.announceK - 1]
      jr.announceAt = 0
      jr.lastAnnounced = e.n
      flip = !flip // a changed string, so a repeat of the same chapter is spoken again
      ref.current.textContent = `Chapter ${e.n} of 4: ${e.name}, ${e.subtitle}${flip ? '' : ' '}`
    }, 'copy')
  }, [])
  return <div ref={ref} id="jr-live" className="sr-only" role="status" aria-live="polite" aria-atomic="true" />
}
