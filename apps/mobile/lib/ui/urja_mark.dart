// The URJA crest and the three-bar fallback used by custom painters.
import 'package:material_ui/material_ui.dart';
import '../core/tokens.dart';
import 'brand.dart';

/// The three bars as paths in a 32×32 box (website: M6 24h5l5-12h-5z · M13 27h5l7-21h-5z · M20 23h5l5-13h-5z).
List<Path> urjaBars([double scale = 1]) {
  Path bar(List<double> p) {
    final path = Path()..moveTo(p[0] * scale, p[1] * scale);
    for (var i = 2; i < p.length; i += 2) {
      path.lineTo(p[i] * scale, p[i + 1] * scale);
    }
    return path..close();
  }

  return [
    bar([6, 24, 11, 24, 16, 12, 11, 12]),
    bar([13, 27, 18, 27, 25, 6, 20, 6]),
    bar([20, 23, 25, 23, 30, 10, 25, 10]),
  ];
}

class UrjaMark extends StatelessWidget {
  const UrjaMark({super.key, this.size = 24, this.color, this.colors});
  final double size;
  final Color? color;
  /// Per-bar colours (e.g. the era colours); overrides [color].
  final List<Color>? colors;
  @override
  Widget build(BuildContext context) =>
      CustomPaint(size: Size.square(size), painter: _MarkPainter(colors ?? List.filled(3, color ?? C.paper)));
}

class _MarkPainter extends CustomPainter {
  _MarkPainter(this.colors);
  final List<Color> colors;
  @override
  void paint(Canvas canvas, Size size) {
    final bars = urjaBars(size.width / 32);
    for (var i = 0; i < 3; i++) {
      canvas.drawPath(bars[i], Paint()..color = colors[i % colors.length]..isAntiAlias = true);
    }
  }

  @override
  bool shouldRepaint(_MarkPainter old) => old.colors != colors;
}

class UrjaLogo extends StatelessWidget {
  const UrjaLogo({super.key, this.height = 30});
  final double height;

  @override
  Widget build(BuildContext context) => Image.asset(Brand.crestAsset,
      height: height, width: height * 906 / 530, fit: BoxFit.contain, filterQuality: FilterQuality.medium,
      excludeFromSemantics: true);
}

class UrjaWordmark extends StatelessWidget {
  const UrjaWordmark({super.key, required this.height});
  final double height;

  @override
  Widget build(BuildContext context) => Semantics(
        label: 'URJA 2027',
        excludeSemantics: true,
        child: UrjaLogo(height: height),
      );
}
