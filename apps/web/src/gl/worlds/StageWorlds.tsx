// Unified 5-Era StageWorlds Controller + Scroll-Driven Camera Choreography & Shared Cloud Anchor.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Color, FogExp2, MathUtils, Matrix4, Quaternion, Vector3, type PerspectiveCamera, type PointLight } from 'three'
import { store } from '../../core/store'
import { clamp, damp, deg, smoothstep } from '../../core/math'
import { CLOUD_MIN_Y, ERA_ACCENTS } from '../cloud/cloudLoader'
import { stageAnchor } from './stageAnchor'
import {
  buildHeroWorld, buildAadiWorld, buildVirasatWorld, buildUdaanWorld, buildVijayWorld,
  type EraWorldHandle,
} from './eraBuilders'

export { stageAnchor } from './stageAnchor'

const FOG_COLORS = [
  new Color('#080707'), // 00 HERO
  new Color('#120A07'), // 01 AADI
  new Color('#07091B'), // 02 VIRASAT
  new Color('#040B1A'), // 03 UDAAN
  new Color('#0D0905'), // 04 VIJAY
]

const FOG_DENSITIES = [0.024, 0.022, 0.022, 0.016, 0.016]
const ERA_LIGHT_COLORS = ERA_ACCENTS.map((hex) => new Color(hex))

interface CamSample {
  pos: Vector3
  look: Vector3
  fov: number
  rollDeg: number
}

const _pA = new Vector3()
const _lA = new Vector3()
const _up = new Vector3(0, 1, 0)
const _fwd = new Vector3()
const _right = new Vector3()
const _rollQ = new Quaternion()
const _viewProj = new Matrix4()
const _fogCol = new Color()

function lockHorizonLookY(pos: Vector3, look: Vector3, fovDeg: number, ndcHorizon = -0.48) {
  const horizDist = Math.max(0.5, Math.hypot(look.x - pos.x, look.z - pos.z))
  look.y = pos.y + horizDist * (-ndcHorizon) * Math.tan(fovDeg * deg * 0.5)
}

function phoneGroundHorizon(pos: Vector3, fovDeg: number, groundNdcY = -0.76) {
  const halfH = Math.max(0.5, pos.z) * Math.tan(fovDeg * deg * 0.5)
  return groundNdcY + pos.y / halfH
}

