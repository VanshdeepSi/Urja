// An in-memory Api for tests (no network). Configure the behaviour per test.
import 'dart:async';
import 'package:urja/data/api.dart';
import 'package:urja/core/tokens.dart';
import 'package:urja/data/models.dart';

enum FakeMode { ok, fail, hang }

class FakeApi extends Api {
  FakeApi({this.mode = FakeMode.ok, List<Fixture>? fixtures, List<Sport>? sports})
      : fixtureList = fixtures ?? sampleFixtures(),
        sportList = sports ?? sampleSports;
  FakeMode mode;
  List<Fixture> fixtureList;
  List<Sport> sportList;
  final calls = <String>[];
  /// Queue of results for putPrediction / deletePrediction: Object (thrown) or null (success).
  final pickResults = <Object?>[];
  /// Completers for in-flight pick requests (when [holdPicks] is true).
  bool holdPicks = false;
  final held = <Completer<void>>[];

  static const sampleSports = [
    Sport(id: 'football', name: 'Football', kind: 'team', venue: 'Football ground', blurb: 'Day matches.'),
    Sport(id: 'chess', name: 'Chess', kind: 'individual', venue: 'Seminar hall', blurb: 'Quiet rooms.'),
  ];

  static List<Fixture> sampleFixtures() {
    final now = DateTime.now();
    return [
      Fixture(id: 'live-1', sportId: 'football', stage: 'Group round', home: 'Wolves', away: 'Panthers', venue: 'Football ground',
          startsAt: now.subtract(const Duration(minutes: 30)), status: FxStatus.live, homeScore: 1, awayScore: 0, predictable: true, updatedAt: now),
      Fixture(id: 'open-1', sportId: 'football', stage: 'Semifinal', home: 'Falcons', away: 'Titans', venue: 'Main ground',
          startsAt: now.add(const Duration(hours: 2)), status: FxStatus.scheduled, homeScore: 0, awayScore: 0, predictable: true, updatedAt: now),
    ];
  }

  Future<T> _go<T>(String name, T Function() value) async {
    calls.add(name);
    switch (mode) {
      case FakeMode.ok:
        await Future<void>.delayed(const Duration(milliseconds: 10));
        return value();
      case FakeMode.fail:
        await Future<void>.delayed(const Duration(milliseconds: 10));
        throw OfflineException('fake');
      case FakeMode.hang:
        return Completer<T>().future;
    }
  }

  @override
  Future<List<Sport>> sports() => _go('sports', () => sportList);
  @override
  Future<List<Fixture>> fixtures() => _go('fixtures', () => fixtureList);
  @override
  Future<Fixture> fixture(String id) => _go('fixture', () => fixtureList.firstWhere((f) => f.id == id));
  @override
  Future<LiveResult> live({String? etag}) => _go('live', () => LiveResult(
      LiveSnapshot(serverNow: DateTime.now(), liveCount: fixtureList.where((f) => f.isLive).length, fixtures: [for (final f in fixtureList) FixtureLive.of(f)]), 'e1'));
  @override
  Future<FixtureEvents> events(String fixtureId, {int? after, int limit = 100}) =>
      _go('events', () => FixtureEvents(fixtureList.firstWhere((f) => f.id == fixtureId), const []));
  @override
  Future<Leaderboard> leaderboard({int limit = 50, String? college}) => _go('leaderboard', () => Leaderboard(updatedAt: DateTime.now(), total: 0, entries: const []));
  @override
  Future<CollegeBoard> collegeBoard({int limit = 50}) => _go('colleges', () => const CollegeBoard(entries: []));
  @override
  Future<Standings> standings({String? sportId}) => _go('standings', () => Standings(sportId: sportId, entries: const []));
  /// The shop the fake serves; redeem / cancel move items between it and the balance.
  Shop shopState = const Shop(balance: 60, stamps: 2, items: [
    ShopItem(id: 'stickers', name: 'Sticker pack', icon: 'stickers', cost: 30, needsStamps: 0, stockLeft: 10, sample: true),
    ShopItem(id: 'tee', name: 'URJA 2027 tee', icon: 'tee', cost: 250, needsStamps: 0, stockLeft: 10, sample: true),
  ]);
  @override
  Future<Shop> shop() => _go('shop', () => shopState);
  @override
  Future<void> sendMessage({required String name, required String email, required String topic, required String body}) => _go('message', () {});
  @override
  Future<Session> signInWithGoogle(String idToken) => _go('google', () => Session('t', user));
  @override
  Future<Session> signInDev(String email, {String? name}) async {
    calls.add('dev:$email');
    await Future<void>.delayed(const Duration(milliseconds: 10));
    return Session('token-$email', account);
  }

