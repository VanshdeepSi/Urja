# URJA 2027 · Home — PALAT (पलट), the page you turn by hand

This file is the single source of truth for F and M1–M5. It is built from concept B, with grafts from A, C and D.

**Figma** is not connected in this session, so all motion is numeric. Each spring in §2.4 maps 1:1 to a Figma Smart Animate custom spring (mass 1, stiffness ω², damping 2ζω). §3.2 is the storyboard. `motion.ts` exports these same tokens.

## 1. Direction

One heavy, machined object stands in a field at the edge of the day: a 4:5 lenticular wall of square prisms, with one era on each face. You scroll, drag, flick or key it, and it turns like a real sign. A wave of sprung prisms clicks onto the next era, shedding energy as clay dust, indigo pigment, floodlight photons and lime charge.

Beneath the wall, a single chalk line retraces the eras:
- an akhara circle;
- the kabaddi midline the wall stands on;
- 22 yards;
- an arc that leaves the tip of Chopra's javelin in the photo, flies up and to the left, and lands at 87.58 m inside a new akhara circle.

Light runs from pre-dawn clay to indigo dusk, then floodlit night, then emerald dawn. Photos stay full colour, ungraded and pixel-faithful at rest; the world around them is atmosphere only.

**Signature moments**
1. **The Turn.** 28 prisms (24 on phone) turn 90° per chapter in a wave. The wave starts at the right edge when you scroll, or under your finger when you drag. Letters flip on the same wave. The first frame is a dark barcode of prism edges, match-cut from the preloader bars, which flips in from the wrestlers outward.
2. **The Line.** The chalk morphs circle → court → pitch (with chalk stumps) → arc. The arc launches from photo uv (0.60, 0.44), heads up and to the left, and lands in a ring labelled "← 87.58 m · TOKYO 2020".
3. **The Throw.** At VIJAY, grip the javelin where it leaves the photo and flick it. Real ballistics measure your throw against 87.58 m, then hand off to "Back your pick →".

**Judges' fixes (binding, implemented in §2–§8):** frontal hero; anti-blinds geometry; 80vw phone wall; era atmosphere; toys and sound cut; arc up-left; always-snap, ζ .75; exclusive copy; separate throw trail; one array texture and baked noise; gated phone bloom; substep cap; lvh canvas; off-clip culling.

**Never:** CA, SMAA, dolly-zooms, chase cams, tower meshes, troika `Text`, duotone, cursor trails, docks, card stacks.

## 2. Visual system

### 2.1 Palette

| | P0 COVER | P1 AADI | P2 VIRASAT | P3 UDAAN | P4 VIJAY |
|---|---|---|---|---|---|
| sky zenith→horizon | #0D0A0E→#4A2A22 | #251917→#D9925E | #0A0C26→#3D3A86 | #02060F→#0B2554 | #04140F→#2F7D63 |
| band (k) | #C9774A .25 | #FFC48F .55 | #E39A45 .70 | #5BA6FF .15 | #DDF8A6 .60 |
| fog (density) | #22161A .030 | #6B4532 .026 | #1B1C48 .030 | #0A1A33 .034 | #0E3B2A .024 |
| ground | #2B1B14 | #6B3A22 | #2A2440 | #0F3A2E, pitch #A88B5E | #0B3B26 |
| key ×I (dir) | #FFB27A ×.35 (.78,.10,.62) | #FFC48F ×1 (.78,.30,.55) | #9EA8FF ×.8 (−.45,.22,−.86) | #F2F7FF ×1.25 (.15,.92,.36) | #F4FFE6 ×.95 (−.35,.25,−.90) |
| ink / paper | #0B0908 / #F3EADB | #15100D / #F3EADB | #0D0F2E / #ECEBFA | #05122A / #EAF2FF | #03150E / #EFFFF4 |
| accent (≥6.3:1) | #E58A55 | #E8743B | #9EA4FF | #6FA6FF | #C6F432 |
| glow (HDR) | #FFB27A ×1.6 | #FF9A5C ×2 | #8F9BFF ×2 | #EAF3FF ×2.6 | #C8FF3C ×2.4 |
| particle | #C98A5E | #D9A27A | #7C86FF | #DCEBFF | #B6FF3A |
| exposure · bloom | .86 · .50 | 1 · .45 | 1 · .60 | 1 · .90 | 1 · .80 |

**Blending.** Each frame, `sPal = damp(s, .25)` and w = smoothstep(.15, .85, fract(sPal)). Neighbouring palettes are mixed in linear RGB by w, and direction vectors are re-normalised.
- Chalk uses paper (α .55 at P0); the VIJAY arc uses glow.
- Exit, with e = s − 4: exposure ×(1 − .6e), fog ×(1 + e), bloom ×(1 − .5e).
- The DOM vars use the same blend.
- The Record section uses paper #F1E6D2, ink #120E0B and accent #A8481C (4.7:1).

### 2.2 Type

All fonts are FontFace from fetched bytes, so there is no FOUT.

| Role | Font | Size |
|---|---|---|
| Era h2 (caps, lh .84) | Barlow Condensed 800 | clamp(4.5rem,11.2vw,11rem) |
| Section h2 | Barlow Condensed 800 | clamp(3rem,7.2vw,7rem) |
| Buttons, chips (caps, ≥44 px) | Barlow Condensed 700 | clamp(.875rem,.84rem+.15vw,1rem) |
| Numerals, GL words | Archivo Black | clamp(2.5rem,6vw,5.5rem) |
| Tagline / subtitle | Instrument Serif Italic | clamp(1.875rem,3.9vw,3.5rem) / clamp(1.75rem,3.4vw,3.25rem) |
| Body (lh 1.55, ≤38ch) | DM Sans 400/600 | clamp(.97rem,.9rem+.25vw,1.0625rem) |
| Labels, data (caps, .08em) | IBM Plex Mono | clamp(.6875rem,.66rem+.12vw,.8125rem) |

### 2.3 Grid and slots

**Desktop, 1440×900.** 12 columns, 72 px margin, 24 px gutter, 72 px header.

| Slot | Geometry |
|---|---|
| `wallChapter` | 60svh × .85, centred at (64vw, 42svh) → x 692–1151, y 108–648 |
| `wallHero` | 50svh, centred at (62vw, 58svh) |
| `copy` | x 72–598, bottom at 88svh; VIJAY top ≥ 48svh |
| Landing reserve | x 14–36vw, y 36–48svh |
| Rail | x 1324–1368 |

Scrim: ink 82%→0 over the left 46vw. On the cover it runs from the bottom instead, 0→70% from 60svh.

**Phone, 390×844.** 4 columns, 20 px margin, 12 px gutter, 56 px header, safe-area insets.

| Slot | Geometry |
|---|---|
| `wallChapter` | 80vw → x 39–351, y 78–445 |
| `wallHero` | 62vw, centred at (50vw, 52svh) |
| `copy` | y 452–820; the h2 may overlap the wall by ≤ 12 px |
| Rail | Inline above the copy |

Scrim: ink 0→92% across 50–66svh, rising from the bottom.

