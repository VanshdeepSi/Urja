// M4 (Line, labels, Throw) — pure-module tests (shapes, arc tunables, ballistics, the lane). Home: tests/m4.test.ts.
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { buildRows, channelSizes, labelAnchors, staticCam, makeCam, projectPx, parabolaY, arcGeom, pitchDims, arcParams, setArcOverride, arcTune, ARC_FIXED, chalkPolylines } from '../src/gl/marking/shapes.ts'
import { releaseSpeed, releaseAngle, range, flightTime, flickAlong, flickAngle, makeThrow, stepThrow, launch, resetThrow, chargeToAlong, chooseLane, makeLaneView } from '../src/gl/marking/ballistics.ts'
import { LINE } from '../src/core/scene.ts'

const near = (a: number, b: number, eps: number, msg = '') => assert.ok(Math.abs(a - b) <= eps, `${msg} ${a} ≉ ${b} (±${eps})`)

describe('shapes: the rows texture', () => {
  for (const S of [512, 768, 1024]) for (const lay of ['desktop', 'phone'] as const) {
    test(`S ${S} ${lay}: finite, every row drawn, channels add up`, () => {
      const r = buildRows(S, lay, lay === 'phone' ? 24 : 28), { nA, nC, nB } = channelSizes(S)
      assert.equal(nA + nC + nB, S)
      assert.equal(r.data.length, S * 4 * 4)
      for (const v of r.data) assert.ok(Number.isFinite(v))
      for (let row = 0; row < 4; row++) {
        let vis = 0
        for (let i = 0; i < S; i++) vis += r.data[(row * S + i) * 4 + 3] > 0 ? 1 : 0
        assert.ok(vis > S * 0.7, `row ${row} has ${vis} visible samples`)
      }
    })
  }
  test('w is 0 (pen-up), 1 (chalk) or 2 (glow); glow only on the arc row', () => {
    const S = 768, r = buildRows(S, 'desktop', 28)
    for (let row = 0; row < 4; row++) for (let i = 0; i < S; i++) {
      const w = r.data[(row * S + i) * 4 + 3]
      assert.ok(w === 0 || w === 1 || w === 2)
      if (w === 2) assert.equal(row, 3)
    }
  })
  test('row 0 is the akhara circle r 1.6 [1.45] around (0, 0, .9)', () => {
    for (const [lay, rad] of [['desktop', 1.6], ['phone', 1.45]] as const) {
      const S = 512, r = buildRows(S, lay, 28)
      for (let i = 0; i < S; i++) {
        const o = i * 4
        if (r.data[o + 3] !== 1) continue
        near(Math.hypot(r.data[o], r.data[o + 2] - 0.9), rad, 1e-3, 'radius')
        assert.equal(r.data[o + 1], 0)
      }
    }
  })
  test('row 1 holds the court: sidelines ±1.8, end lines ±2.34, a midline at z 0', () => {
    const S = 1024, r = buildRows(S, 'desktop', 28)
    let midline = 0
    for (let i = 0; i < S; i++) {
      const o = (S + i) * 4
      if (r.data[o + 3] !== 1) continue
      assert.ok(Math.abs(r.data[o]) <= 1.8 + 1e-6 && Math.abs(r.data[o + 2]) <= 2.34 + 1e-6)
      if (Math.abs(r.data[o + 2]) < 1e-6 && Math.abs(r.data[o]) < 1.7) midline++
    }
    assert.ok(midline > 10, 'midline samples')
  })
  test('row 2 holds the pitch with 22 yards between the stumps and stumps standing .284 u', () => {
    const d = pitchDims('desktop')
    near(2 * d.bowlX / 0.2, 20.12, 1e-6, '22 yards in metres')
    const S = 1024, r = buildRows(S, 'desktop', 28)
    let tall = 0
    for (let i = 0; i < S; i++) { const o = (2 * S + i) * 4; if (r.data[o + 3] === 1 && Math.abs(r.data[o + 1] - 0.284) < 1e-6) tall++ }
    assert.equal(tall, 6, 'six stump tops')
  })
  test('row 3: the arc leaves P0 and lands at P1 = P0 + D(−cos az, 0, −sin az), then rings it', () => {
    const g = arcGeom('desktop', 28)
    near(g.P0[0], 0.255, 1e-9); near(g.P0[1], 1.68, 1e-9)
    near(parabolaY(0, g.P0[1], g.D, g.tanA), g.P0[1], 1e-12)
    near(parabolaY(g.D, g.P0[1], g.D, g.tanA), 0, 1e-9)
    near(Math.hypot(g.P1[0] - g.P0[0], g.P1[2] - g.P0[2]), arcParams('desktop').D, 1e-9)
    const S = 512, r = buildRows(S, 'desktop', 28), o = (3 * S + 1) * 4
    near(r.data[o], g.P0[0], 1e-6); near(r.data[o + 1], g.P0[1], 1e-6)
  })
  test('label anchors are finite for both layouts', () => {
    for (const l of ['desktop', 'phone'] as const) for (const a of labelAnchors(l, 24)) for (const v of a) assert.ok(Number.isFinite(v))
  })
})

