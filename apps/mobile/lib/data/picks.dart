// PickService (APP_DESIGN.md §7): one request in flight per fixture, the latest desired state always wins.
//
// Per fixture it keeps `desired` (what the UI shows), `confirmed` (what the server has) and whether a request is in
// flight. When a request completes and `desired` moved meanwhile, it sends the latest desired state, so a team tap
// followed by a margin tap never races. Network errors retry at 2, 4, 8, 16, then every 30 s while in the foreground,
// until success ("Saved"), a 409 (the lock plays, a toast shows, the server state wins) or kick-off passes locally
// (roll back with a shake: "Your pick didn't reach us before kick-off"). Other errors roll back with a shake.
// Nothing is persisted across launches; the server decides the lock.
import 'dart:async';
import 'package:flutter/foundation.dart';
import '../core/haptics.dart';
import '../ui/toast.dart';
import 'api.dart';
import 'models.dart';
import 'store.dart';

/// A pick value: the winning side and an optional margin ('1' | '2' | '3' | '4+').
@immutable
class Pick {
  const Pick(this.side, [this.margin]);
  final Side side;
  final String? margin;
  Pick withMargin(String? m) => Pick(side, m);
  @override
  bool operator ==(Object other) => other is Pick && other.side == side && other.margin == margin;
  @override
  int get hashCode => Object.hash(side, margin);
  @override
  String toString() => 'Pick(${side.name}, $margin)';
}

enum PickPhase {
  /// nothing happening (shows the desired pick, or nothing)
  idle,
  /// a request has been out for more than 300 ms (or is waiting to retry): "Sending…"
  sending,
  /// the server confirmed the latest change: "Saved" (with Undo for 5 s)
  saved,
  /// the fixture is locked (server 409, or kick-off passed): "Locked"
  locked,
}

@immutable
class PickState {
  const PickState({this.desired, this.confirmed, this.pendingSide, this.inFlight = false, this.sending = false, this.saved = false,
      this.canUndo = false, this.locked = false, this.shakes = 0, this.locks = 0});
  /// What the UI shows.
  final Pick? desired;
  /// What the server has.
  final Pick? confirmed;
  /// Signed-out tap waiting for sign-in (show the half at indigo 30%).
  final Side? pendingSide;
  final bool inFlight;
  /// Show "Sending…" (in flight > 300 ms, or retrying).
  final bool sending;
  /// The last change reached the server (shown until the next change).
  final bool saved;
  /// Undo is available (5 s after a save).
  final bool canUndo;
  final bool locked;
  /// Increments on each rollback: play one 6 px shake (300 ms) when it changes.
  final int shakes;
  /// Increments when a 409 arrives: play the lock shutter when it changes.
  final int locks;

  PickPhase get phase => locked ? PickPhase.locked : sending ? PickPhase.sending : saved ? PickPhase.saved : PickPhase.idle;
  Side? get side => desired?.side;
  String? get margin => desired?.margin;

  PickState copyWith({Object? desired = _keep, Object? confirmed = _keep, Object? pendingSide = _keep, bool? inFlight, bool? sending, bool? saved,
          bool? canUndo, bool? locked, int? shakes, int? locks}) =>
      PickState(
        desired: identical(desired, _keep) ? this.desired : desired as Pick?,
        confirmed: identical(confirmed, _keep) ? this.confirmed : confirmed as Pick?,
        pendingSide: identical(pendingSide, _keep) ? this.pendingSide : pendingSide as Side?,
        inFlight: inFlight ?? this.inFlight, sending: sending ?? this.sending, saved: saved ?? this.saved, canUndo: canUndo ?? this.canUndo,
        locked: locked ?? this.locked, shakes: shakes ?? this.shakes, locks: locks ?? this.locks,
      );
}

const _keep = Object();

class _Slot {
  _Slot(this.notifier);
  final ValueNotifier<PickState> notifier;
  Timer? sendingTimer, retryTimer, undoTimer;
  int attempt = 0;
  /// The server state before the current editing burst (what Undo restores).
  Pick? undoBase;
  bool undoing = false;
  /// The store's mutation mark when the server last confirmed this slot (a /v1/me requested earlier is older news).
  int confirmedMark = -1;
  void cancelTimers() {
    sendingTimer?.cancel();
    retryTimer?.cancel();
    undoTimer?.cancel();
  }

  /// Back to a blank slot in place: listeners keep the same notifier across sign-out and sign-in.
  void clear() {
    cancelTimers();
    attempt = 0;
    undoBase = null;
    undoing = false;
    confirmedMark = -1;
    notifier.value = const PickState();
  }
}

class PickService {
  PickService(this._store);
  final AppStore _store;
  final _slots = <String, _Slot>{};
  bool _paused = false;
  /// Bumped by [reset] (sign-out): replies to requests sent for the previous session are ignored.
  int _session = 0;

