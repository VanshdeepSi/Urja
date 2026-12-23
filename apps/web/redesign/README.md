# URJA ’27 redesign

Double-click **Open URJA.cmd** on Windows or run `npm --prefix apps/web/redesign run dev` from the repository root. Open [the festival site](http://127.0.0.1:5400/). Keep the terminal open while viewing it.

This folder contains the deployed website entry. It shares the React components, fonts, URJA gallery and other public assets with `apps/web`. On a fresh checkout, install the web dependencies with `npm --prefix apps/web ci`.

## Exploring the site

- Scroll, swipe or use the arrow keys to advance through the sprint, Aadi, Virasat, Udaan and Vijay. The five era controls also jump directly to a scene. Scrolling up reverses the action.
- [Match Desk](http://127.0.0.1:5400/#match-desk) skips the introduction. [Live Hub](http://127.0.0.1:5400/live) has video, match search, scorecards and shareable links. Star a match to bring it up first on the homepage.
- [Campus](http://127.0.0.1:5400/#campus) shows venues. [Predictions](http://127.0.0.1:5400/predictions) lets spectators pick winners. When no fixtures are available, practice picks stay in the browser and award no points.

## The five particle scenes

- `Theatre.tsx` maps the original journey to the crest, camera positions, background changes and particle transitions. It also handles reversing, context loss and reduced motion.
- `light.glsl.ts` animates the five original silhouettes. Each point carries its depth, brightness and motion group. The same scroll position controls the individual gestures, flying equipment, colour and transitions. Idle sparks use a separate clock.
- `embers.ts` loads the current and next athlete on demand. Each cloud uses 248 KB. The renderer limits pixel count, reduces idle work on phones and software GPUs, and pauses after the journey and on hidden tabs.
- [The still view](http://127.0.0.1:5400/?nowebgl) displays renders of the same five athletes. Browsers without WebGL2 and people who prefer reduced motion get these stills automatically.
- Match Desk and Live Hub use the same local `media/score-arena.webp` background for all sports. The arena combines a generated atmospheric backdrop with rendered lighting and stands.
- The opening uses Cinzel. The four titles use Almendra, Yatra One, Saira Italic and Cinzel Decorative. The local Latin subsets from Fontsource and their SIL Open Font Licenses are in `media/fonts/`.

## Regenerating the artwork

All assets needed at runtime are included. To change the animation groups, edit `tools/embers.py` and run these commands from the repository root with the local redesign running. The scripts require NumPy, Pillow and Playwright Chromium. The original point clouds and backdrops stay untouched.

```powershell
.venv/Scripts/python.exe apps/web/redesign/tools/embers.py
node apps/web/redesign/tools/render.mjs
.venv/Scripts/python.exe apps/web/redesign/tools/posters.py
```

## Match data

The local site uses the existing API at `http://127.0.0.1:8787`. Fixtures refresh every ten seconds. An empty or initially unavailable feed falls back to the project's built-in scorecards and recordings. If a later refresh fails, the last received scores stay visible. Official fixture streams take priority over recordings. Verify the feed and stream URLs before using the site for match day.

Run `npm --prefix apps/web run build` for the production build in `apps/web/dist`, including the HTML files for direct links on Cloudflare. The standalone command `npm --prefix apps/web/redesign run build` writes a separate preview in `apps/web/redesign/dist`. Both use the production API.
