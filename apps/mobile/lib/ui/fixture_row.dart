// FixtureRow (72 tall): a 64-wide mono time column, the title in displayS (teams, or the stage) with a trailing element
// on its line, and under both the full-width meta line "Sport · stage · venue". Trailing, by state:
//   open and predictable → indigo "Pick"      picked → "Your call" / "Falcons"
//   live → score, rose 3 px left bar          final → score; winner in paper, loser muted
//   cancelled → "Cancelled", title struck through and muted
// Listens to store.live(id) and store.picks.state(id) only. Screen readers hear one line per row ("…, your call Falcons"). Tap opens the match (Routes.openMatch).
import 'package:material_ui/material_ui.dart';
import '../app/routes.dart';
import '../core/format.dart';
import '../core/tokens.dart';
import '../core/type.dart';
import '../data/models.dart';
import '../data/store.dart';
import 'countdown.dart';
import 'pressable.dart';
import 'scorebug.dart';
import 'sport_photo.dart';

class FixtureRow extends StatelessWidget {
  const FixtureRow(this.fixtureId, {super.key, this.onTap, this.onPick, this.channel, this.showSport = true, this.showDay = false,
      this.padding = const EdgeInsets.symmetric(horizontal: Sp.gutter)});
  final String fixtureId;
  /// Defaults to Routes.openMatch(fixtureId, channel: channel).
  final VoidCallback? onTap;
  /// Defaults to Routes.openPick(fixtureId).
  final VoidCallback? onPick;
  /// Channel list for the Match pager (live fixtures).
  final List<String>? channel;
  /// Include the sport in the meta line (off inside a sport's own sheet).
  final bool showSport;
  /// Lead the meta line with the day ("Tomorrow", "Yesterday", "Sat 14 Feb") when it isn't today: for lists without
  /// day headers (a sport's sheet, a lone "next" row), so a bare time is never ambiguous.
  final bool showDay;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    return ListenableBuilder(
      listenable: Listenable.merge([store.live(fixtureId), store.picks.state(fixtureId)]),
      builder: (context, _) {
        final live = store.live(fixtureId).value;
        final f = store.fixture(fixtureId);
        if (f == null) return const SizedBox(height: 72);
        final sport = store.sport(f.sportId);
        final now = store.clock.now();
        final day = showDay && Fmt.dayOf(f.startsAt) != Fmt.dayOf(now) ? Fmt.dayLabel(f.startsAt, now) : null;
        final meta = [?day, if (showSport && sport != null) sport.name, if (f.hasTeams) f.stage, f.venue].join(' · ');
        final isLive = live.isLive, isFinal = live.status == FxStatus.finished, cancelled = live.status == FxStatus.cancelled;
        final picked = f.hasTeams && f.predictable ? store.picks.stateOf(fixtureId).desired?.side : null;
        // one spoken line per row (the visible children are excluded below); the trailing "Pick" stays its own button
        final semantics = [
          f.title,
          meta,
          if (isLive) 'live, ${live.homeScore} to ${live.awayScore}',
          if (isFinal && f.hasTeams) 'final, ${live.homeScore} to ${live.awayScore}',
          if (cancelled) 'cancelled',
          if (f.isScheduled) 'starts ${Fmt.dayTime(f.startsAt, now)}',
          if (picked != null) 'your call ${f.team(picked)}',
        ].join(', ');
        // a scheduled fixture whose start has passed is waiting on the officials, not upcoming: the row says so
        final awaiting = live.status == FxStatus.scheduled && !f.startsAt.isAfter(now);
        final canPick = f.hasTeams && f.predictable && picked == null && !isLive && !isFinal && !cancelled && f.openAt(now);
        final trailing = canPick ? null : _trailing(context, f, live, store);
        return Pressable(
          onTap: onTap ?? () => Routes.openMatch(fixtureId, channel: channel),
          semanticLabel: awaiting ? '$semantics, awaiting kick-off' : semantics,
          scale: .985,
          child: Listener(
            onPointerDown: (_) => Photos.precacheHeader(context, f.sportId),
            child: SizedBox(
              height: 72,
              child: Stack(children: [
                // the live bar sits in the gutter, 5 px off the time column, so it belongs to the row
                if (isLive) Positioned(left: (padding.left - 8).clamp(0.0, double.infinity), top: 14, bottom: 14, width: 3,
                    child: DecoratedBox(decoration: ShapeDecoration(color: C.rose, shape: StadiumBorder()))),
                Padding(
                  padding: padding,
                  child: Row(children: [
                    ExcludeSemantics(child: SizedBox(width: 64, child: _time(f, live, awaiting))),
                    Expanded(
                      // The trailing element shares the title's line only, so the meta line keeps the full width and
                      // "Sport · stage · venue" fits without losing the venue.
                      child: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.start, children: [
                        ConstrainedBox(
                          constraints: const BoxConstraints(minHeight: _titleRowH),
                          child: Row(children: [
                            Expanded(child: ExcludeSemantics(child: _title(f, live))),
                            if (canPick) const SizedBox(width: _pickW + 8) else if (trailing != null) ...[const SizedBox(width: 8), trailing],
                          ]),
                        ),
                        const SizedBox(height: 2),
                        ExcludeSemantics(
                          child: Text.rich(
                            TextSpan(children: [
                              if (awaiting) TextSpan(text: 'Awaiting kick-off · ', style: TextStyle(color: C.paper.withValues(alpha: .86))),
                              TextSpan(text: meta),
                            ]),
                            style: T.bodyS.copyWith(color: C.muted),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                      ]),
                    ),
                  ]),
                ),
                // "Pick" keeps a full 48 px target, centred on the title's line (the text block is centred in the row)
                if (canPick)
                  Positioned(
                    right: padding.right,
                    top: 0,
                    height: 48,
                    width: _pickW,
                    child: _pick(f),
                  ),
              ]),
            ),
          ),
        );
      },
    );
  }

