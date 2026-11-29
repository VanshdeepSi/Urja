// Warm-up (DESIGN.md §6.7): once every module has mounted (Warmup is the last child of the Canvas), upload the
// photo array + registered textures (initTexture), compile every material (compileAsync, KHR_parallel_shader_compile
// where available), then flag `compiled`, and after the next rendered frame flag `firstFrame` → the preloader
// crossfades into the 3D barcode.
//   registerTexture(tex) — M2 (atlas) etc.: register textures that must be on the GPU before the first frame.
//   Safe to call at any time (after warm-up it uploads immediately).
import { useEffect, useMemo } from 'react'
import { useThree, addAfterEffect } from '@react-three/fiber'
import { BufferGeometry, Float32BufferAttribute, ShaderMaterial, type Texture } from 'three'
import { store } from '../core/store'
import { reportCompile, markFirstFrame } from '../core/assets'
import { bus, gfx } from './bus'
import { BUS_GLSL } from './chunks'

const textures = new Set<Texture>()
export function registerTexture(t: Texture) {
  textures.add(t)
  if (store.flags.compiled && gfx.gl) gfx.gl.initTexture(t)
}

let started = false
export function Warmup() {
  const gl = useThree(s => s.gl), scene = useThree(s => s.scene), camera = useThree(s => s.camera)
  useEffect(() => {
    if (started) return
    started = true
    let alive = true
    const run = async () => {
      reportCompile(.1)
      await new Promise(r => setTimeout(r, 0)) // let sibling modules finish effect-time setup
      if (!alive) return
      if (bus.uPhotos.value) gl.initTexture(bus.uPhotos.value)
      textures.forEach(t => gl.initTexture(t))
      reportCompile(.35)
      // compileAsync needs KHR_parallel_shader_compile (and three warns when probing for it with get());
      // without it, a synchronous compile does the same work before the first frame.
      if (gl.extensions.has('KHR_parallel_shader_compile')) await gl.compileAsync(scene, camera)
      else gl.compile(scene, camera)
      if (!alive) return
      store.flags.compiled = true
      reportCompile(1)
      const off = addAfterEffect(() => {
        off()
        store.flags.firstFrame = true
        markFirstFrame()
      })
    }
    run().catch(err => {
      console.error('[warmup failed]', err)
      store.flags.compiled = true
      markFirstFrame()
    })
    return () => { alive = false; started = false }
  }, [gl, scene, camera])
  return store.flags.debug && /probe/.test(location.search) ? <TexProbe /> : null
}

/** ?debug&probe: the 4 photo-array layers drawn top-right in clip space (verifies upload, orientation, colour). */
function TexProbe() {
  const geo = useMemo(() => {
    const g = new BufferGeometry(), x0 = .3, x1 = .98, y0 = .62, y1 = .98
    g.setAttribute('position', new Float32BufferAttribute([x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y0, 0, x1, y1, 0, x0, y1, 0], 3))
    g.setAttribute('uv', new Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2))
    return g
  }, [])
  const mat = useMemo(() => new ShaderMaterial({
    uniforms: { ...bus },
    depthTest: false, depthWrite: false,
    vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: BUS_GLSL + /* glsl */ `varying vec2 vUv;
      void main() {
        float layer = floor(vUv.x * 4.);
        vec2 uv = vec2(fract(vUv.x * 4.), 1. - vUv.y);
        gl_FragColor = vec4(textureLod(uPhotos, vec3(uv, layer), 1.).rgb, 1.);
        #include <colorspace_fragment>
      }`,
  }), [])
  useEffect(() => () => { geo.dispose(); mat.dispose() }, [geo, mat])
  return <mesh geometry={geo} material={mat} frustumCulled={false} renderOrder={1000} />
}
