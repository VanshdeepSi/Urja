// Foundation tests: the loader and boot, sign-in, PickService, the dock, and formatting.
import 'dart:async';
import 'dart:convert';
import 'dart:math' as math;
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:urja/app/app.dart';
import 'package:urja/app/boot.dart';
import 'package:urja/app/qa.dart';
import 'package:urja/app/routes.dart';
import 'package:urja/ui/sheet_scaffold.dart';
import 'package:urja/core/format.dart';
import 'package:urja/core/keys.dart';
import 'package:urja/core/tokens.dart';
import 'package:urja/data/api.dart';
import 'package:urja/data/cache.dart';
import 'package:urja/data/models.dart';
import 'package:urja/data/picks.dart';
import 'package:urja/data/store.dart';
import 'package:urja/ui/dock/dock.dart';
import 'package:urja/ui/loader/tv_loader.dart';
import 'fake_api.dart';

Future<AppStore> makeStore(FakeApi api, {Map<String, Object> prefs = const {}}) async {
  SharedPreferences.setMockInitialValues(prefs);
  return AppStore.create(api: api);
}

Future<void> pumpFor(WidgetTester tester, Duration total, {Duration step = const Duration(milliseconds: 100)}) async {
  var t = Duration.zero;
  while (t < total) {
    await tester.pump(step);
    t += step;
  }
}

Future<void> tearDownApp(WidgetTester tester, AppStore store) async {
  await tester.pumpWidget(const SizedBox());
  store.dispose();
  await tester.pump(const Duration(seconds: 1));
}

Future<AppStore> launch(WidgetTester tester, FakeApi api, {IntroMode intro = IntroMode.quick, Map<String, Object> prefs = const {}, bool signedIn = true}) async {
  await tester.binding.setSurfaceSize(const Size(390, 844));
  tester.view.padding = const FakeViewPadding(top: 47 * 3, bottom: 34 * 3);
  tester.view.devicePixelRatio = 3;
  tester.view.physicalSize = const Size(390 * 3, 844 * 3);
  final store = await makeStore(api, prefs: prefs);
  if (signedIn) {
    final mode = api.mode;
    api.mode = FakeMode.ok;
    await tester.runAsync(() => store.signInDev('dev@thapar.edu'));
    api.mode = mode;
  }
  await tester.pumpWidget(UrjaApp(store: store, qa: QaParams(intro: intro)));
  return store;
}

String cachedFixtures() {
  final now = DateTime.now();
  final f = Fixture(id: 'cached-1', sportId: 'football', stage: 'Final', home: 'A', away: 'B', venue: 'Ground', startsAt: now.add(const Duration(hours: 1)),
      status: FxStatus.scheduled, homeScore: 0, awayScore: 0, predictable: false, updatedAt: now);
  return jsonEncode({'data': [f.toJson()], 'savedAt': now.toUtc().toIso8601String()});
}

class _ExpiredSessionApi extends FakeApi {
  @override
  Future<Me> me() async => throw ApiException(401, 'sign_in_required');
}