describe('shapes: the static camera matches §4.4', () => {
  test('the wall fills its slot (lens shift + fit)', () => {
    const cam = makeCam(), o = [0, 0, 0], W = 1440, H = 900, s = { x: 692, y: 108, w: 459, h: 540 }
    staticCam(cam, 0, 0, 1, 34, s.x + s.w / 2, s.y + s.h / 2, s.h, W, H)
    projectPx(cam.viewProj, -1.275, 3, 0, W, H, o); near(o[0], s.x, 1.5); near(o[1], s.y, 1.5)
    projectPx(cam.viewProj, 1.275, 0, 0, W, H, o); near(o[0], s.x + s.w, 1.5); near(o[1], s.y + s.h, 1.5)
  })
  test('desktop VIJAY: the arc leaves the tip 45–58° up-left', () => {
    const cam = makeCam(), q = [0, 0, 0], a = [0, 0, 0], W = 1440, H = 900, s = { x: 692, y: 108, w: 459, h: 540 }
    staticCam(cam, 7, 3, 1, 34, s.x + s.w / 2, s.y + s.h / 2, s.h, W, H)
    const g = arcGeom('desktop', 28)
    const pt = (x: number, out: number[]) => projectPx(cam.viewProj, g.P0[0] + g.dirX * x, parabolaY(x, g.P0[1], g.D, g.tanA), g.P0[2] + g.dirZ * x, W, H, out)
    pt(0.05, q); pt(0.6, a)
    const deg = Math.atan2(q[1] - a[1], q[0] - a[0]) * 180 / Math.PI
    assert.ok(deg >= 45 && deg <= 58, `launch ${deg}°`)
  })
})

describe('ballistics (§4.7)', () => {
  test('release mapping', () => {
    near(releaseSpeed(0), 12, 1e-12); near(releaseSpeed(400), 12, 1e-12); near(releaseSpeed(2800), 30.8, 1e-12)
    near(releaseAngle(48), 36, 1e-12); near(releaseAngle(0), 16, 1e-12); near(releaseAngle(140), 56, 1e-12)
    near(flickAngle(-100, -100), 45, 1e-9); assert.ok(flickAlong(-1, -1) > 0 && flickAlong(1, 1) < 0)
  })
  test('range: about 88 m at best at 36°, monotone in v', () => {
    near(range(30.8, 36), 87.78, 0.01)
    let prev = 0
    for (let v = 12; v <= 30.8; v += 0.4) { const r = range(v, 36); assert.ok(r > prev); prev = r }
  })
  test('the QA flick (−220, −200 px in 120 ms) throws ≈ 80 m in < 2 s of visual flight', () => {
    const vx = -220 / 0.12, vy = -200 / 0.12
    const v = releaseSpeed(flickAlong(vx, vy)), a = releaseAngle(flickAngle(vx, vy))
    const R = range(v, a)
    assert.ok(R > 75 && R < 85, `R ${R}`)
    assert.ok(flightTime(v, a) * 0.55 < 2.2)
  })
  test('the keyboard: a full 1.1 s charge reaches the top speed', () => near(releaseSpeed(chargeToAlong(1)), 30.8, 1e-9))
})

