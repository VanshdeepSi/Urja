// The camera (DESIGN.md §4.4). A 'world'-phase system named 'camera' (after F's bus), so it runs every tick of the
// single loop, before R3F renders and before the DOM phase reads store.cam (M4's labels).
//   sCam = damp(s, .30) walks the centripetal Catmull-Rom keyframe path (cameraKeys.ts) → yaw, el, distMul;
//   + desktop mouse parallax (yaw ±1.2°, el ±.8°, damp .40); reduced motion: one fixed 0°/10° camera (cut to;
//   switching reduced motion off eases back onto the path, damp .30).
//   Horizon guard: the upward el parallax TARGET is capped so it can never lift a visible horizon under the fixed
//   header (72 px + 6; §7 gate ≥ 8% at s 1–2). The pointer sweeps the whole viewport (M1's ny), header included.
//   Placement: pos = T + d(sin yaw cos el, sin el, cos yaw cos el), lookAt(T), FOV 34° (42° on phone).
//   Fit: d starts at distMul·H·canvasH/(2·tan(fov/2)·slot.h), then the projected bounding box of the wall's frontal
//   face is measured in closed form and d is refined (3 steps) so the box matches the slot (÷ distMul) with the
//   width and height errors balanced. The lens shift then maps the box onto the slot exactly: setViewOffset with
//   the window (bx − cx/sx, by − cy/sy, W/sx, H/sy), where sx, sy (each within ~2% of 1) absorb the foreshortening
//   that yaw/el give the box (a sub-perceptual anamorphic trim). Net: the wall sits in its slot to a sub-pixel.
//   Publishes store.cam {viewProj, pos, fov, ready} and camU.uInvViewProj (the world shader's view rays).
import { useEffect } from 'react'
import { Matrix4, type PerspectiveCamera } from 'three'
import { store, type Rect } from '../../core/store'
import { addSystem } from '../../core/loop'
import { damp, clamp, deg } from '../../core/math'
import { DAMP } from '../../core/motion'
import { WALL, CAMERA, slatWidth, lay } from '../../core/scene'
import { gfx } from '../bus'
import { sampleCam, CAM_REDUCED, PARALLAX, type CamPose } from './cameraKeys'

/** M3's per-frame camera uniforms (shared by reference with the world material). */
export const camU = { uInvViewProj: { value: new Matrix4() } }

const T = WALL.T
const pose: CamPose = { yaw: 0, el: 0, dist: 1 }
/** Rig state (exposed on __urja.m3 for QA). hz0 / lift: the horizon guard's last evaluation (canvas px, degrees). */
export const rig = { sCam: NaN, rw: NaN, pYaw: 0, pEl: 0, yaw: 0, el: 0, dist: 0, d: 0, offX: 0, offY: 0, sx: 1, sy: 1,
  hz0: NaN, lift: NaN, box: { x0: 0, y0: 0, x1: 0, y1: 0 } }
const viewProj = new Matrix4()
/** Desktop header height (DESIGN §2.3) and the sky that must stay visible under it while the parallax lifts. */
const HEADER_PX = 72, HZ_MARGIN = 6

// basis for the current yaw / el (n: T → camera, r: right, u: up), and the projected frontal-face box
const n = new Float64Array(3), r = new Float64Array(3), u = new Float64Array(3)
let zf = 0, tanH = 1, aspect = 1, cw = 1, ch = 1
const box = rig.box
function measure(d: number) {
  box.x0 = box.y0 = Infinity; box.x1 = box.y1 = -Infinity
  const hw = WALL.W / 2, yb = WALL.BASE_Y - T[1], yt = WALL.BASE_Y + WALL.H - T[1]
  for (let i = 0; i < 4; i++) {
    const cx = i & 1 ? hw : -hw, cy = i & 2 ? yt : yb
    const xr = cx * r[0] + zf * r[2], yu = cx * u[0] + cy * u[1] + zf * u[2]
    const depth = Math.max(1e-3, d - (cx * n[0] + cy * n[1] + zf * n[2]))
    const px = (xr / (depth * tanH * aspect) + 1) * cw / 2, py = (1 - yu / (depth * tanH)) * ch / 2
    if (px < box.x0) box.x0 = px; if (px > box.x1) box.x1 = px
    if (py < box.y0) box.y0 = py; if (py > box.y1) box.y1 = py
  }
}

function setBasis(yawDeg: number, elDeg: number) {
  const yaw = yawDeg * deg, el = elDeg * deg, sy = Math.sin(yaw), cy = Math.cos(yaw), se = Math.sin(el), ce = Math.cos(el)
  n[0] = sy * ce; n[1] = se; n[2] = cy * ce
  r[0] = cy; r[1] = 0; r[2] = -sy
  u[0] = -sy * se; u[1] = ce; u[2] = -cy * se
}

/** Distance at which the frontal face's projected box fits tw × th (width and height errors balanced). Leaves `box`
 *  measured at that distance. */
function fitDistance(tw: number, th: number, H: number): number {
  let d = (WALL.H * H) / (2 * tanH * th)
  for (let i = 0; i < 3; i++) {
    measure(d)
    d *= (box.x1 - box.x0 + box.y1 - box.y0) / (tw + th)
  }
  measure(d)
  return d
}

/**
 * Horizon guard: the most (degrees) the elevation parallax may lift the camera of the pose (yaw, el) before its
 * horizon slides under the header. The horizon is the image of the level directions, NDC y = tan(el)/tan(fov/2) for
 * any yaw, carried through the same lens shift as the wall; it rises ppd px per degree of el. Once the pose itself
 * puts the horizon above that line (≈ s 2.4–3.6: looking down at the turf) the guard releases over the same
 * distance, so the cap stays continuous in s and the damped parallax never sees a jump.
 */
