// BootController (APP_DESIGN.md §4.2): REAL loading progress for the TV loader.
//   prefs, token and cache snapshot .05 · fonts + precache (4 era photos, the first On Air/Next -lg, 6 tiles, 8 gallery)
//   .30 · /v1/sports + /v1/fixtures in parallel .45 · /v1/me .10 (never blocks: no token, or still pending at 2.5 s →
//   counted done) · Home's first data frame .10.
// Weak signal: with a cache, network tasks unfinished at 3.0 s are satisfied from the cache ("Signal: weak") and keep
// loading in the background. No signal: with no cache, no network progress for 6 s (or an outright failure) → Retry/Continue.
import 'dart:async';
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import '../core/tokens.dart';
import '../data/cache.dart';
import '../data/store.dart';
import '../ui/loader/noise.dart';
import '../ui/brand.dart';
import '../ui/sport_photo.dart';
import 'qa.dart';

enum IntroMode { full, quick, none, reduced }

/// Bumped when the app's look changes enough to deserve the full intro again.
const introVersion = '2027.1';

class BootController extends ChangeNotifier {
  BootController(this.store, {QaParams? qa, this.stallAfter = const Duration(seconds: 6), this.weakAfter = const Duration(seconds: 3), this.meGrace = const Duration(milliseconds: 2500)})
      : qa = qa ?? QaParams.none;
  final AppStore store;
  final QaParams qa;
  final Duration stallAfter, weakAfter, meGrace;

  /// Tests turn this off (image decoding needs real async); the assets weight then counts as done.
  static bool precacheEnabled = true;

  static const wPrefs = .05, wAssets = .30, wNet = .45, wMe = .10, wHome = .10;

  double _assets = 0, _net = 0, _me = 0, _home = 0;
  bool weak = false, noSignal = false, _started = false, _netDone = false;
  /// All tasks satisfied (progress == 1).
  bool get done => progress >= .9999;
  double get progress => (wPrefs + _assets * wAssets + _net * wNet + _me * wMe + _home * wHome).clamp(0, 1);

  Timer? _stallTimer, _weakTimer, _meTimer;

  final _signIn = Completer<void>();
  /// Completes once the QA `as=` sign-in (if any) has settled, so `open=` routes see the signed-in state.
  Future<void> get qaSignInDone => _signIn.future;

  final _netReady = Completer<void>();
  /// Completes once the public data (sports, fixtures) has landed, or been given up on.
  Future<void> get netReady => _netReady.future;

  /// Chooses the loader mode: QA param → reduced motion → full on the first launch of the day / a new version /
  /// Settings → Replay intro → otherwise quick.
  static IntroMode decideMode(AppStore store, {required bool reduced, QaParams qa = QaParams.none, bool replay = false}) {
    if (qa.intro != null) return qa.intro!;
    if (reduced) return IntroMode.reduced;
    final now = DateTime.now();
    final today = '${now.year}-${now.month}-${now.day}';
    final full = replay || store.cache.getString(PrefKeys.introDay) != today || store.cache.getString(PrefKeys.introVersion) != introVersion;
    if (full) {
      store.cache.setString(PrefKeys.introDay, today);
      store.cache.setString(PrefKeys.introVersion, introVersion);
    }
    return full ? IntroMode.full : IntroMode.quick;
  }

  /// Starts every task. [context] is used for precacheImage.
  Future<void> run(BuildContext context) async {
    if (_started) return;
    _started = true;
    _watchStall();
    unawaited(Noise.load());
    unawaited(Brand.load());
    // QA: ?as=<email> signs in before boot
    if (qa.signInAs != null) {
      try {
        await store.signInDev(qa.signInAs!, name: qa.signInAs == 'dev@thapar.edu' ? 'Aarav Mehta' : null);
      } catch (_) {}
    }
    if (!_signIn.isCompleted) _signIn.complete();
    if (!context.mounted) return;
    _home = store.homeReady.value ? 1 : 0;
    store.homeReady.addListener(_onHome);
    _runMe();
    _runNet();
    _weakTimer = Timer(weakAfter, _maybeWeak);
    unawaited(_runAssets(context));
  }

  void _onHome() {
    if (store.homeReady.value && _home < 1) {
      _home = 1;
      _changed();
    }
  }

  void _runMe() {
    if (!store.signedIn) {
      _me = 1;
      return;
    }
    // never blocks: counted done at 2.5 s, the request continues in the background
    _meTimer = Timer(meGrace, () {
      if (_me < 1) {
        _me = 1;
        _changed();
      }
    });
    store.refreshMe().whenComplete(() {
      _me = 1;
      _changed();
    });
  }

