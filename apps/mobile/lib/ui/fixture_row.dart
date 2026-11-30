// FixtureRow (72 tall): a 64-wide mono time column, the title in displayS (teams, or the stage), the meta line
// "Sport · stage · venue", and a trailing element by state:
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
        return Pressable(
          onTap: onTap ?? () => Routes.openMatch(fixtureId, channel: channel),
          semanticLabel: semantics,
          scale: .985,
          child: Listener(
            onPointerDown: (_) => Photos.precacheHeader(context, f.sportId),
            child: SizedBox(
              height: 72,
              child: Stack(children: [
                // the live bar sits in the gutter, 5 px off the time column, so it belongs to the row
                if (isLive) Positioned(left: (padding.left - 8).clamp(0.0, double.infinity), top: 14, bottom: 14, width: 3,
                    child: const DecoratedBox(decoration: ShapeDecoration(color: C.rose, shape: StadiumBorder()))),
                Padding(
                  padding: padding,
                  child: Row(children: [
                    ExcludeSemantics(child: SizedBox(width: 64, child: _time(f, live, store))),
                    Expanded(
                      child: ExcludeSemantics(
                        child: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.start, children: [
                          _title(f, live),
                          const SizedBox(height: 4),
                          Text(meta, style: T.bodyS.copyWith(color: C.muted), maxLines: 1, overflow: TextOverflow.ellipsis),
                        ]),
                      ),
                    ),
                    const SizedBox(width: 8),
                    _trailing(context, f, live, store),
                  ]),
                ),
              ]),
            ),
          ),
        );
      },
    );
  }

  Widget _time(Fixture f, FixtureLive live, AppStore store) {
    if (live.isLive) {
      return EverySecond(builder: (context, now) => Text(Fmt.minute(Fmt.elapsedMinutes(f.startsAt, now)), style: T.mono.copyWith(color: C.rose)));
    }
    final muted = live.status != FxStatus.scheduled;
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

  Widget _trailing(BuildContext context, Fixture f, FixtureLive live, AppStore store) {
    if (live.status == FxStatus.cancelled) return ExcludeSemantics(child: Text('Cancelled', style: T.bodyS.copyWith(color: C.muted)));
    if (!f.hasTeams) return const SizedBox.shrink();
    if (live.isLive || live.status == FxStatus.finished) {
      return ExcludeSemantics(child: LiveScore(fixtureId: f.id, style: T.scoreS, gap: 5, dimLoser: true));
    }
    if (!f.predictable) return const SizedBox.shrink();
    final side = store.picks.stateOf(f.id).desired?.side;
    if (side != null) {
      return ExcludeSemantics(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 104),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.end, children: [
            Text('Your call', style: T.caption.copyWith(color: C.muted)),
            Text(f.team(side) ?? '', style: T.label.copyWith(color: C.indigo), maxLines: 1, overflow: TextOverflow.ellipsis),
          ]),
        ),
      );
    }
    if (!f.openAt(store.clock.now())) return const SizedBox.shrink();
    // its own semantics node (container), outside the row's excluded children
    return Semantics(
      container: true,
      child: Pressable(
        onTap: onPick ?? () => Routes.openPick(f.id),
        semanticLabel: 'Pick a winner for ${f.title}',
        excludeSemantics: true,
        haptic: PressHaptic.selection,
        child: Container(
          height: 36,
          padding: const EdgeInsets.symmetric(horizontal: 14),
          alignment: Alignment.center,
          decoration: ShapeDecoration(color: C.indigo.withValues(alpha: .16), shape: R.chipShape),
          child: Text('Pick', style: T.label.copyWith(color: C.indigo)),
        ),
      ),
    );
  }
}
