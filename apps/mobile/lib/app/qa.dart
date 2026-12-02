// QA URL params (APP_DESIGN.md §6.7), read once from Uri.base and honoured only in dev builds (URJA_DEV_LOGIN):
//   intro=full|quick|none   as=<email>   tab=home|live|predict|profile
//   open=match:<id>|pick:<id>|sport:<id>|register:<id>|pass|leaderboard|points|settings|signin|rules
//   net=offline|slow|hang|empty   motion=reduced   insets=0   hold=<ms> (loader starts after a dark hold)
//   slowmo=<factor> (timeDilation, for motion bursts)   theme=light|dark
// QaApi wraps the real Api: offline throws, slow adds 3 s, hang never completes, empty returns empty lists.
import 'dart:async';
import '../core/tokens.dart';
import '../data/api.dart';
import '../data/auth.dart';
import '../data/models.dart';
import 'boot.dart';

enum QaNet { offline, slow, hang, empty }

class QaParams {
  const QaParams({this.slowmo = 1, this.holdMs = 0, this.intro, this.signInAs, this.tab, this.open, this.net, this.reducedMotion = false, this.emulateInsets = false, this.theme});
  /// `theme=light|dark`: force a theme for screenshots.
  final String? theme;
  final IntroMode? intro;
  /// `hold=<ms>`: keep the set dark this long before the power-on (QA bursts start late on slow headless browsers).
  final int holdMs;
  /// `slowmo=<factor>`: timeDilation for ticker-driven motion, so headless bursts can see springs mid-flight.
  final double slowmo;
  final String? signInAs;
  final AppTab? tab;
  /// e.g. `match:sample-kabaddi`, `pass`. Routes.openQa handles it after boot.
  final String? open;
  final QaNet? net;
  final bool reducedMotion;
  /// Emulate the 47/34 phone insets (QA builds on web, unless insets=0).
  final bool emulateInsets;

  static const none = QaParams();

  static QaParams read() {
    if (!devLogin) return none;
    final q = Uri.base.queryParameters;
    return QaParams(
      holdMs: int.tryParse(q['hold'] ?? '') ?? 0,
      slowmo: (double.tryParse(q['slowmo'] ?? '') ?? 1).clamp(1, 20),
      intro: switch (q['intro']) { 'full' => IntroMode.full, 'quick' => IntroMode.quick, 'none' => IntroMode.none, _ => null },
      signInAs: (q['as']?.trim().isEmpty ?? true) ? null : q['as']!.trim().toLowerCase(),
      tab: AppTab.fromWire(q['tab']),
      open: q['open'],
      net: switch (q['net']) { 'offline' => QaNet.offline, 'slow' => QaNet.slow, 'hang' => QaNet.hang, 'empty' => QaNet.empty, _ => null },
      reducedMotion: q['motion'] == 'reduced',
      theme: q['theme'],
      emulateInsets: q['insets'] != '0',
    );
  }

  Api wrap(Api api) => net == null ? api : QaApi(api, net!);
}

class QaApi extends Api {
  QaApi(this.inner, this.mode);
  final Api inner;
  final QaNet mode;

  @override
  String? get token => inner.token;
  @override
  set token(String? t) => inner.token = t;

  Future<T> _go<T>(Future<T> Function() call, {T Function()? empty}) async {
    switch (mode) {
      case QaNet.offline:
        await Future<void>.delayed(const Duration(milliseconds: 120));
        throw OfflineException('qa: offline');
      case QaNet.hang:
        return Completer<T>().future;
      case QaNet.slow:
        await Future<void>.delayed(const Duration(seconds: 3));
        return call();
      case QaNet.empty:
        if (empty != null) return empty();
        return call();
    }
  }

  @override
  Future<List<Sport>> sports() => _go(inner.sports, empty: () => const []);
  @override
  Future<List<Fixture>> fixtures() => _go(inner.fixtures, empty: () => const []);
  @override
  Future<Fixture> fixture(String id) => _go(() => inner.fixture(id));
  @override
  Future<LiveResult> live({String? etag}) =>
      _go(() => inner.live(etag: etag), empty: () => LiveResult(LiveSnapshot(serverNow: DateTime.now(), liveCount: 0, fixtures: const []), null));
  @override
  Future<FixtureEvents> events(String fixtureId, {int? after, int limit = 100}) => _go(() => inner.events(fixtureId, after: after, limit: limit));
  @override
  Future<Leaderboard> leaderboard({int limit = 50, String? college}) =>
      _go(() => inner.leaderboard(limit: limit, college: college), empty: () => Leaderboard(updatedAt: DateTime.now(), total: 0, entries: const []));
  @override
  Future<CollegeBoard> collegeBoard({int limit = 50}) => _go(() => inner.collegeBoard(limit: limit), empty: () => const CollegeBoard(entries: []));
  @override
  Future<Standings> standings({String? sportId}) => _go(() => inner.standings(sportId: sportId), empty: () => Standings(sportId: sportId, entries: const []));
  @override
  Future<Shop> shop() => _go(inner.shop, empty: () => const Shop(items: []));
  @override
  Future<void> sendMessage({required String name, required String email, required String topic, required String body}) =>
      _go(() => inner.sendMessage(name: name, email: email, topic: topic, body: body));
  @override
  Future<Session> signInWithGoogle(String idToken) => _go(() => inner.signInWithGoogle(idToken));
  @override
  Future<Session> signInDev(String email, {String? name}) =>
      mode == QaNet.offline || mode == QaNet.hang ? _go(() => inner.signInDev(email, name: name)) : inner.signInDev(email, name: name);
  @override
  Future<Me> me() => _go(inner.me);
  @override
  Future<PassToken> pass() => _go(inner.pass);
  @override
  Future<PointsHistory> points() => _go(inner.points);
  @override
  Future<Prediction> putPrediction(String fixtureId, Side winner, String? margin) => _go(() => inner.putPrediction(fixtureId, winner, margin));
  @override
  Future<void> deletePrediction(String fixtureId) => _go(() => inner.deletePrediction(fixtureId));
  @override
  Future<Registration> register(String sportId, {String? teamName, String? college, List<Member> members = const []}) =>
      _go(() => inner.register(sportId, teamName: teamName, college: college, members: members));
  @override
  Future<Registration> withdraw(String registrationId) => _go(() => inner.withdraw(registrationId));
  @override
  Future<ShopResult> redeem(String itemId) => _go(() => inner.redeem(itemId));
  @override
  Future<ShopResult> cancelRedeem(String itemId) => _go(() => inner.cancelRedeem(itemId));
}
