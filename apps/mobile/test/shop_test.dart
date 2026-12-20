// The merch shop and leaderboard views: points only (no money words), redeem asks once and reserves, a
// reservation can be cancelled, and the views switch without losing the page.
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:urja/app/app.dart';
import 'package:urja/app/boot.dart';
import 'package:urja/app/qa.dart';
import 'package:urja/app/routes.dart';
import 'package:urja/data/models.dart';
import 'package:urja/core/tokens.dart';
import 'package:urja/features/live/live_page.dart';
import 'package:urja/data/store.dart';
import 'fake_api.dart';

Future<AppStore> _launch(WidgetTester tester, FakeApi api) async {
  await tester.binding.setSurfaceSize(const Size(390, 844));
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

Iterable<String> _visibleText(WidgetTester tester) sync* {
  for (final w in tester.widgetList(find.byType(RichText))) {
    yield (w as RichText).text.toPlainText();
  }
}

void main() {
  testWidgets('shop: redeem asks once, reserves, rolls the balance; cancel gives the points back', (tester) async {
    final api = FakeApi();
    final store = await _launch(tester, api);
    await _pumpFor(tester, const Duration(seconds: 2));
    Routes.openShop();
    await _pumpFor(tester, const Duration(seconds: 2));
    expect(find.text('Goodies'), findsOneWidget);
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

  testWidgets('production Goodies shows sample photos without offering reservations', (tester) async {
    final api = FakeApi()..shopState = const Shop(balance: 200, stamps: 2, items: [
      ShopItem(id: 'cap', name: 'URJA cap', icon: 'cap', cost: 30, needsStamps: 0, stockLeft: 10, sample: true),
      ShopItem(id: 'band', name: 'Wristband', icon: 'wristband', cost: 0, needsStamps: 4, stockLeft: 12, sample: false),
    ]);
    final store = await _launch(tester, api);
    Routes.openShop();
    await _pumpFor(tester, const Duration(seconds: 2));
    expect(find.image(const AssetImage('assets/goodies/cap.webp')), findsOneWidget);
    expect(find.text('Coming soon'), findsOneWidget);
    expect(find.text('Check-ins · 2 of 4'), findsOneWidget);
    expect(find.text('Redeem'), findsNothing);
    await _tearDown(tester, store);
  });

  testWidgets('Goodies fits narrow screens with large text and a four-digit balance', (tester) async {
    final api = FakeApi()..shopState = const Shop(balance: 1200, stamps: 3, items: [
      ShopItem(id: 'cap', name: 'URJA cap', icon: 'cap', cost: 120, needsStamps: 0, stockLeft: 4, sample: false,
          blurb: 'Embroidered arrow, one size.'),
    ]);
    final store = await _launch(tester, api);
    await tester.binding.setSurfaceSize(const Size(320, 568));
    tester.view.physicalSize = const Size(320, 568) * 3;
    tester.platformDispatcher.textScaleFactorTestValue = 1.3;
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    Routes.openShop();
    await _pumpFor(tester, const Duration(seconds: 2));
    await tester.drag(find.text('To spend'), const Offset(0, -450));
    await _pumpFor(tester, const Duration(seconds: 1));
    await tester.ensureVisible(find.text('Redeem'));
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text('Redeem').hitTestable(), findsOneWidget);
    await _tearDown(tester, store);
  });

  testWidgets('Live opens fan rankings and switches to college points without team standings', (tester) async {
    final api = FakeApi();
    final store = await _launch(tester, api);
    await _pumpFor(tester, const Duration(seconds: 2));
    Routes.switchTab(AppTab.live);
    await _pumpFor(tester, const Duration(seconds: 1));
    await tester.tap(find.descendant(of: find.byType(LivePage), matching: find.text('Leaderboard')));
    await _pumpFor(tester, const Duration(seconds: 2));
    expect(api.calls, contains('leaderboard'));
    expect(api.calls, isNot(contains('colleges')));
    await tester.tap(find.text('College fans'));
    await _pumpFor(tester, const Duration(seconds: 1));
    expect(api.calls, contains('colleges'));
    expect(find.text('Thapar'), findsOneWidget);
    expect(find.text('3 fans · Your college'), findsOneWidget);
    expect(find.text('Standings'), findsNothing);
    expect(api.calls, isNot(contains('standings')));
    await tester.tap(find.text('Fans'));
    await _pumpFor(tester, const Duration(seconds: 1));
    expect(find.text('Thapar'), findsNothing);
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
