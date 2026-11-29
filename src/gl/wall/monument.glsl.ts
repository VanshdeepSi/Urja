// Shaders for the hero monument (LD1). Prepend BUS_GLSL (+ CHUNKS for the fragment stages).
//
// Letters — one draw of the merged extrusion. Vertex: letter i (aLetter) is scaled to the cap height uC, toppled
// backward by φ about its rear-bottom edge (y 0, z = front − THICK·c), sunk by uPose.y and moved to its pen origin.
// Fragment: lit like the world — wrapped key × the wall's analytic shadow, sky / ground fill, the horizon band as a
// rim from behind, a Blinn key highlight that lives on the bevels — over a warm paper-clay albedo with a stone grain,
// darkened toward the clay it stands in, shared exp² fog, × exposure, clamped below 1 (never blooms). Everything
// under the clay (y < 0) is discarded, so a sinking letter is cut by the ground line. Alpha = the reduced-motion fade.
//
// Decal — one draw of four ground quads (one per letter, rectangles from Monument.tsx). Per pixel: the soft contact
// shadow under the letter's footprint (the blurred glyph mask a little above the ground), the footprint of a letter
// lying on its back, and the key light's cast shadow (the ray toward the key meets the letter's mid-plane: the
// blurred mask there, softer with distance through the mips), weighted by how much of the ground's light the key
// carries. Drawn as darkening (alpha) before the letters.
import { THICK } from './monumentPhysics'
import { MASK } from './monumentGeometry'
import { LETTERS } from './monumentPhysics'

const f = (x: number) => (Number.isInteger(x) ? x.toFixed(1) : String(x))

const POSE = /* glsl */ `
uniform float uC;        // cap height (world units)
uniform float uZ;        // front plane z of the upright letters
uniform vec4 uOx;        // pen origin x of letters 0..3
uniform vec4 uPose[${LETTERS}];  // φ (rad, 0 upright → π/2 on its back), sink (world units down), alpha, 0
#define THICK ${f(THICK)}
`

export const LETTER_VERT = POSE + /* glsl */ `
attribute float aLetter;
varying vec3 vWorld;
varying vec3 vN;
varying vec3 vLocal;
varying float vNz;
varying float vAlpha;
void main() {
  int i = int(aLetter + .5);
  vec4 pose = uPose[i];
  vAlpha = pose.z;
  float c = cos(pose.x), s = sin(pose.x);
  vec3 lp = position * uC;
  // about the rear-bottom edge: q = p − pivot, the top tips backward (toward −z) by φ
  float qy = lp.y, qz = lp.z + THICK * uC;
  vec3 w = vec3(uOx[i] + lp.x, qy * c + qz * s - pose.y, uZ - THICK * uC - qy * s + qz * c);
  vN = vec3(normal.x, normal.y * c + normal.z * s, -normal.y * s + normal.z * c);
  vNz = normal.z;
  vLocal = position;
  vWorld = w;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
  if (pose.z <= 0.) gl_Position = vec4(2., 2., 2., 1.);   // gone or faded out: no fragments
}
`

