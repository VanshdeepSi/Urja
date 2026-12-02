// Era stamps (APP_DESIGN.md §3 "Stamp received", §6.6): the rubber-stamp mark inked on the pass, its dashed empty slot,
// and the stamp moment. Ink bleeds out under a radial mask (120 ms), the pass dips 6 px on `pop`, 5 flecks burst and a
// heavy haptic lands on contact. Unseen stamps play one at a time, 700 ms apart. Reduced motion: a 150 ms fade (the
// haptic stays).
//
//   final player = StampPlayer(vsync: this, onContact: (era) => dip());
//   StampRow(stamps: me.stamps, player: player)        // held eras stay blank until the player inks them
//   await player.play([Era.virasat], reduced: Motion.reducedOf(context));
import 'dart:async';
import 'dart:math' as math;
import 'package:material_ui/material_ui.dart';
import '../../core/haptics.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../ui/urja_mark.dart';
import '../../ui/brand.dart';

/// Tilts of the inked stamps, AADI → VIJAY (degrees).
const stampTilts = [-9.0, 6.0, -4.0, 11.0];

/// Plays stamp moments, one era at a time. Eras passed to [hold] (or [play]) stay blank until their moment inks them.
class StampPlayer extends ChangeNotifier {
  StampPlayer({required TickerProvider vsync, this.onContact}) {
    _c = AnimationController(vsync: vsync, duration: moment)..addListener(_tick);
  }

  /// One moment; the next starts when this one ends (700 ms apart).
  static const moment = Duration(milliseconds: 700);
  /// Where in the moment the stamp meets the paper (the drop takes the first 140 ms).
  static const contactAt = .2;

  late final AnimationController _c;
  /// Called when a stamp meets the paper (dip the pass here). The heavy haptic is played by the player.
  void Function(Era era)? onContact;
  final Set<Era> _held = {};
  Era? _playing;
  bool _contacted = false, _reduced = false, _disposed = false;

  Era? get playing => _playing;
  /// 0..1 through the current moment.
  double get t => _c.value;
  bool get reduced => _reduced;
  bool get busy => _playing != null;

  /// Whether [era] is held blank (waiting for its moment).
  bool isHeld(Era era) => _held.contains(era) && _playing != era;

  /// Keeps these eras blank until [play] inks them (call before the first frame that shows them).
  void hold(Iterable<Era> eras) {
    if (_held.containsAll(eras)) return;
    _held.addAll(eras);
    notifyListeners();
  }

  /// Holds exactly [eras] (others are released, e.g. once they were seen elsewhere). Ignored mid-play.
  void holdOnly(Iterable<Era> eras) {
    if (busy) return;
    final next = {...eras};
    if (next.length == _held.length && _held.containsAll(next)) return;
    _held
      ..clear()
      ..addAll(next);
    notifyListeners();
  }

  void _tick() {
    if (!_contacted && _playing != null && (_reduced || _c.value >= contactAt)) {
      _contacted = true;
      Haptics.heavy();
      onContact?.call(_playing!);
    }
    notifyListeners();
  }

  /// Plays [eras] in order (era order), 700 ms apart. Completes when the last moment ends (or the player is disposed).
  Future<void> play(Iterable<Era> eras, {required bool reduced}) async {
    final queue = [...eras]..sort((a, b) => a.index.compareTo(b.index));
    if (queue.isEmpty) return;
    _held.addAll(queue);
    _reduced = reduced;
    for (final era in queue) {
      if (_disposed) return;
      _playing = era;
      _contacted = false;
      _held.remove(era);
      try {
        if (reduced) {
          _c.duration = const Duration(milliseconds: 150);
          await _c.forward(from: 0).orCancel;
          _c.duration = moment;
        } else {
          await _c.forward(from: 0).orCancel;
        }
      } on TickerCanceled {
        return;
      }
    }
    _playing = null;
    if (!_disposed) notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    _c.dispose();
    super.dispose();
  }
}

/// Four stamp slots with their era labels. [stamps] are the collected eras; [player] holds and inks unseen ones.
class StampRow extends StatelessWidget {
  const StampRow({super.key, required this.stamps, this.player, this.size = 52, this.gap, this.labelColor, this.blank = false});
  final List<Era> stamps;
  final StampPlayer? player;
  final double size;
  /// Fixed gap between slots (default: spread across the width).
  final double? gap;
  final Color? labelColor;
  /// A blank pass (signed out): dashed slots only.
  final bool blank;

