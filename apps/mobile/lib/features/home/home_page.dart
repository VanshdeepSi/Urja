// Home (clay), APP_DESIGN.md §6.2: the top bar, On Air, Your call, Up next, Sports and URJA '26.
//
// Contract: `const HomePage()`, `HomePage.playEntrance()` (the Shell calls it when the loader pushes through) and
// `store.markHomeReady()` once the first data frame is built (boot weight .10).
// Entrance: On Air rises from +24 px at scale .98 on `soft`; the other sections rise 16 px, 40 ms apart; first showing
// per session only. The dock rises last (the Shell).
import 'package:flutter/rendering.dart';
import 'package:material_ui/material_ui.dart';
import '../../app/routes.dart';
import '../../core/format.dart';
import '../../core/motion.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../data/models.dart';
import '../../data/store.dart';
import '../../ui/buttons.dart';
import '../../ui/era_bars.dart';
import '../../ui/pressable.dart';
import '../../ui/tab_scroll.dart';
import '../../ui/tune_refresh.dart';
import '../../ui/urja_mark.dart';
import 'gallery_strip.dart';
import 'on_air.dart';
import 'sports_rail.dart';
import 'up_next.dart';
import 'your_call.dart';

class HomePage extends StatefulWidget {
  const HomePage({super.key});

  /// Plays Home's entrance (On Air from +24 px at .98 on `soft`, sections 40 ms apart). Called by the Shell.
  static void playEntrance() => entrance.value = true;
  static final entrance = ValueNotifier<bool>(false);

  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  late final AppStore store = AppScope.of(context);
  final _yourCall = YourCallSlot();
  bool _readySent = false;
  bool _listening = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_listening) return;
    _listening = true;
    store.publicLoad.addListener(_checkReady);
    _checkReady();
  }

  @override
  void dispose() {
    store.publicLoad.removeListener(_checkReady);
    _yourCall.dispose();
    super.dispose();
  }

  /// Home's first data frame (data, cache or an error state): tell the boot after that frame is built.
  void _checkReady() {
    if (_readySent || store.publicLoad.value == Load.loading) return;
    _readySent = true;
    WidgetsBinding.instance.addPostFrameCallback((_) => store.markHomeReady());
  }

  @override
  Widget build(BuildContext context) {
    final page = TabScroll(
      tab: AppTab.home,
      builder: (context, controller) => TuneRefresh(
        child: CustomScrollView(
          controller: controller,
          slivers: const [
            SliverToBoxAdapter(child: HomeRise(index: 0, child: _TopBar())),
            SliverToBoxAdapter(child: HomeRise(index: 0, offset: 24, scale: .98, child: OnAir())),
            SliverToBoxAdapter(child: HomeRise(index: 1, child: YourCall())),
            SliverToBoxAdapter(child: HomeRise(index: 2, child: UpNext())),
            SliverToBoxAdapter(child: HomeRise(index: 3, child: SportsRail())),
            SliverToBoxAdapter(child: HomeRise(index: 4, child: GalleryStrip())),
            SliverToBoxAdapter(child: _SignOff()),
            TabBottomSpace(),
          ],
        ),
      ),
    );
    // Hidden tabs stay mounted: keep Home's heroes out of other tabs' flights while Home is not showing.
    return ValueListenableBuilder<AppTab>(
      valueListenable: store.dock.tab,
      child: HomeShared(yourCall: _yourCall, child: page),
      builder: (context, tab, child) => HeroMode(enabled: tab == AppTab.home, child: child!),
    );
  }
}

/// Which fixture the Your-call strip is showing, so Up next doesn't feature it a second time. The strip reports after
/// each frame; until its first report, readers fall back to the strip's own first choice.
class YourCallSlot extends ChangeNotifier {
  bool _known = false;
  String? _id;
  bool get known => _known;
  String? get id => _id;
  void report(String? id) {
    if (_known && _id == id) return;
    _known = true;
    _id = id;
    notifyListeners();
  }
}

/// Shares Home's [YourCallSlot] with its sections.
class HomeShared extends InheritedWidget {
  const HomeShared({super.key, required this.yourCall, required super.child});
  final YourCallSlot yourCall;
  static YourCallSlot? yourCallOf(BuildContext context) => context.getInheritedWidgetOfExactType<HomeShared>()?.yourCall;
  @override
  bool updateShouldNotify(HomeShared old) => old.yourCall != yourCall;
}

