// Live scores: [SideScore] (one side's rolling number with the 600 ms side-colour flash), [LiveScore] (home – away) and
// [Scorebug] (the broadcast-style ink panel used on the On Air card). All listen to `store.live(id)` only.
import 'package:material_ui/material_ui.dart';
import '../core/tokens.dart';
import '../core/type.dart';
import '../data/models.dart';
import '../data/store.dart';
import 'odometer.dart';

/// One side's score: rolls on change and flashes a 3 px bar in the side's colour (home clay, away blue) for 600 ms.
class SideScore extends StatefulWidget {
  const SideScore({super.key, required this.fixtureId, required this.side, TextStyle? style, this.color, this.flash = true}) : _style = style;
  final String fixtureId;
  final Side side;
  final TextStyle? _style;
  TextStyle get style => _style ?? T.scoreM;
  final Color? color;
  final bool flash;
  @override
  State<SideScore> createState() => _SideScoreState();
}

class _SideScoreState extends State<SideScore> with SingleTickerProviderStateMixin {
  late final _flash = AnimationController(vsync: this, duration: const Duration(milliseconds: 600), value: 1);
  int? _last;

  @override
  void dispose() {
    _flash.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    return ValueListenableBuilder<FixtureLive>(
      valueListenable: store.live(widget.fixtureId),
      builder: (context, l, _) {
        final v = l.score(widget.side);
        if (_last != null && v != _last && widget.flash) _flash.forward(from: 0);
        _last = v;
        final barColor = widget.side == Side.home ? C.home : C.away;
        return Stack(clipBehavior: Clip.none, children: [
          Odometer(v, style: widget.style.copyWith(color: widget.color ?? widget.style.color)),
          if (widget.flash)
            Positioned(
              left: 0,
              right: 0,
              bottom: -6,
              child: FadeTransition(
                opacity: ReverseAnimation(CurvedAnimation(parent: _flash, curve: Curves.easeIn)),
                child: Container(height: 3, color: barColor),
              ),
            ),
        ]);
      },
    );
  }
}

/// "21 – 18" with rolling digits. [separator] sits between the two scores.
class LiveScore extends StatelessWidget {
  const LiveScore({super.key, required this.fixtureId, TextStyle? style, this.separator = '–', this.gap = 10, this.dimLoser = false}) : _style = style;
  final String fixtureId;
  final TextStyle? _style;
  TextStyle get style => _style ?? T.scoreM;
  final String separator;
  final double gap;
  /// Final results: the losing score in muted.
  final bool dimLoser;

  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    return ValueListenableBuilder<FixtureLive>(
      valueListenable: store.live(fixtureId),
      builder: (context, l, _) {
        Color? c(Side s) => dimLoser && l.status == FxStatus.finished && l.homeScore != l.awayScore && l.score(s) < l.score(s.other) ? C.muted : null;
        return Semantics(
          label: '${l.homeScore} to ${l.awayScore}',
          excludeSemantics: true,
          child: Row(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.center, children: [
            SideScore(fixtureId: fixtureId, side: Side.home, style: style, color: c(Side.home)),
            Padding(
              padding: EdgeInsets.symmetric(horizontal: gap),
              child: Text(separator, style: style.copyWith(color: C.muted, fontSize: style.fontSize! * .6), textScaler: TextScaler.noScaling),
            ),
            SideScore(fixtureId: fixtureId, side: Side.away, style: style, color: c(Side.away)),
          ]),
        );
      },
    );
  }
}

enum ScorebugSize { m, s }

/// The broadcast scorebug: an ink panel at 82% with home, score, score, away. Names in Barlow, scores in Archivo.
class Scorebug extends StatelessWidget {
  const Scorebug(this.fixtureId, {super.key, this.size = ScorebugSize.m, this.heroTag});
  final String fixtureId;
  final ScorebugSize size;
  /// Wrap the score in a Hero (e.g. `'fx-score-' + id`) for the Match open transition.
  final Object? heroTag;

  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    final f = store.fixture(fixtureId);
    if (f == null) return const SizedBox.shrink();
    final m = size == ScorebugSize.m;
    final nameStyle = (m ? T.displayS : T.title).copyWith(height: 1);
    final scoreStyle = m ? T.scoreM : T.scoreS;
    Widget score = LiveScore(fixtureId: fixtureId, style: scoreStyle, gap: m ? 8 : 6);
    if (heroTag != null) score = Hero(tag: heroTag!, child: Material(type: MaterialType.transparency, child: score));
    return Container(
      padding: EdgeInsets.symmetric(horizontal: m ? 14 : 10, vertical: m ? 10 : 8),
      decoration: ShapeDecoration(color: C.ink.withValues(alpha: .82), shape: R.shape(m ? 14 : 12)),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        Flexible(child: FixedText(f.home ?? '', style: nameStyle, maxLines: 1, overflow: TextOverflow.ellipsis)),
        SizedBox(width: m ? 12 : 8),
        score,
        SizedBox(width: m ? 12 : 8),
        Flexible(child: FixedText(f.away ?? '', style: nameStyle, maxLines: 1, overflow: TextOverflow.ellipsis)),
      ]),
    );
  }
}

/// Hero shuttle for the score (`fx-score-<id>`): crossfades the two scores under a uniform scale, so digits never stretch.
Widget scoreHeroShuttle(BuildContext flight, Animation<double> animation, HeroFlightDirection direction, BuildContext from, BuildContext to) {
  final fromHero = from.widget as Hero, toHero = to.widget as Hero;
  final fromSize = (from.findRenderObject() as RenderBox?)?.size ?? Size.zero;
  final toSize = (to.findRenderObject() as RenderBox?)?.size ?? Size.zero;
  // push: animation 0 → 1 (from fades out); pop: 1 → 0 with from = the page being popped
  final push = direction == HeroFlightDirection.push;
  return AnimatedBuilder(
    animation: animation,
    builder: (context, _) {
      final t = push ? animation.value : 1 - animation.value;
      Widget layer(Hero h, Size s, double o) => Opacity(
            opacity: o.clamp(0.0, 1.0),
            child: FittedBox(fit: BoxFit.contain, child: SizedBox.fromSize(size: s, child: h.child)),
          );
      return Material(
        type: MaterialType.transparency,
        child: Stack(alignment: Alignment.center, fit: StackFit.expand, children: [
          layer(fromHero, fromSize, 1 - t * 1.6),
          layer(toHero, toSize, t * 1.6 - .6),
        ]),
      );
    },
  );
}