export const LETTER_FRAG = /* glsl */ `
varying vec3 vWorld;
varying vec3 vN;
varying vec3 vLocal;
varying float vNz;
varying float vAlpha;
uniform float uC;

// value noise for the stone grain (local, so it travels with the letter)
float vnoise(vec3 p) {
  vec3 i = floor(p), q = fract(p);
  q = q * q * (3. - 2. * q);
  float a = hash12(i.xy + i.z * 17.17), b = hash12(i.xy + vec2(1., 0.) + i.z * 17.17);
  float cc = hash12(i.xy + vec2(0., 1.) + i.z * 17.17), d = hash12(i.xy + vec2(1., 1.) + i.z * 17.17);
  float e = hash12(i.xy + (i.z + 1.) * 17.17), f = hash12(i.xy + vec2(1., 0.) + (i.z + 1.) * 17.17);
  float g = hash12(i.xy + vec2(0., 1.) + (i.z + 1.) * 17.17), h = hash12(i.xy + vec2(1., 1.) + (i.z + 1.) * 17.17);
  return mix(mix(mix(a, b, q.x), mix(cc, d, q.x), q.y), mix(mix(e, f, q.x), mix(g, h, q.x), q.y), q.z);
}

void main() {
  if (vWorld.y < -.002) discard;   // under the clay
  vec3 N = normalize(vN), V = normalize(cameraPosition - vWorld), L = uKeyDir;
  // pale paper-stone (the low sun brings the warmth), a stone grain, weathered toward the clay it stands in
  float gr = vnoise(vLocal * 7.) * .6 + vnoise(vLocal * 23.) * .4, mot = vnoise(vLocal * 2.3 + 4.1);
  float up = smoothstep(0., .85, vLocal.y);              // local height: the weathering travels with the letter
  vec3 alb = uPaper * vec3(1., .95, .89) * (.8 + .22 * gr) * (.86 + .2 * mot) * (.78 + .22 * up);
  // bevels: the local normal is neither a cap (|z| 1) nor a side wall (z 0)
  float nz = abs(vNz), bev = smoothstep(.06, .3, nz) * (1. - smoothstep(.8, .97, nz));
  float lit = wallShadow(vWorld);                        // the wall's shadow falls on the letters too
  float ndl = dot(N, L), kd = max((ndl + .12) / 1.12, 0.); // a little wrap: soft terminator, faces still read apart
  vec3 sky = mix(uSkyHorizon, uSkyZenith, .4);
  vec3 fill = uFill * .85 + sky * .22 * max(N.y, 0.) + uGround * .25 * max(-N.y, 0.);
  // the key at the ground's gain (world.glsl lights the clay with key × 1.5); the stone is pale, the sun is warm
  vec3 key = uKeyColor * 1.4;
  vec3 col = alb * (fill + key * kd * lit);
  // the bevels facing the sun catch it: a thin bright edge along every lit contour
  col += alb * key * bev * max(ndl, 0.) * lit * .5;
  // contact: the letter darkens toward the clay it stands in (soft AO over the lowest ~fifth)
  col *= 1. - .45 * exp(-max(vWorld.y, 0.) / (.12 * uC));
  // the horizon band behind the letters rims their silhouettes
  float nv = max(dot(N, V), 0.), rim = pow(1. - nv, 3.);
  col += (uBand * uBandK * .55 + uSkyHorizon * .25) * rim * .45;
  // key highlight (glancing), carried by the bevels
  vec3 H = normalize(L + V);
  col += uKeyColor * pow(max(dot(N, H), 0.), 28.) * (.1 + .8 * bev) * lit * .5;
  col = fogMix(col, vWorld) * uExposure;
  // ≤ 1 linear so the bloom threshold never sees it — scaled, not clipped per channel (a clipped red turns a bright
  // orange edge yellow-green)
  col *= min(1., .97 / max(max(col.r, col.g), max(col.b, 1e-4)));
  gl_FragColor = vec4(col, vAlpha);
  #include <colorspace_fragment>
}
`

export const DECAL_VERT = POSE + /* glsl */ `
attribute float aLetter;
attribute vec2 aCorner;
uniform vec4 uRect[${LETTERS}];   // ground rectangle per letter (x0, z0, x1, z1)
varying vec3 vWorld;
varying float vLetter;
void main() {
  int i = int(aLetter + .5);
  vec4 r = uRect[i];
  vLetter = aLetter;
  vWorld = vec3(mix(r.x, r.z, aCorner.x), 0., mix(r.y, r.w, aCorner.y));
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
  if (uPose[i].z <= 0. || r.z <= r.x) gl_Position = vec4(2., 2., 2., 1.);
}
`

