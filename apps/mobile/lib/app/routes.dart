// Navigation (APP_DESIGN.md §3, §7). One root Navigator: routes and sheets cover the dock.
//   UrjaPageRoute: 420 ms on the `sheet` spring; the new page rises 24 px and fades in; the page behind scales to .96
//     and dims to 50% (secondaryAnimation). The Shell itself is built through onGenerateInitialRoutes with it.
//   UrjaSheetRoute: a non-opaque PageRoute, ink scrim at 60%, detents (default .6 and .92), rubber-band past the top,
//     a flick dismisses it, inner scroll hands off at offset 0 (SheetScaffold wires it).
//   DragDismiss: drag a page down (at inner offset 0) to close; pops past 30% of the height or faster than 700 px/s.
// Routes.* are the only way features navigate.
import 'dart:math' as math;
import 'package:material_ui/material_ui.dart';
import '../core/keys.dart';
import '../core/motion.dart';
import '../core/tokens.dart';
import '../data/auth_gate.dart';
import '../data/store.dart';
import '../features/auth/sign_in_sheet.dart';
import '../features/home/photo_viewer.dart';
import '../features/live/match_page.dart';
import '../features/predict/leaderboard_page.dart';
import '../features/predict/pick_sheet.dart';
import '../features/predict/rules_sheet.dart';
import '../features/profile/contact_sheet.dart';
import '../features/profile/pass_page.dart';
import '../features/profile/points_history_sheet.dart';
import '../features/profile/register_sheet.dart';
import '../features/profile/registration_sheet.dart';
import '../features/profile/settings_sheet.dart';
import '../features/profile/shop_page.dart';
import '../features/profile/sport_picker_sheet.dart';
import '../features/profile/sport_sheet.dart';
import '../ui/handoff_scroll.dart';
import '../ui/pressable.dart';
import '../ui/sheet_scaffold.dart';

abstract final class Routes {
  /// Set by UrjaApp.
  static late AppStore store;
  static NavigatorState get _nav => rootNavigatorKey.currentState!;
  static Color get _accent => store.dock.tab.value.accent;

  /// Pushes a full-screen page (keeps the accent of the current tab).
  /// [dismissible] pages (DragDismiss) keep the page behind painted, so a drag reveals it.
  static Future<T?> push<T>(Widget page, {String? name, bool dismissible = false}) =>
      _nav.push<T>(UrjaPageRoute<T>(builder: (_) => page, accent: _accent, dismissible: dismissible, settings: RouteSettings(name: name)));

  /// Opens a sheet. [detents] are fractions of the screen height; the first is where it opens.
  static Future<T?> sheet<T>(Widget content, {List<double> detents = const [.6, .92], String? name}) =>
      _nav.push<T>(UrjaSheetRoute<T>(builder: (_) => content, detents: detents, accent: _accent, settings: RouteSettings(name: name)));

  // ---- the app's routes ----
  static Future<void> openMatch(String fixtureId, {List<String>? channel}) =>
      push(MatchPage(fixtureId: fixtureId, channel: channel), name: 'match:$fixtureId', dismissible: true);
  static Future<void> openPick(String fixtureId) => sheet(PickSheet(fixtureId: fixtureId), detents: const [.6], name: 'pick:$fixtureId');
  static Future<void> openSport(String sportId) => sheet(SportSheet(sportId: sportId), name: 'sport:$sportId');
  static Future<void> openSportPicker() => sheet(const SportPickerSheet(), name: 'sport-picker');

  /// Register for a sport (signed out: the gate first, "Sign in to register for Chess").
  static Future<void> openRegister(String sportId) async {
    final name = store.sport(sportId)?.name ?? 'this sport';
    await AuthGate.require(rootNavigatorKey.currentContext!, reason: 'Sign in to register for $name', action: () => sheet(RegisterSheet(sportId: sportId), name: 'register:$sportId'));
  }

