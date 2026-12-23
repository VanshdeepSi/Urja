# Daastan-e URJA ’27 · Website

**Live website** · [urja.vanshdeepsb.workers.dev](https://urja.vanshdeepsb.workers.dev/)

URJA is Thapar Institute’s annual sports festival in Patiala. Development and production both start in [redesign/entry.ts](redesign/entry.ts). The homepage loads [Home.tsx](redesign/Home.tsx) and the other pages load [Site.tsx](redesign/Site.tsx). They share components, data and styles in [src/](src).

## Festival features

- The homepage opens with five [WebGL2 particle scenes](redesign/README.md#the-five-particle-scenes). Use swipes, scrolling, arrow keys or the scene controls. Touch devices skip cursor distortion. Reduced motion and browsers without WebGL2 use still artwork.
- The homepage Match Desk and `/live` check for scores every 10 seconds. A scorecard link opens the fixture and its recent scoring events. The site can show built-in matches when the fixture feed is empty or unavailable.
- At `/predictions`, signed-in fans can save, change or clear a pick until kick-off. A correct winner earns 10 points. A correct margin with that winner earns another 15. Practice picks stay in the browser and award no points.
- Fan and college standings are at `/leaderboard`. The previous `/live#leaderboard` link redirects there.
- `/contact` includes contact information, the message form and searchable FAQs at `/contact#faq`. The previous `/faq` URL redirects there.
- `/goodies` shows merchandise, availability and each fan’s balance. Fans can reserve an item, cancel before collection and show a rotating QR pass to volunteers. Sample merchandise is preview-only in production. The API still enforces venue check-ins for items that require them.
- Organisers and admins can open `/admin` from their account. Under **New fixture**, add college teams or choose existing ones. Set times in IST.
- In the dashboard, select a fixture and save its YouTube watch, share or live URL under **Broadcast**. Enable embedding on YouTube. HTTPS HLS, MP4 and WebM also play inline. Other HTTPS links open externally.
- Set a match to **Live** to use the scoring buttons. Each click publishes immediately. **Final** settles predictions. Correcting a final score recalculates points.

## Develop

Use Node.js 24 and run the following commands in `apps/web`.

```sh
npm ci
npm run dev
```

Open [the development server](http://127.0.0.1:5173/). Start the [local API](../../README.md#local-api) on port 8787 for the fan and organiser test accounts at `/login`. Use local data for scoring and redemptions. These actions write to the API.

## Verify the production build

```sh
npm test
npm run build
npm run preview
```

Open [the preview](http://127.0.0.1:4173/). The build runs TypeScript checks, bundles the site into `dist/` and [generates the route files](scripts/postbuild.mjs). The preview uses the production API address and excludes development logins. See the [scroll benchmark](redesign/README.md#checking-scroll-performance) for repeatable browser measurements.

## Test on a phone

1. Connect the computer and phone to the same trusted Wi-Fi network.
2. In `apps/web`, run `npm run build`. Stop any previous preview with Ctrl+C, then run `npx vite preview --host 0.0.0.0 --port 4173 --strictPort`. Keep that terminal open.
3. Open the **Network** URL printed by Vite on the phone. Use the computer’s Wi-Fi address because `localhost` on the phone points to the phone itself.
4. Swipe vertically and horizontally through all five scenes. Rotate the phone and tap each scene control. Check that the particles stay sharp and do not bend towards a finger.

The preview is reachable by other devices on the network until you stop it with Ctrl+C. If the link times out, check whether the network isolates clients or the computer’s firewall blocks the preview. The [production API](../api/wrangler.jsonc) restricts browser origins, so a Wi-Fi preview may show sample scores.

## Deployment

The primary `urja` Worker builds from `main`. The command `npm run deploy` in this directory targets the separate `urja-2027` Worker at `urja.athrv.dev`. See [deployment targets and checks](../../README.md#deploy).

Photo credits and licences are listed in the site footer and [Goodies photography credits](GOODIES-CREDITS.md).
