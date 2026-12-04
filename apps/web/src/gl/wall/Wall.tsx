// The 3D wall (DESIGN.md §4.1): one instanced draw of N square prisms (28 / 24 / 20 by tier), one sampler2DArray
// fetch per fragment. Physics lives in driver.ts / physics.ts ('physics' phase); this component only uploads the
// slat angles (θ + β) and reveal when the sim changed, plus each side face's exposure (physics.ts sideExposure, from
// the angles and the camera — the shader's sliver test) when those changed, and sets a few uniforms (LOD from the
// projected wall height, spec-light tilt, exit glow, reduced-motion crossfade) in its useFrame (GL only — nothing here
// feeds the DOM).
//
// Camera fallback ('wall-cam'): whenever M3's camera system ('camera') is not registered — not mounted yet, or crashed
// (the loop removes a system that throws) — store.cam.ready is cleared (M3's flag: a crashed system cannot clear it)
// and store.cam (viewProj, pos, fov) is published from the camera that renders. That camera is M4's stand-in
// ('marking-cam', which follows the §3.2 path) while it is registered; otherwise this frontal camera pins the wall to
// store.slots.wall with a lens shift (setViewOffset). It never fights an unknown writer, and starts clean whenever
// M3's system is back.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Matrix4, ShaderMaterial, Vector3, type Mesh, type PerspectiveCamera } from 'three'
import { store } from '../../core/store'
import { WALL, slatWidth, CAMERA, lay } from '../../core/scene'
import { addSystem, hasSystem } from '../../core/loop'
import { assets } from '../../core/assets'
import { bus, gfx } from '../bus'
import { BUS_GLSL, CHUNKS } from '../chunks'
import { createWallGeometry } from './geometry'
import { WALL_VERT, WALL_FRAG } from './wall.glsl'
import { wallRt, acquireWall } from './driver'
import { sideExposure } from './physics'

const T = new Vector3(WALL.T[0], WALL.T[1], WALL.T[2])
const SPEC_TILT = 0.25
/** Depth bias of non-main faces along their view ray, × slat width (≈ 1 mm: ~25 steps of a 24-bit depth buffer at the
 *  camera's ~8 u, under 0.2 px of shift where a side face legitimately meets a neighbour's face). */
const BIAS = 0.012

export function Wall() {
  const n = store.quality.slats
  const mesh = useRef<Mesh>(null)
  const geo = useMemo(() => createWallGeometry(n), [n])
  const mat = useMemo(() => new ShaderMaterial({
    name: 'wall',
    uniforms: {
      ...bus,
      uSlatW: { value: slatWidth(n) }, uN: { value: n }, uLod: { value: 0.5 }, uBias: { value: BIAS * slatWidth(n) },
      uSpecDir: { value: new Vector3(0, 1, 0) }, uFan: { value: 0 },
      uRM: { value: 0 }, uLayerA: { value: 0 }, uLayerB: { value: 1 }, uFade: { value: 0 },
    },
    vertexShader: BUS_GLSL + WALL_VERT,
    fragmentShader: BUS_GLSL + CHUNKS + WALL_FRAG,
  }), [n])
  useEffect(() => () => { geo.dispose(); mat.dispose() }, [geo, mat])
  useEffect(() => acquireWall(n), [n])
  useEffect(() => {
    const m2 = window.__urja?.m2
    if (m2) m2.cam = (yaw = 0, el = 0) => { fallbackCamAngles.yaw = yaw; fallbackCamAngles.el = el; return { ...fallbackCamAngles } }
    return addSystem('world', fallbackCamera, 'wall-cam')
  }, [])

  const last = useRef({ version: -1, cx: NaN, cz: NaN })
  const scratch = useRef(new Float32Array(0))
  useFrame(state => {
    const sim = wallRt.sim, m = mesh.current
    if (!sim || !m) return
    m.visible = store.stage.sHeld > 0.3
    const u = mat.uniforms
    // the camera in the wall's object space (the lean is a yaw about the origin), × slat width: side-face exposure
    const cam = state.camera as PerspectiveCamera, W = slatWidth(n), cl = Math.cos(wallRt.lean), sl = Math.sin(wallRt.lean)
    const cx = (cl * cam.position.x - sl * cam.position.z) / W, cz = (sl * cam.position.x + cl * cam.position.z) / W
    const L = last.current
    const camMoved = Math.abs(cx - L.cx) > 0.2 || Math.abs(cz - L.cz) > 0.2
    if (wallRt.version !== L.version || camMoved) {
      const first = L.version === -1
      L.version = wallRt.version
      const { angle, reveal, expose } = geo.userData
      const a = angle.array as Float32Array, r = reveal.array as Float32Array
      let da = false, dr = false
      const nn = Math.min(sim.n, a.length)
      for (let i = 0; i < nn; i++) {
        const ai = Math.fround(wallRt.reduced ? 0 : sim.th[i] + sim.be[i] + wallRt.twist) // as stored (float32): no upload at rest
        const ri = Math.fround(wallRt.reduced ? wallRt.revealAll : sim.reveal[i])
        if (a[i] !== ai) { a[i] = ai; da = true }
        if (r[i] !== ri) { r[i] = ri; dr = true }
      }
      if (da) angle.needsUpdate = true
      if (dr) reveal.needsUpdate = true
      if (da || first || camMoved) {
        // how much of each side face its neighbours leave exposed (into a scratch buffer: upload only what changed)
        L.cx = cx; L.cz = cz
        const ex = expose.array as Float32Array, tmp = scratch.current.length === ex.length ? scratch.current
          : (scratch.current = new Float32Array(ex.length))
        sideExposure(a, nn, tmp, cx, cz)
        let de = false
        for (let j = 0; j < 2 * nn; j++) if (ex[j] !== tmp[j]) { ex[j] = tmp[j]; de = true }
        if (de) expose.needsUpdate = true
      }
    }
    m.rotation.y = wallRt.lean
    // explicit LOD: log2(texels / device px of the wall's height) − .25, from the live camera
    const d = Math.max(0.5, cam.position.distanceTo(T))
    const wallPx = (WALL.H * bus.uRes.value.y * 0.5) / (Math.tan((cam.fov * Math.PI) / 360) * d)
    u.uLod.value = Math.log2(Math.max(1, assets.height || 1024) / Math.max(16, wallPx)) - 0.25
    const kd = bus.uKeyDir.value
    u.uSpecDir.value.set(kd.x + SPEC_TILT * wallRt.specX, kd.y + SPEC_TILT * wallRt.specY, kd.z).normalize()
    u.uFan.value = wallRt.fanGlow
    const rm = wallRt.reduced ? 1 : 0
    u.uRM.value = rm
    if (rm) { u.uLayerA.value = wallRt.fade.a; u.uLayerB.value = wallRt.fade.b; u.uFade.value = wallRt.fade.mix }
  })

  return <mesh ref={mesh} geometry={geo} material={mat} frustumCulled={false} renderOrder={0} />
}

