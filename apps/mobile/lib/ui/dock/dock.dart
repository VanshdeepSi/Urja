// The fluid dock (APP_DESIGN.md §5). A 358×64 capsule 12 above the bottom inset, ink2 at 94% under the app's one
// BackdropFilter (σ 16; an opaque fallback if raster time stays over 12 ms for 30 frames), 1 px hairline border.
// Four fixed slots with always-visible labels; a painted pill in the tab accent whose two edges run on separate springs
// (the edge moving toward the target on dockLead, the other on dockTrail), so it stretches, then catches up.
// Gestures: tap (switch), re-tap (to the top), horizontal scrub (1:1, rubber-banded, snaps to x + v·0.15 s),
// long-press Live (the followed or first live match) and Profile (the pass). Compact mode: 264×52, labels fade.
import 'dart:math' as math;
import 'dart:ui' as ui;
import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/semantics.dart';
import 'package:material_ui/material_ui.dart';
import '../../app/routes.dart';
import '../../core/format.dart';
import '../../core/haptics.dart';
import '../../core/motion.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../data/models.dart';
import '../../data/store.dart';
import '../countdown.dart';
import '../odometer.dart';
import 'dock_painter.dart';

class Dock extends StatefulWidget {
  const Dock({super.key});
  @override
  State<Dock> createState() => _DockState();
}

class _DockState extends State<Dock> with TickerProviderStateMixin {
  static bool _opaque = false; // blur fallback, for the rest of the session
  final anim = DockAnim();
  late final _left = AnimationController.unbounded(vsync: this);
  late final _right = AnimationController.unbounded(vsync: this);
  late final _compact = AnimationController.unbounded(vsync: this);
  late final _morph = AnimationController(vsync: this, duration: Dur.base, value: 1);
  late final _fade = AnimationController(vsync: this, duration: Dur.reducedFade, value: 1);
  late final _scan = AnimationController(vsync: this, duration: const Duration(milliseconds: 2400));
  AppStore? _store;
  int _morphFrom = 0, _morphTo = 0;
  int _slowFrames = 0;
  TimingsCallback? _timings;

  // scrub
  int _scrubSlot = 0;
  /// Where the finger went down and where it is now (dock-local x), for the net-travel check on release.
  double _scrubDownX = 0, _scrubX = 0;
  bool _scrubbing = false;