**Which layout (amended, X1).** The stacked phone layout needs a narrow *portrait* viewport: `(max-width: 767px) and (orientation: portrait)` (`layout.ts phoneLayout`, U ×.85 only there). A narrow landscape viewport (a landscape phone, 200% zoom) gets the side-by-side layout. The header, the sections and the tokens stay width-based (`--header` 56 px below 768 px wide).
- **Under the header, never.** `--chapter-h: min(60svh, 47vw, 100svh − header − 28px)`; `wallChapter` top = max(42svh, header + 14px + h/2) (844×390: y 86–320). The rail's top is max(header + 12px, 42svh − 150px); it widens past 44 px only when its counter's text needs it (200% text).
- **Short mode, ≤ 560 px tall.** The copy runs to 16 px above the bottom and widens to 32 px short of the wall; chips and records leave the stage visually (still in the accessibility tree; the facts are in the Record section); CTAs are 40 px tall on one row where they fit; the rail drops its glyph. ChapterCopy `fit()` aims at min(copy slot bottom, stage bottom − 16) and may use 8 px more; a column still taller than that scrolls inside its own box (`.is-scroll`: the bottom edge fades while more is below; focus scrolls a CTA into view; a wheel or swipe scrolls the column while it can, then the page). Overlays (labels, the throw's lane) read the measured header height (`view.header`).

### 2.4 Motion tokens

| Spring | ω | ζ | k | c | Use |
|---|---|---|---|---|---|
| TURN | 14 | .75 | 196 | 21 | slats (coupling 60, detent 10) |
| BRUSH | 12 | .50 | 144 | 12 | hover/tap tilt |
| STRIP | 10 | .70 | 100 | 14 | backdrop strips |
| SCROLL | 8 | 1 | 64 | 16 | snap, keys, rail (velocity-seeded) |
| UI | 18 | .70 | 324 | 25.2 | controls, odometer, rubber band, javelin |
| QUIVER | 44 | .08 | 1936 | 7 | javelin landing |

**Damp smoothTimes:** s .12, palette .25, camera .30, line .18, labels .15, parallax .40, lean .20.

**Curves:** waves use `smootherstep`. CustomEase `reveal` "M0,0 C0.16,0.84 0.3,1 1,1" handles text masks. CustomEase `travel` "M0,0 C0.7,0 0.3,1 1,1" handles anchor jumps, with duration clamp(.6 + |Δy|/4000, .8, 1.6) s.

**Time-driven motion, and nothing else:** intro, 7 s shimmer, LIVE dot (1.6 s sine), throw flight, quiver, beam flicker, preloader exit, Flip tabs.

No linear tweens. Physics runs at 120 Hz with semi-implicit Euler.

## 3. Page structure

### 3.1 Sections

**Order** (heights desktop/phone):
1. Header (fixed).
2. **Stage**: 4U + 1 viewport. A sticky 100svh DOM layer sits over a fixed 100lvh canvas.
3. Match desk: 110/170vh.
4. Predictions: 90/130.
5. Fest pass & goodies: 90/120.
6. Record (light section): 100/160.
7. Footer: 70/120.

**Stage scroll**
- U = innerHeight (×.85 on phone). Re-measure it only when the width or orientation changes.
- s ∈ [0,5]. Rests: 0 cover, 1 AADI, 2 VIRASAT, 3 UDAAN, 4 VIJAY. 4→5 is the exit.
- y = s·U up to s = 4, then 4U + (s−4)·innerHeight. For QA, U = 900 on desktop and 717 on phone.
- The canvas pauses (`visibility:hidden`) once sRaw ≥ 5.02, unless a throw is in flight.

### 3.2 Keyframes

| s (px d/p) | Cam yaw/el·dist, desktop [phone] | Wall | Backdrop (superseded: hero monument only, see §4.2) | Line | World uniforms | DOM |
|---|---|---|---|---|---|---|
| 0 (0/0) | 0/5·fit(hero) [0/6] | AADI, intro, shimmer | URJA α.24 | circle drawn on, α.55 | P0, exp .86 | cover, hint |
| .5 (450/359) | spline | slot hero→chapter | URJA→1952 | α.8 | sunrise P0→P1 | cover out ≤.42; AADI in ≥.58 |
| 1 (900/717) | −8/11 [−4/12] | AADI | 1952 α.12 | circle, label | P1 | AADI, rail |
| 1.5 (1350/1076) | spline | right ~45% VIRASAT, ≤10 slats turning | 1952→6 | →court, lift .15 | P1→P2 | letters flip on the wave |
| 2 (1800/1434) | 10/9 [5/10] | VIRASAT | 6 | court, midline under wall | P2 | VIRASAT |
| 2.5 (2250/1793) | spline | wave | 6→1983 | →pitch, lift .10 | beams ignite at 2.55 | — |
| 3 (2700/2151) | −12/17 [−6/16] | UDAAN | 1983 | pitch, stumps, label | P3, uFlood 1 | UDAAN, CTA |
| 3.5 (3150/2510) | spline | wave | →87.58 | peels up from tip, lift .6 | P3→P4, uFlood→0 | — |
| 4 (3600/2868) | 7/3 [4/5] | VIJAY | 87.58 | arc, ring, label (phone: edge) | P4 | VIJAY, CTAs, grip |
| 4.5 (4050/3290) | 4/4·.8 | fan p 4.25 | glow α.3 | arc | exp .7 | copy leaves |
| 5 (4500/3712) | 2/4·.62 | fan p 4.5 | — | — | exp .4, paused | Match desk on top |

## 4. 3D components

**Constants** (`scene.ts`):
- Wall: W 2.55, H 3.0, base y 0, centre T (0, 1.5, 0).
- Backdrop: z −3.2.
- P0 (javelin tip): wall uv (.60, .44 from top) = (.255, 1.68, depth/2 + .02).

**Draw order:** world (no depth) → wall → javelin → transparents with depthWrite off (backdrop, line, trail, particles).

### 4.1 Wall (M2)

**Geometry.** An `InstancedBufferGeometry` box with 12 tris, frustum culling off.
- `aFace`: 0 = +z AADI, 1 = +x VIRASAT, 2 = −z UDAAN, 3 = −x VIJAY, 4 = caps.
- `aFaceUV.x` runs left→right on whichever face is frontal: x+.5, −z+.5, −x+.5 and z+.5 for faces 0–3.
- Instanced: `aSlat`, plus dynamic `aAngle` and `aReveal`.
- N = 28 / 24 / 20 slats at tier 3 / 1–2 / 0.

**Physics** in `physics.ts`: pure code, shared with `CssWall`.
```
θ̈ = 196(T−θ) − 21θ̇ + 60(θ[i−1]+θ[i+1]−2θ) − 10(1−fan)·sin4θ            (ends mirror)
β̈ = −144β − 12β̇ + τ_i,  |β| ≤ 14°,   τ_i = .0016·vx·exp(−(x_i−wallU)²/.0128)
T_i = −(π/2)(waveTarget(s,x_i,origin,1) − 1) + (π/2)(1 − smootherstep(clamp((tIntro − |x_i−.45|)/.7))),  x_i = (i+.5)/N
```

**Publishes** `turn[i] = 1 − θ_i/(π/2)`, `omega`, `turnMean`, `spin` and `moving`.

**Details**
- Intro `aReveal` = smoothstep(.55, .95, 1 − |θ|/(π/2)).
- Tap ripple: 8° β at 3 slats per 40 ms.
- `uSpecDir` tilts ±.25 toward the pointer.
- Drag lean: damp(clamp(−.05·velocity, ±3°)).
- 7 s shimmer until first input.

**Reduced motion:** θ stays 0, and the rest layers crossfade by `uFade` (.22 s). Slivers (below) take the crossfading layers there too.

**Driving the targets (amended, X2; `physics.ts driveWave`).** The wall turns on sRaw, slew-limited to `SWEEP.vmax` 3.5 chapters/s while a snap carries the stage and `vmaxFree` 1.8 otherwise (a drag, a native scroll or fling, and the catch-up after them): slower input is followed exactly, a flick is followed at the pace the springs can take. A snap of two chapters or more (`stage.target`, rest → target) does not stack one wave per chapter: each slat turns once, all the way, p_i = lo + (hi − lo)·smootherstep(c01((G − .75·d_i)/.25)), G = (s − lo)/(hi − lo), d_i its normalised distance from the origin, so one front about a third of the wall wide sweeps from the origin, monotone per slat. Entering or extending a sweep mid-flight ratchets (a target holds until the front reaches it, never turns back); an interruption blends to the per-chapter wave over .2 s. M1 caps such jumps (not a flick's release) at the same 3.5 chapters/s so page and wall travel together.
**Rubber band (amended, X3).** The overshoot past either end is a pose, not a turn: the wall yaws −8°·overshoot toward the pull and every prism twists −12°·overshoot (added to the rendered angle, never to θ), both returning with the overshoot on the UI spring. The fan, the fan glow, `--cover`/`--out`, the copy, rail and labels, the palette and the camera follow sRaw / `sHeld` (damped sRaw), and the throw arms on |sRaw − 4|, so an over-drag never plays the exit or clears a result.
```glsl
float th = aAngle, c = cos(th), s = sin(th);
vec3 p = position; p.xz *= uSlatW/(abs(c) + abs(s));                                         // never interpenetrate
p.xz = vec2(c*p.x + s*p.z, -s*p.x + c*p.z); p.z += .5*uSlatW*abs(sin(2.*th));
p.y = (p.y + .5)*uH; p.x += ((aSlat + .5)/uN - .5)*uW;
vec3 n = normal; n.xz = vec2(c*n.x + s*n.z, -s*n.x + c*n.z); vN = mat3(modelMatrix)*n;
vWorld = (modelMatrix*vec4(p, 1.)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(vWorld, 1.);
vUV = vec2((aSlat + aFaceUV.x)/uN, aFaceUV.y); vEdge = aFaceUV.x; vTurn = abs(sin(2.*th)); vFace = aFace; vReveal = aReveal;
// fragment — one array fetch, explicit LOD (uLod = log2(texH / wallDevicePx) − .25)
float nv = max(dot(N, V), 0.), cap = step(3.5, vFace), front = pow(nv, 4.)*(1. - cap);
vec3 photo = textureLod(uPhotos, vec3(vUV.x, 1. - vUV.y, min(vFace, 3.)), uLod + .5*log2(1./max(nv, .25))).rgb;
vec3 lit = uFill + uKeyColor*max((dot(N, uKeyDir) + .35)/1.35, 0.);
vec3 col = mix(photo, uCap, cap)*mix(lit, vec3(1), front);   // frontal face = true photo (amended: an unrevealed face is
col = mix(uCap*lit, col, vReveal)*uExposure;                     // the prism body, never a dim photo; slivers under ~2.5
                                                                 // device px take the photo on display at their edge)
float e = min(vEdge, 1. - vEdge), bev = 1. - smoothstep(0., .05, e);
col *= 1. - (.06 + .4*vTurn)*(1. - smoothstep(0., 1.5*fwidth(vEdge) + .02, e));
col += uKeyColor*pow(max(dot(N, normalize(uSpecDir + V)), 0.), 48.)*(.25 + .75*bev)*(1. - front)*.6;
col += uChalk*bev*(1. - vReveal)*.8;                                      // intro: dark faces, lit edges = barcode
gl_FragColor = vec4(fogMix(col + uRim*pow(1. - nv, 3.)*.35, vWorld), 1.);
```

### 4.2 Hero monument (M2) — supersedes the backdrop words (lead directives LD1/LD2)

**What.** Real 3D extruded letters U R J A in Archivo Black stand on the ground behind the wall. The wall covers the R–J gap, so the word reads "UR | JA" at the hero camera on desktop and phone.
- Pointer parallax shows real depth.
- Lighting uses the bus key, fill and wall shadow, the shared fog chunk and a bevel catch-light. Output stays ≤ 1 linear, so the letters never bloom.

**Build.**
- Outlines are extracted at build time: `npm run glyphs` runs `scripts/glyphs.mjs` (opentype.js, a dev dependency) on `public/fonts/ArchivoBlack.ttf` and writes `src/gl/wall/glyphs.json`.
- At runtime the code uses Shape/ExtrudeGeometry with holes for R and A, merged into one draw (≈3k triangles).
- A second draw is a ground decal: a contact halo plus a key-light cast shadow.
- There is no runtime font parsing and no network.

**Motion.**
- Intro: R and J rise out of the clay, then U and A, on the wall's intro clock, with a dust puff.
- s 0 → ~0.6: each letter topples back and sinks on a spring with a per-letter stagger, shedding dust through `store.fx`.
- At s ≥ ~0.68 the letters are hidden (no draw).
- Scrolling back up reverses this exactly.
- Reduced motion: a damped fade over s 0 → 0.5.
- No-WebGL keeps the DOM "URJA".

**Removed.** The chapter numerals (1952, 6, 1983, 87.58) and the backdrop atlas/plane are gone. `wall.strip` is still published from the STRIP springs, because the AADI title flip reads it.

### 4.3 World (M3), one fullscreen triangle

```glsl
vec4 a = uInvViewProj*vec4(vNdc,-1,1), b = uInvViewProj*vec4(vNdc,1,1);
vec3 ro = a.xyz/a.w, rd = normalize(b.xyz/b.w - ro), col;
if (rd.y < -1e-4) { float t = -ro.y/rd.y; vec3 p = ro + rd*t; vec4 n = texture(uNoise, p.xz*.11);
  col = groundAlbedo(p, n)*(uFill + uKeyColor*max(uKeyDir.y, 0.)*wallShadow(p))
      + uMeanPhoto*.35*exp(-1.6*length(p.xz - vec2(0, .6))) + floodPools(p)*uFlood;
  col = fogMix(col*(1. - .55*exp(-9.*abs(p.z))*step(abs(p.x), uWall.x*.5 + .08)), t); }
else col = sky(rd);   // horizon→zenith pow(h,.45) + band·exp(−(h/.04)²) + sun lobes·(1−uFlood)
col += beams(gl_FragCoord.xy)*uFlood*mix(1., .5, inRect(uTextRect)) + (hash12(gl_FragCoord.xy + uTime) - .5)/255.;
float wallShadow(vec3 p){ if (abs(uKeyDir.z) < 1e-3) return 1.; float t = -p.z/uKeyDir.z; if (t <= 0.) return 1.;
  vec3 q = p + uKeyDir*t; float pen = .04 + .08*t;
  return 1. - .65*smoothstep(uWall.x*.5 + pen, uWall.x*.5 - pen, abs(q.x))
    *smoothstep(-pen, pen, q.y - uWall.z)*smoothstep(uWall.y + uWall.z + pen, uWall.y + uWall.z - pen, q.y); }
```

**Ground** is blended by `uEra` (`uNoise` is a baked 256² RGBA):
- AADI: clay with rakes, `.94+.06·sin(dot(p.xz,(.8,.6))·26+4n.g)`.
- VIRASAT: earth.
- UDAAN: turf with 6% stripes plus a pitch strip (|z| < .42, |x| < 2.4).
- VIJAY: emerald.

**Beams.** Four analytic screen-space shafts. They flicker on (.4 s, staggered .12 s) once s passes 2.55, and fade out below 2.45. Under reduced motion they appear without the flicker.

### 4.4 Camera (M3)

- **FOV:** 34° (42° on phone).
- **Path:** `sCam = damp(s, .30)` drives a centripetal Catmull-Rom through K0–K5 (yaw, el, distMul; see §3.2).
- **Placement:** d = distMul·H·innerHeight/(2·tan(fov/2)·slot.h); pos = T + d(sin yaw cos el, sin el, cos yaw cos el); `lookAt(T)`.
- **Lens shift:** every frame, `setViewOffset(W, H, W/2−slot.cx, H/2−slot.cy, W, H)` pins the wall to its slot.
- **Parallax:** desktop mouse only, yaw ±1.2° and el ±.8°.
- **Phase:** runs in `world` and publishes `store.cam`.
- **Reduced motion:** a fixed 0°/10° camera.

### 4.5 Particles (M3)

**Draw.** One `Points` call with R2-ordered ambient particles plus emit slots. Counts by tier:

| Tier | Ambient + emit |
|---|---|
| 3 | 1000 + 400 |
| 2 | 600 + 200 |
| 1 | 450 + 150 |
| 0 | 250 + 0 |

The spawn box is x ±4.5, y 0–5, z −3.5…4.

**Forms.** Ambient particles blend these by era; emitted particles bake their form at birth.

| Form | Gravity | Curl | Additive | Size | Life (s) |
|---|---|---|---|---|---|
| Dust (AADI) | −.55 | .35 | .35 | 1 | 1.6 |
| Pigment (VIRASAT) | −.1 | .65 | .25 | 1.5 | 2.2 |
| Photons (UDAAN) | +.9 | .15 | 1 | .7 | 1.4 |
| Charge (VIJAY) | 0 (+1.2 u/s up-left) | .45 | .9 | .8 | 1.5 |

**Emission.** Starts at |ω| > 2.5:
- Rate: 60·clamp((|ω|−2.5)/10) per edge per second, at most 12 per frame.
- Source: the leading edge, coloured from the outgoing face's thumbnail and blended 35% toward the form tint.
- Bursts come from `store.fx`, with `addUpdateRange` uploads.

**Look.**
- Swirl scales with `spin`.
- Alpha ×.35 inside `uTextRect`.
- Size ≤ 28 px (18 px below tier 3).
- Premultiplied `vec4(c·a, a·(1−add))`, blended ONE, ONE_MINUS_SRC_ALPHA.
- Dead particles: `gl_Position = vec4(2,2,2,1)`.

**Reduced motion.** No emission, and time is frozen.

### 4.6 The Line (M4)

**Ribbon.** 2S vertices (S = 1024/768/512; attributes `aT`, `aSide`) read an RGBA32F rows texture (S×4: xyz plus visibility, where 0 means pen-up). Pure `shapes.ts` builds it per layout; phone values are in brackets.

| Row | Shape |
|---|---|
| 0 | Circle r 1.6 [1.45] at (0,0,.9), sampled by angle |
| 1 | Court at .36 u/m: x ±1.8, z ±2.34; midline z 0, baulk ±1.35, bonus ±1.71 |
| 2 | Pitch at .2 [.14] u/m along x: edges z ±.305, bowling creases x ±2.012, popping creases 1.22 m inside reaching z ±.61, return creases, 3 chalk stumps (.284 u) per end |
| 3 | Arc from P0: α 32°, az 51° [62°], D 22 [18] (re-tuned by M4 through M3's camera); P1 = P0 + D(−cos az, 0, −sin az); y = y0 + x·tanα − ((y0 + D·tanα)/D²)x². 80% arc, then a ring r 1.0 [.9] around P1 |

```glsl
float k = min(floor(uMorph), 2.), f = uMorph - k;            // uMorph = damp(clamp(s−1,0,3), .18)
float m = smootherstep(clamp(f*1.35 - aT*.35, 0., 1.));
vec4 P = mix(texelFetch(uRows, ivec2(i, int(k)), 0), texelFetch(uRows, ivec2(i, int(k) + 1), 0), m);
P.y += uLift[int(k)]*sin(3.14159*m);
float wPx = max(uWidth*uFocalPx/clip.w, uMinPx*uDpr);        // ⟂ to the i±1 screen tangent; chalk .035 u / 1.6 px, arc .045 / 2.2
clip.xy += nrm*aSide*wPx/uRes*clip.w; vVis = P.w*step(aT, uHead);
// frag: vVis·(1 − smoothstep(1 − 1.5/wPx, 1, |aSide|))·grain; arc → uGlow + comet exp(−40(uHead − aT))
```

**Draw-on (`uHead`).** In the intro it runs 0→1 over 1.2 s. For the arc it is smoothstep(.55, 1, f) of UDAAN→VIJAY, so the arc launches just as the tip turns into view.

**Desktop gate:** the launch is 45–58° up-left, and the ring sits in the landing reserve.

**Labels.** "AKHARA · THE CIRCLE", "KABADDI · THE MIDLINE", "22 YARDS · 20.12 m", "← 87.58 m · TOKYO 2020" and "YOU · xx.xx m".
- Placed by `translate3d` from `store.cam`.
- DrawSVG leader lines are scrubbed by opacity = damp(eraWeight³).
- Off-screen labels pin to the edge with an arrow. Labels never enter `copy`.

**Reduced motion:** the rows crossfade.

### 4.7 Javelin and the Throw (M4)

**Javelin.** A lathe javelin (.55 u long) with sky reflection and key specular. On the UI spring it slides out of the photo along its 48° line.

**Grip.** A 64 px DOM button over P0, `touch-action:none`.

**Release.**
- Speed: v = 12 + 18.8·smoothstep(400, 2800, flick px/s along the throw).
- Angle: a = clamp(36° + .5(flickAngle − 48°), 16°, 56°).
- A flick under 400 px/s shows "Flick harder" and the javelin springs back.

**Range.** R = (v cos a/g)(v sin a + √((v sin a)² + 2g·1.8))·.93, about 88 m at best.

**Flight.** Uses the row-3 parabola with D := R·D₀/87.58. Time runs ×.55 and the javelin aligns with its velocity. It leaves its own lime trail of 256 samples and never touches the official arc.

**Landing.**
- The tip sinks .06 u and quivers 6°.
- 36 dust particles burst out.
- A label appears, with a polite announcement such as "78.40 m. Neeraj Chopra won Tokyo 2020 gold with 87.58 m."
- Buttons: [Throw again] [Back your pick →].

**Keyboard.**
- Hold Space or Enter to charge (1.1 s ring).
- ↑/↓ adjusts the angle by ±2°.
- Release to throw; Esc cancels.

**Reset** when |s−4| > .08. **Reduced motion:** the result appears instantly.

### 4.8 Post (M3)

**EffectComposer.** Always mounted, so materials never recompile.
- Buffers: HalfFloat, or UnsignedByte with no bloom.
- MSAA: 4 at tier 3 with DPR ≤ 1.25, otherwise 2 at tier 3; 0 below tier 3 on desktop. Phones (amended, C5): MSAA from tier 1 up, 4 up to DPR 1.5, else 2.

**One EffectPass.**
- Bloom (tier ≥ 2): mipmapBlur, threshold 1.0, smoothing .12, radius .7, 7/5 levels, intensity from the bus.
- Vignette .3 / .4 (.28 on phone).
- Noise .05: tier 3 only, and off under reduced motion.
- ToneMapping NEUTRAL.

Photos stay ≤ 1 linear, so they never bloom.

## 5. Interaction (M1 unless noted)

### 5.1 FSM and snapping

While dragging or snapping, M1 is the only code that writes scroll.

| From | Event | To | Action |
|---|---|---|---|
| any but dragging | wheel, touchstart, native scroll, Space/PgDn | scrolling | cancel spring |
| idle/scrolling/snapping | pointerdown + horizontal lock (8 px, ±28°; touch: `pan-y`) | dragging | latch s0, origin |
| dragging | pointerup | snapping | `flickTarget`, release velocity |
| scrolling/inertia | 120 ms quiet at any speed (amended: the snap takes over seeded with the page's velocity) | snapping | `snapTarget` (mouse-wheel notches commit at .04, everything else at .25) |
| any | rail, key, deep link | snapping | that rest |
| snapping | \|Δy\| < .5 px, \|v\| < 8 px/s | idle | exact write, `rest`, `settle` |

```ts
export function snapTarget(s: number, rest: number): number {
  if (s >= 5) return s
  const dir = Math.sign(s - rest); if (!dir) return rest
  const behind = dir > 0 ? Math.floor(s) : Math.ceil(s)
  return Math.min(5, Math.max(0, Math.abs(s - behind) > 0.25 ? behind + dir : behind))
}
export function flickTarget(s: number, rest: number, vS: number, vPx: number): number {
  const m = Math.abs(vPx) > 2500 ? 2 : 1
  return Math.min(4, Math.max(0, rest - m, Math.min(rest + m, Math.round(s + 0.22 * vS))))
}
```

- **Spring:** y″ = 64(y*−y) − 16y′, run in ≤1/60 s substeps, applied with `lenis.scrollTo(y, {immediate:true, force:true})`. A jump of two chapters or more (not a drag's release) travels at most 3.5 chapters/s (§4.1).
- **Wheel gestures (amended).** Events less than 120 ms apart are one gesture; a gesture of mouse notches is one chapter. During a snap a new gesture moves the target on or back once; past 5 it hands the scroll to Lenis. Touch takes over 120 ms after touchend, aiming at s + v·.3/U. Space, PgDn and native arrows scroll natively and the snap waits for the browser's animation. After another module's programmatic travel (an anchor) the snap takes over where it landed, at rest.
- **No snapping:** under reduced motion, with `?snap=0`, when sRaw ≥ 5, or while a pointer is down.
- **Wave origin:** latched when s leaves its rest by more than .002. It is `wallU` when dragging and 1 otherwise, and holds until the next settle.
- **Trackpad side-swipes:** `lenis.options.gestureOrientation` is `'both'` while sRaw < 4.5, and `'vertical'` after.

### 5.2 Drag

Drag starts anywhere on the stage. Δs = −Δx / (.85·dragW), where dragW is the wall slot on desktop and the viewport on phone.

While s < 4.2, write y = U·clamp(s, 0, 4). Any excess becomes overshoot = .5·tanh(excess/.5), which returns on the UI spring.

vS = −vxPx / (.85·dragW), measured over a 100 ms window, seeds the spring, so the speed never jumps.

### 5.3 Pointer and touch

`StageHit` is a transparent layer (`touch-action: pan-y`) that writes `store.pointer`.

Inputs:

| Input | Effect |
|---|---|
| Mouse | Brush (M2) and parallax (M3) |
| Tap | Ripple |
| Vertical swipe | Native scroll, then snap |
| Horizontal swipe | Drag |

Copy layers are `pointer-events:none` except their controls, so drags work over text. Pinch is never blocked. `overscroll-behavior-x: none`.

### 5.4 Keyboard, focus, ARIA

**Slider.** `#wall-slider`:
- `role="slider"`, values 1–4.
- `aria-valuetext` reads like "VIRASAT, The Legacy"; `aria-describedby` points at the photo alt.
- Arrows and PgUp/PgDn step a chapter; Home/End jump to the ends.
- Its focus ring traces the wall.

**Global keys.** Active while sRaw < 4.5 and focus is not in a field or radiogroup:
- ←/→ step a chapter; 1–4 jump.
- Space/PgDn scroll natively, then snap.

**Deep links.** `#aadi` through `#vijay` apply after the preloader. Each settle calls `replaceState`.

**Rail.**
- 4 stops at 44 px.
- A 56 px MorphSVG glyph (circle → court → pitch → arc) runs on a paused timeline at (s−1)/3.
- A digit-roll counter shows "02 / 04".
- On phone it sits inline.

**Live region (polite).** 400 ms after a settle: "Chapter 2 of 4: VIRASAT, The Legacy". Never mid-scrub.

**Inactive articles** stay in the DOM at opacity 0, with buttons at `tabindex=-1`. Focus rings are 2 px, accent colour.

### 5.5 Reduced motion

Watched live; every feature still works.

- No smoothing, no snapping and no camera motion.
- Faces, backdrop, line and labels crossfade over .22–.35 s, and the palette damps over .45 s.
- No intro, brush, shimmer, parallax, flicker or particle motion.
- Text changes opacity only.
- The throw resolves instantly.
- Video waits for Play.

### 5.6 No WebGL

Triggered by no WebGL2, `?nowebgl`, or a context lost for more than 2 s. Never by low fps.

F then mounts `<Fallback/>`:
- M2's `CssWall`: 16 slats (12 on phone), driven by the same physics.
- M4's `SvgMarking`.
- A palette gradient.
- A DOM "URJA".

Nothing else changes, except that the throw becomes a static record.

## 6. Architecture

### 6.1 Files

```
index.html package.json(+"test":"node --test tests/") tests/wave.test.ts src/{main,App}.tsx src/ui/DebugHud.tsx
src/styles/{tokens,base,stage}.css src/core/{store,events,params,math,wave,scene,content,palette,motion,loop,scroll,
layout,quality,assets}.ts src/gl/{Stage3D,Warmup,Fallback}.tsx src/gl/{bus,chunks}.ts                                  [F]
src/journey/{index,fsm,input,flip,railGlyphs}.ts {StageHit,CoverCopy,ChapterCopy,Rail,LiveRegion}.tsx journey.css tests/fsm.test.ts [M1]
src/gl/wall/{index,physics,geometry,wall.glsl,backdrop.glsl,atlas}.ts {Wall,Backdrop,CssWall}.tsx cssWall.css [M2]
src/gl/world/{index,cameraKeys,world.glsl,noise,atmosphere.glsl,emitter}.ts {CameraRig,World,Atmosphere,Post}.tsx [M3]
src/gl/marking/{index,shapes,marking.glsl,ballistics,trail.glsl}.ts {Marking,Javelin,SvgMarking}.tsx
src/overlay/{index.ts,Labels.tsx,ThrowUI.tsx,overlay.css}                                                      [M4]
src/chrome/{index.ts,Header.tsx,header.css} src/sections/{index,passPng}.ts
src/sections/{MatchDesk,Predictions,FestPass,Record,Footer,Segmented,Odometer}.tsx sections.css                 [M5]
```

F writes every barrel as a stub (`export const X = () => null`); from then on each module owns its files exclusively. Debug helpers attach to `window.__urja.mN`.

### 6.2 Store (`src/core/store.ts`)

```ts
export type Tier = 0 | 1 | 2 | 3                  // LOW · MID · MID+ (phone + bloom) · HIGH
export type Layout = 'desktop' | 'phone'
export type Mode = 'idle' | 'scrolling' | 'dragging' | 'inertia' | 'snapping'
export interface Rect { x: number; y: number; w: number; h: number }
export const N_MAX = 28, STRIPS = 24
const r = (): Rect => ({ x: 0, y: 0, w: 0, h: 0 })
export const store = {
  time: { t: 0, dt: 0, frame: 0 },
  view: { w: 0, h: 0, U: 0, dpr: 1, layout: 'desktop' as Layout, stageTop: 0, coarse: false, header: 0 },  // layout: §2.3
  slots: { wallHero: r(), wallChapter: r(), wall: r(), copy: r() },
  stage: { sRaw: 0, s: 0, sDamped: 0, sHeld: 0, sPal: 0, velocity: 0, exit: 0,   // sHeld = damp(sRaw); sPal follows sRaw
    overshoot: 0, mode: 'idle' as Mode, settled: true, rest: 0, origin: 1, target: NaN },  // 2nd line: M1
  wall: { n: 28, turn: new Float32Array(N_MAX).fill(1), omega: new Float32Array(N_MAX),   // M2
    turnMean: 1, spin: 0, moving: false, introDone: false, strip: new Float32Array(STRIPS) },
  pointer: { x: -1, y: -1, nx: 0, ny: 0, vx: 0, vy: 0, down: false, kind: 'mouse' as 'mouse' | 'touch' | 'pen',
    inStage: false, overWall: false, wallU: .5, wallV: .5, lastMove: 0, tapT: -1, tapU: .5 },   // M1
  cam: { viewProj: new Float32Array(16), pos: new Float32Array(3), fov: 34, ready: false },    // M3
  quality: { tier: 3 as Tier, locked: false, dpr: 1, dprMin: 1, dprMax: 1.5, msaa: 2, bloom: true, halfFloat: true,
    slats: 28, particles: 1400, ribbon: 1024, photo: 'sd' as 'sd' | 'hd' },
  flags: { webgl: true, reduced: false, snap: true, debug: false, visible: true, renderActive: true, fontsReady: false,
    assetsReady: false, compiled: false, firstFrame: false, preloaderDone: false, interacted: false },
  load: { progress: 0, error: '' },
  throw: { request: 0, active: false, distance: 0 },   // request: M1; rest: M4
  fx: { burst: new Float32Array(8 * 5), head: 0 },    // ring of [x, y, z, count, kind]
}
```

### 6.3 Wave and events

```ts
export const SPREAD = 0.6
export const smootherstep = (x: number) => x * x * x * (x * (x * 6 - 15) + 10)
const c01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)
/** face progress at x∈(0,1): 1 AADI … 4 VIJAY, 4.5 exit fan; θ = −(π/2)(p−1); from = 1 wall, 0 strips */
export function waveTarget(s: number, x: number, origin: number, from = 1): number {
  if (s >= 4) return 4 + 0.5 * smootherstep(c01((Math.min(s - 4, 1) - 0.4 * x) / 0.6))
  if (s <= from) return from
  const k = Math.floor(s), f = s - k, d = Math.abs(x - origin) / Math.max(origin, 1 - origin, 1e-3)
  return k + smootherstep(c01((f - SPREAD * d) / (1 - SPREAD)))
}
type Ev = 'settle' | 'resize' | 'tier' | 'ready'                // events.ts
const subs = new Map<Ev, Set<(v: number) => void>>()
export const on = (e: Ev, f: (v: number) => void) => { if (!subs.has(e)) subs.set(e, new Set()); subs.get(e)!.add(f); return () => { subs.get(e)!.delete(f) } }
export const emit = (e: Ev, v = 0) => subs.get(e)?.forEach(f => f(v))
```

### 6.4 Content (`content.ts`)

Verbatim copy and facts only.

```ts
export type EraId = 'aadi' | 'virasat' | 'udaan' | 'vijay'
export interface Era { id: EraId; n: 1 | 2 | 3 | 4; name: string; subtitle: string; line: string; sports: string[]; marking: string
  label: string; backdrop: string; records: { num: string; text: string }[]; ctas: { label: string; href?: string; action?: 'throw' }[]
  focus: [number, number]; alt: string }
export const photo = (id: EraId, q: 'sd' | 'hd') => `/photos/${id}-${q}.webp`
export const ERAS: Era[] = [
 { id: 'aadi', n: 1, name: 'AADI', subtitle: 'The Origin', line: 'On clay courts and in open fields, skill took shape through wrestling, archery and games of strategy.',
   sports: ['Kushti', 'Archery', 'Chaturanga', 'Kalaripayattu'], marking: 'The circle of an akhara', label: 'AKHARA · THE CIRCLE', backdrop: '1952',
   records: [{ num: '1952', text: 'K. D. Jadhav won bronze in wrestling at Helsinki 1952, independent India’s first individual Olympic medal.' }],
   ctas: [], focus: [.45, .45], alt: 'Kushti: a wrestler lifts another upside down before a crowd.' },
 { id: 'virasat', n: 2, name: 'VIRASAT', subtitle: 'The Legacy', line: 'The games that passed from one generation to the next, from village courts to Olympic podiums.',
   sports: ['Kabaddi', 'Mallakhamb', 'Hockey'], marking: 'A divided kabaddi court', label: 'KABADDI · THE MIDLINE', backdrop: '6',
   records: [{ num: '1928–1956', text: 'India won six consecutive Olympic men’s hockey golds, from 1928 to 1956. Dhyan Chand played on the first three.' }],
   ctas: [], focus: [.5, .55], alt: 'Women’s kabaddi: a raider in light blue lunges at defenders in navy.' },
 { id: 'udaan', n: 3, name: 'UDAAN', subtitle: 'The Transformation', line: 'From the 1983 World Cup to Olympic gold. Follow the next chapter from the stands.',
   sports: ['Cricket'], marking: '22 yards, creases and stumps', label: '22 YARDS · 20.12 m', backdrop: '1983',
   records: [{ num: '1983', text: 'India won the 1983 Cricket World Cup.' }], ctas: [{ label: 'Open the match desk', href: '#match-desk' }],
   focus: [.6, .55], alt: 'Virat Kohli plays a cut shot, the keeper behind the stumps.' },
 { id: 'vijay', n: 4, name: 'VIJAY', subtitle: 'The Future', line: 'The next generation is on the field. Back your pick, follow your team and collect your rewards.',
   sports: ['Javelin', 'Chess', 'Predictions', 'Points'], marking: 'The arc of a javelin’s flight', label: '← 87.58 m · TOKYO 2020', backdrop: '87.58',
   records: [{ num: '87.58 m', text: 'Neeraj Chopra won javelin gold at the Tokyo 2020 Olympics with a throw of 87.58 m.' },
             { num: '2024', text: 'India won both the open and the women’s gold at the 45th Chess Olympiad, Budapest 2024.' }],
   ctas: [{ label: 'Back your pick →', href: '#predict' }, { label: 'Take the throw', action: 'throw' }],
   focus: [.55, .6], alt: 'Neeraj Chopra mid-throw with the javelin, a stadium crowd behind.' },
]
export const COVER = { kicker: 'URJA 2027 · College sports festival', title: 'The Evolution of Indian Sports', backdrop: 'URJA',
  hint: { desktop: 'Scroll, or drag the wall', phone: 'Swipe the wall, or scroll' } }
export const LIVE = { home: 'Raiders', away: 'Bulls', score: [21, 18], venue: 'Indoor court', clip: '/media/kabaddi.mp4', poster: '/media/kabaddi.webp' }
export const FIXTURES = {
  today: [{ time: '15:30', sport: 'Hockey', stage: 'Semifinal', home: 'Falcons', away: 'Titans', venue: 'Main ground', predict: true },
          { time: '16:15', sport: 'Kabaddi', stage: 'Group round', venue: 'Indoor court' },
          { time: '17:30', sport: 'Athletics', stage: '4 × 100 m relay', venue: 'Athletics track' }],
  tomorrow: [{ time: '10:00', sport: 'Chess', stage: 'Round 2', venue: 'Seminar hall' }] }
export const RULES = { winner: 10, margin: 15, checkin: 5 }
export const FACTS = [ERAS[1].records[0], ERAS[0].records[0], ERAS[2].records[0], ...ERAS[3].records]
const CC = (v: string) => `https://creativecommons.org/licenses/by-sa/${v}/`, WM = 'https://commons.wikimedia.org/wiki/File:'
export const CREDITS = [['AADI', 'Kushti.jpg', 'Artoffabhi', '4.0'], ['VIRASAT', 'Sadugudu sadugude.jpg', 'Arivazhagan89', '3.0'],
  ['UDAAN', '2015 CWC I v UAE 02-28 Kohli (10).JPG', 'Bahnfrend', '4.0'],
  ['VIJAY', 'Neeraj Chopra Of India In Action 2.jpg', 'Athletics Federation of India', '4.0'], ['Clip', 'Kabaddi-japan-2015-10-4.webm', 'Nesnad', '4.0'],
].map(([era, work, by, v]) => ({ era, work, by, licence: `CC BY-SA ${v}`, licenceUrl: CC(v), source: WM + work.replaceAll(' ', '_') }))
export const MARK_PATHS = ['M6 24h5l5-12h-5z', 'M13 27h5l7-21h-5z', 'M20 23h5l5-13h-5z']   // three forward-leaning strokes
```

### 6.5 Frame-loop bridge (`loop.ts`, `scroll.ts`)

```ts
export type Phase = 'input' | 'motion' | 'stage' | 'physics' | 'world' | 'dom'
type Sys = (t: number, dt: number) => void
const ORDER: Phase[] = ['input', 'motion', 'stage', 'physics', 'world', 'dom']
const sys: Record<Phase, Sys[]> = { input: [], motion: [], stage: [], physics: [], world: [], dom: [] }
export function addSystem(p: Phase, f: Sys) { sys[p].push(f); return () => { sys[p].splice(sys[p].indexOf(f), 1) } }
const throttled = () => store.stage.mode === 'idle' && !store.wall.moving && store.wall.introDone &&
  !store.throw.active && store.time.t - store.pointer.lastMove > .5          // settled → 30 fps
let glTime = 0
export function startLoop(lenis: Lenis) {
  gsap.ticker.lagSmoothing(0)                                  // the page's only rAF
  gsap.ticker.add((time, deltaMs) => {
    const dt = Math.min(deltaMs / 1000, 1 / 20)
    store.time.t = time; store.time.dt = dt; store.time.frame++
    lenis.raf(time * 1000)
    for (const p of ORDER) {
      if (p === 'physics') ScrollTrigger.update()
      const l = sys[p]; for (let i = 0; i < l.length; i++) l[i](time, dt)
    }
    glTime += dt
    const f = store.flags
    if (!f.webgl || !f.renderActive || !f.visible || (throttled() && store.time.frame & 1)) return
    advance(glTime)                                            // <Canvas frameloop="never">; seconds
  })
  document.addEventListener('visibilitychange', () => { store.flags.visible = !document.hidden })
}
export function initScroll() {                                 // scroll.ts
  lenis = new Lenis({ autoRaf: false, lerp: .085, wheelMultiplier: .9, smoothWheel: true, syncTouch: false, respectReducedMotion: true })
  ;(window as unknown as { __lenis: Lenis }).__lenis = lenis
  ScrollTrigger.config({ ignoreMobileResize: true })
}
export function readStage(_t: number, dt: number) {            // 'stage' phase
  const v = store.view, st = store.stage, y = lenis.scroll - v.stageTop, a = 4 * v.U
  const sRaw = y <= a ? Math.max(0, y / v.U) : 4 + (y - a) / v.h
  st.velocity += ((sRaw - st.sRaw) / Math.max(dt, 1e-3) - st.velocity) * .5
  st.sRaw = sRaw; st.s = sRaw + st.overshoot; st.exit = Math.min(Math.max(st.s - 4, 0), 1)
  st.sDamped = damp(st.sDamped, st.s, .12, dt); st.sPal = damp(st.sPal, st.s, .25, dt)
  store.flags.renderActive = sRaw < 5.02 || store.throw.active
  blendSlots(smootherstep(Math.min(Math.max(st.sDamped, 0), 1)))   // → slots.wall
}
```

**Phase order:**

| Phase | Who runs here |
|---|---|
| `input`, `motion` | M1 |
| `physics` | M2, then M3's emitter, then M4's throw |
| `world` | F's bus, then M3's camera |
| `dom` | M1's copy, M4's labels, F's CSS variables |

Nothing the DOM reads may live in `useFrame`, and nothing may call `setState` per frame.

### 6.6 CSS tokens (`tokens.css`)

```css
:root{ --ink:#0B0908; --paper:#F3EADB; --accent:#E58A55; --muted:color-mix(in oklab,var(--paper) 62%,var(--ink));
  --light-paper:#F1E6D2; --light-ink:#120E0B; --light-accent:#A8481C;
  --f-display:'Barlow Condensed','Arial Narrow',sans-serif; --f-mark:'Archivo Black','Arial Black',sans-serif;
  --f-serif:'Instrument Serif',Georgia,serif; --f-body:'DM Sans',system-ui,sans-serif; --f-mono:'IBM Plex Mono',ui-monospace,monospace;
  --fs-era:clamp(4.5rem,11.2vw,11rem); --fs-display:clamp(3rem,7.2vw,7rem); --fs-num:clamp(2.5rem,6vw,5.5rem);
  --fs-tagline:clamp(1.875rem,3.9vw,3.5rem); --fs-sub:clamp(1.75rem,3.4vw,3.25rem); --fs-body:clamp(.97rem,.9rem + .25vw,1.0625rem);
  --fs-btn:clamp(.875rem,.84rem + .15vw,1rem); --fs-mono:clamp(.6875rem,.66rem + .12vw,.8125rem);
  --margin:72px; --gutter:24px; --cols:12; --header:72px; --u:900px; --vhpx:900px;
  --z-gl:0; --z-hit:10; --z-copy:20; --z-labels:25; --z-header:50; --z-preloader:100; --ring:2px solid var(--accent) }
@media (max-width:767px){ :root{ --margin:20px; --gutter:12px; --cols:4; --header:56px } }
.stage{ position:relative; height:calc(4*var(--u) + var(--vhpx)) }
.stage__sticky{ position:sticky; top:0; height:100svh; overflow:clip }
.gl{ position:fixed; inset:0 0 auto 0; height:100lvh; z-index:var(--z-gl); pointer-events:none }
html{ overscroll-behavior-x:none } :focus-visible{ outline:var(--ring); outline-offset:3px }
```

**Fonts** registered in `assets.ts`:
- Barlow Condensed 700/800
- DM Sans '100 1000'
- Instrument Serif italic
- Archivo Black
- IBM Plex Mono

### 6.7 App and Canvas skeleton

```tsx
export function App() { return (<>
  <Header />                                                                  {/* M5 */}
  <main id="main">
    <section id="journey" className="stage" aria-label="The Evolution of Indian Sports, in four eras">
      <div className="stage__sticky">
        <div className="slot slot--hero" data-slot="wallHero" aria-hidden="true" />
        <div className="slot slot--chapter" data-slot="wallChapter" aria-hidden="true" />
        <div className="slot slot--copy" data-slot="copy" aria-hidden="true" />
        <div className="scrim" aria-hidden="true" />
        <StageHit /><Labels /><CoverCopy /><ChapterCopy /><ThrowUI /><Rail /><LiveRegion />  {/* M1 M4 M1 M1 M4 M1 M1 */}
      </div>
    </section>
    <MatchDesk /><Predictions /><FestPass /><Record />                        {/* M5 */}
  </main>
  <Footer />                                                                  {/* M5 */}
  {store.flags.webgl ? <Stage3D /> : <Fallback />}
  {store.flags.debug && <DebugHud />}
</>) }
export function Stage3D() {
  const [q, setQ] = useState(() => ({ ...store.quality }))
  useEffect(() => on('tier', () => setQ({ ...store.quality })), [])           // rare decisions only
  return (<div className="gl" aria-hidden="true">
    <Canvas frameloop="never" flat dpr={q.dpr} resize={{ debounce: { resize: 200, scroll: 0 }, scroll: false }}
      gl={{ antialias: false, alpha: false, stencil: false, depth: true, powerPreference: 'high-performance' }}
      camera={{ fov: 34, near: .1, far: 200, position: [0, 2, 10] }} onCreated={({ gl }) => watchContextLoss(gl)}>
      <CameraRig /><World /><Wall /><Backdrop /><Marking /><Javelin /><Atmosphere /><Post />  {/* M3 M3 M2 M2 M4 M4 M3 M3 */}
      <Warmup />                                {/* F: compileAsync + initTexture + 1 frame → compiled, firstFrame */}
    </Canvas></div>)
}
```

### 6.8 Other F duties

**`index.html`**
- Inline preloader on ink: the mark (`--p`), a counter "URJA 2027 — 064", and 28 bars (24 on phone) in a copied hero-slot rule.
- An inline script streams the fonts (331,660 B) and photos into `window.__urjaBoot`. Photos are sd 532,676 B, or hd 1,491,660 B on desktop at DPR ≥ 1.5.
- Progress weights: fonts .15, photos .65, decode .1, compile .1.
- Failure shows [Retry] [Continue without 3D].
- Bars grow from the centre and crossfade into the 3D barcode at `firstFrame`.

**`assets.ts`**
- FontFaces.
- Photos via `createImageBitmap(resize)` → OffscreenCanvas → `getImageData` → `DataArrayTexture` (870×1024 / 1224×1440, sRGB, mips, anisotropy 4, flipY false).
- Thumbnails (64×76), mean colours and object URLs.

**`quality.ts`**
- Starting tier: desktop 3, phone 1, SwiftShader 1, weak devices 0. `?tier=` locks it.
- Runtime changes:

  | Measured on full-rate frames | Action |
  |---|---|
  | Three 1 s windows over 20 ms | DPR −.25, then tier −1 |
  | Four windows under 12 ms, ≥ 4 s apart | DPR +.25, then tier +1 (phone max 2) |

- dprMax: 1.5 / 1.5 / 1.25 / 1.

**Shared modules**
- `bus.ts`: shared uniforms.
- `chunks.ts`: `fogMix`, `wallShadow`, `hash12`.
- `params.ts`: `?tier`, `?snap=0`, `?nowebgl`, `?debug`.
- `window.__urja = { store, goto(s) }`.
- DebugHud: fps, calls, tris, tier, DPR, s, mode, s scrubber.

## 7. Work packages

File ownership is exactly as bracketed in §6.1.

**QA (every module).**
```
D='http://127.0.0.1:5190/?tier=3&snap=0'; P='http://127.0.0.1:5190/?tier=2&snap=0'
node scripts/shots.mjs --url "$D" --scroll 0px,450px,900px,1350px,1800px,2250px,2700px,3150px,3600px,4050px --wait 4500 --out /tmp/qa --prefix d
node scripts/shots.mjs --mobile --url "$P" --scroll 0px,359px,717px,1076px,1434px,1793px,2151px,2510px,2868px,3290px --wait 4500 --out /tmp/qa --prefix p
```
Also run each command with `--reduced` (prefixes dr and pr) and once with `--full ?tier=1`.

Every QA run must meet all of these:
- the console is clean apart from the Clock warning;
- there is no `[external-request]`;
- no frame is black;
- typecheck, build and test all pass.

### F: Foundation (first)

**Builds:**
- everything in §6.2–6.8;
- the analytic `wall.turn` and `wall.strip`, used until M2 lands.

**Accept:**
- At d 0, 900, 1800, 2700 and 3600, the clear colour follows inks P0–P4.
- The preloader is gone by 4.5 s.
- `stage.s` = 2 at 1800 px.
- `?nowebgl` runs.
- `flags.reduced` tracks `--reduced`.

### M1: Journey input, navigation, copy

**Builds:**
- §5.1–5.4.
- `CoverCopy`: exits on `reveal` over s 0–.42.
- `ChapterCopy`: per chapter, eyebrow "0N / 04 · {marking}", h2, subtitle, line, chips, records and CTAs. "Take the throw" increments `throw.request`.
- `flip.ts`: SplitText chars.
  - Char j of chapter k reads `strip` (k = 1) or `turn` at u = (j+.5)/len.
  - With t = src − k: rotateY = clamp(180°t, ±90°), with the right edge forward like the slats. Hide the char at |t| ≥ .5. Write via quickSetter.
- Text blocks run out while turnMean − k ∈ [0, .42] and in over [.58, 1], on `reveal`.
- The rail.

**Accept:**
- Tests:
  - snapTarget: (1.2,1)→1, (1.3,1)→2, (1.7,2)→1, (4.3,4)→5, (4.7,5)→4, (5.4,5)→5.4.
  - flickTarget: (2.1,2,3,1500)→3, (2.1,2,9,3000)→4, (2.4,2,.1,100)→2.
- Desktop drive:
  - From 900px, `{"wheel":700}` settles at s = 2 and announces "Chapter 2 of 4: VIRASAT, The Legacy".
  - `{"drag":[1000,400,700,400],"ms":250}` → 3; a 60 px drag springs back.
  - Slider keys: End → 4, Home → 1, "3" → 3.
- Phone drive:
  - `{"swipe":[330,600,60,600],"ms":200}` → next chapter.
  - A vertical swipe settles on an integer.
  - Rubber band stays ≤ .5.
- Shots at 1350, 2250 and 3150 never show two whole h2s.
- dr and pr runs show no rotations.

### M2: Wall, backdrop, CSS wall

**Builds:**
- §4.1–4.2, publishing `store.wall` in the `physics` phase.
- Register textures with `Warmup`.
- `CssWall`.

**Accept:**
- **s 1–4, both viewports:** the correct photo, frontal, full colour and sharp, with hairline seams only, sitting within ±4 px of its slot.
- **Half steps:** outgoing photo on the left, incoming on the right, ≤ 40% of slats turning, shaded depth, no interpenetration, both photos readable.
- **s 0:** a clean AADI with URJA partly occluded.
- **Load burst:** the barcode flips in.
- **s 4.5:** the fan glows.
- **dr 1350:** a crossfade.
- **`?nowebgl` at s 2:** the CSS wall shows VIRASAT.

### M3: World, camera, particles, post

**Builds:** §4.3–4.5, §4.8, the beams and `store.cam`.

**Acceptance:**

Each era must read at a glance:

| Era | Look |
|---|---|
| AADI | Warm haze with a shadow raking left |
| VIRASAT | Indigo with a marigold band; the shadow falls toward the camera |
| UDAAN | Dark turf with beams |
| VIJAY | Emerald with a lime rim |

- Desktop horizon at 8–30% at s 1–2, and 25–45% at s 4.
- No banding.
- A drag burst sheds particles without hiding the photo.
- At tiers 3 and 2 the arc and beams bloom; the photos never do.
- dr and pr runs keep the camera still.
- Draw calls stay within §8.

### M4: Line, labels, Throw

**Builds:**
- §4.6–4.7 and `SvgMarking`.
- Use a static `store.cam` until M3 lands.

**Accept:**
- At s 1, 2 and 3: the circle, the court with its midline under the wall, and the pitch with stumps. Lines are ≥ 1.6 px and labelled.
- At half steps: mid-morph and lifted.
- At s 4:
  - Desktop: the arc leaves the tip at 45–58° up-left, with the ring and label in the reserve.
  - Phone: an edge-pinned "← 87.58 m".
- Throw at 3600 px: `{"eval":"__urja.m4.grip()"}` returns {x, y}. Then `{"drag":[x,y,x-220,y-200],"ms":120}`. Within 3.5 s, `throw.distance > 0`, and the trail, label and result all show.
- The keyboard throw works.
- dr runs give an instant result.

### M5: Chrome and festival sections

**Header.** Mark, "URJA 2027", `travel` anchors and a skip link. On phone the menu is a `<dialog>` that Esc closes.

**Match desk** ("SAMPLE DATA · DEMO")
- Clip: `preload="none"`, muted, `playsinline`. It plays at ≥ 50% visible (never under reduced motion), has Pause/Play, and reveals through 12 slats.
- "● LIVE · SAMPLE" card: RAIDERS 21–18 BULLS, Indoor court.
- Today/Tomorrow `Segmented` with Flip.
- The hockey "Predict" button scrolls to `#predict` with that fixture preselected.

**Predictions**
- Chips: WINNER +10 · MARGIN +15 · VERIFIED CHECK-IN +5 (marked "Demo").
- Picks: winner, margin (1/2/3/4+) and a check-in switch.
- `Odometer` 0–30.
- Save pick to localStorage ("demo, not submitted"), plus Clear.

**Fest pass.** "One pass. Four eras." A demo card mirrors the name field and reads "DEMO — NOT A TICKET". It tilts ±6°. The PNG download uses `toBlob`.

**Record.** Paper background with 5 scrubbed FACTS rows.

**Footer**
- Credits with links.
- "Cropped and colour-graded; adaptations CC BY-SA".
- OFL links.
- Sample-data notice.
- Back to top.

**Accept**
- `--full` shows every section.
- Tomorrow shows "Chess · Round 2 · Seminar hall · 10:00".
- Predict preselects the hockey fixture.
- Three picks total 30.
- The name appears on the card.
- Download fires.
- Menu, Esc and anchors all work.
- No dead buttons.

## 8. Budget and risks

| | HIGH 3 | MID+ 2 | MID 1 | LOW 0 |
|---|---|---|---|---|
| DPR | 1–1.5 | 1–1.75 | 1–1.5 | 1 |
| MSAA | 4 (≤1.25) / 2 | 0; phones 4 (≤1.5) / 2 | 0; phones 4 (≤1.5) / 2 | 0 |
| Post | bloom 7, vignette, noise, Neutral | bloom 5, vignette, Neutral | vignette, Neutral | same |
| Slats / particles / ribbon | 28/1400/1024 | 24/800/768 | 24/600/768 | 20/250/512 |
| Draws, scene / total | 7 / ≤23 | 7 / ≤19 | 7 / ≤8 | 7 / ≤8 |
| Triangles | <4k | <4k | <4k | <3k |
| Textures | photos 19 (sd) / 38 MB (hd) + atlas 7 | 19 + 1.75 MB | same | same |
| Targets | ≈70 MB @DPR 1 (≈110 @1.5) | ≈16 MB | ≈12 MB | ≈8 MB |

**Per-frame budget.** On a mid-range phone at MID+, ≤ 10 ms GPU and ≤ 3 ms JS. Nothing is allocated per frame, and there is no raycaster.

**Risks and mitigations**

| Risk | Mitigation |
|---|---|
| Blinds | Tune from shots 1350, 2250 and 3150. Levers: SPREAD .7 or N 24. |
| Input races | One FSM, one scroll writer, no CSS snap, and tests. |
| Phone fill rate | Tier hysteresis, baked noise, point caps, bloom only with headroom. |
| Photo fidelity | No grade, exposure ≤ 1, bloom threshold ≥ 1, Neutral tone mapping. |
| Arc framing | Screen-space gates, an edge label on phone, and tunables in `scene.ts`. |
| SwiftShader | Lock the tier; never fall back on fps. |
