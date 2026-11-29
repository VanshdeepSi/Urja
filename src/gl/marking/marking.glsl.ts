// The Line ribbon (DESIGN.md §4.6). 2S vertices (aI = sample index, aSide = ±1) read the RGBA32F rows texture
// (shapes.ts: xyz + w, w 0 pen-up · 1 chalk · 2 glow) and morph row k → k+1 per sample:
//   k = min(floor(uMorph), 2), f = uMorph − k,  m = smootherstep(f·1.35 − aT·.35)   (uMorph = damp(clamp(s−1,0,3), .18))
//   P = mix(row k, row k+1, m),  P.y += uLift[k]·sin(π·m)
// Width is screen-space, offset ⟂ to the i±1 screen tangent: the natural width (world width · focalPx / clip.w) with
// the §4.6 floor (chalk .035 u / 1.6 px, arc .045 u / 2.2 px) and a soft ceiling, cap·tanh(w/cap) (chalk 7 px, arc
// 4.8 px): near strokes never go heavy, but the line keeps its perspective taper (thin far, heavier near), so it reads
// as chalk on the ground rather than a flat vector overlay.
// Tuned beyond the §4.6 sketch, all visible in screenshots:
//   - heads (intro draw-on, the arc's launch) gate glow as well as visibility, so the pitch peels up as chalk and only
//     the drawn-on arc glows;
//   - a stroke present in both rows stays solid, a leaving one fades out by m = .5, an arriving one fades in after;
//   - the glow arc is pulled to the near plane so it draws over the wall (it leaves the tip *in* the photo), while
//     chalk keeps its true depth, so the wall hides the court behind it;
//   - while the javelin is in hand the arc starts at its tip (uGap); chalk fades inside the copy rect (uTextRect).
// Reduced motion: two instances crossfade whole rows (uXf) instead of morphing.
// Fragment: a dry chalk stroke (rough edge, pressure, streaks, an along-line density, dusty skirt) lit like the ground
// (the wall's shadow × the era's light) or a clean glow core with a soft skirt; premultiplied output, blended ONE,
// ONE_MINUS_SRC_ALPHA, the glow mostly additive.

export const MARKING_VERT = /* glsl */ `
attribute float aI;
attribute float aSide;
uniform highp sampler2D uRows;
uniform float uS1;
uniform float uMorph;
uniform vec3 uLift;
uniform vec2 uHead;
uniform vec4 uXf;      // reduced motion: rows of instance 0 / 1, and their opacities
uniform float uXfOn;   // 1 = crossfade whole rows (reduced motion), 0 = morph
uniform vec2 uWidthU;  // world width: chalk, glow
uniform vec2 uMinPx;   // min core width in CSS px: chalk, glow
uniform vec2 uMaxPx;   // max core width in CSS px: chalk, glow (keeps near strokes from going heavy)
uniform float uHalo;   // ribbon width / core width
uniform float uComet;  // comet strength at the arc's draw-on head
uniform float uGap;    // the arc starts this far along (aT) while the javelin is in hand: it leaves the javelin's tip

varying float vVis;
varying float vGlow;
varying float vSide;
varying float vCore;   // core half-width in ribbon units (|side| < vCore = solid line)
varying float vWPx;    // ribbon width in device px
varying float vComet;
varying float vT;
varying vec3 vWorld;

float ss5(float x) { x = clamp(x, 0., 1.); return x * x * x * (x * (x * 6. - 15.) + 10.); }
float liftOf(float k) { return k < .5 ? uLift.x : (k < 1.5 ? uLift.y : uLift.z); }

vec4 rowAt(float i, float r) { return texelFetch(uRows, ivec2(int(i + .5), int(r + .5)), 0); }

// Morphed sample i: position, visibility (heads applied), glow weight, raw pen weight (for tangents).
void sampleAt(float i, float k, float f, out vec3 P, out float vis, out float glow, out float pen) {
  float t = i / uS1;
  vec4 A = rowAt(i, k), B = rowAt(i, min(k + 1., 3.));
  float m = ss5(f * 1.35 - t * .35);
  P = mix(A.xyz, B.xyz, m);
  P.y += liftOf(k) * sin(3.14159265 * m);
  // heads gate both visibility and glow: the peeling pitch stays chalk (and fades) until the arc's head reaches it
  float ha = step(t, uHead.x), hb = step(t, uHead.y);
  // strokes in both rows stay solid; a stroke that leaves fades out by m = .5, one that arrives fades in after it
  float va = min(A.w, 1.) * ha, vb = min(B.w, 1.) * hb, f0 = smoothstep(0., .5, m), f1 = smoothstep(.5, 1., m);
  vis = va * (1. - f0) + vb * f1 + min(va, vb) * (f0 - f1);
  glow = mix(clamp(A.w - 1., 0., 1.) * ha, clamp(B.w - 1., 0., 1.) * hb, m);
  pen = mix(min(A.w, 1.), min(B.w, 1.), m);
}

void main() {
  float k, f, xa = 1.;
  if (uXfOn > .5) {
    bool second = gl_InstanceID > 0;
    k = second ? uXf.y : uXf.x; f = 0.; xa = second ? uXf.w : uXf.z;
  } else {
    k = min(floor(uMorph), 2.); f = uMorph - k;
  }
  float i = aI, ip = max(i - 1., 0.), inx = min(i + 1., uS1);
  vec3 P, Pp, Pn; float vis, glow, pen, visp, glowp, penp, visn, glown, penn;
  sampleAt(i, k, f, P, vis, glow, pen);
  sampleAt(ip, k, f, Pp, visp, glowp, penp);
  sampleAt(inx, k, f, Pn, visn, glown, penn);

  mat4 vp = projectionMatrix * viewMatrix * modelMatrix;
  vec4 c = vp * vec4(P, 1.), cp = vp * vec4(Pp, 1.), cn = vp * vec4(Pn, 1.);
  vec2 hr = .5 * uRes;
  float w0 = max(c.w, 1e-4);
  vec2 s = c.xy / w0 * hr, sp = cp.xy / max(cp.w, 1e-4) * hr, sn = cn.xy / max(cn.w, 1e-4) * hr;
  // tangent: ignore the stretch toward a hidden neighbour when this sample is hidden too (pen-up jumps)
  vec2 t = (sn - s) * max(penn, pen) + (s - sp) * max(penp, pen);
  float tl = length(t);
  t = tl > 1e-6 ? t / tl : vec2(1., 0.);
  vec2 n = vec2(-t.y, t.x);

  float focal = projectionMatrix[1][1] * hr.y;
  float cap = mix(uMaxPx.x, uMaxPx.y, glow) * uDpr, natural = mix(uWidthU.x, uWidthU.y, glow) * focal / w0;
  float core = max(cap * tanh(natural / cap), mix(uMinPx.x, uMinPx.y, glow) * uDpr);
  float halo = mix(uHalo, uHalo * 1.35, glow);
  float wPx = core * halo;
  c.xy += n * aSide * (.5 * wPx) / hr * c.w;
  c.z = mix(c.z, -.9999 * c.w, glow);
  gl_Position = c;

  vVis = vis * xa * step(1e-4, c.w) * mix(1., smoothstep(uGap * .55, uGap + 1e-5, i / uS1), glow);
  vGlow = glow;
  vSide = aSide;
  vCore = 1. / halo;
  vWPx = wPx;
  float tt = i / uS1;
  vComet = glow * step(tt, uHead.y) * exp(-40. * max(uHead.y - tt, 0.)) * uComet;
  vT = tt;
  vWorld = (modelMatrix * vec4(P, 1.)).xyz;
}
`