  @override
  void initState() {
    super.initState();
    _left.addListener(() => _sync());
    _right.addListener(() => _sync());
    _compact.addListener(() {
      anim.compact = _compact.value;
      anim.tick();
    });
    _morph.addListener(_syncFills);
    _fade.addListener(() {
      anim.fadeOpacity = 1 - _fade.value;
      anim.tick();
    });
    _scan.addListener(() {
      anim.scanline = _scan.value;
      anim.tick();
    });
    if (!_opaque && !kIsWeb) {
      _timings = (timings) {
        for (final t in timings) {
          _slowFrames = t.rasterDuration > const Duration(milliseconds: 12) ? _slowFrames + 1 : 0;
          if (_slowFrames >= 30) {
            _opaque = true;
            SchedulerBinding.instance.removeTimingsCallback(_timings!);
            if (mounted) setState(() {});
            return;
          }
        }
      };
      SchedulerBinding.instance.addTimingsCallback(_timings!);
    }
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_store != null) return;
    final s = _store = AppScope.of(context);
    final i = s.dock.tab.value.index;
    _left.value = _right.value = i.toDouble();
    anim
      ..from = i
      ..to = i;
    for (var k = 0; k < 4; k++) {
      anim.fills[k] = k == i ? 1 : 0;
    }
    _morphFrom = _morphTo = i;
    s.dock.tab.addListener(_onTab);
    s.dock.compact.addListener(_onCompact);
    s.liveCount.addListener(_onLive);
    s.followedLive.addListener(_onGlyphs);
    s.session.addListener(_onGlyphs);
    _onLive();
    _onGlyphs();
  }

  @override
  void dispose() {
    final s = _store;
    if (s != null) {
      s.dock.tab.removeListener(_onTab);
      s.dock.compact.removeListener(_onCompact);
      s.liveCount.removeListener(_onLive);
      s.followedLive.removeListener(_onGlyphs);
      s.session.removeListener(_onGlyphs);
    }
    if (_timings != null) SchedulerBinding.instance.removeTimingsCallback(_timings!);
    for (final c in [_left, _right, _compact, _morph, _fade, _scan]) {
      c.dispose();
    }
    anim.dispose();
    super.dispose();
  }

  void _sync() {
    anim
      ..left = _left.value
      ..right = _right.value;
    anim.tick();
  }

  void _syncFills() {
    final t = Curves.easeOut.transform(_morph.value);
    for (var k = 0; k < 4; k++) {
      anim.fills[k] = k == _morphTo ? (_morphFrom == _morphTo ? 1 : t) : (k == _morphFrom ? 1 - t : 0);
    }
    anim.tick();
  }

  void _onGlyphs() {
    final s = _store!;
    anim.skipGlyph[AppTab.live.index] = s.followedLive.value != null;
    anim.skipGlyph[AppTab.profile.index] = s.session.value.signedIn;
    anim.tick();
    if (mounted) setState(() {});
  }

  void _onLive() {
    final live = _store!.liveCount.value > 0;
    final reduced = Motion.reducedOf(context);
    if (live && !reduced) {
      if (!_scan.isAnimating) _scan.repeat();
    } else {
      _scan.stop();
      anim.scanline = live ? .5 : -1;
      anim.tick();
    }
  }

  void _onCompact() {
    _compact.springTo(_store!.dock.compact.value ? 1 : 0, Spring.glide, reduced: Motion.reducedOf(context));
  }

  double _pendingVelocity = 0;

  void _onTab() {
    final target = _store!.dock.tab.value.index;
    final v = _pendingVelocity;
    _pendingVelocity = 0;
    _goTo(target, velocity: v);
  }

  /// Springs the pill to [target]; [velocity] in slots/s (from a scrub release).
  void _goTo(int target, {double velocity = 0}) {
    final reduced = Motion.reducedOf(context);
    final centre = (_left.value + _right.value) / 2;
    final prevTab = _morphTo;
    final nearest = centre.round().clamp(0, 3);
    anim
      ..from = nearest == target ? prevTab : nearest
      ..to = target;
    _morphFrom = _morphTo;
    _morphTo = target;
    if (reduced) {
      anim.fadeIndex = prevTab;
      _left.value = _right.value = target.toDouble();
      anim.from = target;
      if (prevTab != target) _fade.forward(from: 0);
      _morph.value = 1;
      _syncFills();
      return;
    }
    if (_morphFrom != _morphTo) _morph.forward(from: 0);
    final right = target > centre;
    // the leading edge: the one moving toward the target
    _left.animateWith((right ? Spring.dockTrail : Spring.dockLead).sim(_left.value, target.toDouble(), velocity: velocity));
    _right.animateWith((right ? Spring.dockLead : Spring.dockTrail).sim(_right.value, target.toDouble(), velocity: velocity));
  }

  // ---- gestures ----
  DockGeometry _geo(BuildContext context) => DockGeometry(_compact.value.clamp(0.0, 1.0), MediaQuery.sizeOf(context).width);

  void _tapAt(Offset local) {
    final g = _geo(context);
    final tab = AppTab.values[g.slotAt(local.dx - g.left)];
    Routes.switchTab(tab);
  }

  void _longPressAt(Offset local) {
    final g = _geo(context);
    final tab = AppTab.values[g.slotAt(local.dx - g.left)];
    final dock = _store!.dock;
    if (tab == AppTab.live && dock.onLongPressLive != null) {
      Haptics.light();
      dock.onLongPressLive!();
    } else if (tab == AppTab.profile && dock.onLongPressProfile != null) {
      Haptics.light();
      dock.onLongPressProfile!();
    }
  }

  void _scrubDown(DragDownDetails d) => _scrubDownX = _scrubX = d.localPosition.dx;

  void _scrubStart(DragStartDetails d) {
    _scrubbing = true;
    _scrubSlot = _store!.dock.tab.value.index;
    anim.from = _scrubSlot;
    _left.stop();
    _right.stop();
  }

  void _scrubUpdate(DragUpdateDetails d) {
    if (!_scrubbing) return;
    final g = _geo(context);
    _scrubX = d.localPosition.dx - g.left;
    var f = g.slotFloatAt(_scrubX);
    // rubber band past the ends
    double rb(double over) => (1 - 1 / (over * .55 + 1)) / .55 * .35;
    if (f < 0) f = -rb(-f);
    if (f > 3) f = 3 + rb(f - 3);
    _left.value = _right.value = f;
    final slot = f.round().clamp(0, 3);
    if (slot != _scrubSlot) {
      _scrubSlot = slot;
      Haptics.selection();
    }
    anim.to = slot;
    anim.tick();
  }

  void _scrubEnd(DragEndDetails d) {
    if (!_scrubbing) return;
    _scrubbing = false;
    final g = _geo(context);
    final dock = _store!.dock;
    final v = d.velocity.pixelsPerSecond.dx / g.slotWidth;
    // under 8 px of net horizontal travel is not a scrub (the finger wandered and came back): stay put
    if ((_scrubX - _scrubDownX).abs() < 8) {
      _settle();
      return;
    }
    final centre = _left.value;
    final target = (centre + v * .15).round().clamp(0, 3);
    final tab = AppTab.values[target];
    if (tab == dock.tab.value) {
      anim.to = target;
      _goTo(target, velocity: v);
    } else {
      // switch through the controller (the haptic already played per boundary); _onTab springs with this velocity
      _pendingVelocity = v;
      Routes.switchTab(tab, haptic: false);
    }
  }

  /// A cancelled or abandoned scrub: the pill springs home to the current tab, no switch.
  void _scrubCancel() {
    if (!_scrubbing) return;
    _scrubbing = false;
    _settle();
  }

  void _settle() {
    final i = _store!.dock.tab.value.index;
    anim.to = i;
    _goTo(i);
  }

  @override
  Widget build(BuildContext context) {
    final s = _store!;
    final mq = MediaQuery.of(context);
    final bottom = mq.padding.bottom + L.dockGap;
    final width = mq.size.width;
    return Positioned(
      left: 0,
      right: 0,
      bottom: 0,
      height: bottom + L.dockHeight + 18,
      child: ValueListenableBuilder<double>(
        valueListenable: s.dock.reveal,
        builder: (context, reveal, child) => reveal >= 1
            ? child!
            : Opacity(opacity: reveal.clamp(0.0, 1.0), child: Transform.translate(offset: Offset(0, (1 - reveal) * 96), child: child)),
        child: AnimatedBuilder(
          animation: _compact,
          builder: (context, _) {
            final g = DockGeometry(_compact.value.clamp(0.0, 1.0), width);
            final capsule = Rect.fromLTWH(g.left, L.dockHeight + 18 - g.height, g.width, g.height);
            return Stack(clipBehavior: Clip.none, children: [
              // capsule: the app's single BackdropFilter
              Positioned.fromRect(
                rect: capsule,
                child: ClipRSuperellipse(
                  borderRadius: BorderRadius.circular(g.height / 2),
                  child: _opaque
                      ? const DecoratedBox(decoration: BoxDecoration(color: C.ink2))
                      : BackdropFilter(
                          filter: ui.ImageFilter.blur(sigmaX: 16, sigmaY: 16),
                          child: ColoredBox(color: C.ink2.withValues(alpha: .94)),
                        ),
                ),
              ),
              Positioned.fromRect(
                rect: capsule,
                child: IgnorePointer(
                  child: DecoratedBox(
                    decoration: ShapeDecoration(shape: RoundedSuperellipseBorder(borderRadius: BorderRadius.circular(g.height / 2), side: const BorderSide(color: C.line))),
                  ),
                ),
              ),
              // pill, glyphs, labels: paint only
              Positioned(
                left: 0,
                right: 0,
                top: 18,
                height: L.dockHeight,
                child: IgnorePointer(
                  child: RepaintBoundary(
                    child: CustomPaint(painter: DockPainter(anim, screenWidth: width, labelStyle: T.captionStrong)),
                  ),
                ),
              ),
              ..._badges(context, g, capsule),
              // gestures and semantics
              Positioned.fromRect(
                rect: capsule,
                child: RawGestureDetector(
                  behavior: HitTestBehavior.opaque,
                  gestures: {
                    TapGestureRecognizer: GestureRecognizerFactoryWithHandlers<TapGestureRecognizer>(
                      () => TapGestureRecognizer(),
                      (r) => r.onTapUp = (d) => _tapAt(d.localPosition + Offset(g.left, 0)),
                    ),
                    LongPressGestureRecognizer: GestureRecognizerFactoryWithHandlers<LongPressGestureRecognizer>(
                      () => LongPressGestureRecognizer(),
                      (r) => r.onLongPressStart = (d) => _longPressAt(d.localPosition + Offset(g.left, 0)),
                    ),
                    // Axis lock at 8 px: the horizontal scrub and a vertical claimant race for the same slop, so a drag
                    // that leaves the dock upward (a "scroll from the bottom") is claimed vertically and switches nothing.
                    HorizontalDragGestureRecognizer: GestureRecognizerFactoryWithHandlers<HorizontalDragGestureRecognizer>(
                      () => HorizontalDragGestureRecognizer()..gestureSettings = const DeviceGestureSettings(touchSlop: 8),
                      (r) => r
                        ..onDown = _scrubDown
                        ..onStart = _scrubStart
                        ..onUpdate = ((d) => _scrubUpdate(DragUpdateDetails(
                            globalPosition: d.globalPosition, localPosition: d.localPosition + Offset(g.left, 0), delta: d.delta, primaryDelta: d.primaryDelta)))
                        ..onEnd = _scrubEnd
                        ..onCancel = _scrubCancel,
                    ),
                    VerticalDragGestureRecognizer: GestureRecognizerFactoryWithHandlers<VerticalDragGestureRecognizer>(
                      () => VerticalDragGestureRecognizer()..gestureSettings = const DeviceGestureSettings(touchSlop: 8),
                      (r) => r.onStart = (_) {}, // claims vertical motion; deliberately does nothing
                    ),
                  },
                  child: _semantics(g),
                ),
              ),
            ]);
          },
        ),
      ),
    );
  }

  Widget _semantics(DockGeometry g) {
    final s = _store!;
    return ListenableBuilder(
      listenable: Listenable.merge([s.dock.tab, s.liveCount, s.followedLive, s.unseenPoints]),
      builder: (context, _) => Row(children: [
        SizedBox(width: g.inset),
        for (final tab in AppTab.values)
          SizedBox(
            width: g.slotWidth,
            height: g.height,
            child: Semantics(
              container: true,
              button: true,
              selected: s.dock.tab.value == tab,
              label: _label(tab),
              onTap: () => Routes.switchTab(tab),
              customSemanticsActions: {
                if (tab == AppTab.live && s.dock.onLongPressLive != null)
                  const CustomSemanticsAction(label: 'Open the live match'): s.dock.onLongPressLive!,
                if (tab == AppTab.profile && s.dock.onLongPressProfile != null) const CustomSemanticsAction(label: 'Show your pass'): s.dock.onLongPressProfile!,
              },
              child: const SizedBox.expand(),
            ),
          ),
      ]),
    );
  }

  String _label(AppTab tab) {
    final s = _store!;
    final base = '${tab.label}, tab ${tab.index + 1} of 4';
    switch (tab) {
      case AppTab.live:
        final id = s.followedLive.value;
        final f = id == null ? null : s.fixture(id);
        if (f != null) return '$base, following ${f.home} ${f.homeScore}, ${f.away} ${f.awayScore}';
        final n = s.liveCount.value;
        return n > 0 ? '$base, $n ${n == 1 ? 'match' : 'matches'} on air' : base;
      case AppTab.predict:
        final p = s.unseenPoints.value;
        return p > 0 ? '$base, $p new points' : base;
      default:
        return base;
    }
  }

  List<Widget> _badges(BuildContext context, DockGeometry g, Rect capsule) {
    final s = _store!;
    double cx(AppTab t) => capsule.left + g.slotCentre(t.index.toDouble());
    final iconY = capsule.top + (g.c < 1 ? DockGeometry.lerp(24, g.height / 2, g.c) : g.height / 2);
    return [
      // Live: the followed match's mini score replaces the glyph
      ValueListenableBuilder<String?>(
        valueListenable: s.followedLive,
        builder: (context, id, _) {
          if (id == null) return const SizedBox.shrink();
          return Positioned(
            left: cx(AppTab.live) - 40,
            width: 80,
            top: iconY - 11,
            height: 22,
            child: IgnorePointer(child: _MiniScore(fixtureId: id)),
          );
        },
      ),
      // Live: the on-air count
      ValueListenableBuilder<int>(
        valueListenable: s.liveCount,
        builder: (context, n, _) => Positioned(
          left: cx(AppTab.live) + 7,
          top: iconY - 21,
          child: IgnorePointer(
            child: ValueListenableBuilder<String?>(
              valueListenable: s.followedLive,
              builder: (context, f, _) => _PopBadge(
                visible: n > 0 && f == null,
                value: n,
                child: Container(
                  constraints: const BoxConstraints(minWidth: 18),
                  height: 18,
                  padding: const EdgeInsets.symmetric(horizontal: 5),
                  alignment: Alignment.center,
                  decoration: const ShapeDecoration(color: C.rose, shape: StadiumBorder()),
                  child: Text('$n', style: T.captionBold.copyWith(fontSize: 11), textScaler: TextScaler.noScaling),
                ),
              ),
            ),
          ),
        ),
      ),
      // Predict: a gold ring draining toward the soonest lock (< 60 min), hugging the 20 px split-circle glyph
      Positioned(
        left: cx(AppTab.predict) - 14,
        top: iconY - 14,
        width: 28,
        height: 28,
        child: IgnorePointer(child: _LockRing(store: s)),
      ),
      // Predict: unseen points "+N"
      ValueListenableBuilder<int>(
        valueListenable: s.unseenPoints,
        builder: (context, n, _) => Positioned(
          left: cx(AppTab.predict) + 6,
          top: iconY - 22,
          child: IgnorePointer(
            child: _PopBadge(
              visible: n > 0,
              value: n,
              child: Container(
                height: 18,
                padding: const EdgeInsets.symmetric(horizontal: 6),
                alignment: Alignment.center,
                decoration: const ShapeDecoration(color: C.gold, shape: StadiumBorder()),
                child: Text('+$n', style: T.captionBold.copyWith(fontSize: 11), textScaler: TextScaler.noScaling),
              ),
            ),
          ),
        ),
      ),
      // Profile: the avatar inside the era ring
      ValueListenableBuilder<SessionState>(
        valueListenable: s.session,
        builder: (context, session, _) {
          if (!session.signedIn) return const SizedBox.shrink();
          return Positioned(
            left: cx(AppTab.profile) - 15,
            top: iconY - 15,
            width: 30,
            height: 30,
            child: const IgnorePointer(child: DockAvatar()),
          );
        },
      ),
    ];
  }
}

