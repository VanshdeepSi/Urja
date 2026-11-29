// M1's tests: the journey FSM (DESIGN.md §5.1–5.2, §7 M1 acceptance). Run: npm test
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { snapTarget, snapTargetFor, wheelRetarget, isNotch, project, JOURNEY, flickTarget, dragDelta, rubberBand,
  rubberSlope, releaseVelocity, lockAxis, stepFrom, idleDecision, springAtRestPx, copyPhase, stagger, charSource,
  charAngle, charShown, charU } from '../src/journey/fsm.ts'
import { springTo } from '../src/core/math.ts'
import { SPRING } from '../src/core/motion.ts'
import { waveTarget } from '../src/core/wave.ts'

const near = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b} (±${eps})`)

describe('snapTarget (§7 acceptance)', () => {
  test('the six specified cases', () => {
    assert.equal(snapTarget(1.2, 1), 1)
    assert.equal(snapTarget(1.3, 1), 2)
    assert.equal(snapTarget(1.7, 2), 1)
    assert.equal(snapTarget(4.3, 4), 5)
    assert.equal(snapTarget(4.7, 5), 4)
    assert.equal(snapTarget(5.4, 5), 5.4)
  })
  test('at rest it stays; the threshold is .25 of a chapter either way', () => {
    for (const r of [0, 1, 2, 3, 4, 5]) assert.equal(snapTarget(r, r), r)
    assert.equal(snapTarget(2.25, 2), 2)
    assert.equal(snapTarget(2.2501, 2), 3)
    assert.equal(snapTarget(1.75, 2), 2)
    assert.equal(snapTarget(1.7499, 2), 1)
  })
  test('a long scroll past several chapters lands on the next integer beyond the one behind', () => {
    assert.equal(snapTarget(3.4, 1), 4)
    assert.equal(snapTarget(3.1, 1), 3)
    assert.equal(snapTarget(.6, 3), 0)
  })
  test('always an integer in [0, 5] below 5', () => {
    for (let s = 0; s < 5; s += .013) for (const r of [0, 1, 2, 3, 4, 5]) {
      const t = snapTarget(s, r)
      assert.ok(Number.isInteger(t) && t >= 0 && t <= 5, `s ${s} rest ${r} → ${t}`)
    }
  })
})

describe('wheel gestures (J1): one notch commits one chapter, trackpads keep .25', () => {
  const notch = JOURNEY.commit.notch, scroll = JOURNEY.commit.scroll
  test('discrete (mouse-wheel) gestures commit at .04 in the wheel\'s direction', () => {
    assert.equal(snapTargetFor(1.1, 1, notch), 2)
    assert.equal(snapTargetFor(.93, 1, notch), 0)
    assert.equal(snapTargetFor(2.07, 1, notch), 3)
    assert.equal(snapTargetFor(2.03, 1, notch), 2) // a burst landing just past a chapter stays on it
    assert.equal(snapTargetFor(1.03, 1, notch), 1)
    assert.equal(snapTargetFor(4.1, 4, notch), 5)
    assert.equal(snapTargetFor(5.2, 4, notch), 5.2) // below the stage nothing snaps
  })
  test('continuous gestures (trackpad, touch, scrollbar, keys) keep the DESIGN contract', () => {
    assert.equal(snapTargetFor(1.1, 1, scroll), 1)
    for (const [s, r] of [[1.2, 1], [1.3, 1], [1.7, 2], [4.3, 4], [4.7, 5], [5.4, 5], [3.4, 1], [.6, 3]])
      assert.equal(snapTargetFor(s, r, scroll), snapTarget(s, r))
  })
  test('one notch is a tenth of a chapter (100 px × .9 over U 900), safely past the notch commit', () => {
    assert.ok(100 * .9 / 900 > notch * 2)
    assert.ok(100 * .9 / 900 < scroll) // which is why a notch used to be undone by the .25 snap
  })
  test('mouse notches vs trackpad deltas', () => {
    assert.ok(isNotch(100, 0) && isNotch(-53, 0) && isNotch(-120, 0))
    assert.ok(isNotch(3, 1) && isNotch(1, 2)) // Firefox lines, pages
    assert.ok(!isNotch(5, 0) && !isNotch(-12, 0) && !isNotch(49, 0))
  })
  test('touch / native landing projection: .3 s ahead at the current speed', () => {
    near(project(1.4, 1000, 717), 1.4 + 300 / 717)
    near(project(2, -900, 900), 1.7)
    near(project(2, 0, 0), 2)
  })
})

describe('a wheel gesture during a snap (J2): retarget, never brake', () => {
  test('in the snap\'s direction it goes on one chapter past the target', () => {
    assert.equal(wheelRetarget(1.3, 2, 1), 3)
    assert.equal(wheelRetarget(1.97, 2, 1), 3)
    assert.equal(wheelRetarget(2.4, 4, 1), 5)
    assert.equal(wheelRetarget(3.6, 3, -1), 2)
  })
  test('against it, back to the chapter behind the current position', () => {
    assert.equal(wheelRetarget(1.3, 2, -1), 1)
    assert.equal(wheelRetarget(1.9, 2, -1), 1)
    assert.equal(wheelRetarget(2.5, 3, -1), 2)
    assert.equal(wheelRetarget(3.4, 3, 1), 4)
    assert.equal(wheelRetarget(1.5, 1, 1), 2)
  })
  test('at (or springing about) its target it steps from there; clamped to [0, 5]', () => {
    assert.equal(wheelRetarget(2, 2, 1), 3)
    assert.equal(wheelRetarget(2, 2, -1), 1)
    assert.equal(wheelRetarget(2.0003, 2, 1), 3) // a hair past, coming back
    assert.equal(wheelRetarget(1.9997, 2, -1), 1)
    assert.equal(wheelRetarget(.2, 0, -1), 0)
    assert.equal(wheelRetarget(4.8, 5, 1), 5)
  })
})

// The hand-off as a frame-level model of the app: Lenis's wheel glide (lerp .085 → damp λ 5.1/s toward targetScroll),
// the FSM's velocity estimate (EMA ½ of Δy/dt), the 120 ms quiet rule and the SCROLL spring, at 60 Hz.
describe('glide → snap hand-off (J2 model, 60 Hz)', () => {
  const U = 900, dt = 1 / 60, LAMBDA = .085 * 60
  /** Wheel notches (each ±100 px × .9) at times t (s) from rest `rest`: [t, ±1]. Returns per-frame y, the rest and when. */
  const run = (rest: number, notches: [number, 1 | -1][]) => {
    let y = rest * U, glideTo = y, gliding = false, vPx = 0, prevY = y, lastIn = -1e9, gestT = -1e9, sum = 0
    let mode: 'idle' | 'scrolling' | 'snapping' = 'idle', target = rest, applied = false
    const sp = { x: y, v: 0 }, ys: number[] = [y]
    const pending = [...notches]
    for (let f = 1; f < 60 * 6; f++) {
      const t = f * dt
      while (pending.length && pending[0][0] <= t) { // the wheel hook, before the frame
        const [te, dir] = pending.shift()!
        if (te - gestT >= JOURNEY.quietS) { sum = 0; applied = false } // a new gesture
        gestT = te; lastIn = te; sum += 90 * dir
        if (mode === 'snapping') {
          if (!applied && Math.abs(sum) > JOURNEY.commit.notch * U) { applied = true; target = wheelRetarget(sp.x / U, target, dir) }
        } else { glideTo += 90 * dir; gliding = true; mode = 'scrolling' }
      }
      if (gliding) { y = glideTo + (y - glideTo) * Math.exp(-LAMBDA * dt); if (Math.abs(glideTo - y) < .5) { y = glideTo; gliding = false } }
      vPx += ((y - prevY) / dt - vPx) * .5; prevY = y
      if (mode === 'scrolling' && t - lastIn >= JOURNEY.quietS) {
        target = snapTargetFor(glideTo / U, rest, JOURNEY.commit.notch); sp.x = y; sp.v = vPx; gliding = false; mode = 'snapping'
      }
      if (mode === 'snapping') {
        springTo(sp, target * U, SPRING.SCROLL, dt); y = sp.x; prevY = y
        if (springAtRestPx(target * U - sp.x, sp.v)) { y = target * U; ys.push(y); return { ys, rest: target, t } }
      }
      ys.push(y)
    }
    return { ys, rest: -1, t: Infinity }
  }
  const stalls = (ys: number[], yRest: number, from: number) => {
    let run = 0, worst = 0
    for (let i = from + 1; i < ys.length; i++) {
      const still = Math.abs(ys[i] - ys[i - 1]) < 1 && Math.abs(ys[i] - yRest) > 20
      run = still ? run + 1 : 0; worst = Math.max(worst, run)
    }
    return worst
  }
  test('one notch: AADI → VIRASAT without a stop, at rest within 1.8 s', () => {
    const r = run(1, [[0, 1]])
    assert.equal(r.rest, 2)
    assert.ok(r.t < 1.8, `rest at ${r.t.toFixed(2)} s`)
    assert.equal(stalls(r.ys, 1800, 1), 0)
  })
  test('three quick notches are one gesture: one chapter, no stall', () => {
    const r = run(1, [[0, 1], [.016, 1], [.032, 1]])
    assert.equal(r.rest, 2)
    assert.ok(r.t < 1.8)
    assert.equal(stalls(r.ys, 1800, 3), 0)
  })
  test('a notch 250 ms into the snap goes on to UDAAN and never brakes it', () => {
    const r = run(1, [[0, 1], [.25, 1]])
    assert.equal(r.rest, 3)
    // per-frame speed never falls below half the previous frame's before the final approach (last 40% of the way)
    const yRest = 2700
    for (let i = 2; i < r.ys.length; i++) {
      const a = Math.abs(r.ys[i - 1] - r.ys[i - 2]), b = Math.abs(r.ys[i] - r.ys[i - 1])
      if (Math.abs(yRest - r.ys[i]) < .4 * 1800 || a < 2) continue
      assert.ok(b >= .5 * a, `frame ${i}: ${a.toFixed(1)} → ${b.toFixed(1)} px`)
    }
  })
  test('a notch against a running snap turns it back to where it came from, without a stop', () => {
    const r = run(1, [[0, 1], [.3, -1]])
    assert.equal(r.rest, 1)
    assert.equal(stalls(r.ys, 900, 1), 0)
  })
  test('notch by notch (each after the snap has started) is a chapter each', () => {
    assert.equal(run(1, [[0, 1], [.2, 1], [.4, 1]]).rest, 4)
    assert.equal(run(3, [[0, -1], [.2, -1]]).rest, 1)
  })
})

describe('flickTarget (§7 acceptance)', () => {
  test('the three specified cases', () => {
    assert.equal(flickTarget(2.1, 2, 3, 1500), 3)
    assert.equal(flickTarget(2.1, 2, 9, 3000), 4)
    assert.equal(flickTarget(2.4, 2, .1, 100), 2)
  })
  test('at most one chapter from rest, two above 2500 px/s, always inside [0, 4]', () => {
    assert.equal(flickTarget(2.9, 2, 30, 2400), 3)
    assert.equal(flickTarget(2.9, 2, 30, 2600), 4)
    assert.equal(flickTarget(1.1, 1, -30, -2600), 0)
    assert.equal(flickTarget(4.3, 4, 20, 2600), 4)
    assert.equal(flickTarget(.2, 0, -20, -2600), 0)
  })
  test('the desktop drive drag (300 px in 250 ms over a 459 px wall) goes to the next chapter; 60 px springs back', () => {
    const w = 459, vPx = -300 / .25, s = 2 + dragDelta(-300, w), vS = -vPx / (.85 * w)
    assert.equal(flickTarget(s, 2, vS, vPx), 3)
    const vPx2 = -60 / .25, s2 = 2 + dragDelta(-50, w), vS2 = -vPx2 / (.85 * w)
    assert.equal(flickTarget(s2, 2, vS2, vPx2), 2)
  })
  test('the phone drive swipe (270 px in 200 ms over 390 px) goes exactly one chapter on', () => {
    const w = 390, vPx = -270 / .2
    for (const r of [0, 1, 2, 3]) assert.equal(flickTarget(r + dragDelta(-243, w), r, -vPx / (.85 * w), vPx), r + 1)
  })
})

describe('drag mapping and rubber band (§5.2)', () => {
  test('Δs = −Δx / (.85·dragW)', () => {
    near(dragDelta(-.85 * 400, 400), 1)
    near(dragDelta(85, 100), -1)
  })
  test('inside [0, 4] the drag is exact and the overshoot is 0', () => {
    const o = { s: 0, over: 0 }
    for (const s of [0, .3, 2, 3.99, 4]) { rubberBand(s, o); near(o.s, s); near(o.over, 0) }
  })
  test('the overshoot is bounded by .5, odd, monotonic and continuous at the ends', () => {
    const o = { s: 0, over: 0 }
    let prev = -Infinity
    for (let s = -6; s <= 10; s += .01) {
      rubberBand(s, o)
      assert.ok(Math.abs(o.over) < .5, `s ${s} over ${o.over}`)
      const total = o.s + o.over
      assert.ok(total >= prev - 1e-12, `monotonic at ${s}`)
      prev = total
    }
    rubberBand(4.0001, o); near(o.s + o.over, 4.0001, 1e-6)
    rubberBand(-.0001, o); near(o.s + o.over, -.0001, 1e-6)
    rubberBand(4.7, o); const a = o.over; rubberBand(-.7, o); near(a, -o.over)
    near(rubberSlope(0), 1); assert.ok(rubberSlope(1) < rubberSlope(.2))
  })
})

describe('release velocity (100 ms window)', () => {
  const ts = new Float64Array(16), xs = new Float64Array(16)
  const fill = (pts: [number, number][]) => { pts.forEach(([t, x], i) => { ts[i % 16] = t; xs[i % 16] = x }); return pts.length }
  test('uniform motion reads its speed', () => {
    const n = fill(Array.from({ length: 12 }, (_, i) => [i * 20.8, 1000 - 25 * i] as [number, number]))
    near(releaseVelocity(ts, xs, n, n % 16, 11 * 20.8 + 5), -25 / 20.8 * 1000, 1e-6)
  })
  test('a hold before release reads 0, and a single sample reads 0', () => {
    const n = fill([[0, 0], [16, 10], [32, 20]])
    assert.equal(releaseVelocity(ts, xs, n, n, 32 + 150), 0)
    const m = fill([[500, 3]])
    assert.equal(releaseVelocity(ts, xs, m, m, 510), 0)
  })
  test('only the last 100 ms count (a fast start then a slow finish reads slow)', () => {
    const pts: [number, number][] = []
    for (let i = 0; i < 6; i++) pts.push([i * 16, i * 40])
    for (let i = 1; i <= 8; i++) pts.push([80 + i * 16, 200 + i * 2])
    const n = fill(pts)
    const v = releaseVelocity(ts, xs, n, n % 16, 80 + 8 * 16)
    assert.ok(Math.abs(v - 125) < 1, `v ${v}`)
  })
})

describe('lock, steps, idle decision', () => {
  test('8 px horizontal lock: ±28° for mouse, the dominant axis for touch', () => {
    assert.equal(lockAxis(5, 0, false), 'wait')
    assert.equal(lockAxis(-9, 2, false), 'drag')
    assert.equal(lockAxis(8, 5, false), 'reject') // 32°
    assert.equal(lockAxis(8, 5, true), 'drag')
    assert.equal(lockAxis(3, 9, true), 'reject')
  })
  test('steps accumulate from the in-flight target and clamp', () => {
    assert.equal(stepFrom(2, 2, null, 1, 0, 5), 3)
    assert.equal(stepFrom(2.4, 2, 3, 1, 0, 5), 4)
    assert.equal(stepFrom(2.4, 2, 3, -1, 0, 5), 2)
    assert.equal(stepFrom(1.6, 1, null, 1, 0, 5), 2)
    assert.equal(stepFrom(1.6, 1, null, -1, 0, 5), 1)
    assert.equal(stepFrom(4, 4, null, 1, 1, 4), 4)
    assert.equal(stepFrom(0, 0, null, -1, 0, 5), 0)
  })
  test('scrolling → snap after 120 ms of quiet at any speed; nothing snaps while held or during an anchor travel', () => {
    const base = { quiet: 1, vFrame: 0, held: false, programmatic: false, snap: true }
    assert.equal(idleDecision({ ...base, quiet: .1 }), 'scrolling')
    assert.equal(idleDecision({ ...base, quiet: .119 }), 'scrolling')
    assert.equal(idleDecision({ ...base, quiet: .12 }), 'snap')
    // the glide's speed no longer holds the snap back: the spring takes it over (J2)
    assert.equal(idleDecision({ ...base, vFrame: .5 }), 'snap')
    assert.equal(idleDecision({ ...base, vFrame: 15 }), 'snap')
    assert.equal(idleDecision({ ...base, held: true }), 'inertia')
    assert.equal(idleDecision({ ...base, programmatic: true }), 'inertia')
    assert.equal(idleDecision({ ...base, vFrame: .3 }), 'snap')
    // without snapping (reduced motion, ?snap=0, below the stage) the scroll runs out, then rests
    assert.equal(idleDecision({ ...base, snap: false, vFrame: .3 }), 'inertia')
    assert.equal(idleDecision({ ...base, snap: false }), 'stop')
  })
})

describe('the snap spring (SCROLL: ω 8, ζ 1, ≤ 1/60 s substeps)', () => {
  test('from rest it lands on the target without overshoot, within 1.3 s, and stops by the rest rule', () => {
    const s = { x: 1530, v: 0 }, target = 1800
    let t = 0, max = -Infinity
    while (!springAtRestPx(target - s.x, s.v) && t < 3) { springTo(s, target, SPRING.SCROLL, 1 / 60); t += 1 / 60; max = Math.max(max, s.x) }
    assert.ok(t < 1.3, `took ${t}`)
    assert.ok(max <= target + .5, `overshot to ${max}`)
  })
  test('velocity-seeded: a flick keeps its speed on the first frame (no jump)', () => {
    const s = { x: 2000, v: 1200 }
    springTo(s, 2700, SPRING.SCROLL, 1 / 60)
    assert.ok(s.v > 1200, 'the spring accelerates from the release speed, it does not restart from 0')
    assert.ok(s.x > 2000 + 1200 / 60 * .9)
  })
  test('the same at 30, 60 and 144 Hz (frame-rate independent within a pixel)', () => {
    const run = (hz: number) => { const s = { x: 0, v: 0 }; for (let t = 0; t < .5; t += 1 / hz) springTo(s, 900, SPRING.SCROLL, 1 / hz); return s.x }
    const a = run(30), b = run(60), c = run(144)
    assert.ok(Math.abs(a - b) < 12 && Math.abs(b - c) < 12, `${a} ${b} ${c}`)
  })
})

describe('exclusive copy windows (§7 M1)', () => {
  test('out over [0, .42], in over [.58, 1]: the two chapters are never both visible', () => {
    for (let tm = 1; tm <= 2; tm += .005) {
      const out = copyPhase(1, tm - 1), inn = copyPhase(tm - 1, 0)
      const shownOut = out < 1, shownIn = inn > -1
      assert.ok(!(shownOut && shownIn), `tm ${tm}: out ${out}, in ${inn}`)
    }
  })
  test('a settled chapter ignores the wall spring overshoot (≤ .05) and is fully in at its rest', () => {
    assert.equal(copyPhase(1, 0), 0)
    assert.equal(copyPhase(1, .04), 0)
    assert.equal(copyPhase(.96, 0), 0)
    assert.equal(copyPhase(1, .42), 1)
    assert.equal(copyPhase(.58, 0), -1)
  })
  test('stagger keeps every item inside its window and in order', () => {
    for (let p = 0; p <= 1; p += .05) {
      let prev = 2
      for (let i = 0; i < 9; i++) { const v = stagger(p, i, 9); assert.ok(v >= 0 && v <= 1 && v <= prev + 1e-12); prev = v }
    }
    assert.equal(stagger(1, 8, 9), 1); assert.equal(stagger(0, 0, 9), 0)
  })
})

describe('letter flips (§7 M1 flip.ts)', () => {
  test('AADI arrives on the backdrop strips, then leaves on the wall\'s own turn; other eras read turn', () => {
    near(charSource(1, .3, 1), .3)          // s 0–1: the URJA → 1952 strips
    near(charSource(1, 1, 1), 1)            // pinned on AADI: continuous hand-off
    near(charSource(1, 1, 1.4), 1.4)        // s 1–2: the wall's turn
    near(charSource(1, 1.6, 1.2), 1.2)      // a left-origin drag: the strips (always origin right) lead, the wall rules
    near(charSource(1, 0, .2), 0)           // the intro's turn < 1 on the cover never leaks into AADI
    near(charSource(3, 2.9, 2.4), 2.4)
  })
  test('rotateY = clamp(180°·t, ±90°), shown only while |t| < .5', () => {
    near(charAngle(.25), 45); near(charAngle(-.1), -18); assert.equal(charAngle(.7), 90); assert.equal(charAngle(-3), -90)
    assert.ok(charShown(0) && charShown(.49) && charShown(-.49))
    assert.ok(!charShown(.5) && !charShown(-.5) && !charShown(1))
  })
  test('a letter reads the prism at its x-centre over the shared reference width', () => {
    const u = charU([0, 50, 100], [50, 50, 40], 200, new Float32Array(3))
    near(u[0], .125, 1e-6); near(u[1], .375, 1e-6); near(u[2], .6, 1e-6)
    charU([0], [0], 0, u.subarray(0, 1)); assert.ok(u[0] > 0 && u[0] < 1)
  })

  // The four titles as laid out at 1440 × 900 (Barlow Condensed 800, fitted): [left, width] per char, px.
  const W: [number, number][][] = [
    [[0, 56], [56, 56], [111, 53], [164, 25]],                                         // AADI
    [[0, 55], [55, 25], [81, 53], [133, 56], [189, 50], [239, 56], [294, 53]],        // VIRASAT
    [[0, 53], [53, 53], [105, 56], [161, 56], [216, 57]],                              // UDAAN
    [[0, 55], [55, 25], [81, 51], [131, 56], [187, 54]],                               // VIJAY
  ]
  const ref = Math.max(...W.map(w => w[w.length - 1][0] + w[w.length - 1][1]))
  const U = W.map(w => charU(w.map(c => c[0]), w.map(c => c[1]), ref, new Float32Array(w.length)))
  /** Worst horizontal overlap (px) between shown letters of the outgoing and incoming eras, projected by cos(rotateY). */
  const worstOverlap = (us: Float32Array[], origins: number[]) => {
    let worst = 0
    for (const o of origins) for (let k = 1; k <= 3; k++) for (let s = k; s <= k + 1 + 1e-9; s += .005) {
      const box: number[][] = []
      for (const e of [k, k + 1]) W[e - 1].forEach(([l, w], j) => {
        const t = charSource(e, waveTarget(s, us[e - 1][j], 1, 0), waveTarget(s, us[e - 1][j], o, 1)) - e
        if (!charShown(t)) return
        const c = l + w / 2, h = (w / 2) * Math.abs(Math.cos(charAngle(t) * Math.PI / 180))
        box.push([e, c - h, c + h])
      })
      for (const a of box) for (const b of box) if (a[0] < b[0]) worst = Math.max(worst, Math.min(a[2], b[2]) - Math.max(a[1], b[1]))
    }
    return worst
  }
  test('scroll, keys and rail (wave from the right edge): no two eras\' letters ever overlap', () => {
    assert.equal(worstOverlap(U, [1]), 0)
  })
  test('drags from anywhere on the wall: only half-turned letters can meet at the front, by a sliver', () => {
    const w = worstOverlap(U, [0, .043, .2, .34, .5, .66, .8, .956, 1])
    assert.ok(w <= 9, `worst overlap ${w.toFixed(1)} px`)
    // per-word (j + .5)/len stacks whole letters (AADI's first 'A' and VIRASAT's 'V' read different prisms)
    const perWord = W.map(w => new Float32Array(w.length).map((_, j) => (j + .5) / w.length))
    assert.ok(worstOverlap(perWord, [.043, .34, .5]) > 20)
  })
})
