// Shared GLSL (DESIGN.md §6.8): the bus uniform declarations plus fogMix, wallShadow, hash12 and small helpers.
// For THREE.ShaderMaterial (WebGL2, GLSL ES 3.00; three injects precision + cameraPosition). Order:
//   vertexShader:   BUS_GLSL + yourVertex            (only if the vertex stage needs bus values)
//   fragmentShader: BUS_GLSL + CHUNKS + yourFragment
// Uniform values come from `bus` (bus.ts): pass `uniforms: { ...bus, …yours }`. Never redeclare a bus uniform.

export const BUS_GLSL = /* glsl */ `
uniform float uTime;
uniform vec2 uRes;
uniform float uDpr;
uniform float uS;
uniform float uSDamped;
uniform float uEra;
uniform float uExit;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
uniform vec3 uBand;
uniform float uBandK;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uGround;
uniform vec3 uPitch;
uniform vec3 uKeyColor;
uniform vec3 uKeyDir;
uniform vec3 uFill;
uniform vec3 uRim;
uniform vec3 uCap;
uniform vec3 uChalk;
uniform float uChalkA;
uniform vec3 uInk;
uniform vec3 uPaper;
uniform vec3 uAccent;
uniform vec3 uGlow;
uniform vec3 uParticle;
uniform float uExposure;
uniform float uBloom;
uniform float uFlood;
uniform vec3 uMeanPhoto;
uniform vec3 uWall;
uniform vec4 uTextRect;
uniform vec4 uWallRect;
uniform sampler2DArray uPhotos;
`

export const CHUNKS = /* glsl */ `
// Dave Hoskins' hash without sine: stable across GPUs. Use for dither: (hash12(gl_FragCoord.xy + uTime) - .5) / 255.
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * .1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float smootherstep01(float x) { x = clamp(x, 0., 1.); return x * x * x * (x * (x * 6. - 15.) + 10.); }

// Exponential-squared fog toward uFogColor. dist = eye distance (world units), or pass a world position.
vec3 fogMix(vec3 col, float dist) {
  float d = uFogDensity * dist;
  return mix(col, uFogColor, clamp(1. - exp(-d * d), 0., 1.));
}
vec3 fogMix(vec3 col, vec3 worldPos) { return fogMix(col, distance(worldPos, cameraPosition)); }

// Analytic shadow of the wall (width uWall.x, height uWall.y, base uWall.z, plane z = 0) cast by the key light
// onto ground point p. 1 = lit, .35 = fully shadowed; penumbra widens with distance from the wall.
float wallShadow(vec3 p) {
  if (abs(uKeyDir.z) < 1e-3) return 1.;
  float t = -p.z / uKeyDir.z;
  if (t <= 0.) return 1.;
  vec3 q = p + uKeyDir * t;
  float pen = .04 + .08 * t, hw = uWall.x * .5, top = uWall.y + uWall.z;
  return 1. - .65 * (1. - smoothstep(hw - pen, hw + pen, abs(q.x)))
                  * smoothstep(-pen, pen, q.y - uWall.z)
                  * (1. - smoothstep(top - pen, top + pen, q.y));
}

// 1 inside rect r = (minX, minY, maxX, maxY) in gl_FragCoord px (uTextRect / uWallRect), 0 outside.
float inRect(vec2 fc, vec4 r) { return step(r.x, fc.x) * step(fc.x, r.z) * step(r.y, fc.y) * step(fc.y, r.w); }
// Soft-edged version: feather in px.
float inRectSoft(vec2 fc, vec4 r, float feather) {
  vec2 a = smoothstep(r.xy - feather, r.xy + feather, fc), b = 1. - smoothstep(r.zw - feather, r.zw + feather, fc);
  return a.x * a.y * b.x * b.y;
}
`
