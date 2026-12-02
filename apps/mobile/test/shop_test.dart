// The merch shop and the three leaderboard views: points only (no money words), redeem asks once and reserves, a
// reservation can be cancelled, and the views switch without losing the page.
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:urja/app/app.dart';
import 'package:urja/app/boot.dart';
import 'package:urja/app/qa.dart';
import 'package:urja/app/routes.dart';
import 'package:urja/data/models.dart';
import 'package:urja/data/store.dart';
import 'fake_api.dart';

Future<AppStore> _launch(WidgetTester tester, FakeApi api) async {
  await tester.binding.setSurfaceSize(const Size(390, 844));
  tester.view.devicePixelRatio = 3;
  tester.view.physicalSize = const Size(390 * 3, 844 * 3);
  SharedPreferences.setMockInitialValues({});
  final store = await AppStore.create(api: api);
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

Iterable<String> _visibleText(WidgetTester tester) sync* {
  for (final w in tester.widgetList(find.byType(RichText))) {
    yield (w as RichText).text.toPlainText();
  }
}

void main() {
  testWidgets('shop: redeem asks once, reserves, rolls the balance; cancel gives the points back', (tester) async {
    final api = FakeApi();
    final store = await _launch(tester, api);
    store.signInDev('dev@thapar.edu');
    await _pumpFor(tester, const Duration(seconds: 2));
    Routes.openShop();
    await _pumpFor(tester, const Duration(seconds: 2));
    expect(find.text('Merch shop'), findsOneWidget);
    expect(find.text('Sticker pack'), findsOneWidget);
    // never money or payment words
    final words = _visibleText(tester).join(' ').toLowerCase();
    for (final w in ['₹', 'rs.', 'price', 'pay', 'buy', 'cart', 'checkout']) {
      expect(words.contains(w), isFalse, reason: 'the shop must not say "$w"');
    }
    // the tee costs more than the balance: no Redeem, a "more to go" line instead
    expect(find.textContaining('more to go'), findsOneWidget);
    await tester.tap(find.text('Redeem'));
    await _pumpFor(tester, const Duration(seconds: 1));
    expect(find.text('Redeem the Sticker pack?'), findsOneWidget);
    expect(api.calls.where((c) => c.startsWith('redeem:')), isEmpty, reason: 'nothing is sent before the confirmation');
    await tester.tap(find.text('Redeem').last);
    await _pumpFor(tester, const Duration(seconds: 2));
    expect(api.calls, contains('redeem:stickers'));
    expect(find.text('Reserved · collect at the desk'), findsOneWidget);
    expect(api.shopState.balance, 30);
    // the toast sits over the lower cards for 3 s
    await _pumpFor(tester, const Duration(seconds: 4));
    await tester.ensureVisible(find.text('Cancel'));
    await tester.pump(const Duration(milliseconds: 500));
    await tester.tap(find.text('Cancel'));
    await _pumpFor(tester, const Duration(seconds: 2));
    expect(api.calls, contains('cancel:stickers'));
    expect(api.shopState.balance, 60);
    await _pumpFor(tester, const Duration(seconds: 4)); // the toast's timer
    await _tearDown(tester, store);
  });

  testWidgets('leaderboard: Fans, Colleges and Standings switch in place and each loads its own board', (tester) async {
    final api = FakeApi();
    final store = await _launch(tester, api);
    Routes.openLeaderboard();
    await _pumpFor(tester, const Duration(seconds: 2));
    expect(api.calls, contains('leaderboard'));
    await tester.tap(find.text('Colleges'));
    await _pumpFor(tester, const Duration(seconds: 2));
    expect(api.calls, contains('colleges'));
    expect(find.textContaining('No college is on the board yet'), findsOneWidget);
    await tester.tap(find.text('Standings'));
    await _pumpFor(tester, const Duration(seconds: 2));
    expect(api.calls, contains('standings'));
    expect(find.textContaining('Standings fill in'), findsOneWidget);
    expect(find.text('Leaderboard'), findsOneWidget);
    await _tearDown(tester, store);
  });

  test('a fixture linked to college teams reads their colleges; an old cached one without teams still parses', () {
    final f = Fixture.fromJson({
      'id': 'x', 'sportId': 'cricket', 'stage': 'Final', 'home': 'Thapar', 'away': 'PEC', 'venue': 'Cricket ground',
      'startsAt': '2027-02-01T10:00:00Z', 'status': 'scheduled', 'homeScore': 0, 'awayScore': 0, 'predictable': true,
      'homeTeam': {'id': 't1', 'name': 'Thapar', 'college': 'Thapar Institute of Engineering & Technology'},
      'awayTeam': {'id': 't2', 'name': 'PEC', 'college': 'Punjab Engineering College, Chandigarh'},
    });
    expect(f.college(Side.home), 'Thapar Institute of Engineering & Technology');
    expect(Fixture.fromJson(f.toJson()).college(Side.away), 'Punjab Engineering College, Chandigarh');
    final old = Fixture.fromJson({...f.toJson()..remove('homeTeam')..remove('awayTeam')});
    expect(old.college(Side.home), isNull);
  });
}
