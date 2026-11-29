// Shared by the overlay's two systems (DOM only, no React state): ThrowUI publishes where the throw's coaching pills sit
// (sticky-layer px = canvas CSS px) every tick; Labels keeps the leader labels clear of them. The boxes are reserved
// whenever the grip is in play, shown or not, so a label never has to hop out of the way when a hint appears.
export interface HintBox { x0: number; y0: number; x1: number; y1: number }
const hb = (): HintBox => ({ x0: 0, y0: 0, x1: 0, y1: 0 })
export const HINTS = {
  /** Reserved this tick (the grip is in play at VIJAY). */
  on: false,
  /** 0 = the pointer pill ("Grip & flick"), 1 = the keys pill, 2 = the coach / toast pill (when shown). */
  boxes: [hb(), hb(), hb()] as HintBox[],
  n: 0,
}
