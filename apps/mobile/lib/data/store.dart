// AppStore: the app's single state object (no frameworks). `AppScope.of(context)` returns it without subscribing;
// widgets listen with ValueListenableBuilder / ListenableBuilder on the notifiers below.
//
// Scores and statuses: always read `store.live(id)` (one notifier per fixture; a /v1/live poll only notifies the fixtures
// that changed). `fixtures` carries the schedule and is refreshed on status changes and pull-to-refresh, so its
// scores can lag a few seconds; use `store.fixture(id)` for a merged, current Fixture.
import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';
import '../core/haptics.dart';
import '../core/tokens.dart';
import '../ui/dock/dock_controller.dart';
import 'api.dart';
import 'auth.dart';
import 'cache.dart';
import 'clock.dart';
import 'live_poller.dart';
import 'models.dart';
import 'picks.dart';

class SessionState {
  const SessionState({this.user, this.token});
  final User? user;
  final String? token;
  bool get signedIn => token != null;
  static const signedOut = SessionState();
}

/// Network health for the OfflineNotice and the "Updated 0:12" ages.
class NetState {
  const NetState({this.online = true, this.lastSync, this.fromCache = false});
  final bool online;
  /// When public data (fixtures) last arrived from the server; null if never this session.
  final DateTime? lastSync;
  /// The data on screen came from the on-device cache (not yet refreshed this session).
  final bool fromCache;
  NetState copyWith({bool? online, DateTime? lastSync, bool? fromCache}) =>
      NetState(online: online ?? this.online, lastSync: lastSync ?? this.lastSync, fromCache: fromCache ?? this.fromCache);
}

/// Load state of a data set, for skeletons and the inline "Couldn't load · Retry" row.
enum Load { loading, ready, error }

enum MotionPref { system, reduced, full }

/// Settings → Appearance.
enum ThemePref { system, light, dark }

/// Settings → Motion and Haptics (persisted).
class AppSettings extends ChangeNotifier {
  AppSettings(this._cache) {
    motion = MotionPref.values.firstWhere((m) => m.name == _cache?.getString(PrefKeys.motion), orElse: () => MotionPref.system);
    theme = ThemePref.values.firstWhere((t) => t.name == _cache?.getString(PrefKeys.theme), orElse: () => ThemePref.system);
    haptics = _cache?.getBool(PrefKeys.haptics) ?? true;
    Haptics.enabled = haptics;
  }
  final Cache? _cache;
  late MotionPref motion;
  late ThemePref theme;
  /// QA override (?theme=light|dark); not persisted.
  ThemePref? forceTheme;

  /// Whether the dark theme applies, given the phone's own setting.
  bool darkFor(bool platformDark) => switch (forceTheme ?? theme) { ThemePref.system => platformDark, ThemePref.light => false, ThemePref.dark => true };

  void setTheme(ThemePref t) {
    theme = t;
    _cache?.setString(PrefKeys.theme, t.name);
    notifyListeners();
  }
  late bool haptics;
  /// QA override (?motion=reduced); not persisted.
  bool forceReduced = false;

  /// Reduced motion for the current platform setting ([platformReduced] = MediaQuery.disableAnimations).
  bool reducedFor(bool platformReduced) =>
      forceReduced || motion == MotionPref.reduced || (motion == MotionPref.system && platformReduced);

  void setMotion(MotionPref m) {
    motion = m;
    _cache?.setString(PrefKeys.motion, m.name);
    notifyListeners();
  }

  void setHaptics(bool on) {
    haptics = on;
    Haptics.enabled = on;
    _cache?.setBool(PrefKeys.haptics, on);
    notifyListeners();
  }
}

class AppStore {
  AppStore({required this.api, required this.cache, Clock? clock}) : clock = clock ?? Clock() {
    settings = AppSettings(cache);
    picks = PickService(this);
    poller = LivePoller(this);
  }

  /// Opens prefs, restores the token and the cached snapshot (synchronous after this).
  static Future<AppStore> create({Api? api, Cache? cache, Clock? clock}) async {
    final s = AppStore(api: api ?? HttpApi(), cache: cache ?? await Cache.open(), clock: clock);
    s.restore();
    return s;
  }