describe('the throw simulation', () => {
  const ctx = { armed: true, reduced: false, layout: 'desktop' as const, p0: [0.255, 1.68, 0.0655], now: 0 }
  const run = (st: ReturnType<typeof makeThrow>, secs: number, c = ctx) => {
    let ev = null as string | null
    for (let t = 0; t < secs; t += 1 / 60) { c.now += 1 / 60; const e = stepThrow(st, 1 / 60, c); if (e) ev = e }
    return ev
  }
  test('slides out of the photo on the UI spring, lands, sinks .06 u, quivers out', () => {
    const st = makeThrow(); ctx.now = 0
    run(st, 1); assert.equal(st.phase, 'ready'); near(st.out.x, 1, 1e-3)
    assert.ok(launch(st, 29.8, 36, ctx))
    const ev = run(st, 2.2)
    assert.equal(ev, 'landed'); assert.equal(st.phase, 'landed')
    near(st.result, Math.round(range(29.8, 36) * 100) / 100, 1e-9)
    near(st.tip[1], -0.06, 0.02)
    run(st, 3); assert.ok(!st.moving, 'at rest after the quiver')
  })
  test('leaving VIJAY resets a shown result; reduced motion resolves instantly', () => {
    const st = makeThrow(); ctx.now = 0
    run(st, 1); launch(st, 25, 36, ctx); run(st, 3)
    assert.equal(st.phase, 'landed')
    const away = { ...ctx, armed: false }
    assert.equal(run(st, 0.1, away), 'reset'); assert.equal(st.phase, 'idle')
    const r = makeThrow(), red = { ...ctx, reduced: true, now: 0 }
    run(r, 0.2, red); launch(r, 25, 36, red)
    assert.equal(stepThrow(r, 1 / 60, red), 'landed')
  })
  test('cannot launch from the photo before it is in hand; Throw again goes back to the photo', () => {
    const st = makeThrow(); ctx.now = 0
    assert.equal(launch(st, 30, 36, ctx), false)
    run(st, 1); launch(st, 30, 36, ctx); run(st, 3); resetThrow(st)
    assert.equal(st.phase, 'idle'); run(st, 0.1); assert.equal(st.phase, 'ready')
  })
})

describe('arc tunables (scene.ts LINE.arc, QA override)', () => {
  test('per layout from scene.ts; alphaDeg may be one number or a pair', () => {
    const d = arcParams('desktop'), p = arcParams('phone'), a = LINE.arc
    assert.equal(d.azDeg, a.azDeg[0]); assert.equal(p.azDeg, a.azDeg[1]); assert.equal(d.D, a.D[0]); assert.equal(p.ringR, a.ringR[1])
    assert.equal(d.alphaDeg, typeof a.alphaDeg === 'number' ? a.alphaDeg : (a.alphaDeg as readonly number[])[0])
  })
  test('an override changes the rows and the arc geometry, and null restores scene.ts', () => {
    const rev = arcTune.rev, base = arcGeom('desktop', 28)
    setArcOverride({ alphaDeg: 32, azDeg: [51, 62], D: [22, 18], ringR: [1, 0.9] })
    try {
      assert.ok(arcTune.rev > rev)
      const g = arcGeom('desktop', 28)
      near(Math.hypot(g.P1[0] - g.P0[0], g.P1[2] - g.P0[2]), 22, 1e-9); near(g.tanA, Math.tan(32 * Math.PI / 180), 1e-12)
      near(Math.atan2(-g.dirZ, -g.dirX) * 180 / Math.PI, 51, 1e-9); assert.equal(arcParams('phone').D, 18)
      const r = buildRows(512, 'desktop', 28), S = 512
      let lastArc = -1; for (let i = 0; i < S; i++) if (r.data[(3 * S + i) * 4 + 3] === 2) lastArc = i
      assert.ok(lastArc > 0)
    } finally { setArcOverride(null) }
    const g = arcGeom('desktop', 28)
    assert.deepEqual(g.P1, base.P1)
  })
})

