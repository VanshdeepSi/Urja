// LiveCard (358×128), APP_DESIGN.md §6.3: one live fixture at Live's "now" anchor, or the next fixture when nothing
// is on air. The card face (graded `-sm` photo, ink veil, words) is the `fx-photo-<id>` Hero and the score is the
// `fx-score-<id>` Hero, so tapping the card grows the photo into the Match frame and the score into the score block
// (the face crossfades into the frame photo in flight: [livePhotoShuttle]).
//   live:  rose 3 px top line · "Kabaddi · Group round" · Raiders  21 – 18  Bulls (displayS / scoreL) · "Indoor court · 32′"
//   next:  "Football · Semifinal" · Falcons vs Titans · "Main ground · Starts in 01:58:12"
// Listens to store.live(id) only: a poll that changes another fixture never rebuilds this card.
import 'dart:math' as math;
import 'package:material_ui/material_ui.dart';

import '../../app/routes.dart';
import '../../core/format.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../data/models.dart';
import '../../data/store.dart';
import '../../ui/countdown.dart';
import '../../ui/pressable.dart';
import '../../ui/scorebug.dart';
import '../../ui/sport_photo.dart';

class LiveCard extends StatelessWidget {
  const LiveCard(this.fixtureId, {super.key, this.channel, this.height = 128});
  final String fixtureId;

  /// Live fixture ids for the Match channel pager (two or more).
  final List<String>? channel;
  final double height;