  final Api api;
  final Cache cache;
  final Clock clock;
  late final AppSettings settings;
  late final PickService picks;
  late final LivePoller poller;
  final DockController dock = DockController();

  // ---- state ----
  final session = ValueNotifier<SessionState>(SessionState.signedOut);
  final sports = ValueNotifier<List<Sport>>(const []);
  /// Sorted by start time; cancelled fixtures included (filter with `isCancelled`).
  final fixtures = ValueNotifier<List<Fixture>>(const []);
  final me = ValueNotifier<Me?>(null);
  final net = ValueNotifier<NetState>(const NetState());
  final liveCount = ValueNotifier<int>(0);
  final followed = ValueNotifier<Set<String>>(const {});
  /// The followed fixture that is live now (first by start time), for the dock's mini score.
  final followedLive = ValueNotifier<String?>(null);
  /// sports + fixtures
  final publicLoad = ValueNotifier<Load>(Load.loading);
  /// /v1/me while signed in (ready when signed out)
  final meLoad = ValueNotifier<Load>(Load.ready);
  final points = ValueNotifier<PointsHistory?>(null);
  /// Unseen prediction points (the Predict badge "+N"); cleared by [markPointsSeen].
  final unseenPoints = ValueNotifier<int>(0);
  /// Fixtures whose points the user hasn't seen yet (Predict plays the "+N" stamp on these rows once).
  final unseenScored = ValueNotifier<Set<String>>(const {});
  /// Stamps received but not yet seen on Profile (the dock ring glows; Profile plays the stamp moment).
  final unseenStamps = ValueNotifier<List<Era>>(const []);
  /// Set by Home when its first data frame is built (boot weight .10).
  final homeReady = ValueNotifier<bool>(false);
  /// Incremented when the app returns after ≥ 10 minutes away (the Shell plays a 180 ms static flick).
  final resumeFlicks = ValueNotifier<int>(0);
  /// Incremented by Settings → Replay intro (the Shell replays the full loader).
  final introReplays = ValueNotifier<int>(0);
  DateTime? meFetchedAt;

  final _live = <String, ValueNotifier<FixtureLive>>{};
  Map<String, Fixture> _byId = const {};
  Map<String, Sport> _sportById = const {};

  // ---- lookups ----
  Sport? sport(String id) => _sportById[id];
  /// The fixture with its current live status/score merged in.
  Fixture? fixture(String id) {
    final f = _byId[id];
    if (f == null) return null;
    final l = _live[id]?.value;
    return l == null ? f : f.withLive(l);
  }

  /// Per-fixture live notifier (status, scores, lastEventId, updatedAt). Notifies only when that fixture changes.
  ValueListenable<FixtureLive> live(String id) => _liveNotifier(id);
  ValueNotifier<FixtureLive> _liveNotifier(String id) => _live.putIfAbsent(id, () {
        final f = _byId[id];
        return ValueNotifier(f != null
            ? FixtureLive.of(f)
            : FixtureLive(id: id, status: FxStatus.scheduled, homeScore: 0, awayScore: 0, updatedAt: DateTime.fromMillisecondsSinceEpoch(0)));
      });

  bool get signedIn => session.value.signedIn;
  bool isFollowed(String id) => followed.value.contains(id);

  /// Current fixtures (merged) that are live, by start time.
  List<Fixture> get liveFixtures => [for (final f in fixtures.value) if (_live[f.id]?.value.isLive ?? f.isLive) fixture(f.id)!];
  /// Scheduled fixtures from now on, by start time.
  List<Fixture> get upcoming {
    final now = clock.now();
    return [for (final f in fixtures.value) if (fixture(f.id)!.isScheduled && f.startsAt.isAfter(now.subtract(const Duration(hours: 3)))) fixture(f.id)!];
  }

  /// Open predictable fixtures (local clock; the server decides), soonest first.
  List<Fixture> get openForPicks {
    final now = clock.now();
    return [for (final f in fixtures.value) if (fixture(f.id)!.openAt(now)) fixture(f.id)!];
  }

