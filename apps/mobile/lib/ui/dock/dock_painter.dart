// The dock's paint-only layer (in a RepaintBoundary): the indicator pill (two spring-driven edges, volume-preserving
// height, OKLab colour blend), the four glyphs and labels. Everything on the pill is ink: the glyphs and labels are
// painted twice, the second time clipped to the pill, so a half-covered icon is exactly half ink mid-stretch.
import 'dart:math' as math;
import 'package:material_ui/material_ui.dart';
import '../../core/tokens.dart';
import 'dock_icons.dart';
import '../brand.dart';

/// Dock geometry at compact progress [c] (0 full, 1 compact), in the capsule's local coordinates.
class DockGeometry {
  DockGeometry(this.c, this.screenWidth);
  final double c, screenWidth;
  static double lerp(double a, double b, double t) => a + (b - a) * t;
  double get width => lerp(math.min(358, screenWidth - 32), L.dockCompactWidth, c);
  double get height => lerp(L.dockHeight, L.dockCompactHeight, c);
  double get left => (screenWidth - width) / 2;
  double get inset => lerp(4, 0, c);
  double get slotWidth => (width - inset * 2) / 4;
  double get pillWidth => lerp(slotWidth - 8, 56, c);
  double get pillBaseHeight => lerp(52, 44, c);
  double get minPillHeight => lerp(44, 36, c);
  double get iconY => lerp(12 + 12, height / 2, c); // icon centre
  double get labelY => 40;
  double slotCentre(double i) => inset + slotWidth * (i + .5);
  int slotAt(double x) => ((x - inset) / slotWidth).floor().clamp(0, 3);
  double slotFloatAt(double x) => (x - inset) / slotWidth - .5;
}

/// Mutable animation state, notified once per frame by the dock's tickers.
class DockAnim extends ChangeNotifier {
  /// Pill edges in slot units (left edge of slot L, right edge of slot R). At rest both equal the tab index.
  double left = 0, right = 0;
  /// Colour blend endpoints (tab indices) and compact progress.
  int from = 0, to = 0;
  double compact = 0;
  /// Stroke → fill per slot.
  final fills = [1.0, 0.0, 0.0, 0.0];
  /// Reduced motion: the previous pill fading out (index, opacity).
  int fadeIndex = 0;
  double fadeOpacity = 0;
  /// Slots whose glyph is drawn by a widget instead (avatar, mini score).
  final skipGlyph = [false, false, false, false];
  /// Live scanline phase 0..1, or −1 when nothing is on air.
  double scanline = -1;
  void tick() => notifyListeners();
}

/// sRGB ↔ OKLab blend.
Color oklabLerp(Color a, Color b, double t) {
  if (t <= 0) return a;
  if (t >= 1) return b;
  List<double> toLab(Color c) {
    double lin(double v) => v <= .04045 ? v / 12.92 : math.pow((v + .055) / 1.055, 2.4).toDouble();
    final r = lin(c.r), g = lin(c.g), bl = lin(c.b);
    final l = math.pow(.4122214708 * r + .5363325363 * g + .0514459929 * bl, 1 / 3).toDouble();
    final m = math.pow(.2119034982 * r + .6806995451 * g + .1073969566 * bl, 1 / 3).toDouble();
    final s = math.pow(.0883024619 * r + .2817188376 * g + .6299787005 * bl, 1 / 3).toDouble();
    return [.2104542553 * l + .7936177850 * m - .0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .8086757660 * s];
  }

  final x = toLab(a), y = toLab(b);
  final L = x[0] + (y[0] - x[0]) * t, A = x[1] + (y[1] - x[1]) * t, B = x[2] + (y[2] - x[2]) * t;
  final l = math.pow(L + .3963377774 * A + .2158037573 * B, 3).toDouble();
  final m = math.pow(L - .1055613458 * A - .0638541728 * B, 3).toDouble();
  final s = math.pow(L - .0894841775 * A - 1.2914855480 * B, 3).toDouble();
  double gam(double v) => (v <= .0031308 ? 12.92 * v : 1.055 * math.pow(v, 1 / 2.4) - .055).clamp(0.0, 1.0);
  return Color.from(
    alpha: a.a + (b.a - a.a) * t,
    red: gam(4.0767416621 * l - 3.3077115913 * m + .2309699292 * s),
    green: gam(-1.2684380046 * l + 2.6097574011 * m - .3413193965 * s),
    blue: gam(-.0041960863 * l - .7034186147 * m + 1.7076147010 * s),
  );
}

