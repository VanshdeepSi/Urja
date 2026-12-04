// Playing surfaces for the face-off halves (APP_DESIGN.md §6.5). Every sport gets its own top-down field, drawn to its
// real proportions (stretched a little to fit the card) and mirrored about the halfway line so both halves read alike:
//   - football, cricket and hockey on turf (mowing stripes; cricket adds the pitch, hockey the shooting circles);
//   - kabaddi on a limed earth court (baulk, bonus and lobby lines);
//   - basketball on hardwood planks (painted keys, three-point arcs);
//   - volleyball, tennis, badminton and table tennis with their nets on the halfway line;
//   - chess on a board, athletics on tartan lanes with the finish as the halfway line, shooting with a target per half;
//   - an unknown sport falls back to plain ink2 with an indigo radial.
// Three layers: [SurfacePainter] (ground, texture, chalk markings, light) under the halves; [SurfaceInkPainter] (the same
// markings in ink, over a flooded half, so a picked side still reads as the field); [HalfwayPainter] (the line, net or
// finish) above the fills. Everything is deterministic (seeded) and repaints only when the sport changes.
import 'dart:math' as math;
import 'dart:ui' as ui;
import 'package:material_ui/material_ui.dart';
import '../../core/tokens.dart';

enum Surface {
  football, cricket, hockey, kabaddi, basketball, volleyball, tennis, badminton, tableTennis, chess, athletics, shooting, plain;

  /// Grass: the only place green may appear (APP_BRIEF.md).
  bool get isTurf => this == football || this == cricket || this == hockey;

  /// How far a team name stays from the card's outer edge: inside the court's own end line (see the `_M` insets
  /// below), never across it.
  double get nameInset => switch (this) {
        tableTennis => 30,
        volleyball => 28,
        badminton => 26,
        tennis => 24,
        kabaddi || hockey => 24,
        football || basketball => 22,
        _ => 16,
      };
}

Surface surfaceFor(String sportId) => switch (sportId) {
      'football' => Surface.football,
      'cricket' => Surface.cricket,
      'hockey' => Surface.hockey,
      'kabaddi' => Surface.kabaddi,
      'basketball' => Surface.basketball,
      'volleyball' => Surface.volleyball,
      'tennis' => Surface.tennis,
      'badminton' => Surface.badminton,
      'table-tennis' => Surface.tableTennis,
      'chess' => Surface.chess,
      'athletics' => Surface.athletics,
      'shooting' => Surface.shooting,
      _ => Surface.plain,
    };

/// Ground colours: dark and desaturated so paper names hold 5:1 or better on every one of them.
abstract final class _K {
  static const earth = Color(0xFF4A321F), earthOut = Color(0xFF3A2719);
  static const wood = [Color(0xFF4A3019), Color(0xFF51351E), Color(0xFF442B17)], woodJoint = Color(0xFF2C1C0F);
  static const vbCourt = Color(0xFF5A321B), vbFree = Color(0xFF1C2638);
  static const tnCourt = Color(0xFF22405F), tnRun = Color(0xFF1A2C42);
  static const bdMat = Color(0xFF2B2A4C), bdFloor = Color(0xFF1B1A2A);
  static const ttTop = Color(0xFF1D3358), ttEdge = Color(0xFF0F1A2E), ttFloor = Color(0xFF151313);
  static const chessLight = Color(0xFF3A2F25), chessDark = Color(0xFF201914), chessFrame = Color(0xFF15110E);
  static const tartan = Color(0xFF5E2D1F);
  static const range = Color(0xFF252321);
  static const pitch = Color(0xFF66573D);
  static const chalk = Color(0xFFE9E4D6);
}

/// Line weights for one layer: chalk on the ground, or ink over an indigo flood.
class _Pens {
  _Pens(Color c, {required double major, required double minor, required double fill, required this.tint})
      : major = Paint()
          ..color = c.withValues(alpha: major)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2,
        minor = Paint()
          ..color = c.withValues(alpha: minor)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1.5,
        fill = Paint()..color = c.withValues(alpha: fill);
  final Paint major, minor, fill, tint;

  static final chalk = _Pens(_K.chalk, major: .7, minor: .42, fill: .42, tint: Paint()..color = D.clay.withValues(alpha: .2));
  static final ink = _Pens(D.ink, major: .14, minor: .11, fill: .1, tint: Paint()..color = D.ink.withValues(alpha: .06));
  bool get isInk => identical(this, ink);
}

