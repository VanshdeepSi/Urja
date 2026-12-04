// Hybrid Cinema Architectural Builders + Grounded Contact Planes & Synchronized Action -> Reaction Choreography
import {
  BufferGeometry, Group, Mesh, PlaneGeometry, ShaderMaterial, Vector3, type Material,
} from 'three'
import { clamp, smoothstep } from '../../core/math'
import { cloudLocalToWorld, evalUdaanSweetSpotLocal, stageAnchor } from './stageAnchor'
import {
  createConeMesh, createDeformableNetMat, createMistPlaneMat, createParticleCloudObject,
  createParticleStream, createReflectiveFloorMat,
} from './worldShaders'

export interface EraWorldHandle {
  group: Group
  update: (s: number, dt: number, t: number, weight: number, dpr: number, reduced: boolean) => void
  dispose: () => void
}

function seededRng(seed0: number) {
  let rs = seed0 >>> 0
  return () => {
    rs ^= rs << 13
    rs ^= rs >>> 17
    rs ^= rs << 5
    return (rs >>> 0) / 4294967296
  }
}

function makeRegistrar() {
  const disposables: { dispose(): void }[] = []
  const shaderMats: ShaderMaterial[] = []
  const mats: { mat: Material; baseOp: number }[] = []
  return {
    geo<T extends BufferGeometry>(g: T): T { disposables.push(g); return g },
    smat<T extends ShaderMaterial>(m: T): T { disposables.push(m); shaderMats.push(m); return m },
    mat<T extends Material>(m: T, baseOp = 1): T {
      disposables.push(m)
      m.transparent = true
      mats.push({ mat: m, baseOp })
      return m
    },
    setWeight(w: number, t: number, dpr: number) {
      for (let i = 0; i < shaderMats.length; i++) {
        const u = shaderMats[i].uniforms
        if (u.uWeight) u.uWeight.value = w
        if (u.uTime) u.uTime.value = t
        if (u.uDpr) u.uDpr.value = dpr
        if (u.uContactXZ) u.uContactXZ.value.set(stageAnchor.cloudCenter.x, stageAnchor.cloudCenter.z)
      }
      for (let i = 0; i < mats.length; i++) mats[i].mat.opacity = mats[i].baseOp * w
    },
    dispose() {
      for (let i = 0; i < disposables.length; i++) disposables[i].dispose()
    },
  }
}

function writeBallCluster(
  pos: Float32Array,
  seed: Float32Array,
  offset: number,
  count: number,
  center: Vector3,
  radius: number,
  offsets: { dx: number; dy: number; dz: number; br: number; sz: number }[],
  brightMul: number,
  heat: number
) {
  for (let i = 0; i < count; i++) {
    const o = offsets[i]
    const idx = offset + i
    pos[idx * 3 + 0] = center.x + o.dx * radius
    pos[idx * 3 + 1] = center.y + o.dy * radius
    pos[idx * 3 + 2] = center.z + o.dz * radius
    seed[idx * 3 + 0] = o.br * brightMul
    seed[idx * 3 + 1] = heat
    seed[idx * 3 + 2] = o.sz
  }
}

function makeBallOffsets(count: number, rnd: () => number) {
  return Array.from({ length: count }, () => {
    const u = rnd() * 2 - 1
    const th = rnd() * Math.PI * 2
    const r = Math.cbrt(rnd()) * 0.92 + 0.08
    const s = Math.sqrt(Math.max(0, 1 - u * u))
    return {
      dx: r * s * Math.cos(th),
      dy: r * u,
      dz: r * s * Math.sin(th),
      br: 0.75 + rnd() * 0.25,
      sz: 0.58 + (1 - r) * 0.72,
    }
  })
}

