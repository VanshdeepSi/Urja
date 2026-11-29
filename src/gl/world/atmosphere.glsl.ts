// Particles (DESIGN.md §4.5): one Points draw, motion evaluated analytically in the vertex shader (no per-frame
// uploads; only freshly emitted slots are written, with addUpdateRange).
//   ambient (aData.z < 0): R2-ordered in the spawn box (x ±4.5, y 0–5, z −3.5…4), carried by an integrated drift
//     (uDrift, era-blended), a curl-like swirl that grows with the wall's spin, and a gust while the slats turn;
//     wrapped through the box with soft fades at its faces. Near-lens motes (aData.z = −2, 10%) live in a box from
//     z 4.5 to 1.5 u short of the camera: ×3 the size (18–28 px at tier 3, never over uMaxPx) at ×.3 the alpha, flat
//     soft discs — out-of-focus dust that parallaxes far more than the rest. At UDAAN the ambient motes show only in
//     the floodlight cones (× mix(.12, 1, beam mask at their screen position), beams.ts).
//   emitted (aData.z = form 0..3): shed from the slats' leading edges (or store.fx bursts) with a baked form:
//     dust g −.55 · pigment −.1 · photons +.9 · charge 0 + 1.2 u/s up-left; drag on the shed velocity. Falling
//     motes settle on the ground plane and fade there (never sink through it).
// Look: soft discs ≤ uMaxPx, alpha × .35 inside the copy rect and (ambient) inside the wall rect, so no disc veils the
// text or the photo; premultiplied vec4(c·a, a·(1 − add)) blended ONE, ONE_MINUS_SRC_ALPHA (additive forms do not
// occlude), dead slots parked outside the clip volume.
import { BUS_GLSL, CHUNKS } from '../chunks.ts'
import { BEAM_GLSL } from './beams.ts'