export const MARKING_FRAG = /* glsl */ `
uniform float uFade;
uniform float uArcDim;
uniform float uLightRef;  // the ground's light at AADI (luminance of fill·.6 + key·max(keyDir.y, 0)): chalk's 1.0
varying float vVis;
varying float vGlow;
varying float vSide;
varying float vCore;
varying float vWPx;
varying float vComet;
varying float vT;
varying vec3 vWorld;

float h13(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(mix(h13(i), h13(i + vec3(1, 0, 0)), f.x), mix(h13(i + vec3(0, 1, 0)), h13(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h13(i + vec3(0, 0, 1)), h13(i + vec3(1, 0, 1)), f.x), mix(h13(i + vec3(0, 1, 1)), h13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}

void main() {
  if (vVis < .002) discard;
  float x = abs(vSide);
  float px = 2. / max(vWPx, 1.);                       // one device pixel in ribbon units
  // chalk: a dry stroke — rough edges, slow pressure changes along the line, faint streaks, a dusty skirt.
  // glow: a clean core with a soft skirt (reads as bloom below tier 2).
  // (noise scales are picked to resolve at the stroke's 3–7 px: edge bites every ~6 px, streaks every ~5, grain ~2)
  vec3 q = vWorld * 24.;
  float pressure = vnoise(q * .35), rough = vnoise(q * 1.25 + 7.1), streak = vnoise(vec3(q.xz * 1.6, vSide * 2.4));
  float grain = vnoise(q * 4. + 3.7);
  float density = .8 + .2 * vnoise(vWorld / .35 + 11.3);  // how much chalk the line holds, along it (.35 u wavelength)
  float edge = vCore * mix(.66 + .5 * rough, 1., vGlow);
  float core = 1. - smoothstep(edge - .75 * px, edge + .75 * px, x);
  float body = mix((.78 + .22 * pressure) * (.8 + .2 * streak) * (.72 + .28 * grain) * density, 1., vGlow);
  float skirt = 1. - smoothstep(vCore * .8, 1., x);
  skirt *= skirt;
  float dust = mix(.18 * (.35 + .65 * grain), .38, vGlow);
  float a = (core * body + (1. - core) * skirt * dust) * vVis * uFade * mix(uChalkA, 1., vGlow);
  a *= 1. - mix(.82, .5, vGlow) * inRectSoft(gl_FragCoord.xy, uTextRect, 28. * uDpr); // never fight the copy
  vec3 glow = uGlow * (uArcDim + 2.4 * vComet);
  // chalk is lit like the ground it lies on: it sinks into the wall's shadow and follows the era's light (normalised to
  // AADI, held within .6–1.1 so the line stays legible at dusk and never glares under the floodlights). The arc glows.
  float light = clamp(dot(uFill * .6 + uKeyColor * max(uKeyDir.y, 0.), vec3(.2126, .7152, .0722)) / uLightRef, .6, 1.1);
  vec3 chalk = uChalk * mix(.55, 1., wallShadow(vWorld)) * light;
  vec3 col = mix(chalk, glow, vGlow);
  float fd = distance(vWorld, cameraPosition) * uFogDensity * mix(1., .4, vGlow);
  col = mix(col, uFogColor * mix(1., .6, vGlow), clamp(1. - exp(-fd * fd), 0., 1.)) * uExposure;
  if (a < .002) discard;
  vec4 o = linearToOutputTexel(vec4(col, 1.));
  gl_FragColor = vec4(o.rgb * a, a * (1. - .8 * vGlow));
}
`
