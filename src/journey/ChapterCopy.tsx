// M1 · ChapterCopy (DESIGN.md §7 M1): per era the eyebrow "0N / 04 · {marking}", the h2, subtitle, sports, line, CTAs
// and records. All four articles are stacked in the copy column, top-anchored, so eyebrows and h2s share one position
// and the h2 letters morph in place as they flip on the wall's wave (flip.ts). Text blocks run out while
// turnMean − k ∈ [0, .42] and in over [.58, 1] on `reveal` — exclusive windows, so two whole chapters never show.
// AADI comes in on sDamped (.58–1) from the cover; VIJAY leaves on sDamped (4.05–4.45) with the scrim.
// The column is sized to the copy slot's height budget by fit() at build (fonts ready, resize).
// Inactive articles stay in the DOM (readable by screen readers) at opacity 0 with their buttons at tabindex −1; if
// focus was on one of them it moves to the wall slider (input.rescueFocus).
import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { SplitText } from 'gsap/SplitText'
import { store } from '../core/store'
import { addSystem } from '../core/loop'
import { on } from '../core/events'
import { assets } from '../core/assets'
import { ERAS, type Era } from '../core/content'
import { copyPhase } from './fsm'
import { Flipper, Reveal, MASK, FADE, RUBBER_PX, fade, stepFade } from './flip'
import { requestThrow, travelTo, rescueFocus } from './input'

// ---- the height budget (DESIGN.md §2.3) ------------------------------------------------------------------------------
// The four articles share one top-anchored column (the h2 letters flip in place), starting at 48svh on desktop (VIJAY
// top ≥ 48svh: the landing reserve above stays clear) and just under the inline rail on phone. The tallest article must
// end at or above the copy slot's bottom (88svh desktop, 820 px at 390 × 844). The design type scale is vw-based, so on
// short viewports fit() lowers one scale, --jr-fit, that shrinks the display type hardest (h2 ×f, subtitle .6 + .4f),
// then the gaps (.45 + .55f) and, gently, the body and record text (.88 + .12f); see journey.css. The era title must
// stay a display face: if the records only fit with f < FIT_REC, the records (lowest priority: all five facts are
// listed again in the Record section) leave the stage visually and stay in the accessibility tree ('is-lean'), and the
// scale is searched again down to FIT_MIN. Runs at build only (fonts ready, resize): a dozen forced layouts of this
// subtree, never per frame.
// The floor: whatever the slot says, the copy never runs past 16 px above the stage layer's bottom. If even FIT_MIN
// overshoots the slot, the column may use the slot's bottom margin down to that floor; only a column that would still
// cross the floor (a landscape phone, 200% zoom or text) becomes 'is-scroll': it scrolls inside its own box (height =
// floor − top), so every CTA stays reachable and focus scrolls it into view instead of leaving it clipped by the stage.
const FIT_REC = 0.66, FIT_MIN = 0.5, FLOOR_PX = 16, FLOOR_SLACK = 8
function fit(col: HTMLElement) {
  const sticky = col.closest('.stage__sticky'), slot = sticky?.querySelector<HTMLElement>('.slot--copy')
  const arts = col.querySelectorAll<HTMLElement>('.jr-ch')
  col.classList.remove('is-lean', 'is-scroll')
  col.scrollTop = 0
  col.style.setProperty('--jr-fit', '1')
  if (!slot || !sticky || !arts.length) return
  // the stage layer's rect, not the window's: a resize can land while the page shows the sections below the stage
  const top = col.getBoundingClientRect().top, sb = sticky.getBoundingClientRect().bottom - FLOOR_PX
  const room = sb - top, budget = Math.min(slot.getBoundingClientRect().bottom, sb) - top
  const fits = (f: number, limit = budget) => {
    col.style.setProperty('--jr-fit', f.toFixed(3))
    let h = 0
    for (let i = 0; i < arts.length; i++) h = Math.max(h, arts[i].getBoundingClientRect().height)
    return h <= limit + 0.01
  }
  /** The largest scale in [floor, 1] that fits (applied), or false if even the floor does not. */
  const search = (floor: number) => {
    if (fits(1)) return true
    if (!fits(floor)) return false
    let lo = floor, hi = 1
    for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; if (fits(m)) lo = m; else hi = m }
    fits(lo)
    return true
  }
  if (search(FIT_REC)) return
  col.classList.add('is-lean')
  if (search(FIT_MIN)) return
  // too short for the slot even at the smallest scale: keep FIT_MIN and use the bottom margin, down to the floor (a few
  // px of it may go before a column is worth scrolling: 8 px above the stage's edge still reads as a margin)
  if (fits(FIT_MIN, room + FLOOR_SLACK)) return
  col.style.setProperty('--jr-budget', Math.max(0, Math.floor(room)) + 'px')
  col.classList.add('is-scroll') // input.ts lets it take a wheel only while it can still scroll that way
}