function evalCameraPose(s: number, phone: boolean, out: CamSample) {
  const sC = clamp(s, 0, 5)
  const k = Math.min(4, Math.floor(sC))
  const f = sC - k
  const t = smoothstep(0, 1, f)

  // Per-era cinematic camera framing & horizon lock (y=0 far horizon sits at screen y=74% desktop, 87-88% phone)
  if (k === 0) {
    // 00 HERO: Low ground-level horizontal tracking dolly (FOV 36->33 desktop, grounded portrait on phone)
    const yaw = MathUtils.lerp(-6, 6, t) * deg
    const dist = MathUtils.lerp(5.55, 5.20, t) + (phone ? 0.35 : 0)
    out.pos.set(Math.sin(yaw) * dist + (phone ? 0.04 : 0.16), phone ? 0.86 : 0.72, Math.cos(yaw) * dist)
    out.look.set(phone ? 0.04 : 0.16, phone ? 0.86 : 0.72, 0)
    out.fov = MathUtils.lerp(36, 33, t) + (phone ? 17 : 0)
    out.rollDeg = 0
  } else if (k === 1) {
    // 01 AADI: Temple courtyard framing archer right -> glowing stone pillar target inside portrait & desktop widths
    if (phone) {
      out.pos.set(MathUtils.lerp(0.10, 0.04, t), 0.86, MathUtils.lerp(5.60, 5.45, t))
      out.look.set(0.0, 0.86, -0.45)
      out.fov = MathUtils.lerp(54, 52, t)
    } else {
      out.pos.set(MathUtils.lerp(1.42, 1.24, t), MathUtils.lerp(0.84, 0.78, t), MathUtils.lerp(5.25, 4.90, t))
      out.look.set(MathUtils.lerp(-0.10, -0.16, t), 0.82, MathUtils.lerp(-0.55, -0.72, t))
      out.fov = MathUtils.lerp(38, 35, t)
    }
    out.rollDeg = 0
  } else if (k === 2) {
    // 02 VIRASAT: Low turf-level camera locking 3D particle goal frame squarely onto 02-virasat-bg goal
    if (phone) {
      out.pos.set(0.02, 0.84, 5.25)
      out.look.set(-0.04, 0.84, -0.55)
      out.fov = 52
    } else {
      out.pos.set(MathUtils.lerp(0.06, -0.06, t), MathUtils.lerp(0.46, 0.50, t), MathUtils.lerp(5.38, 5.18, t))
      out.look.set(MathUtils.lerp(-0.14, -0.18, t), 0.48, -0.60)
      out.fov = 36
    }
    out.rollDeg = Math.sin(t * Math.PI) * 1.4
  } else if (k === 3) {
    // 03 UDAAN: Low pitch-level push-in framing cover-drive batsman anchored cleanly to perpendicular pitch crease
    if (phone) {
      out.pos.set(0, 0.86, 5.30)
      out.look.set(0, 0.86, -0.45)
      out.fov = 52
    } else {
      out.pos.set(MathUtils.lerp(-0.04, 0.08, t), MathUtils.lerp(0.68, 0.74, t), MathUtils.lerp(5.55, 4.95, t))
      out.look.set(0.02, 0.72, -0.50)
      out.fov = MathUtils.lerp(38, 42, t)
    }
    out.rollDeg = 0
  } else {
    // 04 VIJAY: Wide track-level pull-back framing thrower anchored on perpendicular Tokyo terracotta runway
    if (phone) {
      out.pos.set(0, 0.88, 5.55)
      out.look.set(0, 0.88, -0.50)
      out.fov = 54
    } else {
      out.pos.set(MathUtils.lerp(0.04, -0.18, t), MathUtils.lerp(0.76, 0.92, t), MathUtils.lerp(5.80, 6.75, t))
      out.look.set(-0.06, 0.86, -0.75)
      out.fov = MathUtils.lerp(38, 44, t)
    }
    out.rollDeg = 0
  }

  // On mobile portrait, anchor y=0 ground plane to ~87% down viewport (-0.74 NDC) in bottom half below upper copy
  const horizonNdc = phone ? phoneGroundHorizon(out.pos, out.fov, k === 0 ? -0.72 : -0.76) : -0.48
  lockHorizonLookY(out.pos, out.look, out.fov, horizonNdc)
}