  /// Called on every live-driven rebuild of a card (tests count rebuilds per fixture).
  @visibleForTesting
  static void Function(String fixtureId)? debugOnBuild;

  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    return ValueListenableBuilder<FixtureLive>(
      valueListenable: store.live(fixtureId),
      builder: (context, live, _) {
        debugOnBuild?.call(fixtureId);
        final f = store.fixture(fixtureId);
        if (f == null) return SizedBox(height: height);
        final sport = store.sport(f.sportId);
        final isLive = live.isLive;
        final top = [if (sport != null) sport.name, if (f.hasTeams) f.stage].join(' · ');
        final semantics = [
          if (isLive) 'Live' else 'Next',
          sport?.name ?? '',
          f.title,
          if (isLive && f.hasTeams) '${f.home} ${live.homeScore}, ${f.away} ${live.awayScore}',
          if (!isLive) 'starts ${Fmt.dayTime(f.startsAt, store.clock.now())}',
          f.venue,
        ].where((s) => s.isNotEmpty).join(', ');
        return LayoutBuilder(builder: (context, box) {
          final inner = (box.maxWidth.isFinite ? box.maxWidth : MediaQuery.sizeOf(context).width - 32) - _Face.padding.horizontal;
          final layout = f.hasTeams ? _NamesLayout.of(f.home!, f.away!, inner, isLive ? live : null) : null;
          final rowH = _Face.rowHOf(context);
          return _card(context, f, isLive, top, semantics, layout, rowH);
        });
      },
    );
  }

  Widget _card(BuildContext context, Fixture f, bool isLive, String top, String semantics, _NamesLayout? layout, double rowH) {
    final stacked = layout?.stacked ?? false;
    // the meta lines scale with the text (the names and score do not): the card grows by what they gain, so the
    // middle keeps its room and nothing is clipped at 1.3
    final cardH = height + 2 * (rowH - _Face.baseRowH);
    return Pressable(
      onTap: () => Routes.openMatch(fixtureId, channel: isLive ? channel : null),
      semanticLabel: semantics,
      semanticHint: 'Opens the match',
      excludeSemantics: true,
      scale: .98,
      child: Listener(
        onPointerDown: (_) => Photos.precacheHeader(context, f.sportId),
        child: SizedBox(
          height: cardH,
          child: Stack(
            fit: StackFit.expand,
            children: [
              // the face (photo, veil, words) flies to the Match frame; the score flies on its own, above it
              Hero(
                tag: 'fx-photo-$fixtureId',
                flightShuttleBuilder: livePhotoShuttle,
                child: CardPhoto(
                  sportId: f.sportId,
                  face: _Face(fixture: f, isLive: isLive, top: top, layout: layout, rowH: rowH),
                ),
              ),
              if (isLive && f.hasTeams)
                Padding(
                  padding: _Face.padding,
                  child: Column(
                    children: [
                      SizedBox(height: rowH),
                      Expanded(
                        child: Align(
                          alignment: stacked ? Alignment.centerRight : Alignment.center,
                          child: Hero(
                            tag: 'fx-score-$fixtureId',
                            flightShuttleBuilder: scoreHeroShuttle,
                            child: Material(
                              type: MaterialType.transparency,
                              child: stacked
                                  ? _StackedScore(fixtureId: fixtureId)
                                  : LiveScore(fixtureId: fixtureId, style: T.scoreL, gap: _gap),
                            ),
                          ),
                        ),
                      ),
                      SizedBox(height: rowH),
                    ],
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }

  static const _gap = 8.0;
}

double _textWidth(String t, TextStyle s) {
  final tp = TextPainter(text: TextSpan(text: t, style: s), textDirection: TextDirection.ltr, textScaler: TextScaler.noScaling)..layout();
  final v = tp.width;
  tp.dispose();
  return v;
}

/// How many lines [text] wraps to in [width] without breaking inside a word (a greedy wrap from single-line widths, as
/// constrained-width line metrics differ between renderers); a large number when one word alone is too wide.
int wrappedLines(String text, TextStyle style, double width) {
  const tooWide = 1 << 20;
  if (width <= 0) return tooWide;
  var lines = 0;
  var line = '';
  for (final word in text.trim().split(RegExp(r'\s+'))) {
    if (_textWidth(word, style) > width) return tooWide;
    final joined = line.isEmpty ? word : '$line $word';
    if (line.isNotEmpty && _textWidth(joined, style) <= width) {
      line = joined;
    } else {
      lines++;
      line = word;
    }
  }
  return lines;
}

/// How the two team names sit on a card. Side by side (the score or "vs" between them) when both names fit their half
/// in two lines at 22 → 18 px without breaking inside a word; otherwise stacked like a broadcast scorebug: one row per
/// team, the name on the left and (live) its score on the right.
@immutable
class _NamesLayout {
  const _NamesLayout.row(this.nameSize, this.gap) : stacked = false;
  const _NamesLayout.stacked(this.nameSize, this.gap) : stacked = true;
  final bool stacked;

  /// Name font size (displayS, stepped down to fit).
  final double nameSize;

  /// Row: the room between the names (score or "vs"). Stacked: the room right of the names (the score column).
  final double gap;

  static const rowH = 28.0, rowGap = 4.0;
  static const _sizes = [22.0, 20.0, 18.0];

  static _NamesLayout of(String home, String away, double width, FixtureLive? live) {
    final double between;
    if (live != null) {
      between = _textWidth('${live.homeScore}', T.scoreL) +
          _textWidth('${live.awayScore}', T.scoreL) +
          _textWidth('–', T.scoreL.copyWith(fontSize: T.scoreL.fontSize! * .6)) +
          LiveCard._gap * 2 +
          2 +
          16;
    } else {
      between = _textWidth('vs', T.serif) + 28;
    }
    // 6 px of slack per half: a name that only just fits by measurement can still wrap at paint (sub-pixel layout)
    final half = (width - between) / 2 - 6;
    for (final size in _sizes) {
      if (_fits(home, half, size) && _fits(away, half, size)) return _NamesLayout.row(size, between);
    }
    final scoreW = live == null
        ? 0.0
        : math.max(_textWidth('${live.homeScore}', T.scoreM), _textWidth('${live.awayScore}', T.scoreM)) + 14;
    final room = width - scoreW - 6;
    for (final size in _sizes) {
      if (_fitsLine(home, room, size) && _fitsLine(away, room, size)) return _NamesLayout.stacked(size, scoreW);
    }
    return _NamesLayout.stacked(_sizes.last, scoreW);
  }

  static TextStyle style(double size) => T.displayS.copyWith(fontSize: size);

  /// Every word fits on its own line and the name fits two lines.
  static bool _fits(String name, double w, double size) => wrappedLines(name, style(size), w) <= 2;


  static bool _fitsLine(String name, double w, double size) => _textWidth(name, style(size)) <= w;
}

/// The stacked layout's score column: home over away (scoreM, rolling), each on its team's row.
class _StackedScore extends StatelessWidget {
  const _StackedScore({required this.fixtureId});
  final String fixtureId;
  @override
  Widget build(BuildContext context) => Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.end, children: [
        SizedBox(height: _NamesLayout.rowH, child: Align(alignment: Alignment.centerRight, child: SideScore(fixtureId: fixtureId, side: Side.home, style: T.scoreM))),
        const SizedBox(height: _NamesLayout.rowGap),
        SizedBox(height: _NamesLayout.rowH, child: Align(alignment: Alignment.centerRight, child: SideScore(fixtureId: fixtureId, side: Side.away, style: T.scoreM))),
      ]);
}

/// The card's words (everything but the score, which is its own Hero). Lives inside the photo Hero so it travels
/// with the card face and fades with it in flight.
class _Face extends StatelessWidget {
  const _Face({required this.fixture, required this.isLive, required this.top, required this.layout, this.rowH = baseRowH});
  final Fixture fixture;
  final bool isLive;
  final String top;

  /// How the names sit (null: no teams). The score Hero sits in the room it leaves.
  final _NamesLayout? layout;

  /// The height of the top and bottom meta lines at this text scale ([rowHOf]).
  final double rowH;

  static const padding = EdgeInsets.fromLTRB(16, 14, 16, 13);

  /// The meta lines' height at text scale 1 (the 128 px card).
  static const double baseRowH = 20;

  /// The meta lines' height at the context's text scale: one bodyS line (14/1.4), never less than [baseRowH].
  static double rowHOf(BuildContext context) =>
      math.max(baseRowH, (MediaQuery.textScalerOf(context).scale(14) * 1.4).ceilToDouble());

  @override
  Widget build(BuildContext context) {
    final f = fixture;
    final store = AppScope.of(context);
    return Stack(
      fit: StackFit.expand,
      children: [
        if (isLive) const Positioned(left: 0, right: 0, top: 0, height: 3, child: ColoredBox(color: C.rose)),
        Padding(
          padding: padding,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              SizedBox(
                height: rowH,
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        top,
                        style: T.bodyS.copyWith(color: C.paper.withValues(alpha: .78)),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    ValueListenableBuilder<Set<String>>(
                      valueListenable: store.followed,
                      builder: (context, set, _) => set.contains(f.id)
                          ? Padding(
                              padding: const EdgeInsets.only(left: 8),
                              child: Icon(Icons.notifications_active_rounded, size: 16, color: Accent.of(context), semanticLabel: 'Following'),
                            )
                          : const SizedBox.shrink(),
                    ),
                  ],
                ),
              ),
              Expanded(child: Center(child: _middle(f))),
              SizedBox(height: rowH, child: _bottom(context, f)),
            ],
          ),
        ),
      ],
    );
  }

  Widget _middle(Fixture f) {
    if (!f.hasTeams) {
      return Align(
        alignment: Alignment.centerLeft,
        child: FixedText(f.stage, style: T.displayM, maxLines: 1, overflow: TextOverflow.ellipsis),
      );
    }
    final l = layout!;
    final name = _NamesLayout.style(l.nameSize);
    if (l.stacked) {
      Widget row(String n) => SizedBox(
            height: _NamesLayout.rowH,
            child: Row(children: [
              Expanded(child: FixedText(n, style: name, maxLines: 1, softWrap: false, overflow: TextOverflow.ellipsis)),
              SizedBox(width: l.gap),
            ]),
          );
      return Column(mainAxisSize: MainAxisSize.min, children: [row(f.home!), const SizedBox(height: _NamesLayout.rowGap), row(f.away!)]);
    }
    return Row(
      crossAxisAlignment: CrossAxisAlignment.center,
      children: [
        Expanded(
          child: FixedText(f.home!, style: name, maxLines: 2, overflow: TextOverflow.ellipsis),
        ),
        if (isLive)
          SizedBox(width: l.gap)
        else
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14),
            child: Text(
              'vs',
              style: T.serif.copyWith(color: C.muted),
              textScaler: TextScaler.noScaling,
            ),
          ),
        Expanded(
          child: FixedText(f.away!, style: name, maxLines: 2, overflow: TextOverflow.ellipsis, textAlign: TextAlign.right),
        ),
      ],
    );
  }

  Widget _bottom(BuildContext context, Fixture f) {
    final muted = T.bodyS.copyWith(color: C.paper.withValues(alpha: .78));
    return Row(
      children: [
        Flexible(
          child: Text('${f.venue} · ', style: muted, maxLines: 1, overflow: TextOverflow.ellipsis),
        ),
        if (isLive)
          EverySecond(
            builder: (context, now) => Text(Fmt.minute(Fmt.elapsedMinutes(f.startsAt, now)), style: T.mono.copyWith(color: C.rose)),
          )
        else
          Countdown(target: f.startsAt, prefix: 'Starts in ', color: Accent.of(context), compact: true),
      ],
    );
  }
}

