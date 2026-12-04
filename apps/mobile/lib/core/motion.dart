// Motion (APP_DESIGN.md §3): springs, curves, durations, reduced motion.
//
// Springs run as SpringSimulation on AnimationController.unbounded (mass 1); a release is seeded with the gesture velocity:
//   controller.springTo(target, Spring.snap, velocity: v, reduced: Motion.of(context).reduced)
// Reduced motion: every spring becomes a 150 ms fade/tween; static, roll, shutters, stretch, tilt and stagger are off.
import 'package:material_ui/material_ui.dart';
import 'package:flutter/physics.dart';

/// Named springs (k / c, mass 1).
enum Spring {
  /// press release, chips, odometer digits
  snap(700, 42),
  /// the dock indicator's leading edge
  dockLead(700, 44),
  /// the dock indicator's trailing edge
  dockTrail(380, 30),
  /// dock compact morph, underline, offline notice
  glide(380, 34),
  /// sheets, routes, dismiss (no bounce)
  sheet(420, 40),
  /// entrance choreography
  soft(180, 27),
  /// celebrations only: stamps, "+N", badge rise
  pop(300, 16);

  const Spring(this.stiffness, this.damping);
  final double stiffness, damping;
  SpringDescription get desc => SpringDescription(mass: 1, stiffness: stiffness, damping: damping);

  /// A simulation from [from] to [to]; [velocity] in units per second.
  SpringSimulation sim(double from, double to, {double velocity = 0}) =>
      SpringSimulation(desc, from, to, velocity, tolerance: const Tolerance(distance: 1e-3, velocity: 1e-2));
}

/// Curves (§3).
abstract final class Ease {
  static const emphasized = Cubic(.16, 1, .3, 1); // the website's ease-out
  static const standard = Cubic(.2, 0, 0, 1);
  static const exit = Cubic(.4, 0, 1, 1);
  static const tube = Cubic(.7, 0, .2, 1);
  static const power = Cubic(.2, .9, .2, 1);
  static const ident = Cubic(.2, .8, .2, 1); // the RGB split converging
}

/// Durations 120 / 220 / 360 / 520 ms.
abstract final class Dur {
  static const fast = Duration(milliseconds: 120);
  static const base = Duration(milliseconds: 220);
  static const slow = Duration(milliseconds: 360);
  static const slower = Duration(milliseconds: 520);
  /// Reduced motion replaces springs with this fade.
  static const reducedFade = Duration(milliseconds: 150);
  /// Entrance stagger step (at most [staggerMax] items, first showing per session only).
  static const stagger = Duration(milliseconds: 40);
  static const staggerMax = 6;
}

/// Ambient motion settings for a subtree. Placed by UrjaApp above the navigator; reads MediaQuery.disableAnimations and
/// the Settings → Motion choice.
class Motion extends InheritedWidget {
  const Motion({super.key, required this.reduced, required super.child});
  final bool reduced;

  static MotionData of(BuildContext context) {
    final m = context.dependOnInheritedWidgetOfExactType<Motion>();
    return MotionData(reduced: m?.reduced ?? MediaQuery.maybeDisableAnimationsOf(context) == true);
  }

  /// Reads without subscribing (for gesture callbacks).
  static bool reducedOf(BuildContext context) =>
      context.getInheritedWidgetOfExactType<Motion>()?.reduced ?? MediaQuery.maybeDisableAnimationsOf(context) == true;

  @override
  bool updateShouldNotify(Motion old) => old.reduced != reduced;
}

class MotionData {
  const MotionData({required this.reduced});
  final bool reduced;
  SpringDescription spring(Spring s) => s.desc;
}

extension SpringTo on AnimationController {
  /// Springs the controller to [target] (use an unbounded controller for overshoot). Reduced motion: a 150 ms tween.
  TickerFuture springTo(double target, Spring spring, {double velocity = 0, bool reduced = false}) {
    if (reduced) return animateTo(target, duration: Dur.reducedFade, curve: Curves.easeOut);
    return animateWith(spring.sim(value, target, velocity: velocity));
  }
}

/// Remembers which entrance groups already played this session (stagger only on the first showing). A group counts as
/// "first showing" for every widget that mounts during the frame in which the group first appeared.
abstract final class EntranceMemory {
  static final _seen = <String>{}, _pending = <String>{};
  static bool isFirstShowing(String group) {
    if (_seen.contains(group)) return false;
    if (_pending.add(group)) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        _pending.remove(group);
        _seen.add(group);
      });
    }
    return true;
  }

  /// Marks a group as already shown (e.g. after a reduced-motion launch).
  static void markSeen(String group) => _seen.add(group);
  static void reset() {
    _seen.clear();
    _pending.clear();
  }
}

/// Rises [child] 16 px and fades it in on `soft`, delayed by `index × 40 ms` (index capped at 6). Plays only the first
/// time [group] is shown in a session; afterwards (and with reduced motion) it renders the child directly.
class Entrance extends StatefulWidget {
  const Entrance({super.key, required this.group, this.index = 0, this.offset = 16, this.play = true, required this.child});
  final String group;
  final int index;
  final double offset;
  /// When false the entrance waits (e.g. until the loader hands off); it starts once this turns true.
  final bool play;
  final Widget child;
  @override
  State<Entrance> createState() => _EntranceState();
}

class _EntranceState extends State<Entrance> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController.unbounded(vsync: this, value: 1);
  bool _armed = false, _started = false;

  @override
  void initState() {
    super.initState();
    _armed = EntranceMemory.isFirstShowing(widget.group);
    if (_armed) _c.value = 0;
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _maybeStart();
  }

  @override
  void didUpdateWidget(Entrance old) {
    super.didUpdateWidget(old);
    _maybeStart();
  }

  void _maybeStart() {
    if (!_armed || _started || !widget.play) return;
    _started = true;
    if (Motion.reducedOf(context)) {
      _c.value = 1;
      return;
    }
    final i = widget.index.clamp(0, Dur.staggerMax);
    Future.delayed(Dur.stagger * i, () {
      if (mounted) _c.animateWith(Spring.soft.sim(0, 1));
    });
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (!_armed) return widget.child;
    return AnimatedBuilder(
      animation: _c,
      child: widget.child,
      builder: (context, child) {
        final t = _c.value;
        return Opacity(
          opacity: t.clamp(0.0, 1.0),
          child: Transform.translate(offset: Offset(0, (1 - t) * widget.offset), child: child),
        );
      },
    );
  }
}