interface Ch {
  k: number; art: HTMLElement; flip: Flipper; items: Reveal; split: SplitText | null; ctrls: HTMLElement[]
  u: number; active: boolean; op: number
}

function Cta({ c, primary }: { c: Era['ctas'][number]; primary: boolean }) {
  const arrow = c.label.endsWith('→')
  const text = arrow ? c.label.slice(0, -1).trim() : c.label
  const body = <>{text}{arrow && <span className="jr-btn__arrow" aria-hidden="true">→</span>}</>
  const cls = 'jr-btn' + (primary ? ' jr-btn--primary' : '')
  if (c.action === 'throw') {
    return <button type="button" className={cls} tabIndex={-1} data-jr-drag onClick={requestThrow}>{body}</button>
  }
  return (
    <a className={cls} href={c.href} tabIndex={-1} data-jr-drag
      onClick={e => { if (c.href && travelTo(c.href)) e.preventDefault() }}>{body}</a>
  )
}

function Chapter({ e }: { e: Era }) {
  return (
    <article className="jr-ch" data-k={e.n} aria-labelledby={`jr-h-${e.id}`}>
      <p className="jr-ch__eyebrow jr-eyebrow">
        <span className="jr-mask"><span className="jr-mask__in">
          <span aria-hidden="true">{`0${e.n} / 04 · `}</span><span className="sr-only">{`Chapter ${e.n} of 4: `}</span>{e.marking}
        </span></span>
      </p>
      <h2 className="jr-ch__title" id={`jr-h-${e.id}`}>{e.name}</h2>
      <div className="jr-ch__row">
        <p className="jr-ch__sub"><span className="jr-mask"><span className="jr-mask__in">{e.subtitle}</span></span></p>
        <ul className="jr-chips" aria-label="Sports">{e.sports.map(s => <li key={s}>{s}</li>)}</ul>
      </div>
      <p className="jr-ch__line">{e.line}</p>
      {e.ctas.length > 0 && (
        <div className="jr-ch__ctas">{e.ctas.map((c, i) => <Cta key={c.label} c={c} primary={i === 0} />)}</div>
      )}
      <ul className="jr-ch__records" aria-label="On the record">
        {e.records.map(r => (
          <li key={r.num} className="jr-rec">
            {/* the separator is for screen readers ("1952: K. D. Jadhav …"); the gap shows it visually */}
            <span className="jr-rec__num">{r.num}</span><span className="sr-only">: </span><span className="jr-rec__text">{r.text}</span>
          </li>
        ))}
      </ul>
    </article>
  )
}

