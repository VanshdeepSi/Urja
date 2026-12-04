// World-space GPU shaders for the 30,000-point Morphing Ember Silhouette,
// 300 stadium-dust embers, and soft left-42% obsidian copy protection vignette.

export const CLOUD_VERT = /* glsl */ `
  attribute vec4 aPosCurrent;
  attribute vec4 aPosNext;
  attribute vec4 aRandom;
  attribute float aSize;

  uniform float uMorphProgress;
  uniform float uCurlAmp;
  uniform float uS;
  uniform float uTime;
  uniform float uReduced;
  uniform float uExit;
  uniform vec3 uCloudCenter;
  uniform float uCloudScale;
  uniform vec2 uOrbit;
  uniform vec3 uMouseWorld;
  uniform vec3 uMouseVelocity;
  uniform float uMouseStrength;
  uniform float uSizeScale;
  uniform float uPixelRatio;
  uniform float uViewH;

  varying float vBright;
  varying float vBokeh;
  varying float vTurbulence;
  varying float vFade;

  // Fast divergence-free analytical trig curl (0 nested simplex octaves -> ~15x faster per vertex)
  vec3 fastCurl(vec3 p) {
    float sx = sin(p.y * 1.37 + p.z * 0.91);
    float sy = cos(p.z * 1.43 - p.x * 0.89);
    float sz = sin(p.x * 1.31 + p.y * 0.97);
    return normalize(vec3(sy - sz * 0.72, sz - sx * 0.72, sx - sy * 0.72) + vec3(1e-5));
  }

  vec3 rotateOrbit(vec3 p, float yaw, float pitch) {
    float cy = cos(yaw), sy = sin(yaw);
    float cx = cos(pitch), sx = sin(pitch);
    vec3 ry = vec3(p.x * cy + p.z * sy, p.y, -p.x * sy + p.z * cy);
    return vec3(ry.x, ry.y * cx - ry.z * sx, ry.y * sx + ry.z * cx);
  }

  vec2 rot2D(vec2 v, float ang) {
    float c = cos(ang), s = sin(ang);
    return vec2(v.x * c - v.y * s, v.x * s + v.y * c);
  }

  void main() {
    float prog = clamp(uMorphProgress, 0.0, 1.0);
    float stag = aRandom.x * 0.16;
    float staggeredT = smoothstep(stag, 1.0 - (0.16 - stag), prog);
    float morphT = mix(staggeredT, smoothstep(0.0, 1.0, prog), uReduced);

    vec4 blended = mix(aPosCurrent, aPosNext, morphT);
    vec3 pos = blended.xyz;
    float bright = blended.w;

    float activeMotion = 1.0 - uReduced;
    float swirlEnv = sin(prog * 3.14159265) * activeMotion;
    float exitDisp = uExit * activeMotion;

    // Subtle per-era scroll kinematics & detached projectile motion (masked smoothly to active non-morph pose)
    if (activeMotion > 0.5) {
      // 00 HERO: subtle forward sprint stride lean & reciprocal leg drive
      float w0 = 1.0 - smoothstep(0.70, 0.90, uS);
      if (w0 > 0.001) {
        float drive = smoothstep(0.02, 0.72, uS) * w0;
        float breath = sin(uTime * 3.6) * 0.015 * w0;
        float upperM = smoothstep(-0.18, 0.25, pos.y);
        pos.xy = vec2(0.05, -0.25) + rot2D(pos.xy - vec2(0.05, -0.25), (0.075 * drive + breath) * upperM);
        float kneeDrive = smoothstep(-0.08, -0.35, pos.x) * smoothstep(0.10, -0.30, pos.y);
        pos.xy += vec2(-0.045, 0.055) * drive * kneeDrive;
      }

      // 01 AADI: draw tension pre-release + right draw-hand recoil kick at s=1.45
      float w1 = smoothstep(0.90, 1.04, uS) * (1.0 - smoothstep(1.74, 1.94, uS));
      if (w1 > 0.001) {
        float drawMask = (1.0 - smoothstep(0.24, 0.50, length(pos.xy - vec2(0.22, 0.34)))) * smoothstep(0.02, 0.14, pos.x);
        float taut = smoothstep(1.02, 1.38, uS) * (1.0 - smoothstep(1.42, 1.50, uS));
        float recoil = smoothstep(1.42, 1.58, uS);
        pos.xy += vec2(0.025 * taut + 0.095 * recoil, 0.025 * recoil) * drawMask * w1;
      }

      // 02 VIRASAT: arms + hockey stick whip forward-left around upper grip pivot (planted feet anchored)
      float w2 = smoothstep(1.94, 2.04, uS) * (1.0 - smoothstep(2.74, 2.94, uS));
      if (w2 > 0.001) {
        float flickAng = -0.38 * smoothstep(2.25, 2.78, uS);
        float shoeSafe = clamp(smoothstep(-0.22, -0.36, pos.x) + smoothstep(-0.41, -0.25, pos.y), 0.0, 1.0);
        float armStickMask = smoothstep(0.02, -0.20, pos.x) * smoothstep(0.14, -0.04, pos.y) * shoeSafe;
        vec2 pivot = vec2(-0.12, -0.06);
        vec2 rot = pivot + rot2D(pos.xy - pivot, flickAng);
        pos.xy = mix(pos.xy, rot, armStickMask * w2);
      }

      // 03 UDAAN: cover-drive hands + extended bat swing (load -> impact at s=3.45 -> lofted follow-through)
      float w3 = smoothstep(2.94, 3.04, uS) * (1.0 - smoothstep(3.78, 3.95, uS));
      if (w3 > 0.001) {
        float batAng = 0.26 * smoothstep(3.04, 3.26, uS) - 0.32 * smoothstep(3.26, 3.45, uS) - 0.36 * smoothstep(3.45, 3.85, uS);
        float batZone = smoothstep(-0.46, -0.62, pos.x);
        vec2 pivot = vec2(-0.56, 0.24);
        vec2 rot = pivot + rot2D(pos.xy - pivot, batAng);
        pos.xy = mix(pos.xy, rot, batZone * w3);
      }

      // 04 VIJAY: throwing-arm whip + physical javelin shaft detachment & launch parabola (s: 4.2 -> 4.9)
      float w4 = smoothstep(3.96, 4.04, uS);
      if (w4 > 0.001) {
        vec2 jA = vec2(-0.494, 0.885);
        vec2 jB = vec2(1.055, 0.190);
        vec2 jD = jB - jA;
        float tProj = clamp(dot(pos.xy - jA, jD) / dot(jD, jD), 0.0, 1.0);
        float dPerp = length(pos.xy - (jA + tProj * jD));
        float dHead = length(pos.xy - vec2(-0.185, 0.565));
        float neckKeep = 1.0 - smoothstep(0.135, 0.160, tProj) * (1.0 - smoothstep(0.240, 0.265, tProj));
        float palmKeep = 1.0 - (1.0 - smoothstep(0.025, 0.055, length(pos.xy - vec2(0.365, 0.480)))) * smoothstep(0.495, 0.470, pos.y);
        float isJav = (1.0 - smoothstep(0.032, 0.048, dPerp)) * smoothstep(0.130, 0.155, dHead) * neckKeep * palmKeep * w4;

        float throwT = smoothstep(4.12, 4.62, uS);
        float flyCont = throwT + 0.35 * smoothstep(4.62, 4.95, uS);
        if (throwT > 0.001) {
          // Whip right throwing arm forward-left around shoulder pivot
          float armMask = smoothstep(0.02, 0.18, pos.x) * smoothstep(0.18, 0.36, pos.y) * (1.0 - isJav);
          vec2 shPivot = vec2(0.04, 0.42);
          float armAng = 0.58 * smoothstep(4.10, 4.44, uS);
          pos.xy = mix(pos.xy, shPivot + rot2D(pos.xy - shPivot, armAng), armMask * w4);

          // Physically detach & propel javelin points along parabolic flight into upper-left sky
          vec2 jCenter = vec2(0.28, 0.54);
          vec2 jRot = jCenter + rot2D(pos.xy - jCenter, -0.10 * flyCont);
          vec3 jLaunch = vec3(
            -3.05 * flyCont,
            1.28 * flyCont + sin(clamp(flyCont, 0.0, 1.0) * 3.14159) * 0.34 - 0.38 * flyCont * flyCont,
            -1.95 * flyCont
          );
          pos.xy = mix(pos.xy, jRot + jLaunch.xy, isJav);
          pos.z += jLaunch.z * isJav;
          bright = clamp(bright + 0.32 * clamp(flyCont, 0.0, 1.0) * isJav, 0.0, 1.0);
        }
      }
    }

    // Fast analytical aerodynamic slipstream vortex ONLY during morph/exit transitions
    if ((prog > 0.001 && swirlEnv > 0.001) || exitDisp > 0.001) {
      vec3 cForce = fastCurl(pos * 1.45 + vec3(uTime * 0.20, uTime * 0.14, aRandom.y * 5.0));
      vec3 slipstream = vec3(-pos.z - 0.25, 0.22 + (aRandom.z - 0.5) * 0.35, pos.x);
      float dispWeight = (0.55 + 0.70 * aRandom.z) * uCurlAmp;
      pos += (cForce * 0.62 + slipstream * 0.36) * swirlEnv * dispWeight;
      pos += (cForce * 0.95 + vec3(-0.35, 0.65, 0.25)) * exitDisp * dispWeight;
    }

    // Subtle living ember shimmer in rest poses
    if (activeMotion > 0.5) {
      float ph = uTime * (1.2 + aRandom.y * 1.6) + aRandom.w * 6.283;
      pos += vec3(sin(ph), cos(ph * 0.85), sin(ph * 1.15)) * (0.004 * (0.4 + 0.6 * bright));
    }

    vec3 orbPos = rotateOrbit(pos, uOrbit.x, uOrbit.y);
    vec3 worldPos = uCloudCenter + orbPos * uCloudScale;

    // 3D World-Space Magnetic Cursor Wake within tight 0.34-unit surgical sphere around uMouseWorld (desktop only)
    if (activeMotion > 0.5 && uMouseStrength > 0.001) {
      vec3 toP = worldPos - uMouseWorld;
      float dist = length(toP);
      if (dist < 0.34) {
        float falloff = smoothstep(0.34, 0.0, dist) * uMouseStrength;
        vec3 radial = dist > 1e-4 ? toP / dist : vec3(cos(aRandom.w * 6.28), sin(aRandom.w * 6.28), 0.2);
        vec3 vel = clamp(uMouseVelocity, -5.0, 5.0);
        worldPos += radial * (0.20 * falloff) + vel * (0.042 * falloff * (0.5 + 0.5 * aRandom.z));
      }
    }

    vec4 mvPos = modelViewMatrix * vec4(worldPos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    // Silky fine ember point size (~28% smaller desktop / ~32% smaller mobile) with subtle contour emphasis
    float camDist = max(1.6, -mvPos.z);
    float nearBoost = smoothstep(5.8, 3.8, camDist);
    float transitionGlow = swirlEnv * 0.45;
    float contourBoost = smoothstep(0.55, 0.96, bright) * 0.20;
    float basePx = aSize * uSizeScale * (0.72 + 0.46 * bright + contourBoost + 0.28 * transitionGlow + 0.46 * nearBoost);
    float perspPx = basePx * (uViewH / 900.0) * (5.6 / camDist) * uPixelRatio;
    gl_PointSize = clamp(perspPx, 1.0, 11.5);

    vBright = bright;
    vBokeh = clamp(nearBoost * 0.72 + transitionGlow * 0.45 + (1.0 - aRandom.z) * 0.10, 0.0, 1.0);
    vTurbulence = swirlEnv;
    vFade = 1.0 - smoothstep(4.55, 4.95, uS);
    if (uReduced > 0.5) {
      vFade *= 1.0 - 0.18 * sin(prog * 3.14159265);
    }
  }
`

