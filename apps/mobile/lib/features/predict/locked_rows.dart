// Predict's lower rows (APP_DESIGN.md §6.5):
//   LockedRow (72): the teams, "Your call: Raiders by 2", the live score, and "leading" (indigo) / "trailing" (muted) /
//     "level" / "Awaiting kick-off".
//   ResultRow (72): the final score, the pick, and "+25" (gold scoreS) or "No points" (muted).
//   JustScoredCard: a newly scored pick. The gold "+N" lands on `pop` (scale 1.4 → 1, −8°), heavyImpact, and one gold
//     sweep runs along the card edge. Plays once (Predict decides when).
// Rose appears only on live scores (the 3 px live bar).
import 'dart:math' as math;
import 'dart:ui' as ui;
import 'package:material_ui/material_ui.dart';
import '../../app/routes.dart';
import '../../core/format.dart';
import '../../core/haptics.dart';
import '../../core/motion.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../data/models.dart';
import '../../data/store.dart';
import '../../ui/countdown.dart';
import '../../ui/pressable.dart';
import '../../ui/scorebug.dart';
import 'faceoff_card.dart';

/// How a locked pick stands right now.
enum Standing { leading, trailing, level, awaiting, awaitingResult }

Standing standingOf(FixtureLive l, Side pick) {
  if (l.status == FxStatus.finished) return Standing.awaitingResult;
  if (l.status != FxStatus.live) return Standing.awaiting;
  if (l.homeScore == l.awayScore) return Standing.level;
  final leader = l.homeScore > l.awayScore ? Side.home : Side.away;
  return leader == pick ? Standing.leading : Standing.trailing;
}

(String, Color) standingWords(Standing s) => switch (s) {
      Standing.leading => ('leading', C.indigo),
      Standing.trailing => ('trailing', C.muted),
      Standing.level => ('level', C.muted),
      Standing.awaiting => ('Awaiting kick-off', C.muted),
      Standing.awaitingResult => ('Awaiting result', C.muted),
    };

class LockedRow extends StatelessWidget {
  const LockedRow({super.key, required this.prediction});
  final Prediction prediction;

  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    final p = prediction;
    return ValueListenableBuilder<FixtureLive>(
      valueListenable: store.live(p.fixtureId),
      builder: (context, l, _) {
        final f = store.fixture(p.fixtureId);
        if (f == null) return const SizedBox.shrink();
        final standing = standingOf(l, p.winner);
        final (word, color) = standingWords(standing);
        final call = callLabel(f, p.winner, p.margin);
        final live = l.isLive;
        return _Row(
          onTap: () => Routes.openMatch(f.id, channel: _channel(store, f.id)),
          semanticLabel: '${f.title}. Your call: $call. ${live ? 'Live, ${l.homeScore} to ${l.awayScore}, ' : ''}$word',
          liveBar: live,
          title: FixedText(f.title, style: T.displayS, maxLines: 1, overflow: TextOverflow.ellipsis),
          meta: Text.rich(
            TextSpan(children: [
              TextSpan(text: 'Your call: $call', style: T.bodyS.copyWith(color: C.muted)),
              TextSpan(text: ' · ', style: T.bodyS.copyWith(color: C.muted)),
              TextSpan(text: word, style: T.bodyS.copyWith(color: color)),
            ]),
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
          ),
          trailing: live || l.status == FxStatus.finished
              ? LiveScore(fixtureId: f.id, style: T.scoreS, gap: 5)
              : EverySecond(builder: (context, now) => Text(Fmt.time(f.startsAt), style: T.mono.copyWith(color: C.muted))),
        );
      },
    );
  }
}

List<String>? _channel(AppStore store, String id) {
  final live = [for (final f in store.liveFixtures) f.id];
  return live.contains(id) && live.length > 1 ? live : null;
}

class ResultRow extends StatelessWidget {
  const ResultRow({super.key, required this.prediction});
  final Prediction prediction;

  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    final p = prediction;
    final f = store.fixture(p.fixtureId);
    if (f == null) return const SizedBox.shrink();
    final call = callLabel(f, p.winner, p.margin);
    final cancelled = f.isCancelled;
    final won = p.earned > 0;
    final score = '${f.homeScore}–${f.awayScore}';
    return _Row(
      onTap: () => Routes.openMatch(f.id),
      semanticLabel: '${f.title}. ${cancelled ? 'Cancelled' : 'Final $score'}. Your call: $call. ${won ? '${p.earned} points' : 'No points'}',
      title: _resultTitle(f),
      meta: Text(cancelled ? 'Cancelled · Your call: $call' : '$score · Your call: $call',
          style: T.bodyS.copyWith(color: C.muted), maxLines: 1, overflow: TextOverflow.ellipsis),
      trailing: won
          ? FixedText(Fmt.signed(p.earned), style: T.scoreS.copyWith(color: C.gold))
          : Text(cancelled ? 'No result' : 'No points', style: T.bodyS.copyWith(color: C.muted)),
    );
  }
}

