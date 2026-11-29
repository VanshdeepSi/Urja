// The hero monument (lead directive LD1; replaces the flat URJA backdrop): U R J A extruded from Archivo Black,
// standing on the clay behind the wall so the wall covers the R–J gap and the word reads "UR | JA" (monumentPhysics.ts
// placeMonument). Two draws: the four letters (one merged extrusion, ≈ 3.0k triangles; 1.6k at a boot tier ≤ 1) and
// their ground decal (contact shadow + the key light's cast shadow, four quads). Both are hidden (visible = false) once
// every letter is gone.
//   'monument' (physics 12, after the wall and the strips, before the emitter): steps the topple / sink springs from
//   store.stage.s and the wall's intro clock, sheds a little clay dust through store.fx on each impact, and keeps
//   store.wall.moving up while a letter moves (no 30 fps throttle mid-fall).
//   useFrame (GL only): uploads the poses, the decal rectangles and visibility.
// Reduced motion: no topple and no rise — the letters fade (damped) over s 0 → .5. No WebGL: the DOM URJA (Fallback).
// QA: window.__urja.m2.monument() → placement, poses, screen boxes of the letters at the hero camera.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { BufferAttribute, BufferGeometry, Float32BufferAttribute, NormalBlending, ShaderMaterial, Vector4, type Mesh } from 'three'
import { store } from '../../core/store'
import { addSystem } from '../../core/loop'
import { on } from '../../core/events'
import { bus, gfx } from '../bus'
import { BUS_GLSL, CHUNKS } from '../chunks'
import { registerTexture } from '../Warmup'
import { wallRt } from './driver'
import { buildMonumentGeometry, glyphMetrics, glyphMask, MASK } from './monumentGeometry'
import { LETTER_VERT, LETTER_FRAG, DECAL_VERT, DECAL_FRAG } from './monument.glsl'
import { createMonumentSim, createPlacement, placeMonument, stepMonument, extent, LETTERS, DUST_MIN, THICK, SLAB,
  type MonumentSim, type Placement } from './monumentPhysics'

const METRICS = glyphMetrics()
/** Each glyph's top above the ground, cap units (bevel included). */
const TOP = METRICS.glyphs.map(g => 1 - g.y0 + SLAB.bevelSize)

/** Runtime shared by the physics system and the renderer. */
export const monumentRt = {
  sim: createMonumentSim() as MonumentSim,
  place: createPlacement() as Placement,
  placed: false,
  /** dust bursts written (QA) */
  dust: 0,
  /** QA: draw the ground decal (contact / cast shadow) */
  decal: true,
  /** QA: hold the letters upright whatever s is (to inspect them in another era's light) */
  pin: false,
  /** the soft glyph masks (QA reads their coverage) */
  mask: null as null | { image: { data: ArrayLike<number> | null; width: number; height: number } },
}

// ---- physics ('monument', physics 12) ----------------------------------------------------------------------------
const inp = { s: 0, origin: 1, tIntro: 0, reduced: false, reveal: 0, u: monumentRt.place.u as ArrayLike<number> }
function puff(x: number, y: number, z: number, count: number) {
  const fx = store.fx, h = (fx.head % 8) * 5
  if (fx.burst[h + 3] > 0) return // that slot is still pending this frame: skip, never overwrite
  fx.burst[h] = x; fx.burst[h + 1] = y; fx.burst[h + 2] = z; fx.burst[h + 3] = count; fx.burst[h + 4] = 0 // dust
  fx.head = (fx.head + 1) % 8
  monumentRt.dust++
}
function monumentSystem(_t: number, dt: number) {
  const sim = monumentRt.sim, P = monumentRt.place
  if (!monumentRt.placed) place()
  const st = store.stage, f = store.flags
  inp.s = monumentRt.pin ? 0 : st.s; inp.origin = st.origin; inp.reduced = f.reduced; inp.reveal = wallRt.revealAll
  // the wall's intro clock: 0 before the flip-in starts, 99 on a late start (continue from what is on screen)
  inp.tIntro = wallRt.introStart === -10 ? 99 : wallRt.introStart < 0 ? 0 : wallRt.tIntro
  if (wallRt.introDone && inp.tIntro < 99) inp.tIntro = Math.max(inp.tIntro, 3)
  stepMonument(sim, inp, dt)
  if (!f.reduced) {
    const c = P.c, zp = P.z - THICK * c
    for (let i = 0; i < LETTERS; i++) {
      const g = METRICS.glyphs[i], x0 = P.x[i] + g.x0 * c, w = (g.x1 - g.x0) * c, im = sim.impact[i]
      if (im > DUST_MIN) { // the top edge slams into the clay behind it
        const n = Math.min(9, Math.round(2 + 2.2 * im)), z = zp - TOP[i] * c * 0.92
        puff(x0 + w * 0.3, 0.02, z, n); puff(x0 + w * 0.72, 0.02, z + 0.1 * c, n)
      } else if (im < -DUST_MIN) { // back down on its base
        const n = Math.min(5, Math.round(1 + 1.4 * -im))
        puff(x0 + w * 0.35, 0.02, P.z + 0.05, n); puff(x0 + w * 0.7, 0.02, P.z + 0.05, n)
      }
      if (sim.emerged[i]) { puff(x0 + w * 0.3, 0.02, P.z + 0.08, 3); puff(x0 + w * 0.7, 0.02, P.z + 0.08, 3) }
    }
  }
  if (sim.moving) store.wall.moving = true
}

