// The TV loader's painters (APP_DESIGN.md §4.1). Painters only, no FragmentProgram. The bezel and the glass are
// recorded once into Pictures; the picture inside the screen (static, hum, OSD, ident) repaints per frame.
import 'dart:math' as math;
import 'dart:ui' as ui;
import 'package:material_ui/material_ui.dart';
import '../brand.dart';
import '../../core/tokens.dart';
import 'noise.dart';

const _osdInk = Color(0xFFEDE6D6);
const _red = Color(0xFFFF3B3B);
const _blue = Color(0xFF3B7BFF);

/// Bezel geometry: portrait 3:4, 358×477 at 390×844, centred 24 px above the middle.
class TvGeometry {
  TvGeometry(Size screen) {
    final w = math.min(358.0, screen.width - 32);
    final h = math.min(w * 4 / 3, screen.height * .68);
    final bw = h * 3 / 4 < w ? h * 3 / 4 : w;
    bezel = Rect.fromCenter(center: Offset(screen.width / 2, screen.height / 2 - 24), width: bw, height: h);
    final pad = bezel.width * .016;
    glass = bezel.deflate(pad);
  }
  late final Rect bezel, glass;
  RRect get bezelR => RRect.fromRectXY(bezel, bezel.width * .042, bezel.height * .064);
  RRect get glassR => RRect.fromRectXY(glass, glass.width * .032, glass.height * .05);
}

/// Everything that changes per frame.
class TvFrame {
  TvFrame({
    required this.picScaleX, required this.picScaleY, required this.brightness, required this.flash, required this.osd, required this.progress,
    required this.timecode, required this.label, required this.signal, required this.staticOpacity, required this.seed, required this.roll,
    required this.ident, required this.identSplit, required this.jitter, required this.hum, required this.recOn, required this.noSignal,
  });
  final double picScaleX, picScaleY, brightness;
  /// The 2 px power-on flash line (0..1).
  final double flash;
  /// OSD opacity.
  final double osd;
  /// Displayed tuning progress 0..1.
  final double progress;
  final String timecode, label, signal;
  final double staticOpacity;
  final int seed;
  /// Roll step offset as a fraction of the screen height (negative = up) and its skew.
  final double roll;
  /// Ident opacity and the RGB split distance (px).
  final double ident, identSplit;
  /// Stepped jitter: (dx, skewDegrees).
  final (double, double) jitter;
  /// Hum band phase 0..1.
  final double hum;
  final bool recOn, noSignal;
}

class TvBackgroundPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    canvas.drawRect(
      rect,
      Paint()
        ..shader = ui.Gradient.radial(Offset(size.width * .5, size.height * .4), size.longestSide * .7, const [C.loaderInner, C.loaderBlack], const [0, 1],
            TileMode.clamp, Matrix4.diagonal3Values(1.2, .9, 1).storage, Offset(size.width * .5, size.height * .4)),
    );
  }

  @override
  bool shouldRepaint(TvBackgroundPainter old) => false;
}

/// The set: bezel, screen, picture, glass. [push] scales the whole set around the glass centre (1 → 2.4).
class TvPainter extends CustomPainter {
  TvPainter({required this.frame, required this.push, required this.text});
  final TvFrame frame;
  final double push;
  final TvText text;

  static ui.Picture? _bezelPic, _glassPic;
  static Size? _picSize;

