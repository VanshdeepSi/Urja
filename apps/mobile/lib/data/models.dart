// Models mirroring packages/contract/openapi.json (API 1.2.0). Every model round-trips through JSON so the cache can
// snapshot it. Times are parsed to local DateTime.
import '../core/tokens.dart';

DateTime _t(Object? s) => DateTime.parse(s as String).toLocal();
DateTime? _tn(Object? s) => s == null ? null : DateTime.parse(s as String).toLocal();
String _iso(DateTime t) => t.toUtc().toIso8601String();

enum Side {
  home,
  away;

  static Side? fromWire(Object? s) => switch (s) { 'home' => home, 'away' => away, _ => null };
  Side get other => this == home ? away : home;
}

enum FxStatus {
  scheduled,
  live,
  finished, // wire: 'final'
  cancelled;

  static FxStatus fromWire(Object? s) => switch (s) { 'live' => live, 'final' => finished, 'cancelled' => cancelled, _ => scheduled };
  String get wire => this == finished ? 'final' : name;
}

/// Pick margins, in chip order.
const margins = ['1', '2', '3', '4+'];

class Sport {
  const Sport({required this.id, required this.name, required this.kind, required this.venue, required this.blurb});
  final String id, name, venue, blurb;
  /// 'team' | 'individual' | 'both'
  final String kind;
  bool get isTeam => kind == 'team';
  bool get isIndividual => kind == 'individual';
  bool get isBoth => kind == 'both';
  factory Sport.fromJson(Map<String, dynamic> j) =>
      Sport(id: j['id'], name: j['name'], kind: j['kind'], venue: j['venue'], blurb: j['blurb']);
  Map<String, dynamic> toJson() => {'id': id, 'name': name, 'kind': kind, 'venue': venue, 'blurb': blurb};
}

/// A college's team in one sport (GET /v1/teams, and the sides of a fixture).
class TeamRef {
  const TeamRef({required this.id, required this.name, required this.college});
  final String id, name, college;
  factory TeamRef.fromJson(Map<String, dynamic> j) => TeamRef(id: j['id'], name: j['name'], college: j['college']);
  Map<String, dynamic> toJson() => {'id': id, 'name': name, 'college': college};
  static TeamRef? maybe(Object? j) => j is Map ? TeamRef.fromJson(Map<String, dynamic>.from(j)) : null;
}

class Fixture {
  const Fixture({
    required this.id, required this.sportId, required this.stage, this.home, this.away, required this.venue, required this.startsAt,
    required this.status, required this.homeScore, required this.awayScore, this.streamUrl, required this.predictable, required this.updatedAt,
    this.homeTeam, this.awayTeam,
  });
  final String id, sportId, stage, venue;
  final String? home, away, streamUrl;
  /// The college teams, when the fixture is linked to them (their names are also in [home] / [away]).
  final TeamRef? homeTeam, awayTeam;
  TeamRef? teamRef(Side s) => s == Side.home ? homeTeam : awayTeam;
  /// The side's college, when it is a college team.
  String? college(Side s) => teamRef(s)?.college;
  final DateTime startsAt, updatedAt;
  final FxStatus status;
  final int homeScore, awayScore;
  final bool predictable;

  bool get isLive => status == FxStatus.live;
  bool get isFinal => status == FxStatus.finished;
  bool get isScheduled => status == FxStatus.scheduled;
  bool get isCancelled => status == FxStatus.cancelled;
  bool get hasTeams => home != null && away != null;
  /// "Raiders vs Bulls", or the stage when there are no teams.
  String get title => hasTeams ? '$home vs $away' : stage;
  String? team(Side s) => s == Side.home ? home : away;
  int score(Side s) => s == Side.home ? homeScore : awayScore;
  /// The leading side, or null when level / not started.
  Side? get leader => homeScore == awayScore ? null : (homeScore > awayScore ? Side.home : Side.away);
  /// Open for a pick on the local clock (the server decides; a 409 is authoritative).
  bool openAt(DateTime now) => predictable && hasTeams && isScheduled && now.isBefore(startsAt);

  Fixture withLive(FixtureLive l) => Fixture(
      id: id, sportId: sportId, stage: stage, home: home, away: away, venue: venue, startsAt: startsAt, status: l.status,
      homeScore: l.homeScore, awayScore: l.awayScore, streamUrl: streamUrl, predictable: predictable, updatedAt: l.updatedAt,
      homeTeam: homeTeam, awayTeam: awayTeam);

