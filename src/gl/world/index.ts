// M3 barrel: world, camera, particles, post (DESIGN.md §4.3–4.5, §4.8). Stage3D renders these inside the Canvas,
// in this order: CameraRig, World, …, Atmosphere, Post.
//   CameraRig  'world' system 'camera': keyframe path + slot fit + lens shift → store.cam
//   World      the fullscreen-triangle world shader + 'world-fx' (floodlight beam ignition)
//   Atmosphere one Points draw + 'physics' system 'emitter' (spin shedding, store.fx bursts)
//   Post       the always-mounted EffectComposer (renders the frame)
// QA: window.__urja.m3 = { cam(), beams(), towers(), particles(), shed(), motes(), project(), post() }.
import { store } from '../../core/store'
import { rig } from './CameraRig'
import { beamState } from './World'
import { getPool } from './emitter'
import { postInfo } from './Post'
import { bus, gfx } from '../bus'
import { worldU } from './World'
import { towerInfo } from './beams'
import { motes, projectCss } from './motesQA'

export { CameraRig } from './CameraRig'
export { World } from './World'
export { Atmosphere } from './Atmosphere'
export { Post } from './Post'

if (typeof window !== 'undefined') {
  const r3 = (x: number) => Math.round(x * 1000) / 1000
  const m3 = {
    cam: () => {
      // horizon: the image of the point at infinity straight ahead on the ground plane (from the published viewProj)
      const m = store.cam.viewProj, yaw = rig.yaw * Math.PI / 180, dx = -Math.sin(yaw), dz = -Math.cos(yaw)
      const cy = m[1] * dx + m[9] * dz, cw = m[3] * dx + m[11] * dz, H = innerHeight
      const hy = (1 - cy / cw) / 2 * (document.querySelector('.gl canvas')?.clientHeight ?? H)
      const X = (x: number) => r3((x - rig.offX) * rig.sx), Y = (y: number) => r3((y - rig.offY) * rig.sy)
      return { sCam: r3(rig.sCam), rw: r3(rig.rw), yaw: r3(rig.yaw), el: r3(rig.el), dist: r3(rig.dist), d: r3(rig.d),
        sx: r3(rig.sx), sy: r3(rig.sy), box: { x0: X(rig.box.x0), y0: Y(rig.box.y0), x1: X(rig.box.x1), y1: Y(rig.box.y1) },
        slot: { ...store.slots.wall }, horizonPx: r3(hy), horizonPct: r3(hy / H * 100),
        guard: { hz0: r3(rig.hz0), lift: r3(rig.lift), pEl: r3(rig.pEl) },
        pos: Array.from(store.cam.pos, r3), fov: store.cam.fov, ready: store.cam.ready }
    },
    beams: () => ({ on: beamState.on, env: Array.from(beamState.env, r3), flood: r3(bus.uFlood.value), era: r3(bus.uEra.value),
      mean: r3(worldU.uBeamGeo.value.x) }),
    /** The UDAAN floodlight towers as projected this frame: lamp banks and feet in CSS px (top-left origin), the
     *  beams' screen directions, presence k and whether each bank is in front of the eye. */
    towers: () => ({ k: r3(towerInfo.k), banks: towerInfo.banks.map(b => b.map(r3)), feet: towerInfo.feet.map(b => b.map(r3)),
      dirs: towerInfo.dirs.map(b => b.map(r3)), inFront: [...towerInfo.inFront] }),
    particles: () => {
      const p = getPool()
      if (!p) return null
      let alive = 0
      for (let j = 0; j < p.E; j++) if (p.death[j] > p.time) alive++
      return { ambient: p.A, emit: p.E, alive, spawned: p.spawned, time: r3(p.time), spin: r3(p.spin), gust: r3(p.gust),
        introK: r3(p.introK) }
    },
    /** Screen px of up to n live shed particles (their analytic path without the swirl), for QA. */
    shed: (n = 8) => {
      const p = getPool(), m = store.cam.viewProj, cv = document.querySelector('.gl canvas') as HTMLCanvasElement | null
      if (!p || !cv) return []
      const pos = p.aPos.array, vel = p.aVel.array, dat = p.aData.array, out: number[][] = []
      const G = [-.55, -.1, .9, 0]
      for (let j = 0; j < p.E && out.length < n; j++) {
        const i = p.A + j, age = p.time - dat[i * 4], life = dat[i * 4 + 1], k = dat[i * 4 + 2]
        if (age < 0 || age > life) continue
        const e = (1 - Math.exp(-1.1 * age)) / 1.1, dr = k > 2.5 ? .849 * age : 0
        const x = pos[i * 3] + vel[i * 3] * e - dr, y = Math.max(.004, pos[i * 3 + 1] + vel[i * 3 + 1] * e + .5 * G[k | 0] * age * age + dr)
        const z = pos[i * 3 + 2] + vel[i * 3 + 2] * e
        const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13]
        const cw = m[3] * x + m[7] * y + m[11] * z + m[15]
        out.push([r3((cx / cw + 1) / 2 * cv.clientWidth), r3((1 - cy / cw) / 2 * cv.clientHeight), r3(z), r3(age), k])
      }
      return out
    },
    post: () => ({ ...postInfo, programs: gfx.gl?.info.programs?.length ?? -1 }),
    /** The ambient motes on screen this frame (CPU mirror of the vertex shader): near-lens and far summaries, plus up to
     *  n of each with world position, CSS px, point size (CSS px), final alpha, wall-rect weight and beam mask. */
    motes: (n = 12) => {
      const all = motes(), near = all.filter(m => m.near), far = all.filter(m => !m.near)
      const stat = (l: typeof all) => ({ count: l.length, maxAlpha: r3(Math.max(0, ...l.map(m => m.alpha))),
        maxAlphaInWall: r3(Math.max(0, ...l.filter(m => m.inWall > .5).map(m => m.alpha))),
        px: l.length ? [r3(Math.min(...l.map(m => m.px))), r3(Math.max(...l.map(m => m.px)))] : [] })
      const pick = (l: typeof all) => l.slice(0, n).map(m => ({ i: m.i, world: m.world.map(r3), css: m.css.map(r3), px: r3(m.px),
        alpha: r3(m.alpha), mask: r3(m.mask) }))
      return { near: stat(near), far: stat(far), nearList: pick(near), farList: pick(far) }
    },
    /** World points → CSS px through this frame's camera (re-project stored mote positions to isolate parallax). */
    project: (pts: number[][]) => pts.map(p => { const c = projectCss(store.cam.viewProj, p[0], p[1], p[2]); return c ? c.map(r3) : null }),
  }
  const w = window as Window
  w.__urja = { ...(w.__urja as NonNullable<Window['__urja']>), m3 }
}