// ====================================================================================================================
// 00 HERO — Grounded Diagonal Night Track & Cleat Sparks (#D98A4E)
// ====================================================================================================================
export function buildHeroWorld(): EraWorldHandle {
  const group = new Group()
  const reg = makeRegistrar()
  const rnd = seededRng(0x10101)

  const floorGeo = reg.geo(new PlaneGeometry(28, 28))
  floorGeo.rotateX(-Math.PI / 2)
  const floorMat = reg.smat(createReflectiveFloorMat('#FF9E44', 0))
  const floor = new Mesh(floorGeo, floorMat)
  floor.renderOrder = 1
  group.add(floor)

  // Luminous diagonal perspective track particles parallel to the receding running track (y=0.025)
  const LANE_X = [0.25, 0.90, 1.55, 2.20, 2.85]
  const PTS_PER_LANE = 120
  const LANE_N = LANE_X.length * PTS_PER_LANE
  const laneStream = createParticleStream(LANE_N, '#FF9E44', 4.2)
  reg.geo(laneStream.geo); reg.smat(laneStream.mat)
  group.add(laneStream.points)

  // Soft warm amber volumetric mist & diagonal rim rays matching 00-hero-bg.webp
  const c1 = createConeMesh(2.5, 9.6, '#D98A4E', 0.20)
  reg.geo(c1.geo); reg.smat(c1.mat)
  c1.mesh.position.set(2.4, 3.6, -2.8)
  c1.mesh.rotation.set(0.26, 0, -0.38)
  group.add(c1.mesh)

  const mistGeo = reg.geo(new PlaneGeometry(16, 16))
  mistGeo.rotateX(-Math.PI / 2)
  const mistMat = reg.smat(createMistPlaneMat('#D98A4E', 0.16))
  const mist = new Mesh(mistGeo, mistMat)
  mist.position.set(0.9, 0.05, -1.2)
  group.add(mist)

  // Golden rubber-dust spark burst off sprinter's back cleat at y=0
  const SPARK_N = 180
  const sparks = createParticleStream(SPARK_N, '#D98A4E', 5.6)
  reg.geo(sparks.geo); reg.smat(sparks.mat)
  const sRand = Array.from({ length: SPARK_N }, () => ({
    vx: 1.5 + rnd() * 2.4,
    vy: 0.45 + rnd() * 1.9,
    vz: (rnd() - 0.5) * 1.3,
    phase: rnd(),
    size: 0.55 + rnd() * 0.85,
  }))
  group.add(sparks.points)

  const cleatLocal = new Vector3(0.88, -0.84, 0.02)
  const cleatWorld = new Vector3()

  return {
    group,
    update(s, _dt, t, weight, dpr, reduced) {
      group.visible = weight > 0.002
      if (!group.visible) return
      reg.setWeight(weight, t, dpr)
      floorMat.uniforms.uScroll.value = reduced ? 0 : s * 5.2 + t * 0.08

      // Streaming diagonal perspective track dots strictly parallel to receding backdrop track (diagX = lx - 0.14 * z)
      const streamShift = reduced ? 0 : (s * 4.8 + t * 0.14)
      let li = 0
      for (let ln = 0; ln < LANE_X.length; ln++) {
        const lx = LANE_X[ln]
        for (let k = 0; k < PTS_PER_LANE; k++, li++) {
          const zRaw = ((k / PTS_PER_LANE) * 14.0 + streamShift) % 14.0
          const z = 2.6 - zRaw
          const diagWorldX = lx - 0.14 * z
          const distFade = 1 - smoothstep(3.2, 11.2, Math.abs(z))
          const leftProtect = smoothstep(-0.6, 1.1, diagWorldX)
          laneStream.pos[li * 3 + 0] = diagWorldX
          laneStream.pos[li * 3 + 1] = 0.025
          laneStream.pos[li * 3 + 2] = z
          laneStream.seed[li * 3 + 0] = (0.42 + 0.48 * (k % 3 === 0 ? 1 : 0.45)) * distFade * (0.32 + 0.68 * leftProtect)
          laneStream.seed[li * 3 + 1] = 0.55 * distFade
          laneStream.seed[li * 3 + 2] = 0.58 + (k % 3 === 0 ? 0.36 : 0)
        }
      }
      laneStream.posAttr.needsUpdate = true
      laneStream.seedAttr.needsUpdate = true

      cloudLocalToWorld(cleatLocal, cleatWorld)
      const activeT = reduced ? 0.15 : clamp(s, 0, 1)
      const driveBurst = smoothstep(0.02, 0.55, activeT) * (1 - smoothstep(0.75, 1.0, activeT))
      for (let i = 0; i < SPARK_N; i++) {
        const sp = sRand[i]
        const age = (activeT * 2.4 + sp.phase + (reduced ? 0 : t * 0.25)) % 1
        sparks.pos[i * 3 + 0] = cleatWorld.x + sp.vx * age * (0.45 + 0.85 * driveBurst)
        sparks.pos[i * 3 + 1] = Math.max(0.02, cleatWorld.y + sp.vy * age - 1.35 * age * age)
        sparks.pos[i * 3 + 2] = cleatWorld.z + sp.vz * age
        const fade = (1 - age) * (0.38 + 0.62 * driveBurst) * (reduced ? 0.3 : 1)
        sparks.seed[i * 3 + 0] = fade
        sparks.seed[i * 3 + 1] = 1 - age
        sparks.seed[i * 3 + 2] = sp.size
      }
      sparks.posAttr.needsUpdate = true
      sparks.seedAttr.needsUpdate = true
    },
    dispose: () => reg.dispose(),
  }
}

