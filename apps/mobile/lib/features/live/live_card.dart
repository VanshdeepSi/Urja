import 'dart:math' as math;
import 'package:material_ui/material_ui.dart';

import '../../app/routes.dart';
import '../../core/format.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../data/models.dart';
import '../../data/store.dart';
import '../../ui/buttons.dart';
import '../../ui/countdown.dart';
import '../../ui/pressable.dart';
import '../../ui/scorebug.dart';
import '../../ui/sport_photo.dart';
import 'match_stream.dart';

class LiveCard extends StatelessWidget {
  const LiveCard(this.fixtureId, {super.key, this.channel});
  final String fixtureId;
  final List<String>? channel;

  /// Tests verify that only the fixture whose score changes rebuilds.
  @visibleForTesting
  static void Function(String fixtureId)? debugOnBuild;

  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    return ValueListenableBuilder<FixtureLive>(
      valueListenable: store.live(fixtureId),
      builder: (context, live, _) {
        debugOnBuild?.call(fixtureId);
        final fixture = store.fixture(fixtureId);
        if (fixture == null) return const SizedBox.shrink();
        final sport = store.sport(fixture.sportId)?.name;
        final stream = live.isLive ? matchStreamUri(fixture.streamUrl) : null;
        final status = live.isLive ? 'Live' : 'Next up';
        final semantics = [
          status,
          ?sport,
          fixture.title,
          if (live.isLive && fixture.hasTeams) '${fixture.home} ${live.homeScore}, ${fixture.away} ${live.awayScore}',
          if (!live.isLive) Fmt.dayTime(fixture.startsAt, store.clock.now()),
          if (fixture.venue.isNotEmpty) fixture.venue,
        ].join(', ');
        final meta = [?sport, if (fixture.hasTeams) fixture.stage].join(' · ');

        return Stack(
          children: [
            Positioned.fill(
              child: Hero(
                tag: 'fx-photo-$fixtureId',
                flightShuttleBuilder: livePhotoShuttle,
                child: const _CardSurface(),
              ),
            ),
            Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Pressable(
                  onTap: () => Routes.openMatch(fixtureId, channel: live.isLive ? channel : null),
                  semanticLabel: semantics,
                  semanticHint: 'Opens the match',
                  excludeSemantics: true,
                  scale: .985,
                  child: Listener(
                    onPointerDown: (_) => Photos.precacheHeader(context, fixture.sportId),
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Row(
                            children: [
                              if (live.isLive) ...[
                                SizedBox.square(
                                  dimension: 6,
                                  child: DecoratedBox(decoration: BoxDecoration(color: C.rose, shape: BoxShape.circle)),
                                ),
                                const SizedBox(width: 6),
                              ],
                              Text(status, style: T.captionStrong.copyWith(color: live.isLive ? C.rose : C.muted)),
                              if (meta.isNotEmpty) ...[
                                const SizedBox(width: 8),
                                Expanded(child: Text(meta, style: T.caption.copyWith(color: C.muted), maxLines: 2, overflow: TextOverflow.ellipsis)),
                              ] else const Spacer(),
                              ValueListenableBuilder<Set<String>>(
                                valueListenable: store.followed,
                                builder: (context, followed, _) => followed.contains(fixtureId)
                                    ? Padding(
                                        padding: const EdgeInsets.only(left: 8),
                                        child: Icon(Icons.notifications_active_rounded, size: 16, color: Accent.of(context)),
                                      )
                                    : const SizedBox.shrink(),
                              ),
                              const SizedBox(width: 4),
                              Icon(Icons.chevron_right_rounded, size: 19, color: C.muted),
                            ],
                          ),
                          const SizedBox(height: 8),
                          if (live.isLive && fixture.hasTeams)
                            _TeamScores(fixture: fixture)
                          else
                            FixedText(fixture.title, style: T.displayS, maxLines: 2, overflow: TextOverflow.ellipsis),
                          if (fixture.venue.isNotEmpty || !live.isLive) ...[
                            const SizedBox(height: 6),
                            if (fixture.venue.isNotEmpty) Text(fixture.venue, style: T.caption.copyWith(color: C.muted)),
                            if (!live.isLive) Countdown(target: fixture.startsAt, prefix: 'Starts in ', color: Accent.of(context), compact: true),
                          ],
                        ],
                      ),
                    ),
                  ),
                ),
                if (stream != null) ...[
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 14),
                    child: Divider(height: 1, color: C.line),
                  ),
                  Align(
                    alignment: Alignment.centerLeft,
                    child: Padding(
                      padding: const EdgeInsets.only(left: 4),
                      child: UButton.text(
                        'Watch stream',
                        icon: Icons.play_arrow_rounded,
                        onPressed: () => openMatchStream(stream),
                        semanticLabel: 'Watch stream for ${fixture.title}',
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ],
        );
      },
    );
  }
}

class _TeamScores extends StatelessWidget {
  const _TeamScores({required this.fixture});
  final Fixture fixture;

  static const _rowHeight = 28.0;
  static const _rowGap = 4.0;

  @override
  Widget build(BuildContext context) {
    Widget name(String value) => SizedBox(
      height: _rowHeight,
      child: Align(
        alignment: Alignment.centerLeft,
        child: FixedText(value, style: T.displayS, maxLines: 1, overflow: TextOverflow.ellipsis),
      ),
    );

    Widget score(Side side) => SizedBox(
      height: _rowHeight,
      child: Align(
        alignment: Alignment.centerRight,
        child: SideScore(fixtureId: fixture.id, side: side, style: T.scoreM),
      ),
    );

    return Row(
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [name(fixture.home!), const SizedBox(height: _rowGap), name(fixture.away!)],
          ),
        ),
        const SizedBox(width: 12),
        Hero(
          tag: 'fx-score-${fixture.id}',
          flightShuttleBuilder: scoreHeroShuttle,
          child: Material(
            type: MaterialType.transparency,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [score(Side.home), const SizedBox(height: _rowGap), score(Side.away)],
            ),
          ),
        ),
      ],
    );
  }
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

class _CardSurface extends StatelessWidget {
  const _CardSurface();

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: ShapeDecoration(color: C.ink2, shape: R.cardShape),
  );
}

/// The scorecard surface becomes the photo in the match route. Home's photo cards use the shared photo shuttle.
Widget livePhotoShuttle(BuildContext flight, Animation<double> animation, HeroFlightDirection direction, BuildContext from, BuildContext to) {
  final push = direction == HeroFlightDirection.push;
  final card = (push ? from : to).widget as Hero;
  if (card.child is! _CardSurface) return photoHeroShuttle(flight, animation, direction, from, to);

  final frame = (push ? to : from).widget as Hero;
  return AnimatedBuilder(
    animation: animation,
    builder: (context, _) {
      final t = animation.value.clamp(0.0, 1.0);
      return ClipRSuperellipse(
        borderRadius: BorderRadius.circular(R.card * (1 - t)),
        child: Stack(
          fit: StackFit.expand,
          children: [
            ColoredBox(color: C.ink2),
            Opacity(opacity: const Interval(.1, .7, curve: Curves.easeOut).transform(t), child: frame.child),
          ],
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
        ColoredBox(color: C.ink3),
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