  factory Fixture.fromJson(Map<String, dynamic> j) => Fixture(
      id: j['id'], sportId: j['sportId'], stage: j['stage'], home: j['home'], away: j['away'], venue: j['venue'], startsAt: _t(j['startsAt']),
      status: FxStatus.fromWire(j['status']), homeScore: j['homeScore'] ?? 0, awayScore: j['awayScore'] ?? 0, streamUrl: j['streamUrl'],
      predictable: j['predictable'] == true, updatedAt: _tn(j['updatedAt']) ?? _t(j['startsAt']),
      homeTeam: TeamRef.maybe(j['homeTeam']), awayTeam: TeamRef.maybe(j['awayTeam']));
  Map<String, dynamic> toJson() => {
        'id': id, 'sportId': sportId, 'stage': stage, 'home': home, 'away': away, 'venue': venue, 'startsAt': _iso(startsAt),
        'status': status.wire, 'homeScore': homeScore, 'awayScore': awayScore, 'streamUrl': streamUrl, 'predictable': predictable,
        'updatedAt': _iso(updatedAt), 'homeTeam': homeTeam?.toJson(), 'awayTeam': awayTeam?.toJson(),
      };
}

/// The live part of a fixture (what /v1/live carries). `AppStore.live(id)` exposes one per fixture.
class FixtureLive {
  const FixtureLive({required this.id, required this.status, required this.homeScore, required this.awayScore, this.lastEventId, required this.updatedAt});
  final String id;
  final FxStatus status;
  final int homeScore, awayScore;
  final int? lastEventId;
  final DateTime updatedAt;
  bool get isLive => status == FxStatus.live;
  int score(Side s) => s == Side.home ? homeScore : awayScore;
  factory FixtureLive.of(Fixture f, {int? lastEventId}) =>
      FixtureLive(id: f.id, status: f.status, homeScore: f.homeScore, awayScore: f.awayScore, lastEventId: lastEventId, updatedAt: f.updatedAt);
  factory FixtureLive.fromJson(Map<String, dynamic> j) => FixtureLive(
      id: j['id'], status: FxStatus.fromWire(j['status']), homeScore: j['homeScore'] ?? 0, awayScore: j['awayScore'] ?? 0,
      lastEventId: j['lastEventId'], updatedAt: _t(j['updatedAt']));
  bool sameAs(FixtureLive o) =>
      o.status == status && o.homeScore == homeScore && o.awayScore == awayScore && o.lastEventId == lastEventId;
}

class LiveSnapshot {
  const LiveSnapshot({required this.serverNow, required this.liveCount, required this.fixtures});
  final DateTime serverNow;
  final int liveCount;
  final List<FixtureLive> fixtures;
  factory LiveSnapshot.fromJson(Map<String, dynamic> j) => LiveSnapshot(
      serverNow: _t(j['serverNow']), liveCount: j['liveCount'] ?? 0,
      fixtures: [for (final f in (j['fixtures'] as List? ?? const [])) FixtureLive.fromJson(f)]);
}

class ScoreEvent {
  const ScoreEvent({required this.id, this.side, required this.delta, this.label, required this.at, required this.homeScore, required this.awayScore});
  final int id, delta, homeScore, awayScore;
  final Side? side; // null: a neutral event (no score change)
  final String? label;
  final DateTime at;
  factory ScoreEvent.fromJson(Map<String, dynamic> j) => ScoreEvent(
      id: j['id'], side: Side.fromWire(j['side']), delta: j['delta'] ?? 0, label: j['label'], at: _t(j['at']),
      homeScore: j['homeScore'] ?? 0, awayScore: j['awayScore'] ?? 0);
}

/// GET /v1/fixtures/{id}/events: the fixture plus events newest first.
class FixtureEvents {
  const FixtureEvents(this.fixture, this.events);
  final Fixture fixture;
  final List<ScoreEvent> events;
}

class User {
  const User({required this.id, required this.email, required this.name, this.avatarUrl, this.college, required this.isThapar, required this.role});
  final String id, email, name, role;
  final String? avatarUrl, college;
  final bool isThapar;
  String get displayName {
    final parts = name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
    if (parts.length < 2) return parts.isEmpty ? 'Fan' : parts.first;
    return '${parts.first} ${parts.last[0].toUpperCase()}.';
  }

  factory User.fromJson(Map<String, dynamic> j) => User(
      id: j['id'], email: j['email'], name: j['name'], avatarUrl: j['avatarUrl'], college: j['college'], isThapar: j['isThapar'] == true, role: j['role'] ?? 'fan');
  Map<String, dynamic> toJson() =>
      {'id': id, 'email': email, 'name': name, 'avatarUrl': avatarUrl, 'college': college, 'isThapar': isThapar, 'role': role};
}

