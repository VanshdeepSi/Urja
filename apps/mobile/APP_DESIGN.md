# URJA 2027 app: final design and build spec (CHANNEL 27)

This file is the single source of truth. It is built from concept A, with the judges' grafts applied and their objections fixed. Where this file and older docs disagree, this file wins. Names in `code` are exact.

## 1. Direction

URJA 2027 is a broadcast you carry in your pocket. The app powers on like the website's old TV, tunes in with real loading progress, and pushes through the glass onto Home, which shows what is on air now. After that it stays calm and editorial: dark broadcast glass (ink), two printed paper objects (the pass and the prediction slip), big Barlow type and Archivo scores. Each tab wears one era colour, and rose always means "on air". Everything works with one thumb.

**Laws** (enforced in review):

1. **CRT effects** (static, roll, scanlines, shutters) appear only in the loader, a channel switch (≤180 ms), pull-to-refresh, the resume re-tune and the pick-lock shutter.
2. **PlexMono** is only for ticking numbers: clocks, countdowns, timecode and "updated" ages. At most one mono element per card.
3. **Rose (#D9536A) means live only.** Countdowns never turn rose.
4. **No slop:**
   - none of these: eyebrow kickers, uppercase mono labels, dot-status pills, DEMO badges, outlined cards, gradient buttons, ink ripples, confetti, emoji;
   - never invent dates, venues, prizes or goodies;
   - emails are always lowercase and masked.

**Signature moments:**

1. **Power-on.** Dot → line → picture, then ticks fill with real progress. "Channel locked", the RGB-split ident, and a push through the glass into an already-built Home.
2. **Channel change.** On a live match, swipe or tap "Next". A 180 ms static flash and a one-frame roll play. The dock's Live slot carries the followed match's score.
3. **The call.** One tap on a team half saves the pick, and the half floods indigo from the halfway line. At kick-off the CRT shutters lock the slip. On the result, a gold "+25" stamp lands and the counter rolls up.

## 2. Visual system

### 2.1 Colour (`core/tokens.dart`, class `C`)

**Two themes.** The table below is the dark theme ("night", the original). The light theme ("day") keeps every token name and swaps the values, so screens follow it without knowing:

| Token | Day | Note |
|---|---|---|
| `ink` / `ink2` / `ink3` / `ink4` | #E9E1D0 / #F2ECDD / #F9F5EA / #DBD2BE | warm newsprint; raised surfaces get lighter; `ink4` is the skeleton and disabled tone |
| `paper` / `muted` / `faint` | #191512 / #5F574B / #9C9281 | ink type on paper |
| `clay` / `blue` / `indigo` / `gold` / `rose` | #B8501B / #2563C4 / #4A4ECC / #96670B / #C22F4B | deepened so each holds as text on paper (4.5:1 or better) |
| `onAccent` | #FFF9EC | text on an accent fill turns cream |

- `C` and `T` are getters over `Palette.current`, so they cannot sit in `const` expressions.
- **Always dark, in both themes** (class `D`, type `TD`): the TV loader, scrims and type over photographs (On Air, sport tiles and headers, the Match frame, the photo viewer), and the pitch surfaces with their team names. The pass and the slip are the same printed paper in both.
- Era colours (`Era.color`) are the festival's own and do not change with the theme.
- **Choosing:** Settings → Appearance (System / Light / Dark), default System. `ThemeDriver` (`app/app.dart`) sets the palette and the system bar icon colours and rebuilds the tree in place, so a switch keeps every route, sheet and scroll position.

| Token | Hex | Use |
|---|---|---|
| `ink` / `ink2` / `ink3` / `ink4` | #0E0C0B / #1A1715 / #24201D / #2E2925 | background; cards, rows, dock; sheets, buttons, pressed, selected; skeleton, disabled |
| `paper` | #F3ECDE | primary text |
| `muted` | #A39A8C | secondary text (7.0:1 on ink); losers and misses |
| `faint` | #6F675D | decoration and disabled only, never meaningful text |
| `line` | paper @ 10% | hairlines |
| `print` / `printInk` | #F1ECDC / #11100E | printed paper (pass, slip) with a 256 px grain at 6% multiply; text on it |
| `clay` / `blue` / `indigo` / `gold` | #D9733B / #5B9BF2 / #7C7FE6 / #E3AC4F | tab accents (gold also marks points) |
| `rose` | #D9536A | live only |
| `turf1` / `turf2` / `chalk` | #1D3A24 / #22432A / #E9E4D6 @ 70% | only on face-off cards for football, cricket and hockey |

**Tab accents.** Home is clay, Live blue, Predict indigo and Profile gold. The accent drives:
- the dock indicator;
- the top wash, a 320 px radial at 7% that crossfades over 360 ms on tab change;
- primary buttons;
- selected chips;
- key numerals.

Pushed routes keep the accent of the tab that opened them.

**Era colours together** appear only on era content: stamps, the ident bars, the avatar ring and the sport-tile bands.

**Contrast and states:**
- Text on an accent fill is `ink` (5.4:1 or better).
- Errors are paper text with a clay icon.
- Body text needs 4.5:1; text 24 px and up needs 3:1.
- Meaningful text is never below 60% opacity.

### 2.2 Type (`core/type.dart`, class `T`; tabular figures wherever digits appear)

| Style | Spec (family weight size/height, tracking) | Use |
|---|---|---|
| `displayXL` | Barlow 800 52/.90, −0.5 | tab titles |
| `displayL` | Barlow 800 40/.92, −0.3 | face-off team names |
| `displayM` | Barlow 800 28/.95, −0.2 | match teams, card titles |
| `displayS` | Barlow 700 22/1.05 | section and row titles |
| `title` | Barlow 700 20/1.1 | sheet titles |
| `scoreXL` / `L` / `M` / `S` | Archivo 72 / 40 / 28 / 20, height 1.0 | scores and points |
| `body` / `bodyS` | DMSans 400 16/1.45, 14/1.4 | text; meta lines in `muted` |
| `label` | DMSans 600 13/1.2, +0.1 | buttons and chips, sentence case |
| `caption` | DMSans 500 12/1.3 | the minimum size; dock labels (w600) |
| `mono` | PlexMono 500 13/1.2, +0.4 | ticking numbers |
| `serif` | Instrument Serif italic 20/1.2 | "vs" and the loader tagline only |

**Instrument Serif.** F converts `apps/web/public/fonts/instrument-serif-italic.woff2` to TTF:

```
python3 -m venv /tmp/ft && /tmp/ft/bin/pip install fonttools brotli
/tmp/ft/bin/python -c "from fontTools.ttLib import TTFont;f=TTFont('in.woff2');f.flavor=None;f.save('assets/fonts/InstrumentSerif-Italic.ttf')"
```

The OFL licence is already present. If the conversion fails, fall back to DMSans italic and note it in the PR.

**Glyphs.** Allowed symbols in strings are `· – • ′ …`. Arrows and ticks are `Icons.*`, so Flutter web never fetches fallback fonts.

**Text scale.** Clamp with `textScaler.clamp(maxScaleFactor: 1.3)`. Display and score styles do not scale.

### 2.3 Space, shape, surfaces, icons, imagery

- **Spacing:** 4/8/12/16/20/24/32/40/56. Gutter 16, section gap 32, title-to-content 12.
- **Radii:** cards and tiles use `RoundedSuperellipseBorder`.

  | Element | Radius |
  |---|---|
  | card | 20 |
  | tile | 16 |
  | chip | 14 |
  | button | 16 |
  | primary (56 tall) | stadium |
  | sheet top | 28 |
  | dock | 32 |
  | pass | 16 |

- **Surfaces.** Separate by tone only; no shadows and no borders. The exceptions are the dock's 1 px `line` border and the paper grain.
- **Dock scrim.** A 120 px ink gradient (0% to 85%) behind the dock.
- **Targets** are at least 48×48. Horizontal-gesture zones are inset 24 px from the screen edges.

**Icons.**
- **Dock:** custom `CustomPainter` glyphs on a 24 grid, 2 px stroke, round caps, each with a filled variant:
  - Home: the URJA three-bar mark (the website's SVG paths);
  - Live: a CRT with an antenna;
  - Predict: a split circle;
  - Profile: a ticket stub, or the user's avatar.
- **Elsewhere:** `Icons.*_rounded` at 22.

**Photos.** Copy into `assets/gallery/`. Never use 12, 13 or 14 (green stage or concert light).

| Sport | Tile (`-sm`) | Header (`-lg`) |
|---|---|---|
| cricket | 02 | 03 |
| badminton | 07 | 08 |
| football | 10 | 10 |
| volleyball | 16 | 15 |
| chess | 18 | 17 |
| basketball | 20 | 21 (alignment 0, −0.3) |
| athletics | 23 | 22 |
| kabaddi | `virasat-sd` | `virasat-sd` |
| tennis, table-tennis, shooting | typographic cover | typographic cover |

- **Typographic cover:** the name in Barlow 800 at 120, cropped by the tile, on `ink3`, with a 4 px era band.
- **URJA '26 strip:** 01, 03, 08, 09, 10, 11, 15, 16, 17, 20, 21, 23.
- **Grade:** every photo gets −20% saturation, a warm multiply (#F3E3CC), and a bottom scrim from ink 0% to 90%.
- **Decode size.** Lists use `-sm` with `cacheWidth` at display px × dpr. `-lg` appears only on the On Air card and the Match frame.
- **Era photos** are used in empty states.

## 3. Motion (`core/motion.dart`)

**Springs.** Mass 1, run as `SpringSimulation` on `AnimationController.unbounded`. A release is seeded with the gesture velocity.

| Name | k / c (ζ) | Use |
|---|---|---|
| `snap` | 700 / 42 (.79) | press release, chips, odometer digits |
| `dockLead` / `dockTrail` | 700 / 44, 380 / 30 | the indicator's edges |
| `glide` | 380 / 34 (.87) | dock compact morph, underline, offline notice |
| `sheet` | 420 / 40 (.98) | sheets, routes, dismiss (no bounce) |
| `soft` | 180 / 27 (1.0) | entrance choreography |
| `pop` | 300 / 16 (.46) | celebrations only: stamps, "+N", badge rise |

**Curves:**

| Name | Value | Note |
|---|---|---|
| `emphasized` | Cubic(.16, 1, .3, 1) | the website's ease-out |
| `standard` | Cubic(.2, 0, 0, 1) | |
| `exit` | Cubic(.4, 0, 1, 1) | |
| `tube` | Cubic(.7, 0, .2, 1) | |
| `power` | Cubic(.2, .9, .2, 1) | |

**Durations:** 120 / 220 / 360 / 520 ms.

**Stagger:** 40 ms, at most 6 items, and only the first time a screen is shown in a session.

**Transitions:**
- **Tab change.** `IndexedStack` keeps the state.
  - The outgoing tab fades over 90 ms (`exit`).
  - The incoming tab fades in and slides 16 px in the direction of travel over 260 ms (`emphasized`).
  - The wash and the dock colour blend over the same time.
- **Push (`UrjaPageRoute`).** 420 ms on `sheet`. The new page rises 24 px and fades in. The page behind scales to .96 and dims to 50% via `secondaryAnimation`. The shell is built through `onGenerateInitialRoutes`, so it gets this too.
- **Match open.**
  - The photo is the `Hero` `fx-photo-<id>`. Its shuttle lerps the clip radius from 20 to 0.
  - The score is the `Hero` `fx-score-<id>`. Its shuttle crossfades from and to under uniform scale only, so digits never stretch.
  - Other text crossfades.
  - Precache `-lg` on pointer-down.
- **Drag down to dismiss** (Match, Pass).
  - Only when the inner scroll offset is 0.
  - The axis locks after 8 px.
  - It pops past 30% of the height or faster than 700 px/s.
  - The back button is the tap equivalent.
- **Sheets (`UrjaSheetRoute`).**
  - A non-opaque `PageRoute` with an ink scrim at 60%.
  - Detents .6 and .92; it rubber-bands past the top.
  - A flick dismisses it.
  - The handle is 36×4 inside a 48 px drag zone.
- **Never fly a Hero into a sheet.**

**Micro-interactions:**

| Interaction | Motion |
|---|---|
| Press | Scale .97 over 80 ms, release on `snap` (`Pressable`). The theme sets `splashFactory: NoSplash.splashFactory`. |
| Score change | The changed digits roll on `snap`. A 3 px bar in the side's colour (home clay, away blue) flashes for 600 ms. The new timeline row slides in (360 ms). `lightImpact` if you follow or picked the match. |
| Pick | The chosen half fills indigo from the halfway line outward (a clip on `dockLead`). Its text turns ink and the other name turns `muted`. "Saved" ticks in on server confirmation. Failure plays one 6 px shake (300 ms) and rolls back. |
| Lock | Ink shutters close to a 2 px line and reopen in the locked state (520 ms). `mediumImpact`. |
| Scored | A gold "+N" lands on `pop` (scale 1.4 → 1, −8°), the counter rolls, and one gold sweep runs along the card edge. |
| Stamp received | Ink bleeds out under a radial mask (120 ms), the pass dips 6 px on `pop`, 5 flecks burst, `heavyImpact`. Unseen stamps play one at a time, 700 ms apart. |
| Pull to refresh (`TuneRefresh`) | 24 tuning ticks fill over a 0–80 px pull. They sweep while loading, then close with a 120 ms static flick. |
| Sport rail | Tiles tilt in Y up to 6° with scroll velocity and spring back flat. |

**Reduced motion.** It is on when `MediaQuery.disableAnimationsOf` is true, or when Settings → Motion (System / Reduced / Full) says Reduced. Then:
- every spring becomes a 150 ms fade;
- static, roll, shutters, stretch, tilt and stagger are all off;
- odometers fade over 120 ms;
- the loader is a still ident with a bar, then a 200 ms fade.

Haptics stay on.

**Haptics** (`core/haptics.dart`, respecting the Haptics setting):

| Haptic | When |
|---|---|
| `selectionClick` | tab tap, scrub boundary, channel change, chip, margin |
| `lightImpact` | re-tap to scroll to top, long-press shortcut, a followed score changes, "Channel locked" |
| `mediumImpact` | pick saved, lock |
| `heavyImpact` | stamp, "+N" |

## 4. The TV loader (`ui/loader/`, `app/boot.dart`)

### 4.1 Construction

`Shell` is a `Stack`. The tabs are built under the loader from frame 1, with `TickerMode(enabled: false)`. The loader sits in a `RepaintBoundary` and uses painters only. There is no `FragmentProgram`.

- **Background:** a radial from #151210 to #050404 (120%×90% at 50%, 40%).
- **Bezel:** portrait 3:4, 358×477, centred 24 px above the middle. A `CustomPainter` with a 160° gradient #2A2522 → #120F0E → #1C1816 and an inner highlight. The screen radius is 3.2%/5%.
- **Glass:** a cached `Picture` with:
  - a vignette (transparent at 55%, black at 65%);
  - two glare lines at 6% and 4%;
  - scanlines (1 px at 55% every 3 px, layer at .35).
- **Hum:** a 22%-tall white band at 7%, translating down every 6.5 s.
- **Static:** a seeded 256 px noise `ui.Image` (`decodeImageFromPixels`), tiled through an `ImageShader`, with the offset jumping every 2 frames. Opacity .14, or .75 during a burst.
- **OSD:** PlexMono 12, paper at 80%, with ±1 px red and blue copies at 35%.
  - Top: "CH 27 · URJA", timecode `00:mm:ss:ff` (25 fps), a blinking rose square, "Live".
  - Bottom: "Tuning" / "Channel locked", the percentage `000`, 28 ticks (3 px gaps, 12 tall), "Thapar Institute · Patiala · Signal: weak / fair / locked". The word changes at 40% and 90%.
- **Ident:** "URJA" in Archivo 84, drawn as three `TextPainter`s; the red #FF3B3B and blue #3B7BFF copies use `BlendMode.screen`.
  - The copies converge from ±18 to ±1.5 px over 900 ms on Cubic(.2, .8, .2, 1).
  - A stepped jitter (4 px, −4° skew) hits at 12% of each 2.4 s cycle.
  - Below: the `serif` "The Evolution of Indian Sports · 2027", then four 56×6 era bars.
- **Native splash:** #050404 on Android `launch_background.xml`, iOS `LaunchScreen` and the web `index.html` body.

### 4.2 Real progress (`BootController`)

| Task | Weight |
|---|---|
| prefs, token and cache snapshot | .05 |
| fonts plus `precacheImage` at decode size: 4 era photos, the first On Air/Next `-lg`, 6 tiles, 8 gallery `-sm` | .30 |
| `GET /v1/sports` and `GET /v1/fixtures?include=cancelled`, in parallel | .45 |
| `GET /v1/me` | .10 |
| Home's first data frame (`store.homeReady`) | .10 |

- **`/v1/me` never blocks.** With no token, or still pending at 2.5 s, its weight counts as done and the request continues in the background.
- **Displayed value:** eases toward the real value with τ .12 s. On the full sequence it is capped by `(t − 1300)/1300`.
- **Weak signal:** if a cache exists and the network tasks are unfinished at 3.0 s, satisfy them from cache. Show "Signal: weak", continue, and keep refreshing in the background. The offline notice appears if those requests fail.
- **Stall:** with no cache and no progress for 6 s, the OSD shows "No signal" with **Retry** and **Continue** (enter with empty states). Each request times out at 12 s.

### 4.3 Sequences

**Full sequence.** Plays on the first launch of the day, after a version change, and on Settings → Replay intro.

| t (ms) | Event |
|---|---|
| 0–150 | black |
| 150–450 | dot (scale .004, brightness 8 via a `ColorFilter` matrix); `lightImpact` |
| 450–750 | line (1×.006, brightness 6) and a 2 px flash line |
| 750–1150 | the picture opens to 1×1; brightness 2.6 → 1 (`power`) |
| 1150 | OSD fades in (400 ms) |
| ≥1300 | ticks follow progress |
| 100% and ≥2600 | "Channel locked": a 260 ms burst with roll (−12% and 2° skew, 4 steps ×2); `lightImpact` |
| +240 | ident with the RGB split converging |
| +1140 | a clean 220 ms burst |
| +1360 | **push:** the bezel scales 1 → 2.4 over 700 ms (`tube`); the loader fades out over 500 ms starting at +150; Home's entrance starts at +150 |

On a fast network this totals about 4.5 s. After 100%, a tap anywhere skips straight to the push.

**Quick tune** (every other cold start, about 900 ms or as long as the data takes):
1. The bezel shows with the picture already lit and the OSD visible.
2. The ticks race to real progress (at least 450 ms).
3. "Channel locked" with a 160 ms burst.
4. The bezel pushes 1 → 1.6 over 290 ms with a fade.

**Resume:**
- under 10 minutes away: nothing;
- longer: a 180 ms static flick over the current screen while the stores refresh silently.

**Reduced motion:** the still bezel with the ident, a filling bar, then a 200 ms fade.

**Home entrance:**
- On Air comes from +24 px at scale .98 on `soft`.
- Sections rise 40 ms apart.
- The dock rises last, from +96 px on `glide`.

## 5. The fluid dock (`ui/dock/`)

**Geometry (390×844).**
- **Capsule:** 358×64, x 16, 12 above the 34 px inset (y 734–798), radius 32.
- **Fill:** `ink2` at 94%, under the app's single `BackdropFilter` (σ 16), with a 1 px `line` border.
- **Blur fallback:** `addTimingsCallback` watches raster time. Over 12 ms for 30 consecutive frames → an opaque `ink2` fill for the rest of the session.
- **Slots:** four fixed slots, 87.5 wide, centred at x 63.75, 151.25, 238.75 and 326.25 (y 766).
  - Each slot has a 24 px icon at +12 and an always-visible `caption` w600 label at +40: "Home", "Live", "Predict", "Profile".
- **Indicator:** a painted pill, 79.5×52, radius 26, solid in the tab accent. The icon and label on it are ink.

**Physics.**
- The pill's two edges are separate springs: the edge moving toward the target uses `dockLead`, the other `dockTrail`. The pill stretches, then catches up, with a 4–6 px overshoot.
- Height is `max(44, 52 − 0.25·(width − 79.5))`, so volume is roughly preserved.
- Colour is an OKLab lerp between the two accents by `(centreX − fromX)/(toX − fromX)`.
- All of this is paint-only in a `RepaintBoundary`.
- Icons morph from stroke to fill over 220 ms.
- Reduced motion: the pill jumps and crossfades in 150 ms.

**Compact mode (never fully hidden).**
- **Enter:** after 64 px of cumulative user scroll down on a page taller than the viewport. The dock morphs on `glide` to 264×52 (x 63); labels fade out over 120 ms. Slots become 66×52 and the pill 56×44.
- **Restore:** an upward scroll of 12 px or more, offset < 8, the end of the list, a tab change, or a route or sheet closing.
- **Wiring:** `TabScroll` feeds `DockController.compact` (a `ValueNotifier<bool>`).
- **Covering:** routes and sheets sit on the root navigator and cover the dock. No observers are needed.

**Gestures:**

| Gesture | Result |
|---|---|
| Tap | switch tab (`selectionClick`) |
| Re-tap the active tab | spring to the top (on Live, to "now"); `lightImpact` |
| Horizontal drag | scrub. The axis locks after 8 px; the pill follows 1:1, rubber-banded; `selectionClick` per boundary; on release it snaps to the slot nearest x + v·0.15 s |
| Long-press Live | the followed live match, else the first live match, else the Live tab |
| Long-press Profile | `PassPage`. Signed out, the gate with "Show your pass". |

**Badges:**
- **Live:**
  - With matches live: a rose 18 px count (caption w700 ink) that pops on `pop` when the count rises, plus a faint scanline scrolling inside the CRT glyph (2.4 s, ticker-gated).
  - With a followed match live: the icon becomes a mini score "21–18" in PlexMono 13 w600, with rolling digits.
- **Predict:**
  - A 2 px gold ring drains toward the soonest lock when it is under 60 minutes away.
  - A gold "+N" capsule shows unseen points and clears when Predict opens.
- **Profile:** signed in, the icon is the avatar (22 px, or initials) inside a 4-segment era ring: collected stamps at 100%, the rest at 25%. An unseen stamp's segment glows until Profile is opened.

**Accessibility.**
- Each slot is `Semantics(button, selected)`, labelled like "Live, tab 2 of 4, 3 matches on air", "Live, following Raiders 21, Bulls 18" or "Predict, 40 new points".
- The long-press shortcuts are `customSemanticsActions`.
- Scrubbing has a tap equivalent.

## 6. Screens and flows

### 6.1 Map and global rules

- **Tabs:** Home, Live, Predict, Profile.
- **Routes:** `MatchPage`, `LeaderboardPage`, `PassPage`, `PhotoViewer`.
- **Sheets:** `SignInSheet`, `PickSheet`, `SportSheet`, `SportPickerSheet`, `RegisterSheet`, `RegistrationSheet`, `RulesSheet`, `PointsHistorySheet`, `SettingsSheet`, `ContactSheet`.
- **No onboarding.** Features teach themselves inline: Predict's rules line, and a "Swipe or tap Next" hint on the channel bar until the first channel change.
- **Android back (`PopScope`):** sheet → route → Home tab → exit.
- **Layout:** insets are 47 at the top and 34 at the bottom. Each tab is a `CustomScrollView` with 128 px of bottom padding.
- **`OfflineNotice`:** a 358×48 `ink3` bar, radius 16, 8 above the dock. It reads "Offline · last updated 4 min ago" with a "Retry" button, and slides in on `glide`.
- **States everywhere:**
  - `NoSignalSkeleton` blocks in the final shapes while loading;
  - an inline "Couldn't load · Retry" row per section on error;
  - the cache plus the notice when offline;
  - `TuneRefresh` on every tab.

### 6.2 Home (clay), M1

1. **Top bar (y 47–103).**
   - Left: the URJA mark and "URJA" in Archivo 22.
   - Right: the avatar (36, gold ring) or a "Sign in" text button (48). Either goes to Profile.
2. **On Air (from y 111), 358×272 (232 on screens shorter than 700), radius 20.**
   - **Live:**
     - the graded `-lg` photo with a 3 px rose top line;
     - top-left, "Live" (rose `label`) and the elapsed "32′" (mono, rose) on an ink 60% capsule, the bell's twin;
     - "Kabaddi · Group round · Indoor court" in `bodyS`;
     - under it the scoreboard: one side per line, the name in `displayM` on the left and its score (Archivo 34) on the right edge, so long names get the whole line and both scores share a column.
   - **Two or more live:** a `PageView` with an 8 px peek, and under it the channel strip: one 36 px chip per live match ("Kabaddi 21–18", `ink2`; the one on the card `ink3` with paper text). It shows every live score at once, marks the pager's position, and a tap brings that match to the card.
   - **No-teams fixtures:** the stage name in `displayM`.
   - **Nothing live:** "Next on URJA": the photo, teams in `displayM`, "Starts in 01:58:12" (mono, clay), "Starts soon" under 5 minutes, and "Make your call" if the fixture is predictable.
   - **No fixtures at all:** the era photos crossfade (6 s each) with "The URJA 2027 schedule appears here as soon as it's published."
   - **Tap:** `MatchPage`, with all live fixtures as the channel list.
3. **Your call (358×124, `ink2`).** The next open predictable fixture that the user hasn't picked.
   - Row 1: "Who wins?" (`title`) over "Football · Semifinal" (`bodyS`), with "Locks in 01:58:12" (mono, indigo) on the right. The question is the heading; the buttons are its answers.
   - Row 2: two team buttons, 171×56, `ink3`, `displayS`.
   - **Tap a team:** it saves immediately. The strip grows to 176 on `sheet` to show the margin chips 1 2 3 4+ (76×48), plus "Falcons to win · Saved" with "Undo" (5 s), then "Clear pick".
   - **Signed out:** the team shows pending (indigo at 30%) and the gate opens.
   - Hidden when nothing is open.
4. **Up next.** Title plus "Full schedule" (it goes to Live at now), then the next three `FixtureRow`s in schedule order (only the fixture on the Next-on-URJA card is skipped), with a quiet day label ("Today", "Tomorrow") whenever they span more than one day.
5. **Sports.** 11 tiles, 124×168: photo or typographic cover, the name in `displayS`, and an era band cycling clay → indigo → blue → gold. Tap opens `SportSheet`.
6. **URJA '26.** A 160-tall strip of `-sm` photos at their natural aspect. Tap opens `PhotoViewer` (swipe between photos, drag down to close).

### 6.3 Live (blue), M2

**Collapsing header.**
- "Live" in `displayXL`, with "Updated 0:12" (mono, muted) and a refresh button (48). This row slides away 1:1 with the first 64 px of scroll in either direction.
- A filter bar, 48 tall, pinned under the top inset: "All" plus the sports that have fixtures. The selected chip is paper text with a 2 px blue underline that slides on `glide`; the others are `muted`. The list fades into ink under it.
- A blue "Now" capsule widens into the end of the filter bar whenever now is out of view. It never sits over the list.

**List: `CustomScrollView(center: nowKey)`.**
- **Above the anchor** (it grows upward): earlier days and today's earlier results, in time order. They are never hidden behind a mode.
- **At the anchor:** "On air now". Each live fixture is a 358×128 `ink2` card (no photo) with:
  - a rose top line;
  - the teams in `displayS`;
  - the score in `scoreL`;
  - "Indoor court · 32′".

  With nothing live, the slot reads "Nothing on air right now" plus the next fixture's card.
- **Below:** upcoming fixtures, with sticky day headers ("Today", "Tomorrow", "Sat 14 Feb") in `displayS`.
- **Open and re-tap** both animate to offset 0, which is now.

**`FixtureRow`** (shared, from F; 72 tall).
- A 64-wide mono time column, the title in `displayS` (teams, or the stage) with the trailing element on its line, and under both the meta line "Sport · stage · venue" at the full row width (so the venue is never the part that truncates).
- A scheduled fixture past its start leads the meta with "Awaiting kick-off" and mutes its time.
- Countdowns everywhere use one format (`Fmt.countdown`): "01:58:12", "58:12" under an hour, "1d 03:49:05" from a day out.
- The trailing element by state:

  | State | Trailing |
  |---|---|
  | open and predictable | indigo "Pick" |
  | picked | "Your call: Falcons" |
  | live | score with a rose 3 px left bar |
  | final | score; winner name in paper, loser in `muted` |
  | cancelled | "Cancelled"; the title struck through and muted |

**Empty states:**
- an empty filter: "No kabaddi fixtures yet";
- nothing published: an `ink2` card, "Nothing scheduled yet", the Home empty line and "Check again";
- couldn't load: the same card with "Retry"; offline, the card has no button (the `OfflineNotice` owns Retry).

### 6.4 MatchPage, M2

`MatchPage(fixtureId, {channel})`. With two or more ids in the channel list, it is a horizontal `PageView` (axis lock 8 px).

1. **Frame (y 0–266).** The graded `-lg` photo (Hero), static.
   - Back: 48×48 at (8, 51), on an ink circle at 60%.
   - Follow toggle: 48 at the top-right.
   - If `streamUrl` is set, "Watch stream" (48) in the centre, opened in an external app via `url_launcher`.
2. **Channel bar (40, only with two or more live).**
   - Segments 16×3 (paper at 30%; the active one solid).
   - "Next" with a chevron; it wraps around.
   - The first-time hint "Swipe or tap Next".
3. **Score block.**
   - The names in `displayM` (two lines at most) at either side, with the score centred in `scoreXL` (Hero, odometer).
   - The status line:
     - "Live · 32′" (rose);
     - "Starts 18:30 · in 01:52:10" (mono);
     - "Starts soon";
     - "Awaiting kick-off" (scheduled, past `startsAt`);
     - "Final";
     - "Cancelled" (the block in muted).
   - Below: "Sport · stage · venue".
   - **No teams:** the stage in `displayL`, plus the sport, time and venue. No score.
4. **Timeline ("Score updates").** Rows 56 tall, newest first, each with:
   - a 3 px side-colour bar (muted for neutral events);
   - the label;
   - the delta "+1";
   - the running score in `scoreS`;
   - the time in mono.

   Empty: "Score updates appear here as they happen." Cancelled fixtures have no timeline. A scheduled fixture shows an `ink2` details card instead (When, Where, Sport, Stage) and "The live score and every score update appear here once it starts."
5. **Call bar.** Pinned above the inset, 88 tall, `ink2`, predictable fixtures only. It hosts `PickPanel(fixtureId, compact: true)`:

   | State | Content |
   |---|---|
   | open | "Make your call" plus two 48 px team buttons |
   | picked | "Your call: Falcons by 2 · Change" (opens `PickSheet`) |
   | locked | "· leading" (indigo) or "· trailing" (muted) |
   | scored | "+25 · winner and margin" (gold), or "No points this time" |

**Channel change.**
- Plays `StaticFlash` (180 ms, opacity 0 → .55 → 0), a 4% roll in 2 steps, and `selectionClick`.
- Semantics actions: "Next match" and "Previous match".

**Data.**
- The per-fixture notifier, updated by `/v1/live`.
- `GET /v1/fixtures/{id}/events?after=` on open, and whenever `lastEventId` changes.
- "Acquiring signal" skeleton for at most 400 ms.

**Taps.** Follow a live match: 1 (On Air), 2 from another tab, or a 1-gesture long-press on Live.

### 6.5 Predict (indigo), M3

1. **Header.** "Predict" in `displayXL`, with the gold `Odometer` total (`scoreM`, "pts") on the right. Tap opens `PointsHistorySheet`.
2. **Rules line** (`bodyS` muted): "Winner +10 · Exact margin +15 · Picks lock at kick-off", with a "How scoring works" button that opens `RulesSheet`.
3. **Open: `FaceOffCard` pager** (viewportFraction .9; 342×424, shrinking to 324 when the space above the dock is shorter: the surface gives way, the controls keep their size; Semantics "Card 1 of 5").

   | Part | Height | Content |
   |---|---|---|
   | Meta | 56 | "Football · Semifinal"; "Locks in 01:58:12" (mono, indigo) or "Starts soon" |
   | Halves | 220 | two 171×220 buttons, home left and away right |
   | Slip | 104 | `print` paper with 9 px side notches; "By how much?" (`label`, `printInk`); chips 1 2 3 4+ (72×56, `scoreS`; selected: `printInk` fill) |
   | Footer | 44 | "Sending…" (after 300 ms), "Saved" ✓icon, "Undo" (5 s), "Clear pick", or "Locked" |

   - **Half surface:** every sport plays on its own top-down field, to real proportions, mirrored about the halfway line, in chalk markings under a floodlight gradient and vignette (`surfaces.dart`):
     - football, cricket, hockey: turf (24 px mowing stripes; hockey is flat astro). Football has boxes and the centre circle; cricket the pitch strip, creases, 30-yard circle and rope; hockey the 23 m lines and shooting circles.
     - kabaddi: a limed earth court with the midline, baulk, bonus and lobby lines.
     - basketball: hardwood planks, clay-tinted keys and centre circle, three-point arcs.
     - volleyball, tennis, badminton, table tennis: their courts (or the table), with the net and posts on the halfway line.
     - chess: an 8×8 board; athletics: tartan lanes with the finish as the halfway line; shooting: a target in each half.
     - An unknown sport falls back to `ink2` with an indigo 10% radial and a `line` halfway line. Green appears only as grass.
     - A flooded (picked) half keeps its markings, drawn in ink at about 11%.
   - **Names** are solid paper `displayL`, two lines at most, autoscaling down to 28. "vs" sits in a 44 px ink disc, in `serif`.
   - **Interactions:**
     - Tap a half or a margin: it saves (there is no Save button).
     - Tap the selected margin again: clears it.
     - Undo: restores the previous server state (`PUT`, or `DELETE` if there was no pick).
     - Clear pick: `DELETE`.
4. **Locked rows (72).** The teams, "Your call: Raiders by 2", the live score, and "leading" (indigo), "trailing" (muted) or "Awaiting kick-off".
5. **Results rows.** The final score, the pick, and "+25" (gold `scoreS`) or "No points" (muted). Newly scored rows play the "+N" stamp once.
6. **Leaderboard row** (`ink2`, 72): "You're #14 of 31" with a chevron. It pushes `LeaderboardPage`.

**States:**
- **Signed out:** everything is browsable. Tapping a half sets it pending and opens the gate with "Sign in to lock in Falcons".
- **Empty:** "No matches are open for predictions yet." plus the next fixture.
- **409:** the shutter plays, the card moves to Locked, and a toast reads "Kick-off passed. Picks are closed."

**Taps:**
- Home → pick: 1, plus an optional margin.
- Tab → pick: 2–3.
- Signed out: 3 (team, Continue with Google, account), and the pick then saves automatically.

**`PickSheet`** (detent .6): a compact `FaceOffCard`. Opened from "Pick" on a row, Next on URJA, and the call bar.

**`LeaderboardPage`.**
- "Leaderboard" with "Updated 2 min ago" (mono).
- The top 3 rows are 88 tall, with the rank in `scoreL` (gold, paper, clay).
- Other rows are 64 tall: rank (mono), `displayName` (`body`), college (`bodyS` muted), points (`scoreS`).
- My row is `ink3` with a 3 px indigo bar, pinned above the inset when it is off screen. Signed out, the pinned row reads "Your name here · Sign in" and opens the gate.

**`RulesSheet`:** winner +10; exact margin +15; verified check-in +5; picks lock at kick-off by the server clock; a draw earns no winner points.

### 6.6 Profile (gold), M4

**Signed in:**
1. **Header.** "Profile" with a settings button (48).
2. **`PassCard`** (358×231, `print` with grain, radius 16).
   - **Front:**
     - a 56 px stub with "URJA 2027 PASS" rotated (Barlow 700 14, `printInk`);
     - the name (Barlow 800 30) and the college;
     - four 52 px dashed stamp slots labelled AADI, VIRASAT, UDAAN and VIJAY. Collected stamps are inked in the era colour, tilted −9°, 6°, −4° and 11°.
   - **Drag:** tilts the card in 3D (at most 10°); it springs back on `snap`.
   - **Tap:** flips it on Y (520 ms) to the back: the QR at 168, "Valid for 0:42" (mono), and a gold hairline countdown.
   - **Semantics:** "Your pass. 2 of 4 stamps. Double tap to show QR."
3. **"Show pass"** (gold primary, 56, full width) opens `PassPage`.
4. **Points.** The total (`scoreL`, gold), "+5 check-in · +10 winner · +15 margin", and "History".
5. **Record.** "7 of 11 picks right · best streak 3", from `me.predictions`.
6. **Registrations.** Rows 64 tall with a 3 px status bar and a word:

   | Status | Bar | Text |
   |---|---|---|
   | Interested | muted | muted |
   | Payment pending | gold | gold |
   | Confirmed | paper | paper |
   | Withdrawn | faint | muted |

   - Tapping a row opens `RegistrationSheet` (details, and Withdraw with confirm).
   - "Register for a sport" opens `SportPickerSheet`, then `SportSheet`.
7. **Account.** The masked email `a•••@thapar.edu`, and Settings.

**Signed out:**
- A blank pass ("Your name" in faint, dashed slots).
- Three lines: "Your pass gets you stamped at each era", "Make calls and earn points", "Register for sports".
- "Continue with Google" (56).
- The dev block, when enabled.

**`PassPage`** (full screen on `print`):
- the QR at 264 (`qr_flutter`, encoding `urja:pass:v1:<token>`), the name, the college and the stamps;
- "Refreshes in 0:24" (mono) with a gold hairline.

Behaviour:
- **Brightness** goes to max through `screen_brightness` (not on web) and is restored on exit.
- **The token** refreshes when less than 30 s of validity remains.
- **Polling:** `GET /v1/me/pass` every 10 s, so a volunteer's stamp lands live with the stamp moment.
- **Offline:** a cached token is shown while `expiresAt` is in the future, with "Offline · valid for 0:31". After that the page shows "Connect to show your pass", the line "Your pass refreshes every minute so it can't be copied. Turn on mobile data or Wi-Fi.", and Retry.

**Sheets:**
- **`SportSheet`:**
  - a 200 px photo header;
  - the name (`displayM`), blurb and venue;
  - the sport's `FixtureRow`s;
  - a sticky clay "Register" (56), or "Registered · Interested".
- **`RegisterSheet`:**
  - individual: "Register for Chess as Aarav Mehta?" with Confirm;
  - team: team name plus up to 20 members (name, optional email), then Confirm;
  - "both": a segmented choice first.
  - On success: the toast "Registered for Chess".
- **`PointsHistorySheet`:** "+25 · Strikers vs Royals · winner and margin · Yesterday 18:40".
- **`SettingsSheet`:**
  - Appearance (System / Light / Dark);
  - Motion (System / Reduced / Full);
  - Haptics;
  - Replay intro;
  - Contact organisers (`ContactSheet` → `POST /v1/messages`, prefilled);
  - Sign out (confirm);
  - the version.

**Taps:**
- pass: 2 (Profile → Show pass), or 1 long-press;
- register: 3 from Home (tile → Register → Confirm).

### 6.6.1 Leaderboard views, merch shop and college teams (added 2026-12-02)

- **Leaderboard** (`features/predict/leaderboard_page.dart`) has three views under one `USegmented` control
  (`ui/segmented.dart`):
  - **Fans:** people ranked by points earned. Redeeming in the shop never costs a place. An "Everyone / My college"
    chip pair appears when the account has a college.
  - **Colleges:** colleges ranked by their fans' points (`GET /v1/leaderboard/colleges`).
  - **Standings:** colleges ranked by final results between college teams (`GET /v1/standings`: win 3, draw 1), with
    sport chips. The columns are P W D L Pts.
- **Merch shop** (`features/profile/shop_page.dart`, `Routes.openShop`, opened from the Profile points card):
  - It works in points only. The words price, pay, buy, cart and checkout, and any currency, never appear (test:
    `shop_test.dart`).
  - The balance card shows the spendable balance and what was earned and redeemed.
  - A two-column grid of items in era colours. Each card shows one state: Redeem, N more to go, stamp card progress,
    Reserved (Cancel), Collected or All gone. Sample items carry a "Sample" badge.
  - Redeem asks once in a sheet, then reserves the item. It is collected at the merch desk when a volunteer scans the
    pass (`POST /v1/volunteer/handover`).
- **College teams:**
  - A team registration carries a college (a new field on the register sheet).
  - When organisers confirm the registration, it becomes a team. Organisers can also add teams directly.
  - Fixtures link to teams. The match page shows each side's college under its name.

### 6.7 Sign-in gate and dev sign-in, F

**`AuthGate.require(context, {required String reason, required Future<void> Function() action})`.**
- **Signed in:** runs the action.
- **Signed out:** stores the action in one pending slot and pushes `SignInSheet(reason)`.
  - **Success:** `refreshMe()`, pop the sheet, then run the action in place with its normal confirmation.
  - **Cancel:** clear the slot and revert the pending UI without a shake.

**`SignInSheet`** (detent .6):
- the title is the reason: "Sign in to lock in Falcons", "Sign in to show your pass" or "Sign in to register for Chess";
- the line "Your picks, points and pass are saved to your account.";
- "Continue with Google" (paper fill, 56).
- On web without the dev flag: "Sign-in works in the URJA app on Android and iOS."

**Dev block.** Shown when `const bool.fromEnvironment('URJA_DEV_LOGIN')` is true; otherwise it is const-guarded and compiled out. It appears in `SignInSheet` and on signed-out Profile:
- "Seeded fan": `dev@thapar.edu`, "Aarav Mehta";
- "New fan": `new+<n>@thapar.edu`;
- an email field with a Sign-in button.

All three call `POST /v1/auth/dev` and then follow the normal success path, including any pending action.

**QA URL params** (read once from `Uri.base`, dev flag only):

| Param | Effect |
|---|---|
| `intro=full\|quick\|none` | force the loader mode |
| `as=<email>` | dev sign-in before boot |
| `tab=home\|live\|predict\|profile` | initial tab |
| `open=match:<id>\|pick:<id>\|sport:<id>\|register:<id>\|pass\|leaderboard\|points\|settings\|signin\|rules` | push after boot |
| `net=offline\|slow\|hang\|empty` | `QaApi`: throw / +3 s / never complete / empty lists |
| `motion=reduced` | reduced motion |
| `insets=0` | turn off inset emulation |

QA builds emulate 47/34 insets through a `MediaQuery` override, so screenshots match this spec's coordinates.

## 7. Architecture

**Packages.** Add `url_launcher` (streams) and `screen_brightness` (the pass, guarded by `!kIsWeb`). Nothing else; in particular, no `device_info_plus`. Imports use `package:material_ui/material_ui.dart`.

```
lib/
  main.dart                     F  ensureInitialized → AppStore.create() → runApp
  app/app.dart shell.dart routes.dart boot.dart qa.dart                     F
      (UrjaApp + navigatorKey; Shell = Stack[IndexedStack, TopWash, OfflineNotice, Dock, TvLoader];
       Routes.* + UrjaPageRoute + UrjaSheetRoute + DragDismiss; BootController; QaApi)
  core/tokens.dart type.dart motion.dart haptics.dart theme.dart format.dart F
  data/api.dart models.dart cache.dart store.dart live_poller.dart picks.dart auth.dart auth_gate.dart clock.dart   F
  ui/pressable buttons odometer scorebug fixture_row countdown sport_photo skeleton tune_refresh offline_notice
     static_flash shake section_title empty_state toast sheet_scaffold tab_scroll urja_mark era_bars (.dart)  F
  ui/dock/{dock,dock_painter,dock_icons,dock_controller}.dart  ui/loader/{tv_loader,tv_painters,noise}.dart  F
  features/auth/sign_in_sheet.dart                                          F
  features/home/{home_page,on_air,your_call,up_next,sports_rail,gallery_strip,photo_viewer}.dart          M1
  features/live/{live_page,match_page,timeline,channel_bar,live_card}.dart                                M2
  features/predict/{predict_page,faceoff_card,pick_panel,pick_sheet,locked_rows,leaderboard_page,
                    rules_sheet,lock_shutter}.dart                                                        M3
  features/profile/{profile_page,pass_card,pass_page,stamp,points_history_sheet,registrations,sport_sheet,
                    sport_picker_sheet,register_sheet,registration_sheet,settings_sheet,contact_sheet}.dart M4
test/foundation_test.dart (F) home_test (M1) live_test (M2) predict_test (M3) profile_test (M4)
```

**Stubs.** F commits compiling stubs with the final constructors:

```
HomePage()
LivePage()
MatchPage(fixtureId, {channel})
PredictPage()
PickPanel(fixtureId, {compact})
PickSheet(fixtureId)
LeaderboardPage()
RulesSheet()
ProfilePage()
PassPage()
SportSheet(sportId)
SportPickerSheet()
RegisterSheet(sportId)
PointsHistorySheet()
SettingsSheet()
PhotoViewer(index)
HomePage.playEntrance()
```

After that, file ownership is exclusive. Any change to F's files goes through F.

**Navigation.** One root `Navigator`. The tabs live in an `IndexedStack`, and each owns a `ScrollController` via `TabScroll`, which registers scroll-to-top and scroll-to-now with `DockController`. `Routes.*` helpers: `openMatch`, `openPick`, `openSport`, `openRegister`, `openLeaderboard`, `openRules`, `openPointsHistory`, `openPass`, `openSettings`, `openPhoto`, `switchTab(tab, {toNow})`.

**State (no frameworks).** `AppScope.of(context)` is an `InheritedWidget` that never notifies and returns the `AppStore`. Widgets listen with `ValueListenableBuilder` / `ListenableBuilder`.

| Member | Type and notes |
|---|---|
| `session` | `ValueNotifier<SessionState>` |
| `sports` | `ValueNotifier<List<Sport>>` |
| `fixtures` | `ValueNotifier<List<Fixture>>`, sorted |
| `live(id)` | `ValueListenable<FixtureLive>` (status, scores, lastEventId, updatedAt). A poll rebuilds only the widgets for fixtures that changed. |
| `me` | `ValueNotifier<Me?>` |
| `net` | `ValueNotifier<NetState>` (online, lastSync, fromCache) |
| `liveCount` | `ValueNotifier<int>` |
| `followed` | `ValueNotifier<Set<String>>` (prefs) |
| `settings` | `ChangeNotifier` |
| `dock` | `DockController` |
| `picks` | `PickService` |
| `clock` | `now()` = device time + the offset from `serverNow` |
| other | `refreshAll()`, `refreshMe()`, `homeReady` |

**`PickService`.** Per fixture it keeps `desired`, `confirmed` and `inFlight`.
- **One request in flight.** On completion, if `desired` has changed, it sends the latest desired state. Team-then-margin therefore never races.
- **UI** shows `desired`, with "Sending…" after 300 ms.
- **Network error:** retry at 2, 4, 8, 16, then 30 s while in the foreground, until one of:
  - success → "Saved";
  - 409 → the lock plays, a toast shows, and `confirmed` takes the server state;
  - the local clock passes `startsAt` → roll back with a shake and the toast "Your pick didn't reach us before kick-off".
- **Other 4xx:** roll back with a shake.
- Nothing is persisted across launches. The server decides the lock.

**Data.**
- **`HttpApi`:** 12 s timeout; `If-None-Match` on `/v1/live`; throws `ApiException` / `OfflineException`.
- **Cache:** sports, fixtures and me are saved as JSON snapshots (`urja.cache.*` plus `savedAt`) after every success. The pass token is held in memory only.
- **`LivePoller`:**
  - Polls `/v1/live` every 10 s in the foreground while something is live or a fixture starts within 15 minutes; otherwise every 60 s.
  - Backs off 10, 20, 40, 60 s on errors.
  - Pauses on `paused` / `hidden`.
  - Updates the per-fixture notifiers.
  - Refetches `/v1/fixtures` on unknown ids or a status change.
  - Calls `refreshMe()` when a picked fixture turns final.
- **`/v1/me` refreshes:** at boot, on resume, after sign-in, and when Predict or Profile opens with data older than 30 s.
- **Prefs:** `lastSeenLedgerId` and `seenStamps` drive the badges.

**F components** (beyond those named above):

| Component | Behaviour |
|---|---|
| `Pressable` | scale, haptic, `Semantics(button)`, at least 48 |
| `UButton.primary` / `.secondary` / `.text` | 56 / 48 / 48 |
| `Odometer` | per-digit roll on `snap` |
| `Scorebug(fixtureId, size)` | the scorebug panel |
| `FixtureRow` | every state in 6.3 |
| `Countdown` | 1 Hz; the semantics label changes once a minute; "Starts soon" under 5 minutes |
| `SportPhoto(sportId, tile\|header)` | photo or typographic cover |
| `NoSignalSkeleton` | ink4 blocks with one light band sweeping every 1.6 s, ticker-gated |
| `Toast.show` | ink3, 48, above the dock, 3 s |
| `SheetScaffold`, `SectionTitle`, `EmptyState`, `Shake`, `StaticFlash`, `UrjaMark`, `EraBars` | as named |
| `Motion.of(context)` | reduced flag and `spring(name)` |

## 8. Backend (`apps/api/src/index.ts`, Zod; `npm run contract`; no deploy, no migrations)

**CORS:** add `If-None-Match` to `allowHeaders`; set `exposeHeaders: ['ETag']`.

**Changes:**
- **`Fixture`** gains `updatedAt`.
- **`GET /v1/fixtures`** gains `include=cancelled`, which adds cancelled fixtures. The default is unchanged.
- **`Prediction`** gains:
  - `outcome: 'pending'|'won'|'lost'`
  - `earned: {winner: int, margin: int}`
  - `scoredAt: string|null`
  - `updatedAt`
- **How the new fields are computed:**
  - `earned` sums the ledger rows where `ref = fixture_id` and `reason` is winner or margin;
  - `outcome` is `won` if scored and `earned.winner > 0`, `lost` if scored otherwise, and `pending` if not scored;
  - `locked` = `locked_at IS NOT NULL OR status != 'scheduled' OR starts_at <= now`.
- **`PATCH /v1/admin/fixtures/{id}`:**
  - It takes an optional `label` (≤40).
  - On a score change it writes one event per changed side with `delta = new − old` and `label ?? 'Score update'`, replacing the old delta-0 row.

**New endpoints:**

```
GET /v1/live                                public
  200 { serverNow, liveCount, fixtures: [{ id, status, homeScore, awayScore, lastEventId: int|null, updatedAt }] }  // non-cancelled
  ETag W/"<count>-<max updated_at>-<max score_events.id>"; matching If-None-Match → 304; Cache-Control: no-cache
GET /v1/fixtures/{id}/events?after=&limit=  public (limit 1..100, default 100); 404 not_found
  200 { fixture, events: [{ id, side: 'home'|'away'|null, delta, label|null, at, homeScore, awayScore }] }  // newest first, id > after
  running score: SUM(CASE WHEN side='home' THEN delta ELSE 0 END) OVER (ORDER BY id), likewise away
POST /v1/admin/fixtures/{id}/events         organiser+
  body { side: 'home'|'away', delta: int −10..10 ≠ 0, label ≤40 }
  batch: insert event; side score = MAX(0, score + delta); updated_at = now
  200 { fixture, event }; 404; 409 not_live
GET /v1/me/pass                             bearer
  200 { token, expiresAt, serverNow, stamps: [{ era, at }] }
  payload = `${userId}.${exp}` (unix s, now + 60); sig = b64url(HMAC-SHA256(SESSION_SECRET + ':' + pass_secret, payload))
  token = b64url(payload) + '.' + sig;  QR = urja:pass:v1:<token>
POST /v1/volunteer/stamps                   volunteer+
  body { token, era }; constant-time verify, exp + 30 s grace → 400 invalid_pass / 410 pass_expired
  INSERT OR IGNORE stamp (by_user) + ledger (+5, 'checkin', ref 'stamp:<era>')   // the UNIQUE constraint makes it idempotent
  200 { stamped: boolean, holder: { displayName }, stamps: [era] }
GET /v1/me/points                           bearer
  200 { total, entries: [{ id, delta, reason, ref|null, refLabel|null, at }] }   // newest first
  refLabel: "Home vs Away" or the stage; "AADI stamp"
GET /v1/leaderboard?limit=                  public, optional bearer (1..100, default 50)
  200 { updatedAt, total, entries: [{ rank, displayName, college|null, points, isMe }], me: { rank|null, points } | null }
  SUM > 0 only; RANK() by points, ties broken by earliest last award; displayName "Aarav M."; never emails;
  max-age=30 when anonymous
DELETE /v1/predictions/{fixtureId}          bearer: 204 before lock; 409 locked after; 404 if no pick
DELETE /v1/registrations/{id}               bearer, owner only: 200 with status 'withdrawn'; 404 otherwise
```

**Dev seed (`seeds/dev.sql`, dev only).**

**Order:** D1 enforces foreign keys, so first delete the child rows (`score_events`, `predictions`, `points_ledger`, `stamps`, `registrations`) for `dev-*` / `lb-*` / `sample-*`, then the users, then upsert the fixtures. All times are relative to `strftime('now', …)`. Keep the existing sports and the four `sample-*` ids.

**Fixtures:**

| id | sport | teams / stage | start | status | score | predictable |
|---|---|---|---|---|---|---|
| sample-kabaddi | kabaddi | Raiders v Bulls | −30m | live | 21–18 | 0 |
| dev-fb-g4 | football | Wolves v Panthers | −40m | live | 1–0 | 1 |
| dev-bb-q1 | basketball | Hawks v Comets (stream `https://example.com/stream`) | −25m | live | 44–41 | 0 |
| dev-cr-sf1 | cricket | Strikers v Mavericks | +4m | scheduled | | 1 |
| sample-hockey | football | Falcons v Titans, Semifinal | +2h | scheduled | | 1 |
| dev-tt-qf1 | table-tennis | R. Gill v A. Sharma | +3h | scheduled | | 1 |
| sample-relay | athletics | 4 × 100 m relay (no teams) | +4h | scheduled | | 0 |
| dev-bb-sf1 | basketball | Hawks v Titans | +5h | scheduled | | 1 |
| dev-sh-f | shooting | 10 m air rifle final (no teams) | +6h | scheduled | | 0 |
| sample-chess | chess | Round 2 (no teams) | +20h | scheduled | | 0 |
| dev-vb-sf1 | volleyball | Spikers v Blockers | +26h | scheduled | | 1 |
| dev-kb-sf1 | kabaddi | Bulls v Panthers | +28h | scheduled | | 1 |
| dev-fb-f | football | Final: Falcons v Wolves | +50h | scheduled | | 1 |
| dev-bd-f1 | badminton | Smashers v Shuttlers | −3h | final | 2–0 | 1 |
| dev-vb-g2 | volleyball | Aces v Spikers | −5h | cancelled | | 0 |
| dev-cr-g1 | cricket | Strikers v Royals | −26h | final | 168–142 | 1 |
| dev-fb-g1 | football | Falcons v Wolves | −28h | final | 2–1 | 1 |
| dev-bb-g1 | basketball | Comets v Titans | −30h | final | 58–60 | 0 |
| dev-ath-100 | athletics | 100 m final (no teams) | −27h | final | | 0 |

**`score_events`.** Fixed ids from 1001. Per-side deltas must sum exactly to each score.
- Kabaddi:
  - home: First half +15, Raid point +2, Super raid +3, Raid point +1;
  - away: First half +14, Tackle point +1, Raid points +2, Bonus point +1.
- `dev-fb-g4`: Goal (home +1).
- `dev-bb-q1`: End of Q1 (22/20), then six baskets.
- Finals: 3–6 events each.

**Users:**
- `dev-user`: `google_sub 'dev:dev@thapar.edu'`, "Aarav Mehta", Thapar, `pass_secret 'dev-pass-secret'`.
- `lb-01` … `lb-30`: plausible names with `adjustment` ledger rows from 410 down to 5, so `dev-user` (60 points) ranks #14 of 31.

**`dev-user` data:**
- **Predictions:**
  - `dev-cr-g1`: home, 4+ (won, +10 +15);
  - `dev-fb-g1`: away (lost);
  - `dev-bd-f1`: home, 2 (won at −2h, which drives the "+N" badge);
  - `dev-fb-g4`: home, 1 (locked, leading);
  - `sample-hockey`: home, no margin (open).
- **Check-ins:** `stamp:aadi` +5 and `stamp:udaan` +5.
- **Stamps:** aadi and udaan.
- **Registrations:**
  - cricket, "Hostel J XI", 3 members, confirmed;
  - badminton, interested;
  - chess, `pending_payment`.

## 9. Work packages

**Build:**

```
flutter build web --release --no-web-resources-cdn --dart-define=URJA_API=http://127.0.0.1:8787 --dart-define=URJA_DEV_LOGIN=true -o /tmp/urja-app-<pkg>
```

**API:** in `apps/api`, run `npm run db:migrate:local && npm run db:seed:local && npm run dev`.

**Done means:**
- `flutter analyze` is clean;
- `flutter test` passes;
- `drive.mjs` prints no `[external-request]` and no `[pageerror]`;
- every screenshot has been looked at.

**Dock taps** are at y 766, x 64 / 151 / 239 / 326.

### F: Foundation (first, blocking)

**Checklist:**
1. `core/*`, the fonts (including the serif conversion), the gallery assets and the splash colours.
2. `data/*`, keeping the Google exchange from the current `auth.dart` and `api.dart`.
3. Every `ui/*` component.
4. The dock (§5).
5. The loader and boot (§4).
6. Shell and routes, `SignInSheet` with the dev block, the QA params, and the stubs.
7. All of §8, including the contract and the seed, with `npm run typecheck` clean.
8. Tests:
   - loader: OK, failing (Continue offered) and hanging ("No signal" by 6 s), using a fake API; with a cache it continues at 3 s;
   - `PickService`: coalescing, rollback on 500, and 409;
   - `AuthGate`: runs on success, clears on cancel;
   - dock: switching, compact mode, never offscreen;
   - email mask, `displayName` and day grouping.

**QA:**

| Capture | Params / steps |
|---|---|
| Full loader | `?intro=full` with burst `["loader",14,300]` |
| Quick tune | `?intro=quick` |
| No signal | `?intro=full&net=hang` at 7 s |
| Reduced loader | `?motion=reduced` |
| Each tab | tap each dock slot |
| Dock stretch | burst `["dock",6,60]` on Home → Predict |
| Compact and restore | 400 px down, then 20 px up |
| Sign-in | `?open=signin`, then "Seeded fan" → the avatar appears in the dock |
| Offline notice | `?net=offline` after a normal load |

`curl` checks: every new endpoint, a 304 on repeated `/v1/live`, and a repeat volunteer stamp returning `stamped: false`.

### M1: Home (§6.2)

**Checklist:** every state; the photo viewer; `playEntrance`; `home_test.dart` (the Your-call strip hides when nothing is open; On Air → Next → Empty).

**QA:**
- `?intro=none` signed out;
- `?as=dev@thapar.edu`;
- an On Air peek swipe;
- `?as=new@thapar.edu`: Your call, a team tap (burst), margins, Undo;
- the Next-on-URJA state (PATCH the live fixtures to final);
- `?net=empty`, `?net=slow` at 1 s (skeleton), `?net=offline`;
- the sports rail;
- the photo viewer's drag-dismiss (burst).

**Accept:**
- a 1-tap pick persists across a reload;
- no text under 12 px;
- all targets 48 or larger.

### M2: Live and Match (§6.3–6.4)

**Checklist:**
- the centre-anchored list, the day headers, the filter;
- the no-teams layout;
- the timeline with live append;
- the channel pager (flash, Next);
- Follow, which puts the score in the dock;
- drag-dismiss;
- `url_launcher`;
- `live_test.dart` (grouping, the now anchor, cancelled rows, and that a poll rebuilds only the changed fixture via a counting builder).

**QA:**

| Capture | Params / steps |
|---|---|
| Live at now | `?tab=live` |
| Earlier results | scroll up |
| Filters | kabaddi, then shooting (empty) |
| Match open from a card | burst `["open",6,80]` |
| Channel swipe | 340 → 50 at y 400, burst `["channel",6,40]` |
| Next button | tap |
| Follow, back | the dock shows "21–18" |
| Live update | `POST /v1/admin/fixtures/sample-kabaddi/events {side:'home',delta:2,label:'Raid points'}`; within 11 s the score rolls and a new row appears |
| Match states | `?open=match:` with `sample-relay`, `dev-cr-g1`, `dev-vb-g2`, `sample-hockey` |
| Drag-dismiss | burst |

### M3: Predictions and Leaderboard (§6.5)

**Checklist:**
- `FaceOffCard` (a surface per sport; turf only for field sports);
- `PickPanel` and `PickSheet`;
- locked and results rows;
- the shutter;
- the "+N" stamp and badge clearing;
- `LeaderboardPage` with the pinned row;
- `RulesSheet`;
- `predict_test.dart` (turf rule; a signed-out tap opens the gate with its reason; Undo with no prior pick sends a `DELETE`).

**QA:**
- signed out: tap a half, and the gate reads "Sign in to lock in Falcons"; Seeded fan → the pick saves;
- `?as=dev@thapar.edu`: the "+25" dock badge, then `tab=predict` with the stamp (burst);
- the pick fill (burst `["pick",6,60]`), margins and Undo;
- an indoor card (table tennis) and a turf card;
- the shutter: move `dev-cr-sf1`'s `starts_at` into the past with SQL, then tap → 409;
- locked and results rows;
- `?open=leaderboard`, signed in (#14 pinned) and signed out ("Your name here");
- `?net=offline`: "Sending…".

**Accept:**
- at most one request in flight per fixture;
- the server's final state equals the last tap;
- no rose on Predict except on live scores.

### M4: Profile, pass and sign-up (§6.6)

**Checklist:**
- `PassCard` (flip, tilt);
- `PassPage` (brightness, token refresh, 10 s poll, offline states);
- the stamp queue;
- points history;
- registrations and withdraw;
- the sport picker, `SportSheet`, `RegisterSheet` (individual, team, both);
- settings and contact;
- `profile_test.dart` (mask; a cached token only while valid; register validation).

**QA:**
- Profile signed out (dev block) and as the seeded fan;
- the pass flip (burst);
- `?open=pass`;
- a live stamp: `curl` a `virasat` stamp with the token from `/v1/me/pass`, then within 11 s burst `["stamp",8,90]`;
- `?net=offline&open=pass`;
- long-press Profile in the dock;
- register for chess (individual) and cricket (team, 2 members);
- withdraw;
- Settings: Reduced, then Replay intro;
- points history.

**Accept:**
- registering takes 3 taps from Home;
- no unmasked or uppercase email anywhere;
- brightness is restored.

## 10. Risks and budget

| Risk | Mitigation |
|---|---|
| Blur jank on mid-range Android | One `BackdropFilter` (the dock) with the frame-timing fallback. No blurred title bars. |
| Continuous animations | Only the loader, the Live glyph scanline, the skeleton band and the 1 Hz clocks run continuously. All are in a `RepaintBoundary` and ticker-gated. No Ken Burns. No pulsing. |
| Pick races and flicker | `PickService` serialises and coalesces per fixture. The server decides the lock. |
| Hero bugs | One root navigator. Heroes fly only between `PageRoute`s with uniform scale, never into sheets. |
| Gesture conflicts | Axis lock at 8 px. Horizontal zones inset 24 px from the edges. Sheets hand off to inner scroll only at offset 0. Every gesture has a tap equivalent and a Semantics action. |
| The pass at the gate | A cached token while valid. An honest "Connect" state. Brightness at max. |
| Clock skew | The `serverNow` offset. A 409 is authoritative. |
| External fetches on web | `--no-web-resources-cdn`, the glyph whitelist, and icons for arrows and ticks. |
| Serif conversion fails | DMSans italic. |
| Merge conflicts | F lands first with stubs. Ownership is disjoint. |
| Slow software-rendered QA | `intro=none`. Judge motion from bursts. |

**Budget** (profile mode, Snapdragon 6-series):
- **Frames:** 60 fps with UI under 8 ms and raster under 8 ms during the dock stretch, a channel swipe and the Match push.
- **Launch:**
  - first loader frame in under 500 ms;
  - full sequence about 4.5 s;
  - quick tune ≤1 s with a warm cache;
  - resume within 10 minutes: 0.
- **Images:** at most 2 `-lg` images decoded at a time; image cache 60 MB; RSS under 180 MB.
- **Network:** `/v1/live` returns a 304 of about 200 B every 10 s, and only while something is live or starting soon. Nothing runs in the background.
- **Size:** bundled photos under 5 MB; app growth under 7 MB.
