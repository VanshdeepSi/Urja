// Post (DESIGN.md §4.8): ONE EffectComposer, always mounted (the scene's programs are compiled once for its linear
// render target and never again), rebuilt only when the quality tier changes (buffer type / MSAA / bloom / noise).
//   Buffers: HalfFloat with bloom, UnsignedByte (sRGB) without. MSAA: store.quality.msaa (4 / 2 at tier 3, else 0).
//   One EffectPass: Bloom (tier ≥ 2: mipmapBlur, threshold 1.0, smoothing .12, radius .7, 7 / 5 levels, intensity
//   = bus.uBloom) → Neutral tone mapping → Vignette (.4 / .3, .28 on phone) → Noise .05 (tier 3, not reduced).
//   Dithered output. Takes over rendering with a priority-1 useFrame (R3F then skips its own render).
//
// Tone mapping: the Khronos PBR Neutral shoulder (hue-preserving highlight compression + desaturation toward white),
// WITHOUT its 4% Fresnel toe. That toe subtracts up to .04 linear from every pixel (6.25x² in the shadows), which
// crushes photo shadows (navy kit → black) and lowers mid-tones by ~10 sRGB levels. Photos stay ≤ 1 linear, so
// below the knee they pass through untouched; only the HDR glow (arc, beams, sun, bloom) is compressed.
//
// After each frame the composer's input buffer is left bound as the renderer's current target, so any compile
// that runs between frames (F's Warmup compileAsync) builds the same program variant the composer renders with.
import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { HalfFloatType, UnsignedByteType, Uniform, Vector2, type Camera, type Scene, type WebGLRenderer } from 'three'
import { EffectComposer, RenderPass, EffectPass, BloomEffect, VignetteEffect, NoiseEffect, Effect, BlendFunction,
  type Pass } from 'postprocessing'
import { store, type Tier } from '../../core/store'
import { on } from '../../core/events'
import { TIERS } from '../../core/quality'
import { bus } from '../bus'
import { damp } from '../../core/math'

const NEUTRAL_FRAG = /* glsl */ `
uniform float knee;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = max(inputColor.rgb, 0.);
  float peak = max(c.r, max(c.g, c.b));
  if (peak > knee) {
    float d = 1. - knee, np = 1. - d * d / (peak + d - knee);
    c *= np / peak;
    float g = 1. - 1. / (.15 * (peak - np) + 1.);
    c = mix(c, vec3(np), g);
  }
  outputColor = vec4(c, inputColor.a);
}`

/** Neutral highlight shoulder (see the header). knee .82: photo whites (1.0) land at .91 linear (sRGB 245). */
class NeutralEffect extends Effect {
  constructor(knee = .82) {
    super('NeutralEffect', NEUTRAL_FRAG, { blendFunction: BlendFunction.SRC, uniforms: new Map([['knee', new Uniform(knee)]]) })
  }
}

interface Spec { tier: Tier; msaa: number; half: boolean; bloom: boolean; levels: number; noise: boolean }
const specOf = (): Spec => {
  const q = store.quality, t = TIERS[q.tier]
  return { tier: q.tier, msaa: q.msaa, half: q.halfFloat, bloom: q.bloom && t.bloom, levels: t.bloomLevels || 5, noise: t.noise }
}

interface Pipe {
  composer: EffectComposer
  bloom: BloomEffect | null
  vignette: VignetteEffect
  noise: NoiseEffect | null
  dispose: () => void
}

function build(gl: WebGLRenderer, scene: Scene, camera: Camera, sp: Spec): Pipe {
  const composer = new EffectComposer(gl, {
    frameBufferType: sp.half ? HalfFloatType : UnsignedByteType,
    multisampling: sp.msaa,
    depthBuffer: true,
    stencilBuffer: false,
  })
  composer.addPass(new RenderPass(scene, camera))
  const effects: Effect[] = []
  const bloom = sp.bloom
    ? new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1, luminanceSmoothing: .12, radius: .7, levels: sp.levels,
      intensity: bus.uBloom.value })
    : null
  if (bloom) effects.push(bloom)
  effects.push(new NeutralEffect())
  const vignette = new VignetteEffect({ offset: .32, darkness: .4 })
  effects.push(vignette)
  const noise = sp.noise ? new NoiseEffect({ blendFunction: BlendFunction.OVERLAY }) : null
  if (noise) { noise.blendMode.opacity.value = Math.max(grain, 0); effects.push(noise) }
  const pass = new EffectPass(camera, ...effects)
  pass.dithering = true
  composer.addPass(pass as Pass)
  fit(composer, gl)
  return { composer, bloom, vignette, noise, dispose: () => composer.dispose() }
}

/** Size the buffers to the renderer's current size × pixel ratio. Passing the renderer's own size means the
 *  composer never calls renderer.setSize, so the canvas style stays R3F's. */
const cur = new Vector2()
function fit(composer: EffectComposer, gl: WebGLRenderer) {
  gl.getSize(cur)
  composer.setSize(cur.x, cur.y, false)
}

/** Debug/QA view of the current pipeline (exposed on __urja.m3). */
export const postInfo = { tier: -1, msaa: 0, half: false, bloom: false, levels: 0, noise: false, builds: 0 }
/** Grain opacity: .05, off under reduced motion (watched live: it fades instead of switching; −1 = unset). */
const GRAIN = .05
let grain = -1

export function Post() {
  const gl = useThree(s => s.gl), scene = useThree(s => s.scene), camera = useThree(s => s.camera)
  const size = useThree(s => s.size), dpr = useThree(s => s.viewport.dpr)
  const [sp, setSp] = useState(specOf)
  useEffect(() => on('tier', () => setSp(prev => {
    const nx = specOf()
    return nx.tier === prev.tier && nx.msaa === prev.msaa && nx.half === prev.half && nx.bloom === prev.bloom ? prev : nx
  })), [])
  const pipe = useMemo(() => build(gl, scene, camera, sp), [gl, scene, camera, sp])
  useLayoutEffect(() => {
    Object.assign(postInfo, sp, { builds: postInfo.builds + 1 })
    gl.setRenderTarget(pipe.composer.inputBuffer) // see the header: compiles target the composer's variant
    return () => { gl.setRenderTarget(null); pipe.dispose() }
  }, [gl, pipe, sp])
  useLayoutEffect(() => { fit(pipe.composer, gl) }, [gl, pipe, size.width, size.height, dpr])
  useFrame((_, delta) => {
    const p = pipe, phone = store.view.layout === 'phone'
    if (p.bloom) p.bloom.intensity = bus.uBloom.value
    p.vignette.darkness = phone ? TIERS[sp.tier].vignettePhone : TIERS[sp.tier].vignette
    const gT = store.flags.reduced ? 0 : GRAIN
    grain = grain < 0 ? gT : damp(grain, gT, .25, delta)
    if (Math.abs(grain - gT) < 1e-4) grain = gT
    if (p.noise) p.noise.blendMode.opacity.value = grain
    p.composer.render(delta)
    gl.setRenderTarget(p.composer.inputBuffer)
  }, 1)
  return null
}
