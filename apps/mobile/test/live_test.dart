// Live and Match: fixture views, stream actions, score update isolation, and match details.
import 'package:flutter/rendering.dart' show RenderParagraph;
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:urja/app/boot.dart';
import 'package:urja/core/format.dart';
import 'package:urja/core/tokens.dart';
import 'package:urja/core/type.dart';
import 'package:urja/data/api.dart';
import 'package:urja/data/models.dart';
import 'package:urja/data/store.dart';
import 'package:urja/features/live/live_card.dart';
import 'package:urja/features/live/live_page.dart';
import 'package:urja/features/live/match_page.dart';
import 'package:urja/features/live/timeline.dart';
import 'package:urja/ui/odometer.dart';
import 'package:urja/ui/pressable.dart';
import 'fake_api.dart';

const sports = [
  Sport(id: 'football', name: 'Football', kind: 'team', venue: 'Football ground', blurb: ''),
  Sport(id: 'kabaddi', name: 'Kabaddi', kind: 'team', venue: 'Indoor court', blurb: ''),
  Sport(id: 'athletics', name: 'Athletics', kind: 'individual', venue: 'Athletics track', blurb: ''),
  Sport(id: 'shooting', name: 'Shooting', kind: 'individual', venue: 'Shooting range', blurb: ''),
];

Fixture fx(String id, String sport, Duration from, FxStatus status, {String? home, String? away, String stage = 'Group round', int hs = 0, int as = 0, bool predictable = false, String? streamUrl}) {
  final now = DateTime.now();
  return Fixture(id: id, sportId: sport, stage: stage, home: home, away: away, venue: 'Ground', startsAt: now.add(from), status: status,
      homeScore: hs, awayScore: as, streamUrl: streamUrl, predictable: predictable, updatedAt: now);
}

List<Fixture> schedule() => [
      fx('e-final', 'football', const Duration(hours: -26), FxStatus.finished, home: 'Falcons', away: 'Wolves', hs: 2, as: 1),
      fx('e-cancel', 'football', const Duration(hours: -5), FxStatus.cancelled, home: 'Aces', away: 'Spikers'),
      fx('l-fb', 'football', const Duration(minutes: -40), FxStatus.live, home: 'Wolves', away: 'Panthers', hs: 1),
      fx('l-kb', 'kabaddi', const Duration(minutes: -30), FxStatus.live, home: 'Raiders', away: 'Bulls', hs: 21, as: 18),
      fx('u-late', 'football', const Duration(minutes: -5), FxStatus.scheduled, home: 'Late', away: 'Starters'),
      fx('u-next', 'football', const Duration(hours: 2), FxStatus.scheduled, home: 'Falcons', away: 'Titans', predictable: true),
      fx('u-cancel', 'kabaddi', const Duration(hours: 3), FxStatus.cancelled, home: 'Bulls', away: 'Panthers'),
      fx('u-relay', 'athletics', const Duration(hours: 26), FxStatus.scheduled, stage: '4 × 100 m relay'),
    ]..sort((a, b) => a.startsAt.compareTo(b.startsAt));

Future<AppStore> loadedStore(WidgetTester tester, {List<Fixture>? fixtures}) async {
  SharedPreferences.setMockInitialValues({});
  final api = FakeApi(fixtures: fixtures ?? schedule(), sports: sports);
  final store = await AppStore.create(api: api);
  await tester.runAsync(() => store.loadPublic());
  return store;
}

Future<void> pumpPage(WidgetTester tester, AppStore store, Widget page) async {
  await tester.binding.setSurfaceSize(const Size(390, 844));
  await tester.pumpWidget(AppScope(store: store, child: MaterialApp(home: Material(color: C.ink, child: page))));
  await tester.pump(const Duration(milliseconds: 50));
}

Future<void> tearDown(WidgetTester tester, AppStore store) async {
  await tester.pumpWidget(const SizedBox());
  store.dispose();
  await tester.pump(const Duration(seconds: 1));
}

