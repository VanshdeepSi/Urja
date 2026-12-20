// View metrics, U and the DOM-measured slots (DESIGN.md §2.3, §3.1).
// - U = innerHeight (×.85 on phone, rounded to px). Re-measured only when the width or orientation changes
//   (and, on fine-pointer devices, when the height changes), so mobile URL-bar resizes never shift the page.
// - Slots are measured from the [data-slot] elements in the sticky stage layer, relative to that layer's top-left
//   (= the viewport while the stage is pinned, = canvas CSS px). Measured on resize only, never per frame.
// - blendSlots(k) writes slots.wall = lerp(wallHero, wallChapter, k) each frame (called by scroll.readStage).
import { store, type Rect } from './store.ts'
import { emit } from './events.ts'

export const PHONE_MAX_W = 767
/** A narrow viewport: the header, the sections and the tokens switch on this alone (@media (max-width: 767px)). */
export const phoneWidth = (innerW: number) => innerW <= PHONE_MAX_W
/** CSS orientation: portrait when the height is at least the width. */
export const portraitOf = (innerW: number, innerH: number) => innerH >= innerW
/**
 * The stage's phone layout (wall stacked over the copy) needs a narrow PORTRAIT viewport; a narrow landscape one (a
 * landscape phone, a desktop window at 200% zoom) gets the side-by-side layout, since an 80vw wall would be taller than
 * the screen. Matches @media (max-width: 767px) and (orientation: portrait) in stage.css, journey.css, overlay.css and
 * the preloader's hero-slot rule in index.html.
 */
export const phoneLayout = (innerW: number, innerH: number) => phoneWidth(innerW) && portraitOf(innerW, innerH)
export const computeU = (innerW: number, innerH: number) => Math.round(phoneLayout(innerW, innerH) ? innerH * 0.85 : innerH)

let lastInnerW = 0, lastInnerH = 0, lastPortrait = false, dirty = false

function writeVars() {
  const s = document.documentElement.style
  s.setProperty('--u', store.view.U + 'px')
  s.setProperty('--vhpx', store.view.h + 'px')
}

function readView(full: boolean) {
  const v = store.view, iw = window.innerWidth, ih = window.innerHeight
  v.w = document.documentElement.clientWidth || iw
  v.layout = phoneLayout(iw, ih) ? 'phone' : 'desktop'
  v.dpr = window.devicePixelRatio || 1
  v.coarse = matchMedia('(pointer: coarse)').matches
  if (!v.header) v.header = phoneWidth(iw) ? 56 : 72 // until measureSlots reads the real bar
  if (full) {
    v.h = ih
    v.U = computeU(iw, ih)
    lastInnerW = iw; lastInnerH = ih; lastPortrait = portraitOf(iw, ih)
    writeVars()
  }
}

/** Boot, before React renders: view + U + CSS vars (the inline boot script already wrote the same --u). */
export function initView() {
  readView(true)
  window.addEventListener('resize', () => { dirty = true }, { passive: true })
  window.addEventListener('orientationchange', () => { dirty = true }, { passive: true })
}

function measureEl(el: Element, origin: DOMRect, out: Rect) {
  const r = el.getBoundingClientRect()
  out.x = r.left - origin.left; out.y = r.top - origin.top; out.w = r.width; out.h = r.height
}

/** Measure the slot elements and the stage offset. Call after the App has mounted (App does). */
export function measureSlots(): boolean {
  const sticky = document.querySelector('.stage__sticky')
  const journey = document.getElementById('journey')
  if (!sticky || !journey) return false
  const o = sticky.getBoundingClientRect()
  const sl = store.slots as Record<string, Rect>
  sticky.querySelectorAll<HTMLElement>('[data-slot]').forEach(el => {
    const key = el.dataset.slot!
    if (sl[key]) measureEl(el, o, sl[key])
  })
  store.view.stageTop = Math.round(journey.getBoundingClientRect().top + window.scrollY)
  // the fixed header bar (--header + the safe-area inset): what overlays keep clear of, instead of a 56 / 72 constant
  const hdr = document.querySelector<HTMLElement>('.hdr')
  if (hdr && hdr.offsetHeight > 0) store.view.header = hdr.offsetHeight
  // a classic scrollbar appears once the tall stage renders (no resize event fires for that)
  store.view.w = document.documentElement.clientWidth || window.innerWidth
  blendSlots(lastK)
  return true
}

/** Coalesced resize handling; runs in F's 'input' system so it happens inside the single rAF. */
export function layoutSystem() {
  if (!dirty) return
  dirty = false
  const v = store.view, iw = window.innerWidth, ih = window.innerHeight, portrait = portraitOf(iw, ih)
  const fine = !matchMedia('(pointer: coarse)').matches
  const isMobile = phoneWidth(iw) || !fine
  const hDelta = Math.abs(ih - lastInnerH)
  const full = iw !== lastInnerW || portrait !== lastPortrait || (!isMobile ? ih !== v.h : hDelta >= 120)
  // Mobile/touch: ignore URL-bar show/hide height deltas (< 120px) when width/orientation are unchanged so
  // --vhpx / --u stay locked and ScrollTrigger.refresh() never fires mid-scroll.
  if (!full && isMobile && document.documentElement.clientWidth === v.w) return
  const prevU = v.U
  readView(full)
  measureSlots()
  emit('resize', v.U)
  if (full && prevU !== v.U) uChange.forEach(f => f(prevU))
}
const uChange = new Set<(prevU: number) => void>()
/** scroll.ts uses this to keep s when U changes. */
export const onUChange = (f: (prevU: number) => void) => { uChange.add(f); return () => { uChange.delete(f) } }

let lastK = 0
/** slots.wall = lerp(wallHero, wallChapter, k). k = smootherstep(clamp(sDamped, 0, 1)). Allocation-free. */
export function blendSlots(k: number) {
  lastK = k
  const a = store.slots.wallHero, b = store.slots.wallChapter, o = store.slots.wall
  o.x = a.x + (b.x - a.x) * k; o.y = a.y + (b.y - a.y) * k; o.w = a.w + (b.w - a.w) * k; o.h = a.h + (b.h - a.h) * k
}

/** Stage position s → document scroll y. y = s·U up to s = 4, then 4U + (s−4)·h. */
export function yOf(s: number, v = store.view): number {
  const c = s < 0 ? 0 : s
  return v.stageTop + (c <= 4 ? c * v.U : 4 * v.U + (c - 4) * v.h)
}
/** Document scroll y → stage position (unclamped above 5). */
export function sOf(y: number, v = store.view): number {
  if (!v.U) return 0
  const d = y - v.stageTop, a = 4 * v.U
  return d <= a ? Math.max(0, d / v.U) : 4 + (d - a) / v.h
}

/** Slot centre in canvas CSS px (helper for lens shift / labels). */
export function slotCentre(r: Rect, out: { x: number; y: number }) { out.x = r.x + r.w / 2; out.y = r.y + r.h / 2; return out }