// ====================================================================================================================
// 01 AADI — Grounded Sandstone Sanctum, Procedural Bowstring & Strict Sightline Target (#E8743B)
// ====================================================================================================================
export function buildAadiWorld(): EraWorldHandle {
  const group = new Group()
  const reg = makeRegistrar()
  const rnd = seededRng(0x20202)

  // Textured dark sandstone floor at y=0
  const floorGeo = reg.geo(new PlaneGeometry(28, 28))
  floorGeo.rotateX(-Math.PI / 2)
  const floorMat = reg.smat(createReflectiveFloorMat('#FFB067', 1))
  const floor = new Mesh(floorGeo, floorMat)
  floor.renderOrder = 1
  group.add(floor)

  // 3D Concentric Particle-Ring Target mounted onto 01-aadi-bg carved stone pillar along exact arrow sightline
  const targetGroup = new Group()
  const TGT_RING_PTS = 560
  const tPos = new Float32Array(TGT_RING_PTS * 3)
  const tSeed = new Float32Array(TGT_RING_PTS * 3)
  let ti = 0
  const ringsDef: [number, number, number, number][] = [
    [0.38, 220, 0.92, 0.35], // outer ember gold ring
    [0.26, 160, 0.96, 0.68], // middle warm ring
    [0.14, 110, 0.98, 0.88], // inner gold ring
    [0.048, 70, 1.00, 1.00], // bullseye core
  ]
  for (const [radMax, cnt, br, heat] of ringsDef) {
    for (let k = 0; k < cnt && ti < TGT_RING_PTS; k++, ti++) {
      const th = (k / cnt) * Math.PI * 2 + (rnd() - 0.5) * 0.04
      const r = radMax > 0.06 ? radMax * (0.88 + rnd() * 0.12) : radMax * Math.sqrt(rnd())
      tPos[ti * 3 + 0] = Math.cos(th) * r
      tPos[ti * 3 + 1] = Math.sin(th) * r
      tPos[ti * 3 + 2] = (rnd() - 0.5) * 0.02
      tSeed[ti * 3 + 0] = br
      tSeed[ti * 3 + 1] = heat
      tSeed[ti * 3 + 2] = radMax < 0.06 ? 1.35 : 0.92 + rnd() * 0.35
    }
  }
  const targetCloud = createParticleCloudObject(tPos, tSeed, '#FFB067', 5.2, '#FFF6DA', 0.0025)
  reg.geo(targetCloud.geo); reg.smat(targetCloud.mat)
  targetGroup.add(targetCloud.points)
  group.add(targetGroup)

  // Volumetric terracotta shafts & floor haze matching 01-aadi-bg.webp
  const c1 = createConeMesh(2.3, 9.6, '#E8743B', 0.20)
  reg.geo(c1.geo); reg.smat(c1.mat)
  c1.mesh.position.set(1.1, 4.4, -4.6)
  c1.mesh.rotation.set(0.24, 0, -0.32)
  group.add(c1.mesh)

  // Dynamic Particles: Procedural Bowstring (150) + Braziers (100) + Particle Arrow (75) + Trail (75) + Impact Burst (85)
  const STRING_N = 150
  const BRAZIER_N = 100
  const ARROW_N = 75
  const TRAIL_N = 75
  const IMPACT_N = 85
  const stream = createParticleStream(STRING_N + BRAZIER_N + ARROW_N + TRAIL_N + IMPACT_N, '#E8743B', 5.2)
  reg.geo(stream.geo); reg.smat(stream.mat)
  group.add(stream.points)

  const brazierSeeds = Array.from({ length: BRAZIER_N }, (_, idx) => ({
    x: idx % 2 === 0 ? -0.9 : 2.3,
    z: idx % 2 === 0 ? -2.4 : -2.2,
    phase: rnd(),
    spd: 0.25 + rnd() * 0.45,
    sway: rnd() * 6.28,
  }))
  const impactDirs = Array.from({ length: IMPACT_N }, () => {
    const ang = rnd() * Math.PI * 2
    const spd = 0.7 + rnd() * 2.1
    return { dx: Math.cos(ang) * spd * 0.72, dy: Math.sin(ang) * spd, dz: (rnd() - 0.3) * 1.1, sz: 0.6 + rnd() * 0.9 }
  })

  // Measured landmarks from newly extracted 01-aadi.bin (full feet + clean bow)
  const topTipLocal = new Vector3(-0.258, 0.971, 0.080)
  const botTipLocal = new Vector3(-0.181, -0.449, 0.010)
  const bowRestLocal = new Vector3(-0.626, 0.366, -0.006)
  const arrowNockLocal = new Vector3(0.080, 0.345, 0.010)
  const drawHandBaseLocal = new Vector3(0.180, 0.320, 0.020)

  const topTipW = new Vector3()
  const botTipW = new Vector3()
  const drawHandW = new Vector3()
  const bowRestW = new Vector3()
  const arrowNockW = new Vector3()
  const drawLocalTmp = new Vector3()
  const aimDir = new Vector3()
  const bullseyeWorld = new Vector3()
  const arrowPosW = new Vector3()
  const notchW = new Vector3()
  const strStraightMid = new Vector3()
  const pTmp = new Vector3()
  const pUp = new Vector3(0, 1, 0)
  const pSide = new Vector3()

  return {
    group,
    update(s, _dt, t, weight, dpr, reduced) {
      group.visible = weight > 0.002
      if (!group.visible) return
      reg.setWeight(weight, t, dpr)

      cloudLocalToWorld(topTipLocal, topTipW)
      cloudLocalToWorld(botTipLocal, botTipW)
      cloudLocalToWorld(bowRestLocal, bowRestW)
      cloudLocalToWorld(arrowNockLocal, arrowNockW)

      // Compute exact 3D arrow vector & anchor concentric particle target onto the 01-aadi-bg carved stone pillar
      aimDir.subVectors(bowRestW, arrowNockW).normalize()
      bullseyeWorld.copy(bowRestW).addScaledVector(aimDir, stageAnchor.phone ? 0.92 : 0.72)
      targetGroup.position.copy(bullseyeWorld)
      targetGroup.lookAt(bowRestW)

      const pull = smoothstep(1.02, 1.38, s) * (1 - smoothstep(1.42, 1.50, s))
      const snap = smoothstep(1.42, 1.49, s)
      drawLocalTmp.set(drawHandBaseLocal.x + 0.025 * pull, drawHandBaseLocal.y, drawHandBaseLocal.z)
      cloudLocalToWorld(drawLocalTmp, drawHandW)

      // 1. Procedural 150-point bowstring: pulls taut onto notch -> snaps straight at s=1.45
      strStraightMid.lerpVectors(topTipW, botTipW, 0.5)
      const vib = (!reduced && snap > 0.2 && s < 1.80)
        ? Math.sin((s - 1.43) * 125) * Math.exp(-(s - 1.43) * 10) * 0.035
        : 0
      notchW.lerpVectors(drawHandW, strStraightMid, snap)
      notchW.x += vib

      for (let i = 0; i < STRING_N; i++) {
        const u = i / (STRING_N - 1)
        if (u < 0.5) pTmp.lerpVectors(topTipW, notchW, u * 2)
        else pTmp.lerpVectors(notchW, botTipW, (u - 0.5) * 2)
        stream.pos[i * 3 + 0] = pTmp.x
        stream.pos[i * 3 + 1] = pTmp.y
        stream.pos[i * 3 + 2] = pTmp.z
        stream.seed[i * 3 + 0] = 0.94
        stream.seed[i * 3 + 1] = 0.85
        stream.seed[i * 3 + 2] = 0.52
      }

      // 2. Brazier embers rising from temple floor y=0
      for (let i = 0; i < BRAZIER_N; i++) {
        const idx = STRING_N + i
        const b = brazierSeeds[i]
        const cyc = (b.phase + (reduced ? 0 : t * b.spd)) % 1
        stream.pos[idx * 3 + 0] = b.x + Math.sin(cyc * 4 + b.sway) * 0.26
        stream.pos[idx * 3 + 1] = 0.05 + cyc * 3.4
        stream.pos[idx * 3 + 2] = b.z + Math.cos(cyc * 3 + b.sway) * 0.24
        stream.seed[idx * 3 + 0] = Math.sin(cyc * Math.PI) * 0.55
        stream.seed[idx * 3 + 1] = 0.35 + 0.5 * (1 - cyc)
        stream.seed[idx * 3 + 2] = 0.68
      }

      // 3. Dead-straight Arrow Launch strictly along aimDir (zero angle mismatch!) across s = 1.44 -> 1.76
      const flyT = clamp((s - 1.44) / 0.32, 0, 1)
      arrowPosW.lerpVectors(bowRestW, bullseyeWorld, flyT)
      pSide.crossVectors(aimDir, pUp).normalize()

      const arrowVis = s >= 1.15 ? (flyT >= 0.99 ? 0.72 : 1.0) : 0
      const arrLen = 0.54
      for (let i = 0; i < ARROW_N; i++) {
        const idx = STRING_N + BRAZIER_N + i
        const k = i / Math.max(1, ARROW_N - 1)
        const backDist = (1 - k) * arrLen
        const flare = k > 0.88 ? (1 - k) * 0.32 : k < 0.14 ? k * 0.25 : 0
        const sideJit = (i % 2 === 0 ? 1 : -1) * flare
        stream.pos[idx * 3 + 0] = arrowPosW.x - aimDir.x * backDist + pSide.x * sideJit
        stream.pos[idx * 3 + 1] = arrowPosW.y - aimDir.y * backDist + (i % 3 === 0 ? flare * 0.55 : 0)
        stream.pos[idx * 3 + 2] = arrowPosW.z - aimDir.z * backDist + pSide.z * sideJit
        stream.seed[idx * 3 + 0] = arrowVis * (k > 0.85 ? 1.0 : 0.88)
        stream.seed[idx * 3 + 1] = k > 0.82 ? 1.0 : 0.78
        stream.seed[idx * 3 + 2] = k > 0.88 ? 0.95 : 0.62
      }

      // 4. Arrow comet trail along exact sightline
      for (let j = 0; j < TRAIL_N; j++) {
        const idx = STRING_N + BRAZIER_N + ARROW_N + j
        const k = j / Math.max(1, TRAIL_N - 1)
        const lagT = clamp(flyT - k * 0.30, 0, 1)
        const active = flyT > 0.01 && flyT < 0.99 ? (1 - k) : 0
        stream.pos[idx * 3 + 0] = bowRestW.x + (bullseyeWorld.x - bowRestW.x) * lagT
        stream.pos[idx * 3 + 1] = bowRestW.y + (bullseyeWorld.y - bowRestW.y) * lagT + (rnd() - 0.5) * 0.02
        stream.pos[idx * 3 + 2] = bowRestW.z + (bullseyeWorld.z - bowRestW.z) * lagT
        stream.seed[idx * 3 + 0] = active * (reduced ? 0.35 : 0.95)
        stream.seed[idx * 3 + 1] = 1 - k * 0.45
        stream.seed[idx * 3 + 2] = 0.6 + 0.6 * (1 - k)
      }

      // 5. Bullseye target-ember burst on impact (s >= 1.73)
      const impT = clamp((s - 1.73) / 0.25, 0, 1)
      const impFade = impT > 0 ? Math.sin(impT * Math.PI) * (reduced ? 0.25 : 1) : 0
      for (let m = 0; m < IMPACT_N; m++) {
        const idx = STRING_N + BRAZIER_N + ARROW_N + TRAIL_N + m
        const d = impactDirs[m]
        stream.pos[idx * 3 + 0] = bullseyeWorld.x + d.dx * impT
        stream.pos[idx * 3 + 1] = bullseyeWorld.y + d.dy * impT - 0.5 * impT * impT
        stream.pos[idx * 3 + 2] = bullseyeWorld.z + d.dz * impT
        stream.seed[idx * 3 + 0] = impFade
        stream.seed[idx * 3 + 1] = 1 - impT * 0.35
        stream.seed[idx * 3 + 2] = d.sz
      }

      stream.posAttr.needsUpdate = true
      stream.seedAttr.needsUpdate = true
    },
    dispose: () => reg.dispose(),
  }
}