  void _runNet() {
    _netDone = false;
    var parts = 0;
    store.loadPublic(onPart: () {
      parts++;
      if (!_netDone) {
        _net = parts / 2 * .98;
        _changed();
      }
    }).then((_) {
      _netComplete();
      store.poller.start();
    }, onError: (Object e) {
      if (store.hasCache) {
        // satisfied from the cache; the offline notice tells the story
        weak = true;
        _netComplete();
        store.poller.start();
      } else {
        noSignal = true;
        notifyListeners();
      }
    });
  }

  void _netComplete() {
    if (_netDone) return;
    _netDone = true;
    if (!_netReady.isCompleted) _netReady.complete();
    _net = 1;
    _changed();
    // Home marks itself ready; if it hasn't within 600 ms of data (e.g. a stub), count it done anyway
    Timer(const Duration(milliseconds: 600), () {
      if (_home < 1) {
        _home = 1;
        _changed();
      }
    });
  }

  void _maybeWeak() {
    if (_netDone || !store.hasCache) return;
    weak = true;
    _netComplete();
    // the first loadPublic keeps going in the background (its continuation in _runNet starts the poller either way);
    // no second request pair, so an older answer can't overwrite a newer one
  }

  Future<void> _runAssets(BuildContext context) async {
    if (!precacheEnabled) {
      _assets = 1;
      _changed();
      return;
    }
    final dpr = MediaQuery.devicePixelRatioOf(context);
    final width = MediaQuery.sizeOf(context).width;
    final jobs = <Future<void> Function()>[];
    // fonts (bundled; on web this fetches them)
    for (final f in const ['BarlowCondensed-700', 'BarlowCondensed-800', 'ArchivoBlack', 'DMSans', 'PlexMono', 'InstrumentSerif-Italic']) {
      jobs.add(() => rootBundle.load('assets/fonts/$f.ttf').then((_) {}, onError: (_) {}));
    }
    Future<void> pre(String asset, double logicalWidth) {
      if (!context.mounted) return Future.value();
      return precacheImage(ResizeImage(AssetImage(asset), width: (logicalWidth * dpr).round(), policy: ResizeImagePolicy.fit), context, onError: (_, _) {});
    }

    for (final e in Era.values) {
      jobs.add(() => pre(e.photo, width));
    }
    for (final s in const ['cricket', 'badminton', 'football', 'volleyball', 'chess', 'basketball']) {
      jobs.add(() => pre(Photos.tile(s)!, 124));
    }
    for (final p in Photos.strip.take(8)) {
      jobs.add(() => pre(p.sm, 160 * p.aspect));
    }
    // the first On Air / Next header, once the fixtures are known
    jobs.add(() async {
      final t0 = DateTime.now();
      while (!_netDone && DateTime.now().difference(t0) < const Duration(seconds: 3)) {
        await Future<void>.delayed(const Duration(milliseconds: 100));
      }
      final live = store.liveFixtures;
      final first = live.isNotEmpty ? live.first : (store.upcoming.isNotEmpty ? store.upcoming.first : null);
      final asset = first == null ? null : Photos.header(first.sportId);
      if (asset != null) await pre(asset, width);
    });
    var done = 0;
    await Future.wait(jobs.map((j) => j().whenComplete(() {
          done++;
          _assets = done / jobs.length;
          _changed();
        })));
  }

  void _watchStall() {
    _stallTimer?.cancel();
    _stallTimer = Timer.periodic(const Duration(milliseconds: 250), (_) {
      if (done) {
        _stallTimer?.cancel();
        return;
      }
      // the signal is the network: assets decoding locally don't count as signal
      if (_net > _lastNet + 1e-6) {
        _lastNet = _net;
        _stallTicks = 0;
        return;
      }
      _stallTicks++;
      if (!store.hasCache && !noSignal && _stallTicks * 250 >= stallAfter.inMilliseconds) {
        noSignal = true;
        notifyListeners();
      }
    });
  }

  double _lastNet = 0;
  int _stallTicks = 0; // 250 ms ticks without progress (timer-based, so tests can fake time)

  void _changed() {
    if (_net > _lastNet) {
      _lastNet = _net;
      _stallTicks = 0;
    }
    notifyListeners();
  }

  /// "No signal" → Retry: run the network tasks again.
  void retry() {
    noSignal = false;
    _stallTicks = 0;
    notifyListeners();
    _runNet();
    _watchStall();
  }

  /// "No signal" → Continue: enter with empty states.
  void continueAnyway() {
    noSignal = false;
    if (!_netReady.isCompleted) _netReady.complete();
    _assets = _net = _me = _home = 1;
    _netDone = true;
    store.poller.start();
    notifyListeners();
  }

  @override
  void dispose() {
    _stallTimer?.cancel();
    _weakTimer?.cancel();
    _meTimer?.cancel();
    store.homeReady.removeListener(_onHome);
    super.dispose();
  }
}
