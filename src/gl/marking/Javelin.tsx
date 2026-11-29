// The javelin and the user's trail (DESIGN.md §4.7). The simulation lives in ballistics.ts and is stepped here in
// the 'physics' phase ('throw', 30); ThrowUI (DOM) drives it with input. useFrame only copies the resulting pose and
// uniforms into GL objects — the DOM never reads anything computed here.
//   javelin  a .55 u lathe (aluminium shaft, cord grip, steel tip), sky reflection + key specular, ≥ 2.4 px thick at
//            any distance; at rest it is clipped at P0 so it reads as sliding out of the photo along its 48° line
//   trail    256 samples of the flight parabola, evaluated in the vertex shader (lime, HDR comet at the head); its
//            own parabola beside the official arc (never the arc's mesh, which dims while the trail is up). It knocks
//            out under the 87.58 label (KNOCK, written by Labels) so the record stays legible wherever the throw goes;
//            once the javelin sticks, the trail's last stretch behind the head fades so the javelin and its quiver read,
//            and a small lime ring (r .2 u) draws on round the landing (a second strip in the same draw)
//   lane     chosen at launch through the live camera (ballistics.chooseLane): the landing never sits on the photo;
//            under the fixed camera (reduced motion) the throw measures along that camera's arc (ARC_FIXED)
//   landing  writes store.throw.distance, a 36-particle dust burst into store.fx, and tells ThrowUI / Labels
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  LatheGeometry, ShaderMaterial, Vector2, Vector3, Vector4, Quaternion, FrontSide, BufferGeometry, BufferAttribute, type Mesh,
} from 'three'
import { store } from '../../core/store'
import { addSystem } from '../../core/loop'
import { THROW, P0_UV, p0 } from '../../core/scene'
import { damp } from '../../core/math'
import { bus } from '../bus'
import { BUS_GLSL, CHUNKS } from '../chunks'
import { makeThrow, stepThrow, makeLaneView, REST_AXIS, SLIDE, type ThrowCtx } from './ballistics'
import { line, PREMUL, RIBBON, VIEW } from './Marking'
import { TRAIL_VERT, TRAIL_FRAG, JAVELIN_VERT, JAVELIN_FRAG } from './trail.glsl'

/** The shared throw state (ThrowUI and Labels read it; ThrowUI calls launch / resetThrow on it). */
export const TS = makeThrow()
/** What the camera saw last tick, for choosing the lane at launch (VIEW is resolved in the 'dom' phase). */
const LV = makeLaneView()
export const throwCtx: ThrowCtx = { armed: false, reduced: false, layout: 'desktop', fixed: false, p0: new Float64Array(3), now: 0, view: LV }
/** GL-only throw effects, stepped in the physics phase: `landed` eases 0 → 1 once the javelin sticks. */
const fx = { landed: 0 }
/** The 87.58 label's text box (canvas CSS px; x1 ≤ x0 = none). Labels writes it in the 'dom' phase; the trail knocks out
 *  under it and the lane keeps its landing off it. */
export const KNOCK = { x0: 0, y0: 0, x1: 0, y1: 0 }
export type ThrowEv = 'landed' | 'reset'
const listeners = new Set<(e: ThrowEv) => void>()
export const onThrow = (f: (e: ThrowEv) => void) => { listeners.add(f); return () => { listeners.delete(f) } }
/** True while the throw system runs (the 3D throw exists). */
export const throwLive = { on: false }