export const CLOUD_FRAG = /* glsl */ `
  uniform float uS;
  uniform vec3 uRimColor;
  uniform vec3 uAccent;
  uniform vec3 uCoreHot;

  varying float vBright;
  varying float vBokeh;
  varying float vTurbulence;
  varying float vFade;

  void main() {
    if (vFade <= 0.01) discard;
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;

    // Silky anti-aliased Gaussian ember glow; lift interior warmth gently on Hero (uS < 0.5)
    float isHero = 1.0 - smoothstep(0.15, 0.52, uS);
    float interiorMask = 1.0 - smoothstep(0.24, 0.68, vBright);
    float expK = mix(10.0, 8.5, isHero * interiorMask);
    float glow = exp(-d * d * expK);

    float temp = clamp(vBright * 0.92 + vTurbulence * 0.28 + glow * 0.26, 0.0, 1.32);
    vec3 bodyCol = mix(uRimColor, uAccent, smoothstep(0.10, 0.52, temp));
    vec3 col = mix(bodyCol, uCoreHot, smoothstep(0.52, 1.04, temp));
    float intensity = mix(0.95, 1.38, pow(clamp(vBright, 0.0, 1.0), 1.10)) + vTurbulence * 0.24;

    float intAlpha = mix(0.72, 0.86, isHero);
    float baseAlpha = mix(intAlpha, 0.95, smoothstep(0.15, 0.92, vBright));
    float alpha = glow * baseAlpha * mix(1.0, 0.90, vBokeh * 0.25) * vFade;

    gl_FragColor = vec4(col * intensity * alpha, alpha);
  }
`