  Widget _time(Fixture f, FixtureLive live, bool awaiting) {
    if (live.isLive) return LiveMinute(f.startsAt);
    final muted = live.status != FxStatus.scheduled || awaiting;
    return Text(Fmt.time(f.startsAt), style: T.mono.copyWith(color: muted ? C.muted : C.paper));
  }

  Widget _title(Fixture f, FixtureLive live) {
    final style = T.displayS;
    if (live.status == FxStatus.cancelled) {
      return FixedText(f.title, style: style.copyWith(color: C.muted, decoration: TextDecoration.lineThrough, decorationColor: C.muted),
          maxLines: 1, overflow: TextOverflow.ellipsis);
    }
    if (live.status == FxStatus.finished && f.hasTeams && live.homeScore != live.awayScore) {
      final homeWon = live.homeScore > live.awayScore;
      return Text.rich(
        TextSpan(children: [
          TextSpan(text: f.home, style: style.copyWith(color: homeWon ? C.paper : C.muted)),
          TextSpan(text: ' vs ', style: style.copyWith(color: C.muted)),
          TextSpan(text: f.away, style: style.copyWith(color: homeWon ? C.muted : C.paper)),
        ]),
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        textScaler: TextScaler.noScaling,
      );
    }
    return FixedText(f.title, style: style, maxLines: 1, overflow: TextOverflow.ellipsis);
  }

  /// The trailing element on the title's line (null when there is none). "Pick" is laid out separately ([_pick]).
  Widget? _trailing(BuildContext context, Fixture f, FixtureLive live, AppStore store) {
    if (live.status == FxStatus.cancelled) return ExcludeSemantics(child: Text('Cancelled', style: T.bodyS.copyWith(color: C.muted)));
    if (!f.hasTeams) return null;
    if (live.isLive || live.status == FxStatus.finished) {
      return ExcludeSemantics(child: LiveScore(fixtureId: f.id, style: T.scoreS, gap: 5, dimLoser: true));
    }
    if (!f.predictable) return null;
    final side = store.picks.stateOf(f.id).desired?.side;
    if (side == null) return null;
    // two short lines beside the title: one line of "Your call  Mavericks" would squeeze the team names
    return ExcludeSemantics(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 104),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.end, children: [
          Text('Your call', style: T.caption.copyWith(color: C.muted, height: 1.2), maxLines: 1),
          Text(f.team(side) ?? '', style: T.label.copyWith(color: C.indigo), maxLines: 1, overflow: TextOverflow.ellipsis),
        ]),
      ),
    );
  }

  // its own semantics node (container), outside the row's excluded children
  Widget _pick(Fixture f) => Semantics(
        container: true,
        child: Pressable(
          onTap: onPick ?? () => Routes.openPick(f.id),
          semanticLabel: 'Pick a winner for ${f.title}',
          excludeSemantics: true,
          haptic: PressHaptic.selection,
          child: Center(
            child: Container(
              height: 32,
              width: _pickW,
              alignment: Alignment.center,
              decoration: ShapeDecoration(color: C.indigo.withValues(alpha: .16), shape: R.shape(12)),
              child: FixedText('Pick', style: T.label.copyWith(color: C.indigo)),
            ),
          ),
        ),
      );
}

/// The title line's height (it holds the 32 px "Pick" chip) and the chip's width.
const double _titleRowH = 32, _pickW = 58;
