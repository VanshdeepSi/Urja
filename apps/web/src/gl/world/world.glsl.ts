// The world (DESIGN.md §4.3): ONE fullscreen triangle, no depth, drawn first. Per pixel it rebuilds the view ray
// from uInvViewProj (lens shift included, so the horizon and the 3D wall always agree), then shades
//   ground: era-blended albedo from the baked noise (the AADI akhara pit · earth · turf + pitch · emerald), lit by the
//           sky fill + the key × the analytic wall shadow (the pit's rakes and its lip carry a height-field bump, so a
//           low sun rakes across them), plus the photo bounce, the floodlight pools, the contact shadow at the wall
//           base and exp² fog; the far ground converges to the sky's own colour at the horizon along its azimuth, so
//           floor and sky meet without a seam;
//   sky:    horizon → zenith pow(h, .45) + the horizon band (hue-true: mixed in, then glowing) + sun lobes × (1 − flood),
//           and the era skyline standing on the horizon (AADI tree line + temple spire · VIRASAT banyans + low roofs ·
//           UDAAN stadium rim · VIJAY cantilever roof with a glow strip), hazed, its foot lost in the ground mist (so it
//           meets the far ground at the same colour), absent on the cover;
// blended over ≈ .5° at the horizon (no branch needs a derivative: every derivative and gradient is taken in uniform
// control flow), then the UDAAN floodlight towers (analytic lattice masts + 4 × 3 HDR lamp banks, placed and
// projected by beams.ts), the four screen-space beams leaving those banks (× uFlood, halved inside the copy rect),
// exposure, and a display-space dither when the frame buffer is 8-bit.
import { BUS_GLSL, CHUNKS } from '../chunks.ts'
import { BEAM_GLSL, FLOOD } from './beams.ts'

const f = (x: number) => (Number.isInteger(x) ? x.toFixed(1) : String(x))

export const WORLD_VERT = /* glsl */ `
uniform mat4 uInvViewProj;
varying vec4 vFar;
void main() {
  // the far-plane point of this pixel in homogeneous world space; linear in NDC → exact when interpolated
  vFar = uInvViewProj * vec4(position.xy, 1., 1.);
  gl_Position = vec4(position.xy, 0., 1.);
}
`

