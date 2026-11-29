// The turn wave (DESIGN.md §6.3). Pure; shared by the wall physics (M2), the strips, the letter flips (M1)
// and the wall's test harness. Node-importable.
export const SPREAD = 0.6
export const smootherstep = (x: number) => x * x * x * (x * (x * 6 - 15) + 10)
const c01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)

/** face progress at x∈(0,1): 1 AADI … 4 VIJAY, 4.5 exit fan; θ = −(π/2)(p−1); from = 1 wall, 0 strips */
export function waveTarget(s: number, x: number, origin: number, from = 1): number {
  if (s >= 4) return 4 + 0.5 * smootherstep(c01((Math.min(s - 4, 1) - 0.4 * x) / 0.6))
  if (s <= from) return from
  const k = Math.floor(s), f = s - k, d = waveDist(x, origin)
  return k + smootherstep(c01((f - SPREAD * d) / (1 - SPREAD)))
}
/** A slat's normalised distance from the wave origin (0 at the origin, 1 at the far edge). */
export const waveDist = (x: number, origin: number) => Math.abs(x - origin) / Math.max(origin, 1 - origin, 1e-3)

/**
 * Jumps of two chapters or more (the rail, digit keys, a 2-chapter flick, the header's era links). One per-chapter wave
 * per chapter would stack: at the snap's speed every slat is mid-turn at once (venetian blinds). Instead each slat turns
 * once, all the way, in its own window of the jump, so a single front ≈ band/lead of the wall wide sweeps from the
 * origin, the origin era on one side and the destination era on the other. G = (s − lo)/(hi − lo) ∈ [0, 1] over the
 * jump's ends (lo < hi, whole chapters 1…4), d = waveDist: the same function of s both ways, so a jump back is the exact
 * reverse (as the per-chapter wave is). lead + band = 1: every slat is home at G = 1.
 * vmax: the most chapters per second the wall's stage input moves (the wall driver slew-limits its s; M1 caps its jump
 * snaps to the same speed, so the page and the wall travel together): what the prisms' TURN springs can follow.
 * vmaxFree: the limit whenever no snap carries the stage (a drag, a native scroll or fling, and the catch-up after
 * them). A flick crosses a chapter in a frame or two and has no target until it is released (none at all under
 * ?snap=0), so it cannot sweep: at this pace its per-chapter waves still pass one at a time (a drag slower than
 * 1.8 chapters/s, 700 px/s at 1440, is followed exactly).
 */
export const SWEEP = { lead: 0.75, band: 0.25, vmax: 3.5, vmaxFree: 1.8, blendS: 0.2 } as const
export function sweepTarget(G: number, d: number, lo: number, hi: number): number {
  return lo + (hi - lo) * smootherstep(c01((G - SWEEP.lead * d) / SWEEP.band))
}
