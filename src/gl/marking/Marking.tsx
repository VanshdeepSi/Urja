// The Line (DESIGN.md §4.6): one ribbon draw that morphs circle → court → pitch → arc.
//
//   line state   tickLine() — idempotent per loop tick (store.time.frame). Called from the labels' 'dom' system and
//                from this component's useFrame, so it advances exactly once per tick whoever runs first, and the
//                DOM never reads anything computed inside useFrame.
//                  morph = damp(clamp(s − 1, 0, 3), .18)
//                  intro head 0 → 1 over 1.2 s from the preloader exit; the arc's head = smoothstep(.55, 1, f) of
//                  UDAAN → VIJAY, so it launches as the tip turns into view; reduced motion: whole rows crossfade
//   camera       viewCam() resolves the camera the DOM overlays project with: M3's store.cam when its 'camera'
//                system runs; otherwise a stand-in that follows the §3.2 keys (and drives the R3F camera, so the page
//                composes correctly before M3 lands); without WebGL, the fixed 0°/10° camera over the CSS wall.
//   fixed arc    reduced motion (watched live) and no WebGL see the scene from the fixed 0°/10° pose, so the arc row is
//                built from shapes.ts ARC_FIXED there (line.fixed); the rows texture is rebuilt when it toggles.
//   chalk light  the chalk rows are lit like the ground (the wall's shadow × the era's light, normalised to AADI).
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  InstancedBufferGeometry, BufferAttribute, ShaderMaterial, DataTexture, RGBAFormat, FloatType, NearestFilter,
  CustomBlending, OneFactor, OneMinusSrcAlphaFactor, AddEquation, DoubleSide, Vector2, Vector3, Vector4, type Mesh,
  type PerspectiveCamera,
} from 'three'
import { store } from '../../core/store'
import { on } from '../../core/events'
import { addSystem, hasSystem } from '../../core/loop'
import { damp, clamp, clamp01, smoothstep, smootherstep } from '../../core/math'
import { DAMP } from '../../core/motion'
import { LINE, CAMERA, WALL } from '../../core/scene'
import { PALETTES, hexToLinear } from '../../core/palette'
import { bus, gfx } from '../bus'
import { BUS_GLSL, CHUNKS } from '../chunks'
import { registerTexture } from '../Warmup'
import { buildRows, channelSizes, staticCam, makeCam, standInPose, setArcOverride, onArcTune, arcParams, type Rows } from './shapes'
import { MARKING_VERT, MARKING_FRAG } from './marking.glsl'

// ---- line state ---------------------------------------------------------------------------------------------------
export const line = {
  frame: -1,
  /** damp(clamp(s − 1, 0, 3), .18): 0 circle, 1 court, 2 pitch, 3 arc. */
  morph: 0,
  /** Intro draw-on 0 → 1 (eased). */
  intro: 0, introStart: -1,
  /** Arc draw-on progress 0 → 1 (smoothstep(.55, 1, f) of UDAAN → VIJAY). */
  arc: 0,
  /** Heads (aT) for row k and row k+1; > 1 = fully drawn. */
  headA: 1.01, headB: 1.01,
  comet: 0,
  /** Exit fade 1 → 0 (s 4.55 → 4.95). */
  fade: 1,
  /** The official arc dims while the user's own trail is up. */
  arcDim: 1,
  /** Reduced motion: per-row opacity (crossfade), and the two rows drawn. */
  op: new Float32Array([1, 0, 0, 0]), xfA: 0, xfB: 1, reduced: false,
  /** The fixed camera is in use (reduced motion, watched live, or no WebGL): the arc is built from ARC_FIXED. */
  fixed: false,
  /** Weight of the user's trail (Javelin writes it). */
  trail: 0,
  /** While the javelin is in hand the official arc starts at its tip: a gap (aT) at the arc's start. Javelin writes
   *  gapT (world u along the arc); tickLine damps gap toward it in aT. */
  gapT: 0, gap: 0, arcLen: 27,
}