class Member {
  const Member(this.name, [this.email]);
  final String name;
  final String? email;
  factory Member.fromJson(Map<String, dynamic> j) => Member(j['name'], j['email']);
  Map<String, dynamic> toJson() => {'name': name, if (email != null && email!.isNotEmpty) 'email': email};
}

enum RegStatus {
  interested('Interested'),
  pendingPayment('Being confirmed'),
  confirmed('Confirmed'),
  withdrawn('Withdrawn');

  const RegStatus(this.label);
  final String label;
  static RegStatus fromWire(Object? s) =>
      switch (s) { 'pending_payment' => pendingPayment, 'confirmed' => confirmed, 'withdrawn' => withdrawn, _ => interested };
  String get wire => switch (this) { pendingPayment => 'pending_payment', _ => name };
}

class Registration {
  const Registration({required this.id, required this.sportId, this.teamName, this.college, required this.members, required this.status, required this.createdAt});
  final String id, sportId;
  final String? teamName, college;
  final List<Member> members;
  final RegStatus status;
  final DateTime createdAt;
  bool get active => status != RegStatus.withdrawn;
  factory Registration.fromJson(Map<String, dynamic> j) => Registration(
      id: j['id'], sportId: j['sportId'], teamName: j['teamName'], college: j['college'], members: [for (final m in (j['members'] as List? ?? const [])) Member.fromJson(m)],
      status: RegStatus.fromWire(j['status']), createdAt: _t(j['createdAt']));
  Map<String, dynamic> toJson() => {
        'id': id, 'sportId': sportId, 'teamName': teamName, 'college': college, 'members': [for (final m in members) m.toJson()], 'status': status.wire,
        'createdAt': _iso(createdAt),
      };
}

enum Outcome {
  pending,
  won,
  lost;

  static Outcome fromWire(Object? s) => switch (s) { 'won' => won, 'lost' => lost, _ => pending };
}

class Prediction {
  const Prediction({required this.fixtureId, required this.winner, this.margin, required this.locked, this.outcome = Outcome.pending,
      this.earnedWinner = 0, this.earnedMargin = 0, this.scoredAt, this.updatedAt});
  final String fixtureId;
  final Side winner;
  final String? margin; // '1' | '2' | '3' | '4+'
  final bool locked;
  final Outcome outcome;
  final int earnedWinner, earnedMargin;
  final DateTime? scoredAt, updatedAt;
  int get earned => earnedWinner + earnedMargin;
  /// "winner and margin", "winner", or "" (for points copy).
  String get earnedWhat => earnedMargin > 0 ? 'winner and margin' : earnedWinner > 0 ? 'winner' : '';
  factory Prediction.fromJson(Map<String, dynamic> j) {
    final e = (j['earned'] as Map?) ?? const {};
    return Prediction(
        fixtureId: j['fixtureId'], winner: Side.fromWire(j['winner']) ?? Side.home, margin: j['margin'], locked: j['locked'] == true,
        outcome: Outcome.fromWire(j['outcome']), earnedWinner: e['winner'] ?? 0, earnedMargin: e['margin'] ?? 0,
        scoredAt: _tn(j['scoredAt']), updatedAt: _tn(j['updatedAt']));
  }
  Map<String, dynamic> toJson() => {
        'fixtureId': fixtureId, 'winner': winner.name, 'margin': margin, 'locked': locked, 'outcome': outcome.name,
        'earned': {'winner': earnedWinner, 'margin': earnedMargin}, 'scoredAt': scoredAt == null ? null : _iso(scoredAt!),
        'updatedAt': updatedAt == null ? null : _iso(updatedAt!),
      };
}

class Me {
  const Me({required this.user, required this.points, this.pointsEarned, required this.stamps, required this.registrations, required this.predictions});
  final User user;
  /// The spendable balance (earned minus redeemed in the shop).
  final int points;
  /// Everything earned (the leaderboard's number); null from an older cache, read as [points].
  final int? pointsEarned;
  int get earned => pointsEarned ?? points;
  final List<Era> stamps;
  final List<Registration> registrations;
  final List<Prediction> predictions;
  Prediction? predictionFor(String fixtureId) {
    for (final p in predictions) {
      if (p.fixtureId == fixtureId) return p;
    }
    return null;
  }

