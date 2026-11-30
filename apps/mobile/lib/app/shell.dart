// Shell (APP_DESIGN.md §4.1, §6.1): Stack[tabs (kept alive like an IndexedStack), TopWash, dock scrim, OfflineNotice,
// Dock, TvLoader]. The tabs are built under the loader from frame 1 with TickerMode off. Tab change: the outgoing tab
// fades over 90 ms (exit), the incoming fades in and slides 16 px in the direction of travel over 260 ms (emphasized);
// the wash and the dock colour blend over the same time. Android back: sheet → route → Home tab → exit.
import 'package:material_ui/material_ui.dart';
import '../core/keys.dart';
import '../core/motion.dart';
import '../core/tokens.dart';
import '../data/store.dart';
import '../features/home/home_page.dart';
import '../features/live/live_page.dart';
import '../features/predict/predict_page.dart';
import '../features/profile/profile_page.dart';
import '../ui/dock/dock.dart';
import '../ui/loader/tv_loader.dart';
import '../ui/offline_notice.dart';
import '../ui/pressable.dart';
import '../ui/static_flash.dart';
import 'boot.dart';
import 'qa.dart';
import 'routes.dart';

class Shell extends StatefulWidget {
  const Shell({super.key, required this.qa});
  final QaParams qa;
  @override
  State<Shell> createState() => _ShellState();
}

class _ShellState extends State<Shell> with TickerProviderStateMixin {
  late final AppStore store = AppScope.of(context);
  BootController? _boot;
  IntroMode? _mode;
  bool _loaderVisible = false, _ticking = false, _booted = false, _qaApplied = false, _replayPending = false;
  late final _tabIn = AnimationController(vsync: this, duration: const Duration(milliseconds: 260), value: 1);
  late final _tabOut = AnimationController(vsync: this, duration: const Duration(milliseconds: 90), value: 1);
  late final _reveal = AnimationController.unbounded(vsync: this);
  AppTab _tab = AppTab.home;
  AppTab? _outgoing;
  final _flash = StaticFlashController();
  late final AppLifecycleListener _life;
  final _pages = const [HomePage(), LivePage(), PredictPage(), ProfilePage()];

