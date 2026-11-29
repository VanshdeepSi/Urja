// M2's tests: the wall + strip physics (src/gl/wall/physics.ts), which drives both the 3D wall and the CSS fallback.
// Run: npm test (node --test, type stripping).
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import {
  createWallSim, setTargets, stepWall, updateReveal, publishWall, tapRipple, addBrush, introOffset, seedFromTurn,
  createStrips, stepStrips, createFade, fadeTarget, stepFade, fadeTime, HALF_PI, INTRO, BRUSH, type WallSim,
  prismScale, prismCorners, sideExposure, PRISM_OVERLAP,
} from '../src/gl/wall/physics.ts'
import { waveTarget, smootherstep, SWEEP } from '../src/core/wave.ts'
import { createWaveDrive, driveWave } from '../src/gl/wall/physics.ts'
import { SPRING } from '../src/core/motion.ts'
import { springTo } from '../src/core/math.ts'
import { sampleCam } from '../src/gl/world/cameraKeys.ts'
import { readFileSync } from 'node:fs'
import {
  placeMonument, createMonumentSim, stepMonument, LETTERS, DUST_MIN, SLAB, MONUMENT, type MonumentSim, type MonumentGlyphs,
} from '../src/gl/wall/monumentPhysics.ts'

const DEG = Math.PI / 180
const near = (a: number, b: number, eps = 1e-9, msg = '') => assert.ok(Math.abs(a - b) <= eps, `${msg} ${a} ≉ ${b} (±${eps})`)

/** Run the wall for `secs` at 60 Hz with s(t), origin 1, intro done. */
function run(w: WallSim, secs: number, s: (t: number) => number, t0 = 0, fan = 0) {
  let t = t0
  for (let k = 0; k < Math.round(secs * 60); k++) {
    t += 1 / 60
    setTargets(w, s(t), 1, 99)
    stepWall(w, 1 / 60, fan, t)
  }
  return t
}
const atRest = (n: number) => { const w = createWallSim(n); w.th.fill(0); w.reveal.fill(1); return w }
/** slats more than `deg` degrees from the nearest face */
function turning(w: WallSim, deg = 10) {
  let c = 0
  for (let i = 0; i < w.n; i++) { const q = -w.th[i] / HALF_PI, fr = q - Math.floor(q); if (Math.min(fr, 1 - fr) * 90 > deg) c++ }
  return c
}

// ---- the prism row seen from M3's camera: a 2D (top-down) ray caster -------------------------------------------
// The slats are vertical extrusions, so what a ray sees is decided in the xz plane: rays from the camera's xz
// position through the wall, first hit over every face of every prism (the shader's size, lift and +0.6% overlap,
// via prismCorners). Units: slat widths. Cameras: M3's keyframe path (cameraKeys.sampleCam), fitted like CameraRig.
const WW = 2.55, DEG2 = Math.PI / 180
const LAYOUT = {
  desktop: { n: 28, fov: 34, canvasH: 900, slotH: [450, 540], slotW: [382.5, 459], dpr: 1 },
  phone: { n: 24, fov: 42, canvasH: 844, slotH: [284.5, 367], slotW: [242, 312], dpr: 1.5 },
} as const
type Lay = keyof typeof LAYOUT
/** camera xz (slat widths) and device px per slat width at stage position s */
function camera(lay: Lay, s: number) {
  const L = LAYOUT[lay], pose = sampleCam(s, lay, { yaw: 0, el: 0, dist: 1 })
  const k = smootherstep(Math.min(1, Math.max(0, s))), slotH = L.slotH[0] + (L.slotH[1] - L.slotH[0]) * k
  const slotW = L.slotW[0] + (L.slotW[1] - L.slotW[0]) * k
  const d = pose.dist * 3 * L.canvasH / (2 * Math.tan(L.fov * DEG2 / 2) * slotH) / (WW / L.n)
  const yaw = pose.yaw * DEG2, el = pose.el * DEG2
  return { x: d * Math.sin(yaw) * Math.cos(el), z: d * Math.cos(yaw) * Math.cos(el), pxPerSlat: slotW / L.n * L.dpr }
}
/** visible width (px) per (slat, face) and the total see-through width (px) for rendered angles ang */
function castRow(ang: ArrayLike<number>, n: number, cx: number, cz: number, pxPerSlat: number, samples = 2400) {
  const P = new Float64Array(8 * n)
  for (let i = 0; i < n; i++) prismCorners(ang[i], i, n, P, 8 * i)
  const vis = new Float64Array(4 * n), dx = (n * 1.04) / samples
  let open = 0
  for (let k = 0; k < samples; k++) {
    const x = -n * 0.52 + (k + 0.5) * dx, l = Math.hypot(x - cx, cz), Dx = (x - cx) / l, Dz = -cz / l
    let best = Infinity, who = -1
    for (let i = 0; i < n; i++) for (let e = 0; e < 4; e++) {
      const o = 8 * i, ax = P[o + 2 * e], az = P[o + 2 * e + 1], m = (e + 1) & 3
      const ex = P[o + 2 * m] - ax, ez = P[o + 2 * m + 1] - az, den = Dx * ez - Dz * ex
      if (Math.abs(den) < 1e-14) continue
      const qx = ax - cx, qz = az - cz, t = (qx * ez - qz * ex) / den, u = (qx * Dz - qz * Dx) / den
      if (t > 0 && u >= 0 && u <= 1 && t < best) { best = t; who = 4 * i + e }
    }
    if (who >= 0) vis[who] += dx * pxPerSlat
    else if (Math.abs(x) < n / 2) open += dx * pxPerSlat
  }
  return { vis, open }
}
/** 60 Hz frames (rendered angles θ + β and s) of a scenario on n slats */
function frames(n: number, init: number, sOf: (t: number) => number, secs: number,
  extra?: (w: WallSim, t: number, k: number) => void, fan = (_s: number) => 0, origin = 1) {
  const w = createWallSim(n); w.th.fill(init); w.reveal.fill(1)
  const out: { s: number; ang: Float64Array }[] = []
  let t = 0
  for (let k = 0; k < Math.round(secs * 60); k++) {
    t += 1 / 60
    const s = sOf(t)
    setTargets(w, s, origin, 99); extra?.(w, t, k); stepWall(w, 1 / 60, fan(s), t)
    out.push({ s, ang: Float64Array.from(w.th, (x, i) => x + w.be[i]) })
  }
  return out
}
const SCENARIOS = (n: number) => ({
  'scroll turn 1→2': frames(n, 0, t => 1 + Math.min(1, t / 0.8), 2),
  'drag turn 2→3 from the middle': frames(n, -HALF_PI, t => 2 + Math.min(1, t / 0.5), 1.6, undefined, undefined, 0.5),
  'half step 2.5': frames(n, -HALF_PI, t => 2 + 0.5 * Math.min(1, t / 0.6), 2),
  'tap ripple at s 3': frames(n, -Math.PI, () => 3, 1.2, (w, t, k) => { if (k === 0) tapRipple(w, t, 0.5) }),
  'brush at s 1': frames(n, 0, () => 1, 1.2, (w, t) => { if (t < 0.3) addBrush(w, 0.1 + 0.8 * t / 0.3, 0.8 / 0.3) }),
  'cover shimmer': frames(n, 0, () => 0, 1.6, (w, t) => { if (t < 0.95) addBrush(w, 1.15 - 1.3 * t / 0.95, -1.3 / 0.95, 7.5) }),
  'exit fan 4→4.5': frames(n, -3 * HALF_PI, t => 4 + 0.5 * Math.min(1, t / 0.6), 2.5, undefined, s => Math.min(1, Math.max(0, (s - 4) / 0.35))),
  'intro flip-in': (() => { const w = createWallSim(n), out: { s: number; ang: Float64Array }[] = []
    for (let k = 0, t = 0; k < 75; k++) { t += 1 / 60; setTargets(w, 0, 1, t); stepWall(w, 1 / 60, 0, t); out.push({ s: 0, ang: Float64Array.from(w.th) }) }
    return out })(),
})