/// "Strikers vs Royals" with the winner in paper and the loser muted.
Widget _resultTitle(Fixture f) {
  final style = T.displayS;
  if (f.isCancelled) {
    return FixedText(f.title, style: style.copyWith(color: C.muted, decoration: TextDecoration.lineThrough, decorationColor: C.muted),
        maxLines: 1, overflow: TextOverflow.ellipsis);
  }
  final lead = f.leader;
  Color c(Side s) => lead == null || lead == s ? C.paper : C.muted;
  return Text.rich(
    TextSpan(children: [
      TextSpan(text: f.home, style: style.copyWith(color: c(Side.home))),
      TextSpan(text: ' vs ', style: style.copyWith(color: C.muted)),
      TextSpan(text: f.away, style: style.copyWith(color: c(Side.away))),
    ]),
    maxLines: 1,
    overflow: TextOverflow.ellipsis,
    textScaler: TextScaler.noScaling,
  );
}

class _Row extends StatelessWidget {
  const _Row({required this.onTap, required this.semanticLabel, required this.title, required this.meta, required this.trailing,
      this.liveBar = false});
  final VoidCallback onTap;
  final String semanticLabel;
  final Widget title, meta, trailing;
  final bool liveBar;

  @override
  Widget build(BuildContext context) => Pressable(
        onTap: onTap,
        scale: .985,
        semanticLabel: semanticLabel,
        excludeSemantics: true,
        child: SizedBox(
          height: 72,
          child: Stack(children: [
            // inset in the gutter 5 px off the text, like FixtureRow's live bar (never on the screen edge)
            if (liveBar)
              const Positioned(
                left: Sp.gutter - 8,
                top: 18,
                bottom: 18,
                width: 3,
                child: DecoratedBox(decoration: BoxDecoration(color: C.rose, borderRadius: BorderRadius.all(Radius.circular(1.5)))),
              ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: Sp.gutter),
              child: Row(children: [
                Expanded(
                  child: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.start, children: [
                    title,
                    const SizedBox(height: 4),
                    meta,
                  ]),
                ),
                const SizedBox(width: 12),
                trailing,
              ]),
            ),
          ]),
        ),
      );
}

// ------------------------------------------------------------------------------------------------- just scored + stamp
/// A newly scored pick, with the "+N" stamp. [play] starts the stamp (once); [onLanded] fires as it lands.
class JustScoredCard extends StatefulWidget {
  const JustScoredCard({super.key, required this.prediction, required this.play, this.onLanded});
  final Prediction prediction;
  final bool play;
  final VoidCallback? onLanded;
  @override
  State<JustScoredCard> createState() => _JustScoredCardState();
}

class _JustScoredCardState extends State<JustScoredCard> with TickerProviderStateMixin {
  late final _stamp = AnimationController.unbounded(vsync: this, value: 0);
  late final _sweep = AnimationController(vsync: this, duration: const Duration(milliseconds: 1500));
  bool _started = false, _landed = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _maybePlay();
  }

  @override
  void didUpdateWidget(JustScoredCard old) {
    super.didUpdateWidget(old);
    _maybePlay();
  }

  void _maybePlay() {
    if (!widget.play || _started) return;
    // nothing to see yet (the fixtures haven't arrived): wait, so the stamp never lands unseen
    if (AppScope.of(context).fixture(widget.prediction.fixtureId) == null) return;
    _started = true;
    final reduced = Motion.reducedOf(context);
    if (reduced) {
      _stamp.animateTo(1, duration: Dur.reducedFade);
      _land();
      return;
    }
    _stamp.animateWith(Spring.pop.sim(0, 1));
    // it "lands" when the spring first reaches rest scale (≈110 ms on `pop`)
    Future.delayed(const Duration(milliseconds: 110), _land);
  }

  void _land() {
    if (_landed || !mounted) return;
    _landed = true;
    if (widget.prediction.earned > 0) Haptics.heavy();
    if (!Motion.reducedOf(context) && widget.prediction.earned > 0) _sweep.forward(from: 0);
    widget.onLanded?.call();
  }

  @override
  void dispose() {
    _stamp.dispose();
    _sweep.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    final p = widget.prediction;
    final f = store.fixture(p.fixtureId);
    if (f == null) return const SizedBox.shrink();
    final won = p.earned > 0;
    final call = callLabel(f, p.winner, p.margin);
    final what = p.earnedWhat;
    return Pressable(
      onTap: () => Routes.openMatch(f.id),
      scale: .985,
      semanticLabel: '${f.title}, final ${f.homeScore} to ${f.awayScore}. Your call: $call. ${won ? 'Plus ${p.earned} points, $what' : 'No points this time'}',
      excludeSemantics: true,
      child: CustomPaint(
        foregroundPainter: _SweepPainter(_sweep),
        child: Container(
          height: 104,
          padding: const EdgeInsets.fromLTRB(16, 0, 12, 0),
          decoration: const ShapeDecoration(color: C.ink2, shape: R.cardShape),
          child: Row(children: [
            Expanded(
              child: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.start, children: [
                _resultTitle(f),
                const SizedBox(height: 6),
                Text('Your call: $call', style: T.bodyS.copyWith(color: C.muted), maxLines: 1, overflow: TextOverflow.ellipsis),
                const SizedBox(height: 2),
                Text.rich(
                  TextSpan(children: [
                    TextSpan(text: 'Final ${f.homeScore}–${f.awayScore} · ', style: T.bodyS.copyWith(color: C.muted)),
                    TextSpan(text: won ? (what.isEmpty ? 'points earned' : what) : 'no points this time', style: T.bodyS.copyWith(color: won ? C.gold : C.muted)),
                  ]),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
              ]),
            ),
            const SizedBox(width: 8),
            SizedBox(
              width: 84,
              child: Center(
                child: AnimatedBuilder(
                  animation: _stamp,
                  builder: (context, child) {
                    final t = _stamp.value;
                    if (t <= 0) return const SizedBox.shrink();
                    // scale 1.4 → 1 with the pop overshoot, settling at −8° like a hand stamp; the ink lands fast (first 40%)
                    final scale = 1.4 - .4 * t;
                    final turn = (-8 - 8 * (1 - t)) * math.pi / 180;
                    return Opacity(
                      opacity: (t / .4).clamp(0.0, 1.0),
                      child: Transform.rotate(angle: turn, child: Transform.scale(scale: scale, child: child)),
                    );
                  },
                  child: _StampFace(text: won ? Fmt.signed(p.earned) : '0', won: won),
                ),
              ),
            ),
          ]),
        ),
      ),
    );
  }
}

