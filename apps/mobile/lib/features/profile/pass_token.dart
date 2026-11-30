// The pass token (APP_DESIGN.md §6.6), held in memory only. While someone watches (the pass page, the card's back):
//   GET /v1/me/pass every 10 s, so a volunteer's stamp lands live;
//   the QR on screen keeps its token until less than 30 s of validity remain, then swaps to the newest one;
//   offline, a cached token is shown while it is still valid, then "Connect to show your pass".
// Nothing runs in the background (§10): while the app is hidden the poll and the tick stop; on return the token is
// fetched at once if the one on screen is about to swap (or a stamp may have landed meanwhile).
// Token times are converted to the device clock with the response's serverNow, so a skewed phone clock can't keep an
// expired token on screen.
import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart' show AppLifecycleListener, AppLifecycleState;
import '../../core/tokens.dart';
import '../../data/api.dart';
import '../../data/models.dart';
import '../../data/store.dart';

/// A token with its expiry on the device clock.
@immutable
class HeldPass {
  const HeldPass(this.token, this.expiresLocal, this.receivedAt);
  factory HeldPass.of(PassToken t, DateTime receivedAt) => HeldPass(t, receivedAt.add(t.expiresAt.difference(t.serverNow)), receivedAt);
  final PassToken token;
  final DateTime expiresLocal, receivedAt;
  Duration left(DateTime now) => expiresLocal.difference(now);
  bool validAt(DateTime now) => expiresLocal.isAfter(now);
  /// Total validity when issued (60 s on the server today).
  Duration get life => expiresLocal.difference(receivedAt);
}

/// loading: waiting for the first token · ready: a live token · offline: a cached token that is still valid ·
/// connect: offline with no valid token ("Connect to show your pass") · error: the server refused (Retry).
enum PassView { loading, ready, offline, connect, error }

class PassTokens extends ChangeNotifier {
  PassTokens(this.store, {DateTime Function()? now}) : _now = now ?? DateTime.now;

  /// One per store (the pass page and the card's back share it).
  static PassTokens of(AppStore store) {
    final cur = _instance;
    if (cur != null && identical(cur.store, store)) return cur;
    return _instance = PassTokens(store);
  }

  static PassTokens? _instance;

  static const pollEvery = Duration(seconds: 10);
  /// Swap to a fresh token when less than this remains.
  static const refreshBelow = Duration(seconds: 30);

  final AppStore store;
  final DateTime Function() _now;
  DateTime now() => _now();

  HeldPass? _shown, _latest;
  bool _offline = false, _failed = false, _retrying = false;
  Future<void>? _inflight;
  int _retryFailures = 0;
  List<Era> _stamps = const [];
  int _watchers = 0;
  Timer? _poll, _tick;
  AppLifecycleListener? _life;
  bool _paused = false;
  String? _userId;

  /// The token on screen, or null (none yet, or the cached one has expired).
  HeldPass? get shown {
    final s = _shown;
    return s != null && s.validAt(now()) ? s : null;
  }

  /// Stamps as of the last /v1/me/pass (null until the first answer).
  List<Era>? get stamps => _everFetched ? _stamps : null;
  bool _everFetched = false;
  bool get offline => _offline;

  /// A user-tapped Retry is running: the Retry control shows "Connecting…" until it settles (at least [retryMinBusy],
  /// so an instant failure still reads as an attempt).
  bool get retrying => _retrying;

  /// Bumps each time a user-tapped Retry ends without a token (the control shakes).
  int get retryFailures => _retryFailures;

  static const retryMinBusy = Duration(milliseconds: 650);

  PassView get view {
    if (shown != null) return _offline ? PassView.offline : PassView.ready;
    if (_offline) return PassView.connect;
    if (_failed) return PassView.error;
    return PassView.loading;
  }

  /// Time until the QR swaps to a fresh token ("Refreshes in 0:24").
  Duration? refreshesIn() {
    final s = shown;
    if (s == null) return null;
    final d = s.left(now()) - refreshBelow;
    return d.isNegative ? Duration.zero : d;
  }

  /// Picks the token to show: the current one while it keeps at least [refreshBelow], else the newest valid one.
  /// Pure, for tests.
  static HeldPass? choose(HeldPass? current, HeldPass? latest, DateTime now) {
    final curOk = current != null && current.validAt(now);
    final latestOk = latest != null && latest.validAt(now);
    if (curOk && current.left(now) >= refreshBelow) return current;
    if (latestOk && (!curOk || latest.expiresLocal.isAfter(current.expiresLocal))) return latest;
    return curOk ? current : null;
  }

