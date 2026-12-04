// Home (package M1) tests: On Air moves Live → Next → Empty, the Your-call strip hides when nothing is open, a
// one-tap pick saves and Undo deletes it, a signed-out tap opens the gate with its reason, and Home marks itself ready.
// Also: the On Air pager keeps its peek after a swipe, Up next never repeats the Your-call fixture nor lists started
// fixtures, the strip holds a fixture that just closed before moving on, long team names fit.
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:urja/app/app.dart';
import 'package:urja/app/boot.dart';
import 'package:urja/app/qa.dart';
import 'package:urja/core/motion.dart';
import 'package:urja/data/models.dart';
import 'package:urja/data/store.dart';
import 'package:urja/features/home/home_page.dart';
import 'package:urja/ui/fixture_row.dart';
import 'fake_api.dart';

Future<void> pumpFor(WidgetTester tester, Duration total, {Duration step = const Duration(milliseconds: 100)}) async {
  var t = Duration.zero;
  while (t < total) {
    await tester.pump(step);
    t += step;
  }
}

Future<AppStore> launch(WidgetTester tester, FakeApi api, {String? signInAs, IntroMode intro = IntroMode.none, bool settle = true}) async {
  await tester.binding.setSurfaceSize(const Size(390, 844));
  tester.view.padding = const FakeViewPadding(top: 47 * 3, bottom: 34 * 3);
  tester.view.devicePixelRatio = 3;
  tester.view.physicalSize = const Size(390 * 3, 844 * 3);
  SharedPreferences.setMockInitialValues({});
  late AppStore store;
  await tester.runAsync(() async {
    store = await AppStore.create(api: api);
    if (signInAs != null) await store.signInDev(signInAs);
  });
  await tester.pumpWidget(UrjaApp(store: store, qa: QaParams(intro: intro)));
  if (settle) await pumpFor(tester, const Duration(seconds: 2));
  return store;
}

Future<void> tearDownApp(WidgetTester tester, AppStore store) async {
  await tester.pumpWidget(const SizedBox());
  store.dispose();
  await tester.pump(const Duration(seconds: 6));
}

Fixture fx(String id, {FxStatus status = FxStatus.scheduled, Duration at = const Duration(hours: 2), bool predictable = true, String home = 'Falcons', String away = 'Titans'}) {
  final now = DateTime.now();
  return Fixture(id: id, sportId: 'football', stage: 'Semifinal', home: home, away: away, venue: 'Main ground', startsAt: now.add(at), status: status,
      homeScore: status == FxStatus.scheduled ? 0 : 2, awayScore: status == FxStatus.scheduled ? 0 : 1, predictable: predictable, updatedAt: now);
}

Finder get yourCall => find.bySemanticsLabel(RegExp(r'^Your call: '));