/// The stamp: gold Archivo in a gold ring, like an inked rubber stamp.
class _StampFace extends StatelessWidget {
  const _StampFace({required this.text, required this.won});
  final String text;
  final bool won;
  @override
  Widget build(BuildContext context) {
    final color = won ? C.gold : C.muted;
    return Container(
      padding: const EdgeInsets.fromLTRB(10, 6, 10, 6),
      decoration: ShapeDecoration(
        shape: RoundedSuperellipseBorder(borderRadius: BorderRadius.circular(12), side: BorderSide(color: color.withValues(alpha: .7), width: 2)),
      ),
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        FixedText(text, style: T.scoreM.copyWith(color: color)),
        FixedText('pts', style: T.captionStrong.copyWith(color: color, height: 1)),
      ]),
    );
  }
}

/// One gold highlight running once around the card's edge.
class _SweepPainter extends CustomPainter {
  _SweepPainter(this.t) : super(repaint: t);
  final Animation<double> t;
  static final _starts = <Size, double>{};

  @override
  void paint(Canvas canvas, Size size) {
    final v = t.value;
    if (v <= 0 || v >= 1) return;
    final path = R.cardShape.getOuterPath(Offset.zero & size).shift(Offset.zero);
    final metrics = path.computeMetrics().toList();
    if (metrics.isEmpty) return;
    final m = metrics.first;
    final len = m.length;
    // the head starts at the stamp (top right) and runs once around; the tail trails 30% behind and fades in the end
    final start = _starts.putIfAbsent(size, () => _startOffset(m, size));
    final travel = Ease.standard.transform(v) * len;
    final head = start + travel;
    final tail = start + math.max(0.0, travel - len * .3);
    final fade = v > .75 ? (1 - v) / .25 : 1.0;
    Path seg(double a, double b) {
      final p = Path();
      if (b <= len) return m.extractPath(a, b);
      if (a < len) p.addPath(m.extractPath(a, len), Offset.zero);
      p.addPath(m.extractPath(math.max(0, a - len), b - len), Offset.zero);
      return p;
    }

    final path2 = seg(tail, head);
    final glow = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 6
      ..strokeCap = StrokeCap.round
      ..color = C.gold.withValues(alpha: .16 * fade)
      ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 3);
    final line = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2
      ..strokeCap = StrokeCap.round
      ..color = C.gold.withValues(alpha: .95 * fade);
    canvas.drawPath(path2, glow);
    canvas.drawPath(path2, line);
  }

  /// The distance along [m] closest to the card's top-right corner (where the stamp sits).
  double _startOffset(ui.PathMetric m, Size size) {
    final target = Offset(size.width - 40, 0);
    var best = 0.0, bestD = double.infinity;
    for (var d = 0.0; d < m.length; d += 6) {
      final p = m.getTangentForOffset(d)?.position;
      if (p == null) continue;
      final dist = (p - target).distanceSquared;
      if (dist < bestD) {
        bestD = dist;
        best = d;
      }
    }
    return best;
  }

  @override
  bool shouldRepaint(_SweepPainter old) => false;
}