  /// Retry schedule for network errors.
  static const backoff = [Duration(seconds: 2), Duration(seconds: 4), Duration(seconds: 8), Duration(seconds: 16), Duration(seconds: 30)];
  static const undoWindow = Duration(seconds: 5);
  static const sendingDelay = Duration(milliseconds: 300);

  _Slot _slot(String id) => _slots.putIfAbsent(id, () {
        final p = _store.me.value?.predictionFor(id);
        final pick = p == null ? null : Pick(p.winner, p.margin);
        return _Slot(ValueNotifier(PickState(desired: pick, confirmed: pick, locked: p?.locked ?? false)));
      });

  /// The pick state for a fixture (listen to it).
  ValueListenable<PickState> state(String fixtureId) => _slot(fixtureId).notifier;
  PickState stateOf(String fixtureId) => _slot(fixtureId).notifier.value;
  bool hasPick(String fixtureId) => _slots[fixtureId]?.notifier.value.desired != null || _store.me.value?.predictionFor(fixtureId) != null;

  // ---- user intents (call only when signed in; wrap with AuthGate.require otherwise) ----

  /// Pick a winner (keeps the chosen margin).
  void pick(String fixtureId, Side side) {
    final s = _slot(fixtureId).notifier.value;
    _edit(fixtureId, Pick(side, s.desired?.margin));
  }

  /// Set the margin ('1'..'4+') or clear it (null). Needs a side; ignored otherwise.
  void setMargin(String fixtureId, String? margin) {
    final d = _slot(fixtureId).notifier.value.desired;
    if (d == null) return;
    _edit(fixtureId, d.withMargin(margin));
  }

  /// Tap the selected margin again → clear it; otherwise select it.
  void toggleMargin(String fixtureId, String margin) {
    final d = _slot(fixtureId).notifier.value.desired;
    if (d == null) return;
    setMargin(fixtureId, d.margin == margin ? null : margin);
  }

  /// "Clear pick": DELETE.
  void clear(String fixtureId) => _edit(fixtureId, null);

  /// "Undo": restores the server state from before the last change (PUT, or DELETE if there was no pick).
  void undo(String fixtureId) {
    final slot = _slot(fixtureId);
    if (!slot.notifier.value.canUndo) return;
    slot.undoing = true;
    final base = slot.undoBase;
    slot.undoTimer?.cancel();
    _set(slot, slot.notifier.value.copyWith(canUndo: false));
    _edit(fixtureId, base, isUndo: true);
  }

  /// Signed-out tap: show the side as pending while the sign-in sheet is up.
  void setPending(String fixtureId, Side? side) => _set(_slot(fixtureId), _slot(fixtureId).notifier.value.copyWith(pendingSide: side));
  void clearPending(String fixtureId) => setPending(fixtureId, null);

  void _edit(String id, Pick? next, {bool isUndo = false}) {
    final slot = _slot(id);
    final s = slot.notifier.value;
    if (s.locked) {
      // e.g. a signed-out tap whose sign-in finished after kick-off: drop the pending half and say why
      if (s.pendingSide != null) _set(slot, s.copyWith(pendingSide: null));
      Toast.show('Kick-off passed. Picks are closed.');
      return;
    }
    // a new editing burst starts from a settled state: remember what Undo should restore
    if (!isUndo && !s.inFlight && s.desired == s.confirmed) slot.undoBase = s.confirmed;
    if (!isUndo) slot.undoing = false;
    slot.undoTimer?.cancel();
    _set(slot, s.copyWith(desired: next, pendingSide: null, saved: false, canUndo: false));
    // a new tap while waiting to retry sends right away
    if (slot.retryTimer?.isActive ?? false) {
      slot.retryTimer!.cancel();
      slot.attempt = 0;
    }
    _kick(id);
  }

  void _kick(String id) {
    final slot = _slot(id);
    final s = slot.notifier.value;
    if (s.inFlight || _paused) return;
    if (s.desired == s.confirmed) {
      if (s.sending) _set(slot, s.copyWith(sending: false));
      return;
    }
    final target = s.desired;
    _set(slot, s.copyWith(inFlight: true));
    slot.sendingTimer?.cancel();
    slot.sendingTimer = Timer(sendingDelay, () {
      final now = slot.notifier.value;
      if (now.inFlight && !now.sending) _set(slot, now.copyWith(sending: true));
    });
    final Future<Prediction?> req = target == null
        ? _store.api.deletePrediction(id).then<Prediction?>((_) => null).catchError((Object e) {
            if (e is ApiException && e.status == 404) return null; // nothing to delete: already in the desired state
            throw e;
          })
        : _store.api.putPrediction(id, target.side, target.margin);
    final session = _session;
    req.then((p) {
      if (session == _session) _ok(id, target, p);
    }, onError: (Object e) {
      if (session == _session) _fail(id, target, e);
    });
  }

