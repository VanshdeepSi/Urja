// Profile (package M4) tests: email masking everywhere, the pass token (a cached token only while it is valid),
// the pick record, the points history lines, and Profile.
import 'dart:async';
import 'package:flutter/rendering.dart' show RenderParagraph;
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:urja/app/app.dart';
import 'package:urja/app/boot.dart';
import 'package:urja/app/qa.dart';
import 'package:urja/app/routes.dart';
import 'package:urja/core/format.dart';
import 'package:urja/core/tokens.dart';
import 'package:urja/data/api.dart';
import 'package:urja/data/models.dart';
import 'package:urja/data/store.dart';
import 'package:urja/features/profile/pass_card.dart';
import 'package:urja/features/profile/pass_page.dart';
import 'package:urja/features/profile/pass_token.dart';
import 'package:urja/features/profile/points_history_sheet.dart';
import 'package:urja/features/profile/profile_page.dart';
import 'package:urja/features/profile/sport_sheet.dart';
import 'fake_api.dart';

Future<AppStore> _launch(WidgetTester tester, FakeApi api) async {
  await tester.binding.setSurfaceSize(const Size(390, 844));
  tester.view.padding = const FakeViewPadding(top: 47 * 3, bottom: 34 * 3);
  tester.view.devicePixelRatio = 3;
  tester.view.physicalSize = const Size(390 * 3, 844 * 3);
  SharedPreferences.setMockInitialValues({});
  final store = await AppStore.create(api: api);
  await tester.runAsync(() => store.signInDev('dev@thapar.edu'));
  await tester.pumpWidget(UrjaApp(store: store, qa: const QaParams(intro: IntroMode.none)));
  return store;
}

Future<void> _pumpFor(WidgetTester tester, Duration total) async {
  for (var t = Duration.zero; t < total; t += const Duration(milliseconds: 100)) {
    await tester.pump(const Duration(milliseconds: 100));
  }
}

Future<void> _tearDown(WidgetTester tester, AppStore store) async {
  await tester.pumpWidget(const SizedBox());
  store.dispose();
  await tester.pump(const Duration(seconds: 1));
}

/// Every string drawn on screen (Text and RichText).
Iterable<String> _visibleText(WidgetTester tester) sync* {
  for (final w in tester.widgetList(find.byType(RichText))) {
    yield (w as RichText).text.toPlainText();
  }
}

/// A FakeApi whose pass requests are held until the test answers them, and whose user has a college.
class _PassApi extends FakeApi {
  _PassApi();
  final passCalls = <Completer<PassToken>>[];
  static const collegeUser = User(id: 'u1', email: 'dev@thapar.edu', name: 'Aarav Mehta', college: 'Thapar Institute of Engineering & Technology',
      isThapar: true, role: 'fan');

  @override
  Future<PassToken> pass() {
    calls.add('pass');
    final c = Completer<PassToken>();
    passCalls.add(c);
    return c.future;
  }

  void answer({bool ok = true}) {
    final c = passCalls.lastWhere((c) => !c.isCompleted);
    if (ok) {
      final now = DateTime.now();
      c.complete(PassToken(token: 'tok-${passCalls.length}', expiresAt: now.add(const Duration(seconds: 60)), serverNow: now, stamps: const []));
    } else {
      c.completeError(OfflineException('fake'));
    }
  }

  @override
  Future<Me> me() async {
    calls.add('me');
    await Future<void>.delayed(const Duration(milliseconds: 10));
    return Me(user: collegeUser, points: 60, stamps: const [Era.aadi, Era.udaan], predictions: const []);
  }
}

/// Collects Flutter errors while a whole app is pumped at an unusual size, so a test can fail on this package's own
/// layout errors (their creator chain names lib/features/profile/) without failing on other tabs built underneath.
class _Errors {
  _Errors() : _prior = FlutterError.onError {
    FlutterError.onError = all.add;
  }
  final void Function(FlutterErrorDetails)? _prior;
  final all = <FlutterErrorDetails>[];
  void stop() => FlutterError.onError = _prior;
  List<String> get ours => [for (final e in all) if (e.toString().contains('features/profile/')) e.exceptionAsString()];
}

_Errors _collectErrors() {
  final e = _Errors();
  addTearDown(e.stop);
  return e;
}

