// The URJA three-bar mark (the website's SVG: three slanted bars in a 32 grid) and the wordmark lockup.
import 'package:material_ui/material_ui.dart';
import '../core/tokens.dart';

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

/// The URJA logo (the website's: italic "URJA" with the clay-to-gold arrow through it), as an image. [dark] picks the
/// dark-ink letters for light surfaces; by default it follows the theme (paper letters in dark, ink letters in light).
class UrjaLogo extends StatelessWidget {
  const UrjaLogo({super.key, this.height = 30, this.dark});
  final double height;
  final bool? dark;
  static const aspect = 520 / 210;
  @override
  Widget build(BuildContext context) {
    final ink = dark ?? !C.isDark;
    return Image.asset(ink ? 'assets/brand/urja-logo-dark.png' : 'assets/brand/urja-logo.png',
        height: height, width: height * aspect, fit: BoxFit.contain, filterQuality: FilterQuality.medium,
        excludeFromSemantics: true);
  }
}

/// The lockup, as the website's header draws it: the logo and a small muted "2027" after it. [size] is the old word
/// size (the logo stands about 1.7× it).
class UrjaWordmark extends StatelessWidget {
  const UrjaWordmark({super.key, this.size = 22, this.color, this.year = true});
  final double size;
  /// Colour of "2027" (the logo keeps its own colours).
  final Color? color;
  /// Show "2027" after the logo.
  final bool year;

  @override
  Widget build(BuildContext context) => Semantics(
        label: 'URJA 2027',
        excludeSemantics: true,
        child: Row(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.center, children: [
          UrjaLogo(height: size * 1.7),
          if (year) ...[
            SizedBox(width: size * 6 / 19),
            Text('2027', textScaler: TextScaler.noScaling,
                style: TextStyle(fontFamily: 'PlexMono', fontWeight: FontWeight.w500, fontSize: size * .64, height: 1, color: color ?? C.muted, letterSpacing: size * .064)),
          ],
        ]),
      );
}
