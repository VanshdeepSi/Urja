// Shared world-space placement, orbital sway, and synchronized limb kinematics between
// EmberCloud (GPU shaders) and StageWorlds / eraBuilders (procedural particle props & cameras).
import { Vector2, Vector3 } from 'three'
import { smoothstep } from '../../core/math'

export const stageAnchor = {
  cloudCenter: new Vector3(1.16, 1.42, 0),
  cloudScale: 1.50,
  orbit: new Vector2(0, 0),
  phone: false,
}

/** Rotate a cloud-local vector identically to CLOUD_VERT rotateOrbit + transform to world space. */
export function cloudLocalToWorld(local: Vector3, out: Vector3): Vector3 {
  const yaw = stageAnchor.orbit.x
  const pitch = stageAnchor.orbit.y
  const cy = Math.cos(yaw), sy = Math.sin(yaw)
  const cx = Math.cos(pitch), sx = Math.sin(pitch)
  const rx = local.x * cy + local.z * sy
  const ry0 = local.y
  const rz0 = -local.x * sy + local.z * cy
  const ry = ry0 * cx - rz0 * sx
  const rz = ry0 * sx + rz0 * cx
  return out.set(
    stageAnchor.cloudCenter.x + rx * stageAnchor.cloudScale,
    stageAnchor.cloudCenter.y + ry * stageAnchor.cloudScale,
    stageAnchor.cloudCenter.z + rz * stageAnchor.cloudScale
  )
}

/** Synchronized VIRASAT hockey stick drag-flick follow-through angle (rad) around grip pivot (-0.12, -0.06). */
export function evalVirasatFlickAngle(s: number): number {
  return -0.38 * smoothstep(2.25, 2.78, s)
}

export const UDAAN_BAT_PIVOT = { x: -0.56, y: 0.24 }
export const UDAAN_SWEET_SPOT_REST = { x: -0.8607, y: -0.1385, z: 0.05 }

/** Synchronized UDAAN cover-drive bat angle (rad) around grip pivot (-0.56, 0.24) — meets ball at s=3.45. */
export function evalUdaanBatAngle(s: number): number {
  const load = 0.26 * smoothstep(3.04, 3.26, s)
  const drive = -0.32 * smoothstep(3.26, 3.45, s)
  const follow = -0.36 * smoothstep(3.45, 3.85, s)
  return load + drive + follow
}

/** Exact bat sweet-spot in 03-udaan canonical local coordinates for any scroll progress s. */
export function evalUdaanSweetSpotLocal(s: number, out: Vector3): Vector3 {
  const ang = evalUdaanBatAngle(s)
  const dx = UDAAN_SWEET_SPOT_REST.x - UDAAN_BAT_PIVOT.x
  const dy = UDAAN_SWEET_SPOT_REST.y - UDAAN_BAT_PIVOT.y
  const c = Math.cos(ang), sn = Math.sin(ang)
  return out.set(
    UDAAN_BAT_PIVOT.x + dx * c - dy * sn,
    UDAAN_BAT_PIVOT.y + dx * sn + dy * c,
    UDAAN_SWEET_SPOT_REST.z
  )
}
