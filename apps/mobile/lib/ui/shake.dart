// Shake: one 6 px horizontal shake (300 ms) whenever [trigger] changes, e.g. PickState.shakes on a rollback.
// Haptics are the caller's call. Under reduced motion the shake is skipped.
import 'dart:math' as math;
import 'package:material_ui/material_ui.dart';
import '../core/motion.dart';

class Shake extends StatefulWidget {
  const Shake({super.key, required this.trigger, required this.child, this.distance = 6});
  final Object trigger;
  final Widget child;
  final double distance;
  @override
  State<Shake> createState() => _ShakeState();
}

class _ShakeState extends State<Shake> with SingleTickerProviderStateMixin {
  late final _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 300));

  @override
  void didUpdateWidget(Shake old) {
    super.didUpdateWidget(old);
    if (old.trigger != widget.trigger && !Motion.reducedOf(context)) _c.forward(from: 0);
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
          final t = _c.value;
          // three decaying swings
          final dx = _c.isAnimating ? math.sin(t * math.pi * 6) * widget.distance * (1 - t) : 0.0;
          return Transform.translate(offset: Offset(dx, 0), child: child);
        },
      );
}