export const DUST_VERT = /* glsl */ `
  attribute vec3 aPos;
  attribute vec3 aSeed;

  uniform float uTime;
  uniform float uReduced;
  uniform float uS;
  uniform vec3 uCloudCenter;
  uniform float uPixelRatio;
  uniform float uViewH;

  varying float vAlpha;
  varying float vBokeh;

  void main() {
    float activeMotion = 1.0 - uReduced;
    vec3 p = aPos;

    float dy = mod(p.y + uTime * (0.04 + aSeed.x * 0.05) * activeMotion + 1.0, 2.0) - 1.0;
    float dx = mod(p.x + sin(uTime * 0.25 + aSeed.y * 6.283) * 0.08 * activeMotion + 1.0, 2.0) - 1.0;

    vec3 worldPos = vec3(
      uCloudCenter.x + dx * 4.5,
      1.6 + dy * 2.2,
      -1.5 + (p.z - 0.5) * 6.5
    );
    vec4 mvPos = modelViewMatrix * vec4(worldPos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float dist = max(1.4, -mvPos.z);
    float near = smoothstep(4.5, 2.2, dist);
    float px = (2.2 + aSeed.z * 3.4 + near * 4.2) * (uViewH / 900.0) * (5.6 / dist) * uPixelRatio;
    gl_PointSize = clamp(px, 1.2, 13.0);

    float twinkle = 0.65 + 0.35 * sin(uTime * (1.2 + aSeed.x * 1.8) + aSeed.y * 12.56);
    float exitFade = 1.0 - smoothstep(4.55, 4.95, uS);
    vAlpha = (0.10 + 0.22 * aSeed.z) * mix(1.0, twinkle, activeMotion) * mix(1.0, 0.5, near) * exitFade;
    vBokeh = near;
  }
`

