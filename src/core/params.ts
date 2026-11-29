// URL switches (DESIGN.md §6.8): ?tier=0..3 (locks the tier), ?snap=0 (no snapping), ?nowebgl, ?debug.
// Parsed once at boot. Node-safe (no location → defaults).
import type { Tier } from './store.ts'

const q = typeof location === 'undefined' ? new URLSearchParams() : new URLSearchParams(location.search)
const tierRaw = q.get('tier')
const tierNum = tierRaw === null || tierRaw === '' ? NaN : Number(tierRaw)
const flag = (k: string) => q.has(k) && q.get(k) !== '0' && q.get(k) !== 'false'

export const params = {
  /** Locked tier from ?tier=, or null to auto-detect. */
  tier: (Number.isInteger(tierNum) && tierNum >= 0 && tierNum <= 3 ? tierNum : null) as Tier | null,
  /** false with ?snap=0 (QA screenshots at exact scroll positions). */
  snap: q.get('snap') !== '0' && q.get('snap') !== 'false',
  nowebgl: flag('nowebgl'),
  debug: flag('debug'),
}