/// "21–18" in PlexMono 13 w600 with rolling digits; ink on the pill, paper off it.
class _MiniScore extends StatelessWidget {
  const _MiniScore({required this.fixtureId});
  final String fixtureId;
  @override
  Widget build(BuildContext context) {
    final s = AppScope.of(context);
    return ValueListenableBuilder<AppTab>(
      valueListenable: s.dock.tab,
      builder: (context, tab, _) => TweenAnimationBuilder<Color?>(
        tween: ColorTween(end: tab == AppTab.live ? C.ink : C.paper),
        duration: Dur.base,
        builder: (context, color, _) => ValueListenableBuilder<FixtureLive>(
          valueListenable: s.live(fixtureId),
          builder: (context, l, _) {
            final style = T.mono.copyWith(fontWeight: FontWeight.w600, fontSize: 13, color: color);
            return Row(mainAxisAlignment: MainAxisAlignment.center, children: [
              Odometer(l.homeScore, style: style),
              Text('–', style: style, textScaler: TextScaler.noScaling),
              Odometer(l.awayScore, style: style),
            ]);
          },
        ),
      ),
    );
  }
}

/// Shows/hides [child] with a `pop` spring; pops again when [value] rises.
class _PopBadge extends StatefulWidget {
  const _PopBadge({required this.visible, required this.value, required this.child});
  final bool visible;
  final int value;
  final Widget child;
  @override
  State<_PopBadge> createState() => _PopBadgeState();
}