/// Maps metres to the card: [halfLen] from the halfway line to the end line, [width] across. `d` is metres right of the
/// halfway line; `m` is metres down from the near sideline.
class _M {
  _M(Size s, this.halfLen, double width, {double inX = 10, double inY = 10})
      : mid = s.width / 2,
        top = inY,
        sx = (s.width / 2 - inX) / halfLen,
        sy = (s.height - 2 * inY) / width;
  final double mid, top, sx, sy, halfLen;
  double x(double d) => mid + d * sx;
  double y(double m) => top + m * sy;
  Offset o(double d, double m) => Offset(x(d), y(m));
  Rect r(double d1, double m1, double d2, double m2) => Rect.fromPoints(o(d1, m1), o(d2, m2));
  Rect oval(double d, double m, double rad) => Rect.fromCenter(center: o(d, m), width: 2 * rad * sx, height: 2 * rad * sy);
}

_M _football(Size s) => _M(s, 52.5, 68);
_M _hockey(Size s) => _M(s, 45.7, 55, inX: 12);
_M _kabaddi(Size s) => _M(s, 6.5, 12, inX: 12, inY: 12);
_M _basketball(Size s) => _M(s, 14, 15);
_M _volleyball(Size s) => _M(s, 9, 9, inX: 18, inY: 20);
_M _tennis(Size s) => _M(s, 11.885, 10.97, inX: 14, inY: 18);
_M _badminton(Size s) => _M(s, 6.7, 6.1, inX: 16, inY: 20);
_M _tableTennis(Size s) => _M(s, 1.37, 1.525, inX: 20, inY: 26);

/// Draws [draw] for the right half, then again mirrored onto the left.
void _mirror(Canvas c, Size s, void Function() draw) {
  draw();
  c.save();
  c.translate(s.width, 0);
  c.scale(-1, 1);
  draw();
  c.restore();
}

void _line(Canvas c, Offset a, Offset b, Paint p) => c.drawLine(a, b, p);

void _dashed(Canvas c, Path path, Paint p, {double on = 6, double off = 6}) {
  for (final m in path.computeMetrics()) {
    for (var d = 0.0; d < m.length; d += on + off) {
      c.drawPath(m.extractPath(d, math.min(d + on, m.length)), p);
    }
  }
}

/// Seeded speckle: soil, tartan, astro and concrete grain without an image dependency.
void _grain(Canvas c, Rect r, int seed, {double density = .02, double light = .06, double dark = .14, double size = 1.2}) {
  final rnd = math.Random(seed);
  final n = (r.width * r.height * density).round();
  List<Offset> pts() => [for (var i = 0; i < n; i++) Offset(r.left + rnd.nextDouble() * r.width, r.top + rnd.nextDouble() * r.height)];
  Paint dot(Color color) => Paint()
    ..color = color
    ..strokeWidth = size
    ..strokeCap = StrokeCap.round;
  c.drawPoints(ui.PointMode.points, pts(), dot(D.paper.withValues(alpha: light)));
  c.drawPoints(ui.PointMode.points, pts(), dot(D.ink.withValues(alpha: dark)));
}

/// Floodlight from above and a vignette at the edges: the field sits in the card, and names stay legible.
void _light(Canvas c, Rect r) {
  c.drawRect(
      r,
      Paint()
        ..shader = ui.Gradient.linear(
            r.topCenter, r.bottomCenter, [D.paper.withValues(alpha: .05), D.paper.withValues(alpha: 0), D.ink.withValues(alpha: .22)], [0, .45, 1]));
  c.drawRect(r, Paint()..shader = RadialGradient(colors: [D.ink.withValues(alpha: 0), D.ink.withValues(alpha: .3)], radius: .9).createShader(r));
}

// ------------------------------------------------------------------------------------------------------------ ground
void _turfStripes(Canvas c, Size s, {Color color = C.turf2}) {
  final p = Paint()..color = color;
  final mid = s.width / 2;
  for (var i = 0; mid + i * 24 < s.width; i += 2) {
    c.drawRect(Rect.fromLTWH(mid + i * 24, 0, 24, s.height), p);
    c.drawRect(Rect.fromLTWH(mid - (i + 1) * 24, 0, 24, s.height), p);
  }
}

double _u(Size s) => s.height / 216;