describe('prism shape (prismScale): closed, never see-through, overlaps only at groove bottoms', () => {
  test('size = cos of the offset from the nearest face: 1 at every face, 1/√2 at 45°, ≥ the footprint shrink', () => {
    for (let a = -2 * Math.PI; a <= 2 * Math.PI; a += 0.0005) {
      const k = prismScale(a), c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a))
      assert.ok(k >= 1 / (c + s) - 1e-12 && k <= 1 + 1e-12)
      // neighbours at the same angle: the channel between them, c·W − size (rotated frame), is closed
      const d = Math.abs(a - Math.round(a / HALF_PI) * HALF_PI)
      assert.ok(Math.cos(d) - PRISM_OVERLAP * k <= 1e-12, `channel at ${(a / DEG2).toFixed(2)}°`)
    }
    for (let q = -4; q <= 4; q++) near(prismScale(q * HALF_PI), 1, 1e-12)
    near(prismScale(Math.PI / 4), Math.SQRT1_2, 1e-12)
  })
  for (const lay of ['desktop', 'phone'] as Lay[]) {
    test(`${lay}: no ray passes through the wall in any scenario (turns, ripple, brush, shimmer, fan, intro)`, () => {
      const n = LAYOUT[lay].n
      for (const [name, fr] of Object.entries(SCENARIOS(n))) {
        let worst = 0
        for (let f = 0; f < fr.length; f += 3) {
          const c = camera(lay, fr[f].s)
          worst = Math.max(worst, castRow(fr[f].ang, n, c.x, c.z, c.pxPerSlat, 1500).open)
        }
        assert.ok(worst < 0.05, `${name}: ${worst.toFixed(3)} px of see-through`)
      }
    })
  }
  test('neighbours interpenetrate by ≤ 8% of a slat (≈ 1.3 px on desktop): corners tucked inside the other', () => {
    // Penetration depth = the smallest translation that separates two neighbours (separating axes). What overlaps is
    // a corner inside the other prism, which can never be seen (every ray reaches that prism's surface first); what
    // shows is the line where their faces cross: the bottom of a riser or V-groove. (The +0.3% per side seam overlap
    // at rest is coplanar by design: the two fronts are one plane showing the same photo.)
    const n = 28, P = new Float64Array(16)
    const depth = () => {
      let min = Infinity
      for (const base of [0, 8]) for (let e = 0; e < 4; e++) {
        const ax = P[base + 2 * e], az = P[base + 2 * e + 1], m = (e + 1) & 3
        let nx = -(P[base + 2 * m + 1] - az), nz = P[base + 2 * m] - ax
        const l = Math.hypot(nx, nz); nx /= l; nz /= l
        let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity
        for (let j = 0; j < 4; j++) {
          const pa = P[2 * j] * nx + P[2 * j + 1] * nz, pb = P[8 + 2 * j] * nx + P[9 + 2 * j] * nz
          a0 = Math.min(a0, pa); a1 = Math.max(a1, pa); b0 = Math.min(b0, pb); b1 = Math.max(b1, pb)
        }
        const o = Math.min(a1, b1) - Math.max(a0, b0)
        if (o <= 0) return 0
        min = Math.min(min, o)
      }
      return min
    }
    let max = 0, worst = ''
    for (const [name, fr] of Object.entries(SCENARIOS(n))) for (const { ang } of fr) for (let i = 0; i + 1 < n; i++) {
      prismCorners(ang[i], i, n, P, 0); prismCorners(ang[i + 1], i + 1, n, P, 8)
      const d = depth()
      if (d > max) { max = d; worst = name }
    }
    assert.ok(max <= 0.08, `penetration ${max.toFixed(3)} W (${worst})`)
  })
})

