# Daastan-e URJA ’27

**Live website** · [urja.vanshdeepsb.workers.dev](https://urja.vanshdeepsb.workers.dev/)

URJA is the annual sports festival of Thapar Institute of Engineering & Technology in Patiala. The 2027 edition takes place in February. Fans can follow live matches, predict winners, check standings and find venues on the campus map.

| Directory | Contents | Technology |
|---|---|---|
| [Website](apps/web/README.md) | Festival homepage, Live Hub, predictions, rankings, sports, gallery, Goodies and organiser dashboard | React, TypeScript, Vite, WebGL2, GSAP |
| [API](apps/api) | Accounts, team registrations, fixtures, scoring, points and venue check-ins | Cloudflare Workers, D1, Hono, Zod |
| [Mobile app](apps/mobile/README.md) | Android and iOS app with a separate web preview | Flutter |
| [API contract](packages/contract/openapi.json) | Generated schema shared by the website and mobile app | OpenAPI 3.1 |

## Homepage

Scroll or swipe through the opening sprint, Aadi (archery), Virasat (hockey), Udaan (cricket) and Vijay (javelin). The arrow keys and scene buttons also work. Each athlete uses 18,000–31,000 body particles, with separate layers for glow and trails. The renderer adjusts detail to frame timing and preserves native resolution at 1920 × 1080 on a 1× display across all four quality levels.

Cursor distortion runs only with a fine, hover-capable pointer on devices without touch support. Touchscreens keep native vertical scrolling and horizontal swipes. Reduced motion and browsers without WebGL2 use still artwork. See the [rendering guide and performance checks](apps/web/redesign/README.md#the-five-particle-scenes).

## Run locally

Use Node.js 24 and npm to match the website workflow. Start each service in a separate terminal from the repository root.

### Website

```sh
npm --prefix apps/web ci
npm --prefix apps/web run dev
```

Open [the website](http://127.0.0.1:5173/). The homepage and Live Hub can display built-in scorecards when the API is unavailable. Start the API for test accounts, scoring and saved predictions.

### Local API

```sh
npm --prefix apps/api ci
npm --prefix apps/api run db:migrate:local
npm --prefix apps/api run db:seed:local
npm --prefix apps/api run dev
```

The API runs on [port 8787](http://127.0.0.1:8787/v1/openapi.json). The seed command loads [sample fixtures](apps/api/seeds/dev.sql) into local D1. Test sign-in at `POST /v1/auth/dev` is available only in development. After changing routes, run `npm --prefix apps/api run contract` against the running API to refresh the OpenAPI file.

### Flutter app

With the Flutter SDK and Chrome installed, run the development app against the local API.

```sh
cd apps/mobile
flutter pub get
flutter run -d chrome --dart-define=URJA_API=http://127.0.0.1:8787 --dart-define=URJA_DEV_LOGIN=true
```

Native Android builds need the Android SDK. Native iOS builds need macOS and Xcode.

## Test the website

```sh
npm --prefix apps/web test
npm --prefix apps/web run build
npm --prefix apps/web run preview
```

Open [the production preview](http://127.0.0.1:4173/). The build type-checks the website, bundles [the festival entry](apps/web/redesign/entry.ts) into `apps/web/dist` and writes HTML files for direct links. See [testing on a phone](apps/web/README.md#test-on-a-phone) and [measuring scroll performance](apps/web/redesign/README.md#checking-scroll-performance).

## Festival data

Confirm a team registration with `PATCH /v1/admin/registrations/{id}` or create a team with `POST /v1/admin/teams`. Set `homeTeamId` and `awayTeamId` on the fixture so final scores count towards `GET /v1/standings`. The production seed marks every item in `goodies` except the wristband as a sample until organisers confirm the items, point costs and stock.

## Deploy

| Target | Deployment and verification |
|---|---|
| [Primary website](https://urja.vanshdeepsb.workers.dev/) · `urja` | Cloudflare Workers Builds tracks `main` using the [root configuration](wrangler.jsonc). Check **Workers Builds: urja** on the commit for the production version ID. |
| [urja.athrv.dev](https://urja.athrv.dev) · `urja-2027` | The [GitHub Actions workflow](.github/workflows/deploy-web.yml) tests and builds changes under `apps/web/` on `main`. It deploys this separate Worker when both `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` are set. If both are absent on a push, the job can succeed with a skip notice. |
| [Production API](https://api.urja.athrv.dev/v1/openapi.json) · `urja-api` | Run `npm --prefix apps/api run db:migrate:prod` for pending D1 migrations and `npm --prefix apps/api run deploy:prod` for the Worker. |
| [Flutter preview](https://app.urja.athrv.dev) · `urja-app-preview` | Build the Flutter web app with the preview flag and deploy the API’s `preview` environment. Visitors use demo sessions and sample data. |

To deploy `urja-2027` manually from an authenticated machine, run `npm --prefix apps/web run deploy`. The [web configuration](apps/web/wrangler.jsonc) selects that Worker.

The [API configuration](apps/api/wrangler.jsonc) sets `GOOGLE_CLIENT_IDS` under `env.production.vars`. Store `SESSION_SECRET` as a Cloudflare secret for each environment. Keep schema changes in [migrations](apps/api/migrations) and data in [seeds](apps/api/seeds). Production uses `urja-prod`. The Flutter preview uses its own `urja-app-preview` database seeded from `dev.sql`.

To publish the Flutter preview, start at the repository root.

```sh
cd apps/mobile
flutter build web --release --no-web-resources-cdn --dart-define=URJA_WEB_PREVIEW=true
cd ../api
npx wrangler deploy --env preview
```