// ---------------------------------------------------------------- entrance
/// Rises a Home section into place the first time Home is shown in a session (after the loader hands off).
/// Reduced motion: a 150 ms fade, no travel, no stagger.
class HomeRise extends StatefulWidget {
  const HomeRise({super.key, required this.index, this.offset = 16, this.scale = 1, required this.child});
  final int index;
  final double offset, scale;
  final Widget child;
  @override
  State<HomeRise> createState() => _HomeRiseState();
}

class _HomeRiseState extends State<HomeRise> with SingleTickerProviderStateMixin {
  late final _c = AnimationController.unbounded(vsync: this, value: 1);
  bool _armed = false, _started = false, _reduced = false;
  final _childKey = GlobalKey(debugLabel: 'home-rise');

  @override
  void initState() {
    super.initState();
    _armed = EntranceMemory.isFirstShowing('home');
    if (_armed) {
      _c.value = 0;
      HomePage.entrance.addListener(_maybeStart);
    }
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _maybeStart();
  }

  void _maybeStart() {
    if (!_armed || _started || !HomePage.entrance.value || !mounted) return;
    _started = true;
    HomePage.entrance.removeListener(_maybeStart);
    _reduced = Motion.reducedOf(context);
    if (_reduced) {
      _c.animateTo(1, duration: Dur.reducedFade, curve: Curves.easeOut);
      return;
    }
    final i = widget.index.clamp(0, Dur.staggerMax);
    Future.delayed(Dur.stagger * i, () {
      if (!mounted) return;
      // the spring settles within tolerance of 1: land exactly on it so the wrappers drop away
      _c.animateWith(Spring.soft.sim(_c.value, 1)).whenCompleteOrCancel(() {
        if (mounted) _c.value = 1;
      });
    });
  }

  @override
  void dispose() {
    HomePage.entrance.removeListener(_maybeStart);
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    // the GlobalKey lets the section reparent (not remount) when the entrance ends and the wrappers drop away
    if (!_armed) return KeyedSubtree(key: _childKey, child: widget.child);
    return AnimatedBuilder(
      animation: _c,
      child: KeyedSubtree(key: _childKey, child: widget.child),
      builder: (context, child) {
        final t = _c.value;
        if (t >= .999 && !_c.isAnimating) return child!;
        final travel = _reduced ? 0.0 : 1 - t;
        Widget w = Transform.translate(offset: Offset(0, travel * widget.offset), child: child);
        if (widget.scale != 1 && !_reduced) w = Transform.scale(scale: widget.scale + (1 - widget.scale) * t.clamp(0.0, 1.06), child: w);
        return Opacity(opacity: t.clamp(0.0, 1.0), child: w);
      },
    );
  }
}

// ---------------------------------------------------------------- top bar (y 47–103)
class _TopBar extends StatelessWidget {
  const _TopBar();
  @override
  Widget build(BuildContext context) {
    final top = MediaQuery.paddingOf(context).top;
    return Padding(
      padding: EdgeInsets.fromLTRB(Sp.gutter, top, Sp.gutter - 4, 8),
      child: SizedBox(
        height: L.topBar,
        child: Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
          // the lockup gives way before the account control on a narrow screen at large text
          Flexible(child: FittedBox(fit: BoxFit.scaleDown, alignment: Alignment.centerLeft, child: UrjaWordmark(size: 22))),
          const SizedBox(width: 12),
          const _Account(),
        ]),
      ),
    );
  }
}

/// Signed in: the avatar (36, gold ring). Signed out: "Sign in". Either goes to Profile.
class _Account extends StatelessWidget {
  const _Account();
  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    return ValueListenableBuilder<SessionState>(
      valueListenable: store.session,
      builder: (context, s, _) {
        final user = s.user;
        final Widget child = !s.signedIn
            ? UButton.text('Sign in', key: const ValueKey('signin'), onPressed: () => Routes.switchTab(AppTab.profile))
            : Pressable(
                key: const ValueKey('avatar'),
                onTap: () => Routes.switchTab(AppTab.profile),
                semanticLabel: user == null ? 'Your profile' : 'Your profile, ${user.name}',
                excludeSemantics: true,
                haptic: PressHaptic.selection,
                child: Center(child: _Avatar(name: user?.name ?? '')),
              );
        return AnimatedSwitcher(
          duration: Dur.base,
          switchInCurve: Ease.emphasized,
          transitionBuilder: (child, a) => FadeTransition(opacity: a, child: ScaleTransition(scale: Tween(begin: .85, end: 1.0).animate(a), child: child)),
          child: child,
        );
      },
    );
  }
}