describe('side-face exposure (sideExposure → the shader\'s sliver test)', () => {
  test('at rest every inner side face is tucked away; the wall\'s two outer faces are whole', () => {
    const n = 28, out = new Float32Array(2 * n)
    sideExposure(new Float64Array(n), n, out, 20, 90)
    for (let i = 0; i < n; i++) {
      near(out[2 * i], i === 0 ? PRISM_OVERLAP : 0, 1e-6, `left ${i}`)
      near(out[2 * i + 1], i === n - 1 ? PRISM_OVERLAP : 0, 1e-6, `right ${i}`)
    }
  })
  test('neighbours at the same small angle expose only a riser |sin δ| long on the forward-tilted side', () => {
    const n = 28, out = new Float32Array(2 * n)
    for (const d of [-5, -3, -1, 1, 3, 5]) {
      sideExposure(new Float64Array(n).fill(d * DEG2), n, out)
      const riser = Math.abs(Math.sin(d * DEG2))
      for (let i = 1; i < n - 1; i++) {
        const fwd = d < 0 ? out[2 * i + 1] : out[2 * i], back = d < 0 ? out[2 * i] : out[2 * i + 1]
        near(fwd, riser, 0.012, `δ ${d}° slat ${i} riser`)
        assert.ok(back < 1e-6, `δ ${d}° slat ${i}: the back-tilted face is hidden (${back})`)
      }
    }
  })
  for (const lay of ['desktop', 'phone'] as Lay[]) {
    test(`${lay}: the sliver test agrees with what the camera sees (no wide face smeared, no sub-pixel face drawn)`, () => {
      const n = LAYOUT[lay].n, out = new Float32Array(2 * n)
      const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
      for (const [name, fr] of Object.entries(SCENARIOS(n))) for (let f = 0; f < fr.length; f += 3) {
        const { ang, s } = fr[f], c = camera(lay, s), { vis } = castRow(ang, n, c.x, c.z, c.pxPerSlat)
        sideExposure(ang, n, out, c.x, c.z)
        for (let i = 0; i < n; i++) {
          const a = ang[i], M = ((Math.round(-a / HALF_PI) % 4) + 4) % 4, co = Math.cos(a), si = Math.sin(a)
          for (const [F, e] of [[(M + 1) & 3, out[2 * i + 1]], [(M + 3) & 3, out[2 * i]]]) {
            const lx = [0, 1, 0, -1][F], lz = [1, 0, -1, 0][F], nx = co * lx + si * lz, nz = -si * lx + co * lz
            const vx = c.x - (i + 0.5 - n / 2), vz = c.z, facing = Math.max(0, (nx * vx + nz * vz) / Math.hypot(vx, vz))
            const thin = 1 - sm(0.75, 2.5, facing * e * c.pxPerSlat), real = vis[4 * i + F]
            assert.ok(!(thin > 0.5 && real > 2), `${name} f${f} slat ${i} face ${F}: drawn as a sliver but ${real.toFixed(1)} px wide`)
            assert.ok(!(thin < 0.5 && real < 0.75), `${name} f${f} slat ${i} face ${F}: drawn whole but only ${real.toFixed(2)} px wide`)
          }
        }
      }
    })
  }
})

describe('wall springs', () => {
  for (const n of [28, 24, 20]) {
    test(`n ${n}: every chapter rest is exact (all slats on the face, snapped, not moving)`, () => {
      const w = atRest(n)
      let t = 0
      for (const s of [2, 3, 4, 3, 1]) {
        t = run(w, 2.5, () => s, t)
        for (let i = 0; i < n; i++) assert.ok(w.th[i] === -HALF_PI * (s - 1), `s ${s} slat ${i}: ${w.th[i]}`)
        assert.equal(w.moving, false)
      }
    })
  }
  test('half steps (s 1.5, 2.5, 3.5): outgoing on the left, incoming on the right, ≤ 40% of slats turning', () => {
    for (const n of [28, 24, 20]) for (const s of [1.5, 2.5, 3.5]) {
      const w = atRest(n)
      w.th.fill(-HALF_PI * (Math.floor(s) - 1))
      run(w, 0.6, t => Math.floor(s) + (s - Math.floor(s)) * Math.min(1, t / 0.6))
      run(w, 3, () => s, 0.6)
      const k = Math.floor(s)
      near(w.th[0], -HALF_PI * (k - 1), 0.01, `n ${n} s ${s} left slat`)
      near(w.th[n - 1], -HALF_PI * k, 0.01, `n ${n} s ${s} right slat`)
      const c = turning(w, 10)
      assert.ok(c / n <= 0.4, `n ${n} s ${s}: ${c} of ${n} slats turning`)
      assert.equal(w.moving, false, 'a static half step comes to rest (30 fps throttle)')
    }
  })
  test('a scroll-driven turn overshoots a few degrees at most (ζ .75), then settles within a second', () => {
    const w = atRest(28)
    let min = 0, t = 0
    for (let k = 0; k < 120; k++) {
      t += 1 / 60
      setTargets(w, 1 + Math.min(1, t / 0.8), 1, 99); stepWall(w, 1 / 60, 0, t)
      for (let i = 0; i < 28; i++) min = Math.min(min, w.th[i])
    }
    const over = (-min - HALF_PI) / DEG
    assert.ok(over >= 0 && over < 5, `overshoot ${over.toFixed(2)}°`)
    run(w, 1, () => 2, t)
    assert.equal(w.moving, false)
  })
  test('coupling + detent keep neighbours together: the turn front stays smooth', () => {
    const w = atRest(28)
    run(w, 0.5, t => 1 + t)
    for (let i = 1; i < 28; i++) assert.ok(Math.abs(w.th[i] - w.th[i - 1]) < 45 * DEG, `jump between slats ${i - 1} and ${i}`)
  })
  test('the exit fan (detent off) rests on the fan targets, the left slats turned the most', () => {
    const w = atRest(28)
    w.th.fill(-HALF_PI * 3)
    run(w, 4, () => 4.5, 0, 1)
    const fan0 = (-w.th[0] - 3 * HALF_PI) / DEG, fanN = (-w.th[27] - 3 * HALF_PI) / DEG
    assert.ok(fan0 > 35 && fan0 < 46, `left slat fan ${fan0}°`)
    assert.ok(fanN >= 0 && fanN < 6, `right slat fan ${fanN}°`)
  })
  test('the drag origin moves the wave: from the middle both edges lag', () => {
    const w = atRest(28)
    let t = 0
    for (let k = 0; k < 30; k++) { t += 1 / 60; setTargets(w, 1.45, 0.5, 99); stepWall(w, 1 / 60, 0, t) }
    assert.ok(w.th[14] < w.th[0] - 0.2 && w.th[14] < w.th[27] - 0.2, 'centre turned first')
  })
  test('substeps are capped: a huge dt neither explodes nor allocates new state', () => {
    const w = atRest(28), th = w.th
    setTargets(w, 2, 1, 99)
    for (let k = 0; k < 40; k++) stepWall(w, 0.5, 0, k)
    assert.equal(w.th, th)
    for (let i = 0; i < 28; i++) assert.ok(Number.isFinite(w.th[i]) && Math.abs(w.th[i]) < 10)
  })
})

