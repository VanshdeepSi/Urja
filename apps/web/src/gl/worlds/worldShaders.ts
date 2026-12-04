// Shared shaders, procedural textures, and geometry helpers for the 5 3D architectural StageWorlds.
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, ConeGeometry, DoubleSide,
  NormalBlending, Points, ShaderMaterial, Vector2, Vector3,
} from 'three'

export type FloorMode = 0 | 1 | 2 | 3 | 4

export function createVolumetricConeMat(hex: string, maxAlpha = 0.24): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uColor: { value: new Color(hex) },
      uOpacity: { value: maxAlpha },
      uWeight: { value: 1 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uWeight;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        float fresnel = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.75);
        float lenFade = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.45, vUv.y);
        float beamPulse = 0.90 + 0.10 * sin(uTime * 0.8 + vUv.x * 6.283);
        float a = fresnel * lenFade * uOpacity * uWeight * beamPulse;
        if (a <= 0.002) discard;
        gl_FragColor = vec4(uColor * a * 1.35, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
  })
}

export function createConeMesh(
  radiusBottom: number,
  height: number,
  colorHex: string,
  opacity = 0.22
): { mesh: import('three').Mesh; geo: ConeGeometry; mat: ShaderMaterial } {
  const geo = new ConeGeometry(radiusBottom, height, 32, 1, true)
  const mat = createVolumetricConeMat(colorHex, opacity)
  const { Mesh } = requireThreeMesh()
  const mesh = new Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = 4
  return { mesh, geo, mat }
}

// Keep TypeScript synchronous import clean
import { Mesh } from 'three'
function requireThreeMesh() {
  return { Mesh }
}

export function createReflectiveFloorMat(accentHex: string, mode: FloorMode): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uAccent: { value: new Color(accentHex) },
      uMode: { value: mode },
      uScroll: { value: 0 },
      uTime: { value: 0 },
      uWeight: { value: 1 },
      uContactXZ: { value: new Vector2(1.0, 0.0) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uAccent;
      uniform float uMode;
      uniform float uScroll;
      uniform float uTime;
      uniform float uWeight;
      uniform vec2 uContactXZ;
      varying vec3 vWorldPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec2 xz = vWorldPos.xz;
        vec2 dFoot = xz - uContactXZ;
        float footDist = length(dFoot * vec2(0.82, 1.45));
        float dist = length(xz - vec2(uContactXZ.x * 0.45, -1.2));
        float horizonFade = 1.0 - smoothstep(4.2, 10.5, dist);
        // Protect left 42% copy side smoothly in world X
        float leftProtect = smoothstep(-3.2, 0.3, xz.x);

        // Shared Grounded Contact Base directly under the athlete's feet: dark shadow + era-colored point-light rim puddle
        float contactShadow = exp(-footDist * footDist * 1.15);
        float rimGlow = exp(-abs(footDist - 0.78) * 3.8) * 0.34 + exp(-footDist * footDist * 1.45) * 0.38;

        vec3 base = vec3(0.014, 0.012, 0.012);
        vec3 glow = uAccent * rimGlow * (0.90 + 0.10 * sin(uTime * 2.2));
        float lineMask = 0.0;

        if (uMode < 0.5) {
          // 00 HERO: diagonal right-to-left perspective amber track lanes along sprinter forward-left drive (diagX = x - 0.42*z)
          float diagX = xz.x - 0.42 * xz.y;
          float lanePattern = abs(fract(diagX * 1.42 - 0.35) - 0.5);
          float laneLine = smoothstep(0.022, 0.005, lanePattern) * smoothstep(-1.4, 3.8, xz.x) * smoothstep(2.6, -3.5, xz.y);
          float dashes = smoothstep(0.32, 0.68, sin(xz.y * 2.4 + uScroll * 4.5));
          base = vec3(0.012, 0.009, 0.008);
          glow += uAccent * laneLine * (0.48 + 0.52 * dashes) * 1.15;
          lineMask = laneLine;
        } else if (uMode < 1.5) {
          // 01 AADI: subtle warm firelight ember puddle directly under bare archer feet
          base = vec3(0.015, 0.010, 0.008);
          float pool = exp(-length(dFoot * vec2(0.9, 1.3)) * 1.25);
          glow += uAccent * pool * (0.28 + 0.06 * sin(uTime * 3.2));
        } else if (uMode < 2.5) {
          // 02 VIRASAT: subtle twilight D-circle & wet turf contact glow (lets 02-virasat-bg shine through)
          float goalArcD = abs(length(xz - vec2(-0.72, -2.85)) - 2.35);
          float dCircle = smoothstep(0.022, 0.006, goalArcD) * step(xz.y, -0.35);
          base = vec3(0.008, 0.012, 0.024);
          lineMask = clamp(dCircle, 0.0, 1.0);
          glow += mix(uAccent, vec3(0.95, 0.96, 1.0), 0.72) * lineMask * 0.68;
        } else if (uMode < 3.5) {
          // 03 UDAAN: soft silver-white stadium floor puddle directly under cover-drive boots (cleanly reveals 03-udaan-bg pitch)
          float creaseGlow = smoothstep(0.022, 0.005, abs(xz.y - (uContactXZ.y + 0.08))) * (1.0 - smoothstep(1.05, 1.45, abs(xz.x - 0.55)));
          base = vec3(0.008, 0.012, 0.014);
          lineMask = creaseGlow * 0.28;
          glow += vec3(0.90, 0.94, 0.98) * lineMask * 0.45;
        } else {
          // 04 VIJAY: Tokyo Olympic Gold rim puddle directly below thrower on the terracotta runway
          float sectorEdge = smoothstep(0.014, 0.004, abs(abs(xz.y) - 0.34 * max(0.0, -(xz.x - (uContactXZ.x - 0.72))))) * step(xz.x, uContactXZ.x - 0.72);
          base = vec3(0.012, 0.010, 0.008);
          lineMask = sectorEdge * 0.45;
          glow += mix(uAccent, vec3(1.0, 0.97, 0.92), 0.75) * lineMask * 0.65;
        }

        vec3 shadowed = mix(base, vec3(0.004, 0.004, 0.005), contactShadow * 0.85);
        vec3 col = (shadowed * contactShadow + glow * (0.42 + 0.58 * leftProtect)) * horizonFade;
        float baseAlpha = max(contactShadow * 0.72, max(rimGlow * horizonFade * 0.55, lineMask * horizonFade * 0.78));
        float alpha = clamp(baseAlpha, 0.0, 0.88) * uWeight;
        if (alpha <= 0.003) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
  })
}

