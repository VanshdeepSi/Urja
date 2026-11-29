// The atmosphere (DESIGN.md §4.5): ONE Points draw — ambient era particles + the emit ring (emitter.ts), drawn
// last among the transparents (depth-tested against the wall, no depth write). Registers the 'physics'-phase
// emitter system ('emitter', after M2's wall).
import { useEffect, useMemo } from 'react'
import { AddEquation, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, Points, ShaderMaterial } from 'three'
import { addSystem } from '../../core/loop'
import { bus } from '../bus'
import { ATMO_VERT, ATMO_FRAG } from './atmosphere.glsl'
import { createPool, releasePool, emitterSystem, partU } from './emitter'
import { beamU } from './beams'

export function Atmosphere() {
  const { points, mat, pool } = useMemo(() => {
    const pool = createPool()
    const mat = new ShaderMaterial({
      name: 'Atmosphere',
      uniforms: { ...bus, ...partU, ...beamU }, // beamU: the UDAAN cones (dust shows only inside them)
      vertexShader: ATMO_VERT,
      fragmentShader: ATMO_FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: CustomBlending, // premultiplied in the shader: vec4(c·a, a·(1 − add))
      blendEquation: AddEquation,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      blendSrcAlpha: OneFactor,
      blendDstAlpha: OneMinusSrcAlphaFactor,
    })
    const points = new Points(pool.geo, mat)
    points.frustumCulled = false // positions are computed in the shader
    points.renderOrder = 40 // after the backdrop, line and trail
    points.matrixAutoUpdate = false
    points.name = 'atmosphere'
    return { points, mat, pool }
  }, [])
  useEffect(() => addSystem('physics', emitterSystem, 'emitter'), [])
  useEffect(() => () => { releasePool(pool); mat.dispose() }, [pool, mat])
  return <primitive object={points} />
}
