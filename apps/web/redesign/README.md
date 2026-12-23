# Daastan-e URJA ’27 · Homepage and particle renderer

This directory contains the [deployed website entry](entry.ts) and shares components and public assets with [the web app](../README.md). Run the commands on this page from the repository root. On a fresh checkout, install the web dependencies with `npm --prefix apps/web ci`.

The [standard development server](../README.md#develop) runs on port 5173. For the standalone server used by the artwork tools, run `npm --prefix apps/web/redesign run dev` or double-click **Open URJA.cmd** on Windows. The links below use [the standalone server](http://127.0.0.1:5400/).

## Exploring the site

- The Channel 27 intro plays on a fresh visit to Home. Skip or Escape closes it. Section links, internal returns and reduced motion bypass the intro. Use [Replay intro](http://127.0.0.1:5400/?intro) to preview the transition.
- Scroll, swipe or use the arrow keys to advance through the sprint, Aadi, Virasat, Udaan and Vijay. The scene buttons jump to a specific athlete. Scrolling up reverses the action. Vertical scrolling follows native momentum before settling on a scene.
- [Match Desk](http://127.0.0.1:5400/#match-desk) skips the introduction. [Live Hub](http://127.0.0.1:5400/live) has video, match search, scorecards and shareable links. Star a match to bring it up first on the homepage.
- [Campus](http://127.0.0.1:5400/#campus) shows venues. [Predictions](http://127.0.0.1:5400/predictions) lets spectators pick winners. When no fixtures are available, practice picks stay in the browser and award no points.

## The five particle scenes

[Theatre.tsx](Theatre.tsx) keeps the crest, camera, backdrop and poses in sync with the scroll position. [rig.ts](rig.ts) controls the athlete’s joints and equipment. Each source file contains 31,000 points at eight bytes per point. [embers.ts](embers.ts) loads the current and next athletes on demand.

On supported browsers, [particleWorker.ts](particleWorker.ts) draws with WebGL2 on an `OffscreenCanvas`. [particleView.ts](particleView.ts) retains only the latest pending pose so a swipe cannot leave a queue of old frames. Other WebGL2 browsers draw on the main thread. Rendering pauses in hidden tabs and after the last scene.

**Pointer behaviour.** Only a device with zero reported touch points and a fine, hover-capable primary pointer enables mouse distortion. On phones, tablets and touch-enabled laptops the renderer omits the distortion and cursor parallax code from the compiled shader. Swipe navigation remains active.

**Particle quality.** [The shader](light.glsl.ts) fades each spark smoothly to zero at its circular edge and widens very thin streaks while compensating for brightness. [The adaptive renderer](particleBudget.ts) reduces the number of wide glow sprites and wind trails more aggressively than the body detail.

| Quality level | Body particles | Maximum pixel ratio | Maximum canvas area in pixels |
|---|---:|---:|---:|
| 1 | 31,000 | 2.5× | 4,194,304 |
| 2 | 26,000 | 2× | 2,304,000 |
| 3 | 22,000 | 1.8× | 2,073,600 |
| 4 | 18,000 | 1.6× | 2,073,600 |

The browser’s pixel ratio, the level’s ratio limit and the canvas area all constrain resolution. For example, a 1520 × 741 viewport at 125% scaling renders the particles at 1900 × 926 at every level. Larger displays can hit the area limit. Software renderers and devices reporting four or fewer logical processors start at level 2 and can recover up to that level.

Detail returns gradually after sustained smooth frames. Repeated stalls simplify the background for the rest of the visit. If five more consecutive frames each take over 83 ms and under one second, idle particles pause and chapter taps jump directly. Swipes still animate. Browsers without WebGL2 and visitors who prefer reduced motion get [still artwork](http://127.0.0.1:5400/?nowebgl).

## Other artwork

- Match Desk and Live Hub use the same local `media/score-arena.webp` background for all sports. The arena combines a generated atmospheric backdrop with rendered lighting and stands.
- The opening uses Cinzel. The four titles use Almendra, Yatra One, Saira Italic and Cinzel Decorative. The local Latin subsets from Fontsource and their SIL Open Font Licenses are in `media/fonts/`.

## Checking scroll performance

Run the tests and start the production preview in one terminal.

```sh
npm --prefix apps/web test
npm --prefix apps/web run build
npm --prefix apps/web run preview
```

In another terminal, install Playwright’s Chromium build once and run [the benchmark](tools/phone.mjs) with and without CPU throttling.

```sh
npm --prefix apps/web exec -- playwright-core install chromium
node apps/web/redesign/tools/phone.mjs
node apps/web/redesign/tools/phone.mjs http://127.0.0.1:4173/ 1
```

The script emulates a 390 × 844 touch viewport at 3× pixel density. It blocks external requests, checks for blocking window `touchmove` listeners and scrolls through all five scenes in both directions with snapping disabled. The default CPU slowdown is 4×. The second run uses normal CPU speed.

Compare average animation-frame rate (`fps`), the 95th-percentile frame interval (`p95ms`) and frames over 50 ms (`over50ms`) on the same computer. These measurements describe browser frame timing. Use [a physical phone](../README.md#test-on-a-phone) to check touch response and image quality.

## Regenerating the artwork

All assets needed at runtime are included. The exporter in `tools/embers.py` smooths the footprint of each original cloud, spreads clustered points into gaps and limits depth near the surface. Vijay’s face uses the light and shade from `assets/flow-keyframes/04-vijay-start.PNG`. Run these commands from the repository root with the local redesign running. The scripts require NumPy, SciPy, Pillow and Playwright Chromium. The original point clouds and backdrops stay untouched.

```powershell
.venv/Scripts/python.exe apps/web/redesign/tools/embers.py
node apps/web/redesign/tools/render.mjs
.venv/Scripts/python.exe apps/web/redesign/tools/posters.py
```

## Match data

Both development servers use the [local API](../../../README.md#local-api) at `http://127.0.0.1:8787`. Fixtures refresh every ten seconds. An empty or initially unavailable feed falls back to built-in scorecards and recordings. If a later refresh fails, the last received scores stay visible. Official fixture streams take priority over recordings.

The production build in `apps/web/dist` includes HTML files for direct links on Cloudflare. The standalone command `npm --prefix apps/web/redesign run build` writes a separate bundle in `apps/web/redesign/dist`. Both builds target `https://api.urja.athrv.dev`, including when previewed locally.
