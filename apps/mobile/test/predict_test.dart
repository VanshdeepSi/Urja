// Predict (M3) tests: a surface per sport (turf only for field sports), the signed-out gate with its reason, Undo with no prior pick sending a DELETE, the
// lock shutter on a 409, the "+N" stamp clearing the badge (and waiting for its card), long names never breaking
// mid-word, and the card fitting a 360-dp phone.
import 'dart:async';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:urja/app/app.dart';
import 'package:urja/app/boot.dart';
import 'package:urja/app/qa.dart';
import 'package:urja/core/keys.dart';
import 'package:urja/core/tokens.dart';
import 'package:urja/data/api.dart';
import 'package:urja/data/cache.dart';
import 'package:urja/data/models.dart';
import 'package:urja/data/picks.dart';
import 'package:urja/data/store.dart';
import 'package:urja/features/predict/faceoff_card.dart';
import 'package:urja/features/predict/locked_rows.dart';
import 'package:urja/features/predict/surfaces.dart';
import 'fake_api.dart';

/// FakeApi plus a scored pick (for the stamp) and a points ledger.
class ScoredApi extends FakeApi {
  ScoredApi() {
    final now = DateTime.now();
    fixtureList = [
      ...FakeApi.sampleFixtures(),
      Fixture(id: 'done-1', sportId: 'badminton', stage: 'Final', home: 'Smashers', away: 'Shuttlers', venue: 'Hall', startsAt: now.subtract(const Duration(hours: 3)),
          status: FxStatus.finished, homeScore: 2, awayScore: 0, predictable: true, updatedAt: now),
    ];
    serverPicks = [
      Prediction(fixtureId: 'done-1', winner: Side.home, margin: '2', locked: true, outcome: Outcome.won, earnedWinner: 10, earnedMargin: 15,
          scoredAt: now.subtract(const Duration(hours: 2))),
    ];
  }

  @override
  Future<PointsHistory> points() async {
    calls.add('points');
    await Future<void>.delayed(const Duration(milliseconds: 10));
    final at = DateTime.now().subtract(const Duration(hours: 2));
    return PointsHistory(total: 25, entries: [
      PointsEntry(id: 2, delta: 15, reason: 'margin', ref: 'done-1', refLabel: 'Smashers vs Shuttlers', at: at),
      PointsEntry(id: 1, delta: 10, reason: 'winner', ref: 'done-1', refLabel: 'Smashers vs Shuttlers', at: at),
    ]);
  }

  @override
  Future<Me> me() async {
    final m = await super.me();
    return Me(user: m.user, points: 25, stamps: const [], registrations: const [], predictions: serverPicks);
  }
}

/// ScoredApi whose fixtures only arrive when [gate] completes (/v1/me lands first, as on a slow network).
class SlowFixturesApi extends ScoredApi {
  final gate = Completer<void>();
  @override
  Future<List<Fixture>> fixtures() async {
    calls.add('fixtures');
    await gate.future;
    return fixtureList;
  }
}

Future<AppStore> launch(WidgetTester tester, FakeApi api, {AppTab tab = AppTab.predict, Size size = const Size(390, 844)}) async {
  await tester.binding.setSurfaceSize(size);
  tester.view.padding = const FakeViewPadding(top: 47 * 3, bottom: 34 * 3);
  tester.view.devicePixelRatio = 3;
  tester.view.physicalSize = size * 3;
  SharedPreferences.setMockInitialValues({});
  final store = await AppStore.create(api: api);
  await tester.pumpWidget(UrjaApp(store: store, qa: QaParams(intro: IntroMode.none, tab: tab)));
  return store;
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
  await tester.pump(const Duration(seconds: 7));
}

Finder inCard(Finder f) => find.descendant(of: find.byType(FaceOffCard), matching: f);

