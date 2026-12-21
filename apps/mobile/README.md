# URJA 2027 mobile app

The Flutter app runs on Android and iOS. The [web preview](https://app.urja.athrv.dev) uses sample data and a separate demo account. See the [repository setup](../../README.md) for local development and preview builds.

- Native builds use Google sign-in. Set `URJA_DEV_LOGIN=true` only for local development with the development API.
- Live includes scorecards, external stream links and the fan and college points leaderboard. Fans with a college on their profile can also filter to their own college.
- Profile includes the rotating QR pass for check-ins and pickup, points, Goodies, and Contact & FAQs. Organisers and admins can open the web dashboard, which handles its own sign-in.
- The [Goodies photos](../web/GOODIES-CREDITS.md) are proposed designs. The app bundles the 480-pixel WebP files under `assets/goodies`. Sample items are preview-only in the production app.

Run `flutter analyze` and `flutter test` from this directory. Native builds require the Android SDK or macOS with Xcode.