/// The card face: the graded `-sm` tile under an ink veil (heavier on the left, where the words start) with the
/// card's words on top. It is the card side of the `fx-photo-<id>` Hero; [livePhotoShuttle] crossfades it with the
/// Match frame's photo in flight.
class CardPhoto extends StatelessWidget {
  const CardPhoto({super.key, required this.sportId, this.veil = .66, this.face});
  final String sportId;

  /// Ink opacity over the photo.
  final double veil;

  /// The words over the photo (fade out first on the way to the Match, in last on the way back).
  final Widget? face;

  /// The tile photo (or the typographic cover with its era band) under the veil. Photos only get the veil: the cover
  /// is already quiet ink3.
  Widget photo() => Stack(
    fit: StackFit.expand,
    children: [
      LivePhoto(sportId: sportId, kind: SportPhotoKind.tile),
      if (Photos.tile(sportId) != null) _Veil(veil: veil),
    ],
  );

  @override
  Widget build(BuildContext context) => ClipRSuperellipse(
    borderRadius: BorderRadius.circular(R.card),
    child: Stack(
      fit: StackFit.expand,
      children: [
        const ColoredBox(color: C.ink2),
        photo(),
        ?face,
      ],
    ),
  );
}

class _Veil extends StatelessWidget {
  const _Veil({required this.veil, this.k = 1});
  final double veil;