const P0T: [number, number, number] = [0, 0, 0]
function throwSystem(_t: number, dt: number) {
  const st = store.stage, w = store.wall, f = store.flags
  const n = Math.max(1, w.n), iTip = Math.min(n - 1, Math.floor(P0_UV[0] * n))
  // sRaw: pulling the wall past VIJAY (the rubber band) neither disarms the throw nor clears a shown result
  throwCtx.armed = f.preloaderDone && f.webgl && Math.abs(st.sRaw - 4) <= THROW.resetBand && w.turn[iTip] >= 3.9
  throwCtx.reduced = f.reduced
  throwCtx.fixed = f.reduced || !f.webgl // the displayed arc (and so the lane the throw is measured along)
  throwCtx.layout = store.view.layout
  throwCtx.now = store.time.t
  p0(n, P0T)
  const pp = throwCtx.p0 as Float64Array
  pp[0] = P0T[0]; pp[1] = P0T[1]; pp[2] = P0T[2]
  syncLaneView()
  const ev = stepThrow(TS, dt, throwCtx)
  fx.landed = f.reduced ? (TS.phase === 'landed' ? 1 : 0) : damp(fx.landed, TS.phase === 'landed' ? 1 : 0, 0.12, dt)
  store.throw.active = TS.phase === 'flight' || TS.moving
  line.trail = TS.trailA
  // the official arc starts at the javelin's tip while it is in hand
  line.gapT = TS.phase === 'ready' || TS.phase === 'aim' ? Math.max(0, TS.out.x * SLIDE + TS.pull.x) + 0.12 : 0
  if (ev === 'landed') {
    store.throw.distance = TS.result
    const fx = store.fx, h = (fx.head % 8) * 5
    fx.burst[h] = TS.tip[0]; fx.burst[h + 1] = 0.02; fx.burst[h + 2] = TS.tip[2]; fx.burst[h + 3] = 36; fx.burst[h + 4] = 0
    fx.head = (fx.head + 1) % 8
  }
  if (ev) listeners.forEach(l => { try { l(ev) } catch (err) { console.error('[throw listener crashed]', err) } })
}

/** Copy last tick's view into the lane view: the camera, the photo (the wall slot M3 pins the wall to), the copy and
 *  the visible area under the header. W = 0 (no camera yet) makes launch() keep the nominal lane. */
function syncLaneView() {
  const v = store.view, s = store.slots, hdr = v.header || (v.layout === 'phone' ? 56 : 72) // the measured bar
  LV.m = VIEW.m; LV.W = VIEW.ok ? VIEW.W : 0; LV.H = VIEW.H; LV.phone = v.layout === 'phone'
  LV.wall.x0 = s.wall.x; LV.wall.y0 = s.wall.y; LV.wall.x1 = s.wall.x + s.wall.w; LV.wall.y1 = s.wall.y + s.wall.h
  LV.copy.x0 = s.copy.x; LV.copy.y0 = s.copy.y; LV.copy.x1 = s.copy.x + s.copy.w; LV.copy.y1 = s.copy.y + s.copy.h
  LV.safe.x0 = 0; LV.safe.y0 = hdr; LV.safe.x1 = v.w; LV.safe.y1 = Math.min(v.h, VIEW.H || v.h)
  LV.avoid.x0 = KNOCK.x0; LV.avoid.y0 = KNOCK.y0; LV.avoid.x1 = KNOCK.x1; LV.avoid.y1 = KNOCK.y1
}

/** Lathe profile (fraction of length from the tail, fraction of max radius). */
const PROFILE: [number, number][] = [
  [0, 0], [0.006, 0.34], [0.05, 0.46], [0.25, 0.64], [0.44, 0.84], [0.5, 0.92], [0.503, 1], [0.617, 1], [0.62, 0.92],
  [0.7, 0.88], [0.86, 0.74], [0.895, 0.7], [0.9, 0.62], [0.965, 0.22], [1, 0],
]
const R_MAX = 0.0085, LEN = THROW.javelinLen
/** The landing mark: a ring of RING_N samples, r .2 u, in the trail's draw (M8). */
const RING_N = 48, RING_R = 0.2

/** The trail strip (n samples) and the landing ring strip (m samples) in one geometry, no quad between them. */
function trailGeometry(n: number, m: number) {
  const g = new BufferGeometry(), k = n + m
  const aI = new Float32Array(2 * k), aSide = new Float32Array(2 * k)
  for (let i = 0; i < k; i++) { aI[2 * i] = aI[2 * i + 1] = i; aSide[2 * i] = -1; aSide[2 * i + 1] = 1 }
  const idx = new Uint16Array(6 * (n - 1 + m - 1))
  let o = 0
  for (const [a0, len] of [[0, n], [n, m]] as const) {
    for (let i = a0; i < a0 + len - 1; i++, o += 6) {
      const a = 2 * i
      idx[o] = a; idx[o + 1] = a + 1; idx[o + 2] = a + 2; idx[o + 3] = a + 1; idx[o + 4] = a + 3; idx[o + 5] = a + 2
    }
  }
  g.setAttribute('position', new BufferAttribute(new Float32Array(6 * k), 3))
  g.setAttribute('aI', new BufferAttribute(aI, 1))
  g.setAttribute('aSide', new BufferAttribute(aSide, 1))
  g.setIndex(new BufferAttribute(idx, 1))
  return g
}

const Y = new Vector3(0, 1, 0), AX = new Vector3(), Q = new Quaternion()