// ---- jumps of 2+ chapters (driveWave): one sweep at a pace the prisms can follow (X2) -----------------------------------
/** M1's snap, as input.ts runs it: the SCROLL spring toward `to` (capped at SWEEP.vmax chapters/s for jumps of 2+ that are
 *  not a drag's release), then idle at rest. `drag`: a drag first (s ramps there in `secs`, the target unknown), released
 *  into the snap with velocity v0 (chapters/s). Returns per-frame stats of the wall driven through driveWave. */
function jump(n: number, hz: number, from: number, to: number, o: { origin?: number; drag?: { to: number; secs: number; v0: number } } = {}) {
  const w = createWallSim(n); w.th.fill(-HALF_PI * (from - 1)); w.reveal.fill(1)
  const d = createWaveDrive(n), dt = 1 / hz, sp = { x: from, v: 0 }, origin = o.origin ?? 1, dir = Math.sign(to - from)
  driveWave(w, d, { s: from, origin, rest: from, target: NaN, idle: true }, 99, dt) // the drive lives from boot
  let t = 0, rest = from, phase = o.drag ? 'drag' : 'snap', max30 = 0, max10 = 0, maxOver = 0, backPre = 0, targetBack = 0
  const dest = -HALF_PI * (to - 1), prev = Float64Array.from(w.th), prevP = Float64Array.from(d.p), done = new Uint8Array(n)
  for (let k = 0; k < hz * 4; k++) {
    t += dt
    let s: number
    if (phase === 'drag') {
      const g = o.drag!
      s = from + (g.to - from) * Math.min(1, t / g.secs)
      if (t >= g.secs - 1e-9) { phase = 'snap'; sp.x = g.to; sp.v = g.v0 }
    } else if (phase === 'snap') {
      const x0 = sp.x
      springTo(sp, to, SPRING.SCROLL, dt)
      if (!o.drag && Math.abs(to - from) >= 2 && Math.abs(sp.v) > SWEEP.vmax) { sp.v = Math.sign(sp.v) * SWEEP.vmax; sp.x = x0 + sp.v * dt }
      if (Math.abs(sp.x - to) < 5e-4 && Math.abs(sp.v) < 1e-2) { phase = 'idle'; rest = to; sp.x = to }
      s = sp.x
    } else s = to
    driveWave(w, d, { s, origin, rest, target: phase === 'snap' ? to : NaN, idle: phase === 'idle',
      vmax: phase === 'snap' ? SWEEP.vmax : SWEEP.vmaxFree }, 99, dt)
    stepWall(w, dt, 0, t)
    max30 = Math.max(max30, turning(w, 30)); max10 = Math.max(max10, turning(w, 10))
    for (let i = 0; i < n; i++) {
      const fwd = -dir * (w.th[i] - prev[i]) // progress toward `to` this frame (θ falls as the era index rises)
      if (!done[i] && -dir * (w.th[i] - dest) >= -DEG) done[i] = 1 // reached its destination face (or past it)
      else if (!done[i] && fwd < 0) backPre += -fwd
      maxOver = Math.max(maxOver, -dir * (w.th[i] - dest))
      if (phase === 'snap') targetBack = Math.max(targetBack, -dir * (d.p[i] - prevP[i]))
      prev[i] = w.th[i]; prevP[i] = d.p[i]
    }
  }
  return { w, d, max30, max10, overDeg: maxOver / DEG, backPreDeg: backPre / DEG, targetBack, arrived: done.every(x => x === 1) }
}

