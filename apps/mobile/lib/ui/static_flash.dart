// StaticFlash: a short burst of TV static over its child (channel change 180 ms, opacity 0 → .55 → 0, with an optional
// 4% roll in 2 steps; resume re-tune; TuneRefresh close). Law 1: CRT effects only in those moments. Off under reduced
// motion (the child is untouched).
//
//   final flash = StaticFlashController();
//   StaticFlash(controller: flash, child: page)   …   flash.flash(roll: true);
import 'package:material_ui/material_ui.dart';
import '../core/motion.dart';
import 'loader/noise.dart';

class StaticFlashController extends ChangeNotifier {
  Duration _duration = const Duration(milliseconds: 180);
  double _peak = .55;
  bool _roll = false;
  int _shots = 0;

  /// Plays one flash. [roll] adds the one-frame vertical roll (channel change).
  void flash({Duration duration = const Duration(milliseconds: 180), double peak = .55, bool roll = false}) {
    _duration = duration;
    _peak = peak;
    _roll = roll;
    _shots++;
    notifyListeners();
  }
}

class StaticFlash extends StatefulWidget {
  const StaticFlash({super.key, required this.controller, required this.child});
  final StaticFlashController controller;
  final Widget child;
  @override
  State<StaticFlash> createState() => _StaticFlashState();
}

class _StaticFlashState extends State<StaticFlash> with SingleTickerProviderStateMixin {
  late final _c = AnimationController(vsync: this);
  int _seen = 0;

  @override
  void initState() {
    super.initState();
    Noise.load().then((_) {
      if (mounted) setState(() {});
    });
    widget.controller.addListener(_onFlash);
  }

  @override
  void didUpdateWidget(StaticFlash old) {
    super.didUpdateWidget(old);
    if (old.controller != widget.controller) {
      old.controller.removeListener(_onFlash);
      widget.controller.addListener(_onFlash);
    }
  }

  void _onFlash() {
    final ctl = widget.controller;
    if (ctl._shots == _seen) return;
    _seen = ctl._shots;
    if (Motion.reducedOf(context)) return;
    _c.duration = ctl._duration;
    _c.forward(from: 0);
  }

  @override
  void dispose() {
    widget.controller.removeListener(_onFlash);
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final ctl = widget.controller;
    return AnimatedBuilder(
      animation: _c,
      child: widget.child,
      builder: (context, child) {
        final t = _c.value;
        final active = _c.isAnimating;
        // triangle 0 → peak → 0
        final o = active ? ctl._peak * (t < .5 ? t * 2 : (1 - t) * 2) : 0.0;
        // roll: two steps of −4% while the flash is up
        final roll = active && ctl._roll && t > .15 && t < .75 ? (t < .45 ? -.04 : -.02) : 0.0;
        return Stack(fit: StackFit.passthrough, children: [
          roll == 0 ? child! : FractionalTranslation(translation: Offset(0, roll), child: child),
          if (o > 0)
            Positioned.fill(
              child: IgnorePointer(
                child: RepaintBoundary(
                  child: CustomPaint(painter: StaticPainter(image: Noise.image, seed: (t * 30).floor(), opacity: o, blend: BlendMode.srcOver)),
                ),
              ),
            ),
        ]);
      },
    );
  }
}