  @override
  Widget build(BuildContext context) {
    final p = player;
    Widget row() => Row(
          mainAxisAlignment: gap == null ? MainAxisAlignment.spaceBetween : MainAxisAlignment.start,
          children: [
            for (final e in Era.values) ...[
              if (gap != null && e.index > 0) SizedBox(width: gap),
              _slot(e),
            ],
          ],
        );
    return p == null ? row() : ListenableBuilder(listenable: p, builder: (context, _) => row());
  }

  Widget _slot(Era e) {
    final p = player;
    final collected = !blank && stamps.contains(e);
    double ink = collected ? 1 : 0;
    double moment = -1;
    var reduced = false;
    if (collected && p != null) {
      if (p.isHeld(e)) ink = 0;
      if (p.playing == e) {
        moment = p.t;
        reduced = p.reduced;
      }
    }
    final color = labelColor ?? C.printInk.withValues(alpha: .72);
    return SizedBox(
      width: math.max(size, 56),
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        SizedBox.square(
          dimension: size,
          child: CustomPaint(painter: StampPainter(era: e, ink: ink, moment: moment, reduced: reduced)),
        ),
        const SizedBox(height: 6),
        FixedText(e.label, style: T.dm(12, weight: 600, color: color, height: 1).copyWith(letterSpacing: .6), maxLines: 1),
      ]),
    );
  }
}

/// Paints one slot: the dashed ring, and (when inked) the era's rubber stamp. [moment] (0..1, −1 = none) animates the
/// drop, the radial ink bleed and the flecks.
class StampPainter extends CustomPainter {
  StampPainter({required this.era, required this.ink, this.moment = -1, this.reduced = false, this.dashColor}) : super(repaint: Brand.ready);
  final Era era;
  /// 1 = inked, 0 = an empty dashed slot.
  final double ink;
  final double moment;
  final bool reduced;
  final Color? dashColor;

  static const _contact = StampPlayer.contactAt;

  @override
  void paint(Canvas canvas, Size size) {
    final c = size.center(Offset.zero);
    final r = size.shortestSide / 2;
    final playing = moment >= 0;

    // the empty slot (fades under the ink)
    final slotAlpha = playing ? (1 - (moment - _contact).clamp(0.0, .2) / .2) : 1 - ink;
    final dash = dashColor ?? C.printInk.withValues(alpha: .3);
    if (slotAlpha > 0) _dashedRing(canvas, c, r - 1, dash.withValues(alpha: dash.a * slotAlpha));

    if (!playing) {
      if (ink > 0) _stamp(canvas, c, r, bleed: 1, alpha: ink);
      return;
    }
    if (reduced) {
      _stamp(canvas, c, r, bleed: 1, alpha: moment);
      return;
    }
    final t = moment;
    if (t < _contact) {
      // the drop: a ghost of the stamp comes down onto the paper
      final k = Curves.easeIn.transform(t / _contact);
      final s = 1.45 - .45 * k;
      canvas.save();
      canvas.translate(c.dx, c.dy);
      canvas.scale(s);
      canvas.translate(-c.dx, -c.dy);
      final p = Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2.4
        ..color = era.color.withValues(alpha: .38 * k);
      canvas.drawCircle(c, r - 3, p);
      canvas.restore();
      return;
    }
    // contact: ink bleeds out from the centre (120 ms of the 700 ms moment)
    final bleed = Curves.easeOut.transform(((t - _contact) / (120 / 700)).clamp(0.0, 1.0));
    _stamp(canvas, c, r, bleed: bleed, alpha: 1);
    // five flecks burst outward and fade
    final f = ((t - _contact) / .55).clamp(0.0, 1.0);
    if (f < 1) {
      final rnd = math.Random(era.index * 7 + 3);
      final e = Curves.easeOutCubic.transform(f);
      for (var i = 0; i < 5; i++) {
        final a = (i / 5) * math.pi * 2 + rnd.nextDouble() * .9 - .2;
        final d = r * .92 + (12 + rnd.nextDouble() * 12) * e;
        final rad = (2.2 + rnd.nextDouble() * 1.4) * (1 - f * .55);
        canvas.drawCircle(c + Offset(math.cos(a), math.sin(a)) * d, rad, Paint()..color = era.color.withValues(alpha: (1 - f) * .95));
      }
    }
  }

  void _dashedRing(Canvas canvas, Offset c, double r, Color color) {
    final p = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.3
      ..strokeCap = StrokeCap.round
      ..color = color;
    const n = 18;
    const sweep = math.pi * 2 / n;
    for (var i = 0; i < n; i++) {
      canvas.drawArc(Rect.fromCircle(center: c, radius: r), i * sweep, sweep * .55, false, p);
    }
  }