describe('jumps of two chapters or more (driveWave: speed limit, one sweep, hand-overs)', () => {
  for (const [from, to] of [[1, 4], [4, 1], [2, 4], [3, 1]]) for (const n of [24, 28]) for (const hz of [60, 20]) {
    test(`${from}→${to}, n ${n}, ${hz} Hz: ≤ 40% of slats > 30° off a face at every step, each slat turns monotonically`, () => {
      const r = jump(n, hz, from, to)
      assert.ok(r.max30 <= 0.4 * n, `${r.max30} of ${n} slats > 30° off a face`)
      assert.ok(r.max10 <= (2 / 3) * n, `${r.max10} of ${n} slats > 10° off a face`)
      assert.ok(r.arrived, 'every slat reached the destination era')
      assert.ok(r.backPreDeg < 0.05, `a slat turned back ${r.backPreDeg.toFixed(3)}° before reaching its face`)
      assert.ok(r.overDeg < 5, `settle overshoot ${r.overDeg.toFixed(2)}° past the face (the TURN spring's ζ .75)`)
      for (let i = 0; i < n; i++) assert.ok(r.w.th[i] === -HALF_PI * (to - 1), `slat ${i} rests exactly on the face`)
    })
  }
  test('the old stacked waves (the per-chapter wave alone) fail the same 1→4 jump: the test can tell', () => {
    const n = 24, w = createWallSim(n); w.reveal.fill(1)
    const sp = { x: 1, v: 0 }
    let t = 0, max30 = 0
    for (let k = 0; k < 120; k++) { t += 1 / 60; springTo(sp, 4, SPRING.SCROLL, 1 / 60); setTargets(w, sp.x, 1, 99); stepWall(w, 1 / 60, 0, t); max30 = Math.max(max30, turning(w, 30)) }
    assert.ok(max30 > 0.6 * n, `stacked waves: ${max30} of ${n}`)
  })
  test('a 2-chapter flick (a fast drag past a chapter, then its velocity-seeded snap): the hand-over never turns a target back', () => {
    for (const n of [24, 28]) for (const hz of [60, 20]) {
      const fwd = jump(n, hz, 1, 3, { origin: 0.89, drag: { to: 2.54, secs: 0.1, v0: 15.4 } })
      const back = jump(n, hz, 3, 1, { origin: 0.2, drag: { to: 1.46, secs: 0.1, v0: -15.4 } })
      for (const [name, r] of [['1→3', fwd], ['3→1', back]] as const) {
        assert.ok(r.max30 <= 0.4 * n, `${name} n ${n} ${hz} Hz: ${r.max30} of ${n} slats > 30°`)
        assert.ok(r.max10 <= (2 / 3) * n, `${name} n ${n} ${hz} Hz: ${r.max10} of ${n} slats > 10°`)
        assert.ok(r.targetBack <= 1e-9, `${name}: a target moved back by ${r.targetBack}`)
        assert.ok(r.arrived)
      }
    }
  })
  test('a flick that stops between chapters (?snap=0: no target, no sweep) passes its chapter waves one at a time', () => {
    for (const n of [24, 28]) for (const hz of [60, 20]) {
      const w = createWallSim(n), d = createWaveDrive(n), dt = 1 / hz
      w.th.fill(0); w.reveal.fill(1)
      driveWave(w, d, { s: 1, origin: 0.89, rest: 1, target: NaN, idle: true }, 99, dt)
      let t = 0, m30 = 0, m10 = 0
      for (let k = 0; k < hz * 2; k++) {
        t += dt
        const s = 1 + 1.28 * Math.min(1, t / 0.15), drag = t < 0.15 // 500 px in .15 s at 1440, then released in place
        driveWave(w, d, { s, origin: 0.89, rest: 1, target: NaN, idle: !drag, vmax: SWEEP.vmaxFree }, 99, dt)
        stepWall(w, dt, 0, t)
        m30 = Math.max(m30, turning(w, 30)); m10 = Math.max(m10, turning(w, 10))
      }
      assert.ok(m30 <= 0.4 * n, `n ${n} ${hz} Hz: ${m30} of ${n} slats > 30°`)
      assert.ok(m10 <= (2 / 3) * n, `n ${n} ${hz} Hz: ${m10} of ${n} slats > 10°`)
    }
  })
  test('single steps keep the per-chapter wave: below vmax the targets are exactly waveTarget(s)', () => {
    const n = 24, w = createWallSim(n), d = createWaveDrive(n)
    for (let k = 0, t = 0; k <= 60; k++, t += 1 / 60) {
      const s = 1 + Math.min(1, t / 0.6) // 1.67 chapters/s
      driveWave(w, d, { s, origin: 1, rest: 1, target: 2, idle: false }, 99, 1 / 60)
      for (let i = 0; i < n; i++) assert.equal(d.p[i], waveTarget(s, (i + 0.5) / n, 1, 1))
    }
    const r = jump(24, 60, 1, 2)
    assert.ok(r.max30 <= 8, `a single step peaks at ${r.max30} slats > 30°`)
  })
  test('the wall\'s input moves at most SWEEP.vmax chapters per second, and catches up exactly', () => {
    const n = 24, w = createWallSim(n), d = createWaveDrive(n)
    driveWave(w, d, { s: 1, origin: 1, rest: 1, target: NaN, idle: true }, 99, 1 / 60)
    let prev = d.s
    for (let k = 0; k < 60; k++) {
      driveWave(w, d, { s: 3, origin: 0.5, rest: 1, target: NaN, idle: false }, 99, 1 / 60) // a drag that jumped 2 chapters
      assert.ok(d.s - prev <= SWEEP.vmax / 60 + 1e-12, `step ${d.s - prev}`)
      prev = d.s
    }
    assert.equal(d.s, 3)
  })
  test('an interrupted sweep (a drag grabs the wall mid-jump) blends back to the per-chapter wave in SWEEP.blendS, no jumps', () => {
    const n = 24, w = createWallSim(n), d = createWaveDrive(n), dt = 1 / 60
    w.reveal.fill(1)
    driveWave(w, d, { s: 1, origin: 1, rest: 1, target: NaN, idle: true }, 99, dt)
    let s = 1, maxStep = 0
    const prev = new Float64Array(n)
    for (let k = 0; k < 18; k++) { s += 2 / 60; driveWave(w, d, { s, origin: 1, rest: 1, target: 4, idle: false }, 99, dt) }
    assert.equal(d.dir, 1, 'sweeping')
    prev.set(d.p)
    const frames = Math.ceil(SWEEP.blendS / dt) + 1
    for (let k = 0; k < frames; k++) {
      driveWave(w, d, { s, origin: 0.4, rest: 1, target: NaN, idle: false }, 99, dt) // held still under the finger
      for (let i = 0; i < n; i++) { maxStep = Math.max(maxStep, Math.abs(d.p[i] - prev[i])); prev[i] = d.p[i] }
    }
    assert.equal(d.dir, 0)
    // the sweep had already turned the origin side to VIJAY: those prisms turn back to where the finger holds the stage,
    // spread over the blend (smootherstep), never cut in one frame
    assert.ok(maxStep < 0.5, `largest per-frame target step ${maxStep.toFixed(3)} of a quarter turn`)
    for (let i = 0; i < n; i++) near(d.p[i], waveTarget(s, (i + 0.5) / n, 0.4, 1), 1e-9, `slat ${i} back on the wave`)
  })
})