  Registration? registrationFor(String sportId) {
    for (final r in registrations) {
      if (r.sportId == sportId) return r;
    }
    return null;
  }

  factory Me.fromJson(Map<String, dynamic> j) => Me(
      user: User.fromJson(j['user']), points: j['points'] ?? 0, pointsEarned: j['pointsEarned'],
      stamps: [for (final s in (j['stamps'] as List? ?? const [])) ?Era.fromWire(s)],
      registrations: [for (final r in (j['registrations'] as List? ?? const [])) Registration.fromJson(r)],
      predictions: [for (final p in (j['predictions'] as List? ?? const [])) Prediction.fromJson(p)]);
  Map<String, dynamic> toJson() => {
        'user': user.toJson(), 'points': points, 'pointsEarned': pointsEarned, 'stamps': [for (final s in stamps) s.name],
        'registrations': [for (final r in registrations) r.toJson()], 'predictions': [for (final p in predictions) p.toJson()],
      };

  Me copyWith({List<Prediction>? predictions, List<Registration>? registrations, int? points, int? pointsEarned, List<Era>? stamps}) => Me(
      user: user, points: points ?? this.points, pointsEarned: pointsEarned ?? this.pointsEarned, stamps: stamps ?? this.stamps, registrations: registrations ?? this.registrations,
      predictions: predictions ?? this.predictions);
}

class Session {
  const Session(this.token, this.user);
  final String token;
  final User user;
  factory Session.fromJson(Map<String, dynamic> j) => Session(j['token'], User.fromJson(j['user']));
}

/// GET /v1/me/pass. The QR encodes [qrData]. Held in memory only.
class PassToken {
  const PassToken({required this.token, required this.expiresAt, required this.serverNow, required this.stamps});
  final String token;
  final DateTime expiresAt, serverNow;
  final List<({Era era, DateTime at})> stamps;
  String get qrData => 'urja:pass:v1:$token';
  factory PassToken.fromJson(Map<String, dynamic> j) => PassToken(
      token: j['token'], expiresAt: _t(j['expiresAt']), serverNow: _t(j['serverNow']),
      stamps: [
        for (final s in (j['stamps'] as List? ?? const []))
          if (Era.fromWire(s['era']) != null) (era: Era.fromWire(s['era'])!, at: _t(s['at'])),
      ]);
}

class PointsEntry {
  const PointsEntry({required this.id, required this.delta, required this.reason, this.ref, this.refLabel, required this.at});
  final int id, delta;
  /// 'winner' | 'margin' | 'checkin' | 'stamp' | 'redeem' | 'adjustment'
  final String reason;
  final String? ref, refLabel;
  final DateTime at;
  bool get isPick => reason == 'winner' || reason == 'margin';
  factory PointsEntry.fromJson(Map<String, dynamic> j) =>
      PointsEntry(id: j['id'], delta: j['delta'], reason: j['reason'], ref: j['ref'], refLabel: j['refLabel'], at: _t(j['at']));
}

class PointsHistory {
  const PointsHistory({required this.total, this.earned, this.spent = 0, required this.entries});
  /// The balance.
  final int total;
  final int? earned;
  final int spent;
  final List<PointsEntry> entries; // newest first
  factory PointsHistory.fromJson(Map<String, dynamic> j) => PointsHistory(
      total: j['total'] ?? 0, earned: j['earned'], spent: j['spent'] ?? 0,
      entries: [for (final e in (j['entries'] as List? ?? const [])) PointsEntry.fromJson(e)]);
}

class LeaderEntry {
  const LeaderEntry({required this.rank, required this.displayName, this.college, required this.points, required this.isMe});
  final int rank, points;
  final String displayName;
  final String? college;
  final bool isMe;
  factory LeaderEntry.fromJson(Map<String, dynamic> j) =>
      LeaderEntry(rank: j['rank'], displayName: j['displayName'], college: j['college'], points: j['points'], isMe: j['isMe'] == true);
}

class Leaderboard {
  const Leaderboard({required this.updatedAt, required this.total, required this.entries, this.myRank, this.myPoints});
  final DateTime updatedAt;
  final int total;
  final List<LeaderEntry> entries;
  /// Null when signed out (me == null) or when I have no points yet.
  final int? myRank, myPoints;
  factory Leaderboard.fromJson(Map<String, dynamic> j) {
    final me = j['me'] as Map?;
    return Leaderboard(
        updatedAt: _t(j['updatedAt']), total: j['total'] ?? 0, entries: [for (final e in (j['entries'] as List? ?? const [])) LeaderEntry.fromJson(e)],
        myRank: me?['rank'], myPoints: me?['points']);
  }
}