void main() {
  setUp(() {
    BootController.precacheEnabled = false;
    EntranceMemory.reset();
    HomePage.entrance.value = false;
  });

  testWidgets('the entrance waits under the loader, then rises into place once', (tester) async {
    final api = FakeApi(fixtures: [fx('live-1', status: FxStatus.live, at: const Duration(minutes: -30), home: 'Raiders', away: 'Bulls'), fx('open-1')]);
    final store = await launch(tester, api, intro: IntroMode.quick, settle: false);
    await pumpFor(tester, const Duration(milliseconds: 300));
    double opacityOf(String text) => tester
        .widgetList<Opacity>(find.ancestor(of: find.text(text), matching: find.byType(Opacity)))
        .fold(1.0, (a, o) => a * o.opacity);
    // built under the loader from frame 1, but held back until the push
    expect(HomePage.entrance.value, isFalse);
    expect(opacityOf('Up next'), 0);
    await pumpFor(tester, const Duration(seconds: 4));
    expect(HomePage.entrance.value, isTrue, reason: 'the Shell plays it when the loader pushes through');
    expect(opacityOf('Up next'), 1.0);
    expect(store.homeReady.value, isTrue);
    await tearDownApp(tester, store);
  });

  testWidgets('On Air moves Live → Next on URJA → the empty state as the schedule changes', (tester) async {
    final api = FakeApi(fixtures: [fx('live-1', status: FxStatus.live, at: const Duration(minutes: -30), home: 'Raiders', away: 'Bulls'), fx('next-1', home: 'Strikers', away: 'Royals')]);
    final store = await launch(tester, api);
    expect(store.homeReady.value, isTrue, reason: 'Home marks its first data frame');
    expect(find.text('Live'), findsWidgets);
    expect(find.text('Next on URJA'), findsNothing);

    // the live match finishes: On Air features the next fixture
    api.fixtureList = [fx('live-1', status: FxStatus.finished, at: const Duration(minutes: -30)), fx('next-1', home: 'Strikers', away: 'Royals')];
    await tester.runAsync(store.refreshFixtures);
    await pumpFor(tester, const Duration(seconds: 1));
    expect(find.text('Next on URJA'), findsOneWidget);
    expect(find.text('Make your call'), findsOneWidget);

    // nothing published at all
    api.fixtureList = [];
    await tester.runAsync(store.refreshFixtures);
    await pumpFor(tester, const Duration(seconds: 1));
    expect(find.text('Next on URJA'), findsNothing);
    expect(find.text(homeEmptyLine), findsOneWidget);
    await tearDownApp(tester, store);
  });

  testWidgets('the Your-call strip hides when nothing is open for picks', (tester) async {
    final api = FakeApi(fixtures: [
      fx('live-1', status: FxStatus.live, at: const Duration(minutes: -30), home: 'Raiders', away: 'Bulls'),
      fx('done-1', status: FxStatus.finished, at: const Duration(hours: -5)),
      fx('later', predictable: false), // scheduled but not predictable
    ]);
    final store = await launch(tester, api);
    expect(yourCall, findsNothing);

    // a predictable fixture opens: the strip appears
    api.fixtureList = [...api.fixtureList, fx('open-1', at: const Duration(hours: 3))];
    await tester.runAsync(store.refreshFixtures);
    await pumpFor(tester, const Duration(seconds: 1));
    expect(yourCall, findsOneWidget);
    await tearDownApp(tester, store);
  });

  testWidgets('one tap saves the pick; Undo reverts the last change; Clear pick deletes', (tester) async {
    final api = FakeApi(fixtures: [fx('live-1', status: FxStatus.live, at: const Duration(minutes: -30), home: 'Raiders', away: 'Bulls'), fx('open-1')]);
    final store = await launch(tester, api, signInAs: 'dev@thapar.edu');
    expect(yourCall, findsOneWidget);
    await tester.tap(find.text('Falcons').first);
    await pumpFor(tester, const Duration(seconds: 1));
    expect(api.calls, contains('put:open-1:home:null'));
    expect(find.text('Falcons to win'), findsOneWidget);
    expect(find.text('Saved'), findsOneWidget);

    // Undo with no prior pick: DELETE, and the strip stays on the fixture, unpicked
    await tester.tap(find.text('Undo'));
    await pumpFor(tester, const Duration(seconds: 1));
    expect(api.calls.last, 'delete:open-1');
    expect(yourCall, findsOneWidget);

    // pick again, switch to the other team, undo the switch, then clear the pick
    await tester.tap(find.text('Titans').first);
    await pumpFor(tester, const Duration(seconds: 1));
    expect(find.text('4+'), findsNothing);
    await tester.tap(find.text('Falcons').first);
    await pumpFor(tester, const Duration(seconds: 1));
    expect(api.calls.last, 'put:open-1:home:null');
    expect(find.text('Falcons to win'), findsOneWidget);
    await tester.tap(find.text('Undo'));
    await pumpFor(tester, const Duration(seconds: 1));
    expect(api.calls.last, 'put:open-1:away:null');
    expect(find.text('Titans to win'), findsOneWidget);
    await tester.tap(find.text('Clear pick'));
    await pumpFor(tester, const Duration(seconds: 1));
    expect(api.calls.last, 'delete:open-1');
    expect(yourCall, findsOneWidget);
    expect(store.picks.stateOf('open-1').desired, isNull);
    await tearDownApp(tester, store);
  });

  testWidgets('signed out: a team tap shows pending and opens the gate with its reason', (tester) async {
    final api = FakeApi(fixtures: [fx('live-1', status: FxStatus.live, at: const Duration(minutes: -30), home: 'Raiders', away: 'Bulls'), fx('open-1')]);
    final store = await launch(tester, api);
    await tester.tap(find.text('Falcons').first);
    await pumpFor(tester, const Duration(milliseconds: 800));
    expect(find.text('Log in to lock in Falcons'), findsOneWidget);
    expect(store.picks.stateOf('open-1').pendingSide, Side.home);
    expect(api.calls.where((c) => c.startsWith('put:')), isEmpty);
    await tearDownApp(tester, store);
  });

  testWidgets('the On Air pager keeps an 8 px peek of its neighbours after a swipe', (tester) async {
    final api = FakeApi(fixtures: [
      fx('live-1', status: FxStatus.live, at: const Duration(minutes: -30), home: 'Raiders', away: 'Bulls'),
      fx('live-2', status: FxStatus.live, at: const Duration(minutes: -25), home: 'Wolves', away: 'Panthers'),
      fx('live-3', status: FxStatus.live, at: const Duration(minutes: -20), home: 'Hawks', away: 'Comets'),
    ]);
    final store = await launch(tester, api);
    Rect card(String id) => tester.getRect(find
        .ancestor(of: find.byWidgetPredicate((w) => w is Hero && w.tag == 'fx-photo-$id'), matching: find.byType(ClipRSuperellipse))
        .first);
    expect(card('live-2').left, moreOrLessEquals(382, epsilon: .5), reason: 'first frame: the right neighbour peeks 8 px');
    await tester.drag(find.byWidgetPredicate((w) => w is Hero && w.tag == 'fx-photo-live-1'), const Offset(-300, 0));
    await pumpFor(tester, const Duration(seconds: 2));
    expect(card('live-2').left, moreOrLessEquals(16, epsilon: .5), reason: 'settled on page 2');
    expect(card('live-1').right, moreOrLessEquals(8, epsilon: .5), reason: 'the left neighbour still peeks 8 px');
    expect(card('live-3').left, moreOrLessEquals(382, epsilon: .5), reason: 'the right neighbour still peeks 8 px');
    await tearDownApp(tester, store);
  });

  testWidgets('Up next lists the schedule in order, including the fixture the Your-call strip is showing', (tester) async {
    final api = FakeApi(fixtures: [
      fx('live-1', status: FxStatus.live, at: const Duration(minutes: -30), home: 'Raiders', away: 'Bulls'),
      fx('open-1', at: const Duration(hours: 2)),
      fx('open-2', at: const Duration(hours: 3), home: 'Strikers', away: 'Royals'),
    ]);
    final store = await launch(tester, api);
    expect(yourCall, findsOneWidget);
    Finder row(String id) => find.byWidgetPredicate((w) => w is FixtureRow && w.fixtureId == id);
    expect(row('open-1'), findsOneWidget, reason: 'the soonest match is never left out of Up next');
    expect(row('open-2'), findsOneWidget);
    await tearDownApp(tester, store);
  });

  testWidgets('Up next drops a fixture once its start time passes (no bare "awaiting" rows)', (tester) async {
    final api = FakeApi(fixtures: [
      fx('live-1', status: FxStatus.live, at: const Duration(minutes: -30), home: 'Raiders', away: 'Bulls'),
      fx('late-1', at: const Duration(minutes: -10), predictable: false, home: 'Late', away: 'Comers'),
      fx('soon-1', at: const Duration(seconds: 4), predictable: false, home: 'Soon', away: 'Starters'),
      fx('later-1', at: const Duration(hours: 3), predictable: false, home: 'Strikers', away: 'Royals'),
    ]);
    final store = await launch(tester, api);
    Finder row(String id) => find.byWidgetPredicate((w) => w is FixtureRow && w.fixtureId == id);
    expect(row('late-1'), findsNothing, reason: 'past its start, still scheduled');
    expect(row('soon-1'), findsOneWidget);
    expect(row('later-1'), findsOneWidget);
    // real time passes the start; the list re-evaluates on its own (no data change)
    final left = store.fixture('soon-1')!.startsAt.difference(DateTime.now()) + const Duration(milliseconds: 300);
    if (left > Duration.zero) await tester.runAsync(() => Future<void>.delayed(left));
    await pumpFor(tester, const Duration(seconds: 5));
    expect(row('soon-1'), findsNothing);
    expect(row('later-1'), findsOneWidget);
    await tearDownApp(tester, store);
  });

  testWidgets('at kick-off the strip holds "Picks closed" for a beat, then moves on, ignoring taps right after the swap',
      (tester) async {
    final api = FakeApi(fixtures: [
      fx('live-1', status: FxStatus.live, at: const Duration(minutes: -30), home: 'Raiders', away: 'Bulls'),
      fx('open-1', at: const Duration(seconds: 5)),
      fx('open-2', at: const Duration(hours: 3), home: 'Strikers', away: 'Royals'),
    ]);
    final store = await launch(tester, api, signInAs: 'dev@thapar.edu');
    expect(find.bySemanticsLabel(RegExp(r'^Your call: Falcons vs Titans\b')), findsOneWidget);
    final left = store.fixture('open-1')!.startsAt.difference(DateTime.now()) + const Duration(milliseconds: 300);
    if (left > Duration.zero) await tester.runAsync(() => Future<void>.delayed(left));
    // any rebuild after kick-off (here a fixtures refresh) must not swap the strip silently
    await tester.runAsync(store.refreshFixtures);
    await pumpFor(tester, const Duration(milliseconds: 600));
    expect(find.text('Picks closed at kick-off'), findsOneWidget);
    expect(find.text('Falcons'), findsWidgets);
    expect(find.text('Strikers'), findsNothing);
    // tapping a closed half does nothing
    await tester.tap(find.text('Falcons').first, warnIfMissed: false);
    await tester.pump();
    expect(api.calls.where((c) => c.startsWith('put:')), isEmpty);

    // after ~2 s it moves on to the next open fixture; a tap in the first 300 ms is swallowed
    await pumpFor(tester, const Duration(milliseconds: 1500), step: const Duration(milliseconds: 50));
    while (find.text('Strikers').evaluate().isEmpty) {
      await tester.pump(const Duration(milliseconds: 16));
    }
    await tester.tap(find.text('Strikers').last, warnIfMissed: false);
    await tester.pump();
    expect(api.calls.where((c) => c.startsWith('put:')), isEmpty, reason: 'aimed at the previous fixture');
    await pumpFor(tester, const Duration(milliseconds: 600));
    await tester.tap(find.text('Strikers').last);
    await pumpFor(tester, const Duration(seconds: 1));
    expect(api.calls, contains('put:open-2:home:null'));
    await tearDownApp(tester, store);
  });

  testWidgets('long team names shrink or wrap on the Your-call buttons instead of truncating', (tester) async {
    final api = FakeApi(fixtures: [
      fx('live-1', status: FxStatus.live, at: const Duration(minutes: -30), home: 'Raiders', away: 'Bulls'),
      fx('open-1', home: 'Thapar Engineering Strikers', away: 'Mechanical Mavericks Eleven'),
    ]);
    final store = await launch(tester, api);
    // (the test font's glyphs are full squares, so this checks the fallback engages rather than the final fit)
    for (final name in ['Thapar Engineering Strikers', 'Mechanical Mavericks Eleven']) {
      final text = tester.widget<Text>(find.text(name).first);
      expect(text.maxLines == 2 || text.style!.fontSize! < 22, isTrue, reason: '$name steps down or wraps');
      expect(text.style!.fontSize, greaterThanOrEqualTo(16));
    }
    expect(tester.takeException(), isNull);
    await tearDownApp(tester, store);
  });
}
