# URJA 2027 change manifest

The clean local branch `feat/hybrid-cinema-stage` was backed up at `a94eecd` as `backup-pre-athrv-pull`. The merge of [Athrv’s main branch at 6b6c2de](https://github.com/ATHRVAGGARAWAL/urja-2027/commit/6b6c2de5a8131bc60914148fa8ebb6e212baf043) produced `ca7fa09`.

Paths are relative to the repository root. M means modified, A added, D deleted and R renamed.

## Web implementation after the merge

30 modified files and six additions, plus this report. No app files removed.

```text
M	apps/web/public/_redirects
M	apps/web/public/llms.txt
M	apps/web/public/sitemap.xml
M	apps/web/scripts/postbuild.mjs
M	apps/web/src/chrome/Header.tsx
M	apps/web/src/chrome/SpotlightFinder.tsx
M	apps/web/src/chrome/routeTransition.ts
M	apps/web/src/chrome/theme.css
M	apps/web/src/core/content.ts
M	apps/web/src/sections/CampusArena.tsx
M	apps/web/src/sections/MatchDesk.tsx
M	apps/web/src/sections/Predictions.tsx
M	apps/web/src/sections/ScorecardBoard.tsx
M	apps/web/src/sections/scorecard.css
M	apps/web/src/sections/sections.css
M	apps/web/src/site/SiteFooter.tsx
M	apps/web/src/site/SiteHeader.tsx
M	apps/web/src/site/data.ts
M	apps/web/src/site/feed.ts
M	apps/web/src/site/fixtures.ts
M	apps/web/src/site/main.tsx
M	apps/web/src/site/pages/Goodies.tsx
M	apps/web/src/site/pages/Leaderboard.tsx
M	apps/web/src/site/pages/LiveHub.tsx
M	apps/web/src/site/pages/Login.tsx
M	apps/web/src/site/pages/Sports.tsx
M	apps/web/src/site/pages/live-hub.css
M	apps/web/src/site/pages/sports.css
M	apps/web/src/site/site.css
M	apps/web/vite.config.ts
A	apps/web/public/gallery/bench-press.webp
A	apps/web/public/gallery/shooting.jpg
A	apps/web/src/lib/healthSync.ts
A	apps/web/src/site/pages/Move.tsx
A	apps/web/src/site/pages/Standings.tsx
A	apps/web/src/site/pages/standings.css
A	URJA-CHANGES.md
```

The Shooting image is [Air-rifle-shooting.jpg by Wittkowsky](https://commons.wikimedia.org/wiki/File:Air-rifle-shooting.jpg), [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). The Powerlifting image is a 16:9 crop of the festival gallery video `vid-02.mp4` at 5.7 seconds.

## Git sync

The following 140 paths changed between the safety backup and the resolved merge. Some web files were also updated in the implementation above.

```text
M	README.md
M	apps/api/src/env.ts
M	apps/api/src/index.ts
M	apps/api/wrangler.jsonc
M	apps/mobile/README.md
M	apps/mobile/android/app/src/main/res/mipmap-hdpi/ic_launcher.png
M	apps/mobile/android/app/src/main/res/mipmap-mdpi/ic_launcher.png
M	apps/mobile/android/app/src/main/res/mipmap-xhdpi/ic_launcher.png
M	apps/mobile/android/app/src/main/res/mipmap-xxhdpi/ic_launcher.png
M	apps/mobile/android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png
D	apps/mobile/assets/brand/urja-logo-dark.png
D	apps/mobile/assets/brand/urja-logo.png
A	apps/mobile/assets/brand/urja27-crest-ink.png
A	apps/mobile/assets/brand/urja27-crest.webp
A	apps/mobile/assets/goodies/bottle.webp
A	apps/mobile/assets/goodies/cap.webp
A	apps/mobile/assets/goodies/stickers.webp
A	apps/mobile/assets/goodies/tee.webp
A	apps/mobile/assets/goodies/tote.webp
A	apps/mobile/assets/goodies/wristband.webp
M	apps/mobile/ios/Runner/Assets.xcassets/AppIcon.appiconset/Icon-App-1024x1024@1x.png
M	apps/mobile/ios/Runner/Assets.xcassets/AppIcon.appiconset/Icon-App-20x20@1x.png
M	apps/mobile/ios/Runner/Assets.xcassets/AppIcon.appiconset/Icon-App-20x20@2x.png
M	apps/mobile/ios/Runner/Assets.xcassets/AppIcon.appiconset/Icon-App-20x20@3x.png
M	apps/mobile/ios/Runner/Assets.xcassets/AppIcon.appiconset/Icon-App-29x29@1x.png
M	apps/mobile/ios/Runner/Assets.xcassets/AppIcon.appiconset/Icon-App-29x29@2x.png
M	apps/mobile/ios/Runner/Assets.xcassets/AppIcon.appiconset/Icon-App-29x29@3x.png
M	apps/mobile/ios/Runner/Assets.xcassets/AppIcon.appiconset/Icon-App-40x40@1x.png
M	apps/mobile/ios/Runner/Assets.xcassets/AppIcon.appiconset/Icon-App-40x40@2x.png
M	apps/mobile/ios/Runner/Assets.xcassets/AppIcon.appiconset/Icon-App-40x40@3x.png
M	apps/mobile/ios/Runner/Assets.xcassets/AppIcon.appiconset/Icon-App-60x60@2x.png
M	apps/mobile/ios/Runner/Assets.xcassets/AppIcon.appiconset/Icon-App-60x60@3x.png
M	apps/mobile/ios/Runner/Assets.xcassets/AppIcon.appiconset/Icon-App-76x76@1x.png
M	apps/mobile/ios/Runner/Assets.xcassets/AppIcon.appiconset/Icon-App-76x76@2x.png
M	apps/mobile/ios/Runner/Assets.xcassets/AppIcon.appiconset/Icon-App-83.5x83.5@2x.png
M	apps/mobile/lib/app/app.dart
M	apps/mobile/lib/app/boot.dart
M	apps/mobile/lib/app/qa.dart
M	apps/mobile/lib/app/routes.dart
M	apps/mobile/lib/app/shell.dart
A	apps/mobile/lib/app/site_links.dart
M	apps/mobile/lib/data/api.dart
D	apps/mobile/lib/data/auth_gate.dart
M	apps/mobile/lib/data/models.dart
M	apps/mobile/lib/data/picks.dart
M	apps/mobile/lib/data/store.dart
R056	apps/mobile/lib/features/auth/sign_in_sheet.dart	apps/mobile/lib/features/auth/sign_in_page.dart
M	apps/mobile/lib/features/home/home_page.dart
M	apps/mobile/lib/features/home/your_call.dart
M	apps/mobile/lib/features/live/live_page.dart
M	apps/mobile/lib/features/predict/faceoff_card.dart
M	apps/mobile/lib/features/predict/leaderboard_page.dart
M	apps/mobile/lib/features/predict/predict_page.dart
M	apps/mobile/lib/features/predict/rules_sheet.dart
M	apps/mobile/lib/features/profile/contact_sheet.dart
M	apps/mobile/lib/features/profile/pass_card.dart
M	apps/mobile/lib/features/profile/pass_page.dart
M	apps/mobile/lib/features/profile/points_history_sheet.dart
M	apps/mobile/lib/features/profile/profile_page.dart
M	apps/mobile/lib/features/profile/settings_sheet.dart
M	apps/mobile/lib/features/profile/shop_page.dart
M	apps/mobile/lib/features/profile/sport_sheet.dart
D	apps/mobile/lib/features/profile/stamp.dart
M	apps/mobile/lib/main.dart
M	apps/mobile/lib/ui/brand.dart
M	apps/mobile/lib/ui/dock/dock_icons.dart
M	apps/mobile/lib/ui/loader/tv_painters.dart
M	apps/mobile/lib/ui/odometer.dart
M	apps/mobile/lib/ui/scorebug.dart
M	apps/mobile/lib/ui/urja_mark.dart
M	apps/mobile/pubspec.yaml
M	apps/mobile/test/fake_api.dart
M	apps/mobile/test/foundation_test.dart
M	apps/mobile/test/home_test.dart
M	apps/mobile/test/layout_test.dart
M	apps/mobile/test/predict_test.dart
M	apps/mobile/test/profile_test.dart
M	apps/mobile/test/shop_test.dart
M	apps/mobile/web/favicon.png
M	apps/mobile/web/icons/Icon-192.png
M	apps/mobile/web/icons/Icon-512.png
M	apps/mobile/web/icons/Icon-maskable-192.png
M	apps/mobile/web/icons/Icon-maskable-512.png
M	apps/mobile/web/index.html
A	apps/web/GOODIES-CREDITS.md
M	apps/web/README.md
M	apps/web/package-lock.json
M	apps/web/package.json
M	apps/web/public/_redirects
A	apps/web/public/images/goodies/bottle-1100.webp
A	apps/web/public/images/goodies/bottle-480.webp
A	apps/web/public/images/goodies/cap-1100.webp
A	apps/web/public/images/goodies/cap-480.webp
A	apps/web/public/images/goodies/stickers-1100.webp
A	apps/web/public/images/goodies/stickers-480.webp
A	apps/web/public/images/goodies/tee-1100.webp
A	apps/web/public/images/goodies/tee-480.webp
A	apps/web/public/images/goodies/tote-1100.webp
A	apps/web/public/images/goodies/tote-480.webp
A	apps/web/public/images/goodies/wristband-1100.webp
A	apps/web/public/images/goodies/wristband-480.webp
M	apps/web/public/llms.txt
M	apps/web/public/sitemap.xml
M	apps/web/scripts/postbuild.mjs
M	apps/web/src/App.tsx
M	apps/web/src/chrome/Header.tsx
M	apps/web/src/chrome/SpotlightFinder.tsx
M	apps/web/src/chrome/header.css
M	apps/web/src/chrome/routeTransition.ts
M	apps/web/src/core/content.ts
M	apps/web/src/sections/Footer.tsx
A	apps/web/src/sections/Goodies.tsx
M	apps/web/src/sections/Predictions.tsx
M	apps/web/src/sections/index.ts
M	apps/web/src/sections/sections.css
A	apps/web/src/site/GoodieArt.tsx
M	apps/web/src/site/SiteFooter.tsx
M	apps/web/src/site/SiteHeader.tsx
M	apps/web/src/site/auth.ts
M	apps/web/src/site/data.ts
A	apps/web/src/site/feed.ts
A	apps/web/src/site/fixtures.ts
M	apps/web/src/site/main.tsx
A	apps/web/src/site/pages/Admin.tsx
M	apps/web/src/site/pages/Contact.tsx
M	apps/web/src/site/pages/Faq.tsx
A	apps/web/src/site/pages/Goodies.tsx
A	apps/web/src/site/pages/Leaderboard.tsx
M	apps/web/src/site/pages/LiveHub.tsx
M	apps/web/src/site/pages/Login.tsx
M	apps/web/src/site/pages/MatchStream.tsx
M	apps/web/src/site/pages/Privacy.tsx
M	apps/web/src/site/pages/contact.css
M	apps/web/src/site/pages/faq.css
A	apps/web/src/site/pages/festival.css
M	apps/web/src/site/pages/live-hub.css
M	apps/web/src/site/site.css
A	apps/web/src/site/streams.ts
A	apps/web/tests/streams.test.ts
M	apps/web/vite.config.ts
```