describe('the lane (chooseLane): a landing never sits on the photo', () => {
  // the §4.4 camera at VIJAY (desktop 7°/3°, phone 4°/5°), fitted to the chapter slot
  const views = {
    desktop: { W: 1440, H: 900, slot: { x: 692, y: 108, w: 459, h: 540 }, copy: { x: 72, y: 432, w: 526, h: 360 }, yaw: 7, el: 3, fov: 34, hdr: 72 },
    phone: { W: 390, H: 844, slot: { x: 39, y: 78, w: 312, h: 367 }, copy: { x: 20, y: 452, w: 350, h: 368 }, yaw: 4, el: 5, fov: 42, hdr: 56 },
  } as const
  const mkView = (lay: 'desktop' | 'phone') => {
    const c = views[lay], v = makeLaneView(), cam = makeCam()
    staticCam(cam, c.yaw, c.el, 1, c.fov, c.slot.x + c.slot.w / 2, c.slot.y + c.slot.h / 2, c.slot.h, c.W, c.H)
    v.m = cam.viewProj; v.W = c.W; v.H = c.H; v.phone = lay === 'phone'
    v.wall = { x0: c.slot.x, y0: c.slot.y, x1: c.slot.x + c.slot.w, y1: c.slot.y + c.slot.h }
    v.copy = { x0: c.copy.x, y0: c.copy.y, x1: c.copy.x + c.copy.w, y1: c.copy.y + c.copy.h }
    v.safe = { x0: 0, y0: c.hdr, x1: c.W, y1: c.H }
    return v
  }
  const P = new Float64Array(3), tip = [0.0141, 1.9475, 0.1005]
  for (const lay of ['desktop', 'phone'] as const) test(`${lay}: every release from 12 m/s to 30.8 m/s at 16–56° lands off the photo and the copy`, () => {
    const v = mkView(lay), arc = arcParams(lay)
    for (let vel = 12; vel <= 30.8; vel += 1.88) for (let a = 16; a <= 56; a += 8) {
      const D = range(vel, a) * arc.D / 87.58, tanA = Math.tan(a * Math.PI / 180), az = chooseLane(D, tanA, tip, arc.azDeg, v) * Math.PI / 180
      assert.ok(projectPx(v.m, tip[0] - D * Math.cos(az), 0, tip[2] - D * Math.sin(az), v.W, v.H, P))
      const onWall = P[0] > v.wall.x0 - 14 && P[0] < v.wall.x1 + 14 && P[1] > v.wall.y0 - 14 && P[1] < v.wall.y1 + 14
      const onCopy = P[0] > v.copy.x0 - 10 && P[0] < v.copy.x1 + 10 && P[1] > v.copy.y0 - 10 && P[1] < v.copy.y1 + 10
      assert.ok(!onWall, `${lay} v ${vel} a ${a}: landing (${P[0].toFixed(0)}, ${P[1].toFixed(0)}) on the photo`)
      assert.ok(!onCopy, `${lay} v ${vel} a ${a}: landing (${P[0].toFixed(0)}, ${P[1].toFixed(0)}) on the copy`)
      if (lay === 'desktop') assert.ok(P[0] >= 0 && P[0] <= v.W && P[1] >= v.safe.y0 && P[1] <= v.H, 'desktop landings are seen')
    }
  })
  test('a record-length throw keeps the official lane (it lands on the ring); no view → the nominal lane', () => {
    const v = mkView('desktop'), arc = arcParams('desktop'), tanA = Math.tan(36 * Math.PI / 180)
    assert.equal(chooseLane(arc.D, tanA, tip, arc.azDeg, v), arc.azDeg)
    const st = makeThrow(), ctx = { armed: true, reduced: false, layout: 'desktop' as const, p0: [0.255, 1.68, 0.0655], now: 0, view: null }
    for (let i = 0; i < 60; i++) { ctx.now += 1 / 60; stepThrow(st, 1 / 60, ctx) }
    launch(st, 14, 36, ctx); assert.equal(st.azDeg, arc.azDeg)
  })
})

