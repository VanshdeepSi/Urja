// LockShutter (APP_DESIGN.md §3 "Lock", law 1): the pick-lock moment. Two ink shutters, dusted with static, close from
// the top and bottom to a 2 px line of light (mediumImpact), hold for a beat, then reopen on the locked state. 520 ms in
// all. The child swaps to its locked look at the midpoint ([onClosed]), so the reopening reveals it.
// Reduced motion: no shutters, a 150 ms crossfade handled by the caller (onClosed fires at once).
import 'dart:math' as math;
import 'package:material_ui/material_ui.dart';
import '../../core/haptics.dart';
import '../../core/motion.dart';
import '../../core/tokens.dart';
import '../../ui/loader/noise.dart';

class LockShutterController extends ChangeNotifier {
  int _shots = 0;

  /// Plays one shutter.
  void play() {
    _shots++;
    notifyListeners();
  }
}

class LockShutter extends StatefulWidget {
  const LockShutter({super.key, required this.controller, required this.child, this.onClosed, this.onDone, this.radius = R.card});
  final LockShutterController controller;
  final Widget child;
  /// The shutters are fully closed (swap the child to its locked state here).
  final VoidCallback? onClosed;
  /// The shutters have reopened.
  final VoidCallback? onDone;
  final double radius;
  @override
  State<LockShutter> createState() => _LockShutterState();
}

class _LockShutterState extends State<LockShutter> with SingleTickerProviderStateMixin {
  final _childKey = GlobalKey(debugLabel: 'lock-shutter');
  static const total = Duration(milliseconds: 520);
  late final _c = AnimationController(vsync: this, duration: total);
  int _seen = 0;
  bool _closedFired = false;

  @override
  void initState() {
    super.initState();
    _seen = widget.controller._shots;
    widget.controller.addListener(_onPlay);
    Noise.load().then((_) {
      if (mounted) setState(() {});
    });
    _c.addListener(() {
      if (!_closedFired && _c.value >= .42) {
        _closedFired = true;
        Haptics.medium();
        widget.onClosed?.call();
      }
    });
    _c.addStatusListener((s) {
      if (s == AnimationStatus.completed) widget.onDone?.call();
    });
  }

  @override
  void didUpdateWidget(LockShutter old) {
    super.didUpdateWidget(old);
    if (old.controller != widget.controller) {
      old.controller.removeListener(_onPlay);
      widget.controller.addListener(_onPlay);
    }
  }

  void _onPlay() {
    if (widget.controller._shots == _seen) return;
    _seen = widget.controller._shots;
    if (Motion.reducedOf(context)) {
      Haptics.medium();
      widget.onClosed?.call();
      widget.onDone?.call();
      return;
    }
    _closedFired = false;
    _c.forward(from: 0);
  }

  @override
  void dispose() {
    widget.controller.removeListener(_onPlay);
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
        animation: _c,
        // the GlobalKey lets the card reparent (not remount) as the shutter overlay comes and goes
        child: KeyedSubtree(key: _childKey, child: widget.child),
        builder: (context, child) {
          if (!_c.isAnimating) return child!;
          return Stack(fit: StackFit.passthrough, children: [
            child!,
            Positioned.fill(
              child: IgnorePointer(
                child: ClipRSuperellipse(
                  borderRadius: BorderRadius.circular(widget.radius),
                  child: RepaintBoundary(child: CustomPaint(painter: _ShutterPainter(t: _c.value, image: Noise.image))),
                ),
              ),
            ),
          ]);
        },
      );
}

/// t 0 → .38 close (tube), .38 → .52 hold on the line, .52 → 1 reopen (emphasized).
class _ShutterPainter extends CustomPainter {
  _ShutterPainter({required this.t, required this.image});
  final double t;
  final dynamic image;

  @override
  void paint(Canvas canvas, Size size) {
    final double closed; // 0 open → 1 shut (a 2 px line left)
    if (t < .38) {
      closed = Ease.tube.transform(t / .38);
    } else if (t < .52) {
      closed = 1;
    } else {
      closed = 1 - Ease.emphasized.transform((t - .52) / .48);
    }
    final mid = size.height / 2;
    final reach = (mid - 1) * closed; // each shutter's height
    final ink = Paint()..color = C.ink;
    final top = Rect.fromLTWH(0, 0, size.width, reach);
    final bottom = Rect.fromLTWH(0, size.height - reach, size.width, reach);
    canvas.drawRect(top, ink);
    canvas.drawRect(bottom, ink);
    // static on the shutters (stronger while they meet), seeded so it boils every 2 frames' worth of t
    final seed = (t * 40).floor();
    final o = .22 + .3 * closed;
    for (final r in [top, bottom]) {
      if (r.height <= 0) continue;
      canvas.save();
      canvas.clipRect(r);
      _static(canvas, size, seed + (r == top ? 0 : 7), o);
      canvas.restore();
    }
    // the shutter lips: a faint hairline that catches the light
    final lip = Paint()..color = C.paper.withValues(alpha: .18 * closed);
    canvas.drawRect(Rect.fromLTWH(0, reach - 1, size.width, 1), lip);
    canvas.drawRect(Rect.fromLTWH(0, size.height - reach, size.width, 1), lip);
    // the line of light where they meet: bright at the hold, with a soft glow
    final glow = (closed - .6).clamp(0.0, .4) / .4;
    if (glow > 0) {
      final w = size.width * (.35 + .65 * math.min(1.0, glow * 1.2));
      final x = (size.width - w) / 2;
      canvas.drawRect(Rect.fromLTWH(x, mid - 6, w, 12),
          Paint()..shader = LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [
            C.paper.withValues(alpha: 0), C.paper.withValues(alpha: .22 * glow), C.paper.withValues(alpha: 0)]).createShader(Rect.fromLTWH(x, mid - 6, w, 12)));
      canvas.drawRect(Rect.fromLTWH(x, mid - 1, w, 2), Paint()..color = C.paper.withValues(alpha: .95 * glow));
    }
  }

  void _static(Canvas canvas, Size size, int seed, double opacity) {
    final img = image;
    if (img == null) return;
    StaticPainter(image: img, seed: seed, opacity: opacity, blend: BlendMode.screen).paint(canvas, size);
  }

  @override
  bool shouldRepaint(_ShutterPainter old) => old.t != t || old.image != image;
}