describe('intro (the barcode flips in)', () => {
  test('before the intro every slat is a quarter turn out (dark face, lit bevels), reveal 0', () => {
    const w = createWallSim(28)
    for (let i = 0; i < 28; i++) { assert.equal(w.th[i], HALF_PI); assert.equal(w.reveal[i], 0) }
    near(introOffset(0.45, 0), HALF_PI)
  })
  test('it flips in from the wrestlers (x .45) outward and is home by INTRO.end', () => {
    const w = createWallSim(28)
    let t = 0, firstHome = -1, lastHome = -1
    const home = new Float64Array(28).fill(-1)
    for (let k = 0; k < 150; k++) {
      t += 1 / 60
      setTargets(w, 0, 1, t); stepWall(w, 1 / 60, 0, t); updateReveal(w, false)
      for (let i = 0; i < 28; i++) if (home[i] < 0 && w.reveal[i] >= 1) home[i] = t
    }
    for (let i = 0; i < 28; i++) { assert.ok(home[i] > 0, `slat ${i} revealed`); near(w.th[i], 0, 2e-3) }
    const centre = Math.round(0.45 * 28 - 0.5)
    firstHome = Math.min(...home); lastHome = Math.max(...home)
    assert.equal(home[centre], firstHome, 'the centre slat is revealed first')
    assert.ok(home[0] > home[centre] && home[27] > home[centre])
    assert.ok(lastHome <= INTRO.end + 0.2, `all revealed by ${lastHome.toFixed(2)} s`)
  })
})

describe('brush and tap ripple (β, BRUSH spring)', () => {
  test('a tap kicks an outward ripple: ≈ 8° peaks arriving 3 slats per 40 ms, then rest', () => {
    const w = atRest(28)
    setTargets(w, 1, 1, 99)
    tapRipple(w, 0, 0.5)
    const peak = new Float64Array(28), at = new Float64Array(28)
    let t = 0
    for (let k = 0; k < 120 * 2; k++) {
      t += 1 / 120
      stepWall(w, 1 / 120, 0, t)
      for (let i = 0; i < 28; i++) if (Math.abs(w.be[i]) > peak[i]) { peak[i] = Math.abs(w.be[i]); at[i] = t }
    }
    const max = Math.max(...peak) / DEG
    assert.ok(max > 6.5 && max <= 8.5, `peak ${max.toFixed(2)}°`)
    assert.ok(w.be[20] === 0 || Math.abs(w.be[20]) < 1e-3)
    // the right side twists right (β > 0) and the wave arrives later further out
    assert.ok(at[27] > at[20] && at[20] > at[16], 'outward arrival order')
    near(at[27] - at[24], 3 / 75, 0.012, 'speed: 3 slats per 40 ms')
    run(w, 2, () => 1, t)
    for (let i = 0; i < 28; i++) assert.equal(w.be[i], 0)
    assert.equal(w.moving, false)
  })
  test('a brisk sweep twists the slats under the pointer a few degrees, never past 14°', () => {
    const w = atRest(28)
    setTargets(w, 1, 1, 99)
    let t = 0, peak = 0
    for (let k = 0; k < 60; k++) {
      t += 1 / 60
      const u = 0.1 + 0.8 * Math.min(1, t / 0.3)
      if (t <= 0.3) addBrush(w, u, 0.8 / 0.3)
      stepWall(w, 1 / 60, 0, t)
      for (let i = 0; i < 28; i++) peak = Math.max(peak, Math.abs(w.be[i]))
    }
    assert.ok(peak / DEG > 2.5 && peak <= BRUSH.maxBeta + 1e-12, `brush peak ${(peak / DEG).toFixed(2)}°`)
    for (let k = 0; k < 600; k++) addBrush(w, 0.5, 40) // absurd torque: clamped
    stepWall(w, 1, 0, t + 1)
    for (let i = 0; i < 28; i++) assert.ok(Math.abs(w.be[i]) <= BRUSH.maxBeta + 1e-12)
  })
})

describe('publish', () => {
  test('turn = 1 − θ/(π/2), omega = θ̇, turnMean, spin', () => {
    const w = atRest(28)
    w.th.fill(-HALF_PI); w.om.fill(2); w.moving = true
    const out = { n: 0, turn: new Float32Array(28), omega: new Float32Array(28), turnMean: 0, spin: 0, moving: false }
    publishWall(w, out)
    near(out.turn[3], 2, 1e-6); near(out.turnMean, 2, 1e-6); near(out.spin, 2, 1e-6); assert.equal(out.moving, true)
  })
  test('seedFromTurn resamples a published wall to another slat count (WebGL → CSS fallback)', () => {
    const turn = new Float32Array(28).map((_, i) => (i < 14 ? 1 : 2))
    const w = createWallSim(16)
    seedFromTurn(w, turn, 28)
    near(w.th[0], 0); near(w.th[15], -HALF_PI); assert.equal(w.reveal[5], 1)
  })
})

describe('backdrop strips', () => {
  test('STRIP springs settle on waveTarget(min(s, 4), x_j, 1, 0)', () => {
    const st = createStrips(24)
    for (const s of [0, 0.5, 1, 2.5, 4, 4.6]) {
      for (let k = 0; k < 240; k++) stepStrips(st, s, 1 / 60)
      for (let j = 0; j < 24; j++) near(st.p[j], waveTarget(Math.min(s, 4), (j + 0.5) / 24, 1, 0), 1e-3, `s ${s} strip ${j}`)
    }
    assert.equal(st.moving, false)
  })
})