describe('the fixed camera (reduced motion / no WebGL): its own arc, ARC_FIXED', () => {
  // the fixed 0°/10° pose fitted to the chapter slot (§4.4 plain fit: SvgMarking / viewCam without WebGL)
  const fixedView = (W: number, H: number, s: { x: number; y: number; w: number; h: number }, fov: number) => {
    const cam = makeCam()
    staticCam(cam, 0, 10, 1, fov, s.x + s.w / 2, s.y + s.h / 2, s.h, W, H)
    return cam
  }
  const gateOf = (lay: 'desktop' | 'phone', cam: ReturnType<typeof makeCam>, W: number, H: number, n: number) => {
    const g = arcGeom(lay, n, true), q = [0, 0, 0], a = [0, 0, 0]
    const at = (x: number, out: number[]) => projectPx(cam.viewProj, g.P0[0] + g.dirX * x, parabolaY(x, g.P0[1], g.D, g.tanA), g.P0[2] + g.dirZ * x, W, H, out)
    at(0.05, q); at(0.6, a)
    const launchDeg = Math.atan2(q[1] - a[1], q[0] - a[0]) * 180 / Math.PI
    let apexY = Infinity
    for (let k = 0; k <= 200; k++) if (at((g.D * k) / 200, a)) apexY = Math.min(apexY, a[1])
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
    for (let k = 0; k < 64; k++) {
      const t = (k / 64) * Math.PI * 2
      projectPx(cam.viewProj, g.P1[0] + g.ringR * Math.cos(t), 0, g.P1[2] + g.ringR * Math.sin(t), W, H, a)
      x0 = Math.min(x0, a[0]); x1 = Math.max(x1, a[0]); y0 = Math.min(y0, a[1]); y1 = Math.max(y1, a[1])
    }
    return { launchDeg, apexY, ring: { x0, x1, y0, y1 } }
  }
  test('arcParams(layout, true) is ARC_FIXED; the default camera keeps scene.ts LINE.arc (LD3) untouched', () => {
    for (const [lay, i] of [['desktop', 0], ['phone', 1]] as const) {
      const f = arcParams(lay, true), d = arcParams(lay)
      assert.equal(f.alphaDeg, ARC_FIXED.alphaDeg[i]); assert.equal(f.azDeg, ARC_FIXED.azDeg[i]); assert.equal(f.D, ARC_FIXED.D[i])
      assert.equal(d.azDeg, LINE.arc.azDeg[i]); assert.equal(d.D, LINE.arc.D[i])
    }
    assert.equal(buildRows(512, 'desktop', 28, true).fixed, true)
    assert.equal(buildRows(512, 'desktop', 28).fixed, false)
  })
  test('desktop 1440×900: launch 45–58° up-left, the ring in the landing reserve, the apex under the header', () => {
    const W = 1440, H = 900, cam = fixedView(W, H, { x: 692, y: 108, w: 459, h: 540 }, 34)
    for (const n of [16, 24, 28]) {
      const g = gateOf('desktop', cam, W, H, n)
      assert.ok(g.launchDeg >= 45 && g.launchDeg <= 58, `launch ${g.launchDeg}°`)
      assert.ok(g.apexY >= 72, `apex y ${g.apexY}`)
      assert.ok(g.ring.x0 >= 0.14 * W && g.ring.x1 <= 0.36 * W && g.ring.y0 >= 0.36 * H && g.ring.y1 <= 0.48 * H,
        `ring ${JSON.stringify(g.ring)} outside the reserve`)
    }
  })
  test('phone 390×844, 360×740, 430×932: the arc never crosses the 56 px header band', () => {
    for (const [W, H] of [[390, 844], [360, 740], [430, 932]]) {
      const w = 0.8 * W, h = w / 0.85, cam = fixedView(W, H, { x: (W - w) / 2, y: 78 * H / 844, w, h }, 42)
      for (const n of [12, 24]) {
        const g = gateOf('phone', cam, W, H, n)
        assert.ok(g.apexY >= 64, `${W}×${H}: apex y ${g.apexY}`)
        assert.ok(g.launchDeg >= 40 && g.launchDeg <= 62, `${W}×${H}: launch ${g.launchDeg}°`)
      }
    }
  })
  test('the throw measures along the displayed arc: a record-length throw under the fixed camera lands on its ring', () => {
    const st = makeThrow(), ctx = { armed: true, reduced: true, fixed: true, layout: 'desktop' as const, p0: [0.255, 1.68, 0.0655], now: 0, view: null }
    for (let i = 0; i < 30; i++) { ctx.now += 1 / 60; stepThrow(st, 1 / 60, ctx) }
    assert.ok(launch(st, 30.8, 36, ctx))
    near(st.D, (range(30.8, 36) * ARC_FIXED.D[0]) / 87.58, 1e-9, 'D scales with the fixed arc')
    assert.equal(st.azDeg, ARC_FIXED.azDeg[0])
  })
  test('label anchors follow the fixed arc', () => {
    const a = labelAnchors('desktop', 28, true)[3], g = arcGeom('desktop', 28, true)
    near(a[0], g.P1[0] + g.ringR, 1e-12); near(a[2], g.P1[2], 1e-12)
  })
})

