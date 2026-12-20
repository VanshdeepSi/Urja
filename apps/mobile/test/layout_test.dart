// Integration layout sweep: the login page and every tab (top and scrolled to the end) on small
// phones and at the largest text scale we allow (1.3). Any layout error anywhere fails the test.
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:urja/app/app.dart';
import 'package:urja/app/boot.dart';
import 'package:urja/app/qa.dart';
import 'package:urja/core/tokens.dart';
import 'package:urja/data/models.dart';
import 'package:urja/data/store.dart';
import 'fake_api.dart';

/// Long names, a no-teams fixture, a final and a cancelled one: the shapes that break layouts.
List<Fixture> _hardFixtures() {
  final now = DateTime.now();
  return [
    Fixture(id: 'live-1', sportId: 'football', stage: 'Group round', home: 'Mechanical Engineering', away: 'Hostel J Thunderbolts',
        venue: 'Football ground', startsAt: now.subtract(const Duration(minutes: 30)), status: FxStatus.live, homeScore: 187, awayScore: 203,
        predictable: true, updatedAt: now),
    Fixture(id: 'live-2', sportId: 'chess', stage: 'Round 2', venue: 'Seminar hall', startsAt: now.subtract(const Duration(minutes: 10)),
        status: FxStatus.live, homeScore: 0, awayScore: 0, predictable: false, updatedAt: now),
    Fixture(id: 'open-1', sportId: 'football', stage: 'Semifinal', home: 'Electronics & Communication', away: 'Biotechnology Titans',
        venue: 'Main ground', startsAt: now.add(const Duration(hours: 2)), status: FxStatus.scheduled, homeScore: 0, awayScore: 0,
        predictable: true, updatedAt: now),
    Fixture(id: 'open-2', sportId: 'chess', stage: 'Quarterfinal', home: 'R. Gill', away: 'A. Sharma', venue: 'Seminar hall',
        startsAt: now.add(const Duration(hours: 3)), status: FxStatus.scheduled, homeScore: 0, awayScore: 0, predictable: true, updatedAt: now),
    Fixture(id: 'fin-1', sportId: 'football', stage: 'Group round', home: 'Falcons', away: 'Wolves', venue: 'Football ground',
        startsAt: now.subtract(const Duration(hours: 26)), status: FxStatus.finished, homeScore: 2, awayScore: 1, predictable: true, updatedAt: now),
    Fixture(id: 'can-1', sportId: 'chess', stage: 'Exhibition', home: 'Aces', away: 'Spikers', venue: 'Seminar hall',
        startsAt: now.subtract(const Duration(hours: 5)), status: FxStatus.cancelled, homeScore: 0, awayScore: 0, predictable: false, updatedAt: now),
  ];
}

Future<void> _pumpFor(WidgetTester tester, Duration total) async {
  for (var t = Duration.zero; t < total; t += const Duration(milliseconds: 100)) {
    await tester.pump(const Duration(milliseconds: 100));
  }
}

void main() {
  setUp(() => BootController.precacheEnabled = false);

  const cases = [(Size(320, 568), 1.3), (Size(360, 640), 1.3), (Size(390, 844), 1.3), (Size(390, 844), 1.0)];
  for (final signedIn in [false, true]) {
    for (final (size, scale) in cases) {
      testWidgets('${signedIn ? 'Every tab' : 'Login'} lays out at ${size.width.toInt()}×${size.height.toInt()}, text ×$scale',
          (tester) async {
        final errors = <FlutterErrorDetails>[];
        final prior = FlutterError.onError;
        FlutterError.onError = errors.add;
        addTearDown(() => FlutterError.onError = prior);
        await tester.binding.setSurfaceSize(size);
        tester.view.devicePixelRatio = 3;
        tester.view.physicalSize = size * 3;
        tester.view.padding = const FakeViewPadding(top: 47 * 3, bottom: 34 * 3);
        tester.platformDispatcher.textScaleFactorTestValue = scale;
        addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
        addTearDown(tester.view.reset);
        SharedPreferences.setMockInitialValues({});
        final api = FakeApi(fixtures: _hardFixtures());
        final store = await AppStore.create(api: api);
        await tester.pumpWidget(UrjaApp(store: store, qa: const QaParams(intro: IntroMode.none)));
        await _pumpFor(tester, const Duration(seconds: 2));
        if (signedIn) {
          await tester.runAsync(() => store.signInDev('dev@thapar.edu'));
          await _pumpFor(tester, const Duration(seconds: 1));
        } else {
          expect(find.text('Log in to URJA'), findsOneWidget);
        }
        for (final tab in signedIn ? AppTab.values : const <AppTab>[]) {
          store.dock.select(tab, haptic: false);
          await _pumpFor(tester, const Duration(milliseconds: 800));
          // scroll the active tab to its end, then back
          final scrollables = find.byWidgetPredicate((w) => w is Scrollable && w.axisDirection == AxisDirection.down);
          for (final e in scrollables.evaluate()) {
            final state = (e as StatefulElement).state as ScrollableState;
            final p = state.position;
            if (!p.hasContentDimensions || p.maxScrollExtent <= 0) continue;
            p.jumpTo(p.maxScrollExtent);
            await tester.pump(const Duration(milliseconds: 200));
            p.jumpTo(p.minScrollExtent);
            await tester.pump(const Duration(milliseconds: 200));
          }
          await _pumpFor(tester, const Duration(milliseconds: 400));
        }
        FlutterError.onError = prior;
        final messages = [for (final e in errors) '${e.exceptionAsString().split('\n').first} @ ${RegExp(r'[a-z_]+\.dart:\d+').allMatches(e.toString()).map((m) => m.group(0)).take(4).join(' < ')}|${e.toString().split('\n').where((l) => l.contains('←')).take(1).join()}'];
        expect(messages, isEmpty);
        await tester.pumpWidget(const SizedBox());
        store.dispose();
        await tester.pump(const Duration(seconds: 1));
      });
    }
  }
}