export function StageWorlds() {
  const scene = useThree((s) => s.scene)
  const gl = useThree((s) => s.gl)
  const size = useThree((s) => s.size)
  const dpr = useThree((s) => s.viewport.dpr)
  const camera = useThree((s) => s.camera)
  const floorLightRef = useRef<PointLight>(null)

  const worlds = useMemo<EraWorldHandle[]>(() => [
    buildHeroWorld(),
    buildAadiWorld(),
    buildVirasatWorld(),
    buildUdaanWorld(),
    buildVijayWorld(),
  ], [])

  const fog = useMemo(() => new FogExp2('#080707', 0.042), [])

  const rt = useMemo(() => ({
    parYaw: 0,
    parPitch: 0,
    camA: { pos: new Vector3(), look: new Vector3(), fov: 38, rollDeg: 0 },
    camB: { pos: new Vector3(), look: new Vector3(), fov: 38, rollDeg: 0 },
  }), [])

  useEffect(() => {
    scene.fog = fog
    return () => {
      scene.fog = null
      for (let i = 0; i < worlds.length; i++) worlds[i].dispose()
    }
  }, [scene, fog, worlds])

  const isTouchDevice = useMemo(
    () => typeof window !== 'undefined' && (window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0),
    []
  )

  // Priority -1 ensures StageWorlds computes updated camera & stageAnchor BEFORE EmberCloud raycasts on tick!
  useFrame((_, delta) => {
    const dt = Math.min(0.05, Math.max(0.001, delta))
    const reduced = store.flags.reduced
    const phone = store.view.layout === 'phone'
    const s = clamp(store.stage.sDamped, 0, 5)
    const t = store.time.t
    const capDpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : dpr || 1, 1.5)

    // Update unified world-space athlete cloud placement: exact minY grounding to y = 0 across ALL eras!
    const sHeld = clamp(store.stage.sHeld, 0, 5)
    const sMorph = clamp(sHeld, 0, 4)
    const seg = Math.min(3, Math.floor(sMorph))
    const localRaw = seg === 3 && sMorph >= 4 ? 1 : clamp(sMorph - seg, 0, 1)
    const morphT = seg === 3 && sMorph >= 4 ? 1 : smoothstep(0.56, 0.92, localRaw)
    const blendedMinY = MathUtils.lerp(CLOUD_MIN_Y[seg], CLOUD_MIN_Y[seg + 1], morphT)

    const aspect = Math.max(0.65, size.width / Math.max(1, size.height))
    const heroBlend = 1 - smoothstep(0.56, 0.92, clamp(sHeld, 0, 1))
    const virBlend = smoothstep(1.56, 1.92, sHeld) * (1 - smoothstep(2.56, 2.92, sHeld))
    const aadiCenterOffset = smoothstep(0.56, 0.92, sHeld) * (1 - smoothstep(1.56, 1.92, sHeld)) * 0.24
    const udaanCenterOffset = smoothstep(2.56, 2.92, sHeld) * (1 - smoothstep(3.56, 3.92, sHeld)) * -0.14
    stageAnchor.phone = phone
    if (phone) {
      const aadiPhoneBlend = smoothstep(0.56, 0.92, sHeld) * (1 - smoothstep(1.56, 1.92, sHeld))
      stageAnchor.cloudScale = MathUtils.lerp(0.90, 0.95, heroBlend) - 0.04 * aadiPhoneBlend
      stageAnchor.cloudCenter.set(0.10 * heroBlend + 0.36 * aadiPhoneBlend, -blendedMinY * stageAnchor.cloudScale, 0.0)
    } else {
      const heroScale = aspect >= 1.35 ? 1.42 : 1.34
      stageAnchor.cloudScale = MathUtils.lerp(1.24, heroScale, heroBlend) + 0.08 * virBlend
      stageAnchor.cloudCenter.set(
        MathUtils.lerp(0.98, 1.18, heroBlend) + aadiCenterOffset + udaanCenterOffset,
        -blendedMinY * stageAnchor.cloudScale,
        0.0
      )
    }

    // Horizontal Y-yaw only (orbX = 0 so planted feet never tip off y=0); AADI yaw aims bow toward stone pillar
    const aadiYaw = (phone ? -0.10 : -0.22) * smoothstep(0.76, 1.0, s) * (1 - smoothstep(1.78, 1.98, s))
    const orbY = Math.sin(sMorph * 1.4) * 3.5 * deg * (reduced ? 0 : 1) + aadiYaw
    stageAnchor.orbit.set(orbY, 0)

    // Damped desktop camera parallax (±2.5deg; completely disabled on touch devices & reduced motion)
    const ptr = store.pointer
    const activePtr = !reduced && !isTouchDevice && !store.view.coarse && ptr.kind === 'mouse' && ptr.inStage
    const goalYaw = activePtr ? clamp(ptr.nx, -1, 1) * 2.5 * deg : 0
    const goalPitch = activePtr ? clamp(ptr.ny, -1, 1) * 2.5 * deg : 0
    rt.parYaw = reduced ? 0 : damp(rt.parYaw, goalYaw, 0.25, dt)
    rt.parPitch = reduced ? 0 : damp(rt.parPitch, goalPitch, 0.25, dt)

    // Smooth camera choreography blending across era transitions (soft blend across boundaries [i-0.12, i+0.12])
    const eraIdx = Math.min(4, Math.floor(s))
    const eraFrac = s - eraIdx
    evalCameraPose(s, phone, rt.camA)

    let pos = rt.camA.pos
    let look = rt.camA.look
    let fov = rt.camA.fov
    let rollDeg = rt.camA.rollDeg

    // Cross-blend camera continuity across integer boundaries so transitions feel completely seamless
    if (eraIdx < 4 && eraFrac > 0.84) {
      const b = smoothstep(0.84, 1.0, eraFrac)
      evalCameraPose(eraIdx + 1, phone, rt.camB)
      _pA.copy(pos).lerp(rt.camB.pos, b)
      _lA.copy(look).lerp(rt.camB.look, b)
      pos = _pA
      look = _lA
      fov = MathUtils.lerp(fov, rt.camB.fov, b)
      rollDeg = MathUtils.lerp(rollDeg, rt.camB.rollDeg, b)
    }

    const cam = camera as PerspectiveCamera
    const dx = pos.x - look.x
    const dy = pos.y - look.y
    const dz = pos.z - look.z
    const dist = Math.hypot(dx, dy, dz)

    // Apply ±3.5deg desktop parallax around lookAt
    const pX = pos.x + Math.sin(rt.parYaw) * dist * 0.65
    const pY = pos.y - Math.sin(rt.parPitch) * dist * 0.55

    cam.clearViewOffset()
    cam.fov = fov
    cam.aspect = Math.max(0.2, size.width / Math.max(1, size.height))
    cam.position.set(pX, pY, pos.z)
    cam.up.set(0, 1, 0)
    cam.lookAt(look)

    if (Math.abs(rollDeg) > 1e-4 && !reduced) {
      cam.getWorldDirection(_fwd)
      _rollQ.setFromAxisAngle(_fwd, rollDeg * deg)
      cam.quaternion.premultiply(_rollQ)
    }
    cam.updateMatrixWorld()
    cam.updateProjectionMatrix()

    // Publish store.cam for consistency
    _viewProj.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    store.cam.viewProj.set(_viewProj.elements)
    store.cam.pos[0] = cam.position.x
    store.cam.pos[1] = cam.position.y
    store.cam.pos[2] = cam.position.z
    store.cam.fov = cam.fov
    store.cam.ready = true

    // Subtle depth fog while keeping WebGL canvas clear alpha = 0 so <StageBackdrops /> renders seamlessly behind!
    const ci = Math.min(3, Math.floor(sMorph))
    const cw = smoothstep(0.56, 0.92, sMorph - ci)
    _fogCol.copy(FOG_COLORS[ci]).lerp(FOG_COLORS[ci + 1], cw)
    fog.color.copy(_fogCol)
    fog.density = MathUtils.lerp(FOG_DENSITIES[ci], FOG_DENSITIES[ci + 1], cw) * 0.65
    gl.setClearColor(0x000000, 0)

    // Cast soft era-colored rim puddle directly onto the floor beneath the active athlete
    const fl = floorLightRef.current
    if (fl) {
      fl.position.set(stageAnchor.cloudCenter.x, 0.55, stageAnchor.cloudCenter.z + 0.15)
      fl.color.copy(ERA_LIGHT_COLORS[ci]).lerp(ERA_LIGHT_COLORS[ci + 1], cw)
      fl.intensity = 2.6 * (1 - smoothstep(4.82, 4.99, s))
    }

    // Crisp era crossfade weights: each set owns its Action window completely before fast transition into next set
    for (let i = 0; i < worlds.length; i++) {
      const inW = i === 0 ? 1 : smoothstep(i - 0.16, i - 0.01, s)
      const outW = i === 4 ? 1 - smoothstep(4.84, 4.99, s) : 1 - smoothstep(i + 0.82, i + 0.99, s)
      const w = clamp(inW * outW, 0, 1)
      worlds[i].update(s, dt, t, w, capDpr, reduced)
    }
    void _right
    void _up
  })

  return (
    <>
      <pointLight ref={floorLightRef} position={[1.0, 0.55, 0.15]} intensity={2.6} distance={5.2} decay={1.6} color="#FF9E44" />
      {worlds.map((w, idx) => (
        <primitive key={idx} object={w.group} />
      ))}
    </>
  )
}