export function createMistPlaneMat(hex: string, opacity = 0.28): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uColor: { value: new Color(hex) },
      uOpacity: { value: opacity },
      uTime: { value: 0 },
      uWeight: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      uniform float uWeight;
      varying vec2 vUv;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
      }
      float fbm(vec2 p) {
        return 0.55 * noise(p) + 0.30 * noise(p * 2.1 + 3.1) + 0.15 * noise(p * 4.3 - 1.7);
      }
      void main() {
        vec2 p = vUv * 4.5 + vec2(uTime * 0.08, -uTime * 0.05);
        float m = fbm(p);
        float radial = 1.0 - smoothstep(0.18, 0.50, length(vUv - 0.5));
        float a = smoothstep(0.32, 0.85, m) * radial * uOpacity * uWeight;
        if (a <= 0.002) discard;
        gl_FragColor = vec4(uColor * a, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
  })
}

export function createDeformableNetMat(hex: string): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uColor: { value: new Color(hex) },
      uImpactPos: { value: new Vector3(-0.55, 0.35, 0.0) },
      uImpactStrength: { value: 0 },
      uWeight: { value: 1 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform vec3 uImpactPos;
      uniform float uImpactStrength;
      uniform float uTime;
      varying vec2 vUv;
      varying float vRipple;
      void main() {
        vUv = uv;
        vec3 p = position;
        float d = length(p.xy - uImpactPos.xy);
        float ripple = exp(-d * 2.2) * uImpactStrength * (0.75 + 0.25 * sin(d * 14.0 - uTime * 18.0));
        p.z -= ripple * 0.38;
        vRipple = ripple;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uWeight;
      varying vec2 vUv;
      varying float vRipple;
      void main() {
        float gx = smoothstep(0.08, 0.0, abs(fract(vUv.x * 26.0) - 0.5));
        float gy = smoothstep(0.08, 0.0, abs(fract(vUv.y * 14.0) - 0.5));
        float meshGrid = max(gx, gy);
        float a = meshGrid * (0.48 + 0.52 * vRipple) * uWeight;
        if (a <= 0.003) discard;
        vec3 col = mix(uColor, vec3(1.0), 0.55 + 0.45 * vRipple);
        gl_FragColor = vec4(col * a, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: NormalBlending,
  })
}

export function createParticleCloudObject(
  positions: Float32Array,
  seeds: Float32Array,
  hex: string,
  sizePx = 4.6,
  hotHex = '#FFF5DC',
  shimmerAmp = 0.008
): { points: Points; geo: BufferGeometry; mat: ShaderMaterial } {
  const geo = new BufferGeometry()
  geo.setAttribute('position', new BufferAttribute(positions, 3))
  geo.setAttribute('aSeed', new BufferAttribute(seeds, 3)) // [bright, heatMix, sizeMul]

  const mat = new ShaderMaterial({
    uniforms: {
      uColor: { value: new Color(hex) },
      uHot: { value: new Color(hotHex) },
      uSize: { value: sizePx },
      uWeight: { value: 1 },
      uDpr: { value: 1 },
      uTime: { value: 0 },
      uShimmer: { value: shimmerAmp },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aSeed;
      uniform float uSize;
      uniform float uDpr;
      uniform float uTime;
      uniform float uShimmer;
      varying float vBright;
      varying float vHeat;
      varying float vBokeh;
      void main() {
        vec3 p = position;
        if (uShimmer > 0.0001) {
          float ph = uTime * (0.9 + aSeed.x * 1.4) + position.x * 3.1 + position.y * 2.7;
          p += vec3(sin(ph), cos(ph * 0.85), sin(ph * 1.1)) * uShimmer;
        }
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float dist = max(1.2, -mv.z);
        float near = smoothstep(5.8, 3.0, dist);
        vBright = aSeed.x;
        vHeat = aSeed.y;
        vBokeh = near * 0.55;
        gl_PointSize = clamp(0.76 * uSize * aSeed.z * (0.65 + 0.55 * vBright) * (5.8 / dist) * uDpr, 1.1, 16.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform vec3 uHot;
      uniform float uWeight;
      varying float vBright;
      varying float vHeat;
      varying float vBokeh;
      void main() {
        float a0 = vBright * uWeight;
        if (a0 <= 0.004) discard;
        vec2 p = (gl_PointCoord - 0.5) * 2.0;
        float d2 = dot(p, p);
        if (d2 > 1.0) discard;
        float halo = exp(-d2 * mix(4.2, 2.2, vBokeh)) * (1.0 - d2);
        float core = smoothstep(mix(0.36, 0.58, vBokeh), 0.0, sqrt(d2));
        vec3 col = mix(uColor, uHot, clamp(vHeat + core * 0.26, 0.0, 1.0));
        float a = (halo * 0.46 + core * 0.54) * a0;
        gl_FragColor = vec4(col * a * 1.12, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  })

  const points = new Points(geo, mat)
  points.frustumCulled = false
  points.renderOrder = 20
  return { points, geo, mat }
}

export interface ParticleStream {
  points: Points
  geo: BufferGeometry
  mat: ShaderMaterial
  pos: Float32Array
  seed: Float32Array
  posAttr: BufferAttribute
  seedAttr: BufferAttribute
}

export function createParticleStream(count: number, hex: string, sizePx = 5.0): ParticleStream {
  const pos = new Float32Array(count * 3)
  const seed = new Float32Array(count * 3)
  const geo = new BufferGeometry()
  const posAttr = new BufferAttribute(pos, 3)
  const seedAttr = new BufferAttribute(seed, 3)
  geo.setAttribute('position', posAttr)
  geo.setAttribute('aSeed', seedAttr)

  const mat = new ShaderMaterial({
    uniforms: {
      uColor: { value: new Color(hex) },
      uHot: { value: new Color('#FFF6DF') },
      uSize: { value: sizePx },
      uWeight: { value: 1 },
      uDpr: { value: 1 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aSeed;
      uniform float uSize;
      uniform float uDpr;
      varying float vLife;
      varying float vHeat;
      void main() {
        vLife = aSeed.x;
        vHeat = aSeed.y;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float dist = max(1.2, -mv.z);
        gl_PointSize = clamp(0.75 * uSize * (0.45 + 0.9 * aSeed.z) * (6.0 / dist) * uDpr * step(0.005, vLife), 0.0, 19.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform vec3 uHot;
      uniform float uWeight;
      varying float vLife;
      varying float vHeat;
      void main() {
        float a0 = vLife * uWeight;
        if (a0 <= 0.004) discard;
        vec2 p = (gl_PointCoord - 0.5) * 2.0;
        float d2 = dot(p, p);
        if (d2 > 1.0) discard;
        float halo = exp(-d2 * 3.8) * (1.0 - d2);
        vec3 col = mix(uColor, uHot, clamp(vHeat, 0.0, 1.0));
        float a = halo * a0;
        gl_FragColor = vec4(col * a * 1.15, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  })

  const points = new Points(geo, mat)
  points.frustumCulled = false
  points.renderOrder = 30
  return { points, geo, mat, pos, seed, posAttr, seedAttr }
}
