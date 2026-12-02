// NoSignalSkeleton: loading placeholders in the final shapes. ink4 blocks with one light band sweeping every 1.6 s
// (ticker-gated: it stops when the tab is hidden or under the loader). Under reduced motion the band is still.
//
//   NoSignalSkeleton(child: Column(children: [SkeletonBlock(height: 236, radius: R.card), ...]))
import 'package:material_ui/material_ui.dart';
import '../core/motion.dart';
import '../core/tokens.dart';

class SkeletonBlock extends StatelessWidget {
  const SkeletonBlock({super.key, this.width, this.height = 16, this.radius = 8});
  final double? width;
  final double height, radius;
  @override
  Widget build(BuildContext context) => Container(
        width: width,
        height: height,
        decoration: ShapeDecoration(color: C.ink4, shape: R.shape(radius)),
      );
}

/// A few skeleton text lines.
class SkeletonLines extends StatelessWidget {
  const SkeletonLines({super.key, this.lines = 2, this.widths = const [.7, .45, .6], this.height = 12, this.gap = 10});
  final int lines;
  final List<double> widths;
  final double height, gap;
  @override
  Widget build(BuildContext context) => LayoutBuilder(
        builder: (context, box) => Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
          for (var i = 0; i < lines; i++) ...[
            if (i > 0) SizedBox(height: gap),
            SkeletonBlock(width: box.maxWidth * widths[i % widths.length], height: height, radius: 4),
          ],
        ]),
      );
}

class NoSignalSkeleton extends StatefulWidget {
  const NoSignalSkeleton({super.key, required this.child, this.semanticLabel = 'Loading'});
  final Widget child;
  final String semanticLabel;
  @override
  State<NoSignalSkeleton> createState() => _NoSignalSkeletonState();
}

class _NoSignalSkeletonState extends State<NoSignalSkeleton> with SingleTickerProviderStateMixin {
  late final _c = AnimationController(vsync: this, duration: Duration(milliseconds: 1600));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (Motion.of(context).reduced) {
      _c.stop();
    } else if (!_c.isAnimating) {
      _c.repeat();
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: widget.semanticLabel,
      excludeSemantics: true,
      child: RepaintBoundary(
        child: AnimatedBuilder(
          animation: _c,
          child: widget.child,
          builder: (context, child) {
            final x = -1.6 + _c.value * 3.2;
            return ShaderMask(
              blendMode: BlendMode.srcATop,
              shaderCallback: (rect) => LinearGradient(
                begin: Alignment(x - .5, -.2),
                end: Alignment(x + .5, .2),
                colors: [C.ink4, Color.lerp(C.ink4, C.paper, .08)!, C.ink4], // one light band
                stops: const [0, .5, 1],
              ).createShader(rect),
              child: child,
            );
          },
        ),
      ),
    );
  }
}