  static Future<void> openRegistration(String registrationId) => sheet(RegistrationSheet(registrationId: registrationId), detents: const [.6], name: 'registration');
  static Future<void> openLeaderboard([String? view]) => push(LeaderboardPage(initialView: view), name: 'leaderboard');
  static Future<void> openShop() => push(const ShopPage(), name: 'shop');
  static Future<void> openRules() => sheet(const RulesSheet(), detents: const [.6], name: 'rules');
  static Future<void> openPointsHistory() => sheet(const PointsHistorySheet(), name: 'points');
  static Future<void> openSettings() => sheet(const SettingsSheet(), name: 'settings');
  static Future<void> openContact() => sheet(const ContactSheet(), detents: const [.92], name: 'contact');
  static Future<void> openPhoto(int index) => push(PhotoViewer(index: index), name: 'photo:$index', dismissible: true);

  /// The pass (signed out: the gate with "Sign in to show your pass").
  static Future<void> openPass() async {
    await AuthGate.require(rootNavigatorKey.currentContext!, reason: 'Sign in to show your pass', action: () => push(const PassPage(), name: 'pass', dismissible: true));
  }

  /// The sign-in sheet. Resolves true when the user signed in.
  static Future<bool> openSignIn({String? reason}) async =>
      await sheet<bool>(SignInSheet(reason: reason), detents: const [.6], name: 'signin') ?? false;

  /// Closes routes and sheets, then shows [tab]. [toNow]: scroll it to its top (Live: now).
  static void switchTab(AppTab tab, {bool toNow = false, bool haptic = true}) {
    final nav = rootNavigatorKey.currentState;
    nav?.popUntil((r) => r.isFirst);
    final dock = store.dock;
    if (dock.tab.value == tab) {
      if (toNow) {
        dock.scrollToTop(tab);
      } else {
        dock.select(tab, haptic: haptic);
      }
      return;
    }
    dock.select(tab, haptic: haptic);
    if (toNow) WidgetsBinding.instance.addPostFrameCallback((_) => dock.scrollToTop(tab));
  }

  /// Opens a QA `open=` target (dev builds).
  static void openQa(String spec) {
    final i = spec.indexOf(':');
    final kind = i < 0 ? spec : spec.substring(0, i), arg = i < 0 ? '' : spec.substring(i + 1);
    switch (kind) {
      case 'match':
        openMatch(arg, channel: _channelFor(arg));
      case 'pick':
        openPick(arg);
      case 'sport':
        openSport(arg);
      case 'register':
        openRegister(arg);
      case 'pass':
        openPass();
      case 'leaderboard':
        openLeaderboard(arg.isEmpty ? null : arg);
      case 'shop':
        openShop();
      case 'points':
        openPointsHistory();
      case 'settings':
        openSettings();
      case 'signin':
        openSignIn();
      case 'rules':
        openRules();
    }
  }

  /// All live fixtures as the channel list when [id] is live.
  static List<String>? _channelFor(String id) {
    final live = [for (final f in store.liveFixtures) f.id];
    return live.contains(id) && live.length > 1 ? live : null;
  }

  /// Long-press Live: the followed live match, else the first live match, else the Live tab.
  static void openLiveShortcut() {
    final followed = store.followedLive.value;
    final live = [for (final f in store.liveFixtures) f.id];
    final id = followed ?? (live.isEmpty ? null : live.first);
    if (id == null) {
      switchTab(AppTab.live, toNow: true, haptic: false);
    } else {
      openMatch(id, channel: live.length > 1 ? live : null);
    }
  }
}

// ---------------------------------------------------------------- page route
class UrjaPageRoute<T> extends PageRoute<T> {
  UrjaPageRoute({required this.builder, this.accent, this.dismissible = false, super.settings});
  final WidgetBuilder builder;
  final bool dismissible;
  /// 0..1 while a DragDismiss page is being dragged: the page behind un-dims and un-scales with it.
  static final dragReveal = ValueNotifier<double>(0);
  /// The tab accent this page keeps.
  final Color? accent;

  @override
  Duration get transitionDuration => const Duration(milliseconds: 420);
  @override
  Duration get reverseTransitionDuration => const Duration(milliseconds: 360);
  @override
  bool get maintainState => true;
  @override
  bool get opaque => !dismissible;
  @override
  Color? get barrierColor => null;
  @override
  String? get barrierLabel => null;

  bool get _reduced => navigator != null && Motion.reducedOf(navigator!.context);

  @override
  TickerFuture didPush() {
    final f = super.didPush();
    if (_reduced || controller == null) return f;
    return controller!.animateWith(Spring.sheet.sim(controller!.value, 1));
  }