class DockPainter extends CustomPainter {
  DockPainter(this.anim, {required this.screenWidth, required this.labelStyle}) : super(repaint: Listenable.merge([anim, Brand.ready]));
  final DockAnim anim;
  final double screenWidth;
  final TextStyle labelStyle;
  static final _labels = <String, TextPainter>{};

  /// The pill rect for edges [l], [r] (slot units) at geometry [g].
  static RRect pillRect(DockGeometry g, double l, double r) {
    final x0 = g.slotCentre(l) - g.pillWidth / 2, x1 = g.slotCentre(r) + g.pillWidth / 2;
    final w = (x1 - x0).abs();
    final h = math.max(g.minPillHeight, g.pillBaseHeight - .25 * (w - g.pillWidth));
    final cy = g.height / 2;
    return RRect.fromRectAndRadius(Rect.fromLTRB(math.min(x0, x1), cy - h / 2, math.max(x0, x1), cy + h / 2), Radius.circular(h / 2));
  }

  Color pillColor() {
    final a = C.fill(AppTab.values[anim.from].accent), b = C.fill(AppTab.values[anim.to].accent);
    if (anim.from == anim.to) return b;
    final fromC = anim.from.toDouble(), toC = anim.to.toDouble();
    final centre = (anim.left + anim.right) / 2;
    return oklabLerp(a, b, ((centre - fromC) / (toC - fromC)).clamp(0.0, 1.0));
  }

  @override
  void paint(Canvas canvas, Size size) {
    final g = DockGeometry(anim.compact, screenWidth);
    canvas.save();
    canvas.translate(g.left, size.height - g.height);
    final pill = pillRect(g, anim.left, anim.right);
    final color = pillColor();
    // the previous pill fading (reduced motion)
    if (anim.fadeOpacity > 0) {
      canvas.drawRRect(pillRect(g, anim.fadeIndex.toDouble(), anim.fadeIndex.toDouble()),
          Paint()..color = AppTab.values[anim.fadeIndex].accent.withValues(alpha: anim.fadeOpacity));
    }
    canvas.drawRRect(pill, Paint()..color = color.withValues(alpha: anim.fadeOpacity > 0 ? 1 - anim.fadeOpacity : 1));
    _glyphs(canvas, g, C.muted, C.muted, color);
    canvas.save();
    canvas.clipRRect(pill);
    _glyphs(canvas, g, C.onFill, C.onFill, color);
    canvas.restore();
    canvas.restore();
  }

  void _glyphs(Canvas canvas, DockGeometry g, Color iconColor, Color labelColor, Color pill) {
    final labelAlpha = (1 - anim.compact * 3).clamp(0.0, 1.0);
    for (final tab in AppTab.values) {
      final i = tab.index;
      final cx = g.slotCentre(i.toDouble());
      final iconY = labelAlpha > 0 ? DockGeometry.lerp(24, g.height / 2, anim.compact) : g.height / 2;
      if (!anim.skipGlyph[i]) {
        paintDockIcon(canvas, tab, Offset(cx, iconY), fill: anim.fills[i], color: iconColor, scanline: tab == AppTab.live ? anim.scanline : -1, cutColor: pill);
      }
      if (labelAlpha > 0) {
        final tp = _labels.putIfAbsent('${tab.label}-${labelColor.toARGB32()}', () {
          return TextPainter(text: TextSpan(text: tab.label, style: labelStyle.copyWith(color: labelColor)), textDirection: TextDirection.ltr, maxLines: 1)
            ..layout();
        });
        final at = Offset(cx - tp.width / 2, 40 + (g.height - 64) / 2);
        if (labelAlpha >= 1) {
          tp.paint(canvas, at);
        } else {
          canvas.saveLayer(Rect.fromLTWH(at.dx - 2, at.dy - 2, tp.width + 4, tp.height + 4), Paint()..color = Color.fromRGBO(0, 0, 0, labelAlpha));
          tp.paint(canvas, at);
          canvas.restore();
        }
      }
    }
  }

  @override
  bool shouldRepaint(DockPainter old) => old.screenWidth != screenWidth || old.anim != anim;
}