function place() {
  const sl = store.slots.wallHero, size = gfx.get?.().size
  const W = size?.width || store.view.w, H = size?.height || store.view.h
  if (!(sl.h > 0 && W > 0 && H > 0)) return
  placeMonument(METRICS, { W, H, slot: sl, phone: store.view.layout === 'phone', n: store.wall.n || store.quality.slats },
    monumentRt.place)
  monumentRt.placed = true
}

// ---- decal geometry: four quads (aLetter, aCorner) ---------------------------------------------------------------
function decalGeometry() {
  const g = new BufferGeometry(), letter: number[] = [], corner: number[] = [], pos: number[] = [], idx: number[] = []
  for (let i = 0; i < LETTERS; i++) {
    for (let k = 0; k < 4; k++) { letter.push(i); corner.push(k & 1, k >> 1); pos.push(0, 0, 0) }
    const b = i * 4
    idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3)
  }
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('aLetter', new Float32BufferAttribute(letter, 1))
  g.setAttribute('aCorner', new Float32BufferAttribute(corner, 2))
  g.setIndex(new BufferAttribute(new Uint16Array(idx), 1))
  return g
}

const poses = () => Array.from({ length: LETTERS }, () => new Vector4(0, 0, 0, 0))

export function Monument() {
  const letters = useRef<Mesh>(null), decal = useRef<Mesh>(null)
  const res = useMemo(() => {
    const built = buildMonumentGeometry(store.quality.tier <= 1) // the boot tier (fixed for the session, like the slats)
    const mask = glyphMask()
    const pose = poses(), rect = poses()
    const shared = {
      uC: { value: 1 }, uZ: { value: -6 }, uOx: { value: new Vector4() }, uPose: { value: pose },
    }
    const letterMat = new ShaderMaterial({
      name: 'monument',
      uniforms: { ...bus, ...shared },
      vertexShader: BUS_GLSL + LETTER_VERT,
      fragmentShader: BUS_GLSL + CHUNKS + LETTER_FRAG,
      transparent: true, depthWrite: true, depthTest: true, blending: NormalBlending,
    })
    const maskX = new Vector4(...METRICS.glyphs.map(g => g.x0 - MASK.pad))
    const decalMat = new ShaderMaterial({
      name: 'monument-decal',
      uniforms: { ...bus, ...shared, uRect: { value: rect }, uMask: { value: mask }, uMaskX: { value: maskX },
        uSink: { value: new Vector4(1, 1, 1, 1) } },
      vertexShader: BUS_GLSL + DECAL_VERT,
      fragmentShader: BUS_GLSL + CHUNKS + DECAL_FRAG,
      transparent: true, depthWrite: false, depthTest: true, blending: NormalBlending,
    })
    return { built, mask, letterMat, decalMat, decalGeo: decalGeometry(), pose, rect }
  }, [])

  useEffect(() => { registerTexture(res.mask); monumentRt.mask = res.mask as typeof monumentRt.mask }, [res])
  useEffect(() => () => {
    res.built.geo.dispose(); res.decalGeo.dispose(); res.letterMat.dispose(); res.decalMat.dispose(); res.mask.dispose()
  }, [res])
  useEffect(() => {
    monumentRt.placed = false
    const offs = [
      addSystem('physics', monumentSystem, 'monument'),
      on('resize', () => { monumentRt.placed = false }),
    ]
    attachDebug(res.built.tris, res.built.holes)
    return () => offs.forEach(f => f())
  }, [res])

  useFrame(() => {
    const L = letters.current, D = decal.current
    if (!L || !D) return
    const sim = monumentRt.sim, P = monumentRt.place, u = res.letterMat.uniforms, c = P.c
    u.uC.value = c; u.uZ.value = P.z
    ;(u.uOx.value as Vector4).set(P.x[0], P.x[1], P.x[2], P.x[3])
    const sink = res.decalMat.uniforms.uSink.value as Vector4
    const kd = bus.uKeyDir.value, ly = Math.max(kd.y, 0.06)
    for (let i = 0; i < LETTERS; i++) {
      const ph = sim.phi[i], sk = sim.sink[i], top = TOP[i]
      const gone = sk >= 1 || sim.alpha[i] <= 2e-3
      res.pose[i].set(ph, sk * (extent(ph, top) + 0.03) * c, gone ? 0 : sim.alpha[i], 0)
      sink.setComponent(i, sk)
      // decal rectangle: the footprint (upright or lying back) ∪ the cast shadow toward −key, ≤ 4.5 caps long (the
      // shadow has faded to ~20% there)
      const g = METRICS.glyphs[i], x0 = P.x[i] + (g.x0 - MASK.pad) * c, x1 = x0 + MASK.span * c
      const zp = P.z - THICK * c, z0 = zp - (top + MASK.pad) * c * Math.min(1, ph / 1.2), z1 = P.z + 0.7 * c
      const hgt = extent(ph, top) * c
      let ox = (-kd.x / ly) * hgt, oz = (-kd.z / ly) * hgt
      const len = Math.hypot(ox, oz), cap = 4.5 * c
      if (len > cap) { ox *= cap / len; oz *= cap / len }
      res.rect[i].set(Math.min(x0, x0 + ox), Math.min(z0 - 0.2 * c, z0 + oz), Math.max(x1, x1 + ox), Math.max(z1, z1 + oz))
    }
    const show = !sim.gone || !store.flags.compiled // Warmup compiles visible objects only
    L.visible = show; D.visible = show && monumentRt.decal
  })

  return (
    <>
      <mesh ref={decal} geometry={res.decalGeo} material={res.decalMat} frustumCulled={false} renderOrder={1} />
      <mesh ref={letters} geometry={res.built.geo} material={res.letterMat} frustumCulled={false} renderOrder={2} />
    </>
  )
}

