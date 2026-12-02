import { useEffect } from 'react'

/** Adds .is-in to every .reveal element inside the page as it enters or sits above the viewport.
 *  Never strands fast-scrolled sections invisible. */
export function useReveal(deps: unknown[] = []) {
  useEffect(() => {
    const els = [...document.querySelectorAll<HTMLElement>('.reveal:not(.is-in)')]
    if (!els.length) return
    const revealVisible = () => {
      const limit = window.innerHeight * 1.15
      for (const el of els) {
        if (el.classList.contains('is-in')) continue
        if (el.getBoundingClientRect().top <= limit) el.classList.add('is-in')
      }
    }
    revealVisible()
    if (!('IntersectionObserver' in window)) {
      els.forEach(e => e.classList.add('is-in'))
      return
    }
    const io = new IntersectionObserver(es => {
      for (const e of es) {
        if (e.isIntersecting || e.boundingClientRect.top <= window.innerHeight) {
          ;(e.target as HTMLElement).classList.add('is-in')
          io.unobserve(e.target)
        }
      }
    }, { rootMargin: '120px 0px 120px 0px', threshold: 0.01 })
    els.forEach(e => { if (!e.classList.contains('is-in')) io.observe(e) })
    window.addEventListener('scroll', revealVisible, { passive: true })
    return () => { io.disconnect(); window.removeEventListener('scroll', revealVisible) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}