/// Cricket: a pitch strip across the halfway line, 60% of the half each way.
Rect _pitch(Size s) => Rect.fromCenter(center: s.center(Offset.zero), width: s.width * .6, height: 30 * _u(s));

/// Chess: an 8×8 board centred in a dark frame.
({Rect board, double sq}) _board(Size s) {
  final sq = (s.height - 24 * _u(s)) / 8;
  return (board: Rect.fromCenter(center: s.center(Offset.zero), width: sq * 8, height: sq * 8), sq: sq);
}

/// Athletics: the inner kerb and eight lanes below it.
({double kerb, double lane}) _lanes(Size s) {
  final kerb = 14 * _u(s);
  return (kerb: kerb, lane: (s.height - kerb - 6 * _u(s)) / 8);
}

void _ground(Canvas c, Size s, Surface f) {
  final r = Offset.zero & s;
  switch (f) {
    case Surface.football || Surface.cricket:
      c.drawRect(r, Paint()..color = C.turf1);
      _turfStripes(c, s);
      if (f == Surface.cricket) {
        final p = _pitch(s);
        c.drawRect(p, Paint()..color = _K.pitch);
        _grain(c, p, 5, density: .08, light: .08, dark: .18);
      }
    case Surface.hockey:
      // astro: one even tone, a fine synthetic grain
      c.drawRect(r, Paint()..color = C.turf1);
      _grain(c, r, 3, density: .05, light: .035, dark: .12, size: 1);
    case Surface.kabaddi:
      c.drawRect(r, Paint()..color = _K.earthOut);
      final m = _kabaddi(s);
      c.drawRect(m.r(-6.5, 0, 6.5, 12).inflate(3), Paint()..color = _K.earth);
      _grain(c, r, 9, density: .045, light: .07, dark: .2, size: 1.4);
    case Surface.basketball:
      // hardwood: rows of planks along the court, staggered joints, three tones
      final rnd = math.Random(11);
      final ph = 9 * _u(s);
      final joint = Paint()..color = _K.woodJoint.withValues(alpha: .55);
      for (var y = 0.0; y < s.height; y += ph) {
        var x = -rnd.nextDouble() * 120;
        while (x < s.width) {
          final len = 70 + rnd.nextDouble() * 110;
          c.drawRect(Rect.fromLTWH(x, y, len, ph), Paint()..color = _K.wood[rnd.nextInt(3)]);
          c.drawRect(Rect.fromLTWH(x + len - .6, y, .6, ph), joint);
          x += len;
        }
        c.drawRect(Rect.fromLTWH(0, y, s.width, .6), joint);
      }
      _grain(c, r, 13, density: .012, light: .04, dark: .1, size: 1);
    case Surface.volleyball:
      c.drawRect(r, Paint()..color = _K.vbFree);
      c.drawRect(_volleyball(s).r(-9, 0, 9, 9), Paint()..color = _K.vbCourt);
    case Surface.tennis:
      c.drawRect(r, Paint()..color = _K.tnRun);
      c.drawRect(_tennis(s).r(-11.885, 0, 11.885, 10.97), Paint()..color = _K.tnCourt);
      _grain(c, r, 17, density: .03, light: .03, dark: .1, size: 1);
    case Surface.badminton:
      c.drawRect(r, Paint()..color = _K.bdFloor);
      c.drawRect(_badminton(s).r(-7.3, -.6, 7.3, 6.7), Paint()..color = _K.bdMat);
    case Surface.tableTennis:
      c.drawRect(r, Paint()..color = _K.ttFloor);
      final top = _tableTennis(s).r(-1.37, 0, 1.37, 1.525);
      c.drawRect(top.shift(Offset(0, 5 * _u(s))), Paint()..color = _K.ttEdge); // the table's thickness
      c.drawRect(top, Paint()..color = _K.ttTop);
      c.drawRect(top, Paint()..shader = ui.Gradient.linear(top.topCenter, top.bottomCenter, [D.paper.withValues(alpha: .07), D.paper.withValues(alpha: 0)]));
    case Surface.chess:
      c.drawRect(r, Paint()..color = _K.chessFrame);
      final (:board, :sq) = _board(s);
      for (var row = 0; row < 8; row++) {
        for (var col = 0; col < 8; col++) {
          c.drawRect(Rect.fromLTWH(board.left + col * sq, board.top + row * sq, sq, sq),
              Paint()..color = (row + col).isEven ? _K.chessLight : _K.chessDark);
        }
      }
    case Surface.athletics:
      c.drawRect(r, Paint()..color = _K.tartan);
      final (:kerb, lane: _) = _lanes(s);
      c.drawRect(Rect.fromLTWH(0, 0, s.width, kerb - 3), Paint()..color = C.turf1); // the infield
      _grain(c, Rect.fromLTWH(0, kerb, s.width, s.height - kerb), 21, density: .05, light: .05, dark: .16, size: 1.1);
    case Surface.shooting:
      c.drawRect(r, Paint()..color = _K.range);
      _grain(c, r, 23, density: .04, light: .04, dark: .14, size: 1.2);
    case Surface.plain:
      c.drawRect(r, Paint()..color = D.ink2);
      c.drawRect(r, Paint()..shader = RadialGradient(colors: [D.indigo.withValues(alpha: .10), D.indigo.withValues(alpha: 0)], radius: .75).createShader(r));
  }
}

