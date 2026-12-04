// M1 · Letter flips on the wall's wave (DESIGN.md §7 M1, flip.ts).
// The era h2 is split into chars (SplitText). Char j of era k reads the strip wave (store.wall.strip: k = 1, while it
// arrives over s 0–1) or the slat turn (fsm.charSource) at its wall u: its x-centre over the widest era title
// (fsm.charU). Every title is left-aligned at the same point, so a given screen x reads the same prism in every era
// and the outgoing and incoming letters there are complementary for any wave origin (scroll: right edge; drag: under
// the finger). Each char turns with its prism: t = src − k, rotateY = clamp(180°·t, ±90°) with the right edge coming
// forward like the slats (CSS rotateY is negative for that), shaded mix(.55, 1, cos a) like the prism faces, hidden at
// |t| ≥ .5 (edge-on).
// Writes go through per-char cached setters and only when a value changed. A char at rest or hidden carries no
// transform at all, so only turning letters are composited. (gsap.quickSetter on a transform instantiates a CSSPlugin
// per call and always emits perspective()/translate3d, which keeps every letter on its own layer.)
// Under reduced motion every char sits flat and visible (the article crossfades instead).
import { SplitText } from 'gsap/SplitText'
import gsap from 'gsap'
import { store } from '../core/store'
import { clamp } from '../core/math'
import { stagger, charSource, charAngle, charShown, charU } from './fsm'

gsap.registerPlugin(SplitText)

const RAD = Math.PI / 180

export class Flipper {
  private split: SplitText
  private chars: HTMLElement[]
  private css: CSSStyleDeclaration[]
  private u: Float32Array
  private lastRot: Float32Array
  private shown: Uint8Array
  private flat = false

  constructor(el: HTMLElement, private k: number) {
    this.split = SplitText.create(el, { type: 'chars', charsClass: 'jr-char', aria: 'auto' })
    this.chars = this.split.chars as HTMLElement[]
    const n = this.chars.length
    this.css = this.chars.map(c => c.style)
    this.u = new Float32Array(n).map((_, j) => (j + 0.5) / n) // until place() measures the real positions
    this.lastRot = new Float32Array(n).fill(NaN)
    this.shown = new Uint8Array(n).fill(2)
  }

  /** The title's natural width (px): left edge of the first char to the right edge of the last. Layout read. */
  width() {
    const c = this.chars, n = c.length
    return n ? c[n - 1].offsetLeft + c[n - 1].offsetWidth - c[0].offsetLeft : 0
  }

  /** Map every char to wall u over the shared reference width (the widest title). Layout read; build time only. */
  place(ref: number) {
    const c = this.chars, n = c.length
    if (!n) return
    const x0 = c[0].offsetLeft, lefts = new Float64Array(n), widths = new Float64Array(n)
    for (let j = 0; j < n; j++) { lefts[j] = c[j].offsetLeft - x0; widths[j] = c[j].offsetWidth }
    charU(lefts, widths, ref, this.u)
  }

  /** Per frame (dom phase). */
  update(reduced: boolean) {
    const n = this.chars.length
    if (reduced) {
      if (this.flat) return
      this.flat = true
      for (let j = 0; j < n; j++) this.write(j, 0, true)
      return
    }
    this.flat = false
    const w = store.wall, k = this.k
    const strip = w.strip, turn = w.turn, ns = strip.length, nt = Math.max(1, Math.min(w.n, turn.length))
    for (let j = 0; j < n; j++) {
      const u = this.u[j]
      const t = charSource(k, strip[Math.min(ns - 1, (u * ns) | 0)], turn[Math.min(nt - 1, (u * nt) | 0)]) - k
      this.write(j, -charAngle(t), charShown(t))
    }
  }

  private write(j: number, deg: number, show: boolean) {
    const css = this.css[j]
    const s = show ? 1 : 0
    if (this.shown[j] !== s) {
      this.shown[j] = s
      css.visibility = show ? '' : 'hidden'
      // a hidden letter drops its transform (and its compositor layer); it is rewritten when it shows again
      if (!show) { css.transform = ''; css.opacity = ''; this.lastRot[j] = NaN }
    }
    if (!show) return
    const r = Math.round(deg * 20) / 20
    if (r === this.lastRot[j]) return
    this.lastRot[j] = r
    if (r === 0) { css.transform = ''; css.opacity = ''; return }
    css.transform = `perspective(520px) rotateY(${r}deg)`
    css.opacity = (0.55 + 0.45 * Math.cos(r * RAD)).toFixed(3) // shaded like a turning prism face: mix(.55, 1, cos a)
  }

  revert() { this.split.revert() }
}

