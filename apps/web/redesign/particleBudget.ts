// Keep the athlete dense. Cut the wide, overlapping glow and wind sprites
// first. The exporter shuffles the cloud so each prefix covers the same pose.
export const detail = [
  { counts: [4096, 31000, 6240, 631, 3072], pixels: 4194304, dpr: 2.5 },
  { counts: [1792, 26000, 2730, 420, 2112], pixels: 2304000, dpr: 2 },
  { counts: [1024, 22000, 1560, 300, 1536], pixels: 1920 * 1080, dpr: 1.8 },
  { counts: [768,  18000, 1170, 190,  960], pixels: 1920 * 1080, dpr: 1.6 },
] as const

export function particleRatio(w: number, h: number, dpr: number, tier: typeof detail[number]) {
  return Math.min(dpr, tier.dpr, Math.sqrt(tier.pixels / (w * h)))
}

// Track the page separately from the particle worker. A high-DPI browser
// can be slow at blending full-screen layers even with WebGL disabled.
// Five severe stalls or a sustained run of over 25% late frames exhaust it.
export function backdropPressure(pressure: number, seconds: number) {
  if (seconds <= 0 || seconds >= 1) return 0
  const penalty = seconds > .055 ? 4 : seconds > .025 ? 3 : -1
  return Math.max(0, pressure + penalty)
}

// Sample the *drawn* poses on either rendering path. When a worker falls
// behind, the elapsed animation time includes any superseded poses too.
// Ignore isolated stalls and require sustained headroom before upgrading.
export function particleBudget(economy: boolean) {
  const best = economy ? 1 : 0
  let level = best, last = -1, elapsed = 0, frames = 0, late = 0, good = 0
  return (time: number) => {
    const dt = time - last
    last = time
    if (dt <= 0 || dt > .2) {
      elapsed = frames = late = good = 0
    } else {
      elapsed += dt
      frames++
      if (dt > .022) late++
      if (elapsed >= .75) {
        if (late > frames * .2) {
          level = Math.min(detail.length - 1, level + 1)
          good = 0
        } else {
          good = late <= 1 && elapsed / frames < .018 ? good + 1 : 0
          if (good >= 12) {
            level = Math.max(best, level - 1)
            good = 0
          }
        }
        elapsed = frames = late = 0
      }
    }
    return detail[level]
  }
}