// ====================================================================================================================
// 02 VIRASAT — Grounded Astroturf, Clean Backlit Goal Frame (NO Keeper) & Exact J-Hook Ball (#7C7FE6)
// ====================================================================================================================
export function buildVirasatWorld(): EraWorldHandle {
  const group = new Group()
  const reg = makeRegistrar()
  const rnd = seededRng(0x30303)

  // Grounded twilight-indigo astroturf with D-circle, penalty spot & sideline at y=0
  const floorGeo = reg.geo(new PlaneGeometry(28, 28))
  floorGeo.rotateX(-Math.PI / 2)
  const floorMat = reg.smat(createReflectiveFloorMat('#00D8FF', 2))
  const floor = new Mesh(floorGeo, floorMat)
  floor.renderOrder = 1
  group.add(floor)

  const c1 = createConeMesh(2.6, 10.0, '#00D8FF', 0.20)
  reg.geo(c1.geo); reg.smat(c1.mat)
  c1.mesh.position.set(-1.6, 3.8, -3.5)
  c1.mesh.rotation.set(0.22, 0, 0.22)
  group.add(c1.mesh)

  const mistGeo = reg.geo(new PlaneGeometry(16, 16))
  mistGeo.rotateX(-Math.PI / 2)
  const mistMat = reg.smat(createMistPlaneMat('#7C7FE6', 0.14))
  const mist = new Mesh(mistGeo, mistMat)
  mist.position.set(-0.2, 0.06, -2.0)
  group.add(mist)

  // Crisp backlit architectural 3D Goal Frame locked directly over 02-virasat-bg midground-left goal (y = 0)
  const goalCenter = new Vector3(-0.82, 0.0, -7.2)
  const goalGroup = new Group()
  goalGroup.position.copy(goalCenter)
  goalGroup.rotation.y = 0.08

  const goalW = 1.18, goalH = 0.72, goalD = 0.42
  const FRAME_PTS = 360
  const frPos = new Float32Array(FRAME_PTS * 3)
  const frSeed = new Float32Array(FRAME_PTS * 3)
  for (let i = 0; i < FRAME_PTS; i++) {
    let x = 0, y = 0, z = 0
    if (i < 80) {
      x = -goalW / 2; y = (i / 79) * goalH
    } else if (i < 160) {
      x = goalW / 2; y = ((i - 80) / 79) * goalH
    } else if (i < 270) {
      x = -goalW / 2 + ((i - 160) / 109) * goalW; y = goalH
    } else if (i < 320) {
      // Back base rails & diagonal support struts
      const sgn = i % 2 === 0 ? -1 : 1
      const u = ((i - 270) / 49)
      x = sgn * (goalW / 2)
      y = u * goalH * 0.95
      z = -goalD * (1 - u * 0.85)
    } else {
      // Back crossbar along turf rear
      const u = (i - 320) / 39
      x = -goalW / 2 + u * goalW; y = 0.02; z = -goalD
    }
    frPos[i * 3 + 0] = x
    frPos[i * 3 + 1] = y
    frPos[i * 3 + 2] = z
    frSeed[i * 3 + 0] = 0.94
    frSeed[i * 3 + 1] = 0.80
    frSeed[i * 3 + 2] = 0.78
  }
  const framePts = createParticleCloudObject(frPos, frSeed, '#00E5FF', 5.2, '#FFFFFF', 0.001)
  reg.geo(framePts.geo); reg.smat(framePts.mat)
  goalGroup.add(framePts.points)

  // Deformable vertex-ripple glowing net lines behind the architectural posts (NO goalkeeper)
  const netGeo = reg.geo(new PlaneGeometry(goalW, goalH, 26, 15))
  const netMat = reg.smat(createDeformableNetMat('#3BE6FF'))
  netMat.uniforms.uImpactPos.value.set(-0.62, 0.36, 0)
  const netMesh = new Mesh(netGeo, netMat)
  netMesh.position.set(0, goalH / 2, -goalD * 0.48)
  goalGroup.add(netMesh)
  group.add(goalGroup)

  // Glowing Particle Hockey Ball (140 pts) + Comet Trail (110 pts) nestled in exact J-hook pocket
  const BALL_N = 140
  const TRAIL_N = 110
  const ballStream = createParticleStream(BALL_N + TRAIL_N, '#00E5FF', 6.0)
  reg.geo(ballStream.geo); reg.smat(ballStream.mat)
  group.add(ballStream.points)
  const ballOffsets = makeBallOffsets(BALL_N, rnd)

  const hookLocal = new Vector3(-0.95, -0.45, 0.03)
  const hookWorld = new Vector3()
  const netTopLeftWorld = new Vector3(goalCenter.x - 0.18, goalH * 0.72, goalCenter.z - 0.08)
  const bPos = new Vector3()
  const pTmp = new Vector3()

  return {
    group,
    update(s, _dt, t, weight, dpr, reduced) {
      group.visible = weight > 0.002
      if (!group.visible) return
      reg.setWeight(weight, t, dpr)

      cloudLocalToWorld(hookLocal, hookWorld)
      const flickT = clamp((s - 2.25) / 0.55, 0, 1)

      const evalBall = (u: number, out: Vector3) => {
        out.lerpVectors(hookWorld, netTopLeftWorld, u)
        out.y += Math.sin(u * Math.PI) * 0.38
      }
      evalBall(flickT, bPos)
      writeBallCluster(ballStream.pos, ballStream.seed, 0, BALL_N, bPos, 0.072, ballOffsets, 1.0, 0.88)

      for (let i = 0; i < TRAIL_N; i++) {
        const idx = BALL_N + i
        const k = i / Math.max(1, TRAIL_N - 1)
        const u = clamp(flickT - k * 0.25, 0, 1)
        evalBall(u, pTmp)
        const vis = flickT > 0.008 ? (1 - k) * (1 - smoothstep(0.92, 1.0, flickT) * 0.65) : 0
        ballStream.pos[idx * 3 + 0] = pTmp.x + (rnd() - 0.5) * 0.025 * k
        ballStream.pos[idx * 3 + 1] = pTmp.y + (rnd() - 0.5) * 0.025 * k
        ballStream.pos[idx * 3 + 2] = pTmp.z
        ballStream.seed[idx * 3 + 0] = vis * (reduced ? 0.35 : 0.95)
        ballStream.seed[idx * 3 + 1] = 1 - k * 0.55
        ballStream.seed[idx * 3 + 2] = 0.6 + 0.6 * (1 - k)
      }
      ballStream.posAttr.needsUpdate = true
      ballStream.seedAttr.needsUpdate = true

      const hitAge = clamp((s - 2.74) / 0.36, 0, 1)
      netMat.uniforms.uImpactStrength.value = hitAge > 0 ? Math.sin(hitAge * Math.PI) * (reduced ? 0.25 : 1.0) : 0
    },
    dispose: () => reg.dispose(),
  }
}