export const DUST_FRAG = /* glsl */ `
  uniform vec3 uAccent;
  varying float vAlpha;
  varying float vBokeh;

  void main() {
    if (vAlpha <= 0.004) discard;
    vec2 p = (gl_PointCoord - 0.5) * 2.0;
    float d2 = dot(p, p);
    if (d2 > 1.0) discard;
    float soft = exp(-d2 * mix(2.6, 1.35, vBokeh)) * (1.0 - d2);
    vec3 col = mix(uAccent, vec3(0.98, 0.90, 0.72), 0.35);
    float a = soft * vAlpha;
    gl_FragColor = vec4(col * a, a);
  }
`

export const VIGNETTE_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

export const VIGNETTE_FRAG = /* glsl */ `
  uniform float uPhone;
  uniform float uExit;
  varying vec2 vUv;

  void main() {
    vec3 obsidian = vec3(8.0 / 255.0, 9.0 / 255.0, 8.0 / 255.0);
    float alpha = 0.0;
    if (uPhone > 0.5) {
      // Portrait mobile: softly shade ONLY upper text sky (vUv.y near 1) so lower grounded pitch stays vivid
      alpha = smoothstep(0.46, 0.94, vUv.y) * 0.44;
    } else {
      // Desktop: protect left 42% copy column smoothly while keeping 3D worlds open behind right 60%
      alpha = smoothstep(0.50, 0.22, vUv.x) * 0.72;
    }
    float a = alpha * (1.0 - uExit * 0.92);
    if (a <= 0.002) discard;
    gl_FragColor = vec4(obsidian * a, a);
  }
`
