// The Throw's GLSL (DESIGN.md §4.7): the user's own lime trail (256 samples, analytic — the flight parabola is
// evaluated in the vertex shader, so nothing is uploaded per frame) and the lathe javelin (sky reflection + key
// specular). Both draw over the wall like the official arc: the throw leaves the photo (its lane is chosen so the
// landing never sits on the picture, ballistics.chooseLane).

/** Trail ribbon: sample i sits at horizontal distance x = (i/(N−1))·headX along the lane, on the flight parabola.
 *  Samples past N − 1 are a second strip in the same draw: the landing mark, a small ring (r .2 u) round the spot the
 *  javelin stuck, drawn on round from the camera side as it lands (M8: the landing reads, not only the label). */
export const TRAIL_VERT = /* glsl */ `
attribute float aI;
attribute float aSide;
uniform float uN1;
uniform float uRingN1;  // ring samples − 1
uniform vec3 uStart;    // flight start (the tip at release)
uniform vec2 uLane;     // horizontal unit direction (x, z)
uniform vec3 uFlight;   // D, tan a, head x
uniform vec3 uTrailW;   // world width, min px, max px (core)
uniform float uRingR;   // landing ring radius (world u)
varying float vT;
varying float vSide;
varying float vWPx;
varying float vBack;    // horizontal distance behind the head (world u along the lane)
varying float vRing;    // 1 on the landing ring
varying vec3 vWorld;

vec3 trailAt(float i) {
  float x = (i / uN1) * uFlight.z, D = max(uFlight.x, 1e-3), tA = uFlight.y, y0 = uStart.y;
  return vec3(uStart.x + uLane.x * x, y0 + x * tA - ((y0 + D * tA) / (D * D)) * x * x, uStart.z + uLane.y * x);
}
vec3 ringAt(float j) {
  float a = 1.5707963 + 6.2831853 * j / uRingN1;     // from the camera side (+z), once round
  return vec3(uStart.x + uLane.x * uFlight.x + uRingR * cos(a), .004, uStart.z + uLane.y * uFlight.x + uRingR * sin(a));
}

void main() {
  float i = aI, ring = step(uN1 + .5, i), j = i - uN1 - 1.;
  vec3 P, Pp, Pn;
  if (ring > .5) { P = ringAt(j); Pp = ringAt(max(j - 1., 0.)); Pn = ringAt(min(j + 1., uRingN1)); }
  else { P = trailAt(i); Pp = trailAt(max(i - 1., 0.)); Pn = trailAt(min(i + 1., uN1)); }
  mat4 vp = projectionMatrix * viewMatrix;
  vec4 c = vp * vec4(P, 1.), cp = vp * vec4(Pp, 1.), cn = vp * vec4(Pn, 1.);
  vec2 hr = .5 * uRes;
  float w0 = max(c.w, 1e-4);
  vec2 t = cn.xy / max(cn.w, 1e-4) * hr - cp.xy / max(cp.w, 1e-4) * hr;
  float tl = length(t);
  t = tl > 1e-6 ? t / tl : vec2(1., 0.);
  float focal = projectionMatrix[1][1] * hr.y;
  // the ring is a fine chalk-weight line (1.6 px floor); the trail its own weight
  float wPx = mix(clamp(uTrailW.x * focal / w0, uTrailW.y * uDpr, uTrailW.z * uDpr),
                  clamp(.022 * focal / w0, 1.6 * uDpr, 2.6 * uDpr), ring) * 2.4;   // core + glow skirt
  c.xy += vec2(-t.y, t.x) * aSide * (.5 * wPx) / hr * c.w;
  c.z = -.9999 * c.w;
  gl_Position = c;
  vT = ring > .5 ? j / uRingN1 : i / uN1;
  vSide = aSide;
  vWPx = wPx;
  vRing = ring;
  vBack = ring > .5 ? 9. : (1. - vT) * uFlight.z;
  vWorld = P;
}
`