// ---- Text blocks (§7 M1: "Text blocks run out while turnMean − k ∈ [0, .42] and in over [.58, 1], on reveal") ------
// A Reveal is an ordered list of items (reading order). Masked items are lines inside an overflow-clip mask that rise
// in from below and leave upward (CustomEase 'reveal' text masks); fade items (chips, buttons, records) rise 20 px and
// fade. Each item gets its own staggered slice of the window. Scrubbed: the same inputs always give the same frame,
// so every reveal is fully reversible. Writes only on change. Only items mid-window get a 3D translate (their own
// compositor layer while they move); parked items use a constant 2D translate and items in place carry none.

export const MASK = 0, FADE = 1
/** Copy displacement per unit of rubber-band overshoot (|overshoot| < .5, so at most ~45 px). */
export const RUBBER_PX = 90
const PARK = ['translate(0,-105%)', 'translate(0,105%)', 'translate(0,-20px)', 'translate(0,20px)'] as const
export class Reveal {
  els: HTMLElement[] = []
  private kinds: number[] = []
  private last: number[] = []
  add(el: HTMLElement | null | undefined, kind: number) {
    if (!el) return
    this.els.push(el); this.kinds.push(kind); this.last.push(NaN)
  }
  /** pin: in-window progress (0 hidden below → 1 in place); pout: out-window progress (0 in place → 1 gone up). */
  apply(pin: number, pout: number, ease: (x: number) => number) {
    const n = this.els.length
    for (let i = 0; i < n; i++) {
      const a = pin >= 1 ? 0 : 1 - ease(stagger(pin, i, n))
      const b = pout <= 0 ? 0 : ease(stagger(pout, i, n))
      this.write(i, clamp(a - b, -1, 1))
    }
  }
  /** Phase u ∈ [−1, 1] (fsm.copyPhase): −1 below, 0 in place, +1 gone. */
  phase(u: number, ease: (x: number) => number) { this.apply(u < 0 ? u + 1 : 1, u > 0 ? u : 0, ease) }
  /** Clear every transform (reduced motion: text changes opacity only). */
  flat() { for (let i = 0; i < this.els.length; i++) this.write(i, 0) }
  private write(i: number, off: number) {
    const q = Math.round(off * 2e4) / 2e4
    if (q === this.last[i]) return
    this.last[i] = q
    const s = this.els[i].style, mask = this.kinds[i] === MASK
    if (q === 0) { s.transform = ''; s.opacity = ''; return }
    if (q === 1 || q === -1) { // parked: off-mask (y: -105% / +105%, opacity: 0) or faded
      s.transform = PARK[(mask ? 0 : 2) + (q > 0 ? 1 : 0)]
      s.opacity = '0'
      return
    }
    if (mask) {
      s.transform = `translate3d(0,${(q * 105).toFixed(3)}%,0)`
      s.opacity = clamp(1 - Math.abs(q) * 1.15, 0, 1).toFixed(4)
    } else {
      s.transform = `translate3d(0,${(q * 20).toFixed(2)}px,0)`
      s.opacity = (1 - Math.abs(q)).toFixed(4)
    }
  }
}

// ---- Reduced motion: discrete chapters with a sequential opacity crossfade (out ≈ .18 s, then in ≈ .27 s) ----------
/**
 * Whether the chapter layer may show (reduced motion rests anywhere, since nothing snaps). Desktop: from s .5 (the copy
 * column and the wall never overlap). Phone: only once the wall, sliding up from its hero slot, has cleared the rail
 * row at the top of the copy slot, so neither the rail nor the eyebrow is ever drawn over the photo.
 */
export function chapterLayerClear(): boolean {
  if (store.stage.sHeld < 0.5) return false
  if (store.view.layout !== 'phone') return true
  const w = store.slots.wall, c = store.slots.copy
  return c.h <= 0 || w.y + w.h <= c.y + 1
}

/** op[0] cover, op[1..4] chapters. Stepped once per frame by whichever copy system runs first. */
export const fade = { op: new Float32Array(5), frame: -1 }
export function stepFade() {
  const tm = store.time
  if (fade.frame === tm.frame) return
  fade.frame = tm.frame
  const sD = store.stage.sHeld
  const target = !chapterLayerClear() ? 0 : sD > 4.25 ? -1 : Math.min(4, Math.max(1, Math.round(sD)))
  let others = false
  for (let i = 0; i < 5; i++) if (i !== target && fade.op[i] > 0.02) others = true
  for (let i = 0; i < 5; i++) {
    const goal = i === target && !others ? 1 : 0, cur = fade.op[i]
    let v = goal + (cur - goal) * Math.exp(-tm.dt / (goal > cur ? 0.09 : 0.06))
    if (Math.abs(v - goal) < 0.004) v = goal
    fade.op[i] = v
  }
}