  @override
  bool didPop(T? result) {
    final r = super.didPop(result);
    if (!_reduced && controller != null) controller!.animateBackWith(Spring.sheet.sim(controller!.value, 0));
    return r;
  }

  @override
  bool canTransitionTo(TransitionRoute<dynamic> nextRoute) => nextRoute is UrjaPageRoute;

  @override
  Widget buildPage(BuildContext context, Animation<double> animation, Animation<double> secondaryAnimation) {
    // Material: the default text style and ink surface for every page
    final page = Material(color: C.ink, child: builder(context));
    return accent == null ? page : Accent(color: C.retheme(accent!), child: page);
  }

  @override
  Widget buildTransitions(BuildContext context, Animation<double> animation, Animation<double> secondaryAnimation, Widget child) {
    if (Motion.of(context).reduced) {
      return FadeTransition(opacity: animation, child: child);
    }
    return AnimatedBuilder(
      animation: Listenable.merge([animation, secondaryAnimation, dragReveal]),
      child: child,
      builder: (context, child) {
        final a = animation.value.clamp(0.0, 1.0);
        final s = secondaryAnimation.value.clamp(0.0, 1.0) * (1 - dragReveal.value);
        Widget w = child!;
        if (a < 1) {
          w = Opacity(opacity: Curves.easeOut.transform(a), child: Transform.translate(offset: Offset(0, (1 - a) * 24), child: w));
        }
        if (s > 0) {
          w = Transform.scale(
            scale: 1 - .04 * s,
            child: Stack(fit: StackFit.passthrough, children: [
              w,
              Positioned.fill(child: IgnorePointer(child: ColoredBox(color: Colors.black.withValues(alpha: .5 * s)))),
            ]),
          );
        }
        return w;
      },
    );
  }
}

// ---------------------------------------------------------------- sheet route
class UrjaSheetRoute<T> extends PageRoute<T> {
  UrjaSheetRoute({required this.builder, this.detents = const [.6, .92], this.accent, super.settings});
  final WidgetBuilder builder;
  final List<double> detents;
  final Color? accent;

  @override
  Duration get transitionDuration => const Duration(milliseconds: 420);
  @override
  Duration get reverseTransitionDuration => const Duration(milliseconds: 320);
  @override
  bool get opaque => false;
  @override
  bool get maintainState => true;
  @override
  Color? get barrierColor => null; // the sheet draws its own scrim (it fades with the drag)
  @override
  String? get barrierLabel => 'Close';
  @override
  bool get barrierDismissible => false;

  bool get _reduced => navigator != null && Motion.reducedOf(navigator!.context);

  // counts open sheets (toasts invert over a sheet); disposal, not the pop, ends a sheet's life
  @override
  void install() {
    super.install();
    openSheets.value++;
  }

  @override
  void dispose() {
    openSheets.value--;
    super.dispose();
  }

  @override
  TickerFuture didPush() {
    final f = super.didPush();
    if (_reduced || controller == null) return f;
    return controller!.animateWith(Spring.sheet.sim(controller!.value, 1));
  }

  @override
  bool didPop(T? result) {
    final r = super.didPop(result);
    if (!_reduced && controller != null) controller!.animateBackWith(Spring.sheet.sim(controller!.value, 0, velocity: _popVelocity));
    return r;
  }

  double _popVelocity = 0;

  @override
  Widget buildPage(BuildContext context, Animation<double> animation, Animation<double> secondaryAnimation) {
    final content = builder(context);
    return _SheetFrame(route: this, child: accent == null ? content : Accent(color: C.retheme(accent!), child: content));
  }

  @override
  Widget buildTransitions(BuildContext context, Animation<double> animation, Animation<double> secondaryAnimation, Widget child) => child;
}

class _SheetFrame extends StatefulWidget {
  const _SheetFrame({required this.route, required this.child});
  final UrjaSheetRoute route;
  final Widget child;
  @override
  State<_SheetFrame> createState() => _SheetFrameState();
}

class _SheetFrameState extends State<_SheetFrame> with SingleTickerProviderStateMixin implements ScrollHandoffOwner {
  late final _p = AnimationController.unbounded(vsync: this); // visible height in px
  late final HandoffScrollController _scroll = HandoffScrollController(this);
  bool _moved = false, _init = false, _closing = false;
  double _screenH = 844, _top = 47;

