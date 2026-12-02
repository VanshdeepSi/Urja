// Dock glyphs: custom painters on a 24 grid, 2 px stroke, round caps, each with a filled variant ([fill] 0 → 1 morphs
// stroke → fill). Home: the URJA logo (a one-colour silhouette; the three-bar mark until it has loaded). Live: a CRT with an antenna. Predict: a split circle. Profile: a ticket
// stub (or the avatar, drawn by the dock as a widget).
import 'dart:ui';
import '../../core/tokens.dart';
import '../urja_mark.dart';
import '../brand.dart';

/// Paints [tab]'s glyph centred on [c] in a 24 px box.
/// [cutColor] is the surface under a filled glyph (the pill), used for the ticket's perforation.
void paintDockIcon(Canvas canvas, AppTab tab, Offset c, {required double fill, required Color color, double scanline = -1, Color? cutColor}) {
  cutColor ??= C.ink;
  canvas.save();
  canvas.translate(c.dx - 12, c.dy - 12);
  final stroke = Paint()
    ..color = color
    ..style = PaintingStyle.stroke
    ..strokeWidth = 2
    ..strokeCap = StrokeCap.round
    ..strokeJoin = StrokeJoin.round
    ..isAntiAlias = true;
  final solid = Paint()
    ..color = color.withValues(alpha: color.a * fill.clamp(0, 1))
    ..isAntiAlias = true;
  switch (tab) {
    case AppTab.home:
      _home(canvas, stroke, solid, fill);
    case AppTab.live:
      _live(canvas, stroke, solid, fill, color, scanline);
    case AppTab.predict:
      _predict(canvas, stroke, solid, fill);
    case AppTab.profile:
      _profile(canvas, stroke, solid, fill, cutColor);
  }
  canvas.restore();
}

void _home(Canvas canvas, Paint stroke, Paint solid, double fill) {
  // the logo, wider than the 24 box (a word-mark needs the width), 34 × 14 centred; the active tab draws it at full
  // strength, the others a touch lighter (there is no outline form of a picture)
  final c = stroke.color;
  if (Brand.paintSilhouette(canvas, const Offset(12, 12.5), 34, c.withValues(alpha: c.a * (.82 + .18 * fill.clamp(0, 1))))) return;
  // the mark in a 32 grid → 24: scale .75, nudged to centre
  canvas.save();
  canvas.translate(-.4, -.4);
  final bars = urjaBars(.78);
  for (final b in bars) {
    if (fill > 0) canvas.drawPath(b, solid);
    if (fill < 1) {
      final s = Paint()
        ..color = stroke.color.withValues(alpha: stroke.color.a * (1 - fill * .999))
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.6
        ..strokeJoin = StrokeJoin.round;
      canvas.drawPath(b, s);
    }
  }
  canvas.restore();
}

void _live(Canvas canvas, Paint stroke, Paint solid, double fill, Color color, double scanline) {
  // antenna
  canvas.drawLine(const Offset(8, 2.5), const Offset(12, 6.5), stroke);
  canvas.drawLine(const Offset(16, 2.5), const Offset(12, 6.5), stroke);
  // body
  final body = RRect.fromRectAndRadius(const Rect.fromLTWH(3, 7, 18, 14), const Radius.circular(3.5));
  if (fill > 0) canvas.drawRRect(body, solid);
  canvas.drawRRect(body, stroke);
  // the faint scanline scrolling inside the glass while matches are on air
  if (scanline >= 0) {
    final y = 9.5 + scanline * 9;
    final glass = Rect.fromLTWH(5.5, 9.5, 13, 9);
    canvas.save();
    canvas.clipRect(glass);
    final cut = fill > .5;
    canvas.drawRect(Rect.fromLTWH(glass.left, y - .75, glass.width, 1.5),
        Paint()..color = (cut ? const Color(0xFF000000) : color).withValues(alpha: cut ? .35 : .45));
    canvas.restore();
  }
}

void _predict(Canvas canvas, Paint stroke, Paint solid, double fill) {
  const c = Offset(12, 12);
  const r = 9.0;
  if (fill > 0) {
    // two half-discs with a 2 px gap: the split
    final left = Path()
      ..moveTo(11, c.dy - r)
      ..arcToPoint(Offset(11, c.dy + r), radius: const Radius.circular(r), clockwise: false)
      ..close();
    final right = Path()
      ..moveTo(13, c.dy - r)
      ..arcToPoint(Offset(13, c.dy + r), radius: const Radius.circular(r))
      ..close();
    canvas.drawPath(left, solid);
    canvas.drawPath(right, solid);
  }
  final o = Paint()
    ..color = stroke.color.withValues(alpha: stroke.color.a * (1 - fill * .999))
    ..style = PaintingStyle.stroke
    ..strokeWidth = 2
    ..strokeCap = StrokeCap.round;
  canvas.drawCircle(c, r, o);
  canvas.drawLine(Offset(12, c.dy - r), Offset(12, c.dy + r), o);
}

void _profile(Canvas canvas, Paint stroke, Paint solid, double fill, Color cut) {
  // a ticket stub: notches on both sides, a perforation
  final outer = Path()..addRRect(RRect.fromRectAndRadius(const Rect.fromLTWH(2.5, 6, 19, 12), const Radius.circular(2.5)));
  final notches = Path()
    ..addOval(Rect.fromCircle(center: const Offset(2.5, 12), radius: 2.6))
    ..addOval(Rect.fromCircle(center: const Offset(21.5, 12), radius: 2.6));
  final shape = Path.combine(PathOperation.difference, outer, notches);
  if (fill > 0) canvas.drawPath(shape, solid);
  final o = Paint()
    ..color = stroke.color
    ..style = PaintingStyle.stroke
    ..strokeWidth = 2
    ..strokeJoin = StrokeJoin.round;
  canvas.drawPath(shape, o);
  // perforation (cut out when filled)
  final perf = Paint()
    ..color = fill > .5 ? cut : stroke.color
    ..strokeWidth = 1.6
    ..strokeCap = StrokeCap.round;
  for (var y = 9.0; y <= 15.5; y += 3.2) {
    canvas.drawLine(Offset(15, y), Offset(15, y + 1.2), perf);
  }
}