  // ---- boot / restore ----
  void restore() {
    final token = cache.getString(PrefKeys.token);
    api.token = token;
    followed.value = {...?cache.getList(PrefKeys.followed)};
    final sp = cache.read(PrefKeys.sports), fx = cache.read(PrefKeys.fixtures), m = cache.read(PrefKeys.me);
    try {
      if (sp?.data is List) _setSports([for (final j in sp!.data as List) Sport.fromJson(j)]);
      if (fx?.data is List) _setFixtures([for (final j in fx!.data as List) Fixture.fromJson(j)]);
    } catch (_) {/* a stale cache shape: ignore */}
    if (fx != null) {
      net.value = NetState(fromCache: true, lastSync: fx.savedAt);
      publicLoad.value = Load.ready;
    }
    if (token != null) {
      Me? cached;
      try {
        if (m?.data is Map) cached = Me.fromJson((m!.data as Map).cast<String, dynamic>());
      } catch (_) {}
      session.value = SessionState(token: token, user: cached?.user);
      if (cached != null) _setMe(cached, fresh: false);
      meLoad.value = cached == null ? Load.loading : Load.ready;
    }
  }

  bool get hasCache => fixtures.value.isNotEmpty || sports.value.isNotEmpty;

  // ---- public data ----
  /// Sports and fixtures in parallel. Throws on failure (boot decides what to do); updates [net].
  /// [onPart] is called as each of the two requests lands (boot progress).
  /// Single-flight: a call while a load is out joins it (one /v1/sports + /v1/fixtures pair at a time, so an older
  /// answer can never land after a newer one); the joining caller's [onPart] is not called.
  Future<void> loadPublic({void Function()? onPart}) {
    final out = _publicFlight;
    if (out != null) return out;
    final f = _loadPublic(onPart);
    _publicFlight = f;
    f.then<void>((_) {}, onError: (_) {}).whenComplete(() {
      if (identical(_publicFlight, f)) _publicFlight = null;
    });
    return f;
  }

  Future<void>? _publicFlight;

  Future<void> _loadPublic(void Function()? onPart) async {
    if (fixtures.value.isEmpty) publicLoad.value = Load.loading;
    try {
      final r = await Future.wait([
        api.sports().then((v) {
          onPart?.call();
          return v;
        }),
        api.fixtures().then((v) {
          onPart?.call();
          return v;
        }),
      ]);
      _setSports(r[0] as List<Sport>);
      _setFixtures(r[1] as List<Fixture>);
      cache.write(PrefKeys.sports, [for (final s in sports.value) s.toJson()]);
      cache.write(PrefKeys.fixtures, [for (final f in fixtures.value) f.toJson()]);
      net.value = NetState(online: true, lastSync: DateTime.now(), fromCache: false);
      publicLoad.value = Load.ready;
    } catch (e) {
      _netError(e);
      if (fixtures.value.isEmpty && sports.value.isEmpty) publicLoad.value = Load.error;
      rethrow;
    }
  }

  /// Refetches fixtures only (the poller calls this on unknown ids or status changes).
  Future<void> refreshFixtures() async {
    try {
      _setFixtures(await api.fixtures());
      cache.write(PrefKeys.fixtures, [for (final f in fixtures.value) f.toJson()]);
      net.value = net.value.copyWith(online: true, lastSync: DateTime.now(), fromCache: false);
    } catch (e) {
      _netError(e);
    }
  }

  /// Pull-to-refresh and Retry: public data, live and me. Returns false if the network failed.
  Future<bool> refreshAll() async {
    var ok = true;
    await Future.wait([
      loadPublic().catchError((_) => ok = false),
      if (signedIn) refreshMe(),
    ]);
    if (ok) unawaited(poller.pollNow());
    return ok;
  }

  void _netError(Object e) {
    if (e is OfflineException) net.value = net.value.copyWith(online: false);
  }

  void _setSports(List<Sport> list) {
    sports.value = List.unmodifiable(list);
    _sportById = {for (final s in list) s.id: s};
  }