class _Avatar extends StatelessWidget {
  const _Avatar({required this.name});
  final String name;
  @override
  Widget build(BuildContext context) => Container(
        width: 36,
        height: 36,
        padding: const EdgeInsets.all(3),
        decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: C.gold, width: 2)),
        child: Container(
          alignment: Alignment.center,
          decoration: BoxDecoration(shape: BoxShape.circle, color: C.ink3),
          child: Text(Fmt.initials(name), textScaler: TextScaler.noScaling, style: T.captionStrong.copyWith(color: C.paper, height: 1)),
        ),
      );
}

// ---------------------------------------------------------------- sign-off
class _SignOff extends StatelessWidget {
  const _SignOff();
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(Sp.gutter, HomeRhythm.gap, Sp.gutter, 0),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const EraBars(barWidth: 18, height: 3, gap: 4),
          const SizedBox(height: 12),
          Text('URJA 2027 · The Evolution of Indian Sports', style: T.bodyS.copyWith(color: C.muted)),
          Text('Thapar Institute of Engineering & Technology, Patiala', style: T.bodyS.copyWith(color: C.muted)),
        ]),
      );
}

/// Home's vertical rhythm, measured on what the eye sees: [gap] from the last visible edge of one section (a card, a
/// tile, a photo, the last line of text) to the cap height of the next section's title, and about 12 from a title to
/// its content. A [SectionTitle] is 48 tall (its tap target) with the 22 px line centred, so it carries ~14 px of air
/// above the caps and ~12 below the line; Up next trims the air its 72 px rows carry (see [TrimAir]).
abstract final class HomeRhythm {
  static const double gap = 40;
  static const double titleAirTop = 14;
  /// The padding above a titled section that follows a hard edge.
  static const double sectionTop = gap - titleAirTop;
}

/// Lays out its child without [top] and [bottom] px of the child's own empty air: the child paints (and stays
/// hittable) where it would, but the layout around it measures from what is visible. Used for lists of 72 px rows.
class TrimAir extends SingleChildRenderObjectWidget {
  const TrimAir({super.key, this.top = 0, this.bottom = 0, super.child});
  final double top, bottom;
  @override
  RenderObject createRenderObject(BuildContext context) => RenderTrimAir(top, bottom);
  @override
  void updateRenderObject(BuildContext context, RenderTrimAir renderObject) => renderObject
    ..top = top
    ..bottom = bottom;
}

/// The render object of [TrimAir].
class RenderTrimAir extends RenderShiftedBox {
  RenderTrimAir(this._top, this._bottom) : super(null);
  double _top, _bottom;
  set top(double v) {
    if (v == _top) return;
    _top = v;
    markNeedsLayout();
  }

  set bottom(double v) {
    if (v == _bottom) return;
    _bottom = v;
    markNeedsLayout();
  }

  @override
  void performLayout() {
    final c = child;
    if (c == null) {
      size = constraints.smallest;
      return;
    }
    final trim = _top + _bottom;
    final maxH = constraints.maxHeight.isFinite ? constraints.maxHeight + trim : double.infinity;
    c.layout(constraints.copyWith(minHeight: 0, maxHeight: maxH), parentUsesSize: true);
    size = constraints.constrain(Size(c.size.width, (c.size.height - trim).clamp(0.0, double.infinity)));
    (c.parentData! as BoxParentData).offset = Offset(0, -_top);
  }

  @override
  double computeMinIntrinsicHeight(double width) => ((child?.getMinIntrinsicHeight(width) ?? 0) - _top - _bottom).clamp(0.0, double.infinity);
  @override
  double computeMaxIntrinsicHeight(double width) => ((child?.getMaxIntrinsicHeight(width) ?? 0) - _top - _bottom).clamp(0.0, double.infinity);
}

/// A titled section block with Home's section gap above it ([HomeRhythm]).
class HomeSection extends StatelessWidget {
  const HomeSection({super.key, required this.child, this.top = HomeRhythm.sectionTop});
  final Widget child;
  final double top;
  @override
  Widget build(BuildContext context) => Padding(padding: EdgeInsets.only(top: top), child: child);
}

/// Copy used when nothing has been published.
const homeEmptyLine = "The URJA 2027 schedule appears here as soon as it's published.";

/// The fixture the On Air card features when nothing is live ("Next on URJA"), or null.
Fixture? nextOnAir(AppStore store) {
  if (store.liveFixtures.isNotEmpty) return null;
  final up = store.upcoming;
  return up.isEmpty ? null : up.first;
}