void main() {
  setUp(() => BootController.precacheEnabled = false);

  group('loader and boot', () {
    testWidgets('OK: real progress reaches 100% and the loader hands off to Home', (tester) async {
      final store = await launch(tester, FakeApi());
      await pumpFor(tester, const Duration(seconds: 4));
      expect(store.fixtures.value, isNotEmpty);
      expect(find.byType(TvLoader), findsNothing, reason: 'the loader is removed after the push');
      expect(store.dock.reveal.value, greaterThan(.9));
      await tearDownApp(tester, store);
    });

    testWidgets('failing (no cache): "No signal" offers Continue, which enters with empty states', (tester) async {
      final store = await launch(tester, FakeApi(mode: FakeMode.fail), intro: IntroMode.full);
      await pumpFor(tester, const Duration(seconds: 2));
      expect(find.descendant(of: find.byType(TvLoader), matching: find.text('Continue')), findsOneWidget);
      expect(find.descendant(of: find.byType(TvLoader), matching: find.text('Retry')), findsOneWidget);
      await tester.tap(find.text('Continue'));
      await pumpFor(tester, const Duration(seconds: 6));
      expect(find.byType(TvLoader), findsNothing);
      expect(store.publicLoad.value, Load.error);
      await tearDownApp(tester, store);
    });

    testWidgets('hanging (no cache): "No signal" by 6 s, not before', (tester) async {
      final store = await launch(tester, FakeApi(mode: FakeMode.hang), intro: IntroMode.full);
      await pumpFor(tester, const Duration(milliseconds: 5000));
      expect(find.text('Retry'), findsNothing);
      await pumpFor(tester, const Duration(milliseconds: 1500));
      expect(find.text('Retry'), findsOneWidget);
      await tester.tap(find.text('Continue'));
      await pumpFor(tester, const Duration(seconds: 6));
      await tearDownApp(tester, store);
    });

    testWidgets('hanging with a cache: continues from the cache at 3 s ("Signal: weak")', (tester) async {
      final store = await launch(tester, FakeApi(mode: FakeMode.hang), intro: IntroMode.quick, prefs: {PrefKeys.fixtures: cachedFixtures()});
      expect(store.fixtures.value.single.id, 'cached-1');
      await pumpFor(tester, const Duration(milliseconds: 2800));
      expect(find.byType(TvLoader), findsOneWidget, reason: 'still tuning before 3 s');
      await pumpFor(tester, const Duration(seconds: 3));
      expect(find.byType(TvLoader), findsNothing, reason: 'entered from the cache');
      await tearDownApp(tester, store);
    });

    testWidgets('weak signal sends one sports/fixtures pair: the 3 s fallback joins the first load, never repeats it', (tester) async {
      final store = await launch(tester, FakeApi(mode: FakeMode.hang), intro: IntroMode.quick, prefs: {PrefKeys.fixtures: cachedFixtures()});
      final api = store.api as FakeApi;
      await pumpFor(tester, const Duration(seconds: 7));
      expect(find.byType(TvLoader), findsNothing);
      expect(api.calls.where((c) => c == 'sports').length, 1);
      expect(api.calls.where((c) => c == 'fixtures').length, 1);
      // pull-to-refresh while that load is still out joins it too
      unawaited(store.refreshAll());
      await tester.pump();
      expect(api.calls.where((c) => c == 'fixtures').length, 1);
      await tearDownApp(tester, store);
    });
  });

  group('PickService', () {
    Future<AppStore> signedIn(WidgetTester tester, FakeApi api) async {
      final store = await makeStore(api);
      await store.loadPublic();
      await store.signInDev('dev@thapar.edu');
      return store;
    }

    testWidgets('coalesces: one request in flight, then the latest desired state', (tester) async {
      final api = FakeApi()..holdPicks = true;
      late AppStore store;
      await tester.runAsync(() async => store = await signedIn(tester, api));
      final picks = store.picks;
      picks.pick('open-1', Side.home);
      picks.pick('open-1', Side.away);
      await tester.pump();
      expect(api.calls.where((c) => c.startsWith('put:')).length, 1, reason: 'one request in flight');
      expect(picks.stateOf('open-1').desired, const Pick(Side.away), reason: 'the UI shows desired');
      api.held.removeAt(0).complete();
      await tester.pump();
      await tester.pump();
      expect(api.calls.where((c) => c.startsWith('put:')).toList(), ['put:open-1:home:null', 'put:open-1:away:null']);
      api.held.removeAt(0).complete();
      await tester.pump();
      await tester.pump();
      final s = picks.stateOf('open-1');
      expect(s.confirmed, const Pick(Side.away));
      expect(s.phase, PickPhase.saved);
      expect(api.serverPicks.single.winner, Side.away);
      await tester.pump(const Duration(seconds: 6));
      store.dispose();
    });

    testWidgets('rolls back with a shake on a 500', (tester) async {
      final api = FakeApi()..pickResults.add(ApiException(500, 'server_error'));
      late AppStore store;
      await tester.runAsync(() async => store = await signedIn(tester, api));
      store.picks.pick('open-1', Side.home);
      expect(store.picks.stateOf('open-1').desired?.side, Side.home);
      await tester.pump(const Duration(milliseconds: 50));
      final s = store.picks.stateOf('open-1');
      expect(s.desired, isNull);
      expect(s.shakes, 1);
      expect(s.inFlight, isFalse);
      await tester.pump(const Duration(seconds: 4));
      store.dispose();
    });

    testWidgets('a 409 locks the pick and keeps the server state', (tester) async {
      final api = FakeApi()..pickResults.add(ApiException(409, 'locked'));
      late AppStore store;
      await tester.runAsync(() async => store = await signedIn(tester, api));
      store.picks.pick('open-1', Side.away);
      await tester.pump(const Duration(milliseconds: 50));
      final s = store.picks.stateOf('open-1');
      expect(s.locked, isTrue);
      expect(s.locks, 1);
      expect(s.desired, isNull);
      expect(s.phase, PickPhase.locked);
      store.picks.pick('open-1', Side.home);
      await tester.pump(const Duration(milliseconds: 50));
      expect(api.calls.where((c) => c.startsWith('put:')).length, 1, reason: 'locked: no more requests');
      await tester.pump(const Duration(seconds: 4));
      store.dispose();
    });

    testWidgets('Undo with no prior pick sends a DELETE', (tester) async {
      final api = FakeApi();
      late AppStore store;
      await tester.runAsync(() async => store = await signedIn(tester, api));
      store.picks.pick('open-1', Side.home);
      await tester.pump(const Duration(milliseconds: 50));
      expect(store.picks.stateOf('open-1').canUndo, isTrue);
      store.picks.undo('open-1');
      await tester.pump(const Duration(milliseconds: 50));
      expect(api.calls.last, 'delete:open-1');
      expect(store.picks.stateOf('open-1').desired, isNull);
      await tester.pump(const Duration(seconds: 6));
      store.dispose();
    });
  });

  group('me and session races', () {
    Future<AppStore> signedIn(WidgetTester tester, FakeApi api) async {
      final store = await makeStore(api);
      await store.loadPublic();
      await store.signInDev('dev@thapar.edu');
      return store;
    }

    testWidgets('a /v1/me requested before a PUT, answering after it, never undoes the saved pick', (tester) async {
      final api = FakeApi();
      late AppStore store;
      await tester.runAsync(() async => store = await signedIn(tester, api));
      api.holdMe = true;
      final stale = store.refreshMe(); // snapshot taken now: no pick on the server yet
      await tester.pump();
      store.picks.pick('open-1', Side.home);
      await tester.pump(const Duration(milliseconds: 50)); // the PUT lands
      expect(store.picks.stateOf('open-1').phase, PickPhase.saved);
      expect(api.serverPicks.single.winner, Side.home);
      api.heldMe.removeAt(0).complete(); // the stale /v1/me arrives
      await tester.pump(const Duration(milliseconds: 50));
      await stale;
      final s = store.picks.stateOf('open-1');
      expect(s.desired, const Pick(Side.home), reason: 'the stale snapshot must not wipe the saved pick');
      expect(s.confirmed, const Pick(Side.home));
      expect(store.me.value!.predictionFor('open-1')?.winner, Side.home, reason: 'me keeps the local confirmation');
      // a fresh refresh (requested after the PUT) agrees and is adopted normally
      api.holdMe = false;
      await tester.runAsync(() => store.refreshMe());
      expect(store.picks.stateOf('open-1').desired, const Pick(Side.home));
      await tester.pump(const Duration(seconds: 6));
      store.dispose();
    });

    testWidgets('an older /v1/me overtaken by a newer one is dropped', (tester) async {
      final api = FakeApi();
      late AppStore store;
      await tester.runAsync(() async => store = await signedIn(tester, api));
      api.holdMe = true;
      final first = store.refreshMe();
      api.serverPicks = [const Prediction(fixtureId: 'open-1', winner: Side.away, locked: false)];
      final second = store.refreshMe();
      api.heldMe.removeAt(1).complete(); // the newer one lands first
      await tester.pump(const Duration(milliseconds: 20));
      api.heldMe.removeAt(0).complete();
      await tester.pump(const Duration(milliseconds: 20));
      await Future.wait([first, second]);
      expect(store.me.value!.predictionFor('open-1')?.winner, Side.away);
      expect(store.picks.stateOf('open-1').desired, const Pick(Side.away));
      store.dispose();
    });

    testWidgets('sign out → sign in → tap: the same pick notifier follows the new session', (tester) async {
      final api = FakeApi();
      late AppStore store;
      await tester.runAsync(() async => store = await signedIn(tester, api));
      final notifier = store.picks.state('open-1');
      store.picks.pick('open-1', Side.home);
      await tester.pump(const Duration(milliseconds: 50));
      expect(notifier.value.desired, const Pick(Side.home));
      await tester.runAsync(() => store.signOut());
      expect(notifier.value.desired, isNull, reason: 'signed out: blank, in place');
      expect(identical(store.picks.state('open-1'), notifier), isTrue);
      api.serverPicks = [];
      api.account = const User(id: 'u2', email: 'new@thapar.edu', name: 'New Fan', isThapar: true, role: 'fan');
      await tester.runAsync(() => store.signInDev('new@thapar.edu'));
      store.picks.pick('open-1', Side.away);
      await tester.pump(const Duration(milliseconds: 50));
      expect(notifier.value.desired, const Pick(Side.away), reason: 'a widget holding the old notifier sees the new pick');
      expect(notifier.value.phase, PickPhase.saved);
      await tester.pump(const Duration(seconds: 6));
      store.dispose();
    });

    testWidgets('a gated pick on a fixture that locked meanwhile clears its pending half; a server "open" lifts a local lock', (tester) async {
      final api = FakeApi();
      late AppStore store;
      await tester.runAsync(() async => store = await signedIn(tester, api));
      store.picks.setPending('open-1', Side.home);
      store.picks.markLocked('open-1');
      store.picks.pick('open-1', Side.home);
      await tester.pump(const Duration(milliseconds: 50));
      expect(store.picks.stateOf('open-1').pendingSide, isNull);
      expect(api.calls.where((c) => c.startsWith('put:')), isEmpty);
      // open-1 starts in 2 h; the server reports the pick open → the local-only lock lifts
      api.serverPicks = [const Prediction(fixtureId: 'open-1', winner: Side.away, locked: false)];
      await tester.runAsync(() => store.refreshMe());
      expect(store.picks.stateOf('open-1').locked, isFalse);
      expect(store.picks.stateOf('open-1').desired, const Pick(Side.away));
      await tester.pump(const Duration(seconds: 4));
      store.dispose();
    });

    testWidgets('"seen" badge state never leaks into the next account', (tester) async {
      final api = FakeApi()
        ..stamps = const [Era.aadi]
        ..pointsHistory = PointsHistory(total: 25, entries: [
          PointsEntry(id: 900, delta: 25, reason: 'winner', ref: 'x', at: DateTime.now().subtract(const Duration(days: 2))),
        ]);
      late AppStore store;
      await tester.runAsync(() async => store = await signedIn(tester, api));
      store.markPointsSeen();
      store.markStampsSeen();
      expect(store.cache.getInt(PrefKeys.lastSeenLedgerId), 900);
      await tester.runAsync(() => store.signOut());
      expect(store.cache.getInt(PrefKeys.lastSeenLedgerId), isNull);
      expect(store.cache.getList(PrefKeys.seenStamps), isNull);
      // another account: its own old stamps are its baseline (no glow); its ledger is judged on its own
      api
        ..account = const User(id: 'u2', email: 'new@thapar.edu', name: 'New Fan', isThapar: true, role: 'fan')
        ..stamps = const [Era.aadi, Era.udaan];
      await tester.runAsync(() => store.signInDev('new@thapar.edu'));
      expect(store.unseenStamps.value, isEmpty);
      expect(store.cache.getString(PrefKeys.badgeOwner), 'u2');
      store.dispose();
    });
  });

  group('LivePoller', () {
    testWidgets('a live fixture cancelled server-side leaves the air on the next poll', (tester) async {
      final api = _ListedLiveApi(listed: {'live-1', 'open-1'});
      await tester.runAsync(() async {
        final store = await makeStore(api);
        await store.loadPublic();
        await store.poller.pollNow();
        expect(store.liveCount.value, 1);
        expect(store.liveFixtures.map((f) => f.id), ['live-1']);
        // cancelled: /v1/live (non-cancelled only) stops listing it; /v1/fixtures?include=cancelled has it cancelled
        api
          ..listed = {'open-1'}
          ..fixtureList = [
            for (final f in api.fixtureList)
              f.id == 'live-1'
                  ? Fixture(id: f.id, sportId: f.sportId, stage: f.stage, home: f.home, away: f.away, venue: f.venue, startsAt: f.startsAt,
                      status: FxStatus.cancelled, homeScore: f.homeScore, awayScore: f.awayScore, predictable: f.predictable, updatedAt: DateTime.now())
                  : f,
          ];
        final before = api.calls.length;
        await store.poller.pollNow();
        expect(store.live('live-1').value.status, FxStatus.cancelled);
        expect(store.liveCount.value, 0);
        expect(store.liveFixtures, isEmpty);
        expect(store.fixture('live-1')!.isCancelled, isTrue);
        expect(api.calls.skip(before), contains('fixtures'), reason: 'the schedule is refetched');
        store.dispose();
      });
    });
  });

  group('LivePoller timing', () {
    testWidgets('sends the ETag, keeps state on a 304, backs off 10 → 20 s on errors, sleeps while paused', (tester) async {
      final api = _ScriptedLiveApi();
      final store = await makeStore(api);
      unawaited(store.loadPublic());
      await tester.pump(const Duration(milliseconds: 50));
      int polls() => api.etags.length;
      api.script.addAll(['snap', '304', 'offline', 'offline', 'snap', 'snap', 'snap']);
      store.poller.start();
      store.poller.start(); // idempotent: still one loop
      await tester.pump(const Duration(milliseconds: 10));
      expect(polls(), 1);
      expect(api.etags.first, isNull);
      // something is live: every 10 s, with the ETag from the last 200
      await tester.pump(const Duration(seconds: 10));
      expect(polls(), 2);
      expect(api.etags[1], 'e1');
      expect(api.calls.where((c) => c == 'fixtures').length, 1, reason: 'a 304 changes nothing, so nothing is refetched');
      expect(store.net.value.online, isTrue);
      // errors: offline at once, then 10 s, then 20 s between attempts
      await tester.pump(const Duration(seconds: 10));
      expect(polls(), 3);
      expect(store.net.value.online, isFalse);
      await tester.pump(const Duration(seconds: 10));
      expect(polls(), 4);
      await tester.pump(const Duration(seconds: 10));
      expect(polls(), 4, reason: 'the second error waits 20 s');
      await tester.pump(const Duration(seconds: 10));
      expect(polls(), 5);
      expect(store.net.value.online, isTrue);
      // background: nothing polls; back in the foreground: one poll at once
      store.onPaused();
      await tester.pump(const Duration(seconds: 90));
      expect(polls(), 5);
      store.onResumed();
      await tester.pump(const Duration(milliseconds: 10));
      expect(polls(), 6);
      store.dispose();
      await tester.pump(const Duration(seconds: 30));
      expect(polls(), 6, reason: 'stopped');
    });
  });

  group('HttpApi', () {
    test('a non-JSON answer (captive portal, proxy error page) is a connection problem, not a server verdict', () async {
      Future<Object?> outcome(http.Response r) async {
        final api = HttpApi(base: 'http://x', client: MockClient((_) async => r));
        try {
          await api.putPrediction('f', Side.home, null);
          return null;
        } catch (e) {
          return e;
        }
      }

      expect(await outcome(http.Response('<html>Log in to Wi-Fi</html>', 200, headers: {'content-type': 'text/html'})), isA<OfflineException>());
      expect(await outcome(http.Response('<html>502 Bad Gateway</html>', 502, headers: {'content-type': 'text/html'})), isA<OfflineException>());
      expect(await outcome(http.Response('{"error":"locked"}', 409, headers: {'content-type': 'application/json'})),
          isA<ApiException>().having((e) => e.isLocked, 'isLocked', isTrue));
      final live = HttpApi(base: 'http://x', client: MockClient((_) async => http.Response('<html></html>', 200, headers: {'content-type': 'text/html'})));
      await expectLater(live.live(), throwsA(isA<OfflineException>()));
    });
  });

  group('app sign-in', () {
    testWidgets('sign-in is the only entry and a logout discards the protected navigator', (tester) async {
      final api = FakeApi();
      final store = await launch(tester, api, intro: IntroMode.none, signedIn: false);
      expect(find.text('Log in to URJA'), findsOneWidget);
      expect(rootNavigatorKey.currentState, isNull);
      await Routes.openPass();
      Routes.switchTab(AppTab.profile);
      await tester.binding.handlePopRoute();
      await tester.pump();
      expect(find.text('Log in to URJA'), findsOneWidget);
      expect(find.byType(Dock, skipOffstage: false), findsNothing);
      expect(api.calls, isEmpty);

      await tester.runAsync(() => store.signInDev('dev@thapar.edu'));
      await pumpFor(tester, const Duration(seconds: 1));
      expect(find.byType(Dock), findsOneWidget);
      expect(find.text('Log in to URJA'), findsNothing);
      Routes.openSettings();
      await pumpFor(tester, const Duration(seconds: 1));
      expect(find.text('Settings'), findsOneWidget);

      await tester.runAsync(() => store.signOut());
      await tester.pump();
      expect(find.text('Log in to URJA'), findsOneWidget);
      expect(find.text('Settings', skipOffstage: false), findsNothing);
      expect(rootNavigatorKey.currentState, isNull);
      await tester.runAsync(() => store.signInDev('dev@thapar.edu'));
      await pumpFor(tester, const Duration(seconds: 1));
      expect(rootNavigatorKey.currentState!.canPop(), isFalse);
      expect(store.dock.tab.value, AppTab.home);
      await tearDownApp(tester, store);
    });

    testWidgets('a saved session keeps the app locked until the server verifies it', (tester) async {
      final api = FakeApi()..holdMe = true;
      final store = await launch(tester, api, intro: IntroMode.none, prefs: {PrefKeys.token: 'saved-token'}, signedIn: false);
      await pumpFor(tester, const Duration(milliseconds: 300));
      expect(store.signedIn, isFalse);
      expect(find.text('Checking your session…'), findsOneWidget);
      expect(api.calls, isNot(contains('fixtures')));

      api.heldMe.single.complete();
      await pumpFor(tester, const Duration(seconds: 1));
      expect(store.signedIn, isTrue);
      expect(find.byType(Dock), findsOneWidget);
      expect(api.calls, contains('fixtures'));
      await tearDownApp(tester, store);
    });

    testWidgets('a saved session that cannot be verified stays locked and can be retried', (tester) async {
      final api = FakeApi(mode: FakeMode.fail);
      final store = await launch(tester, api, intro: IntroMode.none, prefs: {PrefKeys.token: 'saved-token'}, signedIn: false);
      await pumpFor(tester, const Duration(milliseconds: 300));
      expect(find.text('Connect to verify your saved session.'), findsOneWidget);
      expect(find.byType(Dock, skipOffstage: false), findsNothing);
      api.mode = FakeMode.ok;
      await tester.tap(find.text('Retry'));
      await pumpFor(tester, const Duration(seconds: 1));
      expect(find.byType(Dock), findsOneWidget);
      await tearDownApp(tester, store);
    });

    testWidgets('an expired saved session is cleared before the app opens', (tester) async {
      final api = _ExpiredSessionApi();
      final store = await launch(tester, api, intro: IntroMode.none, prefs: {PrefKeys.token: 'expired-token'}, signedIn: false);
      await pumpFor(tester, const Duration(milliseconds: 300));
      expect(find.text('Log in to URJA'), findsOneWidget);
      expect(find.text('Checking your session…'), findsNothing);
      expect(store.cache.getString(PrefKeys.token), isNull);
      expect(api.token, isNull);
      expect(rootNavigatorKey.currentState, isNull);
      expect(api.calls, isNot(contains('fixtures')));
      await tearDownApp(tester, store);
    });
  });

  group('dock', () {
    Rect capsule(WidgetTester tester) => tester.getRect(find.descendant(of: find.byType(Dock), matching: find.byType(RawGestureDetector)).first);

    testWidgets('switches tabs, goes compact on scroll and restores, never offscreen', (tester) async {
      final api = FakeApi(fixtures: [
        for (var i = 0; i < 30; i++)
          Fixture(id: 'f$i', sportId: 'football', stage: 'Round $i', home: 'H$i', away: 'A$i', venue: 'Ground',
              startsAt: DateTime.now().add(Duration(hours: i + 1)), status: FxStatus.scheduled, homeScore: 0, awayScore: 0, predictable: false,
              updatedAt: DateTime.now()),
      ]);
      final store = await launch(tester, api, intro: IntroMode.none);
      await pumpFor(tester, const Duration(seconds: 2));
      final full = capsule(tester);
      expect(full.left, closeTo(16, 1));
      expect(full.width, closeTo(358, 1));
      expect(full.bottom, closeTo(844 - 34 - 12, 1));

      for (final (x, tab) in [(151.0, AppTab.live), (239.0, AppTab.predict), (326.0, AppTab.profile), (64.0, AppTab.home)]) {
        await tester.tapAt(Offset(x, 766));
        await pumpFor(tester, const Duration(milliseconds: 600));
        expect(store.dock.tab.value, tab);
      }

      // The 30 upcoming fixtures are under Schedule. Scroll down to compact, then up to restore.
      await tester.tapAt(const Offset(151, 766));
      await pumpFor(tester, const Duration(milliseconds: 600));
      await tester.tap(find.text('Schedule'));
      await pumpFor(tester, const Duration(milliseconds: 300));
      await tester.dragFrom(const Offset(195, 600), const Offset(0, -400));
      await pumpFor(tester, const Duration(milliseconds: 800));
      expect(store.dock.compact.value, isTrue);
      final c = capsule(tester);
      expect(c.width, closeTo(264, 1));
      expect(c.left, greaterThanOrEqualTo(0));
      expect(c.right, lessThanOrEqualTo(390));
      expect(c.bottom, lessThanOrEqualTo(844 - 34));
      expect(c.top, greaterThan(600));
      await tester.dragFrom(const Offset(195, 400), const Offset(0, 20));
      await pumpFor(tester, const Duration(milliseconds: 800));
      expect(store.dock.compact.value, isFalse);
      // a tab change restores too
      store.dock.compact.value = true;
      await tester.tapAt(const Offset(96, 772)); // compact Home slot
      await pumpFor(tester, const Duration(milliseconds: 800));
      expect(store.dock.compact.value, isFalse);
      await tearDownApp(tester, store);
    });

    testWidgets('axis lock: a vertical drag that starts on a slot never switches tabs; a horizontal scrub does', (tester) async {
      final store = await launch(tester, FakeApi(), intro: IntroMode.none);
      await pumpFor(tester, const Duration(seconds: 2));
      expect(store.dock.tab.value, AppTab.home);
      // straight up from Profile, and a slightly diagonal "scroll from the bottom" from Predict
      for (final (from, by) in [(const Offset(326, 770), const Offset(0, -470)), (const Offset(239, 760), const Offset(-12, -260)), (const Offset(200, 750), const Offset(0, -600))]) {
        await tester.dragFrom(from, by);
        await pumpFor(tester, const Duration(milliseconds: 600));
        expect(store.dock.tab.value, AppTab.home, reason: 'vertical drag from $from must not switch');
      }
      // a drag that wanders under 8 px horizontally and comes back is not a scrub
      final g = await tester.startGesture(const Offset(64, 766));
      await g.moveBy(const Offset(12, 0));
      await g.moveBy(const Offset(-9, 0));
      await g.up();
      await pumpFor(tester, const Duration(milliseconds: 600));
      expect(store.dock.tab.value, AppTab.home);
      // a real, slow scrub from Home to Predict (a slow release barely projects: it lands on the slot under the finger)
      await tester.timedDragFrom(const Offset(64, 766), const Offset(175, 0), const Duration(seconds: 2));
      await pumpFor(tester, const Duration(milliseconds: 800));
      expect(store.dock.tab.value, AppTab.predict);
      await tearDownApp(tester, store);
    });
  });

  group('routes', () {
    Future<GlobalKey<NavigatorState>> host(WidgetTester tester) async {
      final key = GlobalKey<NavigatorState>();
      await tester.pumpWidget(MaterialApp(navigatorKey: key, home: const Scaffold(body: Text('home'))));
      return key;
    }

    testWidgets('DragDismiss: a 400 px drag at offset 0 pops the page', (tester) async {
      final nav = await host(tester);
      nav.currentState!.push(UrjaPageRoute(
          dismissible: true,
          builder: (_) => DragDismiss(
              builder: (c, ctl) => CustomScrollView(controller: ctl, physics: const BouncingScrollPhysics(parent: AlwaysScrollableScrollPhysics()), slivers: const [
                    SliverToBoxAdapter(child: SizedBox(height: 300, child: Text('page'))),
                  ]))));
      await tester.pumpAndSettle();
      expect(find.text('page'), findsOneWidget);
      await tester.timedDragFrom(const Offset(200, 200), const Offset(0, 100), const Duration(milliseconds: 400));
      await tester.pumpAndSettle();
      expect(find.text('page'), findsOneWidget, reason: 'a short slow drag springs back');
      await tester.timedDragFrom(const Offset(200, 200), const Offset(0, 400), const Duration(milliseconds: 300));
      await tester.pumpAndSettle();
      expect(find.text('page'), findsNothing);
    });

    testWidgets('UrjaSheetRoute: a flick down dismisses the sheet', (tester) async {
      final nav = await host(tester);
      nav.currentState!.push(UrjaSheetRoute(builder: (_) => const SheetScaffold(title: 'A sheet', child: SizedBox(height: 120, child: Text('body')))));
      await tester.pumpAndSettle();
      expect(find.text('A sheet'), findsOneWidget);
      await tester.flingFrom(tester.getCenter(find.text('body')), const Offset(0, 300), 1500);
      await tester.pumpAndSettle();
      expect(find.text('A sheet'), findsNothing);
    });
  });

  group('format', () {
    test('emails are masked and lowercase', () {
      expect(Fmt.maskEmail('Aarav.Mehta@Thapar.EDU'), 'a•••@thapar.edu');
      expect(Fmt.maskEmail('a@x.in'), 'a•••@x.in');
      expect(Fmt.maskEmail('dev@thapar.edu'), isNot(contains('dev')));
    });

    test('displayName: first name and last initial', () {
      expect(Fmt.displayName('Aarav Mehta'), 'Aarav M.');
      expect(Fmt.displayName('  Riya   Kapoor  Singh '), 'Riya S.');
      expect(Fmt.displayName('Zoya'), 'Zoya');
      expect(Fmt.displayName(''), 'Fan');
      expect(const User(id: 'u', email: 'e', name: 'Kabir arora', isThapar: true, role: 'fan').displayName, 'Kabir A.');
    });

    test('day grouping and labels', () {
      final now = DateTime(2027, 2, 12, 14);
      final times = [DateTime(2027, 2, 11, 18), DateTime(2027, 2, 12, 9), DateTime(2027, 2, 12, 20), DateTime(2027, 2, 13, 10), DateTime(2027, 2, 14, 10)];
      final g = Fmt.groupByDay(times, (t) => t, now);
      expect(g.map((d) => d.label).toList(), ['Yesterday', 'Today', 'Tomorrow', 'Sun 14 Feb']);
      expect(g[1].items.length, 2);
      expect(Fmt.dayTime(DateTime(2027, 2, 11, 18, 40), now), 'Yesterday 18:40');
      expect(Fmt.hms(const Duration(hours: 1, minutes: 58, seconds: 12)), '01:58:12');
      expect(Fmt.clock(const Duration(seconds: 42)), '0:42');
      expect(Fmt.signed(25), '+25');
    });

    test('one countdown format: padded hours, MM:SS under an hour, days from a day out', () {
      expect(Fmt.countdown(const Duration(hours: 1, minutes: 58, seconds: 12)), '01:58:12');
      expect(Fmt.countdown(const Duration(minutes: 58, seconds: 12)), '58:12');
      expect(Fmt.countdown(const Duration(hours: 27, minutes: 49, seconds: 5)), '1d 03:49:05');
      expect(Fmt.dayInSentence(DateTime(2027, 2, 13, 10), DateTime(2027, 2, 12, 14)), 'tomorrow');
    });

    test('themes: Appearance picks the palette, and every accent holds as text on its own background', () {
      final s = AppSettings(null);
      expect(s.darkFor(true), isTrue, reason: 'System follows the phone');
      expect(s.darkFor(false), isFalse);
      s.setTheme(ThemePref.dark);
      expect(s.darkFor(false), isTrue);
      s.setTheme(ThemePref.light);
      expect(s.darkFor(true), isFalse);
      double lum(Color c) {
        double ch(double v) => v <= .03928 ? v / 12.92 : math.pow((v + .055) / 1.055, 2.4).toDouble();
        return .2126 * ch(c.r) + .7152 * ch(c.g) + .0722 * ch(c.b);
      }

      double contrast(Color a, Color b) {
        final la = lum(a), lb = lum(b);
        return (math.max(la, lb) + .05) / (math.min(la, lb) + .05);
      }

      for (final p in const [Palette.night, Palette.day]) {
        expect(contrast(p.paper, p.ink), greaterThan(12));
        expect(contrast(p.muted, p.ink), greaterThan(4.5));
        expect(contrast(p.muted, p.ink3), greaterThan(4.5));
        for (final accent in [p.clay, p.blue, p.indigo, p.gold, p.rose]) {
          expect(contrast(accent, p.ink), greaterThan(3.4), reason: '$accent as text on the background');
          expect(contrast(p.onAccent, accent), greaterThan(3.4), reason: 'text on a $accent fill');
        }
      }
      Palette.current = Palette.day;
      expect(C.retheme(Palette.night.gold), Palette.day.gold);
      Palette.current = Palette.night;
      expect(C.retheme(Palette.day.indigo), Palette.night.indigo);
    });
  });
}