  void _setFixtures(List<Fixture> list) {
    final sorted = [...list]..sort((a, b) {
        final c = a.startsAt.compareTo(b.startsAt);
        return c != 0 ? c : a.id.compareTo(b.id);
      });
    _byId = {for (final f in sorted) f.id: f};
    for (final f in sorted) {
      final n = _live[f.id];
      if (n == null) continue;
      final cur = n.value;
      // a fresher /v1/live value wins over an older list snapshot
      if (cur.updatedAt.isAfter(f.updatedAt) && cur.status == f.status) continue;
      final next = FixtureLive.of(f, lastEventId: cur.lastEventId);
      if (!next.sameAs(cur)) n.value = next;
    }
    fixtures.value = List.unmodifiable(sorted);
    _recount();
  }

  /// Applies a /v1/live snapshot. Returns ids whose status changed and ids that are unknown.
  ({Set<String> statusChanged, Set<String> unknown, Set<String> turnedFinal}) applyLive(LiveSnapshot s) {
    clock.sync(s.serverNow);
    final changed = <String>{}, unknown = <String>{}, finals = <String>{};
    // /v1/live lists every non-cancelled fixture, so a known one that isn't listed was cancelled (or removed) since our
    // last schedule fetch: take it off air now and refetch the schedule for the details
    final listed = {for (final l in s.fixtures) l.id};
    for (final f in _byId.values) {
      if (listed.contains(f.id)) continue;
      final n = _live[f.id];
      final status = n?.value.status ?? f.status;
      if (status == FxStatus.cancelled) continue;
      changed.add(f.id);
      final cur = n?.value ?? FixtureLive.of(f);
      _liveNotifier(f.id).value = FixtureLive(id: f.id, status: FxStatus.cancelled, homeScore: cur.homeScore, awayScore: cur.awayScore,
          lastEventId: cur.lastEventId, updatedAt: s.serverNow);
    }
    for (final l in s.fixtures) {
      if (!_byId.containsKey(l.id)) {
        unknown.add(l.id);
        continue;
      }
      final n = _liveNotifier(l.id);
      final before = n.value;
      if (before.status != l.status) {
        changed.add(l.id);
        if (l.status == FxStatus.finished) finals.add(l.id);
      }
      if (!before.sameAs(l)) {
        final scored = before.status == l.status && (before.homeScore != l.homeScore || before.awayScore != l.awayScore);
        n.value = l;
        if (scored && (isFollowed(l.id) || picks.hasPick(l.id))) Haptics.light();
      }
    }
    net.value = net.value.copyWith(online: true, lastSync: DateTime.now(), fromCache: false);
    _recount(liveCount: s.liveCount);
    return (statusChanged: changed, unknown: unknown, turnedFinal: finals);
  }

  void _recount({int? liveCount}) {
    var n = 0;
    String? fl;
    for (final f in fixtures.value) {
      final isLive = _live[f.id]?.value.isLive ?? f.isLive;
      if (!isLive) continue;
      n++;
      if (fl == null && followed.value.contains(f.id)) fl = f.id;
    }
    this.liveCount.value = liveCount ?? n;
    followedLive.value = fl;
  }

  // ---- follow ----
  void toggleFollow(String id) {
    final next = {...followed.value};
    if (!next.remove(id)) next.add(id);
    followed.value = next;
    cache.setList(PrefKeys.followed, next.toList());
    _recount(liveCount: liveCount.value);
  }

  // ---- me ----
  // A /v1/me response can be overtaken: by a newer refresh, or by a local mutation (a pick the server confirmed, a
  // registration) that landed after the request went out. Each refresh takes a generation number and a mutation mark;
  // a response from an older generation is dropped, and mutations newer than its mark are re-applied on top of it.
  int _meGen = 0;
  int _mutations = 0;
  final _pickTouched = <String, int>{};
  int _regsTouched = 0;

  /// A monotonic mark for "local mutations so far" (PickService stamps confirmations with it).
  int get mutationMark => _mutations;