  List<double> get _detentsPx => [for (final d in widget.route.detents) _cap(d * _screenH)];
  double _cap(double h) => math.min(h, _screenH - _top - 8);
  double get _minH => _detentsPx.first;
  double get _maxH => _detentsPx.last;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final mq = MediaQuery.of(context);
    _screenH = mq.size.height;
    _top = mq.padding.top;
    if (!_init) {
      _init = true;
      _p.value = _minH;
    }
  }

  @override
  void dispose() {
    _p.dispose();
    _scroll.dispose();
    super.dispose();
  }

  double _rubber(double over) => over <= 0 ? 0 : 60 * (1 - 1 / (over / 120 + 1));

  void _setFromRaw(double raw) {
    // above the top detent the sheet rubber-bands
    _p.value = raw > _maxH ? _maxH + _rubber(raw - _maxH) : raw;
  }

  double _raw() {
    final p = _p.value;
    if (p <= _maxH) return p;
    // invert the rubber band
    final r = (p - _maxH) / 60;
    return _maxH + (r >= 1 ? 1e6 : 120 * (1 / (1 - r) - 1));
  }

  void dragBy(double delta) {
    if (_closing) return;
    _moved = true;
    _p.stop();
    _setFromRaw(_raw() - delta);
  }

  void release(double v) {
    if (_closing) return;
    final p = _p.value;
    final reduced = Motion.reducedOf(context);
    // a flick down dismisses (from the lowest detent, or a hard flick from anywhere)
    if ((v > 700 && p <= _minH + 24) || v > 1800) return _close(v);
    final projected = p - v * .15;
    if (projected < _minH * .5) return _close(v);
    var target = _detentsPx.first;
    for (final d in _detentsPx) {
      if ((d - projected).abs() < (target - projected).abs()) target = d;
    }
    if (reduced) {
      _p.animateTo(target, duration: Dur.reducedFade);
    } else {
      _p.animateWith(Spring.sheet.sim(p, target, velocity: -v));
    }
  }

  void _close([double v = 0]) {
    if (_closing) return;
    _closing = true;
    widget.route._popVelocity = -(v / math.max(_p.value, 1)).clamp(-8.0, 0.0);
    Navigator.of(context).maybePop();
    _closing = false;
  }

  // ---- ScrollHandoffOwner ----
  @override
  void handoffStart() => _moved = false;

  @override
  double handoffDrag(double delta, ScrollMetrics m) {
    if (delta > 0) {
      if (m.pixels > m.minScrollExtent + .5) return delta; // the content scrolls back first
      dragBy(delta);
      return 0;
    }
    if (_p.value < _maxH - .5) {
      final take = math.min(-delta, _maxH - _p.value);
      dragBy(-take);
      return delta + take;
    }
    if (m.pixels >= m.maxScrollExtent - .5) {
      dragBy(delta); // nothing to scroll: rubber-band past the top
      return 0;
    }
    return delta;
  }

  @override
  bool handoffRelease(double velocity) {
    if (!_moved) {
      if (_p.value > _maxH + .5) release(0);
      return false;
    }
    _moved = false;
    release(velocity);
    return true;
  }

  @override
  Widget build(BuildContext context) {
    final anim = widget.route.animation!;
    final mq = MediaQuery.of(context);
    final kb = mq.viewInsets.bottom;
    return AnimatedBuilder(
      animation: Listenable.merge([anim, _p]),
      builder: (context, _) {
        final a = anim.value.clamp(0.0, 1.0);
        final p = _p.value;
        final height = math.min(math.max(p, _minH), _screenH - _top - 8 - kb + (p > _maxH ? p - _maxH : 0));
        final dy = math.max(0.0, _minH - p) + (1 - a) * (height + 40);
        final scrim = .6 * a * (p / _minH).clamp(0.0, 1.0);
        return Stack(children: [
          Positioned.fill(
            child: Semantics(
              label: 'Close',
              button: true,
              onTap: _close,
              child: GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: _close,
                child: ColoredBox(color: C.ink.withValues(alpha: scrim)),
              ),
            ),
          ),
          Positioned(
            left: 0,
            right: 0,
            bottom: kb - dy,
            height: height,
            child: SheetScope(
              controller: _scroll,
              dragBy: dragBy,
              release: release,
              close: _close,
              child: ClipRSuperellipse(
                borderRadius: const BorderRadius.vertical(top: Radius.circular(R.sheet)),
                child: ColoredBox(
                  color: C.ink3,
                  child: MediaQuery.removeViewInsets(context: context, removeBottom: true, child: widget.child),
                ),
              ),
            ),
          ),
        ]);
      },
    );
  }
}