class _PopBadgeState extends State<_PopBadge> with SingleTickerProviderStateMixin {
  late final _c = AnimationController.unbounded(vsync: this, value: widget.visible ? 1 : 0);

  @override
  void didUpdateWidget(_PopBadge old) {
    super.didUpdateWidget(old);
    final reduced = Motion.reducedOf(context);
    if (widget.visible != old.visible) {
      _c.springTo(widget.visible ? 1 : 0, widget.visible ? Spring.pop : Spring.snap, reduced: reduced);
    } else if (widget.visible && widget.value > old.value && !reduced) {
      _c.value = .6;
      _c.animateWith(Spring.pop.sim(.6, 1));
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
        animation: _c,
        child: widget.child,
        builder: (context, child) {
          final v = _c.value;
          if (v <= .01) return const SizedBox.shrink();
          return Opacity(opacity: v.clamp(0.0, 1.0), child: Transform.scale(scale: math.max(0, v), child: child));
        },
      );
}

class _LockRing extends StatelessWidget {
  const _LockRing({required this.store});
  final AppStore store;
  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: Listenable.merge([store.fixtures, store.me, store.session]),
        builder: (context, _) {
          final open = store.openForPicks.where((f) => store.picks.stateOf(f.id).desired == null).toList();
          if (open.isEmpty) return const SizedBox.shrink();
          final soonest = open.first.startsAt;
          return EverySecond(builder: (context, now) {
            final left = soonest.difference(now);
            if (left <= Duration.zero || left > const Duration(minutes: 60)) return const SizedBox.shrink();
            return CustomPaint(painter: _RingPainter(left.inSeconds / 3600));
          });
        },
      );
}