  @override
  void paint(Canvas canvas, Size size) {
    final g = TvGeometry(size);
    if (_picSize != size) {
      _bezelPic = _recordBezel(g, size);
      _glassPic = _recordGlass(g, size);
      _picSize = size;
    }
    canvas.save();
    if (push != 1) {
      final c = g.glass.center;
      canvas.translate(c.dx, c.dy);
      canvas.scale(push);
      canvas.translate(-c.dx, -c.dy);
    }
    canvas.drawPicture(_bezelPic!);
    canvas.save();
    canvas.clipRRect(g.glassR);
    canvas.drawRect(g.glass, Paint()..color = Colors.black);
    _picture(canvas, g);
    // the flash line across the middle
    if (frame.flash > 0) {
      final c = g.glass.center;
      final h = 2 + frame.flash * 18;
      canvas.drawRect(
        Rect.fromCenter(center: c, width: g.glass.width * 1.4, height: h),
        Paint()
          ..shader = ui.Gradient.radial(c, g.glass.width * .7, [Colors.white.withValues(alpha: frame.flash), const Color(0x80FFF0DC).withValues(alpha: frame.flash * .5), Colors.transparent],
              const [0, .4, 1], TileMode.clamp, Matrix4.diagonal3Values(1, h / g.glass.width * 2, 1).storage, c)
          ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 6),
      );
    }
    canvas.drawPicture(_glassPic!);
    canvas.restore();
    canvas.restore();
  }

  void _picture(Canvas canvas, TvGeometry g) {
    final f = frame;
    if (f.picScaleX <= 0 || f.picScaleY <= 0) return;
    final r = g.glass;
    canvas.save();
    final c = r.center;
    canvas.translate(c.dx, c.dy);
    canvas.scale(f.picScaleX, f.picScaleY);
    canvas.translate(-c.dx, -c.dy);
    final b = f.brightness;
    final bright = b != 1;
    if (bright) {
      canvas.saveLayer(r, Paint()..colorFilter = ColorFilter.matrix([b, 0, 0, 0, 0, 0, b, 0, 0, 0, 0, 0, b, 0, 0, 0, 0, 0, 1, 0]));
    }
    canvas.drawRect(r, Paint()..color = const Color(0xFF1A1A19));
    // the rolling inner layer
    canvas.save();
    if (f.roll != 0) {
      canvas.translate(0, f.roll * r.height);
      canvas.translate(c.dx, c.dy);
      canvas.skew(math.tan(2 * math.pi / 180) * (f.roll / -.12), 0);
      canvas.translate(-c.dx, -c.dy);
    }
    if (f.ident > 0) _ident(canvas, r);
    if (f.staticOpacity > 0) {
      canvas.save();
      canvas.clipRect(r);
      StaticPainter(image: Noise.image, seed: f.seed, opacity: f.staticOpacity, scale: 1).paint(canvas, Size(r.right + 256, r.bottom + 256));
      canvas.restore();
    }
    // hum band
    final bandH = r.height * .22;
    final y = r.top - r.height * .25 + f.hum * r.height * 1.5;
    canvas.drawRect(
      Rect.fromLTWH(r.left, y, r.width, bandH),
      Paint()
        ..shader = ui.Gradient.linear(Offset(0, y), Offset(0, y + bandH), [Colors.white.withValues(alpha: 0), Colors.white.withValues(alpha: .07), Colors.white.withValues(alpha: 0)], const [0, .5, 1]),
    );
    if (f.osd > 0) _osd(canvas, r);
    canvas.restore();
    if (bright) canvas.restore();
    canvas.restore();
  }

  void _ident(Canvas canvas, Rect r) {
    if (text.logo != null) return _identLogo(canvas, r, text.logo!);
    final f = frame;
    final word = text.ident;
    final (jx, jskew) = f.jitter;
    final centre = Offset(r.center.dx, r.center.dy - 30);
    canvas.save();
    canvas.translate(centre.dx + jx, centre.dy);
    if (jskew != 0) canvas.skew(math.tan(jskew * math.pi / 180), 0);
    final o = Offset(-word.width / 2, -word.height / 2);
    final layer = Paint()..color = Color.fromRGBO(0, 0, 0, f.ident);
    canvas.saveLayer(Rect.fromLTWH(-r.width / 2, -word.height, r.width, word.height * 2), layer);
    word.paint(canvas, o);
    canvas.saveLayer(null, Paint()..blendMode = BlendMode.screen);
    text.identRed.paint(canvas, o.translate(-f.identSplit, 0));
    text.identBlue.paint(canvas, o.translate(f.identSplit, 0));
    canvas.restore();
    canvas.restore();
    canvas.restore();
    // tagline and the four era bars
    canvas.saveLayer(r, Paint()..color = Color.fromRGBO(0, 0, 0, f.ident));
    final tag = text.tagline;
    final ty = centre.dy + word.height / 2 + 14;
    tag.paint(canvas, Offset(r.center.dx - tag.width / 2, ty));
    final barsW = math.min(224.0, r.width * .62);
    final bx = r.center.dx - barsW / 2, by = ty + tag.height + 16;
    for (final e in Era.values) {
      canvas.drawRect(Rect.fromLTWH(bx + e.index * barsW / 4, by, barsW / 4, 6), Paint()..color = e.color);
    }
    canvas.restore();
  }

  /// The ident as the URJA logo (the website's loader does the same): the logo, with red and blue ghosts split either
  /// side of it in screen blend (the channel misregistration), then the tagline and the four era bars.
  void _identLogo(Canvas canvas, Rect r, ui.Image logo) {
    final f = frame;
    final (jx, jskew) = f.jitter;
    final w = math.min(r.width * .62, 300.0), h = w * logo.height / logo.width;
    final centre = Offset(r.center.dx, r.center.dy - 30);
    final src = Rect.fromLTWH(0, 0, logo.width.toDouble(), logo.height.toDouble());
    canvas.save();
    canvas.translate(centre.dx + jx, centre.dy);
    if (jskew != 0) canvas.skew(math.tan(jskew * math.pi / 180), 0);
    final dst = Rect.fromCenter(center: Offset.zero, width: w, height: h);
    canvas.saveLayer(dst.inflate(40), Paint()..color = Color.fromRGBO(0, 0, 0, f.ident));
    final paint = Paint()..filterQuality = FilterQuality.medium;
    canvas.drawImageRect(logo, src, dst, paint);
    canvas.saveLayer(null, Paint()..blendMode = BlendMode.screen);
    canvas.drawImageRect(logo, src, dst.shift(Offset(-f.identSplit, 0)),
        Paint()..filterQuality = FilterQuality.medium..colorFilter = ColorFilter.mode(_red.withValues(alpha: .55), BlendMode.srcIn));
    canvas.drawImageRect(logo, src, dst.shift(Offset(f.identSplit, 0)),
        Paint()..filterQuality = FilterQuality.medium..colorFilter = ColorFilter.mode(_blue.withValues(alpha: .55), BlendMode.srcIn));
    canvas.restore();
    canvas.restore();
    canvas.restore();
    canvas.saveLayer(r, Paint()..color = Color.fromRGBO(0, 0, 0, f.ident));
    final tag = text.tagline;
    final ty = centre.dy + h / 2 + 10;
    tag.paint(canvas, Offset(r.center.dx - tag.width / 2, ty));
    final barsW = math.min(224.0, r.width * .62);
    final bx = r.center.dx - barsW / 2, by = ty + tag.height + 16;
    for (final e in Era.values) {
      canvas.drawRect(Rect.fromLTWH(bx + e.index * barsW / 4, by, barsW / 4, 6), Paint()..color = e.color);
    }
    canvas.restore();
  }

  void _osd(Canvas canvas, Rect r) {
    final f = frame;
    final inner = Rect.fromLTRB(r.left + r.width * .055, r.top + r.height * .05, r.right - r.width * .055, r.bottom - r.height * .05);
    canvas.saveLayer(r, Paint()..color = Color.fromRGBO(0, 0, 0, f.osd));
    // top row: CH 27 · URJA | timecode | ■ Live
    text.osd(canvas, 'CH 27 · URJA', Offset(inner.left, inner.top));
    final tc = text.measure(f.timecode);
    text.osd(canvas, f.timecode, Offset(inner.center.dx - tc.width / 2, inner.top));
    final live = text.measure('Live');
    final lx = inner.right - live.width;
    // with no signal there is nothing on air: the corner says nothing rather than "Live"
    if (!f.noSignal) text.osd(canvas, 'Live', Offset(lx, inner.top));
    if (f.recOn && !f.noSignal) {
      final s = live.height * .55;
      canvas.drawRect(Rect.fromLTWH(lx - s - 7, inner.top + (live.height - s) / 2, s, s), Paint()..color = D.rose);
    }
    // bottom: label + pct, ticks, Thapar · Signal
    final lineH = live.height;
    final y3 = inner.bottom - lineH;
    final yTicks = y3 - 10 - 12;
    final y1 = yTicks - 10 - lineH;
    text.osd(canvas, f.label, Offset(inner.left, y1));
    final pct = f.noSignal ? '---' : (f.progress * 100).round().clamp(0, 100).toString().padLeft(3, '0');
    final pw = text.measure(pct);
    text.osd(canvas, pct, Offset(inner.right - pw.width, y1));
    const n = 28;
    final tw = (inner.width - (n - 1) * 3) / n;
    final lit = (f.progress * n).round();
    for (var i = 0; i < n; i++) {
      final rr = RRect.fromRectAndRadius(Rect.fromLTWH(inner.left + i * (tw + 3), yTicks, tw, 12), const Radius.circular(1));
      if (i < lit && !f.noSignal) {
        canvas.drawRRect(rr.inflate(1.5), Paint()..color = _osdInk.withValues(alpha: .18)..maskFilter = const MaskFilter.blur(BlurStyle.normal, 3));
        canvas.drawRRect(rr, Paint()..color = _osdInk);
      } else {
        canvas.drawRRect(rr, Paint()..color = _osdInk.withValues(alpha: .14));
      }
    }
    // place left, signal right-aligned to the same margin as the counter above it (so the OSD keeps one right edge);
    // the short place name when the full one would crowd the signal word
    final sig = 'Signal: ${f.signal}';
    final sw = text.measure(sig).width;
    const place = 'Thapar Institute · Patiala';
    final widest = text.measure('Signal: locked').width; // decided once per size, so the name never flips mid-tune
    text.osd(canvas, text.measure(place).width + 16 + widest <= inner.width ? place : 'Thapar · Patiala', Offset(inner.left, y3));
    text.osd(canvas, sig, Offset(inner.right - sw, y3));
    canvas.restore();
  }

  static ui.Picture _recordBezel(TvGeometry g, Size size) {
    final rec = ui.PictureRecorder();
    final c = Canvas(rec);
    final b = g.bezelR;
    // drop shadow and the 1 px black ring
    c.drawRRect(b.shift(const Offset(0, 40)), Paint()..color = Colors.black.withValues(alpha: .8)..maskFilter = const MaskFilter.blur(BlurStyle.normal, 60));
    c.drawRRect(b.inflate(1), Paint()..color = Colors.black);
    // the 160° body gradient
    final a = math.pi * 160 / 180;
    final dir = Offset(math.sin(a), -math.cos(a));
    final half = (g.bezel.width * dir.dx.abs() + g.bezel.height * dir.dy.abs()) / 2;
    c.drawRRect(
      b,
      Paint()
        ..shader = ui.Gradient.linear(g.bezel.center - dir * half, g.bezel.center + dir * half, const [Color(0xFF2A2522), Color(0xFF120F0E), Color(0xFF1C1816)],
            const [0, .45, 1]),
    );
    // inner highlight (top) and inner shade (bottom)
    c.save();
    c.clipRRect(b);
    c.drawRRect(b.shift(const Offset(0, 2)), Paint()..color = Colors.white.withValues(alpha: .08)..style = PaintingStyle.stroke..strokeWidth = 1.2);
    c.drawRRect(b.shift(const Offset(0, -3)), Paint()..color = Colors.black.withValues(alpha: .7)..style = PaintingStyle.stroke..strokeWidth = 4..maskFilter = const MaskFilter.blur(BlurStyle.normal, 3));
    c.restore();
    return rec.endRecording();
  }

  static ui.Picture _recordGlass(TvGeometry g, Size size) {
    final rec = ui.PictureRecorder();
    final c = Canvas(rec);
    final r = g.glass;
    // scanlines: 1 px at 55% every 3 px, layer at .35
    final scan = Paint()..color = Colors.black.withValues(alpha: .55 * .35);
    for (var y = r.top; y < r.bottom; y += 3) {
      c.drawRect(Rect.fromLTWH(r.left, y, r.width, 1), scan);
    }
    // vignette: transparent to 55%, black .65 at the edge
    c.drawRect(
      r,
      Paint()
        ..shader = ui.Gradient.radial(r.center, r.longestSide * .62, [Colors.transparent, Colors.transparent, Colors.black.withValues(alpha: .65)], const [0, .55, 1],
            TileMode.clamp, Matrix4.diagonal3Values(r.width / r.longestSide * 1.3, r.height / r.longestSide * 1.2, 1).storage, r.center),
    );
    // two glare lines at 6% and 4%
    final a = math.pi * 115 / 180;
    final dir = Offset(math.sin(a), -math.cos(a));
    final half = (r.width * dir.dx.abs() + r.height * dir.dy.abs()) / 2;
    c.drawRect(
      r,
      Paint()
        ..shader = ui.Gradient.linear(r.center - dir * half, r.center + dir * half, [
          Colors.transparent, Colors.white.withValues(alpha: .06), Colors.transparent, Colors.transparent, Colors.white.withValues(alpha: .04), Colors.transparent,
        ], const [.62, .66, .68, .72, .74, .77]),
    );
    // top-left sheen
    c.drawRect(
      r,
      Paint()
        ..shader = ui.Gradient.radial(Offset(r.left + r.width * .3, r.top + r.height * .12), r.width * .6, [Colors.white.withValues(alpha: .07), Colors.transparent], const [0, .7],
            TileMode.clamp, Matrix4.diagonal3Values(1, .66, 1).storage, Offset(r.left + r.width * .3, r.top + r.height * .12)),
    );
    // inner shadow: the curved glass edge
    final rr = g.glassR;
    c.drawRRect(rr.inflate(14), Paint()..color = Colors.black.withValues(alpha: .9)..style = PaintingStyle.stroke..strokeWidth = 30..maskFilter = const MaskFilter.blur(BlurStyle.normal, 22));
    c.drawRRect(rr.deflate(.5), Paint()..color = Colors.white.withValues(alpha: .05)..style = PaintingStyle.stroke..strokeWidth = 1);
    return rec.endRecording();
  }

  @override
  bool shouldRepaint(TvPainter old) => true;
}

