# URJA ’27 redesign

Double-click **Open URJA.cmd** on Windows or run `npm --prefix apps/web/redesign run dev` from the repository root. Open [the festival site](http://127.0.0.1:5400/). Keep the terminal open while viewing it.

This folder contains the deployed website entry. It shares the React components, fonts, URJA gallery and other public assets with `apps/web`. On a fresh checkout, install the web dependencies with `npm --prefix apps/web ci`.

## Exploring the site

- The Channel 27 intro plays on a fresh visit to Home. Skip or Escape closes it. Section links, internal returns and reduced motion bypass the intro. Use [Replay intro](http://127.0.0.1:5400/?intro) to preview the transition.
- Scroll, swipe or use the arrow keys to advance through the sprint, Aadi, Virasat, Udaan and Vijay. The five era controls also jump directly to a scene. Scrolling up reverses the action.
- [Match Desk](http://127.0.0.1:5400/#match-desk) skips the introduction. [Live Hub](http://127.0.0.1:5400/live) has video, match search, scorecards and shareable links. Star a match to bring it up first on the homepage.
- [Campus](http://127.0.0.1:5400/#campus) shows venues. [Predictions](http://127.0.0.1:5400/predictions) lets spectators pick winners. When no fixtures are available, practice picks stay in the browser and award no points.

## The five particle scenes

- `Theatre.tsx` maps the original journey to the crest, camera positions, background changes and particle transitions. It also handles reversing, context loss and reduced motion.
- `light.glsl.ts` animates the five athletes. Each of the 31,000 points carries its depth, brightness and motion group. All body particles use the same lighting and movement rules. The same scroll position controls the gestures, flying equipment, colour and transitions.
- `embers.ts` loads the current and next athlete on demand. Each cloud uses 248 KB. Visible particles follow the page’s animation clock even at rest. On supported browsers `particleWorker.ts` renders to an OffscreenCanvas and `particleView.ts` keeps only the newest pending pose. Other browsers draw on the main thread. Rendering pauses after the journey and on hidden tabs.
- `particleBudget.ts` adjusts particle count and resolution to the rate of completed poses. The renderer restores detail after sustained smooth frames. Repeated compositor stalls also simplify the background for the rest of the visit. If the page still runs below 12 FPS for five consecutive frames, it pauses idle particles and jumps directly to a tapped chapter. Swiping still animates the athletes.
- [The still view](http://127.0.0.1:5400/?nowebgl) displays renders of the same five athletes. Browsers without WebGL2 and people who prefer reduced motion get these stills automatically.
- Match Desk and Live Hub use the same local `media/score-arena.webp` background for all sports. The arena combines a generated atmospheric backdrop with rendered lighting and stands.
- The opening uses Cinzel. The four titles use Almendra, Yatra One, Saira Italic and Cinzel Decorative. The local Latin subsets from Fontsource and their SIL Open Font Licenses are in `media/fonts/`.

## Checking scroll performance

Run `npm --prefix apps/web run build`, then `npm --prefix apps/web run preview`. With the preview running, use `node apps/web/redesign/tools/phone.mjs` from the repository root. It checks for blocking touch listeners and sweeps through the five scenes in both directions at 390 × 844, 3× pixel density and 4× CPU throttling. To measure without CPU throttling, run `node apps/web/redesign/tools/phone.mjs http://127.0.0.1:4173/ 1`. Compare frame rates and 95th-percentile frame intervals on the same machine.

## Regenerating the artwork

All assets needed at runtime are included. The exporter in `tools/embers.py` smooths the footprint of each original cloud, spreads clustered points into gaps and limits depth near the surface. Vijay’s face uses the light and shade from `assets/flow-keyframes/04-vijay-start.PNG`. Run these commands from the repository root with the local redesign running. The scripts require NumPy, SciPy, Pillow and Playwright Chromium. The original point clouds and backdrops stay untouched.

```powershell
.venv/Scripts/python.exe apps/web/redesign/tools/embers.py
node apps/web/redesign/tools/render.mjs
.venv/Scripts/python.exe apps/web/redesign/tools/posters.py
```

## Match data

The local site uses the existing API at `http://127.0.0.1:8787`. Fixtures refresh every ten seconds. An empty or initially unavailable feed falls back to the project's built-in scorecards and recordings. If a later refresh fails, the last received scores stay visible. Official fixture streams take priority over recordings. Verify the feed and stream URLs before using the site for match day.

Run `npm --prefix apps/web run build` for the production build in `apps/web/dist`, including the HTML files for direct links on Cloudflare. The standalone command `npm --prefix apps/web/redesign run build` writes a separate preview in `apps/web/redesign/dist`. Both use the production API.
