# URJA 2027 home page — brief

## The ask

URJA 2027 is a college sports festival. Its theme is **The Evolution of Indian Sports**. Build **only the home page** as a standalone web page in this folder (`/home/athrv/urja/home`).

The user's own words: "use the 3d skills", "I need highly functional proper animations", "I am not liking whatever you are building".

The user rejected two earlier builds. Do not repeat them.

1. A Flutter phone app made of flat duotone photo cards with titles baked into the photos, a ruler control and a floating dock (`/home/athrv/urja/mobile`).
2. A vanilla three.js prototype with toy-like low-poly floating islands, one per era (stadium dioramas). These are the files `/home/athrv/urja/era-study.html` and `arena.js`.

The new page must look and feel dramatically more premium and cinematic, at the level of an award-winning WebGL site. It must not look like a template or a toy. Everything on the page must work for real: no dead buttons and no fake affordances.

## Content

There are four eras, or chapters. Reuse this copy.

| # | Era | Subtitle | Line | Sports and markers | Original "marking" | Palette direction |
|---|---|---|---|---|---|---|
| 01 | **AADI** | Era of Kings (the royal era) | Sports of the royal era: wrestling, archery, polo and chaturanga, played in the royal courts. | Kushti, Archery, Polo, Chaturanga | The circle of an akhara | Clay and ink: terracotta, warm paper, near-black ink |
| 02 | **VIRASAT** | The Legacy · 1950–2000 | Post-independence legacy: hockey golds, Milkha Singh, P. T. Usha, the 1983 World Cup and our traditional sports. | Hockey, Athletics, Kabaddi, Mallakhamb | A divided kabaddi court | Indigo |
| 03 | **UDAAN** | The Transformation · 2000 to today | India on the world stage: Bindra's gold, the IPL, the 2011 World Cup, Neeraj Chopra, Gukesh. | Cricket, Shooting, Javelin, Chess | The markings of a cricket pitch: 22 yards, creases, stumps | Stadium blue, floodlight |
| 04 | **VIJAY** | The Future | The next generation of Indian champions and where Indian sport is heading. | Predictions, points, the javelin throw (Neeraj Chopra's 87.58 m is the mark to beat) | The arc of a javelin's flight | A sharper green, from lime to emerald |

The era timeframes come from the organisers (2026-12-02). Each verified record belongs to the era of its year: hockey golds 1928–1956, K. D. Jadhav 1952 and the 1983 World Cup under VIRASAT; Neeraj Chopra's 87.58 m (Tokyo 2020) and the 2024 Chess Olympiad under UDAAN.

The original concept had three signature ideas. Reinterpret each in real 3D rather than copying it.

- A thumb moves across four photographs. Under the finger, each photograph breaks into narrow vertical faces and turns into the next one, like tilting a lenticular print.
- A single marking under the photograph changes shape. It starts as the circle of an akhara, straightens into a kabaddi court, becomes a cricket pitch and lifts into the arc of a javelin.
- The palette moves from clay and ink, through indigo and stadium blue, and ends in a sharper green.

### Festival features

The home page surfaces these features but does not build them as full pages:

- the match desk: live and upcoming fixtures
- predictions and points
- the fest pass
- goodies

The following is **sample data** and must be labelled as sample or demo:

- **Live:** Kabaddi, Raiders vs Bulls, 21–18, Indoor court. A silent 11-second kabaddi clip is available.
- **Upcoming today:**
  - Hockey semifinal, Falcons vs Titans, Main ground, 15:30
  - Kabaddi group round, Indoor court, 16:15
  - 4 × 100 m relay, Athletics track, 17:30
- **Tomorrow:** Chess round 2, Seminar hall, 10:00
- **Prediction rules:** the winner earns 10 points, the margin 15 points, and a verified check-in 5 points.

Do not invent real-world facts about the fest: no dates, venue, college name, participant counts, prize money or sponsors.

### Verified history

These are the only historical facts you may state:

- India won six consecutive Olympic men's hockey golds, from 1928 to 1956. Dhyan Chand played on the first three.
- K. D. Jadhav won bronze in wrestling at Helsinki 1952. It was independent India's first individual Olympic medal.
- India won the 1983 Cricket World Cup.
- Neeraj Chopra won javelin gold at the Tokyo 2020 Olympics with a throw of 87.58 m.
- India won both the open and the women's gold at the 45th Chess Olympiad, Budapest 2024.

## Assets

All assets are in `public/` and are served from `/`.

### Photos

`public/photos/{aadi,virasat,udaan,vijay}-{hd,sd}.webp`

- Every photo is cropped to an aspect of about **0.85** (4:5).
- **hd** is about 1445–1741 px wide by 1700–2048 px tall. **sd** is 870×1024.
- `public/photos/photos.json` gives each photo's size and a `focus` point as `[u, v]`, with `v` measured from the top. Use the focus point when cover-fitting a photo to a surface of a different aspect.
- Any surface that shows the full photographs works best at an aspect between 0.65 and 1.05. A wide landscape surface will crop the AADI wrestler badly.

| Photo | Content |
|---|---|
| aadi | Kushti: one wrestler lifting another upside down in front of a crowd, with a hazy sky and a clay ground |
| virasat | Women's kabaddi: the raider in light blue lunges, defenders in navy, on a dusty earth court |
| udaan | Virat Kohli playing a cut shot, with the keeper behind the stumps, green outfield and white crease lines (2015 Cricket World Cup) |
| vijay | Neeraj Chopra mid-throw with the javelin, a stadium crowd and a red track |

A contact sheet is at `/tmp/urja-preview/crops.png` (PNG). It can be read as an image.

### Video

`public/media/kabaddi.mp4` is a silent 11-second clip at 640×360. `kabaddi.webp` is a still from it.

### Fonts

The fonts are in `public/fonts/`, with their OFL licences:

- Barlow Condensed 700 and 800 (woff2)
- DM Sans (woff2)
- Instrument Serif Italic (woff2)
- Archivo Black (ttf)
- IBM Plex Mono (ttf)

### Other files

- `public/mark.png` is the 32×32 URJA mark, an emblem of three strokes. Recreate it as SVG or geometry if needed.
- `public/favicon.png` is the favicon.

### Constraints

- There are no 3D models. All 3D must be procedural (geometry and shaders) or built from the photos.
- There are **no runtime network fetches**: no CDN HDRIs, remote fonts or drei environment presets. Lighting comes from lights or `<Environment>` with `<Lightformer>`.

### Credits

Photo credits must be shown on the page, for example in the footer. They are CC BY-SA. The images were cropped and colour-graded, and the adaptations carry the same licence.

| Era | Work | Author | Licence | Source |
|---|---|---|---|---|
| AADI | "Kushti.jpg" | Artoffabhi | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Kushti.jpg |
| VIRASAT | "Sadugudu sadugude.jpg" | Arivazhagan89 | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Sadugudu_sadugude.jpg |
| UDAAN | "2015 CWC I v UAE 02-28 Kohli (10).JPG" | Bahnfrend | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:2015_CWC_I_v_UAE_02-28_Kohli_(10).JPG |
| VIJAY | "Neeraj Chopra Of India In Action 2.jpg" | Athletics Federation of India | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Neeraj_Chopra_Of_India_In_Action_2.jpg |
| Kabaddi clip | "Kabaddi-japan-2015-10-4.webm" | Nesnad | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Kabaddi-japan-2015-10-4.webm |

## Tech stack

The stack is already installed. Do not re-scaffold.

| Package | Version |
|---|---|
| Vite | 8 |
| React | 19.3 |
| TypeScript | 7 (the native `tsc`) |
| three | 0.187 |
| @react-three/fiber | 9.8 |
| @react-three/drei | 10.7 |
| @react-three/postprocessing | 3.2 |
| postprocessing | 6.39 |
| gsap | 3.15 |
| @gsap/react | 2.1 |
| lenis | 1.3 |
| maath | 0.10 |

All GSAP plugins are free and bundled: ScrollTrigger, SplitText, Flip, CustomEase, Observer, InertiaPlugin, DrawSVG and MorphSVG. A small extra dependency is fine if it is clearly justified.

Commands:

- `npm run typecheck`
- `npm run build`
- `npx vite --host 127.0.0.1 --port <port> --strictPort`, choosing a free port

## The 3D skills: read the relevant ones before writing 3D code

The skills are in `/home/athrv/.claude/skills/<name>/SKILL.md`:

- `r3f-best-practices`, and its `rules/*.md`
- `three-best-practices`, and its `rules/*.md`
- `threejs-react-three-fiber`
- `threejs-shaders`
- `threejs-animation`
- `threejs-postprocessing`
- `threejs-performance`
- `threejs-interaction`
- `threejs-textures`
- `threejs-materials`
- `threejs-lighting`
- `threejs-geometry`
- `threejs-fundamentals`

## Verification harness

To take screenshots:

```
node scripts/shots.mjs --url http://127.0.0.1:<port>/ --scroll 0,0.2,0.45 --wait 2500 [--mobile] [--reduced] [--full] --out /tmp/<dir> --prefix <name>
```

- It runs headless Chrome with SwiftShader WebGL, so it is slow but correct.
- `--scroll` takes fractions of the scrollable height, or pixels written as `NNNpx`.
- It scrolls through `window.__lenis` when the app exposes that, so expose it.
- It prints console errors and warnings.
- One warning is known and can be ignored: `THREE.Clock: This module has been deprecated`, which comes from R3F internals.
- It also reports `[external-request]` for any fetch that leaves 127.0.0.1. There must be none. It reports `[http 4xx/5xx]` and `[requestfailed]` with the URL.
- `requestfailed ... node_modules/.vite/deps ... ERR_ABORTED` on the first run after a dependency changes is only Vite re-optimizing. Run the harness again.

**Look at the screenshots** with the Read tool. A blank or black frame is a failure.

## The quality bar

The user asked for "highly functional proper animations". That means all of the following.

- **Input drives every animation.** Scroll position, pointer, drag or touch, keyboard or time. Motion uses physically plausible damping, such as springs, critically damped smoothing and inertia. No linear tweens, and no state snapping from one value to another.
- **Scroll-linked motion is scrubbed and fully reversible.** It rests and snaps at chapter states.
- **Interactions work.** Dragging or swiping the 3D object changes the chapter. Chapter stops can be clicked and reached by keyboard. Every button does something.
- **Performance.** The target is 60 fps on a mid-range phone, which requires:
  - adaptive DPR
  - few draw calls
  - no allocations per frame
  - no React `setState` inside `useFrame`
  - pausing rendering when the canvas is offscreen or the tab is hidden
- **prefers-reduced-motion.** All function stays, but large motion goes: crossfades replace flips, smooth scrolling is off and particle turbulence is off.
- **Loading.** There is no layout shift and no flash of unstyled content. A preloader shows real loading progress.
- **Devices.** The page works and looks intentional on a phone in portrait at 390×844 and on desktop at 1440×900, with touch and with a mouse.
- **Accessibility.** Semantic HTML, focus states, an ARIA live region for chapter changes, and text that meets contrast requirements over the 3D.

## Interaction driver

`node scripts/drive.mjs '<json steps>' [--mobile] [--reduced] [--url ...] [--out dir] [--prefix name]` runs scripted real inputs and captures frames:

- wheel
- mouse drag
- touch swipe and tap
- pointer moves
- keys, clicks, focus and typing
- smooth or instant scroll
- `burst` screenshots mid-animation
- `eval` of page values
- `frames` for rAF timing

The supported steps are documented at the top of `scripts/drive.mjs`. Use it to prove each interaction works, and look at the frames.

## Stable QA (added after the first build)

- **Waiting for rest.** `drive.mjs` has `{"settle": 60000}`: it waits until the app is at rest (preloader and intro done, input FSM idle, damped values caught up, at least 4 app frames since the step). It also has `{"until": "<js expr>", "timeout": ms}`. Prefer these to fixed `wait`s.
- **Why fixed waits fail.** SwiftShader renders tier 3 at about 2–3 fps, and the loop clamps dt to 1/20 s. Simulation time therefore runs slower than wall time.
- **Dev server without hot reload.** `npx vite --config scripts/vite.nohmr.config.mjs --host 127.0.0.1 --port <port> --strictPort --bypass-lock`. Pages never hot-reload while other engineers save; reload to get fresh code. Vite 8 needs `--bypass-lock` for a second dev server.
- **Debug hooks.** `window.__urja` has `store` and `goto(s)`. `__urja.m2`, `__urja.m3` and `__urja.m4` expose wall, camera and particle, and arc/gate helpers (see each module's `index.ts`). `?debug` shows the HUD (fps, draw calls, triangles, tier, DPR, s, mode). URL parameters are `?tier=0..3`, `?snap=0` and `?nowebgl`.
- **Tests.** `npm test` runs the node tests (161 after round 1). `npm run build` does a typecheck plus the production build.