describe('reduced motion crossfade', () => {
  test('jumps crossfade in ≈ .3 s (critically damped, no overshoot past the target), half steps blend 50/50', () => {
    const f = createFade(4, 0)
    fadeTarget(f, 3)
    let t = 0, minW0 = 1, t95 = -1
    while (f.moving || t === 0) {
      stepFade(f, 1 / 120, fadeTime(0.3)); t += 1 / 120; minW0 = Math.min(minW0, f.w[0])
      if (t95 < 0 && f.w[3] >= 0.95) t95 = t
      if (t > 3) break
    }
    near(t95, 0.3, 0.02, '95% of the crossfade at')
    assert.ok(t < 0.8, `settled in ${t.toFixed(2)} s`)
    assert.ok(minW0 >= -1e-3, 'no overshoot')
    assert.ok((f.b === 3 && f.mix === 1) || (f.a === 3 && f.mix === 0), `shows VIJAY: ${f.a} ${f.b} ${f.mix}`)
    near(f.mean, 3, 1e-9)
    fadeTarget(f, 0.5); for (let k = 0; k < 120; k++) stepFade(f, 1 / 60, fadeTime(0.3))
    assert.equal(f.a, 0); assert.equal(f.b, 1); near(f.mix, 0.5, 1e-6); near(f.mean, 0.5, 1e-6)
  })
})

// ---- the hero monument (LD1): src/gl/wall/monumentPhysics.ts + glyphs.json ------------------------------------------
describe('monument: glyphs.json (scripts/glyphs.mjs)', () => {
  const J = JSON.parse(readFileSync(new URL('../src/gl/wall/glyphs.json', import.meta.url), 'utf8'))
  test('U R J A with finite commands; R and A carry their counter as a second contour', () => {
    assert.equal(J.word, 'URJA')
    for (const ch of 'URJA') {
      const g = J.glyphs[ch]
      assert.ok(g && g.adv > 0 && g.cmds.length > 4, ch)
      for (const c of g.cmds) { assert.ok('MLQCZ'.includes(c[0]), `${ch} ${c[0]}`); for (const v of c.slice(1)) assert.ok(Number.isFinite(v)) }
      const moves = g.cmds.filter((c: unknown[]) => c[0] === 'M').length
      assert.equal(moves, ch === 'R' || ch === 'A' ? 2 : 1, `${ch} contours`)
    }
    assert.ok(J.capHeight > 0 && J.unitsPerEm > 0)
  })
})

/** Glyph metrics in cap units, bevel included — as monumentGeometry.glyphMetrics() derives them. */
function metrics(): MonumentGlyphs {
  const J = JSON.parse(readFileSync(new URL('../src/gl/wall/glyphs.json', import.meta.url), 'utf8')), C = J.capHeight, bs = SLAB.bevelSize
  const glyphs = [...J.word as string].map(ch => { const g = J.glyphs[ch]; return { adv: g.adv / C, x0: g.bbox[0] / C - bs, x1: g.bbox[2] / C + bs, y0: g.bbox[1] / C - bs } })
  const kern = [...J.word as string].map((ch, i) => (i + 1 < J.word.length ? (J.kerning[ch + J.word[i + 1]] ?? 0) / C : 0))
  return { glyphs, kern }
}
// the hero slots the stage measures at the QA viewports (layout.ts / stage.css)
const HERO = {
  desktop: { W: 1440, H: 900, slot: { x: 701.55, y: 297, w: 382.5, h: 450 }, phone: false, n: 28 },
  phone: { W: 390, H: 844, slot: { x: 74.1, y: 296.65, w: 241.8, h: 284.45 }, phone: true, n: 24 },
} as const

describe('monument: placement reads "UR | JA"', () => {
  const G = metrics()
  for (const lay of ['desktop', 'phone'] as const) test(`${lay}: R and J tuck behind the wall's edges, U and A stay clear of it and inside the screen`, () => {
    const v = HERO[lay], P = placeMonument(G, v), c = P.c, B = P.band, L = lay === 'phone' ? 1 : 0
    assert.ok(c > (lay === 'phone' ? 0.4 : 1.5) && c <= MONUMENT.cMax[L], `cap ${c}`)
    const ink = (i: number) => [P.x[i] + G.glyphs[i].x0 * c, P.x[i] + G.glyphs[i].x1 * c]
    const [u0, u1] = ink(0), [r0, r1] = ink(1), [j0, j1] = ink(2), [a0, a1] = ink(3)
    // the R–J gap is behind the wall: R's right edge and J's left edge are inside the band, by the tuck
    near(r1, -(B - MONUMENT.tuck[L] * c), 1e-9, 'R right edge'); near(j0, B - MONUMENT.tuck[L] * c, 1e-9, 'J left edge')
    assert.ok(r1 > -B && j0 < B)
    // …but only a little of them: most of R and J (and all of U and A) is clear of the wall
    assert.ok(r0 < -B && j1 > B && u1 < -B && a0 > B)
    assert.ok(u1 < r0 + 1e-9 && j1 < a1 && u0 < u1 && a0 < a1, 'reading order')
    // inside the screen margins (hero camera, the letters' plane)
    const cx = v.slot.x + v.slot.w / 2, px = (x: number) => cx + x * P.pxPerU
    assert.ok(px(u0) >= MONUMENT.margin[L] - 1 && px(a1) <= v.W - MONUMENT.margin[L] + 1, `screen ${px(u0)}…${px(a1)}`)
    // wall u of each letter: UR left of the wall (u < 0), JA right of it (u > 1)
    assert.ok(P.u[0] < P.u[1] && P.u[1] < 0 && P.u[2] > 1 && P.u[3] > P.u[2])
  })
})