// ---------------------------------------------------------------------------------------------------------- markings
void _markings(Canvas c, Size s, Surface f, _Pens p) {
  final mid = s.width / 2, cy = s.height / 2, u = _u(s);
  final ln = p.minor;
  switch (f) {
    case Surface.football:
      if (p.isInk) _turfStripes(c, s, color: D.ink.withValues(alpha: .07));
      final m = _football(s);
      _mirror(c, s, () {
        _line(c, m.o(52.5, 0), m.o(52.5, 68), ln);
        _line(c, m.o(0, 0), m.o(52.5, 0), ln);
        _line(c, m.o(0, 68), m.o(52.5, 68), ln);
        c.drawRect(m.r(36, 13.84, 52.5, 54.16), ln); // penalty area
        c.drawRect(m.r(47, 24.84, 52.5, 43.16), ln); // goal area
        c.drawRect(m.r(52.5, 30.34, 54.5, 37.66), ln); // the goal
        c.drawCircle(m.o(41.5, 34), 1.6, p.fill);
        c.save();
        c.clipRect(Rect.fromLTRB(0, 0, m.x(36), s.height));
        c.drawOval(m.oval(41.5, 34, 9.15), ln); // the D
        c.restore();
        c.drawArc(m.oval(52.5, 0, 1.2), math.pi / 2, math.pi / 2, false, ln);
        c.drawArc(m.oval(52.5, 68, 1.2), math.pi, math.pi / 2, false, ln);
      });
    case Surface.cricket:
      if (p.isInk) _turfStripes(c, s, color: D.ink.withValues(alpha: .07));
      final pitch = _pitch(s);
      if (p.isInk) c.drawRect(pitch, p.tint);
      // the boundary rope and the dashed 30-yard circle
      c.drawOval(Rect.fromLTRB(8, 6, s.width - 8, s.height - 6), ln);
      _dashed(c, Path()..addOval(Rect.fromCenter(center: Offset(mid, cy), width: s.width * .66, height: s.height * .8)), ln, on: 5, off: 7);
      final ph = pitch.height;
      final stump = Paint()..color = p.isInk ? p.fill.color : p.major.color;
      _mirror(c, s, () {
        final xb = pitch.right - 9 * u, xp = xb - 13 * u;
        _line(c, Offset(xb, cy - ph * .42), Offset(xb, cy + ph * .42), ln); // bowling crease
        _line(c, Offset(xp, pitch.top - 3), Offset(xp, pitch.bottom + 3), ln); // popping crease
        for (final dy in [-ph * .42, ph * .42]) {
          _line(c, Offset(xp, cy + dy), Offset(xb + 5 * u, cy + dy), ln); // return creases
        }
        for (final dy in [-4.0, 0.0, 4.0]) {
          c.drawCircle(Offset(xb, cy + dy * u), 1.3, stump); // stumps
        }
      });
    case Surface.hockey:
      final m = _hockey(s);
      _mirror(c, s, () {
        _line(c, m.o(45.7, 0), m.o(45.7, 55), ln);
        _line(c, m.o(0, 0), m.o(45.7, 0), ln);
        _line(c, m.o(0, 55), m.o(45.7, 55), ln);
        _line(c, m.o(22.9, 0), m.o(22.9, 55), ln); // 23 m line
        Path circle(double rad) => Path()
          ..moveTo(m.x(45.7), m.y(25.67 - rad))
          ..arcTo(m.oval(45.7, 25.67, rad), -math.pi / 2, -math.pi / 2, false)
          ..lineTo(m.x(45.7 - rad), m.y(29.33))
          ..arcTo(m.oval(45.7, 29.33, rad), math.pi, -math.pi / 2, false);
        c.drawPath(circle(14.63), ln); // shooting circle
        _dashed(c, circle(19.63), ln, on: 3, off: 5); // the 5 m dotted circle
        c.drawCircle(m.o(39.2, 27.5), 1.6, p.fill); // penalty spot
        c.drawRect(m.r(45.7, 25.67, 47, 29.33), ln); // the goal
      });
    case Surface.kabaddi:
      final m = _kabaddi(s);
      _mirror(c, s, () {
        _line(c, m.o(6.5, 0), m.o(6.5, 12), ln); // end line
        _line(c, m.o(0, 0), m.o(6.5, 0), ln); // outer sidelines
        _line(c, m.o(0, 12), m.o(6.5, 12), ln);
        _line(c, m.o(0, 1), m.o(6.5, 1), ln); // lobbies
        _line(c, m.o(0, 11), m.o(6.5, 11), ln);
        _line(c, m.o(3.75, 1), m.o(3.75, 11), ln); // baulk line
        _line(c, m.o(4.75, 1), m.o(4.75, 11), ln); // bonus line
      });
    case Surface.basketball:
      final m = _basketball(s);
      c.drawCircle(Offset(mid, cy), 33, p.tint); // painted centre circle (stroked by the halfway painter)
      _mirror(c, s, () {
        _line(c, m.o(14, 0), m.o(14, 15), ln);
        _line(c, m.o(0, 0), m.o(14, 0), ln);
        _line(c, m.o(0, 15), m.o(14, 15), ln);
        final key = m.r(8.2, 5.05, 14, 9.95);
        c.drawRect(key, p.tint);
        c.drawRect(key, ln);
        c.drawOval(m.oval(8.2, 7.5, 1.8), ln); // free-throw circle
        _line(c, m.o(12.8, 6.6), m.o(12.8, 8.4), ln); // backboard
        c.drawOval(m.oval(12.425, 7.5, .3), ln); // the ring
        // three-point line: corner straights, then the 6.75 m arc around the basket
        const th = 1.7822; // atan2(6.6, -1.416): where the arc meets the corner lines
        c.drawPath(
            Path()
              ..moveTo(m.x(14), m.y(.9))
              ..lineTo(m.x(11.01), m.y(.9))
              ..arcTo(m.oval(12.425, 7.5, 6.75), -th, -(2 * math.pi - 2 * th), false)
              ..lineTo(m.x(14), m.y(14.1)),
            ln);
      });
    case Surface.volleyball:
      final m = _volleyball(s);
      _mirror(c, s, () {
        _line(c, m.o(9, 0), m.o(9, 9), ln);
        _line(c, m.o(0, 0), m.o(9, 0), ln);
        _line(c, m.o(0, 9), m.o(9, 9), ln);
        _line(c, m.o(3, 0), m.o(3, 9), ln); // attack line
        for (var i = 0; i < 3; i++) {
          // its dashed extensions past the sidelines
          _line(c, m.o(3, -.35 - i * .55), m.o(3, -.55 - i * .55), ln);
          _line(c, m.o(3, 9.35 + i * .55), m.o(3, 9.55 + i * .55), ln);
        }
      });
    case Surface.tennis:
      final m = _tennis(s);
      _mirror(c, s, () {
        const l = 11.885;
        _line(c, m.o(l, 0), m.o(l, 10.97), ln); // baseline
        _line(c, m.o(0, 0), m.o(l, 0), ln); // doubles sidelines
        _line(c, m.o(0, 10.97), m.o(l, 10.97), ln);
        _line(c, m.o(0, 1.37), m.o(l, 1.37), ln); // singles sidelines
        _line(c, m.o(0, 9.6), m.o(l, 9.6), ln);
        _line(c, m.o(6.4, 1.37), m.o(6.4, 9.6), ln); // service line
        _line(c, m.o(0, 5.485), m.o(6.4, 5.485), ln); // centre service line
        _line(c, m.o(l - .35, 5.485), m.o(l, 5.485), ln); // centre mark
      });
    case Surface.badminton:
      final m = _badminton(s);
      _mirror(c, s, () {
        _line(c, m.o(6.7, 0), m.o(6.7, 6.1), ln);
        _line(c, m.o(0, 0), m.o(6.7, 0), ln);
        _line(c, m.o(0, 6.1), m.o(6.7, 6.1), ln);
        _line(c, m.o(0, .46), m.o(6.7, .46), ln); // singles sidelines
        _line(c, m.o(0, 5.64), m.o(6.7, 5.64), ln);
        _line(c, m.o(1.98, 0), m.o(1.98, 6.1), ln); // short service line
        _line(c, m.o(5.94, 0), m.o(5.94, 6.1), ln); // doubles long service line
        _line(c, m.o(1.98, 3.05), m.o(6.7, 3.05), ln); // centre line
      });
    case Surface.tableTennis:
      final m = _tableTennis(s);
      _mirror(c, s, () {
        final edge = p.major;
        _line(c, m.o(1.37, 0), m.o(1.37, 1.525), edge); // white edges
        _line(c, m.o(0, 0), m.o(1.37, 0), edge);
        _line(c, m.o(0, 1.525), m.o(1.37, 1.525), edge);
        _line(c, m.o(0, .7625), m.o(1.37, .7625), Paint()
          ..color = edge.color
          ..strokeWidth = 1); // centre line
      });
    case Surface.chess:
      final (:board, :sq) = _board(s);
      if (p.isInk) {
        for (var row = 0; row < 8; row++) {
          for (var col = 0; col < 8; col++) {
            if ((row + col).isOdd) c.drawRect(Rect.fromLTWH(board.left + col * sq, board.top + row * sq, sq, sq), p.fill);
          }
        }
      }
      c.drawRect(board.inflate(2), ln);
    case Surface.athletics:
      final (:kerb, :lane) = _lanes(s);
      _line(c, Offset(0, kerb - 1.5), Offset(s.width, kerb - 1.5), Paint()
        ..color = p.major.color
        ..strokeWidth = 3); // the kerb
      for (var i = 1; i <= 8; i++) {
        _line(c, Offset(0, kerb + i * lane), Offset(s.width, kerb + i * lane), ln);
      }
      if (!p.isInk) {
        for (var i = 0; i < 8; i++) {
          final tp = TextPainter(
              text: TextSpan(text: '${i + 1}', style: TextStyle(fontFamily: 'PlexMono', fontSize: 9 * u, color: _K.chalk.withValues(alpha: .45))),
              textDirection: TextDirection.ltr)
            ..layout();
          final y = kerb + i * lane + (lane - tp.height) / 2;
          tp.paint(c, Offset(mid + 6, y)); // lane numbers just past the finish, both ways
          tp.paint(c, Offset(mid - 6 - tp.width, y));
          tp.dispose();
        }
      }
    case Surface.shooting:
      _line(c, Offset(0, 12 * u), Offset(s.width, 12 * u), ln); // lane dividers
      _line(c, Offset(0, s.height - 12 * u), Offset(s.width, s.height - 12 * u), ln);
      _mirror(c, s, () {
        final centre = Offset(mid + mid * .5, cy);
        c.drawCircle(centre, 34 * u, p.isInk ? p.fill : (Paint()..color = D.ink.withValues(alpha: .4))); // the black
        final ring = Paint()
          ..color = p.isInk ? ln.color : _K.chalk.withValues(alpha: .2)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1;
        for (var i = 1; i <= 9; i++) {
          c.drawCircle(centre, i * 8.5 * u, ring);
        }
        c.drawCircle(centre, 2, p.fill);
      });
    case Surface.plain:
      break;
  }
}