export const ATMO_VERT = BUS_GLSL + CHUNKS + BEAM_GLSL + /* glsl */ `
attribute vec3 aVel;    // emitted: initial velocity · ambient: (drift speed factor, phase, phase)
attribute vec4 aData;   // birth time, life, form (−1 = ambient), seed
attribute vec3 aColor;  // emitted: linear colour (outgoing photo thumbnail → form tint)
uniform float uPTime, uSwirlT, uSwirl, uGust, uMaxPx;
uniform vec3 uDrift;
uniform vec4 uAmb;      // ambient: additive, size (u), curl (u), alpha
varying vec3 vCol;
varying float vA;
varying float vAdd;
varying float vNear;    // 1: a near-lens mote (flat bokeh disc)

const vec3 BOX0 = vec3(-4.5, 0., -3.5), SPAN = vec3(9., 5., 7.5);
const vec3 NEAR0 = vec3(-3.5, .6, 4.5);   // near-lens box: x ±3.5, y .6–4.6, z 4.5 … camera − 1.5

vec3 swirl(vec3 p, float t, float ph) {
  return vec3(sin(p.y * 1.7 + t * .53 + ph * 6.283) + .5 * sin(p.z * 2.3 - t * .71 + ph * 2.1),
              sin(p.z * 1.3 + t * .41 + ph * 4.1) + .5 * sin(p.x * 2.1 + t * .37),
              sin(p.x * 1.5 - t * .47 + ph * 3.1) + .5 * sin(p.y * 2.7 + t * .61)) * .45;
}

void main() {
  float seed = aData.w;
  vec3 p, col;
  float a, add, size;
  float near = step(aData.z, -1.5);
  vNear = near;
  if (aData.z < 0.) {
    // the near box ends 1.5 u short of the camera and slides back with it when it closes in (the exit dolly)
    float nz = min(NEAR0.z, cameraPosition.z - 2.1);
    vec3 b0 = near > .5 ? vec3(NEAR0.xy, nz) : BOX0;
    vec3 span = near > .5 ? vec3(7., 4., max(cameraPosition.z - 1.5 - nz, .6)) : SPAN;
    vec3 home = b0 + position * span;
    vec3 q = position * span + uDrift * aVel.x + swirl(home, uSwirlT, aVel.y) * uAmb.z * (1. + 1.6 * uSwirl);
    // the turning slats push the air sideways: a gust that fades away from the wall
    q.x += uGust * .6 * exp(-(home.z * home.z * .35 + (home.y - 1.5) * (home.y - 1.5) * .12)) * (.6 + .8 * aVel.z);
    q = mod(q, span);
    p = b0 + q;
    vec3 e = min(q, span - q) / (near > .5 ? vec3(.8, .6, .3) : vec3(.8, .6, .8));
    a = uAmb.w * clamp(min(min(e.x, e.y), e.z), 0., 1.) * (.4 + .6 * fract(seed * 7.13));
    a *= .72 + .28 * sin(uSwirlT * (1.1 + 1.7 * fract(seed * 2.9)) + seed * 40.);   // slow twinkle
    a *= mix(1., .3, near);
    add = uAmb.x;
    size = uAmb.y * (.55 + .9 * fract(seed * 3.7)) * mix(1., 3., near);
    col = uParticle * (.8 + .4 * fract(seed * 5.3));
  } else {
    float age = uPTime - aData.x, life = aData.y;
    if (age < 0. || age > life) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; vA = 0.; vCol = vec3(0.); vAdd = 0.; return; }
    float k = aData.z;
    vec3 g = vec3(0., k < .5 ? -.55 : k < 1.5 ? -.1 : k < 2.5 ? .9 : 0., 0.);
    vec3 drift = k > 2.5 ? vec3(-.849, .849, 0.) : vec3(0.);
    float curl = k < .5 ? .35 : k < 1.5 ? .65 : k < 2.5 ? .15 : .45;
    add = k < .5 ? .35 : k < 1.5 ? .25 : k < 2.5 ? 1. : .9;
    size = (k < .5 ? 1. : k < 1.5 ? 1.5 : k < 2.5 ? .7 : .8) * .038 * (.7 + .6 * fract(seed * 3.7));
    float gain = k < .5 ? 1.6 : k < 1.5 ? 1.4 : k < 2.5 ? 2.6 : 2.3;   // shed energy: lit motes, HDR photons / charge
    float drag = 1.1, ease = (1. - exp(-drag * age)) / drag;
    p = position + aVel * ease + .5 * g * age * age + drift * age
      + swirl(position * 1.7, uPTime * 1.3 + seed * 10., seed) * curl * .6 * (1. - exp(-1.5 * age));
    // the ground (y = 0; the world writes no depth, so nothing else would hide a mote below it): a falling mote comes
    // to rest on it and is gone within .1 u of further fall. The fade follows the swirl-free height, which rises to
    // one apex and then only sinks, so a settled mote never re-brightens; the swirl alone only skims it along.
    float yd = position.y + aVel.y * ease + .5 * g.y * age * age + drift.y * age;
    p.y = max(p.y, .004);
    float x = age / life;
    a = smoothstep(0., .03, x) * (1. - x) * (1. - x) * 1.1;   // born bright, spent by the end of its life
    a *= 1. - smoothstep(0., .1, -yd);
    col = aColor * gain;
  }
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * mv;
  float dist = max(-mv.z, .05);
  float px = size * projectionMatrix[1][1] * uRes.y * .5 / dist;
  if (near > .5) {
    // near-lens motes: 64–100% of uMaxPx (18–28 px at tier 3), still growing as they come closer
    px = uMaxPx * (.64 + .36 * smoothstep(0., 1., px / (2. * uMaxPx)));
  } else {
    // big points near the lens: quieter; tiny far points keep their energy instead of shimmering
    a *= 1. - .6 * smoothstep(.45, 1., px / uMaxPx);
    px = min(px, uMaxPx);
    if (px < 1.5) { a *= px * px / 2.25; px = 1.5; }
  }
  // keep the copy and the photo legible: × .35 inside the copy rect, and for ambient motes inside the wall rect
  vec2 fc = (gl_Position.xy / gl_Position.w * .5 + .5) * uRes;
  a *= mix(1., .35, inRectSoft(fc, uTextRect, 24. * uDpr));
  if (aData.z < 0.) {
    a *= mix(1., .35, inRectSoft(fc, uWallRect, 12. * uDpr));
    // UDAAN: dust shows only where the floodlights cross it
    float on = uFlood * clamp(dot(uBeam, vec4(.25)), 0., 1.);
    if (on > 0.) a *= mix(1., mix(.12, 1., beamMask(fc / uRes.y)), on);
  }
  // aerial perspective
  float fd = uFogDensity * dist, fog = clamp(1. - exp(-fd * fd), 0., 1.);
  vCol = mix(col, uFogColor, fog);
  vA = a * (1. - .7 * fog) * uExposure;
  vAdd = add;
  gl_PointSize = px;
}
`

export const ATMO_FRAG = /* glsl */ `
varying vec3 vCol;
varying float vA;
varying float vAdd;
varying float vNear;
void main() {
  vec2 c = gl_PointCoord * 2. - 1.;
  float r2 = dot(c, c);
  if (r2 > 1. || vA <= 0.) discard;
  float m = 1. - r2;
  // far motes: a soft (1 − r²)² point; near-lens motes: a flat out-of-focus disc with a soft rim
  m = mix(m * m, 1. - smoothstep(.45, 1., r2), vNear);
  float a = vA * m;
  gl_FragColor = vec4(vCol * a, a * (1. - vAdd));
  #include <colorspace_fragment>
}
`
