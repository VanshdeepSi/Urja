// LivePoller (APP_DESIGN.md §7): polls /v1/live with If-None-Match every 10 s in the foreground while something is
// live or a fixture starts within 15 minutes, otherwise every 60 s; backs off 10, 20, 40, 60 s on errors; pauses in the
// background. Updates the per-fixture notifiers, refetches /v1/fixtures on unknown ids or a status change, and
// refreshes me when a picked fixture turns final.
import 'dart:async';
import 'api.dart';
import 'store.dart';

class LivePoller {
  LivePoller(this._store);
  final AppStore _store;
  Timer? _timer;
  String? _etag;
  int _errors = 0;
  bool _running = false, _paused = false, _busy = false;

  static const fast = Duration(seconds: 10), slow = Duration(seconds: 60);
  static const errorBackoff = [Duration(seconds: 10), Duration(seconds: 20), Duration(seconds: 40), Duration(seconds: 60)];

  /// Idempotent: boot, "No signal" → Continue and a weak-signal boot may all ask; only the first starts the loop.
  void start() {
    if (_running) return;
    _running = true;
    pollNow();
  }

  void stop() {
    _running = false;
    _timer?.cancel();
  }

  void pause() {
    _paused = true;
    _timer?.cancel();
  }

  void resume() {
    if (!_paused) return;
    _paused = false;
    if (_running) pollNow();
  }

  Duration get interval {
    final now = _store.clock.now();
    if (_store.liveCount.value > 0) return fast;
    for (final f in _store.fixtures.value) {
      if (f.isScheduled && f.startsAt.isAfter(now.subtract(const Duration(minutes: 30))) && f.startsAt.isBefore(now.add(const Duration(minutes: 15)))) return fast;
    }
    return slow;
  }

  Future<void> pollNow() async {
    if (_busy) return;
    _busy = true;
    _timer?.cancel();
    try {
      final r = await _store.api.live(etag: _etag);
      _etag = r.etag;
      _errors = 0;
      final snap = r.snapshot;
      if (snap != null) {
        final res = _store.applyLive(snap);
        if (res.unknown.isNotEmpty || res.statusChanged.isNotEmpty) await _store.refreshFixtures();
        if (res.turnedFinal.any(_store.picks.hasPick)) unawaited(_store.refreshMe());
      } else {
        // 304: what we have is current
        _store.net.value = _store.net.value.copyWith(online: true, lastSync: DateTime.now(), fromCache: false);
      }
    } catch (e) {
      _errors++;
      if (e is OfflineException) _store.net.value = _store.net.value.copyWith(online: false);
    } finally {
      _busy = false;
      _schedule();
    }
  }

  void _schedule() {
    if (!_running || _paused) return;
    final wait = _errors > 0 ? errorBackoff[(_errors - 1).clamp(0, errorBackoff.length - 1)] : interval;
    _timer?.cancel();
    _timer = Timer(wait, pollNow);
  }
}
