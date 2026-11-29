// The world (DESIGN.md §4.3): one fullscreen triangle with the world shader (world.glsl.ts), drawn first with no
// depth. Its 'world'-phase system ('world-fx', after the camera) drives the floodlights:
//   s rises past 2.55 → the four lamp banks strike (an HID strike, .4 s each, staggered .12 s);
//   s falls below 2.45 → they fade out (damped). Reduced motion: no flicker, a short crossfade instead.
//   Then it projects the towers and their beams through this frame's camera (beams.ts), so the shafts leave the
//   visible lamp banks under parallax and camera moves.
// The beams (and the turf's light pools) are further scaled by uFlood (F: the UDAAN palette weight). It also feeds
// the ground the akhara pit's radius (= M4's chalk circle, per layout).
import { useEffect, useMemo } from 'react'
import { BufferGeometry, Float32BufferAttribute, Mesh, ShaderMaterial, Vector2 } from 'three'
import { store } from '../../core/store'
import { LINE, lay } from '../../core/scene'
import { addSystem } from '../../core/loop'
import { damp, smoothstep } from '../../core/math'
import { TIMED, REDUCED } from '../../core/motion'
import { bus } from '../bus'
import { registerTexture } from '../Warmup'
import { WORLD_VERT, WORLD_FRAG } from './world.glsl'
import { makeNoiseTexture } from './noise'
import { camU } from './CameraRig'
import { beamU, projectFloodlights } from './beams'

export const worldU = {
  uNoise: { value: null as null | ReturnType<typeof makeNoiseTexture> },
  uBeamGeo: { value: new Vector2() },
  uDither8: { value: 0 },
  uWorldT: { value: 0 }, // the world's own clock (beam haze drift); stops under reduced motion
  uPitR: { value: LINE.circle.r[0] as number }, // the akhara pit (AADI ground) = the chalk circle's radius
}

// HID-lamp strike: flash, drop out, second strike, sag, run-up to full by TIMED.beamOn (.4 s; time-driven, §2.4)
const STRIKE = [0, 0, .025, 1, .06, .06, .1, .85, .15, .22, .23, .5, .4, 1] // (τ, level) pairs on a .4 s strike
// reduced motion: no flicker, the lamps crossfade (damp time constant: ~95% within REDUCED.fade + a frame or two)
const REDUCED_FADE = REDUCED.fade / 2.2
function strike(tau: number, i: number): number {
  if (tau <= 0) return 0
  const k = tau * (.4 / TIMED.beamOn) * (1 + .07 * (i - 1.5)) // each lamp strikes on its own clock
  if (k >= STRIKE[STRIKE.length - 2]) return 1
  let j = 0
  while (STRIKE[j + 2] < k) j += 2
  const t0 = STRIKE[j], v0 = STRIKE[j + 1], t1 = STRIKE[j + 2], v1 = STRIKE[j + 3]
  return v0 + (v1 - v0) * smoothstep(t0, t1, k)
}

export const beamState = { on: false, clock: 0, t0: 0, env: new Float32Array(4), hold: new Float32Array(4) }
function worldFx(_t: number, dt: number) {
  const s = store.stage.s, reduced = store.flags.reduced, b = beamState
  b.clock += dt // the loop's clamped dt: a hitch (or a slow renderer) plays the strike out instead of skipping it
  const t = b.clock
  if (!b.on && s > 2.55) { b.on = true; b.t0 = t }
  else if (b.on && s < 2.45) b.on = false
  let sum = 0
  for (let i = 0; i < 4; i++) {
    let e: number
    if (!b.on) e = damp(b.env[i], 0, .16, dt)
    else if (reduced) e = damp(b.env[i], 1, REDUCED_FADE, dt)
    else {
      b.hold[i] = damp(b.hold[i], 0, .12, dt) // a re-ignite never drops a lamp that was still glowing
      e = Math.max(b.hold[i], strike(t - b.t0 - TIMED.beamStagger * i, i))
    }
    if (e < 1e-4) e = 0
    b.env[i] = e
    if (!b.on || reduced) b.hold[i] = e
    sum += e
  }
  beamU.uBeam.value.set(b.env[0], b.env[1], b.env[2], b.env[3])
  worldU.uBeamGeo.value.set(sum / 4, store.view.layout === 'phone' ? 1 : 0)
  worldU.uDither8.value = store.quality.halfFloat ? 0 : 1
  worldU.uPitR.value = LINE.circle.r[lay(store.view.layout)]
  if (!reduced) worldU.uWorldT.value += dt
  projectFloodlights() // after the envelopes: a bank behind the eye gets no beam
}

export function World() {
  const { mesh, geo, mat, tex } = useMemo(() => {
    const tex = makeNoiseTexture(1) // anisotropy buys nothing here (the far ground is haze) and costs fill rate
    worldU.uNoise.value = tex
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
    const mat = new ShaderMaterial({
      name: 'World',
      uniforms: { ...bus, ...camU, ...worldU, ...beamU },
      vertexShader: WORLD_VERT,
      fragmentShader: WORLD_FRAG,
      depthTest: false,
      depthWrite: false,
    })
    const mesh = new Mesh(geo, mat)
    mesh.frustumCulled = false
    mesh.renderOrder = -1000 // first: everything else draws over the world
    mesh.matrixAutoUpdate = false
    mesh.name = 'world'
    return { mesh, geo, mat, tex }
  }, [])
  useEffect(() => { registerTexture(tex) }, [tex])
  useEffect(() => addSystem('world', worldFx, 'world-fx'), [])
  useEffect(() => () => { geo.dispose(); mat.dispose(); tex.dispose() }, [geo, mat, tex])
  return <primitive object={mesh} />
}
