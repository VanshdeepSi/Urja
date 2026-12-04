// TuneRefresh: pull-to-refresh as tuning. 24 ticks fill over a 0–80 px pull past the top; release when full to refresh:
// the ticks sweep while loading, then close with a 120 ms static flick. Every tab has one.
//
//   TuneRefresh(onRefresh: store.refreshAll, child: CustomScrollView(...))   // onRefresh defaults to store.refreshAll
import 'dart:async';
import 'package:material_ui/material_ui.dart';
import '../core/haptics.dart';
import '../core/motion.dart';
import '../core/tokens.dart';
import '../data/store.dart';
import 'loader/noise.dart';

class TuneRefresh extends StatefulWidget {
  const TuneRefresh({super.key, required this.child, this.onRefresh, this.top});
  final Widget child;
  final Future<void> Function()? onRefresh;
  /// Indicator y (defaults to the top inset + 10).
  final double? top;
  @override
  State<TuneRefresh> createState() => _TuneRefreshState();
}

enum _Phase { idle, pulling, armed, loading, closing }

class _TuneRefreshState extends State<TuneRefresh> with TickerProviderStateMixin {
  static const pullFull = 80.0, ticks = 24;
  final _pull = ValueNotifier<double>(0);
  _Phase _phase = _Phase.idle;
  late final _sweep = AnimationController(vsync: this, duration: const Duration(milliseconds: 900));
  late final _close = AnimationController(vsync: this, duration: const Duration(milliseconds: 120));
  bool _dragging = false;

  @override
  void dispose() {
    _sweep.dispose();
    _close.dispose();
    _pull.dispose();
    super.dispose();
  }

  bool _onScroll(ScrollNotification n) {
    if (n.depth != 0 || n.metrics.axis != Axis.vertical) return false;
    final over = n.metrics.minScrollExtent - n.metrics.pixels;
    if (n is ScrollStartNotification) _dragging = n.dragDetails != null;
    if (n is ScrollUpdateNotification) {
      final user = n.dragDetails != null;
      if (_phase == _Phase.idle || _phase == _Phase.pulling || _phase == _Phase.armed) {
        _pull.value = over.clamp(0, pullFull * 1.4);
        if (user) {
          _dragging = true;
          if (over >= pullFull && _phase != _Phase.armed) {
            _phase = _Phase.armed;
            Haptics.selection();
          } else if (over < pullFull && _phase == _Phase.armed) {
            _phase = _Phase.pulling;
          } else if (over > 0 && _phase == _Phase.idle) {
            _phase = _Phase.pulling;
          }
        } else if (_dragging) {
          // the finger lifted: a ballistic bounce-back began
          _dragging = false;
          if (_phase == _Phase.armed) _start();
        }
        if (_phase == _Phase.pulling && over <= 0 && !user) _phase = _Phase.idle;
      }
    }
    if (n is ScrollEndNotification) {
      _dragging = false;
      if (_phase == _Phase.armed) {
        _start();
      } else if (_phase == _Phase.pulling) {
        _phase = _Phase.idle;
        _pull.value = 0;
      }
    }
    return false;
  }

  Future<void> _start() async {
    if (_phase == _Phase.loading) return;
    setState(() => _phase = _Phase.loading);
    final reduced = Motion.reducedOf(context);
    if (!reduced) _sweep.repeat();
    final store = AppScope.of(context);
    try {
      await (widget.onRefresh ?? store.refreshAll)();
    } catch (_) {}
    if (!mounted) return;
    _sweep.stop();
    setState(() => _phase = _Phase.closing);
    if (!reduced) await _close.forward(from: 0);
    if (!mounted) return;
    setState(() => _phase = _Phase.idle);
    _pull.value = 0;
  }

  @override
  Widget build(BuildContext context) {
    final top = widget.top ?? MediaQuery.paddingOf(context).top + 10;
    return Stack(children: [
      NotificationListener<ScrollNotification>(onNotification: _onScroll, child: widget.child),
      Positioned(
        top: top,
        left: 0,
        right: 0,
        child: IgnorePointer(
          child: Center(
            child: AnimatedBuilder(
              animation: Listenable.merge([_pull, _sweep, _close]),
              builder: (context, _) {
                final loading = _phase == _Phase.loading, closing = _phase == _Phase.closing;
                final fill = loading || closing ? 1.0 : (_pull.value / pullFull).clamp(0.0, 1.0);
                final opacity = loading ? 1.0 : closing ? 1 - _close.value : (_pull.value / 24).clamp(0.0, 1.0);
                if (opacity <= 0) return const SizedBox(height: 10);
                return Semantics(
                  label: loading ? 'Refreshing' : null,
                  child: Opacity(
                    opacity: opacity,
                    child: SizedBox(
                      width: ticks * 5.0 - 2,
                      height: 10,
                      child: CustomPaint(
                        painter: _TicksPainter(fill: fill, sweep: loading ? _sweep.value : null, flick: closing ? _close.value : null, image: Noise.image),
                      ),
                    ),
                  ),
                );
              },
            ),
          ),
        ),
      ),
    ]);
  }
}

class _TicksPainter extends CustomPainter {
  _TicksPainter({required this.fill, this.sweep, this.flick, this.image});
  final double fill;
  final double? sweep, flick;
  final dynamic image;

  @override
  void paint(Canvas canvas, Size size) {
    const n = _TuneRefreshState.ticks;
    final w = (size.width + 2) / n - 2;
    final on = Paint()..color = C.paper;
    final off = Paint()..color = C.paper.withValues(alpha: .14);
    final lit = (fill * n).floor();
    for (var i = 0; i < n; i++) {
      final r = RRect.fromRectAndRadius(Rect.fromLTWH(i * (w + 2), 0, w, size.height), const Radius.circular(1));
      var p = i < lit ? on : off;
      if (sweep != null) {
        // a bright head runs across the full bar
        final head = sweep! * (n + 6) - 3;
        final d = (i - head).abs();
        p = Paint()..color = C.paper.withValues(alpha: d < 1 ? 1 : d < 3 ? .55 : .22);
      }
      canvas.drawRRect(r, p);
    }
    if (flick != null && image != null) {
      StaticPainter(image: image, seed: (flick! * 12).floor(), opacity: .9 * (1 - flick!), blend: BlendMode.srcATop).paint(canvas, size);
    }
  }

  @override
  bool shouldRepaint(_TicksPainter old) => old.fill != fill || old.sweep != sweep || old.flick != flick;
}

/// Loads the static tile used by the refresh flick (call once early; harmless if repeated).
void warmTuneRefresh() => unawaited(Noise.load());