export const WORLD_FRAG = BUS_GLSL + CHUNKS + BEAM_GLSL + /* glsl */ `
uniform sampler2D uNoise;
uniform vec2 uBeamGeo;   // x: mean beam envelope (lights the ground pools), y: phone layout (0/1)
uniform float uDither8;  // 1 when the frame buffer is 8-bit (no HalfFloat): dither in display space
uniform float uWorldT;   // world clock (s), frozen under reduced motion
uniform float uPitR;     // the akhara pit's radius = M4's chalk circle (1.6 desktop, 1.45 phone)
uniform vec4 uTwrA[4];   // floodlight tower i: lamp-bank centre (x, y), foot (x, y) — gl_FragCoord px
uniform vec4 uTwrB[4];   // … px per world unit at the bank and the foot, eye distance (fog), in front of the eye
uniform float uTwrK;     // tower presence (0..1): the UDAAN weight, shaped
varying vec4 vFar;

const vec3 LUMA = vec3(.2126, .7152, .0722);
const vec2 BANK = vec2(${f(FLOOD.size[0])}, ${f(FLOOD.size[1])});   // lamp bank (world units), 4 × 3 lamps
const vec3 LAMP = vec3(.86, .92, 1.);   // metal-halide white
const float SIL_DARK = .26;             // skyline: this much darker than the horizon sky AS DISPLAYED (see fill)
const float SIL_SOFT = .003;            // skyline edge softness (radians, + the pixel footprint): distance haze
const float SIL_MIST = .005;            // the ground mist the skylines stand in: their foot fades into the horizon
const float SPIRE_AZ = -.24;            // the AADI temple's azimuth (clear of the header on desktop)
float eraW(float e) { return clamp(1. - abs(uEra - e), 0., 1.); }
// band-limit a periodic pattern by its phase footprint w (radians per pixel): fades before it can alias
float bandLimit(float w) { return 1. - smoothstep(1.2, 3.2, w); }

vec3 skyBare(vec3 rd) {
  float h = max(rd.y, 0.);
  vec3 col = mix(uSkyHorizon, uSkyZenith, pow(h, .45));
  float b = h / .04, bp = exp(-b * b);
  col = mix(col, uBand, clamp(uBandK * bp, 0., 1.));                    // the band keeps its own hue
  col += uBand * uBandK * (.35 * bp + .2 * exp(-h * 9.));               // … and glows
  if (uFlood < .999) {   // sun lobes (one log2, three exp2), gone under the floodlights
    float l = log2(max(dot(rd, uKeyDir), 1e-4));
    col += uKeyColor * (exp2(1400. * l) * 3. + exp2(36. * l) * .22 + exp2(5. * l) * .06) * (1. - uFlood);
  }
  return col;
}

// ---- era skylines (sky pixels only): silhouettes standing on the horizon, heights in radians -------------------
// cover of a silhouette of height h at elevation y, soft edge e; vanishes smoothly as h → 0 (no sub-pixel slivers)
float silCov(float h, float y, float e) { return (1. - smoothstep(h - e, h + e, y)) * smoothstep(0., e, h); }
// the skyline's colour: the horizon sky as the Neutral shoulder (Post) will display it, SIL_DARK darker, a fifth of the
// way to the fog — a fixed on-screen contrast whether the band behind it is HDR (AADI, VIJAY) or not
vec3 silFill(vec3 hz) {
  float pk = max(max(hz.r, hz.g), max(hz.b, 1e-4)), d = .18;
  float np = pk > .82 ? 1. - d * d / (pk + d - .82) : pk;
  return mix(hz * (np * (1. - SIL_DARK) / pk), uFogColor, .2);
}
// AADI: a ragged tree line (.008–.015) and a temple — curvilinear shikhara (.03 tall, .01 half-wide), finial, mandapa
float hAadi(float az, vec4 sn) {
  float tr = .008 + .007 * smoothstep(.2, .9, .65 * sn.g + .45 * sn.r - .1);
  float x = (az - SPIRE_AZ) / .01, ax = abs(x);
  float sh = .03 * pow(max(1. - pow(ax, 1.6), 0.), .6);
  float fin = .036 * (1. - smoothstep(.07, .13, ax));
  float mx = x - 1.75, md = .0105 * (1. - smoothstep(.85, 1., abs(mx))) + .0035 * sqrt(max(1. - mx * mx / .2, 0.));
  return max(tr, max(max(sh, fin), md));
}
// VIRASAT: banyan canopies (.012–.018: broad domes from the Worley cells, crowns ragged by the fine fBm) over a line
// of low flat village roofs (.005)
float hVirasat(float az, vec4 sn) {
  float dome = pow(smoothstep(.4, .9, sn.a), .6);
  float canopy = (.013 + .006 * sn.r) * dome * (.86 + .28 * sn.g);
  float id = floor(az * 40.), r1 = hash12(vec2(id, 3.1)), r2 = hash12(vec2(id, 7.7));
  float roof = .007 * step(.3, r1) * (.75 + .5 * r2);
  return max(canopy, roof);
}
// UDAAN: the stadium bowl's rim (.02), its roof in shallow segments
float hUdaan(float az) {
  float seg = floor(az * 22.), r = hash12(vec2(seg, 1.7));
  return .02 * (.9 + .08 * sin(az * 3.1 + 1.2)) + .0012 * step(.5, r);
}
// VIJAY: a stadium's cantilever roof (≈ .02, sagging toward its tips) over the stands, across part of the horizon
const float ROOF_AZ = .12, ROOF_HALF = .5;
float hVijay(float az) {
  float x = (az - ROOF_AZ) / ROOF_HALF, span = 1. - smoothstep(.92, 1., abs(x));
  return .021 * (1. - .22 * x * x) * span;
}
// skyline cover at elevation y (x) and the VIJAY roof's glow strip (y)
vec2 skyline(float az, float y, vec4 sn, float e) {
  float on = smoothstep(.3, .9, uEra);   // none on the cover: its horizon stays clean behind the monument
  vec2 c = vec2(0.);
  if (on <= 0.) return c;
  float wA = eraW(1.), wV = eraW(2.), wU = eraW(3.), wJ = eraW(4.);
  if (wA > 0.) c.x += wA * silCov(hAadi(az, sn), y, e);
  if (wV > 0.) c.x += wV * silCov(hVirasat(az, sn), y, e);
  if (wU > 0.) c.x += wU * silCov(hUdaan(az), y, e);
  if (wJ > 0.) {
    // VIJAY: the roof, with the lit strip of its fascia (glow-coloured) just under the edge
    float h = hVijay(az), g = (y - (h - .0055)) / (.0009 + e);
    c += wJ * vec2(silCov(h, y, e), smoothstep(.004, .009, h) * exp(-g * g));
  }
  return c * on;
}

// fw = (rake phase, stripe phase, pitch edge) footprints, measured in uniform control flow by main()
// pit = 1 inside the akhara pit, lip = its rim of loose soil (both 0 outside AADI's look)
vec3 groundAlbedo(vec3 p, vec4 n, vec4 m, vec3 fw, float rakeS, float wA, float pit, float lip) {
  float wV = eraW(2.), wU = eraW(3.), wJ = eraW(4.);
  float grain = .88 + .24 * m.b;
  vec3 clay = vec3(0.);
  if (wA > 0.) {
    // AADI, the akhara: inside the chalk circle a pit of dug, raked soil (.94 + .06·sin(dot(p.xz, (.8, .6))·26 + 4n.g)),
    // darker and redder, with clods (Worley); a rim of loose soil (+8%); beyond it compacted pale earth with sparse
    // dry-grass tufts — no rakes, so the akhara reads as a place, not as endless dunes
    vec3 soil = uGround * vec3(.88, .80, .74) * (.94 + .06 * rakeS) * (.78 + .44 * n.r)
      * (1. - .22 * smoothstep(.55, .95, m.a)) * grain;
    vec3 pale = mix(uGround, vec3(dot(uGround, LUMA)), .22) * 1.12 * (.82 + .3 * n.r) * (.95 + .1 * m.b);
    float tuft = smoothstep(.93, .975, m.a);
    pale = mix(pale, uGround * vec3(1.04, .98, .62) * 1.05, tuft * .55);
    clay = mix(pale, soil, pit) * (1. + .08 * lip);
  }
  // VIRASAT: packed dusty earth, scuffed
  vec3 earth = uGround * (.72 + .56 * n.r) * (.9 + .2 * m.g) * (1. - .25 * smoothstep(.6, 1., n.a)) * grain;
  // UDAAN: turf with 6% mowing stripes (1.6 u bands across the field) + the pitch strip (|z| < .42, |x| < 2.4)
  float sq = clamp(sin(p.z * 1.9635) * 6., -1., 1.) * bandLimit(fw.y);
  vec3 turf = uGround * (1. + .06 * sq) * (.88 + .24 * n.r) * (.93 + .14 * m.g);
  // the pitch: rolled earth with a ragged grass edge, worn at the ends where the bowlers land
  float pw = fw.z + .03;
  float ez = abs(p.z) + (m.r - .5) * .05, ex = abs(p.x) + (n.g - .5) * .1;
  float pitch = (1. - smoothstep(.42 - pw, .42 + pw, ez)) * (1. - smoothstep(2.4 - pw, 2.4 + pw, ex));
  float wear = smoothstep(1.4, 2.2, abs(p.x)) * smoothstep(.2, .7, n.g);
  vec3 strip = uPitch * .5 * (.86 + .26 * n.r) * (.88 + .24 * m.b) * mix(1., .78, wear);
  strip = mix(strip, uGround * 1.6, .3 * smoothstep(.55, 1., m.a) * (1. - wear));  // grass creeping in
  turf = mix(turf, strip, pitch);
  // VIJAY: emerald, finer and fresher, faint stripes
  float sq2 = clamp(sin(p.z * 1.5708 + .7) * 6., -1., 1.) * bandLimit(fw.y * .8);
  vec3 emer = uGround * (.82 + .36 * n.r) * (1. + .04 * sq2) * (.88 + .24 * m.g);
  vec3 alb = clay * wA + earth * wV + turf * wU + emer * wJ;
  return mix(vec3(dot(alb, LUMA)), alb, .72);   // the light is already coloured: keep the earth from going neon
}

vec3 floodPools(vec3 p) {
  // light pools of four towers around the pitch + a soft wash over the square, cool white
  vec2 q = p.xz;
  float f = .5 * exp(-dot(q, q) / 26.);
  vec2 a = q - vec2(-4.6, -2.2), b = q - vec2(4.8, -2.6), c = q - vec2(-3.6, 3.6), d = q - vec2(3.8, 3.4);
  f += .4 * (exp(-dot(a, a) / 5.) + exp(-dot(b, b) / 5.) + exp(-dot(c, c) / 4.) + exp(-dot(d, d) / 4.));
  return vec3(.80, .88, 1.) * f;
}

// hz: the sky's colour at the horizon along this pixel's azimuth (skyline included) — the far ground converges to it
vec3 ground(vec3 p, float t, vec3 rd, vec4 n, vec4 m, vec3 fw, vec3 hz) {
  float wA = eraW(1.) + clamp(1. - uEra, 0., 1.);   // the cover shares the clay
  // the akhara pit: inside the chalk circle (edges smoothstepped over .06 u). The dug soil is heaped into a lip around
  // it, r ∈ [R − .08, R + .18]: a berm whose slopes (≤ .2) face the centre on the inside and away from it outside, so
  // the low key light rims it — the outer slope on the sun's side, the inner bank on the far side
  vec2 pc = p.xz - vec2(0., .9);
  float r = length(pc);
  float pit = wA > 0. ? 1. - smoothstep(uPitR - .03, uPitR + .03, r) : 0.;
  float lip = wA > 0. ? smoothstep(uPitR - .11, uPitR - .05, r) * (1. - smoothstep(uPitR + .15, uPitR + .21, r)) : 0.;
  float ti = clamp((r - uPitR + .08) / .1, 0., 1.), to = clamp((r - uPitR - .02) / .16, 0., 1.);
  float berm = .2 * (4. * ti * (1. - ti) - 4. * to * (1. - to));   // dh/dr: up the inner bank, down the outer slope
  // rakes as a height field inside the pit: albedo ripple + a bump the low key light rakes across
  float ph = dot(p.xz, vec2(.8, .6)) * 26. + 4. * n.g, bl = bandLimit(fw.x);
  float rakeS = sin(ph) * bl * pit;
  float slope = .11 * cos(ph) * bl * wA * pit;
  vec2 bank = -berm * wA * pc / max(r, 1e-3);
  vec3 N = normalize(vec3(-slope * .8 + bank.x, 1., -slope * .6 + bank.y));
  vec3 alb = groundAlbedo(p, n, m, fw, rakeS, wA, pit, lip);
  // the wall shadow, deepened: F's chunk blocks 65% of the key; a low sun's shadow blocks ~90%
  float occl = (1. - wallShadow(p)) / .65;
  vec3 key = uKeyColor * max(dot(N, uKeyDir), 0.) * (1. - .9 * occl) * 1.5;
  vec3 col = alb * (uFill * .6 + key);
  // glossy sheen toward a low sun (packed earth / dew), killed by the floodlights
  if (uFlood < .999) {
    vec3 rr = reflect(rd, N);
    col += uKeyColor * alb * pow(max(dot(rr, uKeyDir), 0.), 10.) * (1. - uFlood) * (1. - occl);
  }
  // photo bounce in front of the wall (the DESIGN's .35·exp(−1.6·d), stretched along the panel's width)
  col += uMeanPhoto * .35 * exp(-1.6 * length((p.xz - vec2(0., .6)) * vec2(.72, 1.))) * smoothstep(-.05, .35, p.z);
  if (uFlood * uBeamGeo.x > 1e-3) col += alb * floodPools(p) * uFlood * uBeamGeo.x * 4.;
  // contact shadow along the base of the wall
  float hw = uWall.x * .5;
  col *= 1. - .55 * exp(-9. * abs(p.z)) * (1. - smoothstep(hw + .02, hw + .18, abs(p.x)));
  // exp² fog; its far end in-scatters the horizon light, so distance glows into the haze instead of going muddy
  float fd = uFogDensity * t, fog = clamp(1. - exp(-fd * fd), 0., 1.);
  vec3 haze = mix(uFogColor, uSkyHorizon, .45 * smoothstep(.35, 1., fog));
  col = mix(col, haze, fog);
  // … and over the last few degrees it becomes the sky's own horizon colour: no seam where floor meets sky
  return mix(col, hz, fog * (1. - smoothstep(0., .06, -rd.y)));
}

// ---- UDAAN floodlight towers (positions: beams.ts) ----------------------------------------------------------------
// tower i at fc: a lattice mast tapering from its foot to the lamp bank, and the bank's 4 × 3 lamps. Returns the steel
// (rgb, cover); adds the lamps' HDR light and their haze halo to 'light'.
vec4 tower(vec2 fc, vec4 A, vec4 B, float env, inout vec3 light) {
  vec2 ax = A.xy - A.zw;
  float L = max(length(ax), 1e-3);
  vec2 up = ax / L, rt = vec2(up.y, -up.x), v = fc - A.zw;
  float a = dot(v, up), x = dot(v, rt), u = a / L;
  float sH = max(B.x, 1e-3), s = mix(B.y, sH, clamp(u, 0., 1.));
  // the mast, from the foot to under the bank: legs converge from .17 u to .06 u apart, X-braced in .24 u bays
  float uTop = 1. - .5 * BANK.y * sH / L;
  float hw = mix(.085, .03, clamp(u / uTop, 0., 1.)) * s;
  float inside = step(0., a) * step(u, uTop);
  float body = (1. - smoothstep(hw - .6, hw + .6, abs(x))) * inside;
  float leg = 1. - smoothstep(0., max(.016 * s, .9), hw - abs(x));
  float t = fract(a / (.24 * s)), xn = x / max(hw, 1e-3), dd = min(abs(xn - (2. * t - 1.)), abs(xn + (2. * t - 1.)));
  float bw = max(.014 * s, .8) / max(hw, 1e-3);
  float brace = 1. - smoothstep(bw * .5, bw * 1.5, dd);
  float mast = body * mix(.8, clamp(.22 + .78 * leg + .6 * brace, 0., 1.), smoothstep(3., 9., hw));
  // the lamp bank: a dark frame holding 4 × 3 lamps, facing the field (and so the camera)
  vec2 lp = vec2(x, a - L) / sH, bq = abs(lp) - .5 * BANK;
  float px = 1. / sH;   // one pixel in world units at the bank
  float frame = 1. - smoothstep(-.5 * px, .5 * px, max(bq.x, bq.y) - .02);
  vec2 cell = BANK / vec2(4., 3.), g = (lp + .5 * BANK) / cell, gi = floor(g), gf = (fract(g) - .5) * cell;
  float inGrid = step(0., gi.x) * step(gi.x, 3.) * step(0., gi.y) * step(gi.y, 2.);
  float lr = length(gf) - .36 * cell.y;
  float lamp = (1. - smoothstep(-.6 * px, .6 * px, lr)) * inGrid;
  // haze: steel and bank are fogged by distance; the lamps punch through, wrapped in a halo of in-scattered light
  float fd = uFogDensity * B.z, fog = clamp(1. - exp(-fd * fd), 0., 1.);
  // galvanised steel lit by the other towers (cool, brighter toward the bank), against the fogged far turf
  vec3 steel = mix((uKeyColor * .085 + uFill * .5) * (.7 + .45 * clamp(u, 0., 1.)), uFogColor, fog * .7);
  vec2 hv = (fc - A.xy) / (sH * .45);
  light += LAMP * env * ((4. * lamp) * (1. - .45 * fog) + .2 * exp(-dot(hv, hv)) * (1. - .3 * fog));
  vec3 rgb = mix(steel, steel * .45 + LAMP * .01, frame);   // the bank's frame; unlit lamps read as dark glass
  return vec4(rgb, max(mast, frame) * B.w);
}

// the four beams (screen space, from the projected lamp banks toward their aim points): the analytic cone (beams.ts)
// with a short glare at the bank's face (≈ a dozen px, it merges with the lamps' halo) over a long tail of in-scattered
// light streaked by the drifting haze — monotone from the bank for the first ~⅛ screen, so the shafts visibly leave
// the lamp banks and are hottest there
vec3 beams(vec2 fc) {
  vec2 q = fc / uRes.y;
  float s = 0., al, pp;
  for (int i = 0; i < 4; i++) {
    float c = uBeam[i] * beamCone(q, uBeamL[i], uBeamW[i], uBeamN[i], al, pp);
    if (c < 1e-4) continue;   // outside the cone: no haze fetch (explicit LOD, so the branch needs no derivatives)
    float hz = textureLod(uNoise, vec2(pp * 3.2 + .13 + .27 * float(i), al * .3 - uWorldT * .015), 0.).r;
    s += c * (.6 * exp(-max(al, 0.) / (.6 * uBeamW[i])) + .75 * mix(1., .3 + .7 * hz, smoothstep(.0, .12, al)));
  }
  return LAMP * s;
}

void main() {
  vec3 ro = cameraPosition;
  vec3 rd = normalize(vFar.xyz / vFar.w - ro);
  // the ground hit is evaluated for every pixel (the ray is clamped below the horizon for sky pixels), so all
  // texture LODs and fwidths come from uniform control flow
  vec3 rg = vec3(rd.x, min(rd.y, -1e-4), rd.z);
  float t = -ro.y / rg.y;
  vec3 p = ro + rg * t;
  vec2 uv = p.xz * .11, dx = dFdx(uv), dy = dFdy(uv);
  vec3 fw = vec3(fwidth(dot(p.xz, vec2(.8, .6)) * 26.), fwidth(p.z * 1.9635), fwidth(p.z) + fwidth(p.x));
  // the skyline: one noise fetch along the azimuth (its gradients taken here, in uniform control flow, so the fetch
  // itself may sit in the per-pixel branch below)
  float az = atan(rd.x, -rd.z), fy = fwidth(rd.y);
  vec2 su = vec2(az * 3. + .29, .37), sgx = vec2(dFdx(su.x), 0.), sgy = vec2(dFdy(su.x), 0.);
  vec2 sl = vec2(0.);
  vec3 hz = vec3(0.), fill = vec3(0.);
  if (rd.y > -.062 && rd.y < .046) {   // only the band where the ground converges and the skylines stand
    vec4 sn = textureGrad(uNoise, su, sgx, sgy);
    sl = skyline(az, rd.y, sn, SIL_SOFT + fy);
    // the horizon along this azimuth: the bare sky there. The far ground converges to it, and the skyline's foot is
    // lost in the same ground mist, so floor, mist and skyline meet at one colour everywhere along the horizon
    hz = skyBare(normalize(vec3(rd.x, 0., rd.z)));
    fill = mix(silFill(hz), hz, exp(-max(rd.y, 0.) / SIL_MIST));
  }
  // floor and sky meet over ≈ .5° (both converge to hz there, so this only softens what is left)
  float k = smoothstep(-.006, .003, rd.y);
  vec3 col = vec3(0.);
  if (k < 1.) {   // ground (or the horizon band): explicit gradients, so the branch never needs derivatives
    vec4 n = textureGrad(uNoise, uv, dx, dy);
    vec4 m = textureGrad(uNoise, uv * 4.3 + vec2(.37, .61), dx * 4.3, dy * 4.3);
    col = ground(p, t, rg, n, m, fw, hz) * (1. - k);
  }
  if (k > 0.) col += (mix(skyBare(rd), fill, sl.x) + uRim * sl.y * .2) * k;
  if (uTwrK > 1e-3) {   // uniform: the floodlight towers stand over the far turf and the sky
    vec3 light = vec3(0.);
    for (int i = 0; i < 4; i++) {
      // screen-space bounds (mast + bank + halo): most pixels skip the tower entirely (no derivatives inside)
      vec4 A = uTwrA[i];
      float pad = max(uTwrB[i].x, uTwrB[i].y) * 1.2 + 2.;
      vec2 lo = min(A.xy, A.zw) - pad, hi = max(A.xy, A.zw) + pad;
      if (any(lessThan(gl_FragCoord.xy, lo)) || any(greaterThan(gl_FragCoord.xy, hi))) continue;
      vec4 tw = tower(gl_FragCoord.xy, A, uTwrB[i], uBeam[i], light);
      col = mix(col, tw.rgb, tw.a * uTwrK);
    }
    col += light * uTwrK;
  }
  if (uFlood * dot(uBeam, vec4(1.)) > 1e-3)   // uniform branch: free when the lights are off
    col += beams(gl_FragCoord.xy) * uFlood * mix(1., .5, inRectSoft(gl_FragCoord.xy, uTextRect, 28. * uDpr));
  col *= uExposure;
  if (uDither8 > .5) {   // ±1 LSB triangular dither in (≈) display space; HalfFloat buffers do not need it
    float d = hash12(gl_FragCoord.xy) - hash12(gl_FragCoord.yx + 17.31);
    vec3 g = sqrt(max(col, 0.)) + d / 255.;
    col = g * g;
  }
  gl_FragColor = vec4(col, 1.);
  #include <colorspace_fragment>
}
`