  /// 0..1: how much of the veil is on (it thins out in flight).
  final double k;
  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(
      gradient: LinearGradient(
        begin: Alignment.centerLeft,
        end: Alignment.centerRight,
        colors: [
          C.ink.withValues(alpha: (veil + .2) * k),
          C.ink.withValues(alpha: veil * k),
          C.ink.withValues(alpha: (veil + .12) * k),
        ],
        stops: const [0, .55, 1],
      ),
    ),
  );
}

/// The `fx-photo-<id>` shuttle used by Live and Match. When one end is a [CardPhoto] the flight crossfades the card
/// face (its `-sm` photo, already decoded, under the veil, plus the words) into the Match frame's photo while the clip
/// radius lerps 20 → 0: the words leave in the first third and return in the last third on the way back, so neither
/// end ever shows a bare or half-decoded photo. Other ends (Home's On Air card) use [photoHeroShuttle] unchanged.
Widget livePhotoShuttle(BuildContext flight, Animation<double> animation, HeroFlightDirection direction, BuildContext from, BuildContext to) {
  final push = direction == HeroFlightDirection.push;
  final cardEnd = (push ? from : to).widget as Hero;
  final frameEnd = (push ? to : from).widget as Hero;
  final card = cardEnd.child;
  if (card is! CardPhoto) return photoHeroShuttle(flight, animation, direction, from, to);
  final cardSize = ((push ? from : to).findRenderObject() as RenderBox?)?.size ?? const Size(358, 128);
  return AnimatedBuilder(
    animation: animation,
    builder: (context, _) {
      // t: 0 at the card, 1 at the frame (both directions)
      final t = animation.value.clamp(0.0, 1.0);
      final frameIn = const Interval(.1, .7, curve: Curves.easeOut).transform(t);
      final words = 1 - const Interval(0, .3, curve: Curves.easeOut).transform(t);
      // the flight lives in the navigator's overlay: give the words the page's text defaults
      return Material(
        type: MaterialType.transparency,
        child: ClipRSuperellipse(
          borderRadius: BorderRadius.circular(R.card * (1 - t)),
          child: Stack(
            fit: StackFit.expand,
            children: [
              const ColoredBox(color: C.ink2),
              // fixed decode widths (LivePhoto): every flight frame reuses the images the card and frame already hold
              LivePhoto(sportId: card.sportId, kind: SportPhotoKind.tile),
              if (frameIn > 0) Opacity(opacity: frameIn, child: frameEnd.child),
              if (t < 1 && Photos.tile(card.sportId) != null) _Veil(veil: card.veil, k: 1 - Curves.easeOut.transform(t)),
              if (words > .01 && card.face != null)
                Opacity(
                  opacity: words,
                  child: OverflowBox(
                    alignment: Alignment.center,
                    minWidth: cardSize.width,
                    maxWidth: cardSize.width,
                    minHeight: cardSize.height,
                    maxHeight: cardSize.height,
                    child: card.face,
                  ),
                ),
            ],
          ),
        ),
      );
    },
  );
}

