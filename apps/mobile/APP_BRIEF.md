# URJA 2027 app: redesign brief

## The ask

The user's words: "I don't like it at all. Let's make it cooler. Add the TV skeleton to load. Don't add the hero page. Make it a cool, nice app. Make 4 pages: home, live events, profile, predictions. The rest you decide. Make a nice fluid dock. I need good animations and proper flows. It should feel really easy to use. I should have no complaints. It should be better than the website."

URJA is the annual sports festival of Thapar Institute of Engineering & Technology, Patiala. URJA 2027's theme is **The Evolution of Indian Sports**, told in four eras:

| Era | Meaning | Colour |
|---|---|---|
| AADI | Era of Kings | clay `#D9733B` |
| VIRASAT | The Legacy | indigo `#7C7FE6` |
| UDAAN | The Transformation | stadium blue `#5B9BF2` |
| VIJAY | The Future | gold `#E3AC4F` |

There is also a rose, `#D9536A`, used for "live".

The website, https://urja.athrv.dev, has the established brand. The app must feel like its sibling, but better as an app: native-fast, thumb-first and fluid.

## What the user has rejected and asked for

Follow all of these.

- **No neon.** No lime and no green UI accents. Natural grass green is allowed only for a pitch or turf surface.
- **No single monotone accent.** Use the multi-colour era palette deliberately, for example per tab or per section.
- **No "AI slop".** That means:
  - generic SaaS cards;
  - tiny mono uppercase "eyebrow" kicker labels everywhere;
  - dot-status pills;
  - repeated "DEMO" badges.

  The look should be premium, editorial and confident.
- **Loading screen.** The user loved the website's old-TV opening and wants it as the app's loading screen. Sequence:
  1. A CRT bezel and curved glass.
  2. A dot, then a line, then the picture power-on.
  3. A tuning bar that fills with **real** loading progress.
  4. "Channel locked", then the URJA ident with an RGB split.
  5. A static burst.
  6. The camera pushes through the glass.

  The website's implementation is in `apps/web/index.html`; search for "TV loader". In the app it hands off to **Home**. There is **no 3D hero page** in the app.
- **Contact details stay masked.** Emails are never shown in caps.
- **Never invent facts.** No URJA 2027 dates, fees, prizes, sponsors or venues beyond the data the API returns.

## Pages

The user's four, plus what we decide.

1. **Home**
2. **Live events**: live scores plus the full schedule.
3. **Predictions**
4. **Profile**: the pass and stamp card, points, registrations, sign-in.

Use details, sheets and onboarding wherever they make flows better.

## Stack and toolchain

- **Flutter 3.50.1**
  - The SDK is `$HOME/.cache/urja-sdk/flutter/bin`. Run `export PATH="$HOME/.cache/urja-sdk/flutter/bin:$PATH"` first.
  - The app lives in `/home/athrv/urja/home/apps/mobile`.
  - Imports use `package:material_ui/material_ui.dart`. `package:flutter/widgets.dart`, `animation`, `physics`, `gestures` and `rendering` are available too.
- **Packages present:** `http`, `shared_preferences`, `qr_flutter`, `google_sign_in`.
  - You may add well-maintained packages if clearly justified. Prefer the Flutter SDK's own animation, physics and CustomPainter.
  - Fragment shaders through `FragmentProgram` are available on mobile and CanvasKit web.
- **Fonts** are in `assets/fonts`:
  - **Barlow** (Barlow Condensed 700/800): display.
  - **Archivo** (Archivo Black): the wordmark.
  - **DMSans**: body.
  - **PlexMono**: numbers and timecode only.
- **Photos:** `assets/photos/{aadi,virasat,udaan,vijay}-sd.webp`. Last year's fest photos are in `/home/athrv/urja/home/apps/web/public/gallery/urja26-NN-{sm,lg}.webp`; `gallery.json` lists them. Copy what you use into `assets/`.
- **Current app:** `lib/main.dart`, `lib/api.dart`, `lib/auth.dart` and `lib/theme.dart`. It is being replaced, but keep the API and auth logic: Google sign-in on iOS and Android, an ID token for the web client, exchanged for our session.

## API

The API lives in `/home/athrv/urja/home/apps/api`: a Cloudflare Worker with D1, Hono and zod-openapi.

- The contract is `packages/contract/openapi.json`. `GET /v1/openapi.json` serves it live.
- A local dev API runs at **http://127.0.0.1:8787** with sample data from `apps/api/seeds/dev.sql`. It accepts CORS from any `http://127.0.0.1:<port>`.
- `POST /v1/auth/dev` with `{"email","name","role"?}` signs in a test user **in development only**.

**Existing endpoints:**

| Endpoint | Auth |
|---|---|
| `GET /v1/sports` | none |
| `GET /v1/fixtures?status=` | none |
| `GET /v1/fixtures/{id}` | none |
| `POST /v1/messages` | none |
| `POST /v1/auth/google` | none |
| `GET /v1/me`: user, points, stamps, registrations, predictions | bearer |
| `POST /v1/registrations` | bearer |
| `PUT /v1/predictions/{fixtureId}` with `{winner: home\|away, margin: 1\|2\|3\|4+\|null}`. It returns 409 `locked` once the match has started. | bearer |
| `PATCH /v1/admin/fixtures/{id}` | organiser+ |

**Points:** a correct winner earns +10 and the margin +15, awarded once when an organiser marks the result final. A verified check-in is +5.

**The tables already support:**

- `score_events`, the live timeline;
- `points_ledger`;
- `stamps` for the four eras;
- `goodies` and `redemptions`;
- `pass_secret` per user, for a signed QR pass.

Endpoints still missing for these pages may be added: a leaderboard, the fixture timeline, a signed pass token and points history. Add them to `apps/api/src/index.ts` with Zod schemas, then refresh `packages/contract/openapi.json`. **Do not deploy anything to production.** The lead deploys after review.

## QA harness (Flutter web build at phone size)

**Build** with a private output directory and port:

```
flutter build web --release --dart-define=URJA_API=http://127.0.0.1:8787 --dart-define=URJA_DEV_LOGIN=true -o /tmp/urja-app-<you>
```

`URJA_DEV_LOGIN` should expose a development-only sign-in, because Google sign-in does not run on web here.

**Serve:**

```
python3 -m http.server <port> --bind 127.0.0.1 --directory /tmp/urja-app-<you>
```

Run it in the background and kill it when you are done.

**Drive** real touch input and take screenshots:

```
node /home/athrv/urja/home/apps/web/scripts/drive.mjs '<json steps>' --mobile --url http://127.0.0.1:<port>/ --out /tmp/<dir> --prefix <name>
```

- The viewport is 390×844 at DPR 2, with touch.
- Steps include `{"wait":ms}`, `{"shot":"name"}`, `{"tap":[x,y]}`, `{"swipe":[x1,y1,x2,y2],"ms":250}`, `{"burst":["name",6,120]}` and `{"eval":"js"}`. Coordinates are CSS pixels.
- Headless Chrome uses software rendering, so animations run slowly. Judge motion from bursts, not speed. Flutter web takes a few seconds to boot.
- **Look at every screenshot** with the Read tool.

**Before you finish,** `flutter analyze` must report no issues and `flutter test` must pass.
