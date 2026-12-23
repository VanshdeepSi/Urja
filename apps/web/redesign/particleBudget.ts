// The exporter shuffles each athlete. A shorter prefix still samples the
// entire silhouette and keeps the same particle IDs during a transition.
export const detail = [
  { counts: [4096, 31000, 6240, 631, 3072], pixels: 2290000, dpr: 2 },
  { counts: [2048, 22000, 3120, 420, 2112], pixels: 960000, dpr: 1.6 },
  { counts: [1280, 14500, 1950, 300, 1536], pixels: 620000, dpr: 1.3 },
  { counts: [768,  9600, 1170, 190,  960], pixels: 390000, dpr: 1.1 },
] as const

// Track the page separately from the particle worker. A high-DPI browser
// can be slow at blending full-screen layers even with WebGL disabled.
// Five severe stalls or sustained ~30 Hz rendering exhaust the allowance.
export function backdropPressure(pressure: number, seconds: number) {
  if (seconds <= 0 || seconds >= 1) return 0
  const penalty = seconds > .055 ? 4 : seconds > .025 ? 1 : -1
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