  /// Start watching (polls every 10 s and ticks once a second). Pair with [unwatch].
  void watch() {
    _resetIfUserChanged();
    _watchers++;
    if (_watchers > 1) return;
    // hidden / paused / detached stop everything; back to resumed starts again (inactive, e.g. a system dialog over
    // the pass, keeps it running). onStateChange rather than onHide/onShow, so a first state with no history counts.
    _life = AppLifecycleListener(onStateChange: (s) => switch (s) {
          AppLifecycleState.resumed => resume(),
          AppLifecycleState.inactive => null,
          _ => pause(),
        });
    _paused = false;
    _start();
  }

  void unwatch() {
    if (_watchers == 0) return;
    _watchers--;
    if (_watchers > 0) return;
    _life?.dispose();
    _life = null;
    _paused = false;
    _stop();
  }

  /// Whether the poll and the 1 Hz tick are running (someone watches and the app is in the foreground).
  bool get running => _poll != null;

  /// The app went to the background: stop polling and ticking (the watchers stay registered).
  void pause() {
    if (_watchers == 0 || _paused) return;
    _paused = true;
    _stop();
  }

  /// Back in the foreground: tick at once (an expired token leaves the screen) and fetch now if the token on screen
  /// has less than [refreshBelow] left or the last answer is older than a poll (a stamp may have landed meanwhile).
  void resume() {
    if (_watchers == 0 || !_paused) return;
    _paused = false;
    _onTick();
    _start();
  }

  void _start() {
    _poll?.cancel();
    _tick?.cancel();
    _poll = Timer.periodic(pollEvery, (_) => fetch());
    _tick = Timer.periodic(const Duration(seconds: 1), (_) => _onTick());
    final s = shown;
    if (s == null || s.left(now()) < refreshBelow || now().difference(s.receivedAt) > pollEvery) fetch();
  }

  void _stop() {
    _poll?.cancel();
    _tick?.cancel();
    _poll = _tick = null;
  }

  void _resetIfUserChanged() {
    final id = store.session.value.user?.id ?? store.me.value?.user.id;
    if (id != _userId) {
      _userId = id;
      _shown = _latest = null;
      _stamps = const [];
      _everFetched = false;
      _offline = _failed = false;
    }
  }

  PassView? _lastView;
  HeldPass? _lastShown;
  void _onTick() {
    final next = choose(_shown, _latest, now());
    if (!identical(next, _shown) && next != null) _shown = next;
    // tell listeners when the visible state changes (expiry, a swap); the 1 Hz labels tick on their own
    final v = view, s = shown;
    if (v != _lastView || !identical(s, _lastShown)) {
      _lastView = v;
      _lastShown = s;
      notifyListeners();
    }
  }

  /// GET /v1/me/pass now (the 10 s poll). While one is in flight, callers share it.
  Future<void> fetch() {
    if (!store.signedIn) return Future.value();
    return _inflight ??= _fetch().whenComplete(() => _inflight = null);
  }

  /// A user-tapped Retry. It is never dropped: if the poll's request is in flight, it waits for that one and, unless that
  /// brought a live token, asks again with a fresh request. [retrying] is true throughout (and for at least [retryMinBusy]); if it still has no
  /// token afterwards, [retryFailures] bumps. Returns whether a token is on screen.
  Future<bool> retry() async {
    if (_retrying) return shown != null;
    _retrying = true;
    notifyListeners();
    final minBusy = Future<void>.delayed(retryMinBusy);
    try {
      final pending = _inflight;
      if (pending != null) await pending;
      // the poll's answer may already be the fix; otherwise ask again now (the network may have just come back)
      if (pending == null || shown == null || _offline) await fetch();
      await minBusy;
    } finally {
      _retrying = false;
    }
    final ok = shown != null;
    if (!ok) _retryFailures++;
    _lastView = view;
    _lastShown = shown;
    notifyListeners();
    return ok;
  }

  Future<void> _fetch() async {
    try {
      final t = await store.api.pass();
      final held = HeldPass.of(t, now());
      _latest = held;
      _shown = choose(_shown, held, now());
      _offline = _failed = false;
      _stamps = [for (final s in t.stamps) s.era];
      _everFetched = true;
    } on OfflineException {
      _offline = true;
    } on ApiException catch (e) {
      if (e.isAuth) {
        unawaited(store.refreshMe()); // a dead session signs out; the pass page closes itself
      }
      _failed = true;
    } catch (_) {
      _failed = true;
    }
    _lastView = view;
    _lastShown = shown;
    notifyListeners();
  }

  /// Forget the token (sign-out; tests).
  void clear() {
    _shown = _latest = null;
    _stamps = const [];
    _everFetched = false;
    _offline = _failed = false;
    notifyListeners();
  }

  /// Tests: set the held tokens directly.
  @visibleForTesting
  void debugSet({HeldPass? shown, HeldPass? latest, bool offline = false}) {
    _shown = shown;
    _latest = latest;
    _offline = offline;
    notifyListeners();
  }

  @override
  void dispose() {
    _life?.dispose();
    _stop();
    super.dispose();
  }
}