  /// The rubber stamp: a heavy outer ring, a fine inner ring, the URJA bars and four ticks, with ink speckle and a
  /// radial [bleed] mask; multiplied into the paper.
  void _stamp(Canvas canvas, Offset c, double r, {required double bleed, required double alpha}) {
    if (alpha <= 0 || bleed <= 0) return;
    final rect = Rect.fromCircle(center: c, radius: r + 8);
    canvas.saveLayer(rect, Paint()..color = Color.fromRGBO(0, 0, 0, alpha.clamp(0, 1)));
    canvas.translate(c.dx, c.dy);
    canvas.rotate(stampTilts[era.index] * math.pi / 180);
    canvas.translate(-c.dx, -c.dy);
    final col = era.color;
    final stroke = Paint()
      ..style = PaintingStyle.stroke
      ..color = col;
    canvas.drawCircle(c, r - 2.4, stroke..strokeWidth = 3.2);
    canvas.drawCircle(c, r - 7.5, stroke..strokeWidth = 1.1);
    // four ticks between the rings' gap, like a rubber date-stamp
    for (var i = 0; i < 4; i++) {
      final a = math.pi / 4 + i * math.pi / 2;
      final dir = Offset(math.cos(a), math.sin(a));
      canvas.drawLine(c + dir * (r - 7.5), c + dir * (r - 4.4), stroke..strokeWidth = 1.4);
    }
    // the URJA logo, centred (the three bars until the image has loaded)
    final m = r * .95; // mark size
    if (!Brand.paintSilhouette(canvas, Offset(c.dx, c.dy - .5), r * 1.36, col)) {
      canvas.save();
      canvas.translate(c.dx - m / 2, c.dy - m / 2 - .5);
      for (final bar in urjaBars(m / 32)) {
        canvas.drawPath(bar, Paint()..color = col);
      }
      canvas.restore();
    }
    // ink speckle: tiny knock-outs where the rubber didn't take
    final rnd = math.Random(era.index * 31 + 11);
    final knock = Paint()..blendMode = BlendMode.dstOut;
    for (var i = 0; i < 46; i++) {
      final a = rnd.nextDouble() * math.pi * 2, d = math.sqrt(rnd.nextDouble()) * r;
      knock.color = Color.fromRGBO(0, 0, 0, .35 + rnd.nextDouble() * .6);
      canvas.drawCircle(c + Offset(math.cos(a), math.sin(a)) * d, .35 + rnd.nextDouble() * .9, knock);
    }
    // a lighter arc where the stamp was pressed unevenly
    canvas.drawCircle(
      c + Offset(r * .55, -r * .5),
      r * .55,
      Paint()
        ..blendMode = BlendMode.dstOut
        ..shader = RadialGradient(colors: const [Color(0x40000000), Color(0x00000000)]).createShader(Rect.fromCircle(center: c + Offset(r * .55, -r * .5), radius: r * .55)),
    );
    // the radial bleed mask
    if (bleed < 1) {
      final rr = math.max(1.0, (r + 6) * bleed);
      canvas.drawRect(
        rect,
        Paint()
          ..blendMode = BlendMode.dstIn
          ..shader = RadialGradient(colors: const [Color(0xFF000000), Color(0xFF000000), Color(0x00000000)], stops: const [0, .72, 1])
              .createShader(Rect.fromCircle(center: c, radius: rr)),
      );
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(StampPainter old) => old.ink != ink || old.moment != moment || old.era != era || old.reduced != reduced || old.dashColor != dashColor;
}

/// A short gold "+5" that pops (scale 1.4 → 1, −8°) and floats off; for a stamp landing live on the pass page.
class PointsPop extends StatelessWidget {
  const PointsPop({super.key, required this.t, required this.text});
  /// 0..1 through the pop.
  final double t;
  final String text;
  @override
  Widget build(BuildContext context) {
    if (t <= 0 || t >= 1) return const SizedBox.shrink();
    final inT = (t / .3).clamp(0.0, 1.0);
    final s = 1.4 - .4 * Curves.easeOutBack.transform(inT);
    final out = ((t - .7) / .3).clamp(0.0, 1.0);
    return Opacity(
      opacity: (inT * (1 - out)).clamp(0.0, 1.0),
      child: Transform.translate(
        offset: Offset(0, -10 * out),
        child: Transform.rotate(
          angle: -8 * math.pi / 180,
          child: Transform.scale(
            scale: s,
            // a gold capsule with ink text (gold text on print paper would be too faint)
            child: Container(
              padding: const EdgeInsets.fromLTRB(10, 5, 10, 4),
              decoration: ShapeDecoration(color: C.gold, shape: StadiumBorder()),
              child: FixedText(text, style: T.scoreS.copyWith(color: C.ink)),
            ),
          ),
        ),
      ),
    );
  }
}
