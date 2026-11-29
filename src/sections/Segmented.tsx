// M5 · Segmented — a radiogroup of pill options whose thumb moves with GSAP Flip (DESIGN.md §2.4 "Flip tabs", §7).
// - The thumb lives inside the checked option; on any value change (click, keys, or set from outside such as the
//   match desk's Predict hand-off) the old thumb's box is captured in getSnapshotBeforeUpdate (before React touches
//   the DOM) and Flip.from() carries the new thumb from there on the UI spring's own step response (UI_EASE).
// - Keyboard: roving tabindex; ←/↑ and →/↓ move and select (wrapping), Home / End jump. role="radiogroup", so M1's
//   global chapter keys stay out of the way. Reduced motion: no travel, the thumb crossfades in place.
import { Component, useId, useRef, type ReactNode, type RefObject, type KeyboardEvent } from 'react'
import gsap from 'gsap'
import { Flip } from 'gsap/Flip'
import { store } from '../core/store'
import { UI_EASE, UI_T, fadeIn } from './Odometer'

gsap.registerPlugin(Flip)

export interface SegOption<T extends string> { value: T; label: ReactNode; sub?: ReactNode; aria?: string }
interface Props<T extends string> {
  label: ReactNode
  options: readonly SegOption<T>[]
  value: T | null
  onChange: (v: T) => void
  className?: string
  /** visually hide the group label (it still names the radiogroup) */
  hideLabel?: boolean
  /** focus target for hand-offs (the checked radio, else the first) */
  focusRef?: RefObject<{ focus: () => void } | null>
}

class ThumbFlip extends Component<{ value: unknown; thumb: RefObject<HTMLElement | null>; children: ReactNode }> {
  tl: gsap.core.Timeline | null = null
  getSnapshotBeforeUpdate(prev: { value: unknown }) {
    const el = this.props.thumb.current
    if (prev.value === this.props.value || !el || !el.isConnected || store.flags.reduced) return null
    return Flip.getState(el)
  }
  componentDidUpdate(prev: { value: unknown }, _s: unknown, snap: Flip.FlipState | null) {
    if (prev.value === this.props.value) return
    const el = this.props.thumb.current
    if (!el) return
    this.tl?.kill()
    this.tl = null
    if (snap) this.tl = Flip.from(snap, { targets: el, duration: UI_T, ease: UI_EASE })
    else fadeIn(el) // first pick, or reduced motion: a crossfade in place
  }
  componentWillUnmount() { this.tl?.kill() }
  render() { return this.props.children }
}

export function Segmented<T extends string>({ label, options, value, onChange, className = '', hideLabel, focusRef }: Props<T>) {
  const labelId = useId()
  const flipId = useId()
  const thumb = useRef<HTMLSpanElement>(null)
  const btns = useRef<(HTMLButtonElement | null)[]>([])
  const sel = options.findIndex(o => o.value === value)
  if (focusRef) (focusRef as { current: { focus: () => void } | null }).current = { focus: () => btns.current[Math.max(0, sel)]?.focus({ preventScroll: true }) }

  const pick = (i: number, focus: boolean) => {
    const o = options[i]
    if (!o) return
    if (o.value !== value) onChange(o.value)
    if (focus) btns.current[i]?.focus()
  }
  const onKey = (e: KeyboardEvent, i: number) => {
    const n = options.length
    let j = -1
    switch (e.key) {
      case 'ArrowRight': case 'ArrowDown': j = (i + 1) % n; break
      case 'ArrowLeft': case 'ArrowUp': j = (i - 1 + n) % n; break
      case 'Home': j = 0; break
      case 'End': j = n - 1; break
      default: return
    }
    e.preventDefault()
    e.stopPropagation()
    pick(j, true)
  }

  return (
    <div className={'seg ' + className} role="radiogroup" aria-labelledby={labelId}>
      <span id={labelId} className={hideLabel ? 'sr-only' : 'seg__label'}>{label}</span>
      <ThumbFlip value={value} thumb={thumb}>
        <div className="seg__track">
          {options.map((o, i) => {
            const on = i === sel
            return (
              <button key={o.value} ref={el => { btns.current[i] = el }} type="button" role="radio" aria-checked={on}
                aria-label={o.aria} tabIndex={i === (sel < 0 ? 0 : sel) ? 0 : -1}
                className={'seg__opt' + (on ? ' is-on' : '')} onClick={() => pick(i, false)} onKeyDown={e => onKey(e, i)}>
                {on && <span ref={thumb} className="seg__thumb" data-flip-id={flipId} aria-hidden="true" />}
                <span className="seg__text">{o.label}{o.sub != null && <small className="seg__sub">{o.sub}</small>}</span>
              </button>
            )
          })}
        </div>
      </ThumbFlip>
    </div>
  )
}