let chS = 0, chA = 0, chC = 0 // channel sizes for the current ribbon length (boot-only)
export function tickLine() {
  const fr = store.time.frame
  if (line.frame === fr) return
  line.frame = fr
  const dt = store.time.dt, st = store.stage, reduced = store.flags.reduced
  line.reduced = reduced
  line.fixed = reduced || !store.flags.webgl
  const target = clamp(st.s - 1, 0, 3)
  line.morph = reduced ? target : damp(line.morph, target, DAMP.line, dt)
  if (Math.abs(line.morph - target) < 1e-5) line.morph = target
  const fl = store.flags // draw on once the preloader is gone and the first 3D frame is up (no canvas: SVG marking)
  if (line.introStart < 0 && fl.preloaderDone && (fl.firstFrame || !fl.webgl)) line.introStart = store.time.t
  const it = line.introStart < 0 ? 0 : (store.time.t - line.introStart - 0.15) / 1.2
  line.intro = reduced ? (line.introStart < 0 ? 0 : 1) : smootherstep(clamp01(it))
  const k = Math.min(Math.floor(line.morph), 2), f = line.morph - k
  line.arc = k === 2 ? smoothstep(0.55, 1, f) : 0
  if (chS !== store.quality.ribbon) { chS = store.quality.ribbon; const c = channelSizes(chS); chA = c.nA; chC = c.nC }
  const nA = chA, s1 = chS - 1
  const endA = (nA - 1) / s1 + 1e-3, endC = (nA + chC - 1) / s1 + 1e-3
  const introA = line.intro >= 1 ? 1.01 : line.intro * endA
  const introC = line.intro >= 1 ? 1.01 : line.intro * endC
  line.headA = introA
  line.headB = k === 2 ? Math.min(introC, line.arc >= 1 ? 1.01 : line.arc * endC) : introA
  line.comet = k === 2 && line.arc > 0 && line.arc < 1 ? 1 - smoothstep(0.82, 1, line.arc) : 0
  line.fade = 1 - smoothstep(4.55, 4.95, st.sHeld)
  line.arcDim = damp(line.arcDim, line.trail > 0.5 ? 0.42 : 1, 0.25, dt)
  const gapA = (line.gapT / Math.max(1, line.arcLen)) * ((nA - 1) / s1)
  line.gap = reduced ? gapA : damp(line.gap, gapA, 0.1, dt)
  if (Math.abs(line.gap - gapA) < 1e-5) line.gap = gapA
  if (reduced) {
    // whole rows crossfade (≈ .25 s); the two strongest rows are drawn
    const r = Math.round(target), op = line.op
    for (let j = 0; j < 4; j++) {
      op[j] = damp(op[j], j === r ? 1 : 0, 0.08, dt)
      if (op[j] < 1e-3) op[j] = 0; else if (op[j] > 0.999) op[j] = 1
    }
    let a = 0, b = 1
    for (let j = 0; j < 4; j++) if (op[j] > op[a]) a = j
    b = a === 0 ? 1 : 0
    for (let j = 0; j < 4; j++) if (j !== a && op[j] > op[b]) b = j
    line.xfA = a; line.xfB = b
    line.arc = op[3]
  } else {
    const op = line.op
    for (let j = 0; j < 4; j++) op[j] = clamp01(1 - Math.abs(line.morph - j))
  }
}

// ---- the camera the overlays project with ------------------------------------------------------------------------
export const camStandIn = makeCam()
export const camFixed = makeCam()
/** Resolved view: viewProj (column-major), canvas CSS size. ok = false when nothing can project yet. */
export const VIEW = { m: camStandIn.viewProj as ArrayLike<number>, W: 0, H: 0, ok: false, standIn: false }
const pose = { yaw: 0, el: 0, dist: 1 }
let glBoxH = 0
const fovOf = () => CAMERA.fov[store.view.layout === 'phone' ? 1 : 0]

/** Fill VIEW for this frame. Call from 'dom' systems (after M3's camera ran in 'world'). */
export function viewCam() {
  const v = store.view
  if (store.flags.webgl) {
    const size = gfx.get?.().size
    VIEW.W = size?.width ?? v.w; VIEW.H = size?.height ?? v.h
    if (store.cam.ready && hasSystem('camera')) { VIEW.m = store.cam.viewProj; VIEW.ok = true; VIEW.standIn = false; return VIEW }
    VIEW.m = camStandIn.viewProj; VIEW.ok = camStandIn.ready; VIEW.standIn = true
    return VIEW
  }
  // no WebGL: the fixed 0°/10° camera, fitted to the (CSS) wall slot
  if (!glBoxH) glBoxH = (document.querySelector('.gl') as HTMLElement | null)?.clientHeight || v.h
  const slot = store.slots.wall
  VIEW.W = v.w; VIEW.H = glBoxH
  if (slot.h > 0) staticCam(camFixed, 0, 10, 1, fovOf(), slot.x + slot.w / 2, slot.y + slot.h / 2, slot.h, VIEW.W, VIEW.H)
  VIEW.m = camFixed.viewProj; VIEW.ok = camFixed.ready; VIEW.standIn = false
  return VIEW
}
on('resize', () => { glBoxH = 0 })