/// The full track at 22% so the ring always reads as a dial, and the time left as a solid arc from 12 o'clock.
/// Under 5 minutes the track brightens: the lock is imminent even when the arc is only a sliver.
class _RingPainter extends CustomPainter {
  _RingPainter(this.frac);
  final double frac;
  @override
  void paint(Canvas canvas, Size size) {
    final r = Rect.fromCircle(center: size.center(Offset.zero), radius: size.width / 2 - 1);
    final soon = frac <= 5 / 60;
    canvas.drawCircle(r.center, r.width / 2, Paint()..color = C.gold.withValues(alpha: soon ? .45 : .22)..style = PaintingStyle.stroke..strokeWidth = 2);
    canvas.drawArc(r, -math.pi / 2, math.pi * 2 * math.max(frac, .02), false,
        Paint()..color = C.gold..style = PaintingStyle.stroke..strokeWidth = 2..strokeCap = StrokeCap.round);
  }

  @override
  bool shouldRepaint(_RingPainter old) => (old.frac - frac).abs() > .001;
}

/// The signed-in Profile glyph: the avatar (22 px, or initials) inside a 4-segment era ring. Collected stamps at 100%,
/// the rest at 25%; an unseen stamp's segment glows until Profile is opened.
class DockAvatar extends StatelessWidget {
  const DockAvatar({super.key, this.size = 22});
  final double size;
  @override
  Widget build(BuildContext context) {
    final s = AppScope.of(context);
    return ListenableBuilder(
      listenable: Listenable.merge([s.me, s.session, s.unseenStamps, s.dock.tab]),
      builder: (context, _) {
        final user = s.session.value.user ?? s.me.value?.user;
        final stamps = s.me.value?.stamps ?? const <Era>[];
        final onPill = s.dock.tab.value == AppTab.profile;
        final avatar = Container(
          width: size,
          height: size,
          alignment: Alignment.center,
          decoration: BoxDecoration(shape: BoxShape.circle, color: onPill ? C.ink : C.ink4),
          clipBehavior: Clip.antiAlias,
          child: user?.avatarUrl != null && !kIsWeb
              ? Image.network(user!.avatarUrl!, width: size, height: size, fit: BoxFit.cover, errorBuilder: (_, _, _) => _initials(user.name, onPill))
              : _initials(user?.name ?? '', onPill),
        );
        return CustomPaint(
          painter: _EraRingPainter(stamps: stamps, unseen: s.unseenStamps.value, onPill: onPill),
          child: Center(child: avatar),
        );
      },
    );
  }