void main() {
  setUp(() => BootController.precacheEnabled = false);

  test('every sport has its own surface; turf only for football, cricket and hockey', () {
    const sports = ['football', 'cricket', 'hockey', 'kabaddi', 'basketball', 'volleyball', 'tennis', 'badminton', 'table-tennis', 'chess',
        'athletics', 'shooting'];
    final surfaces = sports.map(surfaceFor).toList();
    expect(surfaces, isNot(contains(Surface.plain)));
    expect(surfaces.toSet().length, sports.length);
    for (final s in sports) {
      expect(surfaceFor(s).isTurf, ['football', 'cricket', 'hockey'].contains(s), reason: s);
    }
    expect(surfaceFor('archery'), Surface.plain);
  });

  test('standing words: leading in indigo, trailing muted, awaiting kick-off', () {
    final now = DateTime.now();
    FixtureLive l(FxStatus s, int h, int a) => FixtureLive(id: 'x', status: s, homeScore: h, awayScore: a, updatedAt: now);
    expect(standingOf(l(FxStatus.live, 21, 18), Side.home), Standing.leading);
    expect(standingOf(l(FxStatus.live, 21, 18), Side.away), Standing.trailing);
    expect(standingOf(l(FxStatus.live, 3, 3), Side.away), Standing.level);
    expect(standingOf(l(FxStatus.scheduled, 0, 0), Side.home), Standing.awaiting);
    expect(standingWords(Standing.leading).$2, C.indigo);
    expect(standingWords(Standing.trailing).$2, C.muted);
    expect(standingWords(Standing.awaiting).$1, 'Awaiting kick-off');
  });

  testWidgets('signed out: a half tap goes pending and the gate reads "Sign in to lock in Falcons"; cancel clears it', (tester) async {
    final api = FakeApi();
    final store = await launch(tester, api);
    await pumpFor(tester, const Duration(seconds: 2));
    expect(inCard(find.text('Falcons')), findsWidgets);
    await tester.tap(inCard(find.text('Falcons')).first);
    await pumpFor(tester, const Duration(milliseconds: 800));
    expect(find.text('Sign in to lock in Falcons'), findsOneWidget);
    expect(store.picks.stateOf('open-1').pendingSide, Side.home);
    expect(api.calls.where((c) => c.startsWith('put:')), isEmpty, reason: 'nothing is sent before sign-in');
    rootNavigatorKey.currentState!.pop();
    await pumpFor(tester, const Duration(milliseconds: 800));
    expect(store.picks.stateOf('open-1').pendingSide, isNull, reason: 'cancel reverts the pending half');
    await tearDownApp(tester, store);
  });

  testWidgets('signed out → sign in from the gate: the pick then saves automatically', (tester) async {
    final api = FakeApi();
    final store = await launch(tester, api);
    await pumpFor(tester, const Duration(seconds: 2));
    await tester.tap(inCard(find.text('Titans')).first);
    await pumpFor(tester, const Duration(milliseconds: 800));
    expect(find.text('Sign in to lock in Titans'), findsOneWidget);
    final signing = store.signInDev('dev@thapar.edu');
    await pumpFor(tester, const Duration(milliseconds: 300));
    await signing;
    rootNavigatorKey.currentState!.pop(true);
    await pumpFor(tester, const Duration(seconds: 1));
    expect(api.calls, contains('put:open-1:away:null'));
    expect(store.picks.stateOf('open-1').confirmed, const Pick(Side.away));
    await tearDownApp(tester, store);
  });

  testWidgets('Undo after a first pick sends a DELETE; margins toggle; one request in flight', (tester) async {
    final api = FakeApi();
    final store = await launch(tester, api);
    await tester.runAsync(() => store.signInDev('dev@thapar.edu'));
    await pumpFor(tester, const Duration(seconds: 2));
    await tester.tap(inCard(find.text('Falcons')).first);
    await pumpFor(tester, const Duration(milliseconds: 400));
    expect(store.picks.stateOf('open-1').phase, PickPhase.saved);
    expect(inCard(find.text('Saved')), findsOneWidget);
    // Undo restores "no pick": a DELETE
    await tester.tap(inCard(find.text('Undo')));
    await pumpFor(tester, const Duration(milliseconds: 400));
    expect(api.calls.last, 'delete:open-1');
    expect(store.picks.stateOf('open-1').desired, isNull);
    expect(inCard(find.textContaining('Undone')), findsOneWidget);

    // a margin needs a side first: nothing is sent, the slip says so
    final before = api.calls.length;
    await tester.tap(inCard(find.text('2')));
    await pumpFor(tester, const Duration(milliseconds: 300));
    expect(api.calls.length, before);
    expect(inCard(find.text('Pick a winner first')), findsOneWidget);

    // team, margin, re-tap margin (clears), held so only one request is ever in flight
    api.holdPicks = true;
    final start = api.calls.length;
    await tester.tap(inCard(find.text('Titans')).first);
    await tester.pump();
    await tester.tap(inCard(find.text('3')));
    await tester.pump();
    await tester.tap(inCard(find.text('3')));
    await tester.pump();
    expect(api.calls.skip(start).where((c) => c.startsWith('put:')).length, 1, reason: 'one request in flight');
    expect(store.picks.stateOf('open-1').desired, const Pick(Side.away));
    while (api.held.isNotEmpty) {
      api.held.removeAt(0).complete();
      await tester.pump();
      await tester.pump();
    }
    await pumpFor(tester, const Duration(milliseconds: 400));
    expect(store.picks.stateOf('open-1').confirmed, const Pick(Side.away), reason: 'the server ends on the last tap');
    expect(api.serverPicks.single.margin, isNull);
    await tearDownApp(tester, store);
  });

  testWidgets('a 409 plays the shutter, locks the card and the pager retires it', (tester) async {
    final api = FakeApi();
    final store = await launch(tester, api);
    await tester.runAsync(() => store.signInDev('dev@thapar.edu'));
    await pumpFor(tester, const Duration(seconds: 2));
    api.pickResults.add(ApiException(409, 'locked'));
    await tester.tap(inCard(find.text('Falcons')).first);
    await pumpFor(tester, const Duration(milliseconds: 300));
    expect(store.picks.stateOf('open-1').locked, isTrue);
    expect(find.text('Kick-off passed. Picks are closed.'), findsOneWidget);
    await pumpFor(tester, const Duration(milliseconds: 600));
    expect(inCard(find.text('Picks closed')), findsOneWidget, reason: 'the shutter reopened on the locked state');
    await pumpFor(tester, const Duration(seconds: 2));
    expect(find.byType(FaceOffCard), findsNothing, reason: 'the only open card was retired');
    expect(find.text('Nothing to call right now'), findsOneWidget);
    await tearDownApp(tester, store);
  });

  testWidgets('points that arrive while Predict is open play the "+25" stamp, roll the counter and clear the badge', (tester) async {
    final api = ScoredApi();
    final store = await launch(tester, api);
    await pumpFor(tester, const Duration(seconds: 1));
    var badgePeak = 0;
    store.unseenPoints.addListener(() => badgePeak = store.unseenPoints.value > badgePeak ? store.unseenPoints.value : badgePeak);
    await tester.runAsync(() => store.signInDev('dev@thapar.edu'));
    await tester.pump();
    expect(badgePeak, 25, reason: 'the ledger produced a +25 badge');
    expect(store.unseenPoints.value, 0, reason: 'Predict is open, so the badge clears at once');
    expect(store.cache.getInt(PrefKeys.lastSeenLedgerId), 2);
    await pumpFor(tester, const Duration(milliseconds: 400)); // the section grows in
    expect(find.text('Just scored'), findsOneWidget);
    expect(find.byType(JustScoredCard), findsOneWidget);
    // the stamp waits 650 ms for the tab to settle (a real timer here: it was scheduled inside runAsync)
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 900)));
    await pumpFor(tester, const Duration(seconds: 2));
    expect(find.descendant(of: find.byType(JustScoredCard), matching: find.text('+25')), findsOneWidget);
    await tearDownApp(tester, store);
  });

  test('long names: one shared size per card, and no word ever breaks', () {
    // the real half at 390 is 171 wide; at 360 it is ~157 (minus the 54 of padding either way)
    for (final maxW in [171.0 - 54, 157.5 - 54, 100.0]) {
      for (final (home, away) in [('Thunderbolts XI', 'Chandigarh Challengers'), ('R. Gill', 'A. Sharma'), ('Strikers', 'Mavericks'), ('Supercalifragilistic', 'X')]) {
        final style = fitNamePair(home, away, maxW);
        expect(style.fontSize, lessThanOrEqualTo(fitNameSize(home, maxW)));
        expect(style.fontSize, lessThanOrEqualTo(fitNameSize(away, maxW)));
        for (final word in '$home $away'.split(' ')) {
          final tp = TextPainter(text: TextSpan(text: word, style: style), textDirection: TextDirection.ltr)..layout();
          expect(tp.width, lessThanOrEqualTo(maxW), reason: '"$word" at ${style.fontSize} must fit $maxW whole');
          tp.dispose();
        }
      }
    }
  });

  testWidgets('a 360×780 phone: long names, the slip and the meta all fit with no overflow', (tester) async {
    final now = DateTime.now();
    final api = FakeApi(fixtures: [
      Fixture(id: 'long-1', sportId: 'football', stage: 'Quarterfinal', home: 'Thunderbolts XI', away: 'Chandigarh Challengers', venue: 'Main ground',
          startsAt: now.add(const Duration(hours: 3)), status: FxStatus.scheduled, homeScore: 0, awayScore: 0, predictable: true, updatedAt: now),
    ]);
    final store = await launch(tester, api, size: const Size(360, 780));
    await tester.runAsync(() => store.signInDev('dev@thapar.edu'));
    await pumpFor(tester, const Duration(seconds: 2));
    expect(tester.takeException(), isNull);
    final card = tester.getRect(find.byType(FaceOffCard));
    // the four margin chips sit inside the card with gaps
    final chips = [for (final m in margins) tester.getRect(inCard(find.text(m)))];
    for (final r in chips) {
      expect(r.left, greaterThanOrEqualTo(card.left));
      expect(r.right, lessThanOrEqualTo(card.right));
    }
    // both names render at one size
    final names = [
      for (final n in ['Thunderbolts XI', 'Chandigarh Challengers']) tester.widget<Text>(inCard(find.text(n)).first).style!.fontSize,
    ];
    expect(names[0], names[1]);
    // tap a team and a margin at this width: still no overflow
    await tester.tap(inCard(find.text('Thunderbolts XI')).first);
    await pumpFor(tester, const Duration(milliseconds: 400));
    await tester.tap(inCard(find.text('4+')));
    await pumpFor(tester, const Duration(milliseconds: 600));
    expect(tester.takeException(), isNull);
    expect(store.picks.stateOf('long-1').confirmed, const Pick(Side.home, '4+'));
    await tearDownApp(tester, store);
  });

  testWidgets('the "+25" stamp waits for its card when /v1/me lands before the fixtures', (tester) async {
    final api = SlowFixturesApi();
    final store = await launch(tester, api);
    await pumpFor(tester, const Duration(milliseconds: 500));
    await tester.runAsync(() => store.signInDev('dev@thapar.edu'));
    await pumpFor(tester, const Duration(milliseconds: 1500));
    expect(store.unseenPoints.value, 0, reason: 'Predict is open, so the badge clears');
    expect(find.text('Just scored'), findsNothing, reason: 'no heading over empty space');
    expect(find.byType(JustScoredCard), findsNothing);
    api.gate.complete();
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 50)));
    await pumpFor(tester, const Duration(milliseconds: 200));
    expect(find.text('Just scored'), findsOneWidget);
    expect(find.descendant(of: find.byType(JustScoredCard), matching: find.text('+25')), findsNothing, reason: 'the stamp lands after the card is in');
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 900)));
    await pumpFor(tester, const Duration(seconds: 2));
    expect(find.descendant(of: find.byType(JustScoredCard), matching: find.text('+25')), findsOneWidget);
    await tearDownApp(tester, store);
  });

  testWidgets('a gated pick keeps its card in place; "Just scored" then lands above the pager, as on a cold load', (tester) async {
    final api = ScoredApi();
    final store = await launch(tester, api);
    await pumpFor(tester, const Duration(seconds: 2));
    final before = tester.getRect(find.byType(FaceOffCard)).top;
    await tester.tap(inCard(find.text('Titans')).first);
    await pumpFor(tester, const Duration(milliseconds: 800));
    expect(find.text('Sign in to lock in Titans'), findsOneWidget);
    await tester.runAsync(() => store.signInDev('dev@thapar.edu'));
    rootNavigatorKey.currentState!.pop(true);
    await pumpFor(tester, const Duration(seconds: 1));
    expect(api.calls, contains('put:open-1:away:null'));
    // while the pick is fresh (Saved, Undo open) nothing moves the card
    expect(tester.getRect(find.byType(FaceOffCard)).top, before, reason: 'the acted-on card did not jump');
    expect(find.byType(JustScoredCard, skipOffstage: false), findsNothing, reason: 'held until the pick settles');
    // once the Undo window is over, the result grows in above the pager, in the same place as a cold load
    await pumpFor(tester, const Duration(seconds: 6));
    final fresh = find.byType(JustScoredCard, skipOffstage: false);
    expect(fresh, findsOneWidget);
    expect(tester.getRect(fresh).bottom, lessThan(tester.getRect(find.byType(FaceOffCard)).top));
    expect(find.text('Predict'), findsOneWidget);
    expect(tester.getRect(find.text('Predict')).top, greaterThanOrEqualTo(0), reason: 'the title stays in view');
    await tearDownApp(tester, store);
  });

  testWidgets('an earlier card locking by clock off screen never swaps the card under the thumb', (tester) async {
    final now = DateTime.now();
    Fixture open(String id, String home, String away, Duration inT) => Fixture(id: id, sportId: 'chess', stage: 'Round 1', home: home, away: away,
        venue: 'Hall', startsAt: now.add(inT), status: FxStatus.scheduled, homeScore: 0, awayScore: 0, predictable: true, updatedAt: now);
    final api = FakeApi(fixtures: [
      open('a', 'Strikers', 'Mavericks', const Duration(minutes: 1)),
      open('b', 'Falcons', 'Titans', const Duration(hours: 2)),
      open('c', 'Gill', 'Sharma', const Duration(hours: 3)),
      open('d', 'Hawks', 'Comets', const Duration(hours: 5)),
    ]);
    final store = await launch(tester, api);
    await pumpFor(tester, const Duration(seconds: 2));
    // swipe to the third card
    for (var i = 0; i < 2; i++) {
      await tester.fling(find.byType(PageView), const Offset(-300, 0), 1500);
      await pumpFor(tester, const Duration(milliseconds: 800));
    }
    String centred() {
      final cards = find.byType(FaceOffCard).evaluate().map((e) => e.widget as FaceOffCard).toList();
      return cards.firstWhere((c) => (tester.getCenter(find.byWidget(c)).dx - 195).abs() < 40).fixtureId;
    }
    expect(centred(), 'c');
    // kick-off passes for the first card (two pages away, off screen), then an unrelated update rebuilds the page
    store.clock.offset = const Duration(minutes: 2);
    store.fixtures.value = [...store.fixtures.value];
    await tester.pump();
    expect(centred(), 'c', reason: 'the rebuild frame keeps the same card');
    await pumpFor(tester, const Duration(seconds: 1));
    expect(centred(), 'c', reason: 'the locked card left without moving this one');
    expect(find.text('3 open'), findsOneWidget);
    expect(tester.takeException(), isNull);
    await tearDownApp(tester, store);
  });
}
