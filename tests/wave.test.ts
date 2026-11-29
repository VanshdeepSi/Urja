// F's tests: the turn wave (the contract every module shares), plus the pure helpers it rides on
// (math, palette blend, layout mapping). Run: npm test  (node --test, Node ≥ 22.6 type stripping).
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { waveTarget, smootherstep, SPREAD } from '../src/core/wave.ts'
import { damp, springTo, clamp01 } from '../src/core/math.ts'
import { SPRING } from '../src/core/motion.ts'
import { blendPalette, pal, PALETTES, hexToLinear, linearToBytes } from '../src/core/palette.ts'
import { computeU, yOf, sOf, phoneLayout, phoneWidth } from '../src/core/layout.ts'
import { store } from '../src/core/store.ts'
import { sampleFrame, initQuality, forceTier, probeGL, type GLProbe } from '../src/core/quality.ts'
import { on } from '../src/core/events.ts'

const near = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b} (±${eps})`)
const xs = (n: number) => Array.from({ length: n }, (_, i) => (i + .5) / n)

describe('smootherstep', () => {
  test('endpoints, midpoint, monotonic', () => {
    near(smootherstep(0), 0); near(smootherstep(1), 1); near(smootherstep(.5), .5)
    let prev = -1
    for (let i = 0; i <= 100; i++) { const v = smootherstep(i / 100); assert.ok(v >= prev); prev = v }
  })
  test('zero slope at the ends', () => {
    near((smootherstep(1e-4) - smootherstep(0)) / 1e-4, 0, 1e-6)
    near((smootherstep(1) - smootherstep(1 - 1e-4)) / 1e-4, 0, 1e-6)
  })
})

describe('waveTarget', () => {
  test('below `from` the wall shows AADI, the strips show URJA', () => {
    for (const x of xs(28)) { assert.equal(waveTarget(0, x, 1), 1); assert.equal(waveTarget(.7, x, 1), 1); assert.equal(waveTarget(1, x, 1), 1) }
    for (const x of xs(24)) assert.equal(waveTarget(0, x, 1, 0), 0)
  })
  test('every integer rest is flat: all slats on the same face', () => {
    for (const s of [1, 2, 3]) for (const o of [0, .3, .5, 1]) for (const x of xs(28)) near(waveTarget(s, x, o), s)
    for (const x of xs(28)) near(waveTarget(4, x, 1), 4)
  })
  test('continuous across each integer, from below and above', () => {
    for (const s of [2, 3, 4]) for (const x of xs(28)) near(waveTarget(s - 1e-7, x, 1), waveTarget(s, x, 1), 1e-5)
    for (const x of xs(24)) near(waveTarget(1 - 1e-7, x, 1, 0), 1, 1e-5) // strips reach 1952 exactly at s = 1
  })
  test('monotonic in s for every slat and origin', () => {
    for (const o of [0, .37, 1]) for (const x of xs(28)) {
      let prev = -Infinity
      for (let s = 0; s <= 5.2; s += .01) { const v = waveTarget(s, x, o); assert.ok(v >= prev - 1e-12, `s ${s} x ${x}`); prev = v }
    }
  })
  test('the wave starts at its origin: at s = 1.5 the right side is VIRASAT, the left AADI', () => {
    assert.equal(waveTarget(1.5, .99, 1), 2)
    assert.equal(waveTarget(1.5, .01, 1), 1)
    // a drag origin at .3 turns the slats under the finger first
    assert.ok(waveTarget(1.3, .3, .3) > waveTarget(1.3, .9, .3))
  })
  test('half step: at most 40% of the slats are visibly mid-turn (anti-blinds)', () => {
    for (const n of [20, 24, 28]) for (const o of [1, 0, .5]) {
      const mid = xs(n).filter(x => { const f = waveTarget(1.5, x, o) - 1; return f > .1 && f < .9 }).length
      assert.ok(mid / n <= .4, `n ${n} origin ${o}: ${mid} mid-turn`)
    }
  })
  test('origin 0 mirrors origin 1', () => {
    for (const s of [1.2, 1.5, 2.8, 3.4]) for (const x of xs(28)) near(waveTarget(s, x, 0), waveTarget(s, 1 - x, 1))
  })
  test('exit fan: 4 → 4.5 from left to right, saturates at s ≥ 5', () => {
    for (const x of xs(28)) { near(waveTarget(5, x, 1), 4.5); near(waveTarget(6, x, 1), 4.5) }
    assert.ok(waveTarget(4.4, .05, 1) > waveTarget(4.4, .95, 1))
    for (const x of xs(28)) assert.ok(waveTarget(4.5, x, 1) >= 4 && waveTarget(4.5, x, 1) <= 4.5)
  })
  test('SPREAD is the documented .6', () => assert.equal(SPREAD, .6))
})

describe('math', () => {
  test('damp is frame-rate independent', () => {
    let a = 0, b = 0
    for (let i = 0; i < 60; i++) a = damp(a, 1, .25, 1 / 60)
    for (let i = 0; i < 120; i++) b = damp(b, 1, .25, 1 / 120)
    near(a, b, 1e-9)
    near(a, 1 - Math.exp(-1 / .25), 1e-9)
  })
  test('springTo settles a critically damped SCROLL spring without overshoot', () => {
    const s = { x: 0, v: 0 }
    let max = 0
    for (let i = 0; i < 240; i++) { springTo(s, 1, SPRING.SCROLL, 1 / 60); max = Math.max(max, s.x) }
    near(s.x, 1, 1e-3); assert.ok(max <= 1 + 1e-6)
  })
  test('clamp01', () => { assert.equal(clamp01(-1), 0); assert.equal(clamp01(2), 1); assert.equal(clamp01(.3), .3) })
})

describe('palette', () => {
  const bytes = (hex: string) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
  test('rests reproduce the authored inks / papers / accents exactly', () => {
    const out = [0, 0, 0]
    for (let k = 0; k <= 4; k++) {
      blendPalette(k)
      assert.deepEqual(linearToBytes(pal.ink, out).slice(), bytes(PALETTES[k].ink), `ink P${k}`)
      assert.deepEqual(linearToBytes(pal.paper, out).slice(), bytes(PALETTES[k].paper), `paper P${k}`)
      assert.deepEqual(linearToBytes(pal.accent, out).slice(), bytes(PALETTES[k].accent), `accent P${k}`)
    }
  })
  test('neighbours mix in linear RGB with w = smoothstep(.15, .85, fract)', () => {
    blendPalette(1.5)
    const a = hexToLinear(PALETTES[1].horizon), b = hexToLinear(PALETTES[2].horizon)
    for (let i = 0; i < 3; i++) near(pal.horizon[i], (a[i] + b[i]) / 2, 1e-6)
    blendPalette(1.1); near(pal.w, 0); blendPalette(1.9); near(pal.w, 1)
  })
  test('key direction stays unit length', () => {
    for (let s = 0; s <= 5; s += .05) { blendPalette(s); near(Math.hypot(pal.keyDir[0], pal.keyDir[1], pal.keyDir[2]), 1, 1e-5) }
  })
  test('exit: exposure ×(1 − .6e), fog ×(1 + e), bloom ×(1 − .5e)', () => {
    blendPalette(4.5); near(pal.exposure, .7, 1e-6); near(pal.fogD, .024 * 1.5, 1e-6); near(pal.bloom, .8 * .75, 1e-6)
    blendPalette(5); near(pal.exposure, .4, 1e-6)
  })
  test('weights: two neighbours sum to 1; UDAAN weight peaks at s = 3', () => {
    for (let s = 0; s <= 5; s += .1) { blendPalette(s); near(pal.weights.reduce((x, y) => x + y, 0), 1, 1e-6) }
    blendPalette(3); near(pal.weights[3], 1)
  })
})

describe('layout', () => {
  test('U: 900 on a 1440×900 desktop, 717 on a 390×844 phone', () => {
    assert.equal(computeU(1440, 900), 900)
    assert.equal(computeU(390, 844), 717)
  })
  test('the stacked phone layout needs a narrow PORTRAIT viewport; landscape phones and 200% zoom are side by side', () => {
    assert.equal(phoneLayout(390, 844), true)
    assert.equal(phoneLayout(767, 767), true) // CSS orientation: portrait when height ≥ width
    for (const [w, h] of [[844, 390], [667, 375], [720, 450], [1280, 600], [1440, 900], [768, 1024]]) {
      assert.equal(phoneLayout(w, h), false, `${w}×${h}`)
      assert.equal(computeU(w, h), h, `U = innerHeight at ${w}×${h}`)
    }
    // the header and sections stay width-based: a 667×375 landscape phone keeps the narrow header (menu)
    assert.equal(phoneWidth(667), true)
  })
  test('yOf / sOf: QA scroll positions map to the documented s', () => {
    const v = { ...store.view, U: 900, h: 900, stageTop: 0 }
    for (const [y, s] of [[0, 0], [900, 1], [1800, 2], [2700, 3], [3600, 4], [4050, 4.5], [4500, 5]]) {
      near(sOf(y, v), s, 1e-9); near(yOf(s, v), y, 1e-9)
    }
    const p = { ...store.view, U: 717, h: 844, stageTop: 0 }
    for (const [y, s] of [[717, 1], [1434, 2], [2151, 3], [2868, 4], [3290, 4.5]]) near(sOf(y, p), s, 1e-9)
  })
})

describe('quality monitor', () => {
  const g = globalThis as unknown as { window?: unknown }
  let t = 0
  const feed = (sec: number, ms: number, work: number) => {
    const n = Math.round(sec * 1000 / ms)
    for (let i = 0; i < n; i++) { t += ms / 1000; sampleFrame(t, ms, work) }
  }
  const reset = () => {
    g.window = { devicePixelRatio: 2 }
    Object.assign(store.quality, { locked: false, tier: 3, dpr: 1.5, dprMin: 1, dprMax: 1.5, bloom: true, msaa: 2 })
    store.view.layout = 'desktop'; store.view.coarse = false
  }
  test('uniformly slow frames step DPR down, then the tier; recovery waits out the hysteresis', () => {
    reset()
    let events = 0
    const off = on('tier', () => events++)
    const q = store.quality
    feed(3.3, 30, 4) // 33 fps, GPU-bound: every interval is slow, JS work is light
    assert.equal(q.dpr, 1.25); assert.equal(q.tier, 3)
    feed(3.3, 30, 4)
    assert.equal(q.dpr, 1); assert.equal(q.tier, 3)
    feed(3.3, 30, 4)
    assert.equal(q.tier, 2); assert.equal(q.msaa, 0); assert.equal(q.bloom, true)
    assert.equal(events, 3)
    feed(10, 16.7, 3) // vsync-locked 60 Hz with light work: fast, but blocked for 8 s × 3 step-downs
    assert.equal(q.tier, 2); assert.equal(q.dpr, 1)
    feed(20, 16.7, 3)
    assert.ok(q.dpr >= 1.25, `dpr ${q.dpr}`) // DPR comes back first
    off(); g.window = undefined
  })
  test('60 Hz with heavy JS work, or mild jitter, never changes quality', () => {
    reset()
    const q = store.quality
    feed(12, 16.7, 14) // not slow (16.7 < 20) and not fast (work ≥ 12)
    assert.equal(q.tier, 3); assert.equal(q.dpr, 1.5)
    g.window = undefined
  })
  test('locked quality (?tier= or SwiftShader) never changes', () => {
    reset()
    store.quality.locked = true
    feed(12, 40, 4)
    assert.equal(store.quality.tier, 3); assert.equal(store.quality.dpr, 1.5)
    store.quality.locked = false; g.window = undefined
  })
})

describe('quality tiers: anti-aliasing and float targets (lead decisions C4, C5)', () => {
  const g = globalThis as unknown as Record<string, unknown>
  const saved: Record<string, PropertyDescriptor | undefined> = {}
  const stub = (k: string, v: unknown) => {
    if (!(k in saved)) saved[k] = Object.getOwnPropertyDescriptor(globalThis, k)
    Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true })
  }
  const restore = () => {
    for (const k of Object.keys(saved)) {
      const d = saved[k]
      if (d) Object.defineProperty(globalThis, k, d); else delete g[k]
      delete saved[k]
    }
  }
  const probe = (p: Partial<GLProbe> = {}): GLProbe => ({ webgl2: true, gpu: 'test gpu', software: false, maxTex: 4096, floatRT: true, ...p })
  /** A fake WebGL2 context for probeGL: the float colour-buffer extensions exist or not. */
  const fakeDoc = (float: boolean) => ({
    createElement: () => ({ getContext: () => ({
      MAX_TEXTURE_SIZE: 1, RENDERER: 2,
      getParameter: (k: number) => (k === 1 ? 4096 : 'test gpu'),
      getExtension: (n: string) => (/^EXT_color_buffer_(half_)?float$/.test(n) ? (float ? {} : null) : null),
    }) }),
  })
  const device = (layout: 'phone' | 'desktop', dpr: number, coarse: boolean, screen = { width: 390, height: 844 }) => {
    stub('window', { devicePixelRatio: dpr })
    stub('navigator', { hardwareConcurrency: 8 })
    stub('screen', screen)
    store.view.layout = layout; store.view.coarse = coarse
    Object.assign(store.quality, { locked: false, dpr: 1 })
  }

  test('phones: MSAA from tier 1 (4 up to DPR 1.5, else 2) and DPR caps 1.5 / 1.75', () => {
    device('phone', 3, true)
    initQuality(probe())
    const q = store.quality
    assert.equal(q.tier, 1); assert.equal(q.dpr, 1.5); assert.equal(q.msaa, 4); assert.equal(q.bloom, false)
    forceTier(2)
    assert.equal(q.dpr, 1.75); assert.equal(q.msaa, 2); assert.equal(q.bloom, true); assert.equal(q.halfFloat, true)
    forceTier(0)
    assert.equal(q.dpr, 1); assert.equal(q.msaa, 0)
    // a landscape phone (wider than 767 px) is still a phone: coarse pointer on a short screen
    device('desktop', 3, true, { width: 844, height: 390 })
    initQuality(probe())
    assert.equal(q.tier, 1); assert.equal(q.msaa, 4)
    restore()
  })

  test('desktop: MSAA only at tier 3 (4 up to DPR 1.25, else 2), none below', () => {
    device('desktop', 1, false)
    initQuality(probe())
    const q = store.quality
    assert.equal(q.tier, 3); assert.equal(q.dpr, 1); assert.equal(q.msaa, 4)
    forceTier(1)
    assert.equal(q.msaa, 0)
    forceTier(2)
    assert.equal(q.msaa, 0); assert.equal(q.bloom, true)
    device('desktop', 2, false)
    initQuality(probe())
    assert.equal(q.dpr, 1.5); assert.equal(q.msaa, 2)
    restore()
  })

  test('no renderable half-float buffers: 8-bit and no bloom on every tier, never an empty canvas', () => {
    device('desktop', 1, false)
    stub('document', fakeDoc(false))
    const p = probeGL()
    assert.equal(p.webgl2, true); assert.equal(p.floatRT, false)
    initQuality(p)
    const q = store.quality
    assert.equal(q.tier, 3); assert.equal(q.bloom, false); assert.equal(q.halfFloat, false)
    forceTier(2)
    assert.equal(q.bloom, false); assert.equal(q.halfFloat, false)
    stub('document', fakeDoc(true)) // the module keeps the probe result: restore it for the other tests
    assert.equal(probeGL().floatRT, true)
    initQuality(probeGL())
    assert.equal(q.bloom, true); assert.equal(q.halfFloat, true)
    restore()
  })
})