function liftCap(yawDeg: number, elDeg: number, H: number, slot: Rect, tw: number, th: number): number {
  setBasis(yawDeg, elDeg)
  fitDistance(tw, th, H)
  const ky = clamp(th / (box.y1 - box.y0), .9, 1.1)
  const offY = (box.y0 + box.y1) / 2 - (slot.y + slot.h / 2) / ky
  const t = Math.tan(elDeg * deg)
  const hz = ((1 - t / tanH) * H / 2 - offY) * ky
  const ppd = (H / 2 / tanH) * (1 + t * t) * ky * deg
  const x = hz - (Math.max(HEADER_PX, .08 * H) + HZ_MARGIN)
  rig.hz0 = hz
  rig.lift = Math.min(PARALLAX.el, Math.abs(x) / ppd)
  return rig.lift
}

function cameraSystem(_t: number, dt: number) {
  const get = gfx.get
  if (!get) return
  const state = get()
  const cam = state.camera as PerspectiveCamera
  if (!cam || !cam.isPerspectiveCamera) return
  const W = state.size.width, H = state.size.height, slot = store.slots.wall
  if (W < 2 || H < 2 || slot.w < 2 || slot.h < 2) return
  const st = store.stage, v = store.view, ptr = store.pointer, reduced = store.flags.reduced
  const s = clamp(st.sRaw, 0, 5) // the rubber band past either end leans the wall (M2), it never moves the camera
  rig.sCam = reduced || rig.sCam !== rig.sCam ? s : damp(rig.sCam, s, DAMP.camera, dt)
  if (Math.abs(rig.sCam - s) < 1e-5) rig.sCam = s
  // reduced motion (watched live): the fixed camera, cut to at once (no camera motion, §5.5); leaving it eases back
  // onto the keyframe path (rw: 1 = the fixed pose) instead of jumping there in one frame
  rig.rw = reduced ? 1 : rig.rw !== rig.rw ? 0 : damp(rig.rw, 0, DAMP.camera, dt)
  if (rig.rw < 1e-4) rig.rw = 0
  if (rig.rw < 1) sampleCam(rig.sCam, v.layout, pose)
  if (rig.rw > 0) {
    const k = rig.rw
    pose.yaw += (CAM_REDUCED.yaw - pose.yaw) * k; pose.el += (CAM_REDUCED.el - pose.el) * k
    pose.dist += (CAM_REDUCED.dist - pose.dist) * k
  }
  const fov = CAMERA.fov[lay(v.layout)]
  tanH = Math.tan((fov * deg) / 2); aspect = W / H; cw = W; ch = H
  zf = slatWidth(store.wall.n) / 2
  const tw = slot.w / pose.dist, th = slot.h / pose.dist // the slot ÷ distMul
  // parallax: desktop, mouse, pointer over the stage; the camera follows the pointer (right → yaw +, up → el +).
  // Only the upward el target is capped (the horizon guard); the damped output stays smooth.
  const par = !reduced && v.layout === 'desktop' && !v.coarse && ptr.kind === 'mouse' && ptr.inStage
  let elT = par ? clamp(ptr.ny, -1, 1) * PARALLAX.el : 0 // ny is up-positive (M1)
  if (elT > 0) elT = Math.min(elT, liftCap(pose.yaw + rig.pYaw, pose.el, H, slot, tw, th))
  rig.pYaw = damp(rig.pYaw, par ? clamp(ptr.nx, -1, 1) * PARALLAX.yaw : 0, DAMP.parallax, dt)
  rig.pEl = damp(rig.pEl, elT, DAMP.parallax, dt)
  if (Math.abs(rig.pYaw) < 1e-5 || reduced) rig.pYaw = 0
  if (Math.abs(rig.pEl) < 1e-5 || reduced) rig.pEl = 0
  rig.yaw = pose.yaw + rig.pYaw; rig.el = pose.el + rig.pEl; rig.dist = pose.dist
  setBasis(rig.yaw, rig.el)
  // fit: the face's projected box → the slot (÷ distMul), balancing the width and height errors
  const d = fitDistance(tw, th, H)
  // window of the unshifted image that lands on the canvas: x' = cx + (x − bcx)·sx (same for y)
  const kx = clamp(tw / (box.x1 - box.x0), .9, 1.1), ky = clamp(th / (box.y1 - box.y0), .9, 1.1)
  const offX = (box.x0 + box.x1) / 2 - (slot.x + slot.w / 2) / kx, offY = (box.y0 + box.y1) / 2 - (slot.y + slot.h / 2) / ky
  rig.d = d; rig.offX = offX; rig.offY = offY; rig.sx = kx; rig.sy = ky
  ;(cam as PerspectiveCamera & { manual?: boolean }).manual = true // R3F must not touch the projection on resize
  cam.fov = fov; cam.aspect = aspect; cam.near = CAMERA.near; cam.far = CAMERA.far
  cam.position.set(T[0] + d * n[0], T[1] + d * n[1], T[2] + d * n[2])
  cam.up.set(0, 1, 0)
  cam.lookAt(T[0], T[1], T[2])
  cam.setViewOffset(W, H, offX, offY, W / kx, H / ky) // also updates the projection matrix
  cam.updateMatrixWorld()
  viewProj.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
  const c = store.cam
  c.viewProj.set(viewProj.elements)
  c.pos[0] = cam.position.x; c.pos[1] = cam.position.y; c.pos[2] = cam.position.z
  c.fov = fov
  c.ready = true
  camU.uInvViewProj.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse)
}

export function CameraRig() {
  useEffect(() => {
    rig.sCam = NaN
    const off = addSystem('world', cameraSystem, 'camera')
    return () => { off(); store.cam.ready = false }
  }, [])
  return null
}