  static const user = User(id: 'u1', email: 'dev@thapar.edu', name: 'Aarav Mehta', isThapar: true, role: 'fan');
  List<Prediction> serverPicks = [];
  /// Who /v1/me answers as (tests switch accounts by changing it before signing in).
  User account = user;
  List<Era> stamps = const [];
  PointsHistory pointsHistory = const PointsHistory(total: 0, entries: []);
  /// When true, me() snapshots the server state at request time and waits for [heldMe] to be completed (a slow /v1/me).
  bool holdMe = false;
  final heldMe = <Completer<void>>[];

  @override
  Future<Me> me() async {
    calls.add('me');
    final snapshot = Me(user: account, points: 60, stamps: stamps, registrations: const [], predictions: [...serverPicks]);
    if (holdMe) {
      final c = Completer<void>();
      heldMe.add(c);
      await c.future;
    } else {
      await Future<void>.delayed(const Duration(milliseconds: 10));
    }
    if (mode == FakeMode.fail) throw OfflineException('fake');
    return snapshot;
  }

  @override
  Future<PassToken> pass() => _go('pass', () => PassToken(token: 'x.y', expiresAt: DateTime.now().add(const Duration(seconds: 60)), serverNow: DateTime.now(), stamps: const []));
  @override
  Future<PointsHistory> points() => _go('points', () => pointsHistory);

  Future<void> _pickRequest() async {
    if (holdPicks) {
      final c = Completer<void>();
      held.add(c);
      await c.future;
    } else {
      await Future<void>.delayed(const Duration(milliseconds: 10));
    }
    if (pickResults.isNotEmpty) {
      final r = pickResults.removeAt(0);
      if (r != null) throw r;
    }
  }

  @override
  Future<Prediction> putPrediction(String fixtureId, Side winner, String? margin) async {
    calls.add('put:$fixtureId:${winner.name}:$margin');
    await _pickRequest();
    final p = Prediction(fixtureId: fixtureId, winner: winner, margin: margin, locked: false);
    serverPicks = [for (final x in serverPicks) if (x.fixtureId != fixtureId) x, p];
    return p;
  }

  @override
  Future<void> deletePrediction(String fixtureId) async {
    calls.add('delete:$fixtureId');
    await _pickRequest();
    serverPicks = [for (final x in serverPicks) if (x.fixtureId != fixtureId) x];
  }

  @override
  Future<Registration> register(String sportId, {String? teamName, String? college, List<Member> members = const []}) =>
      _go('register', () => Registration(id: 'r1', sportId: sportId, teamName: teamName, college: college, members: members, status: RegStatus.interested, createdAt: DateTime.now()));
  @override
  Future<ShopResult> redeem(String itemId) => _go('redeem:$itemId', () {
        final it = shopState.items.firstWhere((i) => i.id == itemId);
        if ((shopState.balance ?? 0) < it.cost) throw ApiException(409, 'not_enough_points');
        final next = it.withMine(Owned.reserved), bal = (shopState.balance ?? 0) - it.cost;
        shopState = Shop(balance: bal, stamps: shopState.stamps, items: [for (final i in shopState.items) i.id == itemId ? next : i]);
        return ShopResult(item: next, balance: bal);
      });
  @override
  Future<ShopResult> cancelRedeem(String itemId) => _go('cancel:$itemId', () {
        final it = shopState.items.firstWhere((i) => i.id == itemId);
        final next = it.withMine(null), bal = (shopState.balance ?? 0) + it.cost;
        shopState = Shop(balance: bal, stamps: shopState.stamps, items: [for (final i in shopState.items) i.id == itemId ? next : i]);
        return ShopResult(item: next, balance: bal);
      });
  @override
  Future<Registration> withdraw(String registrationId) =>
      _go('withdraw', () => Registration(id: registrationId, sportId: 'chess', members: const [], status: RegStatus.withdrawn, createdAt: DateTime.now()));
}