/// /v1/live lists only [listed] ids (everything else was cancelled server-side).
class _ListedLiveApi extends FakeApi {
  _ListedLiveApi({required this.listed});
  Set<String> listed;
  @override
  Future<LiveResult> live({String? etag}) async {
    calls.add('live');
    final shown = [for (final f in fixtureList) if (listed.contains(f.id)) FixtureLive.of(f)];
    return LiveResult(LiveSnapshot(serverNow: DateTime.now(), liveCount: shown.where((l) => l.isLive).length, fixtures: shown), 'e${listed.length}');
  }
}

/// /v1/live answers from [script]: 'snap' (200, ETag e1), '304', or 'offline'. Records the If-None-Match it was sent.
class _ScriptedLiveApi extends FakeApi {
  final script = <String>[];
  final etags = <String?>[];
  @override
  Future<LiveResult> live({String? etag}) async {
    etags.add(etag);
    final next = script.isEmpty ? '304' : script.removeAt(0);
    switch (next) {
      case 'offline':
        throw OfflineException('scripted');
      case '304':
        return LiveResult(null, etag);
      default:
        return LiveResult(LiveSnapshot(serverNow: DateTime.now(), liveCount: 1, fixtures: [for (final f in fixtureList) FixtureLive.of(f)]), 'e1');
    }
  }
}