export const TRAIL_FRAG = /* glsl */ `
uniform float uTrailA;
uniform float uHeadGlow;  // comet at the javelin while it flies, settling to an even line after the landing
uniform vec3 uLime;       // the lime of the trail (linear, HDR multiplier applied)
uniform float uLanded;    // 0 → 1 once the javelin sticks: the trail lets go of its last stretch so the javelin reads
uniform vec4 uKnock;      // the 87.58 label's text box (canvas CSS px, top-left origin; empty when z ≤ x): knocked out
varying float vT;
varying float vSide;
varying float vWPx;
varying float vBack;
varying float vRing;
varying vec3 vWorld;

void main() {
  float x = abs(vSide), px = 2. / max(vWPx, 1.), coreW = 1. / 2.4;
  float core = 1. - smoothstep(coreW - .75 * px, coreW + .75 * px, x);
  float skirt = 1. - smoothstep(coreW, 1., x);
  skirt *= skirt;
  float along = smoothstep(0., .08, vT) * mix(.55 + .45 * vT, 1., 1. - uHeadGlow);
  // the landing ring draws on round with the landing (uLanded), at full strength
  along = mix(along, smoothstep(vT - .04, vT, uLanded * 1.04) * uLanded, vRing);
  float comet = uHeadGlow * exp(-9. * (1. - vT)) * (1. - vRing);
  float a = (core + (1. - core) * skirt * .4) * along * uTrailA;
  a *= mix(1., smoothstep(.42, .8, vBack), uLanded);   // the stuck javelin (≈ .3–.45 u of shaft along the lane) stands clear
  if (uKnock.z > uKnock.x) {                             // the record label stays legible: the trail passes behind it
    vec2 fc = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;
    vec2 k0 = smoothstep(uKnock.xy - 9., uKnock.xy + 2., fc), k1 = 1. - smoothstep(uKnock.zw - 2., uKnock.zw + 9., fc);
    a *= 1. - .9 * k0.x * k0.y * k1.x * k1.y;
  }
  if (a < .002) discard;
  vec3 col = uLime * (1. + 2.2 * comet);
  float fd = distance(vWorld, cameraPosition) * uFogDensity * .4;
  col = mix(col, uFogColor * .6, clamp(1. - exp(-fd * fd), 0., 1.)) * uExposure;
  vec4 o = linearToOutputTexel(vec4(col, 1.));
  gl_FragColor = vec4(o.rgb * a, a * .25);
}
`

/** Lathe javelin: radius kept ≥ uMinPx (CSS px, diameter) so it never aliases away in the distance. */
export const JAVELIN_VERT = /* glsl */ `
uniform float uRMax;
uniform float uLen;
uniform float uMinPx;
varying vec3 vN;
varying vec3 vWorld;
varying float vY;

void main() {
  vec4 axisW = modelMatrix * vec4(0., position.y, 0., 1.);
  vec4 ac = projectionMatrix * viewMatrix * axisW;
  float focal = projectionMatrix[1][1] * .5 * uRes.y;
  float k = max(1., .5 * uMinPx * uDpr * max(ac.w, 1e-4) / focal / uRMax);
  vec4 wp = modelMatrix * vec4(position.x * k, position.y, position.z * k, 1.);
  vWorld = wp.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  vY = position.y / uLen;
  gl_Position = projectionMatrix * viewMatrix * wp;
  gl_Position.z = -.9999 * gl_Position.w;
}
`

export const JAVELIN_FRAG = /* glsl */ `
uniform float uAlpha;
uniform float uClip;      // 1: the part behind P0 is still inside the photo
uniform vec3 uClipP;
uniform vec3 uClipN;
varying vec3 vN;
varying vec3 vWorld;
varying float vY;

void main() {
  float emerge = 1.;
  if (uClip > .5) {
    float d = dot(vWorld - uClipP, uClipN);
    if (d < 0.) discard;
    emerge = smoothstep(0., .025, d);
  }
  vec3 N = normalize(vN), V = normalize(cameraPosition - vWorld);
  float nv = max(dot(N, V), 0.);
  // a painted aluminium shaft (bright, like the one in the photo), a dark cord grip, a polished steel tip
  float grip = step(.5, vY) * step(vY, .62), tipM = smoothstep(.88, .9, vY);
  vec3 base = mix(vec3(.78, .8, .82), vec3(.05, .045, .04), grip);
  base = mix(base, vec3(.62, .64, .68), tipM);
  // analytic sky in the reflection: horizon → zenith, the band at the horizon, the ground below
  vec3 R = reflect(-V, N);
  float h = R.y;
  vec3 sky = mix(uSkyHorizon, uSkyZenith, pow(clamp(h, 0., 1.), .45)) + uBand * uBandK * exp(-(h / .07) * (h / .07));
  sky = mix(uGround * .5 + uFill * .2, sky, smoothstep(-.06, .02, h));
  float fres = .04 + .96 * pow(1. - nv, 5.);
  // studio-ish ambient so the hero object never goes black when the key is behind it (VIJAY's key is a back light)
  float wrap = max((dot(N, uKeyDir) + .6) / 1.6, 0.);
  vec3 amb = vec3(.46) + uFill * 1.6 + uSkyHorizon * .35;
  vec3 lit = base * (amb + uKeyColor * wrap * .55);
  vec3 spec = uKeyColor * pow(max(dot(N, normalize(uKeyDir + V)), 0.), 60.) * mix(1.4, .05, grip)
            + vec3(.9) * pow(max(dot(N, normalize(vec3(.3, .8, .55) + V)), 0.), 90.) * (1. - grip) * .6;
  vec3 col = lit + sky * mix(.18, .7, tipM) * (.4 + .6 * fres) * (1. - grip) + spec + uRim * pow(1. - nv, 3.) * .5;
  col = fogMix(col, vWorld) * uExposure;
  float a = uAlpha * emerge;
  vec4 o = linearToOutputTexel(vec4(col, 1.));
  gl_FragColor = vec4(o.rgb * a, a);
}
`