  /// GET /v1/me (+ /v1/me/points). Never throws; a 401 signs out (the session expired).
  Future<void> refreshMe() async {
    if (!signedIn) return;
    final gen = ++_meGen, mark = _mutations, token = session.value.token;
    if (me.value == null) meLoad.value = Load.loading;
    bool current() => gen == _meGen && signedIn && session.value.token == token;
    try {
      final r = await Future.wait([api.me(), api.points().then<PointsHistory?>((p) => p).catchError((_) => null)]);
      if (!current()) return;
      final m = _overlayLocal(r[0] as Me, mark);
      _setMe(m, fresh: true, mark: mark);
      if (r[1] != null) _setPoints(r[1] as PointsHistory);
      cache.write(PrefKeys.me, m.toJson());
      meLoad.value = Load.ready;
    } on ApiException catch (e) {
      if (!current()) return;
      if (e.isAuth) {
        await signOut();
      } else if (me.value == null) {
        meLoad.value = Load.error;
      }
    } catch (e) {
      if (!current()) return;
      _netError(e);
      if (me.value == null) meLoad.value = Load.error;
    }
  }

  /// [server] was requested at mutation mark [mark]: keep our own newer picks and registrations over its older copy.
  Me _overlayLocal(Me server, int mark) {
    final local = me.value;
    if (local == null || _mutations == mark) return server;
    final touched = {for (final e in _pickTouched.entries) if (e.value > mark) e.key};
    var m = server;
    if (touched.isNotEmpty) {
      m = m.copyWith(predictions: [
        for (final p in server.predictions) if (!touched.contains(p.fixtureId)) p,
        for (final p in local.predictions) if (touched.contains(p.fixtureId)) p,
      ]);
    }
    if (_regsTouched > mark) m = m.copyWith(registrations: local.registrations);
    return m;
  }

  /// Refreshes me when the data is older than [maxAge] (Predict and Profile call this when they open).
  Future<void> refreshMeIfStale([Duration maxAge = const Duration(seconds: 30)]) async {
    final at = meFetchedAt;
    if (at == null || DateTime.now().difference(at) > maxAge) await refreshMe();
  }

  void _setMe(Me m, {required bool fresh, int? mark}) {
    me.value = m;
    if (fresh) meFetchedAt = DateTime.now();
    session.value = SessionState(token: session.value.token, user: m.user);
    picks.syncFromServer(m.predictions, requestedAt: mark);
    _claimBadges(m.user.id);
    // stamps: the first load is the baseline (nothing "unseen"); later arrivals glow until Profile is opened
    final seenRaw = cache.getList(PrefKeys.seenStamps);
    if (seenRaw == null) {
      cache.setList(PrefKeys.seenStamps, [for (final e in m.stamps) e.name]);
      unseenStamps.value = const [];
    } else {
      final seen = {for (final s in seenRaw) Era.fromWire(s)};
      unseenStamps.value = [for (final e in m.stamps) if (!seen.contains(e)) e];
    }
  }

  /// The badge prefs belong to [userId] from now on; another account's leftovers are dropped first.
  void _claimBadges(String userId) {
    if (cache.getString(PrefKeys.badgeOwner) == userId) return;
    cache.remove(PrefKeys.seenStamps);
    cache.remove(PrefKeys.lastSeenLedgerId);
    cache.setString(PrefKeys.badgeOwner, userId);
  }

  void _setPoints(PointsHistory p) {
    points.value = p;
    final lastSeen = cache.getInt(PrefKeys.lastSeenLedgerId);
    // first sight of this account on this device: only the last 6 hours count as new
    final since = DateTime.now().subtract(const Duration(hours: 6));
    final fresh = [
      for (final e in p.entries)
        if (e.isPick && e.delta > 0 && (lastSeen == null ? e.at.isAfter(since) : e.id > lastSeen)) e,
    ];
    unseenPoints.value = fresh.fold(0, (s, e) => s + e.delta);
    unseenScored.value = {for (final e in fresh) ?e.ref};
  }

  /// Predict opened: clear the "+N" badge (Predict reads [unseenScored] first to play its stamps).
  void markPointsSeen() {
    final p = points.value;
    if (p == null || p.entries.isEmpty) return;
    final maxId = p.entries.map((e) => e.id).reduce((a, b) => a > b ? a : b);
    cache.setInt(PrefKeys.lastSeenLedgerId, maxId);
    unseenPoints.value = 0;
    unseenScored.value = const {};
  }

