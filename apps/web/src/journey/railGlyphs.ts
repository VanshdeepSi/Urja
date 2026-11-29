// M1 · The rail glyph: the marking in miniature (DESIGN.md §5.4), 56 × 56, morphed by MorphSVG on a paused timeline
// at (s − 1)/3. Only the OUTLINE morphs. Every outline is one closed loop of exactly four cubic segments that starts at
// its top-left anchor and runs clockwise, so MorphSVG pairs anchor with anchor and control with control (shapeIndex 0,
// no point insertion) and every in-between is a single smooth loop:
//   circle → court   the akhara's four diagonal anchors square off into the court's corners
//   court  → pitch   the court narrows into the 22-yard strip (straight cubics, corners to corners)
//   pitch  → arc     the strip bends up into the javelin's flight: a thin closed lens (upper and lower curves, 2 units
//                    apart at the apex, so the stroke reads as one tapered arc) whose two end sides collapse into its
//                    tips (zero-length cubics, invisible under round joins)
// The inner MARKS (midline and baulk lines, popping creases, the landing ring and the javelin) never morph: Rail.tsx
// crossfades them by opacity at the ends of each step, so nothing sprouts from a degenerate point mid-morph.
// Authored with a generator (four 90° arcs at k = 4/3·tan(π/8); straight cubics at thirds; the lens as two parabolas
// written as cubics), then rounded to .01.

export interface Glyph { readonly outline: string; readonly marks: string }

/** Akhara: the circle, r 19, anchors on the diagonals. No inner marks. */
const CIRCLE: Glyph = {
  outline: 'M14.56 14.56C21.98 7.15 34.02 7.15 41.44 14.56C48.85 21.98 48.85 34.02 41.44 41.44' +
    'C34.02 48.85 21.98 48.85 14.56 41.44C7.15 34.02 7.15 21.98 14.56 14.56Z',
  marks: '',
}
/** Kabaddi court: the divided rectangle — the midline and the two baulk lines. */
const COURT: Glyph = {
  outline: 'M9 15C21.67 15 34.33 15 47 15C47 23.67 47 32.33 47 41C34.33 41 21.67 41 9 41C9 32.33 9 23.67 9 15Z',
  marks: 'M28 15V41M17.5 18.5V37.5M38.5 18.5V37.5',
}
/** Cricket pitch: the 22-yard strip and its two popping creases. */
const PITCH: Glyph = {
  outline: 'M6 23C20.67 23 35.33 23 50 23C50 26.33 50 29.67 50 33C35.33 33 20.67 33 6 33C6 29.67 6 26.33 6 23Z',
  marks: 'M12 18V38M44 18V38',
}
/** Javelin: the flight from the launch (right) up and over to the landing (left) as a thin lens; the landing ring on the
 *  ground and the javelin's shaft behind the launch point, along the flight's first tangent. */
const ARC: Glyph = {
  outline: 'M10.5 44.5C16.83 4.17 28.67 2 46 38C46 38 46 38 46 38C28.67 4.67 16.83 6.83 10.5 44.5' +
    'C10.5 44.5 10.5 44.5 10.5 44.5Z',
  marks: 'M4.5 44.7C4.5 43.43 7.19 42.4 10.5 42.4C13.81 42.4 16.5 43.43 16.5 44.7C16.5 45.97 13.81 47 10.5 47' +
    'C7.19 47 4.5 45.97 4.5 44.7Z' + 'M46 38L49.47 45.21',
}

export const GLYPHS: readonly Glyph[] = [CIRCLE, COURT, PITCH, ARC]

/** Marks fade out over the first FADE of a step and in over its last FADE (of the eased step progress). */
export const MARK_FADE = 0.2

/**
 * Opacity of glyph j's marks at rail progress x ∈ [0, 3] (x = s − 1, eased within each step by `ease`). Glyph k's marks
 * leave over the first .2 of step k → k + 1, glyph k + 1's arrive over its last .2: mid-step only the outline shows.
 */
export function markOpacity(j: number, x: number, ease: (t: number) => number): number {
  const c = x < 0 ? 0 : x > 3 ? 3 : x
  const k = Math.min(2, Math.floor(c)), f = ease(c - k)
  const r = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t)
  if (j === k) return 1 - r(f / MARK_FADE)
  if (j === k + 1) return r((f - (1 - MARK_FADE)) / MARK_FADE)
  return 0
}
