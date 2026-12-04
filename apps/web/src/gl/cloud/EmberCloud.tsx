// 30,000-point World-Space Morphing Ember Silhouette + Raycaster 3D Cursor Wake + 300 Ambient Dust Embers.
import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  AddEquation, AdditiveBlending, BufferAttribute, BufferGeometry, Color, CustomBlending, Mesh, OneFactor,
  OneMinusSrcAlphaFactor, Plane, PlaneGeometry, Points, Raycaster, ShaderMaterial, Vector2, Vector3,
} from 'three'
import { store } from '../../core/store'
import { clamp, damp, smoothstep } from '../../core/math'
import { stageAnchor } from '../worlds/stageAnchor'
import { CLOUD_VERT, CLOUD_FRAG, DUST_VERT, DUST_FRAG, VIGNETTE_VERT, VIGNETTE_FRAG } from './cloud.glsl'
import {
  cloudsReady,
  FLOATS_PER_POINT,
  loadHeroCloud,
  prioritizeCloud,
  scheduleRemainingClouds,
} from './cloudLoader'

const DESKTOP_DUST = 260
const MOBILE_DUST = 120
const DESKTOP_POINTS = 16_000
const MOBILE_POINTS_BUDGET = 7_000
// High-contrast 3-stop palette per era (hot core -> vibrant mid-body -> saturated rim)
const HOT_CORES = ['#FFE0A3', '#FFF2C8', '#E0F2FE', '#FFFFFF', '#FFF4B8'].map((hex) => new Color(hex))
const MID_COLORS = ['#FF8533', '#FFB067', '#7DD3FC', '#38BDF8', '#F59E0B'].map((hex) => new Color(hex))
const RIM_COLORS = ['#C94A12', '#E85D22', '#38BDF8', '#0EA5E9', '#B45309'].map((hex) => new Color(hex))
const HOT_CORE = HOT_CORES[0]

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(pointer: coarse)').matches || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0)
}

function isMobileOrCoarse(): boolean {
  const narrow = typeof window !== 'undefined' && window.innerWidth <= 767
  const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { deviceMemory?: number }) : null
  const weak = nav ? (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 2) || (nav.hardwareConcurrency || 8) <= 2 : false
  return narrow || store.view.layout === 'phone' || store.view.coarse || detectTouchDevice() || store.quality.tier <= 0 || weak
}