export const DECAL_FRAG = POSE + /* glsl */ `
uniform sampler2D uMask;
uniform vec4 uMaskX;     // per letter: the left edge of its mask cell (glyph x − pad, cap units)
uniform vec4 uSink;      // per letter: sink 0..1 (fades the shadows as it goes under)
varying vec3 vWorld;
varying float vLetter;
#define SPAN ${f(MASK.span)}
#define PAD ${f(MASK.pad)}
const vec3 LUMA = vec3(.2126, .7152, .0722);

float glyphAt(int i, vec2 xy, float lod) {      // xy: glyph-local cap units (x from the pen origin, y from the ground)
  vec2 cu = vec2((xy.x - uMaskX[i]) / SPAN, (xy.y + PAD) / SPAN);
  float inside = step(0., cu.x) * step(cu.x, 1.) * step(0., cu.y) * step(cu.y, 1.);
  return textureLod(uMask, vec2((float(i) + clamp(cu.x, .002, .998)) / ${f(LETTERS)}, clamp(cu.y, .002, .998)), lod).r * inside;
}

void main() {
  int i = int(vLetter + .5);
  vec4 pose = uPose[i];
  vec3 p = vWorld;
  float C = uC, c = cos(pose.x), s = sin(pose.x), ox = uOx[i];
  float xl = (p.x - ox) / C;
  // contact shadow of the upright letter: its footprint profile (soft: a wide mip of the glyph's foot) spread into a
  // halo around the base strip — the ground is seen at a grazing angle, so it must reach ~half a cap to read
  float zmid = uZ - .5 * THICK * C, dz = max(abs(p.z - zmid) - .5 * THICK * C, 0.) / C;
  float foot = max(glyphAt(i, vec2(xl, .08), 1.), .8 * glyphAt(i, vec2(xl, .1), 3.));
  float ao = foot * (.5 * exp(-dz * dz / .02) + .38 * exp(-dz / .28)) * (1. - smoothstep(0., .55, pose.x));
  // lying on its back: the glyph's own footprint behind the pivot
  float zp = uZ - THICK * C;
  ao += glyphAt(i, vec2(xl, (zp - p.z) / C), 1.5) * .5 * smoothstep(1.05, 1.5, pose.x);
  // the key light's cast shadow: toward the key until the letter's mid-plane
  vec3 L = uKeyDir, Nf = vec3(0., s, c), Up = vec3(0., c, -s);
  vec3 P0 = vec3(ox, -pose.y, zp), Pm = P0 + Nf * (.5 * THICK * C);
  float ln = dot(L, Nf), castSh = 0.;
  if (ln > .02) {
    float t = dot(Pm - p, Nf) / ln;
    if (t > 0.) {
      vec3 r = p + L * t;
      float yl = dot(r - P0, Up) / C;
      float lod = clamp(log2(1. + t / (.35 * C)), 0., 4.);
      castSh = glyphAt(i, vec2(xl + (r.x - p.x) / C, yl), lod) * exp(-t / (3. * C)) * (1. - smoothstep(.9, 1.4, pose.x));
    }
  }
  // how much of the ground's light is the key's (the world lights the ground with fill·.6 + key·L.y·1.5), outside
  // the wall's own shadow (already dark there)
  float kL = dot(uKeyColor, LUMA) * max(L.y, 0.) * 1.5, fL = dot(uFill, LUMA) * .6;
  float keyFrac = kL / (kL + fL + 1e-4) * clamp((wallShadow(p) - .35) / .65, 0., 1.);
  float d = distance(p, cameraPosition) * uFogDensity, fog = clamp(1. - exp(-d * d), 0., 1.);
  float sk = 1. - uSink[i];
  float a = clamp(ao * .85 + castSh * .8 * keyFrac, 0., .9) * (1. - fog) * sk * sk * pose.z;
  gl_FragColor = vec4(uFogColor * .15, a);
  #include <colorspace_fragment>
}
`
