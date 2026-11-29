// Wall shaders (DESIGN.md §4.1). Prepend BUS_GLSL to the vertex shader and BUS_GLSL + CHUNKS to the fragment shader.
//
// Deviations from the §4.1 sketch, all for "frontal faces pixel-faithful, hairline seams only" under M3's yawed,
// raised and lens-shifted camera:
//   - prism size = cos of the offset from the nearest face, max(|c|, |s|), not the footprint shrink 1/(|c|+|s|): that
//     shrink opens a straight channel between neighbours at any small angle and the world shows through it (see
//     prismScale in physics.ts, which the CSS wall and the tests share).
//   - visibility is the real view's: every face is kept and FrontSide culling decides (no object-space collapse —
//     a face tilted back a few degrees is still front-facing to a camera yawed further than that).
//   - a non-main face (side or cap) whose exposed part projects under ~2.5 device px is a sliver: it takes the photo
//     on display at the edge it hangs on (its own x, clamped to the slat) — the main face's layer, or under reduced
//     motion the crossfading rest layers — so slivers never alias into dashes or fogged, world-coloured seam lines.
//     A side face's exposed length comes from the CPU (aExpose, physics.ts sideExposure): at small angles only a
//     riser |sin δ|·W long shows between neighbours, however squarely the camera faces it.
//   - intro: a face not yet revealed is the prism body (uCap, lit like the caps), not a dimmed photo: the first frame
//     is dark faces and lit bevels only (§1 "a dark barcode"), with no ghost of the quarter-turned VIJAY face.
//   - non-main faces sit uBias further along their view ray (same pixel, slightly deeper), so where a side face meets
//     a main face (shared edges, seams) the main face always wins the depth test.
//   - `front` is measured on the slat's own (object-space) normal, not on N·V: a face that is turned home is the true
//     photo whatever the camera angle (N·V is still used for the anisotropic LOD bias and the rim).
//   - fog and rim apply to turning faces, sides and caps only (the world is atmosphere; the photos stay ungraded).
// Additions: reduced-motion layer crossfade (uRM, uLayerA/B, uFade) and the exit fan glow (uFan × uGlow on the
// turned bevels, HDR so it blooms).

export const WALL_VERT = /* glsl */ `
uniform float uSlatW;
uniform float uN;
uniform float uBias;
attribute float aFace;
attribute vec2 aFaceUV;
attribute float aSlat;
attribute float aAngle;
attribute float aReveal;
attribute vec2 aExpose;
varying vec3 vN;
varying vec3 vNO;
varying vec3 vWorld;
varying vec2 vUV;
varying float vEdge;
varying float vTurn;
varying float vZ;
varying float vThin;
varying float vEdgeU;
flat varying float vFace;
flat varying float vReveal;
flat varying float vMainL;

void main() {
  float th = aAngle, c = cos(th), s = sin(th), k = max(abs(c), abs(s));
  vec3 p = position;
  // size: cos of the offset from the nearest face (+0.6% seam overlap) — neighbours at equal angles share a side
  // plane, so no channel opens between them (physics.ts prismScale)
  p.xz *= uSlatW * 1.006 * k;
  p.xz = vec2(c * p.x + s * p.z, -s * p.x + c * p.z);
  p.z += .5 * uSlatW * abs(sin(2. * th));                   // turning slats lift toward the viewer
  p.y = (p.y + .5) * uWall.y + uWall.z;
  p.x += ((aSlat + .5) / uN - .5) * uWall.x;
  vec3 n = normal;
  n.xz = vec2(c * n.x + s * n.z, -s * n.x + c * n.z);
  // the slat's main (most frontal) face; M+1 is its right side face, M+3 its left
  float mainL = mod(floor(-th / 1.5707963 + .5), 4.);
  bool isMain = aFace < 3.5 && abs(aFace - mainL) < .5;
  float exposed = aFace > 3.5 ? k : abs(aFace - mod(mainL + 1., 4.)) < .5 ? aExpose.y
    : abs(aFace - mod(mainL + 3., 4.)) < .5 ? aExpose.x : k;
  vec4 wp = modelMatrix * vec4(p, 1.);
  vec4 mv = viewMatrix * wp;
  vec3 wn = normalize(mat3(modelMatrix) * n);
  // how wide the exposed part of this face projects (device px): exposed length × facing × px per world unit at this
  // depth. Slivers take the main face's edge colour (vThin); back-facing faces are culled by the rasteriser.
  float facing = dot(wn, normalize(cameraPosition - wp.xyz));
  float px = max(facing, 0.) * uSlatW * exposed * projectionMatrix[1][1] * .5 * uRes.y / max(-mv.z, 1e-3);
  vThin = isMain ? 0. : 1. - smoothstep(.75, 2.5, px);
  // non-main faces: a hair deeper along the same view ray (no screen shift), so main faces win every tie
  if (!isMain) mv.xyz *= 1. + uBias / max(length(mv.xyz), 1e-3);
  gl_Position = projectionMatrix * mv;
  // the main face's photo u at this x (clamped to the slat): the edge a sliver hangs on
  vEdgeU = clamp(p.x / uWall.x + .5, aSlat / uN, (aSlat + 1.) / uN);
  vMainL = mainL;
  vNO = n;
  vN = wn;
  vWorld = wp.xyz;
  vUV = vec2((aSlat + aFaceUV.x) / uN, aFaceUV.y);
  vEdge = aFaceUV.x;
  vTurn = abs(sin(2. * th));
  // how far forward this point of the prism is: 1 on its leading (convex) corner, lower toward the grooves
  vZ = (-s * position.x + c * position.z) / (.5 * (abs(c) + abs(s)));
  vFace = aFace;
  vReveal = aReveal;
}
`