// ---------------------------------------------------------------- drag to dismiss (Match, Pass, PhotoViewer)
/// Drag the page down to close it. Pass the controller to the page's scroll view:
///   DragDismiss(builder: (context, controller) => CustomScrollView(controller: controller, ...))
/// Non-scrolling pages: DragDismiss.static(child: ...).
class DragDismiss extends StatefulWidget {
  const DragDismiss({super.key, required Widget Function(BuildContext, ScrollController) this.builder, this.onDismiss}) : child = null;
  const DragDismiss.static({super.key, required Widget this.child, this.onDismiss}) : builder = null;
  final Widget Function(BuildContext, ScrollController)? builder;
  final Widget? child;
  /// Defaults to Navigator.maybePop.
  final VoidCallback? onDismiss;
  @override
  State<DragDismiss> createState() => _DragDismissState();
}

class _DragDismissState extends State<DragDismiss> with SingleTickerProviderStateMixin implements ScrollHandoffOwner {
  late final _o = AnimationController.unbounded(vsync: this);
  late final HandoffScrollController _scroll = HandoffScrollController(this);
  bool _moved = false, _gone = false;

  @override
  void dispose() {
    _o.dispose();
    _scroll.dispose();
    UrjaPageRoute.dragReveal.value = 0;
    super.dispose();
  }

  void _drag(double delta) {
    _moved = true;
    _o.stop();
    _o.value = math.max(0, _o.value + delta);
  }

  void _reveal() {
    final h = MediaQuery.sizeOf(context).height;
    UrjaPageRoute.dragReveal.value = (_o.value / (h * .45)).clamp(0.0, 1.0);
  }

  @override
  void initState() {
    super.initState();
    _o.addListener(_reveal);
  }

  void _release(double v) {
    final h = MediaQuery.sizeOf(context).height;
    if (_o.value > h * .3 || (v > 700 && _o.value > 8)) {
      if (_gone) return;
      _gone = true;
      // keep the reveal: the route's reverse animation finishes from here (reset on dispose)
      _o.removeListener(_reveal);
      (widget.onDismiss ?? () => Navigator.of(context).maybePop())();
      return;
    }
    _o.animateWith(Spring.sheet.sim(_o.value, 0, velocity: v));
  }

  @override
  void handoffStart() => _moved = false;

  @override
  double handoffDrag(double delta, ScrollMetrics m) {
    if (delta > 0 && m.pixels <= m.minScrollExtent + .5) {
      _drag(delta);
      return 0;
    }
    if (delta < 0 && _o.value > 0) {
      final take = math.min(-delta, _o.value);
      _drag(-take);
      return delta + take;
    }
    return delta;
  }

  @override
  bool handoffRelease(double velocity) {
    if (!_moved || _o.value <= 0) return false;
    _moved = false;
    _release(velocity);
    return true;
  }

  @override
  Widget build(BuildContext context) {
    final content = widget.builder != null
        ? widget.builder!(context, _scroll)
        : GestureDetector(
            onVerticalDragUpdate: (d) => _drag(d.delta.dy),
            onVerticalDragEnd: (d) => _release(d.velocity.pixelsPerSecond.dy),
            child: widget.child,
          );
    return AnimatedBuilder(
      animation: _o,
      child: content,
      // one constant structure: changing it mid-drag would remount the scroll view and cancel the drag
      builder: (context, child) {
        final o = math.max(0.0, _o.value);
        final h = MediaQuery.sizeOf(context).height;
        final k = (o / h).clamp(0.0, 1.0);
        return Transform.translate(
          offset: Offset(0, o),
          child: Transform.scale(
            scale: 1 - k * .08,
            child: ClipRSuperellipse(
              borderRadius: BorderRadius.circular(math.min(R.sheet, o / 4)),
              clipBehavior: o > 0 ? Clip.antiAlias : Clip.none,
              child: child,
            ),
          ),
        );
      },
    );
  }
}