// ---- debug (window.__urja.m2.monument) ---------------------------------------------------------------------------
function attachDebug(tris: number, holes: number[]) {
  const u = window.__urja
  if (!u) return
  const r3 = (x: number) => Math.round(x * 1000) / 1000
  const m2 = (u.m2 ?? (u.m2 = {})) as Record<string, unknown>
  m2.monument = () => {
    const sim = monumentRt.sim, P = monumentRt.place, m = store.cam.viewProj, cv = document.querySelector('.gl canvas')
    const W = cv?.clientWidth ?? innerWidth, H = cv?.clientHeight ?? innerHeight
    // screen box of each letter's front face (upright pose) through the live camera
    const box = (i: number) => {
      const g = METRICS.glyphs[i], c = P.c, pts = [[g.x0, 0], [g.x1, 0], [g.x0, TOP[i]], [g.x1, TOP[i]]]
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
      for (const [gx, gy] of pts) {
        const x = P.x[i] + gx * c, y = gy * c, z = P.z
        const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], cw = m[3] * x + m[7] * y + m[11] * z + m[15]
        const sx = (cx / cw + 1) / 2 * W, sy = (1 - cy / cw) / 2 * H
        x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy)
      }
      return { x0: Math.round(x0), x1: Math.round(x1), y0: Math.round(y0), y1: Math.round(y1) }
    }
    return {
      tris, holes, c: r3(P.c), z: P.z, band: r3(P.band), pxPerU: r3(P.pxPerU), x: Array.from(P.x, r3), u: Array.from(P.u, r3),
      phi: Array.from(sim.phi, x => r3(x * 180 / Math.PI)), sink: Array.from(sim.sink, r3), alpha: Array.from(sim.alpha, r3),
      moving: sim.moving, gone: sim.gone, dust: monumentRt.dust, boxes: [0, 1, 2, 3].map(box),
      maskCover: (() => { // mean coverage of each glyph's cell (0..1)
        const im = monumentRt.mask?.image, d = im?.data
        if (!im || !d) return null
        const out = [0, 0, 0, 0], cw = im.width / 4
        for (let y = 0; y < im.height; y++) for (let x = 0; x < im.width; x++) out[Math.min(3, (x / cw) | 0)] += d[y * im.width + x]
        return out.map(v => r3(v / (255 * cw * im.height)))
      })(),
    }
  }
  /** QA: show / hide the ground decal (contact + cast shadow) to compare */
  m2.monumentDecal = (on = true) => { monumentRt.decal = on; return on }
  /** QA: pin the letters upright (true) or release them to s (false) */
  m2.monumentPin = (on = true) => { monumentRt.pin = on; return on }
}
