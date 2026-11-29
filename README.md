# URJA 2027

The sports festival of Thapar Institute of Engineering & Technology, Patiala: website, backend and native app.

| Path | What | Stack |
|---|---|---|
| `apps/web` | The website (urja.athrv.dev): 3D home, events, gallery, team, FAQs, contact, register | Vite, React, React Three Fiber, GSAP |
| `apps/api` | The backend: accounts, registrations, fixtures and live scores, predictions and points, stamps, contact | Cloudflare Workers, D1, Hono, Zod/OpenAPI |
| `apps/mobile` | The native app for Android and iOS | Flutter |
| `packages/contract` | `openapi.json`, generated from the API; the web and Flutter clients follow it | OpenAPI 3.1 |

## Run locally

```sh
# API on :8787 with a local database
cd apps/api && npm install && npm run db:migrate:local && npm run db:seed:local && npm run dev

# website on :5173
cd apps/web && npm install && npm run dev

# app (web build for development; Android needs the Android SDK, iOS needs macOS or CI)
cd apps/mobile && flutter pub get && flutter run -d chrome --dart-define=URJA_API=http://127.0.0.1:8787
```

In development, `POST /v1/auth/dev` signs in a test user without Google. It is disabled outside `ENVIRONMENT=development`.
The contract lives at `GET /v1/openapi.json`. Refresh `packages/contract/openapi.json` whenever routes change.

## Deploy

- Website: `cd apps/web && npm run deploy` (Cloudflare Worker `urja-2027`, custom domain urja.athrv.dev).
- API: staging and production environments are set up next; they need a D1 database, `SESSION_SECRET`, and Google OAuth
  client IDs.