export function ChapterCopy() {
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = root.current
    if (!el) return
    gsap.registerPlugin(SplitText)
    const reveal = gsap.parseEase('reveal') as (x: number) => number
    let alive = true, wasReduced = false
    let chs: Ch[] = []
    const offs: (() => void)[] = []

    const teardown = () => { chs.forEach(c => { c.flip.revert(); c.split?.revert() }); chs = [] }
    const build = () => {
      teardown()
      fit(el) // before any split: line breaks and letter positions depend on the fitted sizes
      el.querySelectorAll<HTMLElement>('.jr-ch').forEach(art => {
        const k = Number(art.dataset.k)
        const title = art.querySelector<HTMLElement>('.jr-ch__title')!
        const line = art.querySelector<HTMLElement>('.jr-ch__line')
        const split = line ? SplitText.create(line, { type: 'lines', mask: 'lines', linesClass: 'jr-ln', aria: 'none' }) : null
        const items = new Reveal()
        items.add(art.querySelector<HTMLElement>('.jr-ch__eyebrow .jr-mask__in'), MASK)
        items.add(art.querySelector<HTMLElement>('.jr-ch__sub .jr-mask__in'), MASK)
        art.querySelectorAll<HTMLElement>('.jr-chips li').forEach(li => items.add(li, FADE))
        split?.lines.forEach(l => items.add(l as HTMLElement, MASK))
        const ctrls = [...art.querySelectorAll<HTMLElement>('.jr-btn')]
        ctrls.forEach(b => items.add(b, FADE))
        art.querySelectorAll<HTMLElement>('.jr-rec').forEach(r => items.add(r, FADE))
        chs.push({ k, art, flip: new Flipper(title, k), items, split, ctrls, u: NaN, active: art.classList.contains('is-active'), op: NaN })
      })
      // every title maps onto the wall over the widest one, so one screen x reads one prism in every era (fsm.charU)
      let ref = 0
      for (const c of chs) ref = Math.max(ref, c.flip.width())
      for (const c of chs) c.flip.place(ref)
    }

    // 'is-scroll': the bottom edge fades while the active chapter has more below (is-end clears it)
    const syncEnd = () => {
      if (el.classList.contains('is-scroll')) el.classList.toggle('is-end', el.scrollTop + el.clientHeight >= el.scrollHeight - 1)
    }
    const setActive = (c: Ch, on: boolean) => {
      c.active = on
      c.art.classList.toggle('is-active', on)
      for (const b of c.ctrls) b.tabIndex = on ? 0 : -1
      if (!on) rescueFocus(c.art) // never leave focus on a control that just went invisible
      else { if (el.scrollTop) el.scrollTop = 0; syncEnd() } // 'is-scroll': each chapter arrives from its eyebrow
    }

    let lastOver = 0
    const frame = () => {
      const stg = store.stage, sD = stg.sHeld, tm = store.wall.turnMean // sHeld: past either end the copy leans, never leaves
      // the rubber band: past either end the column leans with the finger, then springs back with it
      const ov = Math.round(stg.overshoot * 1e3) / 1e3
      if (ov !== lastOver) { lastOver = ov; el.style.transform = ov === 0 ? '' : `translate3d(${(-ov * RUBBER_PX).toFixed(2)}px,0,0)` }
      if (store.flags.reduced) {
        stepFade()
        if (!wasReduced) { wasReduced = true; for (const c of chs) { c.items.flat(); c.u = NaN } }
        for (const c of chs) {
          c.flip.update(true)
          const op = fade.op[c.k]
          if (op !== c.op) {
            c.op = op
            c.art.style.opacity = op.toFixed(3) // opacity only: inactive chapters stay readable to screen readers
          }
          const act = op > 0.5
          if (act !== c.active) setActive(c, act)
        }
        return
      }
      if (wasReduced) { wasReduced = false; for (const c of chs) { c.op = NaN; c.art.style.opacity = '' } }
      for (const c of chs) {
        const k = c.k
        const u = copyPhase(k === 1 ? sD : tm - (k - 1), k === 4 ? sD - 4 : tm - k)
        if (u !== c.u) { c.u = u; c.items.phase(u, reveal) }
        c.flip.update(false)
        const act = Math.abs(u) < 0.5
        if (act !== c.active) setActive(c, act)
      }
    }

    el.addEventListener('scroll', syncEnd, { passive: true })
    offs.push(() => el.removeEventListener('scroll', syncEnd))
    void assets.ready.then(() => document.fonts.ready).then(() => {
      if (!alive) return
      build()
      frame()
      syncEnd()
      el.classList.add('is-ready')
      offs.push(addSystem('dom', frame, 'copy'))
      offs.push(on('resize', () => { if (alive) { build(); syncEnd() } }))
    })
    return () => { alive = false; offs.forEach(f => f()); teardown() }
  }, [])

  return (
    // data-jr-drag: once the column scrolls ('is-scroll', pointer-events on), a horizontal drag over it still turns the wall
    <div ref={root} className="jr-chapters" data-jr-drag>
      {ERAS.map(e => <Chapter key={e.id} e={e} />)}
    </div>
  )
}