  /// Profile opened (after playing the stamp moments): clear the glow.
  void markStampsSeen() {
    final m = me.value;
    if (m == null) return;
    cache.setList(PrefKeys.seenStamps, [for (final e in m.stamps) e.name]);
    unseenStamps.value = const [];
  }

  /// Applies a pick the server confirmed, so `me.predictions` stays current without a refetch.
  void applyPrediction(String fixtureId, Prediction? p) {
    _pickTouched[fixtureId] = ++_mutations;
    final m = me.value;
    if (m == null) return;
    final list = [for (final x in m.predictions) if (x.fixtureId != fixtureId) x, ?p];
    me.value = m.copyWith(predictions: list);
  }

  // ---- registrations ----
  Future<Registration> register(String sportId, {String? teamName, String? college, List<Member> members = const []}) async {
    final r = await api.register(sportId, teamName: teamName, college: college, members: members);
    _regsTouched = ++_mutations;
    final m = me.value;
    if (m != null) me.value = m.copyWith(registrations: [for (final x in m.registrations) if (x.sportId != sportId) x, r]);
    unawaited(refreshMe());
    return r;
  }

  Future<Registration> withdraw(String registrationId) async {
    final r = await api.withdraw(registrationId);
    _regsTouched = ++_mutations;
    final m = me.value;
    if (m != null) me.value = m.copyWith(registrations: [for (final x in m.registrations) x.id == r.id ? r : x]);
    return r;
  }

  // ---- session ----
  Future<void> signInDev(String email, {String? name}) async => _onSession(await api.signInDev(email.trim().toLowerCase(), name: name));

  /// Google (Android/iOS). Returns false when the user cancelled.
  Future<bool> signInGoogle() async {
    final s = await GoogleAuth.signIn(api);
    if (s == null) return false;
    await _onSession(s);
    return true;
  }

  Future<void> _onSession(Session s) async {
    api.token = s.token;
    await cache.setString(PrefKeys.token, s.token);
    session.value = SessionState(token: s.token, user: s.user);
    meLoad.value = Load.loading;
    await refreshMe();
  }

  Future<void> signOut() async {
    api.token = null;
    _meGen++; // any /v1/me still in flight belongs to the old session
    _pickTouched.clear();
    meFetchedAt = null;
    session.value = SessionState.signedOut;
    await cache.remove(PrefKeys.token);
    await cache.remove(PrefKeys.me);
    // "seen" badge state belongs to this account: the next one starts from its own baseline
    await cache.remove(PrefKeys.seenStamps);
    await cache.remove(PrefKeys.lastSeenLedgerId);
    await cache.remove(PrefKeys.badgeOwner);
    me.value = null;
    points.value = null;
    unseenPoints.value = 0;
    unseenScored.value = const {};
    unseenStamps.value = const [];
    meLoad.value = Load.ready;
    picks.reset();
    try {
      await GoogleAuth.signOut();
    } catch (_) {}
  }

  // ---- lifecycle ----
  DateTime? _pausedAt;
  void onPaused() {
    _pausedAt = DateTime.now();
    poller.pause();
    picks.pause();
  }

  void onResumed() {
    final away = _pausedAt == null ? Duration.zero : DateTime.now().difference(_pausedAt!);
    _pausedAt = null;
    poller.resume();
    picks.resume();
    if (away >= const Duration(minutes: 10)) {
      resumeFlicks.value++;
      unawaited(refreshAll());
    } else if (away >= const Duration(seconds: 30)) {
      unawaited(refreshMe());
    }
  }

  void markHomeReady() {
    if (!homeReady.value) homeReady.value = true;
  }

  void replayIntro() => introReplays.value++;

  void dispose() {
    poller.stop();
    picks.dispose();
  }
}

/// Provides the AppStore. Never notifies: listen to the store's notifiers.
class AppScope extends InheritedWidget {
  const AppScope({super.key, required this.store, required super.child});
  final AppStore store;
  static AppStore of(BuildContext context) => context.getInheritedWidgetOfExactType<AppScope>()!.store;
  @override
  bool updateShouldNotify(AppScope old) => false;
}