export function EmberCloud() {
  const size = useThree((s) => s.size)
  const dpr = useThree((s) => s.viewport.dpr)
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)

  const isTouchDevice = useMemo(() => detectTouchDevice(), [])
  const mobileBudget = useMemo(() => isMobileOrCoarse(), [])
  const pointCount = mobileBudget ? MOBILE_POINTS_BUDGET : DESKTOP_POINTS
  const dustCount = mobileBudget ? MOBILE_DUST : DESKTOP_DUST

  const sys = useMemo(() => {
    const curArr = new Float32Array(pointCount * FLOATS_PER_POINT)
    const nextArr = new Float32Array(pointCount * FLOATS_PER_POINT)
    const dummyPos = new Float32Array(pointCount * 3)
    const rndArr = new Float32Array(pointCount * 4)
    const sizeArr = new Float32Array(pointCount)

    let rs = 0x71d4a321
    const rnd = () => {
      rs ^= rs << 13
      rs ^= rs >>> 17
      rs ^= rs << 5
      return (rs >>> 0) / 4294967296
    }

    for (let i = 0; i < pointCount; i++) {
      rndArr[i * 4 + 0] = rnd()
      rndArr[i * 4 + 1] = rnd()
      rndArr[i * 4 + 2] = rnd()
      rndArr[i * 4 + 3] = rnd()
      sizeArr[i] = 1.95 + rnd() * 2.55
    }

    const cloudGeo = new BufferGeometry()
    const aPosCurrent = new BufferAttribute(curArr, 4)
    const aPosNext = new BufferAttribute(nextArr, 4)
    cloudGeo.setAttribute('position', new BufferAttribute(dummyPos, 3))
    cloudGeo.setAttribute('aPosCurrent', aPosCurrent)
    cloudGeo.setAttribute('aPosNext', aPosNext)
    cloudGeo.setAttribute('aRandom', new BufferAttribute(rndArr, 4))
    cloudGeo.setAttribute('aSize', new BufferAttribute(sizeArr, 1))

    const cloudUniforms = {
      uMorphProgress: { value: 0 },
      uCurlAmp: { value: 1 },
      uS: { value: 0 },
      uTime: { value: 0 },
      uReduced: { value: 0 },
      uExit: { value: 0 },
      uCloudCenter: { value: new Vector3(0.95, 1.38, 0) },
      uCloudScale: { value: 1.24 },
      uOrbit: { value: new Vector2(0, 0) },
      uMouseWorld: { value: new Vector3(999, 999, 0) },
      uMouseVelocity: { value: new Vector3(0, 0, 0) },
      uMouseStrength: { value: 0 },
      uSizeScale: { value: mobileBudget ? 0.68 : 0.72 },
      uPixelRatio: { value: 1 },
      uViewH: { value: 900 },
      uRimColor: { value: new Color(RIM_COLORS[0]) },
      uAccent: { value: new Color(MID_COLORS[0]) },
      uCoreHot: { value: new Color(HOT_CORE) },
    }

    const cloudMat = new ShaderMaterial({
      name: 'EmberCloud',
      uniforms: cloudUniforms,
      vertexShader: CLOUD_VERT,
      fragmentShader: CLOUD_FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: AdditiveBlending,
    })

    const cloudPoints = new Points(cloudGeo, cloudMat)
    cloudPoints.frustumCulled = false
    cloudPoints.renderOrder = 25
    cloudPoints.matrixAutoUpdate = false
    // Keep visible=true with drawRange=0 so Warmup compiles GLSL upfront, then reveal points when Hero buffer arrives
    cloudGeo.setDrawRange(0, 0)
    cloudPoints.visible = true

    // Ambient Drifting Stadium-Dust Embers (<= 120 mobile, 260 desktop)
    const dustPos = new Float32Array(DESKTOP_DUST * 3)
    const dustSeed = new Float32Array(DESKTOP_DUST * 3)
    for (let i = 0; i < DESKTOP_DUST; i++) {
      dustPos[i * 3 + 0] = rnd() * 2 - 1
      dustPos[i * 3 + 1] = rnd() * 2 - 1
      dustPos[i * 3 + 2] = rnd()
      dustSeed[i * 3 + 0] = rnd()
      dustSeed[i * 3 + 1] = rnd()
      dustSeed[i * 3 + 2] = rnd()
    }
    const dustGeo = new BufferGeometry()
    dustGeo.setAttribute('position', new BufferAttribute(dustPos, 3))
    dustGeo.setAttribute('aPos', new BufferAttribute(dustPos, 3))
    dustGeo.setAttribute('aSeed', new BufferAttribute(dustSeed, 3))
    dustGeo.setDrawRange(0, dustCount)

    const dustUniforms = {
      uTime: { value: 0 },
      uReduced: { value: 0 },
      uS: { value: 0 },
      uCloudCenter: { value: new Vector3(0.95, 1.38, 0) },
      uPixelRatio: { value: 1 },
      uViewH: { value: 900 },
      uAccent: { value: new Color(MID_COLORS[0]) },
    }

    const dustMat = new ShaderMaterial({
      name: 'StadiumDustEmbers',
      uniforms: dustUniforms,
      vertexShader: DUST_VERT,
      fragmentShader: DUST_FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: AdditiveBlending,
    })

    const dustPoints = new Points(dustGeo, dustMat)
    dustPoints.frustumCulled = false
    dustPoints.renderOrder = 22
    dustPoints.matrixAutoUpdate = false

    // Soft left-42% obsidian protection vignette so copy typography stays crisp
    const vigGeo = new PlaneGeometry(2, 2)
    const vigUniforms = {
      uPhone: { value: 0 },
      uExit: { value: 0 },
    }
    const vigMat = new ShaderMaterial({
      name: 'ObsidianLeftVignette',
      uniforms: vigUniforms,
      vertexShader: VIGNETTE_VERT,
      fragmentShader: VIGNETTE_FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: CustomBlending,
      blendEquation: AddEquation,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
    })
    const vigMesh = new Mesh(vigGeo, vigMat)
    vigMesh.frustumCulled = false
    vigMesh.renderOrder = 10
    vigMesh.matrixAutoUpdate = false

    return {
      cloudGeo,
      cloudMat,
      cloudPoints,
      cloudUniforms,
      aPosCurrent,
      aPosNext,
      curArr,
      nextArr,
      dustGeo,
      dustMat,
      dustPoints,
      dustUniforms,
      vigGeo,
      vigMat,
      vigMesh,
      vigUniforms,
      heroReady: false,
      segIdx: -1,
      hasNext: false,
      raycaster: new Raycaster(),
      hitPlane: new Plane(),
      camDir: new Vector3(),
      mouseNdc: new Vector2(0, 0),
      targetWorld: new Vector3(0.95, 1.38, 0),
      mouseWorld: new Vector3(0.95, 1.38, 0),
      prevMouseWorld: new Vector3(0.95, 1.38, 0),
      mouseVel: new Vector3(),
      pointerOn: false,
      mouseAct: 0,
      hasRayInit: false,
    }
  }, [pointCount, dustCount])

  useEffect(() => {
    let alive = true
    let cancelIdleQueue: (() => void) | null = null

    void loadHeroCloud()
      .then((hero) => {
        if (!alive) return
        const stride = pointCount * FLOATS_PER_POINT
        sys.curArr.set(hero.subarray(0, stride))
        const nextBuf = cloudsReady[1] ?? hero
        sys.nextArr.set(nextBuf.subarray(0, stride))
        sys.aPosCurrent.needsUpdate = true
        sys.aPosNext.needsUpdate = true
        sys.cloudGeo.setDrawRange(0, pointCount)
        sys.segIdx = 0
        sys.hasNext = !!cloudsReady[1]
        sys.heroReady = true

        // Pre-compile shaders with active Hero geometry + trigger 1 warmup pass upfront
        gl.compile(scene, camera)
        gl.render(scene, camera)

        // Sequentially load Eras 1..4 one at a time in idle slots without stalling Hero
        cancelIdleQueue = scheduleRemainingClouds()
      })
      .catch((err) => {
        console.error('[EmberCloud hero load failed]', err)
      })

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || store.flags.reduced || store.view.coarse) {
        sys.pointerOn = false
        return
      }
      const w = window.innerWidth || 1440
      const h = window.innerHeight || 900
      sys.mouseNdc.set((e.clientX / w) * 2 - 1, -(e.clientY / h) * 2 + 1)
      sys.pointerOn = true
    }
    const onLeave = () => {
      sys.pointerOn = false
    }

    if (!isTouchDevice) {
      window.addEventListener('pointermove', onMove, { passive: true })
      window.addEventListener('pointerleave', onLeave)
    }

    return () => {
      alive = false
      cancelIdleQueue?.()
      if (!isTouchDevice) {
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerleave', onLeave)
      }
      sys.cloudGeo.dispose()
      sys.cloudMat.dispose()
      sys.dustGeo.dispose()
      sys.dustMat.dispose()
      sys.vigGeo.dispose()
      sys.vigMat.dispose()
    }
  }, [sys, isTouchDevice, pointCount, gl, scene, camera])

  useFrame((_, delta) => {
    const dt = Math.min(0.05, Math.max(0.001, delta))
    const reduced = store.flags.reduced ? 1 : 0
    const sRaw = store.stage.sRaw
    const sHeld = clamp(store.stage.sHeld, 0, 5)
    const sMorph = clamp(sHeld, 0, 4)

    const h = Math.max(1, size.height)
    const isMob = store.view.layout === 'phone' || store.view.coarse || isTouchDevice || size.width <= 767
    const capDpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : dpr || 1, 1.5)
    sys.dustGeo.setDrawRange(0, isMob ? MOBILE_DUST : DESKTOP_DUST)
    sys.cloudUniforms.uSizeScale.value = isMob ? 0.68 : 0.72

    sys.cloudUniforms.uCloudCenter.value.copy(stageAnchor.cloudCenter)
    sys.cloudUniforms.uCloudScale.value = stageAnchor.cloudScale
    sys.dustUniforms.uCloudCenter.value.copy(stageAnchor.cloudCenter)

    // World-Space Cursor Raycast (completely disabled on touch/mobile devices for zero CPU/GPU wake overhead)
    if (isTouchDevice) {
      sys.mouseAct = 0
      sys.cloudUniforms.uMouseStrength.value = 0.0
    } else {
      const allowWake = !reduced && sys.pointerOn && !store.view.coarse
      sys.mouseAct = reduced ? 0 : damp(sys.mouseAct, allowWake ? 1 : 0, 0.16, dt)

      if (allowWake) {
        camera.getWorldDirection(sys.camDir)
        sys.hitPlane.setFromNormalAndCoplanarPoint(sys.camDir, stageAnchor.cloudCenter)
        sys.raycaster.setFromCamera(sys.mouseNdc, camera)
        if (sys.raycaster.ray.intersectPlane(sys.hitPlane, sys.targetWorld)) {
          if (!sys.hasRayInit) {
            sys.mouseWorld.copy(sys.targetWorld)
            sys.prevMouseWorld.copy(sys.targetWorld)
            sys.hasRayInit = true
          }
        }
      } else if (!sys.hasRayInit) {
        sys.mouseWorld.copy(stageAnchor.cloudCenter)
        sys.prevMouseWorld.copy(stageAnchor.cloudCenter)
      }

      const lerpK = 1 - Math.exp(-14 * dt)
      sys.mouseWorld.lerp(sys.targetWorld, lerpK)
      sys.mouseVel.subVectors(sys.mouseWorld, sys.prevMouseWorld).divideScalar(dt)
      sys.prevMouseWorld.copy(sys.mouseWorld)

      sys.cloudUniforms.uMouseWorld.value.copy(sys.mouseWorld)
      sys.cloudUniforms.uMouseVelocity.value.lerp(allowWake ? sys.mouseVel : sys.mouseVel.set(0, 0, 0), 1 - Math.exp(-10 * dt))
      sys.cloudUniforms.uMouseStrength.value = sys.mouseAct
    }

    // Synchronize sculptural orbital sway from shared StageWorlds stageAnchor
    sys.cloudUniforms.uOrbit.value.copy(stageAnchor.orbit)

    // Crisp magnetic morph transition window synchronized with StageBackdrops & Rail
    const seg = Math.min(3, Math.floor(sMorph))
    const localRaw = seg === 3 && sMorph >= 4 ? 1 : clamp(sMorph - seg, 0, 1)
    const localT = seg === 3 && sMorph >= 4 ? 1 : smoothstep(0.56, 0.92, localRaw)

    if (sys.heroReady) {
      const curBuf = cloudsReady[seg]
      const nextBuf = cloudsReady[seg + 1]
      if (!curBuf) prioritizeCloud(seg)
      if (!nextBuf && (seg === 0 || localRaw > 0.05)) prioritizeCloud(seg + 1)

      if (sys.segIdx !== seg && curBuf) {
        sys.segIdx = seg
        const stride = pointCount * FLOATS_PER_POINT
        sys.curArr.set(curBuf.subarray(0, stride))
        const b = nextBuf ?? curBuf
        sys.nextArr.set(b.subarray(0, stride))
        sys.aPosCurrent.needsUpdate = true
        sys.aPosNext.needsUpdate = true
        sys.hasNext = !!nextBuf
      } else if (sys.segIdx === seg && !sys.hasNext && nextBuf) {
        const stride = pointCount * FLOATS_PER_POINT
        sys.nextArr.set(nextBuf.subarray(0, stride))
        sys.aPosNext.needsUpdate = true
        sys.hasNext = true
      }
    }

    const rimA = RIM_COLORS[seg]
    const rimB = RIM_COLORS[seg + 1]
    const midA = MID_COLORS[seg]
    const midB = MID_COLORS[seg + 1]
    const hotA = HOT_CORES[seg]
    const hotB = HOT_CORES[seg + 1]
    const colMix = smoothstep(0.52, 0.92, localRaw)
    sys.cloudUniforms.uRimColor.value.copy(rimA).lerp(rimB, colMix)
    sys.cloudUniforms.uAccent.value.copy(midA).lerp(midB, colMix)
    sys.cloudUniforms.uCoreHot.value.copy(hotA).lerp(hotB, colMix)

    sys.dustUniforms.uAccent.value.copy(sys.cloudUniforms.uAccent.value)
    sys.vigUniforms.uPhone.value = stageAnchor.phone ? 1 : 0

    const exitFrac = smoothstep(4.55, 4.95, sRaw)
    sys.cloudUniforms.uExit.value = exitFrac
    sys.vigUniforms.uExit.value = exitFrac

    const t = store.time.t
    const sAll = Math.max(sMorph, clamp(sRaw, 0, 5))
    sys.cloudUniforms.uMorphProgress.value = localT
    sys.cloudUniforms.uCurlAmp.value = isMob ? 0.55 : 1.0
    sys.cloudUniforms.uS.value = sAll
    sys.cloudUniforms.uTime.value = t
    sys.cloudUniforms.uReduced.value = reduced
    sys.cloudUniforms.uPixelRatio.value = capDpr
    sys.cloudUniforms.uViewH.value = h

    sys.dustUniforms.uTime.value = t
    sys.dustUniforms.uReduced.value = reduced
    sys.dustUniforms.uS.value = sAll
    sys.dustUniforms.uPixelRatio.value = capDpr
    sys.dustUniforms.uViewH.value = h
  })

  return (
    <>
      <primitive object={sys.vigMesh} />
      <primitive object={sys.dustPoints} />
      <primitive object={sys.cloudPoints} />
    </>
  )
}