/** 'world' system: until M3's camera system is registered, place the R3F camera on the §3.2 path. */
function standInCamera() {
  if (hasSystem('camera')) { camStandIn.ready = false; return }
  const get = gfx.get
  if (!get) return
  const st = get(), cam = st.camera as PerspectiveCamera, size = st.size, slot = store.slots.wall
  if (!slot.h || !size.width || !cam.isPerspectiveCamera) return
  standInPose(store.stage.sDamped, store.view.layout, store.flags.reduced, pose)
  const fov = fovOf(), cx = slot.x + slot.w / 2, cy = slot.y + slot.h / 2
  staticCam(camStandIn, pose.yaw, pose.el, pose.dist, fov, cx, cy, slot.h, size.width, size.height)
  cam.fov = fov; cam.near = CAMERA.near; cam.far = CAMERA.far; cam.aspect = size.width / size.height
  cam.position.set(camStandIn.pos[0], camStandIn.pos[1], camStandIn.pos[2])
  cam.lookAt(WALL.T[0], WALL.T[1], WALL.T[2])
  cam.setViewOffset(size.width, size.height, size.width / 2 - cx, size.height / 2 - cy, size.width, size.height)
  cam.updateProjectionMatrix()
}

/** The ground's light at AADI, as the chalk shader measures it (luminance of fill·.6 + key·max(keyDir.y, 0); fill =
 *  horizon·.35 + zenith·.25 as the bus builds it): the chalk's reference brightness. */
const AADI_LIGHT = (() => {
  const P = PALETTES[1], h = hexToLinear(P.horizon), z = hexToLinear(P.zenith), k = hexToLinear(P.key), d = P.keyDir
  const ky = Math.max(0, d[1] / Math.hypot(d[0], d[1], d[2]))
  const c = (i: number) => (h[i] * 0.35 + z[i] * 0.25) * 0.6 + k[i] * P.keyI * ky
  return 0.2126 * c(0) + 0.7152 * c(1) + 0.0722 * c(2)
})()

// ---- geometry ------------------------------------------------------------------------------------------------------
/** A ribbon of n samples: 2n vertices (aI = i, aSide = ±1), 2(n − 1) triangles. Instanced (reduced crossfade). */
export function ribbonGeometry(n: number) {
  const g = new InstancedBufferGeometry()
  const aI = new Float32Array(2 * n), aSide = new Float32Array(2 * n)
  for (let i = 0; i < n; i++) { aI[2 * i] = aI[2 * i + 1] = i; aSide[2 * i] = -1; aSide[2 * i + 1] = 1 }
  const idx = new Uint16Array(6 * (n - 1))
  for (let i = 0, o = 0; i < n - 1; i++, o += 6) {
    const a = 2 * i
    idx[o] = a; idx[o + 1] = a + 1; idx[o + 2] = a + 2; idx[o + 3] = a + 1; idx[o + 4] = a + 3; idx[o + 5] = a + 2
  }
  g.setAttribute('position', new BufferAttribute(new Float32Array(6 * n), 3))
  g.setAttribute('aI', new BufferAttribute(aI, 1))
  g.setAttribute('aSide', new BufferAttribute(aSide, 1))
  g.setIndex(new BufferAttribute(idx, 1))
  g.instanceCount = 1
  return g
}

/** Premultiplied output, ONE / ONE_MINUS_SRC_ALPHA (alpha 0 = additive). Ribbons wind either way: no culling. */
export const RIBBON = { side: DoubleSide } as const
export const PREMUL = {
  transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation,
  blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor,
  premultipliedAlpha: true,
} as const

