// UDAAN floodlights (WO2): four lattice towers standing on the far turf, each carrying a 4 × 3 lamp bank, and the
// screen-space beam each bank throws at the field. The towers are analytic shapes in the world shader (one draw, no
// meshes); this module places them, projects them through M3's camera every frame ('world-fx', after 'camera'), and
// publishes the uniforms the world shader (towers, beams) and the particles (dust only inside the cones) share.
//
// Why finite towers and not horizon pylons: the UDAAN camera looks down at the pitch (el 14–17°), so from s 2.55 to
// 3.25 (exactly while the lamps burn) the horizon sits 0–75 px ABOVE the frame on desktop and phone. Anything standing
// on the horizon is out of shot then; a lamp bank is only in frame when it is below the eye (≈ 3.9 u at the rest).
//   Desktop: the banks are placed so that at the UDAAN rest (1440 × 900) they stand clear of the header, copy, wall and
//   rail — heads at ≈ (330, 150), (585, 100), (1215, 105), (1410, 165) px, masts 100–135 px — and parallax keeps them
//   attached (± 23 px at the mouse edges).
//   Phone: the wall fills 80vw, so the banks sit just above the frame (the outer masts climb the strips beside the
//   wall) and the beams come down from them into the shot.
// Everything is re-projected each frame, so the beams leave the visible banks under parallax and camera moves.
import { Vector4 } from 'three'
import { store } from '../../core/store'
import { WALL } from '../../core/scene'
import { clamp, smoothstep } from '../../core/math'
import { bus } from '../bus'

type V3 = readonly [number, number, number]
/** Lamp-bank centres (x, y, z) per layout and the ground point each beam's axis is aimed at (x, 0, z). */
export const FLOOD = {
  desktop: {
    bank: [[-4.97, 1.5, -10.35], [-2.11, 1.5, -15], [6.97, 1.5, -12.41], [6.86, 1.5, -6.68]] as readonly V3[],
    aim: [[-1.2, 0, -1.5], [-.4, 0, -2.5], [1, 0, -2.5], [1.6, 0, -1.2]] as readonly V3[],
  },
  phone: {
    bank: [[-2.53, 3.4, -18.45], [-.45, 3.79, -26.71], [5.89, 3.79, -26.04], [6.23, 3.4, -17.52]] as readonly V3[],
    aim: [[3.2, 0, -6], [2.2, 0, -9], [-1.6, 0, -9], [-2.4, 0, -6]] as readonly V3[], // across the field: ±35–55° shafts
  },
  /** lamp bank width × height (world units); 4 × 3 lamps */
  size: [.5, .36] as const,
} as const

const v4 = () => [new Vector4(), new Vector4(), new Vector4(), new Vector4()]
/** Shared by reference: the world material (towers + beams) and the particles (beam mask). */
export const beamU = {
  uBeam: { value: new Vector4() }, //  flicker envelope of each lamp bank (0..1), written by World's 'world-fx'
  uBeamL: { value: v4() }, //          beam i: origin (x, y) = its lamp bank, unit direction (x, y); screen-height units
  uBeamW: { value: new Vector4() }, // beam i: half-width at the bank (screen-height units)
  uBeamN: { value: new Vector4() }, // beam i: screen length from the bank to where its axis meets the ground (same units)
  uTwrA: { value: v4() }, //           tower i: lamp-bank centre (x, y), foot (x, y); gl_FragCoord px
  uTwrB: { value: v4() }, //           tower i: px per world unit at the bank and the foot, eye distance, in front (0/1)
  uTwrK: { value: 0 }, //              tower presence (the UDAAN weight, shaped)
}

/** QA (__urja.m3.towers()): the projected lamp banks in CSS px (top-left origin) and beam directions. */
export const towerInfo = { k: 0, banks: [[0, 0], [0, 0], [0, 0], [0, 0]] as number[][], feet: [[0, 0], [0, 0], [0, 0], [0, 0]] as number[][],
  dirs: [[0, 0], [0, 0], [0, 0], [0, 0]] as number[][], inFront: [0, 0, 0, 0] }

// clip-space projection through store.cam.viewProj (column-major), into o[0..3]
const o = new Float64Array(4)
function clip(x: number, y: number, z: number) {
  const m = store.cam.viewProj
  o[0] = m[0] * x + m[4] * y + m[8] * z + m[12]
  o[1] = m[1] * x + m[5] * y + m[9] * z + m[13]
  o[3] = m[3] * x + m[7] * y + m[11] * z + m[15]
}
/** World point → gl_FragCoord px (drawing buffer, bottom-left origin) in out[0..1]; returns clip w. */
function toFrag(x: number, y: number, z: number, out: Float64Array, k = 0): number {
  clip(x, y, z)
  const w = o[3], iw = 1 / (Math.abs(w) > 1e-6 ? w : 1e-6), res = bus.uRes.value
  out[k] = (o[0] * iw * .5 + .5) * res.x
  out[k + 1] = (o[1] * iw * .5 + .5) * res.y
  return w
}