/// Text for the loader, laid out once.
class TvText {
  TvText() {
    TextPainter tp(String s, TextStyle st) => TextPainter(text: TextSpan(text: s, style: st), textDirection: TextDirection.ltr)..layout();
    const identStyle = TextStyle(fontFamily: 'Archivo', fontSize: 84, height: .9, letterSpacing: -1.7);
    ident = tp('URJA', identStyle.copyWith(color: _osdInk));
    identRed = tp('URJA', identStyle.copyWith(color: _red.withValues(alpha: .85)));
    identBlue = tp('URJA', identStyle.copyWith(color: _blue.withValues(alpha: .85)));
    tagline = tp('The Evolution of Indian Sports · 2027',
        TextStyle(fontFamily: 'InstrumentSerif', fontStyle: FontStyle.italic, fontSize: 19, height: 1.2, color: _osdInk.withValues(alpha: .85)));
  }
  late final TextPainter ident, identRed, identBlue, tagline;

  /// The URJA logo for the ident, once decoded (until then, and if it fails, the ident is the word in Archivo).
  ui.Image? get logo => Brand.logo;
  Future<void> loadLogo() => Brand.load();
  final _cache = <String, List<TextPainter>>{};
  static const _style = TextStyle(fontFamily: 'PlexMono', fontWeight: FontWeight.w500, fontSize: 12, height: 1.3, letterSpacing: .2);

  List<TextPainter> _get(String s) => _cache.putIfAbsent(s, () {
        if (_cache.length > 64) _cache.clear();
        TextPainter tp(Color c) => TextPainter(text: TextSpan(text: s, style: _style.copyWith(color: c)), textDirection: TextDirection.ltr)..layout();
        return [tp(_red.withValues(alpha: .35)), tp(const Color(0xFF3C8CFF).withValues(alpha: .35)), tp(_osdInk.withValues(alpha: .8))];
      });

  Size measure(String s) => _get(s).last.size;

  /// OSD text: paper at 80% with ±1 px red and blue copies at 35%.
  void osd(Canvas canvas, String s, Offset at) {
    final t = _get(s);
    t[0].paint(canvas, at.translate(1, 0));
    t[1].paint(canvas, at.translate(-1, 0));
    t[2].paint(canvas, at);
  }
}