export function Marking() {
  const S = store.quality.ribbon
  const mesh = useRef<Mesh>(null)
  const res = useMemo(() => {
    const rows: Rows = buildRows(S, store.view.layout, store.wall.n, store.flags.reduced || !store.flags.webgl)
    const tex = new DataTexture(rows.data, S, 4, RGBAFormat, FloatType)
    tex.minFilter = NearestFilter; tex.magFilter = NearestFilter; tex.generateMipmaps = false
    // sampled only (nearest): RGBA32F needs no extension in WebGL2. Naming it skips three's float-format lookup, which
    // asks for EXT_color_buffer_float (render-target support) and warns on GPUs without it.
    tex.internalFormat = 'RGBA32F'
    tex.name = 'marking-rows'; tex.needsUpdate = true
    const geo = ribbonGeometry(S)
    const mat = new ShaderMaterial({
      name: 'marking',
      uniforms: {
        ...bus,
        uRows: { value: tex }, uS1: { value: S - 1 }, uMorph: { value: 0 },
        uLift: { value: new Vector3(LINE.lift[0], LINE.lift[1], LINE.lift[2]) },
        uHead: { value: new Vector2(1.01, 1.01) }, uXf: { value: new Vector4(0, 1, 1, 0) }, uXfOn: { value: 0 },
        uWidthU: { value: new Vector2(LINE.width.chalk.u, LINE.width.arc.u) },
        uMinPx: { value: new Vector2(LINE.width.chalk.px, LINE.width.arc.px) },
        uMaxPx: { value: new Vector2(7, 4.8) }, // soft caps (cap·tanh(w/cap)): the chalk keeps its perspective taper
        uHalo: { value: 1.9 }, uComet: { value: 0 }, uFade: { value: 1 }, uArcDim: { value: 1 }, uGap: { value: 0 },
        uLightRef: { value: AADI_LIGHT },
      },
      vertexShader: BUS_GLSL + MARKING_VERT,
      fragmentShader: BUS_GLSL + CHUNKS + MARKING_FRAG,
      depthTest: true,
      ...RIBBON,
      ...PREMUL,
    })
    registerTexture(tex)
    line.arcLen = rows.arcLen
    const out = { rows, tex, geo, mat, rebuild: () => {} }
    // layout change, a QA arc override, or the fixed camera toggling (reduced motion is watched live): rows rebuilt
    out.rebuild = () => {
      out.rows = buildRows(S, store.view.layout, store.wall.n, store.flags.reduced || !store.flags.webgl)
      line.arcLen = out.rows.arcLen
      ;(tex.image.data as Float32Array).set(out.rows.data)
      tex.needsUpdate = true
    }
    return out
  }, [S])

  useEffect(() => {
    const offR = on('resize', () => { if (res.rows.layout !== store.view.layout) res.rebuild() })
    const offA = onArcTune(res.rebuild) // QA: arc tunables tried live (window.__urja.m4.arc)
    return () => { offR(); offA() }
  }, [res, S])
  useEffect(() => addSystem('world', standInCamera, 'marking-cam'), [])
  useEffect(() => () => { res.geo.dispose(); res.mat.dispose(); res.tex.dispose() }, [res])
  useEffect(() => {
    // QA: window.__urja.m4.line() — the line state the ribbon is drawn with
    const u = window.__urja
    if (!u) return
    const r3 = (x: number) => Math.round(x * 1000) / 1000
    u.m4 = { ...(u.m4 ?? {}),
      /** QA: try arc tunables live, e.g. arc({ alphaDeg: 32, azDeg: [51, 62], D: [22, 18], ringR: [1, .9] }); arc(null)
       *  restores scene.ts (or ARC_FIXED under the fixed camera). Returns the values now in use for this layout. */
      arc: (o: Parameters<typeof setArcOverride>[0] = null) => { setArcOverride(o); return { ...arcParams(store.view.layout, line.fixed), fixed: line.fixed } },
      line: () => ({
      morph: r3(line.morph), intro: r3(line.intro), arc: r3(line.arc), headA: r3(line.headA), headB: r3(line.headB),
      fade: r3(line.fade), arcDim: r3(line.arcDim), reduced: line.reduced, op: Array.from(line.op, r3),
      visible: !!mesh.current?.visible, instances: res.geo.instanceCount, S, layout: res.rows.layout,
      programs: (gfx.gl?.info.programs ?? []).map(p => p.name).filter(Boolean),
    }) }
  }, [res, S])

  useFrame(() => {
    tickLine()
    if (res.rows.fixed !== line.fixed) res.rebuild() // reduced motion toggled live: the arc for the fixed camera
    const u = res.mat.uniforms, m = mesh.current
    u.uMorph.value = line.morph
    ;(u.uHead.value as Vector2).set(line.headA, line.headB)
    u.uComet.value = line.comet
    u.uFade.value = line.fade
    u.uArcDim.value = line.arcDim
    u.uGap.value = line.gap
    if (line.reduced) {
      const a = line.xfA, b = line.xfB, oa = line.op[a], ob = line.op[b]
      ;(u.uXf.value as Vector4).set(a, b, oa, ob)
      u.uXfOn.value = 1
      res.geo.instanceCount = ob > 0 ? 2 : 1
    } else {
      u.uXfOn.value = 0
      res.geo.instanceCount = 1
    }
    if (m) m.visible = line.fade > 0.002
  })
  return <mesh ref={mesh} geometry={res.geo} material={res.mat} frustumCulled={false} renderOrder={10} />
}