export function Javelin() {
  const jav = useRef<Mesh>(null), trail = useRef<Mesh>(null)
  const res = useMemo(() => {
    const geo = new LatheGeometry(PROFILE.map(([y, r]) => new Vector2(r * R_MAX, y * LEN)), 12)
    const jmat = new ShaderMaterial({
      name: 'javelin',
      uniforms: {
        ...bus,
        uRMax: { value: R_MAX }, uLen: { value: LEN }, uMinPx: { value: 2.4 }, uAlpha: { value: 1 },
        uClip: { value: 1 }, uClipP: { value: new Vector3() }, uClipN: { value: new Vector3(REST_AXIS[0], REST_AXIS[1], 0) },
      },
      vertexShader: BUS_GLSL + JAVELIN_VERT,
      fragmentShader: BUS_GLSL + CHUNKS + JAVELIN_FRAG,
      side: FrontSide, depthTest: false,
      ...PREMUL,
    })
    const tgeo = trailGeometry(THROW.trail, RING_N)
    const tmat = new ShaderMaterial({
      name: 'throw-trail',
      uniforms: {
        ...bus,
        uN1: { value: THROW.trail - 1 }, uRingN1: { value: RING_N - 1 }, uRingR: { value: RING_R },
        uStart: { value: new Vector3() }, uLane: { value: new Vector2(-1, 0) },
        uFlight: { value: new Vector3(1, 0, 0) }, uTrailW: { value: new Vector3(0.03, 2.2, 4) },
        uTrailA: { value: 0 }, uHeadGlow: { value: 1 }, uLime: { value: new Vector3(1, 1, 1) }, uLanded: { value: 0 },
        uKnock: { value: new Vector4(0, 0, 0, 0) },
      },
      vertexShader: BUS_GLSL + TRAIL_VERT,
      fragmentShader: BUS_GLSL + CHUNKS + TRAIL_FRAG,
      depthTest: false,
      ...RIBBON,
      ...PREMUL,
    })
    return { geo, jmat, tgeo, tmat }
  }, [])

  useEffect(() => {
    throwLive.on = true
    const off = addSystem('physics', throwSystem, 'throw')
    return () => { off(); throwLive.on = false; store.throw.active = false }
  }, [])
  useEffect(() => () => { res.geo.dispose(); res.jmat.dispose(); res.tgeo.dispose(); res.tmat.dispose() }, [res])

  useFrame(() => {
    const j = jav.current, tr = trail.current
    if (j) {
      j.visible = TS.visible
      if (TS.visible) {
        AX.set(TS.axis[0], TS.axis[1], TS.axis[2]).normalize()
        Q.setFromUnitVectors(Y, AX)
        j.quaternion.copy(Q)
        j.position.set(TS.tip[0] - AX.x * LEN, TS.tip[1] - AX.y * LEN, TS.tip[2] - AX.z * LEN)
        const u = res.jmat.uniforms
        u.uAlpha.value = TS.alpha
        u.uClip.value = TS.clip ? 1 : 0
        ;(u.uClipP.value as Vector3).set(throwCtx.p0[0], throwCtx.p0[1], throwCtx.p0[2])
      }
    }
    if (tr) {
      tr.visible = TS.trailA > 0.003 && TS.D > 0
      if (tr.visible) {
        const u = res.tmat.uniforms, lime = bus.uAccent.value
        ;(u.uStart.value as Vector3).set(TS.sx, TS.sy, TS.sz)
        ;(u.uLane.value as Vector2).set(TS.dirX, TS.dirZ)
        ;(u.uFlight.value as Vector3).set(TS.D, TS.tanA, TS.trailX)
        u.uTrailA.value = TS.trailA
        u.uHeadGlow.value = TS.phase === 'flight' ? 1 : 0
        u.uLanded.value = fx.landed
        ;(u.uKnock.value as Vector4).set(KNOCK.x0, KNOCK.y0, KNOCK.x1, KNOCK.y1)
        ;(u.uLime.value as Vector3).set(lime.r * 2.1, lime.g * 2.1, lime.b * 2.1)
      }
    }
  })

  return (<>
    <mesh ref={trail} geometry={res.tgeo} material={res.tmat} frustumCulled={false} renderOrder={11} visible={false} />
    <mesh ref={jav} geometry={res.geo} material={res.jmat} frustumCulled={false} renderOrder={12} visible={false} />
  </>)
}