  @override
  void initState() {
    super.initState();
    _life = AppLifecycleListener(
      onHide: () => store.onPaused(),
      onShow: () => store.onResumed(),
    );
    _reveal.addListener(() => store.dock.reveal.value = _reveal.value);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_booted) return;
    _booted = true;
    _tab = store.dock.tab.value;
    store.dock.tab.addListener(_onTab);
    store.resumeFlicks.addListener(_onResumeFlick);
    store.introReplays.addListener(_onReplay);
    store.dock.onLongPressLive = Routes.openLiveShortcut;
    store.dock.onLongPressProfile = Routes.openPass;
    _startBoot(replay: false);
  }

  void _startBoot({required bool replay}) {
    final reduced = store.settings.reducedFor(MediaQuery.disableAnimationsOf(context));
    _mode = BootController.decideMode(store, reduced: reduced, qa: replay ? QaParams.none : widget.qa, replay: replay);
    final boot = _boot = BootController(store, qa: replay ? QaParams.none : widget.qa);
    if (_mode == IntroMode.none) {
      _loaderVisible = false;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        boot.run(context);
        _enter(instant: true);
      });
    } else {
      _loaderVisible = true;
      _ticking = false;
      if (replay) {
        store.dock.reveal.value = 0;
        _reveal.value = 0;
      }
      WidgetsBinding.instance.addPostFrameCallback((_) => boot.run(context));
    }
  }

  /// The loader pushed through the glass (or there is no loader): Home's entrance, then the dock rises last.
  void _enter({bool instant = false}) {
    setState(() => _ticking = true);
    final reduced = Motion.reducedOf(context);
    HomePage.playEntrance();
    if (instant || reduced) {
      _reveal.value = 1;
    } else {
      Future.delayed(const Duration(milliseconds: 240), () {
        if (mounted) _reveal.animateWith(Spring.glide.sim(_reveal.value, 1));
      });
    }
    // QA: initial tab and route, on the first boot only (never again on Settings → Replay intro)
    if (_qaApplied) return;
    _qaApplied = true;
    final qa = widget.qa;
    if (qa.tab != null && qa.tab != store.dock.tab.value) store.dock.select(qa.tab!, haptic: false);
    if (qa.open != null) {
      // after the `as=` sign-in has settled, so e.g. open=pass never races it into the sign-in gate
      // ...and after the fixtures have landed (or 6 s), so e.g. open=match gets its channel list
      final boot = _boot;
      final ready = boot == null
          ? Future<void>.value()
          : Future.wait([boot.qaSignInDone, boot.netReady]).timeout(const Duration(seconds: 6), onTimeout: () => const []);
      Future.wait([ready, Future<void>.delayed(Duration(milliseconds: instant ? 400 : 250))]).then((_) {
        if (mounted) Routes.openQa(qa.open!);
      });
    }
  }

  /// Settings → Replay intro: close every sheet and route first (the loader lives in the shell, under them), let them
  /// finish leaving, then power the set on again. It hands off to Home, like a cold start.
  void _onReplay() {
    if (_loaderVisible || _replayPending) return;
    _replayPending = true;
    rootNavigatorKey.currentState?.popUntil((r) => r.isFirst);
    final wait = Motion.reducedOf(context) ? Dur.reducedFade : const Duration(milliseconds: 360);
    Future.delayed(wait, () {
      _replayPending = false;
      if (!mounted || _loaderVisible) return;
      _boot?.dispose();
      setState(() => _startBoot(replay: true));
      // under the loader: back to Home at the top, so the push through the glass lands on On Air
      if (store.dock.tab.value != AppTab.home) store.dock.select(AppTab.home, haptic: false);
      store.dock.compact.value = false;
    });
  }

  void _onResumeFlick() => _flash.flash();

  void _onTab() {
    final next = store.dock.tab.value;
    if (next == _tab) return;
    setState(() {
      _outgoing = _tab;
      _tab = next;
    });
    if (Motion.reducedOf(context)) {
      _tabIn.value = 1;
      _outgoing = null;
      return;
    }
    _tabOut.forward(from: 0).whenCompleteOrCancel(() {
      if (mounted) setState(() => _outgoing = null);
    });
    _tabIn.forward(from: 0);
  }

  @override
  void dispose() {
    store.dock.tab.removeListener(_onTab);
    store.resumeFlicks.removeListener(_onResumeFlick);
    store.introReplays.removeListener(_onReplay);
    _life.dispose();
    _boot?.dispose();
    _tabIn.dispose();
    _tabOut.dispose();
    _reveal.dispose();
    super.dispose();
  }

  /// One tab, always wrapped the same way (so nothing remounts mid-transition).
  Widget _tabLayer(int i) {
    final tab = AppTab.values[i];
    final current = tab == _tab, outgoing = tab == _outgoing;
    var opacity = 1.0, dx = 0.0;
    if (current && _tabIn.value < 1) {
      final dir = (_outgoing?.index ?? store.dock.previous.index) < i ? 1.0 : -1.0;
      final t = Ease.emphasized.transform(_tabIn.value);
      opacity = t;
      dx = (1 - t) * 16 * dir;
    } else if (outgoing) {
      opacity = 1 - Ease.exit.transform(_tabOut.value);
    }
    return Offstage(
      offstage: !current && !outgoing,
      child: IgnorePointer(
        ignoring: outgoing,
        child: Opacity(
          opacity: opacity.clamp(0.0, 1.0),
          child: Transform.translate(
            offset: Offset(dx, 0),
            child: TickerMode(enabled: _ticking && current, child: Accent(color: tab.accent, child: _pages[i])),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final mq = MediaQuery.of(context);
    return PopScope(
      canPop: _tab == AppTab.home && !_loaderVisible,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop && _tab != AppTab.home) Routes.switchTab(AppTab.home);
      },
      child: Material(
        color: C.ink,
        child: StaticFlash(
          controller: _flash,
          child: Stack(children: [
            // the tabs: kept alive; the outgoing one fades out above the incoming one
            Positioned.fill(
              child: AnimatedBuilder(
                animation: Listenable.merge([_tabIn, _tabOut]),
                builder: (context, _) => Stack(children: [
                  for (var i = 0; i < 4; i++)
                    if (AppTab.values[i] != _outgoing) Positioned.fill(key: ValueKey(i), child: _tabLayer(i)),
                  if (_outgoing != null) Positioned.fill(key: ValueKey(_outgoing!.index), child: _tabLayer(_outgoing!.index)),
                ]),
              ),
            ),
            // the top wash: a 320 px radial in the tab accent at 7%
            Positioned(
              top: 0,
              left: 0,
              right: 0,
              height: 320,
              child: IgnorePointer(
                child: TweenAnimationBuilder<Color?>(
                  tween: ColorTween(end: _tab.accent),
                  duration: Dur.slow,
                  builder: (context, c, _) => DecoratedBox(
                    decoration: BoxDecoration(
                      gradient: RadialGradient(
                        center: const Alignment(0, -1.1),
                        radius: 1.1,
                        colors: [c!.withValues(alpha: .07), c.withValues(alpha: 0)],
                      ),
                    ),
                  ),
                ),
              ),
            ),
            // the dock scrim: 120 px, ink 0% → 85%
            Positioned(
              left: 0,
              right: 0,
              bottom: 0,
              height: L.dockScrim + mq.padding.bottom * .5,
              child: IgnorePointer(
                child: ValueListenableBuilder<double>(
                  valueListenable: store.dock.reveal,
                  builder: (context, r, child) => Opacity(opacity: r.clamp(0.0, 1.0), child: child),
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.topCenter,
                        end: Alignment.bottomCenter,
                        colors: [C.ink.withValues(alpha: 0), C.ink.withValues(alpha: .85)],
                      ),
                    ),
                  ),
                ),
              ),
            ),
            const OfflineNotice(),
            const Dock(),
            if (_loaderVisible && _boot != null && _mode != null)
              Positioned.fill(
                child: TvLoader(
                  key: ValueKey(_boot),
                  boot: _boot!,
                  mode: _mode!,
                  hold: Duration(milliseconds: widget.qa.holdMs),
                  onPush: () => _enter(),
                  onFinished: () {
                    if (mounted) setState(() => _loaderVisible = false);
                  },
                ),
              ),
          ]),
        ),
      ),
    );
  }
}