/// GET /v1/leaderboard/colleges: colleges ranked by the points their fans have earned.
class CollegeEntry {
  const CollegeEntry({required this.rank, required this.college, required this.fans, required this.points, required this.isMine});
  final int rank, fans, points;
  final String college;
  final bool isMine;
  factory CollegeEntry.fromJson(Map<String, dynamic> j) =>
      CollegeEntry(rank: j['rank'], college: j['college'], fans: j['fans'] ?? 0, points: j['points'] ?? 0, isMine: j['isMine'] == true);
}

class CollegeBoard {
  const CollegeBoard({required this.entries, this.myCollege});
  final List<CollegeEntry> entries;
  final String? myCollege;
  factory CollegeBoard.fromJson(Map<String, dynamic> j) =>
      CollegeBoard(entries: [for (final e in (j['entries'] as List? ?? const [])) CollegeEntry.fromJson(e)], myCollege: j['myCollege']);
}

/// GET /v1/standings: colleges ranked by final results between college teams (win 3, draw 1, loss 0).
class CollegeStanding {
  const CollegeStanding({required this.rank, required this.college, required this.teams, required this.played, required this.won, required this.drawn, required this.lost, required this.points});
  final int rank, teams, played, won, drawn, lost, points;
  final String college;
  factory CollegeStanding.fromJson(Map<String, dynamic> j) => CollegeStanding(
      rank: j['rank'], college: j['college'], teams: j['teams'] ?? 0, played: j['played'] ?? 0, won: j['won'] ?? 0, drawn: j['drawn'] ?? 0,
      lost: j['lost'] ?? 0, points: j['points'] ?? 0);
}

class Standings {
  const Standings({this.sportId, required this.entries, this.win = 3, this.draw = 1});
  final String? sportId;
  final List<CollegeStanding> entries;
  final int win, draw;
  factory Standings.fromJson(Map<String, dynamic> j) {
    final r = (j['rules'] as Map?) ?? const {};
    return Standings(sportId: j['sportId'], entries: [for (final e in (j['entries'] as List? ?? const [])) CollegeStanding.fromJson(e)], win: r['win'] ?? 3, draw: r['draw'] ?? 1);
  }
}

enum Owned {
  reserved,
  collected;

  static Owned? fromWire(Object? s) => switch (s) { 'reserved' => reserved, 'collected' => collected, _ => null };
}

/// One item in the merch shop (GET /v1/shop). Points only: [cost] is in points, never money.
class ShopItem {
  const ShopItem({required this.id, required this.name, this.blurb, required this.icon, required this.cost, required this.needsStamps,
      required this.stockLeft, required this.sample, this.mine});
  final String id, name, icon;
  final String? blurb;
  final int cost, needsStamps, stockLeft;
  final bool sample;
  final Owned? mine;
  bool get stampGoodie => needsStamps > 0 && cost == 0;
  bool get soldOut => stockLeft <= 0 && mine == null;
  ShopItem withMine(Owned? m) =>
      ShopItem(id: id, name: name, blurb: blurb, icon: icon, cost: cost, needsStamps: needsStamps, stockLeft: stockLeft + (m == null && mine != null ? 1 : m != null && mine == null ? -1 : 0), sample: sample, mine: m);
  factory ShopItem.fromJson(Map<String, dynamic> j) => ShopItem(
      id: j['id'], name: j['name'], blurb: j['blurb'], icon: j['icon'] ?? 'gift', cost: j['cost'] ?? 0, needsStamps: j['needsStamps'] ?? 0,
      stockLeft: j['stockLeft'] ?? 0, sample: j['sample'] == true, mine: Owned.fromWire(j['mine']));
}

class Shop {
  const Shop({this.balance, this.stamps, required this.items});
  /// Null when signed out.
  final int? balance, stamps;
  final List<ShopItem> items;
  factory Shop.fromJson(Map<String, dynamic> j) =>
      Shop(balance: j['balance'], stamps: j['stamps'], items: [for (final i in (j['items'] as List? ?? const [])) ShopItem.fromJson(i)]);
}

/// POST /v1/me/shop/{id}/redeem and …/cancel.
class ShopResult {
  const ShopResult({required this.item, required this.balance});
  final ShopItem item;
  final int balance;
  factory ShopResult.fromJson(Map<String, dynamic> j) => ShopResult(item: ShopItem.fromJson(j['item']), balance: j['balance'] ?? 0);
}