// ---- fallback camera (only while M3's camera system is absent) ---------------------------------------------------
const lastPos = new Vector3()
const viewProj = new Matrix4()
let camWritten = false, camForeign = false
/** QA override (window.__urja.m2.cam): yaw / elevation in degrees for the fallback camera. */
export const fallbackCamAngles = { yaw: 0, el: 0 }

function fallbackCamera() {
  // M3 drives the camera while its system is registered: forget our own state, so that after a crash we start clean
  if (hasSystem('camera')) { camWritten = false; camForeign = false; return }
  const get = gfx.get
  if (!get) return
  const st = get(), cam = st.camera as PerspectiveCamera
  if (!cam || !(cam as PerspectiveCamera).isPerspectiveCamera) return
  store.cam.ready = false
  if (hasSystem('marking-cam')) camWritten = false // M4's stand-in drives; we only publish
  else if (!camForeign) {
    if (camWritten && !cam.position.equals(lastPos)) camForeign = true // an unknown writer: never fight it
    else if (driveFrontal(st.size, cam)) { lastPos.copy(cam.position); camWritten = true }
  }
  // publish what renders (ours, M4's stand-in, or the last pose), so store.cam readers stay correct
  cam.updateMatrixWorld()
  viewProj.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
  const c = store.cam
  c.viewProj.set(viewProj.elements)
  c.pos[0] = cam.position.x; c.pos[1] = cam.position.y; c.pos[2] = cam.position.z
  c.fov = cam.fov
}

/** A frontal camera at the fitted distance, lens-shifted so the wall's front face lands on store.slots.wall. */
function driveFrontal(size: { width: number; height: number }, cam: PerspectiveCamera): boolean {
  const slot = store.slots.wall
  if (!slot.h || !size.height || !size.width) return false
  const fov = CAMERA.fov[lay(store.view.layout)]
  const zf = slatWidth(store.wall.n || store.quality.slats) / 2 // the photo plane (front faces)
  const d = (WALL.H * size.height) / (2 * Math.tan((fov * Math.PI) / 360) * slot.h)
  const yaw = (fallbackCamAngles.yaw * Math.PI) / 180, el = (fallbackCamAngles.el * Math.PI) / 180
  cam.fov = fov; cam.aspect = size.width / size.height; cam.near = CAMERA.near; cam.far = CAMERA.far
  cam.position.set(T.x + d * Math.sin(yaw) * Math.cos(el), T.y + d * Math.sin(el), zf + d * Math.cos(yaw) * Math.cos(el))
  cam.up.set(0, 1, 0)
  cam.lookAt(T.x, T.y, zf)
  cam.setViewOffset(size.width, size.height, size.width / 2 - (slot.x + slot.w / 2), size.height / 2 - (slot.y + slot.h / 2),
    size.width, size.height) // also updates the projection matrix
  return true
}