  Widget _initials(String name, bool onPill) => Text(Fmt.initials(name),
      style: T.captionBold.copyWith(fontSize: 10, color: onPill ? C.gold : C.paper), textScaler: TextScaler.noScaling);
}

class _EraRingPainter extends CustomPainter {
  _EraRingPainter({required this.stamps, required this.unseen, required this.onPill});
  final List<Era> stamps, unseen;
  final bool onPill;
  @override
  void paint(Canvas canvas, Size size) {
    final r = Rect.fromCircle(center: size.center(Offset.zero), radius: size.width / 2 - 1.5);
    const gap = .14;
    for (final e in Era.values) {
      final start = -math.pi / 2 + e.index * math.pi / 2 + gap / 2;
      final have = stamps.contains(e);
      final base = onPill ? C.ink : e.color;
      if (unseen.contains(e)) {
        canvas.drawArc(r, start, math.pi / 2 - gap, false,
            Paint()..color = base.withValues(alpha: .45)..style = PaintingStyle.stroke..strokeWidth = 5..strokeCap = StrokeCap.round
              ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 2));
      }
      canvas.drawArc(r, start, math.pi / 2 - gap, false,
          Paint()..color = base.withValues(alpha: have ? 1 : .25)..style = PaintingStyle.stroke..strokeWidth = 2..strokeCap = StrokeCap.round);
    }
  }

  @override
  bool shouldRepaint(_EraRingPainter old) => !listEquals(old.stamps, stamps) || !listEquals(old.unseen, unseen) || old.onPill != onPill;
}