  void _ok(String id, Pick? sent, Prediction? p) {
    final slot = _slot(id);
    slot.sendingTimer?.cancel();
    slot.attempt = 0;
    final s = slot.notifier.value;
    _store.applyPrediction(id, p);
    slot.confirmedMark = _store.mutationMark;
    if (s.desired != sent) {
      // the user moved on while this was in flight: send the latest
      _set(slot, s.copyWith(confirmed: sent, inFlight: false));
      _kick(id);
      return;
    }
    final undoable = !slot.undoing && slot.undoBase != sent;
    _set(slot, s.copyWith(confirmed: sent, inFlight: false, sending: false, saved: true, canUndo: undoable));
    Haptics.medium();
    if (undoable) {
      slot.undoTimer = Timer(undoWindow, () => _set(slot, slot.notifier.value.copyWith(canUndo: false)));
    }
    slot.undoing = false;
  }

  void _fail(String id, Pick? sent, Object e) {
    final slot = _slot(id);
    slot.sendingTimer?.cancel();
    final s = slot.notifier.value;
    if (e is ApiException && e.isLocked) {
      _set(slot, s.copyWith(desired: s.confirmed, inFlight: false, sending: false, saved: false, canUndo: false, locked: true, locks: s.locks + 1));
      Haptics.medium();
      Toast.show('Kick-off passed. Picks are closed.');
      _store.refreshMe();
      return;
    }
    if (e is OfflineException) {
      final f = _store.fixture(id);
      if (f != null && !_store.clock.now().isBefore(f.startsAt)) {
        _rollback(slot, "Your pick didn't reach us before kick-off");
        return;
      }
      final wait = backoff[slot.attempt.clamp(0, backoff.length - 1)];
      slot.attempt++;
      _set(slot, s.copyWith(inFlight: false, sending: true));
      slot.retryTimer?.cancel();
      slot.retryTimer = Timer(wait, () => _kick(id));
      return;
    }
    // any other 4xx / 5xx: roll back to what the server has
    _rollback(slot, e is ApiException && e.isAuth ? 'Sign in again to save your pick' : "Couldn't save your pick");
  }

  void _rollback(_Slot slot, String? toast) {
    slot.attempt = 0;
    slot.retryTimer?.cancel();
    final s = slot.notifier.value;
    _set(slot, s.copyWith(desired: s.confirmed, inFlight: false, sending: false, saved: false, canUndo: false, shakes: s.shakes + 1));
    if (toast != null) Toast.show(toast);
  }

  void _set(_Slot slot, PickState s) => slot.notifier.value = s;

  /// Adopts the server's picks for fixtures that are settled locally (no edit in flight or waiting). [requestedAt] is
  /// the store's mutation mark when that snapshot was requested: a slot the server confirmed after it keeps its state.
  void syncFromServer(List<Prediction> preds, {int? requestedAt}) {
    final byId = {for (final p in preds) p.fixtureId: p};
    final now = _store.clock.now();
    for (final e in _slots.entries) {
      final slot = e.value;
      final s = slot.notifier.value;
      final p = byId[e.key];
      if (requestedAt != null && slot.confirmedMark > requestedAt) continue; // we know better than this snapshot
      final server = p == null ? null : Pick(p.winner, p.margin);
      // a local-only lock (the countdown, or a clock ahead of the server's) lifts when the server says the pick is
      // open and kick-off is still ahead; a server lock always wins
      final f = _store.fixture(e.key);
      final reopened = p != null && !p.locked && s.locked && f != null && f.isScheduled && now.isBefore(f.startsAt);
      final locked = (p?.locked ?? false) || (s.locked && !reopened);
      if (s.inFlight || s.desired != s.confirmed || (slot.retryTimer?.isActive ?? false)) {
        if (locked != s.locked) _set(slot, s.copyWith(locked: locked));
        continue;
      }
      if (server != s.confirmed || locked != s.locked) {
        _set(slot, s.copyWith(desired: server, confirmed: server, locked: locked));
      }
    }
  }

  /// Marks a fixture locked locally (e.g. the kick-off countdown reached zero).
  void markLocked(String fixtureId) {
    final slot = _slot(fixtureId);
    if (!slot.notifier.value.locked) _set(slot, slot.notifier.value.copyWith(locked: true, canUndo: false));
  }

  void pause() => _paused = true;
  void resume() {
    _paused = false;
    for (final id in _slots.keys.toList()) {
      final s = _slots[id]!.notifier.value;
      if (!s.inFlight && s.desired != s.confirmed) _kick(id);
    }
  }

  /// Sign-out: every slot goes blank in place (the same notifiers, so widgets that cached `state(id)` stay live).
  /// Replies still in flight for the old session are ignored.
  void reset() {
    _session++;
    for (final s in _slots.values) {
      s.clear();
    }
  }

  void dispose() {
    _session++;
    for (final s in _slots.values) {
      s.cancelTimers();
    }
  }
}