export const WALL_FRAG = /* glsl */ `
uniform float uLod;
uniform vec3 uSpecDir;
uniform float uFan;
uniform float uRM;
uniform float uLayerA;
uniform float uLayerB;
uniform float uFade;
varying vec3 vN;
varying vec3 vNO;
varying vec3 vWorld;
varying vec2 vUV;
varying float vEdge;
varying float vTurn;
varying float vZ;
varying float vThin;
varying float vEdgeU;
flat varying float vFace;
flat varying float vReveal;
flat varying float vMainL;

void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vWorld);
  float nv = max(dot(N, V), 0.);
  float cap = step(3.5, vFace);
  float fz = max(normalize(vNO).z, 0.), fz2 = fz * fz, front = fz2 * fz2 * (1. - cap);
  // one array fetch, explicit LOD (no derivative spikes at slat / face seams); oblique faces bias toward coarser mips
  vec2 uv = vec2(vUV.x, 1. - vUV.y);
  float lod = uLod + .5 * log2(1. / max(nv, .25));
  float layer = uRM > .5 ? uLayerA : min(vFace, 3.);
  vec3 photo = textureLod(uPhotos, vec3(uv, layer), lod).rgb;
  if (uRM > .5 && uFade > 0.) photo = mix(photo, textureLod(uPhotos, vec3(uv, uLayerB), lod).rgb, uFade);
  vec3 lit = uFill + uKeyColor * max((dot(N, uKeyDir) + .35) / 1.35, 0.);
  vec3 face = mix(photo, uCap, cap) * mix(lit, vec3(1.), front);                              // home face = the photo
  // intro: a face not yet revealed is the prism body (the caps' material, lit like them), never a dim photo, so the
  // barcode is dark faces and lit bevels only; revealed faces (vReveal 1: every rest) take the untouched path
  vec3 body = uCap * lit;
  if (vReveal < 1.) face = mix(body, face, vReveal);
  vec3 col = face * uExposure;
  float e = min(vEdge, 1. - vEdge), aa = fwidth(vEdge), bev = 1. - smoothstep(0., .05 + aa, e);
  float convex = smoothstep(.9, .99, vZ);                       // near the prism's leading corner (both edges at rest)
  float groove = (1. - convex) * (1. - smoothstep(0., .14 + 1.5 * aa, e));
  col *= (1. - .06 * (1. - smoothstep(0., 1.5 * aa + .02, e))) * (1. - .6 * vTurn * groove);   // hairline at rest; grooves
  float spec = pow(max(dot(N, normalize(uSpecDir + V)), 0.), 48.);
  col += uKeyColor * spec * (.25 + .75 * bev * convex) * (1. - front) * .6;                     // machined leading edge
  col += (uRim * .22 + uChalk * .1) * bev * convex * smoothstep(0., .3, vTurn);                // catch-light, even on a 5° brush
  col += uChalk * bev * (1. - vReveal) * .8;                                                  // intro: the barcode
  col += uGlow * (.8 * bev * convex + .025) * vTurn * uFan;                                   // exit: the fan glows
  // rim on grazing faces, weighted by how far the face has turned into view (a 2° sliver must not glow like a 40° face)
  vec3 atm = fogMix(col + uRim * pow(1. - nv, 3.) * .35 * smoothstep(0., .35, fz), vWorld);
  col = mix(atm, col, front);
  // slivers (side faces and caps under ~2.5 device px; no MSAA below tier 3): the photo on display at the edge they
  // hang on — the seam column for a side face, the top / bottom row for a cap — with the seam's hairline shade. The
  // photo on display is the slat's main face, or under reduced motion (θ 0) the crossfading rest layers; an
  // unrevealed sliver is the prism body like its face. Never fogged or rim-lit: a 1–2 px riser between two photos
  // must not draw a world-coloured line.
  if (vThin > .001) {
    vec2 euv = vec2(vEdgeU, cap > .5 ? (vNO.y > 0. ? 0. : 1.) : uv.y);
    vec3 edge = textureLod(uPhotos, vec3(euv, uRM > .5 ? uLayerA : vMainL), uLod).rgb;
    if (uRM > .5 && uFade > 0.) edge = mix(edge, textureLod(uPhotos, vec3(euv, uLayerB), uLod).rgb, uFade);
    if (vReveal < 1.) edge = mix(body, edge, vReveal);
    col = mix(col, edge * uExposure * .94, vThin);
  }
  gl_FragColor = vec4(col, 1.);
  #include <colorspace_fragment>
}
`