// ---------------------------------------------------------------------------------------------------------- painters
bool _sameRects(List<Rect> a, List<Rect> b) {
  if (a.length != b.length) return false;
  for (var i = 0; i < a.length; i++) {
    if (a[i] != b[i]) return false;
  }
  return true;
}

/// Draws [draw] (a layer of markings) with a soft hole behind each rect in [clear]: a line reaches a name's edge and
/// fades, instead of running through its letters.
void _knockedOut(Canvas c, Rect bounds, List<Rect> clear, void Function() draw) {
  if (clear.isEmpty) return draw();
  c.saveLayer(bounds, Paint());
  draw();
  final hole = Paint()
    ..blendMode = BlendMode.dstOut
    ..color = const Color(0xFF000000)
    ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 7);
  for (final r in clear) {
    if (r.isEmpty) continue;
    c.drawRRect(RRect.fromRectAndRadius(r.inflate(7), const Radius.circular(12)), hole);
  }
  c.restore();
}

/// The ground, its texture and chalk markings, and the light, across both halves.
class SurfacePainter extends CustomPainter {
  SurfacePainter(this.surface, {this.clear = const []});
  final Surface surface;
  /// The names' ink boxes: the markings fade out behind them.
  final List<Rect> clear;

  @override
  void paint(Canvas canvas, Size size) {
    final r = Offset.zero & size;
    canvas.save();
    canvas.clipRect(r);
    _ground(canvas, size, surface);
    if (surface != Surface.plain) {
      _knockedOut(canvas, r, clear, () => _markings(canvas, size, surface, _Pens.chalk));
      _light(canvas, r);
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(SurfacePainter old) => old.surface != surface || !_sameRects(old.clear, clear);
}

/// The same markings in ink, for one half: laid over its indigo flood so the field still reads through it. [size] is
/// the half; [home] is the left one.
class SurfaceInkPainter extends CustomPainter {
  SurfaceInkPainter(this.surface, {required this.home, this.clear = const []});
  final Surface surface;
  final bool home;
  /// The names' ink boxes in whole-surface coordinates.
  final List<Rect> clear;

  @override
  void paint(Canvas canvas, Size size) {
    if (surface == Surface.plain) return;
    canvas.save();
    canvas.clipRect(Offset.zero & size);
    if (!home) canvas.translate(-size.width, 0);
    final full = Size(size.width * 2, size.height);
    _knockedOut(canvas, Offset.zero & full, clear, () => _markings(canvas, full, surface, _Pens.ink));
    canvas.restore();
  }

  @override
  bool shouldRepaint(SurfaceInkPainter old) => old.surface != surface || old.home != home || !_sameRects(old.clear, clear);
}

/// What sits on the halfway line, above the fills: a chalk line (with the centre circle for football and basketball),
/// a net between its posts, the finish line, or a `line` hairline.
class HalfwayPainter extends CustomPainter {
  HalfwayPainter(this.surface);
  final Surface surface;

  @override
  void paint(Canvas canvas, Size size) {
    final mid = size.width / 2, h = size.height;
    final chalk = Paint()
      ..color = C.chalk
      ..strokeWidth = 2
      ..style = PaintingStyle.stroke;
    void net(double top, double bottom) {
      canvas.drawLine(Offset(mid, top), Offset(mid, bottom), Paint()
        ..color = D.ink.withValues(alpha: .55)
        ..strokeWidth = 6); // the mesh, seen from above
      canvas.drawLine(Offset(mid, top), Offset(mid, bottom), chalk); // the tape
      for (final y in [top, bottom]) {
        canvas.drawCircle(Offset(mid, y), 3.5, Paint()..color = D.ink3);
        canvas.drawCircle(Offset(mid, y), 3.5, chalk..strokeWidth = 1.2);
      }
    }

    switch (surface) {
      case Surface.football || Surface.basketball:
        canvas.drawLine(Offset(mid, 0), Offset(mid, h), chalk);
        canvas.drawCircle(Offset(mid, h / 2), 33, chalk);
      case Surface.hockey || Surface.kabaddi:
        canvas.drawLine(Offset(mid, 0), Offset(mid, h), chalk);
      case Surface.athletics:
        final (:kerb, lane: _) = _lanes(size);
        canvas.drawLine(Offset(mid, kerb), Offset(mid, h), chalk..strokeWidth = 3);
      case Surface.volleyball:
        final m = _volleyball(size);
        net(m.y(-1), m.y(10));
      case Surface.tennis:
        final m = _tennis(size);
        net(m.y(-.914), m.y(11.884));
      case Surface.badminton:
        final m = _badminton(size);
        net(m.y(0), m.y(6.1));
      case Surface.tableTennis:
        final m = _tableTennis(size);
        net(m.y(-.1525), m.y(1.6775));
      case Surface.cricket || Surface.chess || Surface.shooting || Surface.plain:
        canvas.drawRect(Rect.fromLTWH(mid - .5, 0, 1, h), Paint()..color = D.line);
    }
  }

  @override
  bool shouldRepaint(HalfwayPainter old) => old.surface != surface;
}
