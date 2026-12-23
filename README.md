# URJA 2027

The sports festival of Thapar Institute of Engineering & Technology, Patiala: website, backend and native app.

| Path | What | Stack |
|---|---|---|
| `apps/web` | The website (urja.athrv.dev): 3D home, Live Hub, sports, gallery, FAQs, contact, login | Vite, React, React Three Fiber, GSAP |
| `apps/api` | The backend: accounts, registrations, fixtures and live scores, predictions and points, stamps, contact | Cloudflare Workers, D1, Hono, Zod/OpenAPI |
| `apps/mobile` | The native app for Android and iOS | Flutter |
| `packages/contract` | `openapi.json`, generated from the API; the web and Flutter clients follow it | OpenAPI 3.1 |

## Run locally

```sh
# API on :8787 with a local database
cd apps/api && npm install && npm run db:migrate:local && npm run db:seed:local && npm run dev   # sample fixtures: seeds/dev.sql

# website on :5173
cd apps/web && npm install && npm run dev

# app (web build for development; Android needs the Android SDK, iOS needs macOS or CI)
cd apps/mobile && flutter pub get && flutter run -d chrome --dart-define=URJA_API=http://127.0.0.1:8787 --dart-define=URJA_DEV_LOGIN=true
```

College teams come from confirmed team registrations (`PATCH /v1/admin/registrations/{id}` with `status: confirmed`) or from
`POST /v1/admin/teams`. Link them to fixtures with `homeTeamId` / `awayTeamId` (`POST`/`PATCH /v1/admin/fixtures`); the standings
(`GET /v1/standings`) follow the final results. The merch shop lives in the `goodies` table. Every item but the wristband is a
sample (`sample = 1`) until the organisers set the real items, point costs and stock.

In development, `POST /v1/auth/dev` signs in a test user without Google. It is disabled outside `ENVIRONMENT=development`.
The contract lives at `GET /v1/openapi.json`. Refresh `packages/contract/openapi.json` whenever routes change.

## Deploy

- Website builds use [the redesign](apps/web/redesign/README.md). Cloudflare Workers Builds deploys `urja` from the root `wrangler.jsonc` on `main`. Check **Workers Builds: urja** on the commit for the deployed version.
- The separate `urja-2027` Worker serves `urja.athrv.dev`. GitHub Actions also deploys it on web changes when both `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` are configured. For a manual deployment from an authenticated machine, run `cd apps/web && npm run deploy`.
- API: `cd apps/api && npm run deploy:prod`. This is Cloudflare Worker `urja-api` at https://api.urja.athrv.dev, with D1 database `urja-prod`.
  Schema changes go in `apps/api/migrations/` and are applied with `npm run db:migrate:prod`. Seed data lives in `apps/api/seeds/`, never in
  `migrations/`. `SESSION_SECRET` is a Cloudflare secret. `GOOGLE_CLIENT_IDS` is set under `env.production.vars` in `wrangler.jsonc`.
- For the app preview, build with `cd apps/mobile && flutter build web --release --no-web-resources-cdn --dart-define=URJA_WEB_PREVIEW=true`, then run
  `npx wrangler deploy --env preview` from `apps/api`. The Worker at https://app.urja.athrv.dev serves the Flutter build and its API from the same origin.
  It uses the `urja-app-preview` D1 database, seeded from `apps/api/seeds/dev.sql`, and its own `SESSION_SECRET`. Browser visitors open a demo session with sample data.
