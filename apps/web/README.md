# URJA 2027 · The Evolution of Indian Sports

Website for URJA, the annual sports festival of Thapar Institute of Engineering & Technology, Patiala. Development and production both use [the festival entry in redesign/](redesign/README.md).

## Festival features

- The homepage Match Desk and `/live` refresh scores every 10 seconds. A scorecard link opens the fixture and its recent scoring events.
- At `/predictions`, signed-in fans can save, change or clear a pick until kick-off. A correct winner earns 10 points. A correct margin with that winner earns another 15.
- Fan and college standings are at `/leaderboard`. The previous `/live#leaderboard` link redirects there.
- `/contact` includes contact information, the message form and searchable FAQs at `/contact#faq`. The previous `/faq` URL redirects there.
- `/goodies` shows merchandise, availability and each fan’s balance. Fans can reserve an item, cancel before collection and show a rotating QR pass to volunteers. Sample merchandise is preview-only in production. The API still enforces venue check-ins for items that require them.
- Organisers and admins can open `/admin` from their account. Under **New fixture**, add college teams or choose existing ones. Set times in IST.
- In the dashboard, select a fixture and save its YouTube watch, share or live URL under **Broadcast**. Enable embedding on YouTube. HTTPS HLS, MP4 and WebM also play inline. Other HTTPS links open externally.
- Set a match to **Live** to use the scoring buttons. Each click publishes immediately. **Final** settles predictions. Correcting a final score recalculates points.

## Develop

```sh
npm install
npm run dev        # http://127.0.0.1:5173
npm test           # node tests
npm run build      # typecheck + production build into dist/
npm run deploy     # build + deploy to Cloudflare (urja.athrv.dev)
```

Run the local API on port 8787 using the [repository setup](../../README.md#run-locally).
The development login page offers fan and organiser test accounts. These controls are excluded from production builds.
Use a disposable local database when testing scoring and redemptions because these actions write to the API.

Photo credits and licences are listed in the site footer and [Goodies photography credits](GOODIES-CREDITS.md).