describe('monument: topple / sink springs', () => {
  const u = placeMonument(metrics(), HERO.desktop).u
  const inp = (s: number, extra: Partial<{ origin: number; tIntro: number; reduced: boolean; reveal: number }> = {}) =>
    ({ s, origin: 1, tIntro: 99, reduced: false, reveal: 1, u, ...extra })
  const settle = (sim: MonumentSim, s: number, secs = 6, extra = {}) => { for (let k = 0; k < secs * 60; k++) stepMonument(sim, inp(s, extra), 1 / 60) }
  const snapshot = (sim: MonumentSim) => [...sim.phi, ...sim.sink]
  test('at s 0 the letters stand on the clay and rest; by s .6 every letter is gone', () => {
    const sim = createMonumentSim()
    settle(sim, 0)
    for (let i = 0; i < LETTERS; i++) { assert.equal(sim.phi[i], 0); assert.equal(sim.sink[i], 0) }
    assert.equal(sim.moving, false); assert.equal(sim.gone, false)
    settle(sim, 0.6)
    assert.equal(sim.gone, true); for (let i = 0; i < LETTERS; i++) assert.equal(sim.sink[i], 1)
    assert.equal(sim.moving, false)
  })
  test('the rest pose is a function of s alone: reached from below or from above, it is the same', () => {
    for (const s of [0.1, 0.2, 0.3, 0.4, 0.5]) {
      const a = createMonumentSim(), b = createMonumentSim()
      settle(a, 0); settle(a, s)
      settle(b, 0); settle(b, 0.8); settle(b, s)
      const A = snapshot(a), Bv = snapshot(b)
      for (let k = 0; k < A.length; k++) near(A[k], Bv[k], 2e-3, `s ${s} #${k}`)
      assert.equal(a.moving, false, `s ${s} settles`)
    }
  })
  test('scrolling back up reverses it exactly, at any speed (no NaN, no letter left behind)', () => {
    for (const secs of [0.15, 0.6, 2]) {
      const sim = createMonumentSim()
      settle(sim, 0)
      const n = Math.round(secs * 60)
      for (let k = 1; k <= n; k++) stepMonument(sim, inp(0.75 * k / n), 1 / 60)
      for (let k = 1; k <= n; k++) stepMonument(sim, inp(0.75 * (1 - k / n)), 1 / 60)
      settle(sim, 0)
      for (let i = 0; i < LETTERS; i++) { assert.equal(sim.phi[i], 0, `φ ${secs}`); assert.equal(sim.sink[i], 0, `σ ${secs}`) }
      for (const v of snapshot(sim)) assert.ok(Number.isFinite(v))
    }
  })
  test('the letters fall in turn, from the wave origin outward (scroll: the right edge → J first, U last)', () => {
    const sim = createMonumentSim()
    settle(sim, 0); settle(sim, 0.2)
    assert.ok(sim.phi[2] > sim.phi[3] && sim.phi[3] >= sim.phi[1] && sim.phi[1] >= sim.phi[0], `${[...sim.phi]}`)
  })
  test('a brisk scroll slams them into the clay (dust); a slow one lays them down', () => {
    const fast = createMonumentSim(), slow = createMonumentSim()
    settle(fast, 0); settle(slow, 0)
    let fastHit = 0, slowHit = 0
    for (let k = 1; k <= 18; k++) { stepMonument(fast, inp(0.65 * k / 18), 1 / 60); for (const v of fast.impact) fastHit = Math.max(fastHit, v) }
    for (let k = 1; k <= 900; k++) { stepMonument(slow, inp(0.65 * k / 900), 1 / 60); for (const v of slow.impact) slowHit = Math.max(slowHit, v) }
    assert.ok(fastHit > DUST_MIN, `fast impact ${fastHit}`)
    assert.ok(fastHit > slowHit, `slow impact ${slowHit}`)
  })
  test('intro: under the clay before the flip-in, risen once it is done', () => {
    const sim = createMonumentSim()
    settle(sim, 0, 2, { tIntro: 0 })
    for (let i = 0; i < LETTERS; i++) assert.equal(sim.sink[i], 1)
    let emerged = 0
    for (let k = 0; k < 240; k++) { stepMonument(sim, inp(0, { tIntro: k / 60 }), 1 / 60); for (const e of sim.emerged) emerged += e }
    settle(sim, 0, 2, { tIntro: 4 })
    for (let i = 0; i < LETTERS; i++) assert.equal(sim.sink[i], 0)
    assert.equal(emerged, LETTERS, 'each letter breaks the surface once')
  })
  test('reduced motion: no topple, no rise — a damped fade over s 0 → .5', () => {
    const sim = createMonumentSim()
    settle(sim, 0, 3, { reduced: true })
    for (let i = 0; i < LETTERS; i++) { assert.equal(sim.alpha[i], 1); assert.equal(sim.phi[i], 0); assert.equal(sim.sink[i], 0) }
    stepMonument(sim, inp(0.5, { reduced: true }), 1 / 60)
    assert.ok(sim.alpha[0] > 0.5, 'damped, not cut') // one frame later it has barely started
    settle(sim, 0.25, 3, { reduced: true }); near(sim.alpha[0], 0.5, 1e-3)
    settle(sim, 0.5, 3, { reduced: true })
    assert.equal(sim.alpha[0], 0); assert.equal(sim.gone, true)
    for (let i = 0; i < LETTERS; i++) assert.equal(sim.phi[i], 0)
  })
  test('reduced motion switched live: no flash of a buried letter, no letter seen sinking afterwards', () => {
    const sim = createMonumentSim()
    settle(sim, 0); settle(sim, 2) // gone (under the clay) at VIRASAT
    stepMonument(sim, inp(2, { reduced: true }), 1 / 60)
    for (let i = 0; i < LETTERS; i++) assert.equal(sim.alpha[i], 0, 'starts faded out')
    stepMonument(sim, inp(2), 1 / 60)
    for (let i = 0; i < LETTERS; i++) assert.equal(sim.sink[i], 1, 'back to full motion: still gone')
    assert.equal(sim.gone, true)
  })
})