// ====================================================================================================================
// 03 UDAAN — Grounded Pitch Crease, Stadium Beams & Exact Bat-Face Ball Collision (#5B9BF2)
// ====================================================================================================================
export function buildUdaanWorld(): EraWorldHandle {
  const group = new Group()
  const reg = makeRegistrar()
  const rnd = seededRng(0x40404)

  // Grounded cricket pitch & white popping crease at y=0 directly under batsman boots
  const floorGeo = reg.geo(new PlaneGeometry(28, 28))
  floorGeo.rotateX(-Math.PI / 2)
  const floorMat = reg.smat(createReflectiveFloorMat('#DCE6F5', 3))
  const floor = new Mesh(floorGeo, floorMat)
  floor.renderOrder = 1
  group.add(floor)

  // Electric-blue atmospheric stadium cones syncing with 03-udaan-bg.webp floodlights
  const cones: [number, number, number, number][] = [
    [1.6, 4.4, -4.6, -0.18],
    [3.8, 4.1, -3.6, -0.32],
  ]
  for (const [bx, by, bz, rz] of cones) {
    const c = createConeMesh(2.4, 9.6, '#5B9BF2', 0.18)
    reg.geo(c.geo); reg.smat(c.mat)
    c.mesh.position.set(bx, by * 0.72, bz)
    c.mesh.rotation.set(0.28, 0, rz)
    group.add(c.mesh)
  }

  // Crimson-Silver Particle Cricket Ball (150) + Trail (100) + Silver-Gold Spark Explosion (120)
  const BALL_N = 150
  const TRAIL_N = 100
  const IMPACT_N = 120
  const stream = createParticleStream(BALL_N + TRAIL_N + IMPACT_N, '#FF684A', 7.2)
  reg.geo(stream.geo); reg.smat(stream.mat)
  group.add(stream.points)
  const ballOffsets = makeBallOffsets(BALL_N, rnd)

  const impactDirs = Array.from({ length: IMPACT_N }, () => {
    const theta = rnd() * Math.PI * 2
    const phi = rnd() * Math.PI - Math.PI / 2
    const spd = 0.85 + rnd() * 2.3
    return { dx: Math.cos(theta) * Math.cos(phi) * spd, dy: Math.sin(phi) * spd, dz: Math.sin(theta) * spd * 0.6, sz: 0.65 + rnd() }
  })

  const pStrikeWorld = new Vector3()
  const pInStart = new Vector3(-0.22, 0.44, -4.60)
  const pOutEnd = new Vector3(-2.65, 3.65, -2.80)
  const rotatedLocal = new Vector3()
  const ballVec = new Vector3()
  const tmp = new Vector3()

  return {
    group,
    update(s, _dt, t, weight, dpr, reduced) {
      group.visible = weight > 0.002
      if (!group.visible) return
      reg.setWeight(weight, t, dpr)

      // Exact rotated cover-drive cricket bat sweet spot at impact moment s = 3.45
      evalUdaanSweetSpotLocal(reduced ? 3.00 : 3.45, rotatedLocal)
      cloudLocalToWorld(rotatedLocal, pStrikeWorld)

      const evalBall = (sv: number, out: Vector3) => {
        if (sv <= 3.45) {
          const u = clamp((sv - 3.05) / 0.40, 0, 1)
          out.lerpVectors(pInStart, pStrikeWorld, u)
          out.y += Math.sin(u * Math.PI) * 0.22
        } else {
          const u = clamp((sv - 3.45) / 0.45, 0, 1)
          out.lerpVectors(pStrikeWorld, pOutEnd, u)
          out.y += Math.sin(u * Math.PI) * 0.62
        }
      }

      evalBall(s, ballVec)
      const ballVis = s >= 3.02 ? 1 : 0
      writeBallCluster(stream.pos, stream.seed, 0, BALL_N, ballVec, 0.095, ballOffsets, ballVis, s >= 3.45 ? 0.96 : 0.65)

      for (let i = 0; i < TRAIL_N; i++) {
        const idx = BALL_N + i
        const k = i / Math.max(1, TRAIL_N - 1)
        evalBall(s - k * 0.14, tmp)
        const vis = s >= 3.05 ? (1 - k) * (reduced ? 0.35 : 0.95) : 0
        stream.pos[idx * 3 + 0] = tmp.x
        stream.pos[idx * 3 + 1] = tmp.y
        stream.pos[idx * 3 + 2] = tmp.z
        stream.seed[idx * 3 + 0] = vis
        stream.seed[idx * 3 + 1] = s >= 3.45 ? 0.95 - k * 0.35 : 0.55
        stream.seed[idx * 3 + 2] = 0.65 + 0.65 * (1 - k)
      }

      const expT = clamp((s - 3.44) / 0.36, 0, 1)
      const expFade = expT > 0 ? Math.sin(expT * Math.PI) * (reduced ? 0.25 : 1) : 0
      for (let j = 0; j < IMPACT_N; j++) {
        const idx = BALL_N + TRAIL_N + j
        const d = impactDirs[j]
        stream.pos[idx * 3 + 0] = pStrikeWorld.x + d.dx * expT
        stream.pos[idx * 3 + 1] = pStrikeWorld.y + d.dy * expT - 0.78 * expT * expT
        stream.pos[idx * 3 + 2] = pStrikeWorld.z + d.dz * expT
        stream.seed[idx * 3 + 0] = expFade
        stream.seed[idx * 3 + 1] = 1 - expT * 0.25
        stream.seed[idx * 3 + 2] = d.sz
      }

      stream.posAttr.needsUpdate = true
      stream.seedAttr.needsUpdate = true
    },
    dispose: () => reg.dispose(),
  }
}