describe('chalk polylines (labels keep off their own lines)', () => {
  test('rows 0–2, on the ground (stumps excepted), matching the rows texture', () => {
    for (const lay of ['desktop', 'phone'] as const) {
      const rows = chalkPolylines(lay)
      assert.equal(rows.length, 3)
      const r = LINE.circle.r[lay === 'phone' ? 1 : 0]
      for (const pl of rows[0]) for (const p of pl) near(Math.hypot(p[0], p[2] - 0.9), r, 1e-9, 'circle radius')
      assert.equal(rows[1].length, 9, 'court: 4 sides + 5 inner lines')
      for (const pl of rows[1]) for (const p of pl) assert.equal(p[1], 0)
      const tall = rows[2].flat().filter(p => p[1] > 0).length
      assert.equal(tall, 6, 'six stump tops')
    }
  })
})

describe('the lane under the fixed camera (reduced motion throws measure along ARC_FIXED)', () => {
  const P = new Float64Array(3)
  const views = {
    desktop: { W: 1440, H: 900, slot: { x: 692, y: 108, w: 459, h: 540 }, copy: { x: 72, y: 432, w: 526, h: 360 }, fov: 34, hdr: 72 },
    phone: { W: 390, H: 844, slot: { x: 39, y: 78, w: 312, h: 367 }, copy: { x: 20, y: 452, w: 350, h: 368 }, fov: 42, hdr: 56 },
  } as const
  for (const lay of ['desktop', 'phone'] as const) test(`${lay}: landings stay off the photo and the copy`, () => {
    const c = views[lay], v = makeLaneView(), cam = makeCam()
    staticCam(cam, 0, 10, 1, c.fov, c.slot.x + c.slot.w / 2, c.slot.y + c.slot.h / 2, c.slot.h, c.W, c.H)
    v.m = cam.viewProj; v.W = c.W; v.H = c.H; v.phone = lay === 'phone'
    v.wall = { x0: c.slot.x, y0: c.slot.y, x1: c.slot.x + c.slot.w, y1: c.slot.y + c.slot.h }
    v.copy = { x0: c.copy.x, y0: c.copy.y, x1: c.copy.x + c.copy.w, y1: c.copy.y + c.copy.h }
    v.safe = { x0: 0, y0: c.hdr, x1: c.W, y1: c.H }
    const arc = arcParams(lay, true), tip = [0.255 - 0.241, 1.68 + 0.268, 0.1005]
    for (let vel = 12; vel <= 30.8; vel += 1.88) for (let a = 16; a <= 56; a += 8) {
      const D = range(vel, a) * arc.D / 87.58, az = chooseLane(D, Math.tan(a * Math.PI / 180), tip, arc.azDeg, v) * Math.PI / 180
      assert.ok(projectPx(v.m, tip[0] - D * Math.cos(az), 0, tip[2] - D * Math.sin(az), v.W, v.H, P))
      const onWall = P[0] > v.wall.x0 - 14 && P[0] < v.wall.x1 + 14 && P[1] > v.wall.y0 - 14 && P[1] < v.wall.y1 + 14
      const onCopy = P[0] > v.copy.x0 - 10 && P[0] < v.copy.x1 + 10 && P[1] > v.copy.y0 - 10 && P[1] < v.copy.y1 + 10
      assert.ok(!onWall, `${lay} v ${vel} a ${a}: landing (${P[0].toFixed(0)}, ${P[1].toFixed(0)}) on the photo`)
      assert.ok(!onCopy, `${lay} v ${vel} a ${a}: landing (${P[0].toFixed(0)}, ${P[1].toFixed(0)}) on the copy`)
    }
  })
})