const P = new Float64Array(8)
/** 'world' phase, after the camera: project the towers and their beams. Allocation-free. */
export function projectFloodlights() {
  const c = store.cam, U = beamU, res = bus.uRes.value, phone = store.view.layout === 'phone'
  const k = smoothstep(.02, .5, bus.uFlood.value)
  U.uTwrK.value = c.ready ? k : 0
  towerInfo.k = U.uTwrK.value
  if (!c.ready || res.y < 2) return
  const F = phone ? FLOOD.phone : FLOOD.desktop, [bw, bh] = FLOOD.size
  // the camera's horizontal right vector (it looks at the wall's centre T, never rolls)
  const fx = WALL.T[0] - c.pos[0], fz = WALL.T[2] - c.pos[2], fl = Math.hypot(fx, fz) || 1, rx = -fz / fl, rz = fx / fl
  const dpr = bus.uDpr.value || 1, H = res.y
  for (let i = 0; i < 4; i++) {
    const b = F.bank[i], a = F.aim[i], A = U.uTwrA.value[i], B = U.uTwrB.value[i], L = U.uBeamL.value[i]
    const wB = toFrag(b[0], b[1], b[2], P, 0)
    toFrag(b[0], 0, b[2], P, 2) // the foot
    toFrag(b[0] + rx, b[1], b[2] + rz, P, 4) // 1 u to the camera's right at the bank → px per unit
    const sB = Math.hypot(P[4] - P[0], P[5] - P[1])
    toFrag(b[0] + rx, 0, b[2] + rz, P, 4)
    const sF = Math.hypot(P[4] - P[2], P[5] - P[3])
    const front = wB > .1 ? 1 : 0
    A.set(P[0], P[1], P[2], P[3])
    B.set(sB, sF, Math.hypot(b[0] - c.pos[0], b[1] - c.pos[1], b[2] - c.pos[2]), front)
    // the beam: from the bank toward its aim point (a point 1 u down the axis gives the screen direction)
    let ax = a[0] - b[0], ay = a[1] - b[1], az = a[2] - b[2]
    const al = Math.hypot(ax, ay, az) || 1
    ax /= al; ay /= al; az /= al
    toFrag(b[0] + ax, b[1] + ay, b[2] + az, P, 6)
    let dx = P[6] - P[0], dy = P[7] - P[1]
    const dl = Math.hypot(dx, dy) || 1
    dx /= dl; dy /= dl
    // the shaft leaves the bank's face at its edge (the lamps stay crisp): the bank's half-extent along the beam
    const edge = (Math.abs(dx) * .5 * bw + Math.abs(dy) * .5 * bh) * sB
    L.set((P[0] + dx * edge) / H, (P[1] + dy * edge) / H, dx, dy)
    U.uBeamW.value.setComponent(i, front ? clamp(.5 * bw * sB / H, .002, .05) : .002)
    // the beam ends where its axis meets the ground (in shot, or hidden behind the wall): never past it
    const wA = toFrag(a[0], a[1], a[2], P, 6)
    U.uBeamN.value.setComponent(i, wA > .1 ? Math.max(0, Math.hypot(P[6] - P[0], P[7] - P[1]) - edge) / H : 2)
    if (!front) U.uBeam.value.setComponent(i, 0) // behind the eye: no beam (never the case at the UDAAN poses)
    // QA mirror in CSS px, top-left origin
    const ch = H / dpr
    towerInfo.banks[i][0] = P[0] / dpr; towerInfo.banks[i][1] = ch - P[1] / dpr
    towerInfo.feet[i][0] = P[2] / dpr; towerInfo.feet[i][1] = ch - P[3] / dpr
    towerInfo.dirs[i][0] = dx; towerInfo.dirs[i][1] = -dy
    towerInfo.inFront[i] = front
  }
}

/**
 * GLSL shared by the world and the particles (prepend after BUS_GLSL): the beam uniforms and the analytic cone of beam
 * i at q (screen-height units, q = gl_FragCoord.xy / uRes.y): 1 on its axis at the lamp bank, widening and fading down
 * the beam, nothing behind the bank. beamMask() sums the four (× their envelopes) into 0..1.
 */
export const BEAM_GLSL = /* glsl */ `
uniform vec4 uBeam;
uniform vec4 uBeamL[4];
uniform vec4 uBeamW;
uniform vec4 uBeamN;
const float BEAM_SPREAD = .085;  // cone widening per screen height travelled
const float BEAM_FALL = 2.2;     // brightness e-folds per screen height travelled
float beamCone(vec2 q, vec4 L, float w0, float len, out float along, out float perp) {
  vec2 v = q - L.xy;
  along = dot(v, L.zw); perp = v.x * L.w - v.y * L.z;
  float w = BEAM_SPREAD * max(along, 0.) + w0, x = perp / w;
  return exp(-x * x) * smoothstep(-.25 * w0, .35 * w0, along) * exp(-max(along, 0.) * BEAM_FALL)
    * (1. - smoothstep(.8 * len, len, along));
}
float beamMask(vec2 q) {
  float s = 0., al, pp;
  for (int i = 0; i < 4; i++) s += uBeam[i] * beamCone(q, uBeamL[i], uBeamW[i], uBeamN[i], al, pp);
  return clamp(s * 1.6, 0., 1.);
}
`