// ====================================================================================================================
// 04 VIJAY — Grounded Terracotta Runway & Foul Line, Particle Coliseum Halo & Detached Javelin (#E3AC4F)
// ====================================================================================================================
export function buildVijayWorld(): EraWorldHandle {
  const group = new Group()
  const reg = makeRegistrar()
  const rnd = seededRng(0x50505)

  // Grounded terracotta runway + crisp white curved foul-line arc directly in front of braced front foot
  const floorGeo = reg.geo(new PlaneGeometry(30, 30))
  floorGeo.rotateX(-Math.PI / 2)
  const floorMat = reg.smat(createReflectiveFloorMat('#FFD700', 4))
  const floor = new Mesh(floorGeo, floorMat)
  floor.renderOrder = 1
  group.add(floor)

  // Grand Overhead Particle Coliseum Halo + Floor Sector Distance Glow Particles
  const HALO_RING_PTS = 960
  const FLOOR_ARC_PTS = 420
  const TOTAL_ARCH = HALO_RING_PTS + FLOOR_ARC_PTS
  const vPos = new Float32Array(TOTAL_ARCH * 3)
  const vSeed = new Float32Array(TOTAL_ARCH * 3)
  let vi = 0

  const haloCenter = new Vector3(0.35, 3.35, -3.8)
  const haloTilt = Math.PI * 0.42
  const cTilt = Math.cos(haloTilt), sTilt = Math.sin(haloTilt)

  for (let k = 0; k < 640 && vi < HALO_RING_PTS; k++, vi++) {
    const a = (k / 640) * Math.PI * 2 + (rnd() - 0.5) * 0.02
    const bandR = 4.2 + (rnd() - 0.5) * 0.14
    const lx = Math.cos(a) * bandR
    const ly = Math.sin(a) * bandR
    const lz = (rnd() - 0.5) * 0.10
    vPos[vi * 3 + 0] = haloCenter.x + lx
    vPos[vi * 3 + 1] = haloCenter.y + ly * cTilt - lz * sTilt
    vPos[vi * 3 + 2] = haloCenter.z + ly * sTilt + lz * cTilt
    vSeed[vi * 3 + 0] = 0.72 + rnd() * 0.28
    vSeed[vi * 3 + 1] = 0.78 + rnd() * 0.22
    vSeed[vi * 3 + 2] = 1.05 + rnd() * 0.55
  }
  for (let pod = 0; pod < 32; pod++) {
    const a = (pod / 32) * Math.PI * 2
    const cx = Math.cos(a) * 4.4
    const cy = Math.sin(a) * 4.4
    for (let p = 0; p < 10 && vi < HALO_RING_PTS; p++, vi++) {
      const lx = cx + (rnd() - 0.5) * 0.14
      const ly = cy + (rnd() - 0.5) * 0.14
      const lz = 0.06 + (rnd() - 0.5) * 0.08
      vPos[vi * 3 + 0] = haloCenter.x + lx
      vPos[vi * 3 + 1] = haloCenter.y + ly * cTilt - lz * sTilt
      vPos[vi * 3 + 2] = haloCenter.z + ly * sTilt + lz * cTilt
      vSeed[vi * 3 + 0] = 1.0
      vSeed[vi * 3 + 1] = 0.98
      vSeed[vi * 3 + 2] = p < 3 ? 2.15 : 1.35
    }
  }

  const arcRadii = [3.6, 5.4, 7.4]
  for (const r of arcRadii) {
    for (let k = 0; k < 100 && vi < TOTAL_ARCH; k++, vi++) {
      const ang = -0.1 + (k / 99) * 1.45
      vPos[vi * 3 + 0] = 0.95 - Math.cos(ang) * r
      vPos[vi * 3 + 1] = 0.025
      vPos[vi * 3 + 2] = 0.25 - Math.sin(ang) * r
      vSeed[vi * 3 + 0] = 0.42 + rnd() * 0.35
      vSeed[vi * 3 + 1] = 0.72
      vSeed[vi * 3 + 2] = 0.62 + (k % 5 === 0 ? 0.35 : 0)
    }
  }
  for (; vi < TOTAL_ARCH; vi++) {
    const side = vi % 2 === 0 ? -0.05 : 1.32
    const r = 1.8 + rnd() * 7.2
    vPos[vi * 3 + 0] = 0.95 - Math.cos(side) * r
    vPos[vi * 3 + 1] = 0.025
    vPos[vi * 3 + 2] = 0.25 - Math.sin(side) * r
    vSeed[vi * 3 + 0] = 0.52
    vSeed[vi * 3 + 1] = 0.8
    vSeed[vi * 3 + 2] = 0.7
  }

  const coliseumCloud = createParticleCloudObject(vPos, vSeed, '#FFD700', 6.8, '#FFF9D6', 0.004)
  reg.geo(coliseumCloud.geo); reg.smat(coliseumCloud.mat)
  group.add(coliseumCloud.points)

  const mistGeo = reg.geo(new PlaneGeometry(18, 18))
  mistGeo.rotateX(-Math.PI / 2)
  const mistMat = reg.smat(createMistPlaneMat('#E3AC4F', 0.14))
  const mist = new Mesh(mistGeo, mistMat)
  mist.position.set(0.2, 0.06, -2.0)
  group.add(mist)

  const RIBBON_N = 180
  const ribbon = createParticleStream(RIBBON_N, '#F5BD56', 7.2)
  reg.geo(ribbon.geo); reg.smat(ribbon.mat)
  group.add(ribbon.points)

  const javCenter = new Vector3(0.28, 0.54, 0.06)
  const javTailLocal = new Vector3(0.32, 0.52, 0.07)
  const localTmp = new Vector3()
  const worldTmp = new Vector3()

  const evalDetachedJavTail = (sv: number, out: Vector3) => {
    const throwT = smoothstep(4.12, 4.62, sv)
    const flyCont = throwT + 0.35 * smoothstep(4.62, 4.95, sv)
    const ang = -0.10 * flyCont
    const cA = Math.cos(ang), sA = Math.sin(ang)
    const rx = javCenter.x + (javTailLocal.x - javCenter.x) * cA - (javTailLocal.y - javCenter.y) * sA
    const ry = javCenter.y + (javTailLocal.x - javCenter.x) * sA + (javTailLocal.y - javCenter.y) * cA
    const sinArc = Math.sin(clamp(flyCont, 0, 1) * Math.PI) * 0.34
    localTmp.set(
      rx - 3.05 * flyCont,
      ry + 1.28 * flyCont + sinArc - 0.38 * flyCont * flyCont,
      javTailLocal.z - 1.95 * flyCont
    )
    cloudLocalToWorld(localTmp, out)
  }

  return {
    group,
    update(s, _dt, t, weight, dpr, reduced) {
      group.visible = weight > 0.002
      if (!group.visible) return
      reg.setWeight(weight, t, dpr)

      const throwT = smoothstep(4.12, 4.62, s)
      for (let i = 0; i < RIBBON_N; i++) {
        const k = i / Math.max(1, RIBBON_N - 1)
        const lagS = Math.max(4.12, s - k * 0.24)
        evalDetachedJavTail(lagS, worldTmp)
        const vis = throwT > 0.01 ? (1 - k) * (1 - smoothstep(0.92, 1.0, throwT) * 0.7) : 0
        ribbon.pos[i * 3 + 0] = worldTmp.x + (rnd() - 0.5) * 0.035 * k
        ribbon.pos[i * 3 + 1] = worldTmp.y + (rnd() - 0.5) * 0.035 * k
        ribbon.pos[i * 3 + 2] = worldTmp.z
        ribbon.seed[i * 3 + 0] = vis * (reduced ? 0.35 : 0.95)
        ribbon.seed[i * 3 + 1] = 1 - k * 0.5
        ribbon.seed[i * 3 + 2] = 0.6 + 0.75 * (1 - k)
      }
      ribbon.posAttr.needsUpdate = true
      ribbon.seedAttr.needsUpdate = true
    },
    dispose: () => reg.dispose(),
  }
}