/// A sport's graded photo (tile without a scrim, header with it), or, for sports without photography (tennis,
/// table tennis, shooting), a typographic cover: the name in Barlow 800 at 120, paper at 9%, cropped by the frame, on
/// ink3 with a 4 px era band.
///
/// Photos decode at a fixed width, never the layout width: the tile at the card's width (screen − 2 gutters) and the
/// header at the screen width (the key [Photos.precacheHeader] warms on pointer-down). A Hero flight that grows the
/// box from 358 to 390 px therefore keeps one cache key and one decoded image, and the photo never blinks out.
class LivePhoto extends StatelessWidget {
  const LivePhoto({super.key, required this.sportId, required this.kind});
  final String sportId;
  final SportPhotoKind kind;

  /// Logical decode width for a kind (× dpr in [GradedPhoto]).
  static double decodeWidth(BuildContext context, SportPhotoKind kind) {
    final w = MediaQuery.sizeOf(context).width;
    return kind == SportPhotoKind.header ? w : math.max(1, w - 2 * Sp.gutter);
  }

  @override
  Widget build(BuildContext context) {
    final header = kind == SportPhotoKind.header;
    final asset = header ? Photos.header(sportId) : Photos.tile(sportId);
    if (asset != null) {
      return GradedPhoto(
        asset,
        decodeWidth: decodeWidth(context, kind),
        alignment: header ? Photos.headerAlignment(sportId) : Alignment.center,
        scrim: header,
      );
    }
    final store = AppScope.of(context);
    final i = store.sports.value.indexWhere((s) => s.id == sportId);
    final name = store.sport(sportId)?.name ?? sportId;
    return ClipRect(
      child: Stack(fit: StackFit.expand, children: [
        const ColoredBox(color: C.ink3),
        OverflowBox(
          alignment: Alignment.bottomLeft,
          maxWidth: double.infinity,
          maxHeight: double.infinity,
          child: Transform.translate(
            offset: Offset(header ? -8 : -6, header ? 26 : 30),
            child: Text(name, maxLines: 1, softWrap: false, textScaler: TextScaler.noScaling,
                style: T.displayXL.copyWith(fontSize: header ? 150 : 120, height: .85, letterSpacing: -2, color: C.paper.withValues(alpha: .09))),
          ),
        ),
        Positioned(left: 0, right: 0, top: 0, height: 4, child: ColoredBox(color: Era.cycle(i < 0 ? 0 : i))),
        if (header)
          DecoratedBox(
            decoration: BoxDecoration(
              gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, stops: const [.45, 1],
                  colors: [C.ink.withValues(alpha: 0), C.ink.withValues(alpha: .7)]),
            ),
          ),
      ]),
    );
  }
}