/// Events per call, in order: a list of ScoreEvents (newest first) or an Object to throw.
class TimelineApi extends FakeApi {
  TimelineApi({super.fixtures, super.sports});
  final script = <Object>[];
  final afters = <int?>[];
  @override
  Future<FixtureEvents> events(String fixtureId, {int? after, int limit = 100}) async {
    afters.add(after);
    await Future<void>.delayed(const Duration(milliseconds: 10));
    final next = script.isEmpty ? const <ScoreEvent>[] : script.removeAt(0);
    if (next is List<ScoreEvent>) return FixtureEvents(fixtureList.firstWhere((f) => f.id == fixtureId), next);
    throw next;
  }
}

Iterable<String> ids(List<DayGroup<Fixture>> groups) => groups.expand((g) => g.items).map((f) => f.id);

Finder control(String label) => find.byWidgetPredicate((w) => w is Pressable && w.semanticLabel == label);

void main() {
  setUp(() => BootController.precacheEnabled = false);

  group('LiveSchedule', () {
    test('splits around now: earlier results, on air, upcoming (late kick-offs and future cancellations stay below)', () {
      final s = LiveSchedule.of(schedule(), DateTime.now());
      expect(ids(s.earlier), ['e-final', 'e-cancel'], reason: 'time order, the newest nearest now');
      expect([for (final f in s.live) f.id], ['l-fb', 'l-kb']);
      expect(ids(s.upcoming), ['u-late', 'u-next', 'u-cancel', 'u-relay']);
      expect(s.next?.id, 'u-late', reason: 'the next fixture that will actually be played');
      expect(s.total, 8);
    });

    test('groups by local day in order, and the next card skips cancelled fixtures', () {
      final now = DateTime.now();
      final list = [
        fx('a', 'kabaddi', const Duration(hours: 1), FxStatus.cancelled, home: 'A', away: 'B'),
        fx('b', 'kabaddi', const Duration(hours: 49), FxStatus.scheduled, home: 'C', away: 'D'),
        fx('c', 'kabaddi', const Duration(hours: 50), FxStatus.scheduled, home: 'E', away: 'F'),
      ];
      final s = LiveSchedule.of(list, now);
      expect(s.next?.id, 'b');
      expect(ids(s.upcoming), ['a', 'b', 'c'], reason: 'the schedule includes the next fixture even when Live features it');
      expect(s.total, 3);
      expect(s.upcoming.length, greaterThanOrEqualTo(2), reason: '+1 h and +50 h are on different days');
      expect(s.upcoming.last.label, isNot('Today'));
    });

    test('a sport filter keeps only that sport; an empty filter is empty', () {
      final s = LiveSchedule.of(schedule(), DateTime.now(), sportId: 'kabaddi');
      expect([for (final f in s.live) f.id], ['l-kb']);
      expect(ids(s.upcoming), ['u-cancel']);
      expect(s.next, isNull, reason: 'the only upcoming kabaddi fixture is cancelled');
      expect(LiveSchedule.of(schedule(), DateTime.now(), sportId: 'shooting').isEmpty, isTrue);
    });

    test('the filter bar lists only sports that have fixtures, in API order; live sports can go first', () {
      expect([for (final s in sportsWithFixtures(sports, schedule())) s.id], ['football', 'kabaddi', 'athletics']);
      final onlyKabaddiLive = [for (final f in schedule()) if (f.id != 'l-fb') f];
      expect([for (final s in sportsWithFixtures(sports, onlyKabaddiLive, liveFirst: true)) s.id], ['kabaddi', 'football', 'athletics']);
    });
  });

  group('LivePage', () {
    testWidgets('Live, Schedule and Results are separate views that open at the top', (tester) async {
      final store = await loadedStore(tester);
      await pumpPage(tester, store, const LivePage());
      expect(find.byType(LiveCard), findsNWidgets(2));
      expect(find.text('Falcons vs Titans'), findsNothing);

      await tester.tap(control('Schedule'));
      await tester.pumpAndSettle();
      expect(find.byType(LiveCard), findsNothing);
      expect(find.text('Falcons vs Titans'), findsOneWidget);
      expect(find.text('Aces vs Spikers'), findsNothing);

      await tester.tap(control('Results'));
      await tester.pumpAndSettle();
      expect(find.text('Aces vs Spikers'), findsOneWidget);
      expect(find.text('Falcons vs Titans'), findsNothing);

      await tester.tap(control('Live'));
      await tester.pumpAndSettle();
      expect(find.byType(LiveCard), findsNWidgets(2));
      await tearDown(tester, store);
    });

    testWidgets('cancelled fixtures are struck through in their schedule or result view', (tester) async {
      final store = await loadedStore(tester);
      await pumpPage(tester, store, const LivePage());

      await tester.tap(control('Schedule'));
      await tester.pumpAndSettle();
      expect(find.text('Cancelled'), findsOneWidget);
      expect(tester.widget<Text>(find.text('Bulls vs Panthers')).style?.decoration, TextDecoration.lineThrough);

      await tester.tap(control('Results'));
      await tester.pumpAndSettle();
      expect(find.text('Cancelled'), findsOneWidget);
      expect(tester.widget<Text>(find.text('Aces vs Spikers')).style?.decoration, TextDecoration.lineThrough);
      await tearDown(tester, store);
    });

    testWidgets('a published stream has a separate Watch action on the live card', (tester) async {
      const launcher = MethodChannel('plugins.flutter.io/url_launcher');
      final messenger = TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
      final calls = <MethodCall>[];
      messenger.setMockMethodCallHandler(launcher, (call) async {
        calls.add(call);
        return true;
      });
      addTearDown(() => messenger.setMockMethodCallHandler(launcher, null));

      final store = await loadedStore(tester, fixtures: [
        fx('watch', 'football', Duration.zero, FxStatus.live, home: 'Falcons', away: 'Titans', streamUrl: 'https://example.com/match'),
        fx('scores', 'kabaddi', Duration.zero, FxStatus.live, home: 'Raiders', away: 'Bulls', streamUrl: '/missing'),
      ]);
      await pumpPage(tester, store, const LivePage());
      final watch = control('Watch stream for Falcons vs Titans');
      expect(watch, findsOneWidget);
      expect(control('Watch stream for Raiders vs Bulls'), findsNothing);
      expect(calls, isEmpty);
      await tester.tap(watch);
      await tester.pump();
      expect(calls.single.method, 'launch');
      expect(calls.single.arguments['url'], 'https://example.com/match');
      expect(calls.single.arguments['useWebView'], isFalse);
      await tearDown(tester, store);
    });

    testWidgets('a poll that moves one score rebuilds only that fixture (counting builder), never the page', (tester) async {
      final store = await loadedStore(tester);
      final counts = <String, int>{};
      LiveCard.debugOnBuild = (id) => counts[id] = (counts[id] ?? 0) + 1;
      addTearDown(() => LiveCard.debugOnBuild = null);
      await pumpPage(tester, store, const LivePage());
      expect(counts.keys, containsAll(['l-fb', 'l-kb']));
      counts.clear();
      final pageBuilds = LivePage.debugScheduleBuilds;

      final now = DateTime.now();
      store.applyLive(LiveSnapshot(serverNow: now, liveCount: 2, fixtures: [
        for (final f in store.fixtures.value)
          f.id == 'l-kb'
              ? FixtureLive(id: f.id, status: f.status, homeScore: 23, awayScore: 18, lastEventId: 9, updatedAt: now)
              : FixtureLive.of(f, lastEventId: store.live(f.id).value.lastEventId),
      ]));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 700));
      expect(counts['l-kb'], greaterThanOrEqualTo(1));
      expect(counts['l-fb'], isNull, reason: 'the other live card did not rebuild');
      expect(LivePage.debugScheduleBuilds, pageBuilds, reason: 'the schedule did not rebuild');
      expect(find.byWidgetPredicate((w) => w is Odometer && w.value == 23), findsOneWidget);
      await tearDown(tester, store);
    });

    testWidgets('long names stay on their own score rows', (tester) async {
      const longHome = 'Hostel J Thunderbolts Extraordinaire', longAway = 'Mechanical Engineering Warriors XI';
      final store = await loadedStore(tester, fixtures: [
        fx('l-long', 'football', const Duration(minutes: -20), FxStatus.live, home: longHome, away: longAway, hs: 187, as: 203),
        fx('l-kb', 'kabaddi', const Duration(minutes: -30), FxStatus.live, home: 'Raiders', away: 'Bulls', hs: 21, as: 18),
      ]);
      await pumpPage(tester, store, const LivePage());
      final long = tester.widget<Text>(find.text(longHome));
      expect(long.maxLines, 1, reason: 'stacked: the name has its own row');
      expect(tester.getTopLeft(find.text(longAway)).dy, greaterThan(tester.getTopLeft(find.text(longHome)).dy), reason: 'away sits under home');
      expect(tester.takeException(), isNull);
      await tearDown(tester, store);
    });

    testWidgets('text scale 1.3: the card grows so its meta lines keep their descenders (nothing clipped)', (tester) async {
      final store = await loadedStore(tester);
      Future<double> cardHeight(double scale) async {
        await tester.binding.setSurfaceSize(const Size(390, 844));
        await tester.pumpWidget(AppScope(
          store: store,
          child: MaterialApp(
            home: MediaQuery(
              data: MediaQueryData(size: const Size(390, 844), textScaler: TextScaler.linear(scale)),
              child: Material(color: C.ink, child: LivePage()),
            ),
          ),
        ));
        await tester.pump(const Duration(milliseconds: 50));
        expect(tester.takeException(), isNull);
        // The venue text uses the system text scale.
        final meta = find.text('Ground').first;
        final para = tester.renderObject<RenderParagraph>(meta);
        final want = TextPainter(text: TextSpan(text: 'Ground', style: T.caption), textScaler: TextScaler.linear(scale), textDirection: TextDirection.ltr)..layout();
        expect(para.size.height, greaterThanOrEqualTo(want.height - .01), reason: 'the meta line is not squeezed (its glyphs would be clipped)');
        final card = tester.getRect(find.byType(LiveCard).first);
        expect(tester.getRect(meta).bottom, lessThanOrEqualTo(card.bottom - 8), reason: 'the line sits inside the card padding');
        want.dispose();
        return card.height;
      }

      final normal = await cardHeight(1.0);
      expect(await cardHeight(1.3), greaterThan(normal));
      await tearDown(tester, store);
    });

    testWidgets('sport filters include live counts in their accessible labels', (tester) async {
      final store = await loadedStore(tester);
      await pumpPage(tester, store, const LivePage());
      expect(find.bySemanticsLabel('Kabaddi, 1 live'), findsOneWidget);
      expect(find.bySemanticsLabel('Football, 1 live'), findsOneWidget);
      expect(find.bySemanticsLabel('Athletics'), findsOneWidget);
      await tearDown(tester, store);
    });

    testWidgets('filter: kabaddi shows its card; a sport with nothing on air shows the next fixture', (tester) async {
      final store = await loadedStore(tester);
      await pumpPage(tester, store, const LivePage());
      await tester.tap(find.bySemanticsLabel('Kabaddi, 1 live'));
      await tester.pumpAndSettle(const Duration(milliseconds: 50));
      expect(find.byType(LiveCard), findsOneWidget);
      expect(find.text('Wolves'), findsNothing);
      await tester.ensureVisible(find.bySemanticsLabel('Athletics'));
      await tester.pumpAndSettle();
      await tester.tap(find.bySemanticsLabel('Athletics'));
      await tester.pumpAndSettle(const Duration(milliseconds: 50));
      expect(find.text('No matches live right now'), findsOneWidget);
      expect(find.byType(LiveCard), findsOneWidget, reason: 'the next athletics fixture');
      await tearDown(tester, store);
    });

    testWidgets('a sport with only past matches can jump straight to its results', (tester) async {
      final store = await loadedStore(tester, fixtures: [
        ...schedule(),
        fx('e-shoot', 'shooting', const Duration(hours: -3), FxStatus.finished, stage: '10 m air rifle final'),
      ]..sort((a, b) => a.startsAt.compareTo(b.startsAt)));
      await pumpPage(tester, store, const LivePage());
      await tester.ensureVisible(find.bySemanticsLabel('Shooting'));
      await tester.pumpAndSettle(const Duration(milliseconds: 50));
      await tester.tap(find.bySemanticsLabel('Shooting'));
      await tester.pumpAndSettle(const Duration(milliseconds: 50));
      expect(find.text('No matches live right now'), findsOneWidget);
      await tester.tap(control('View results'));
      await tester.pumpAndSettle();
      final result = find.text('10 m air rifle final');
      expect(result, findsOneWidget);
      final list = tester.getRect(find.byType(CustomScrollView));
      expect(list.contains(tester.getCenter(result)), isTrue);
      await tearDown(tester, store);
    });
  });

  group('MatchTimeline', () {
    testWidgets('a failed incremental fetch is retried, so the newest event lands without another score change', (tester) async {
      SharedPreferences.setMockInitialValues({});
      final api = TimelineApi(fixtures: schedule(), sports: sports);
      final at = DateTime.now();
      api.script.add([ScoreEvent(id: 1, side: Side.home, delta: 2, label: 'Raid points', at: at, homeScore: 21, awayScore: 18)]);
      api.script.add(OfflineException('flaky'));
      api.script.add([ScoreEvent(id: 2, side: Side.home, delta: 2, label: 'Super raid', at: at, homeScore: 23, awayScore: 18)]);
      final store = await AppStore.create(api: api);
      await tester.runAsync(() => store.loadPublic());
      await pumpPage(tester, store, const SingleChildScrollView(child: MatchTimeline(fixtureId: 'l-kb')));
      await tester.pump(const Duration(milliseconds: 50));
      expect(find.text('Raid points'), findsOneWidget);

      // the poll moves the score: the incremental fetch fails once
      void poll(int home, int? lastEventId) => store.applyLive(LiveSnapshot(serverNow: DateTime.now(), liveCount: 2, fixtures: [
            for (final f in store.fixtures.value)
              f.id == 'l-kb'
                  ? FixtureLive(id: f.id, status: f.status, homeScore: home, awayScore: 18, lastEventId: lastEventId, updatedAt: at)
                  : FixtureLive.of(f, lastEventId: store.live(f.id).value.lastEventId),
          ]));
      poll(23, 2);
      await tester.pump(const Duration(milliseconds: 50));
      expect(api.afters, [null, 1]);
      expect(find.text('Super raid'), findsNothing);

      // later polls carry the same score (no notification): the backoff retry still fetches it
      poll(23, 2);
      await tester.pump(const Duration(milliseconds: 2100));
      await tester.pump(const Duration(milliseconds: 50));
      expect(api.afters, [null, 1, 1]);
      await tester.pump(const Duration(milliseconds: 400));
      expect(find.text('Super raid'), findsOneWidget);

      // once answered, poll ticks with the same state fetch nothing more
      store.net.value = store.net.value.copyWith(lastSync: DateTime.now());
      await tester.pump(const Duration(milliseconds: 50));
      expect(api.afters, [null, 1, 1]);
      await tearDown(tester, store);
    });
  });

  group('MatchPage', () {
    testWidgets('no teams: the stage, no score; cancelled: muted, "Cancelled", no timeline', (tester) async {
      final store = await loadedStore(tester);
      await pumpPage(tester, store, const MatchPage(fixtureId: 'u-relay'));
      await tester.pump(const Duration(milliseconds: 100));
      expect(find.text('4 × 100 m relay'), findsWidgets);
      expect(find.text('Score updates'), findsNothing, reason: 'nothing to list before the start');
      expect(find.text('When'), findsOneWidget);
      expect(find.text('Updates appear here once it starts.'), findsOneWidget);
      expect(find.text('Follow'), findsNothing, reason: 'no score to follow');

      await pumpPage(tester, store, const MatchPage(fixtureId: 'e-cancel'));
      await tester.pump(const Duration(milliseconds: 100));
      expect(find.text('Cancelled'), findsOneWidget);
      expect(find.text('Score updates'), findsNothing);
      await tearDown(tester, store);
    });

    testWidgets('live: the score, "Live", and Follow puts the fixture in the dock', (tester) async {
      final store = await loadedStore(tester);
      await pumpPage(tester, store, const MatchPage(fixtureId: 'l-kb', channel: ['l-fb', 'l-kb']));
      await tester.pump(const Duration(milliseconds: 100));
      expect(find.text('Raiders'), findsWidgets);
      expect(find.text('Next'), findsOneWidget, reason: 'the channel bar');
      expect(find.textContaining('Live · ', findRichText: true), findsOneWidget);
      await tester.tap(find.text('Follow'));
      await tester.pump(const Duration(milliseconds: 300));
      expect(store.followedLive.value, 'l-kb');
      await tester.pump(const Duration(seconds: 4)); // the toast leaves
      await tearDown(tester, store);
    });
  });
}