void main() {
  setUp(() => BootController.precacheEnabled = false);

  group('email masking', () {
    test('masks to the first letter and the domain, always lowercase', () {
      expect(Fmt.maskEmail('Aarav.Mehta@Thapar.EDU'), 'a•••@thapar.edu');
      expect(Fmt.maskEmail('dev@thapar.edu'), 'd•••@thapar.edu');
      expect(Fmt.maskEmail('  X@Y.Z '), 'x•••@y.z');
      expect(Fmt.maskEmail('no-at-sign'), 'n•••');
      expect(Fmt.maskEmail(''), '');
    });

    testWidgets('signed-in Profile never shows an unmasked or uppercase email', (tester) async {
      final api = FakeApi();
      final store = await _launch(tester, api);
      await _pumpFor(tester, const Duration(seconds: 1));
      await _pumpFor(tester, const Duration(milliseconds: 500));
      Routes.switchTab(AppTab.profile);
      await _pumpFor(tester, const Duration(seconds: 2));
      expect(find.text('Show pass'), findsOneWidget);
      expect(find.text('Registrations'), findsNothing);
      await tester.scrollUntilVisible(find.text('Contact & FAQs'), 300,
          scrollable: find.descendant(of: find.byType(ProfilePage), matching: find.byType(Scrollable)).first);
      await _pumpFor(tester, const Duration(milliseconds: 500));
      final all = _visibleText(tester).join('\n');
      expect(find.text('Admin dashboard'), findsNothing);
      expect(all, contains('d•••@thapar.edu'));
      expect(all.contains('dev@thapar.edu'), isFalse, reason: 'raw email on screen');
      expect(all.contains('DEV@') || all.contains('THAPAR.EDU'), isFalse, reason: 'uppercase email on screen');
      await _tearDown(tester, store);
    });
  });

  group('pass token', () {
    PassToken token(DateTime serverNow, {int life = 60}) =>
        PassToken(token: 't-${serverNow.millisecondsSinceEpoch}', expiresAt: serverNow.add(Duration(seconds: life)), serverNow: serverNow, stamps: const []);

    test('expiry is moved to the device clock with serverNow (a skewed phone clock cannot extend it)', () {
      final device = DateTime(2027, 2, 1, 12);
      // the server is 5 minutes ahead of the phone
      final t = token(device.add(const Duration(minutes: 5)));
      final held = HeldPass.of(t, device);
      expect(held.expiresLocal, device.add(const Duration(seconds: 60)));
      expect(held.validAt(device.add(const Duration(seconds: 59))), isTrue);
      expect(held.validAt(device.add(const Duration(seconds: 61))), isFalse);
    });

    test('keeps the token on screen until under 30 s remain, then swaps to the newest', () {
      final t0 = DateTime(2027, 2, 1, 12);
      final a = HeldPass.of(token(t0), t0);
      final b = HeldPass.of(token(t0.add(const Duration(seconds: 20))), t0.add(const Duration(seconds: 20)));
      expect(PassTokens.choose(a, b, t0.add(const Duration(seconds: 20))), same(a), reason: '40 s left: keep it (the QR does not flicker)');
      expect(PassTokens.choose(a, b, t0.add(const Duration(seconds: 31))), same(b), reason: '29 s left: swap');
      expect(PassTokens.choose(a, null, t0.add(const Duration(seconds: 59))), same(a), reason: 'nothing newer: keep it while valid');
      expect(PassTokens.choose(a, null, t0.add(const Duration(seconds: 61))), isNull, reason: 'never show an expired token');
    });

    test('offline: a cached token is shown only while it is valid, then "Connect"', () async {
      SharedPreferences.setMockInitialValues({});
      var now = DateTime(2027, 2, 1, 12);
      final store = await AppStore.create(api: FakeApi());
      final tokens = PassTokens(store, now: () => now);
      final held = HeldPass.of(token(now), now);
      tokens.debugSet(shown: held, latest: held, offline: true);
      expect(tokens.view, PassView.offline);
      expect(tokens.shown, same(held));
      now = now.add(const Duration(seconds: 45));
      expect(tokens.view, PassView.offline, reason: '15 s of validity left');
      now = now.add(const Duration(seconds: 16));
      expect(tokens.shown, isNull);
      expect(tokens.view, PassView.connect);
      tokens.dispose();
      store.dispose();
    });

    test('online, the refresh countdown runs to the swap point', () async {
      SharedPreferences.setMockInitialValues({});
      var now = DateTime(2027, 2, 1, 12);
      final store = await AppStore.create(api: FakeApi());
      final tokens = PassTokens(store, now: () => now);
      final held = HeldPass.of(token(now), now);
      tokens.debugSet(shown: held, latest: held);
      expect(tokens.view, PassView.ready);
      now = now.add(const Duration(seconds: 6));
      expect(tokens.refreshesIn(), const Duration(seconds: 24));
      tokens.dispose();
      store.dispose();
    });
  });

  test('emails are checked like the API (zod .email()): what it rejects is flagged on the field', () {
    for (final bad in ['a@b.c', 'a..b@x.com', 'john@thapar.edu.', '.a@x.com', 'a.@x.com', 'a@-x.com', 'a@x_y.com', 'a b@x.com', 'kabir@']) {
      expect(Fmt.isValidEmail(bad), isFalse, reason: bad);
    }
    for (final ok in ['a@b.co', 'r@thapar.edu', 'A.B+c@x-y.thapar.edu', "o'neil@x.com", ' kabir@thapar.edu ']) {
      expect(Fmt.isValidEmail(ok), isTrue, reason: ok);
    }
  });

  testWidgets('sport details show fixtures and leave account access to the entry screen', (tester) async {
    final store = await _launch(tester, FakeApi());
    await _pumpFor(tester, const Duration(seconds: 1));
    Routes.openSport('chess');
    await _pumpFor(tester, const Duration(seconds: 1));
    final sport = find.byType(SportSheet);
    expect(find.descendant(of: sport, matching: find.text('Register')), findsNothing);
    expect(find.descendant(of: sport, matching: find.text('Registered')), findsNothing);
    expect(sport, findsOneWidget);
    expect(find.descendant(of: sport, matching: find.text('Log in')), findsNothing);
    await _tearDown(tester, store);
  });

  group('record and history', () {
    Prediction p(String id, Outcome o, int day) =>
        Prediction(fixtureId: id, winner: Side.home, locked: true, outcome: o, scoredAt: DateTime(2027, 2, day));

    test('"right of scored" and the best streak, in scoring order', () {
      final r = PickRecord.of([
        p('a', Outcome.won, 3), p('b', Outcome.lost, 1), p('c', Outcome.won, 2), p('d', Outcome.won, 4),
        const Prediction(fixtureId: 'e', winner: Side.away, locked: false),
      ]);
      expect(r.line, '3 of 4 picks right · best streak 3');
      expect(r.form, [false, true, true, true]);
      expect(r.picks, 5);
    });

    test("a pick's winner and margin awards are one line", () {
      final at = DateTime(2027, 2, 1, 18, 40);
      final lines = pointsLines([
        PointsEntry(id: 3, delta: 15, reason: 'margin', ref: 'f1', refLabel: 'Strikers vs Royals', at: at),
        PointsEntry(id: 2, delta: 10, reason: 'winner', ref: 'f1', refLabel: 'Strikers vs Royals', at: at),
        PointsEntry(id: 1, delta: 5, reason: 'checkin', ref: 'stamp:aadi', refLabel: 'AADI stamp', at: at),
      ]);
      expect(lines.length, 2);
      expect(lines.first.delta, 25);
      expect(lines.first.what, 'winner and margin');
      expect(lines.first.fixtureId, 'f1');
      expect(lines.last.what, 'check-in');
      expect(lines.last.title, 'AADI check-in');
      expect(lines.last.fixtureId, isNull);
    });
  });


  testWidgets('organisers can open the dashboard and find FAQs in Contact', (tester) async {
    final api = FakeApi()..account = const User(id: 'org', name: 'Organiser', email: 'organiser@example.com', role: 'organiser', isThapar: false);
    final store = await _launch(tester, api);
    await _pumpFor(tester, const Duration(seconds: 2));
    Routes.switchTab(AppTab.profile);
    await _pumpFor(tester, const Duration(seconds: 1));
    await tester.scrollUntilVisible(find.text('Contact & FAQs'), 300,
        scrollable: find.descendant(of: find.byType(ProfilePage), matching: find.byType(Scrollable)).first);
    await _pumpFor(tester, const Duration(milliseconds: 500));
    expect(find.text('Admin dashboard'), findsOneWidget);
    await tester.tap(find.text('Contact & FAQs'));
    await _pumpFor(tester, const Duration(seconds: 1));
    expect(find.text('Read festival FAQs'), findsOneWidget);
    await _tearDown(tester, store);
  });

  group('pass lifecycle', () {
    testWidgets('nothing polls in the background; on return a token about to swap is fetched at once', (tester) async {
      SharedPreferences.setMockInitialValues({});
      final api = FakeApi();
      final store = await AppStore.create(api: api);
      // the fake API answers on (fake) timers, so pump while signing in rather than awaiting it directly
      final signIn = store.signInDev('dev@thapar.edu');
      await tester.pump(const Duration(milliseconds: 100));
      await tester.pump(const Duration(milliseconds: 100));
      await signIn;
      var now = DateTime.now();
      final tokens = PassTokens(store, now: () => now);
      int passes() => api.calls.where((c) => c == 'pass').length;
      tokens.watch();
      await tester.pump(const Duration(milliseconds: 50));
      expect(passes(), 1);
      expect(tokens.running, isTrue);

      // the engine reports each step in order (resumed → inactive → hidden → paused, and back)
      void go(List<AppLifecycleState> states) {
        for (final s in states) {
          tester.binding.handleAppLifecycleStateChanged(s);
        }
      }

      go(const [AppLifecycleState.resumed, AppLifecycleState.inactive]);
      expect(tokens.running, isTrue, reason: 'inactive (a system dialog over the pass) keeps it live');
      go(const [AppLifecycleState.hidden, AppLifecycleState.paused]);
      expect(tokens.running, isFalse);
      await tester.pump(const Duration(seconds: 35));
      expect(passes(), 1, reason: 'no requests while the app is in the background');

      now = now.add(const Duration(seconds: 35)); // 25 s of validity left
      go(const [AppLifecycleState.hidden, AppLifecycleState.inactive, AppLifecycleState.resumed]);
      expect(tokens.running, isTrue);
      await tester.pump(const Duration(milliseconds: 50));
      expect(passes(), 2, reason: 'under 30 s left: fetch at once');
      await tester.pump(PassTokens.pollEvery);
      expect(passes(), 3, reason: 'and the 10 s poll is back');

      tokens.unwatch();
      expect(tokens.running, isFalse);
      tokens.dispose();
      store.dispose();
    });
  });

  group('pass retry', () {
    test('a Retry during an in-flight poll is queued, not dropped, and a failed one bumps retryFailures', () async {
      SharedPreferences.setMockInitialValues({});
      final api = _PassApi();
      final store = await AppStore.create(api: api);
      await store.signInDev('dev@thapar.edu');
      final tokens = PassTokens(store);
      unawaited(tokens.fetch()); // the 10 s poll, hanging
      expect(api.passCalls.length, 1);
      final retry = tokens.retry();
      expect(tokens.retrying, isTrue, reason: 'the control shows "Connecting…" at once');
      await Future<void>.delayed(Duration.zero);
      expect(api.passCalls.length, 1, reason: 'it waits for the poll rather than doubling up');
      api.answer(ok: false); // the poll fails…
      await Future<void>.delayed(const Duration(milliseconds: 20));
      expect(api.passCalls.length, 2, reason: '…so the Retry asks again');
      api.answer(ok: false);
      expect(await retry, isFalse);
      expect(tokens.retrying, isFalse);
      expect(tokens.retryFailures, 1);
      expect(tokens.view, PassView.connect);
      // and a Retry that reaches the server shows the pass
      final again = tokens.retry();
      await Future<void>.delayed(Duration.zero);
      api.answer();
      expect(await again, isTrue);
      expect(tokens.view, PassView.ready);
      expect(tokens.retryFailures, 1);
      tokens.dispose();
      store.dispose();
    });
  });

  group('layout', () {
    testWidgets('typographic covers lay out in the sport sheet', (tester) async {
      final api = FakeApi(sports: const [
        Sport(id: 'tennis', name: 'Tennis', kind: 'individual', venue: 'Courts', blurb: ''),
        Sport(id: 'shooting', name: 'Shooting', kind: 'individual', venue: 'Range', blurb: ''),
        Sport(id: 'table-tennis', name: 'Table Tennis', kind: 'both', venue: 'Hall', blurb: ''),
      ]);
      final errors = _collectErrors();
      final store = await _launch(tester, api);
      await _pumpFor(tester, const Duration(seconds: 1));
      // the SportSheet header: the name is the cover, drawn once (never a ghost word under a title), and it fits the
      // frame's width whole (a two-word name may take two lines)
      for (final s in api.sportList) {
        Routes.openSport(s.id);
        await _pumpFor(tester, const Duration(seconds: 1));
        final sheet = find.byType(SportSheet).last;
        final names = [
          for (final e in find.descendant(of: sheet, matching: find.byType(RichText)).evaluate())
            if ((e.widget as RichText).text.toPlainText().replaceAll('\n', ' ') == s.name) e,
        ];
        expect(names, hasLength(1), reason: s.name);
        final text = names.single.renderObject! as RenderParagraph;
        expect(text.getMaxIntrinsicWidth(double.infinity), lessThanOrEqualTo(358 - 14), reason: '${s.name} is not cropped at the side');
      }
      errors.stop();
      expect(errors.ours, isEmpty);
      await _tearDown(tester, store);
    });

    for (final (size, scale) in const [(Size(360, 640), 1.3), (Size(320, 568), 1.3), (Size(375, 667), 1.0), (Size(390, 844), 1.3)]) {
      testWidgets('the pass page fits ${size.width.toInt()}×${size.height.toInt()} at text scale $scale', (tester) async {
        final api = _PassApi();
        final errors = _collectErrors();
        final store = await _launch(tester, api);
        await tester.binding.setSurfaceSize(size);
        tester.view.physicalSize = size * 3;
        tester.platformDispatcher.textScaleFactorTestValue = scale;
        addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
        await _pumpFor(tester, const Duration(seconds: 1));
        await _pumpFor(tester, const Duration(milliseconds: 500));
        Routes.openPass();
        await _pumpFor(tester, const Duration(milliseconds: 200));
        api.answer();
        await _pumpFor(tester, const Duration(seconds: 1));
        errors.stop();
        expect(errors.ours, isEmpty, reason: 'no overflow in the pass page');
        expect(find.byType(PassQr), findsOneWidget);
        final qr = tester.getRect(find.byType(PassQr));
        expect(qr.width, greaterThanOrEqualTo(120));
        expect(qr.left, greaterThanOrEqualTo(16));
        expect(qr.right, lessThanOrEqualTo(size.width - 16));
        final pass = find.byType(PassPage);
        expect(find.descendant(of: pass, matching: find.text('VIJAY')), findsNothing);
        final visits = tester.getRect(find.descendant(of: pass, matching: find.textContaining('Venue check-ins')));
        final scrolls = find.descendant(of: pass, matching: find.byType(SingleChildScrollView)).evaluate().isNotEmpty;
        if (!scrolls) expect(visits.bottom, lessThanOrEqualTo(size.height - 34));
        final countdown = tester.getRect(find.textContaining('Refreshes in'));
        expect(visits.top - (countdown.bottom + 12), greaterThanOrEqualTo(8), reason: 'Check-ins stay below the countdown');
        if (size.height >= 800) expect(qr.width, 264);
        await _tearDown(tester, store);
      });
    }

    testWidgets('the pass card scales to fit a narrow screen with 16 px gutters', (tester) async {
      final errors = _collectErrors();
      final store = await _launch(tester, FakeApi());
      await tester.binding.setSurfaceSize(const Size(340, 700));
      tester.view.physicalSize = const Size(340, 700) * 3;
      await _pumpFor(tester, const Duration(seconds: 1));
      Routes.switchTab(AppTab.profile);
      await _pumpFor(tester, const Duration(seconds: 1));
      errors.stop();
      expect(errors.ours, isEmpty);
      final r = tester.getRect(find.byType(PassCard));
      expect(r.left, closeTo(16, .5));
      expect(r.width, closeTo(308, .5));
      expect(r.height, closeTo(308 * 231 / 358, .5));
      await _tearDown(tester, store);
    });
  });

}
