// On Air (y 111–347, 358×236, radius 20), APP_DESIGN.md §6.2.2.
//   Live: the graded -lg photo (Hero fx-photo-<id>) with a 3 px rose top line, "Live" + the elapsed "32′" (rose),
//     the Scorebug bottom-left (Hero fx-score-<id>) and "Kabaddi · Group round · Indoor court". No teams: the stage.
//     Two or more live: a PageView with a peek (no counter); neighbours sit back slightly and the photos parallax.
//     Follow is one tap (top-right): the followed match's score rides in the dock.
//   Nothing live: "Next on URJA" with the teams, "Starts in 01:58:12" (mono, clay) or "Starts soon", and
//     "Make your call" when the fixture is open for picks.
//   No fixtures at all: the era photos crossfade (6 s each) with the empty line.
// Tap: MatchPage with all live fixtures as the channel list.
import 'dart:async';
import 'package:material_ui/material_ui.dart';
import '../../app/routes.dart';
import '../../core/format.dart';
import '../../core/haptics.dart';
import '../../core/motion.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../data/models.dart';
import '../../data/picks.dart';
import '../../data/store.dart';
import '../../ui/buttons.dart';
import '../../ui/countdown.dart';
import '../../ui/pressable.dart';
import '../../ui/scorebug.dart';
import '../../ui/skeleton.dart';
import '../../ui/sport_photo.dart';
import '../../ui/toast.dart';
import 'home_page.dart';

const double _h = 236;
/// The gap between pager cards (also the neighbour's peek at the screen edge).
const double _gap = 8;

class OnAir extends StatelessWidget {
  const OnAir({super.key});

  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    return ListenableBuilder(
      listenable: Listenable.merge([store.fixtures, store.liveCount, store.publicLoad]),
      builder: (context, _) {
        final load = store.publicLoad.value;
        final live = store.liveFixtures;
        final next = nextOnAir(store);
        final String key;
        final Widget child;
        if (store.fixtures.value.isEmpty && load == Load.loading) {
          key = 'loading';
          child = const _Pad(child: NoSignalSkeleton(semanticLabel: 'Loading what is on air', child: SkeletonBlock(height: _h, radius: R.card)));
        } else if (store.fixtures.value.isEmpty && load == Load.error) {
          key = 'error';
          child = const _Pad(child: _NoSignalCard());
        } else if (live.length > 1) {
          key = 'pager';
          child = _LivePager(ids: [for (final f in live) f.id]);
        } else if (live.length == 1) {
          key = 'live:${live.first.id}';
          child = _Pad(child: _LiveCard(fixtureId: live.first.id, channel: null));
        } else if (next != null) {
          key = 'next:${next.id}';
          child = _Pad(child: _NextCard(fixtureId: next.id));
        } else {
          key = 'empty';
          child = const _Pad(child: _EmptyCard());
        }
        return SizedBox(
          height: _h,
          child: AnimatedSwitcher(
            duration: Dur.slow,
            reverseDuration: Dur.base,
            switchInCurve: Ease.emphasized,
            switchOutCurve: Ease.exit,
            transitionBuilder: (child, a) => FadeTransition(
              opacity: a,
              child: ScaleTransition(scale: Tween(begin: .97, end: 1.0).animate(a), child: child),
            ),
            child: KeyedSubtree(key: ValueKey(key), child: child),
          ),
        );
      },
    );
  }
}

class _Pad extends StatelessWidget {
  const _Pad({required this.child});
  final Widget child;
  @override
  Widget build(BuildContext context) => Padding(padding: const EdgeInsets.symmetric(horizontal: Sp.gutter), child: child);
}

/// A card frame: the photo layer, overlays, and the press scale. Precaches the -lg header on pointer-down.
/// An ink3 base sits under the photo, so a sub-pixel gap at the clip edge reads as surface, never as a hole.
class _CardFrame extends StatelessWidget {
  const _CardFrame({required this.sportId, required this.onTap, required this.semanticLabel, required this.children});
  final String sportId;
  final VoidCallback onTap;
  final String semanticLabel;
  final List<Widget> children;
  @override
  Widget build(BuildContext context) => Pressable(
        onTap: onTap,
        scale: .98,
        semanticLabel: semanticLabel,
        semanticHint: 'Opens the match',
        child: Listener(
          onPointerDown: (_) => Photos.precacheHeader(context, sportId),
          child: ClipRSuperellipse(
            borderRadius: BorderRadius.circular(R.card),
            child: SizedBox(
              height: _h,
              width: double.infinity,
              child: Stack(fit: StackFit.expand, children: [const ColoredBox(color: C.ink3), ...children]),
            ),
          ),
        ),
      );
}

/// The photo as the shared element into MatchPage (`fx-photo-<id>`).
class _HeroPhoto extends StatelessWidget {
  const _HeroPhoto({required this.fixture});
  final Fixture fixture;
  @override
  Widget build(BuildContext context) => Hero(
        tag: 'fx-photo-${fixture.id}',
        flightShuttleBuilder: photoHeroShuttle,
        child: SportPhoto(fixture.sportId, kind: SportPhotoKind.header),
      );
}

/// A pager card's distance from the settled page (−1…1, sign = side), read straight off the PageController so only
/// the layers that move listen to it. Before the pager has laid out it reports the settled state (the initial page).
class _PageDelta {
  const _PageDelta(this.controller, this.index, this.initialPage);
  final PageController controller;
  final int index;
  final int initialPage;
  double get value {
    final c = controller;
    final page = c.hasClients && c.position.hasContentDimensions ? (c.page ?? initialPage.toDouble()) : initialPage.toDouble();
    return (page - index).clamp(-1.0, 1.0);
  }
}

/// The photo layer of a live card. In the pager the photo drifts against the swipe (parallax), always overscanned by
/// at least as much as it travels, so the photo never pulls away from the card's edge. The tree is the same shape at
/// rest (identity transform), so the Hero and the decoded photo are never remounted.
class _ParallaxPhoto extends StatelessWidget {
  const _ParallaxPhoto({required this.fixture, required this.delta});
  final Fixture fixture;
  final _PageDelta? delta;

  /// How far the photo travels at a full page of offset.
  static const double travel = 28;

  @override
  Widget build(BuildContext context) {
    final reduced = Motion.of(context).reduced;
    final d = delta;
    final photo = _HeroPhoto(fixture: fixture);
    return LayoutBuilder(builder: (context, box) {
      final w = box.maxWidth;
      return AnimatedBuilder(
        animation: d == null || reduced ? kAlwaysCompleteAnimation : d.controller,
        child: photo,
        builder: (context, child) {
          final p = d == null || reduced || w <= 0 ? 0.0 : d.value;
          final a = p.abs();
          // overscan = travel + 1 px of slack each side, as a scale of the card width
          final scale = 1 + a * (2 * (travel + 1) / w);
          return Transform(
            alignment: Alignment.center,
            transform: Matrix4.translationValues(-p * travel, 0, 0)..multiply(Matrix4.diagonal3Values(scale, scale, 1)),
            child: child,
          );
        },
      );
    });
  }
}

/// Legibility for the top-left overlays (the photo's own scrim covers the bottom).
class _TopScrim extends StatelessWidget {
  const _TopScrim();
  @override
  Widget build(BuildContext context) => IgnorePointer(
        child: DecoratedBox(
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              stops: const [0, .45],
              colors: [C.ink.withValues(alpha: .78), C.ink.withValues(alpha: 0)],
            ),
          ),
        ),
      );
}

/// Extra weight under the Next card's three lines of text (bright daylight photos).
class _BottomScrim extends StatelessWidget {
  const _BottomScrim();
  @override
  Widget build(BuildContext context) => IgnorePointer(
        child: DecoratedBox(
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              stops: const [.3, 1],
              colors: [C.ink.withValues(alpha: 0), C.ink.withValues(alpha: .6)],
            ),
          ),
        ),
      );
}

String _meta(AppStore store, Fixture f) => [store.sport(f.sportId)?.name, if (f.hasTeams) f.stage, f.venue].whereType<String>().join(' · ');

// ---------------------------------------------------------------- live
class _LivePager extends StatefulWidget {
  const _LivePager({required this.ids});
  final List<String> ids;
  @override
  State<_LivePager> createState() => _LivePagerState();
}

class _LivePagerState extends State<_LivePager> {
  PageController? _pc;
  double _width = 0;
  int _page = 0;

  // The card stays 358 wide on the 16 px gutter; an 8 px gap between cards leaves the next card peeking 8 px.
  PageController _controllerFor(double width) {
    if (_pc != null && _width == width) return _pc!;
    final old = _pc;
    _width = width;
    _pc = PageController(viewportFraction: ((width - 2 * (Sp.gutter - _gap / 2)) / width).clamp(.5, 1.0), initialPage: _page);
    if (old != null) WidgetsBinding.instance.addPostFrameCallback((_) => old.dispose());
    return _pc!;
  }

  @override
  void dispose() {
    _pc?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final reduced = Motion.of(context).reduced;
    return LayoutBuilder(builder: (context, box) {
      final pc = _controllerFor(box.maxWidth);
      return Semantics(
        // the cards announce themselves; this tells a screen reader there are more
        hint: 'Swipe for the other live matches',
        child: PageView.builder(
          controller: pc,
          itemCount: widget.ids.length,
          onPageChanged: (i) {
            _page = i;
            Haptics.selection();
          },
          itemBuilder: (context, i) {
            final delta = _PageDelta(pc, i, _page);
            // built once per page; only the sit-back transform and the photo's parallax follow the scroll
            final card = Padding(
              padding: const EdgeInsets.symmetric(horizontal: _gap / 2),
              child: _LiveCard(fixtureId: widget.ids[i], channel: widget.ids, delta: delta),
            );
            if (reduced) return card;
            return AnimatedBuilder(
              animation: pc,
              child: card,
              builder: (context, child) {
                final d = delta.value;
                // Neighbours sit back slightly. They scale about the edge that faces the settled page, so the gap
                // between cards (and the peek at the screen edge) never changes.
                return Transform.scale(
                  scale: 1 - .04 * d.abs(),
                  alignment: d > 0 ? Alignment.centerRight : Alignment.centerLeft,
                  child: child,
                );
              },
            );
          },
        ),
      );
    });
  }
}

class _LiveCard extends StatelessWidget {
  const _LiveCard({required this.fixtureId, required this.channel, this.delta});
  final String fixtureId;
  final List<String>? channel;
  /// In the pager: this card's page offset (the photo drifts against the swipe). Null for a single card.
  final _PageDelta? delta;

  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    return ValueListenableBuilder<FixtureLive>(
      valueListenable: store.live(fixtureId),
      builder: (context, l, _) {
        final f = store.fixture(fixtureId);
        if (f == null) return const SizedBox.shrink();
        final meta = _meta(store, f);
        final label = f.hasTeams
            ? 'On air: ${f.home} ${l.homeScore}, ${f.away} ${l.awayScore}. $meta. ${Fmt.elapsedMinutes(f.startsAt, store.clock.now())} minutes in'
            : 'On air: ${f.stage}. $meta';
        return _CardFrame(
          sportId: f.sportId,
          onTap: () => Routes.openMatch(f.id, channel: channel),
          semanticLabel: label,
          children: [
            _ParallaxPhoto(fixture: f, delta: delta),
            const _TopScrim(),
            const Positioned(left: 0, right: 0, top: 0, height: 3, child: ColoredBox(color: C.rose)),
            Positioned(
              left: 16,
              top: 18,
              child: ExcludeSemantics(
                child: Row(crossAxisAlignment: CrossAxisAlignment.center, children: [
                  Text('Live', style: T.label.copyWith(color: C.rose)),
                  const SizedBox(width: 8),
                  EverySecond(builder: (context, now) => Text(Fmt.minute(Fmt.elapsedMinutes(f.startsAt, now)), style: T.mono.copyWith(color: C.rose))),
                ]),
              ),
            ),
            Positioned(right: 4, top: 4, child: FollowButton(fixtureId: f.id)),
            Positioned(
              left: 16,
              right: 16,
              bottom: 16,
              child: ExcludeSemantics(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
                  if (f.hasTeams)
                    Scorebug(f.id, heroTag: 'fx-score-${f.id}')
                  else
                    FixedText(f.stage, style: T.displayM, maxLines: 2, overflow: TextOverflow.ellipsis),
                  const SizedBox(height: 10),
                  Text(meta, style: T.bodyS.copyWith(color: C.paper.withValues(alpha: .78)), maxLines: 1, overflow: TextOverflow.ellipsis),
                ]),
              ),
            ),
          ],
        );
      },
    );
  }
}

/// Follow a live match in one tap: its score rides in the dock's Live slot. Matches MatchPage's Follow: the bell, the
/// accent fill when on, and one live follow at a time (following this one replaces another live follow).
class FollowButton extends StatelessWidget {
  const FollowButton({super.key, required this.fixtureId});
  final String fixtureId;

  void _toggle(BuildContext context, AppStore store) {
    final on = store.isFollowed(fixtureId);
    final name = store.fixture(fixtureId)?.title ?? 'this match';
    if (!on) {
      for (final id in [...store.followed.value]) {
        if (id != fixtureId && (store.fixture(id)?.isLive ?? false)) store.toggleFollow(id);
      }
    }
    store.toggleFollow(fixtureId);
    if (!on) {
      Toast.show('Following $name. The score sits in your dock.', icon: Icons.notifications_active_rounded, iconColor: Accent.maybeOf(context) ?? C.clay);
    } else {
      Toast.show('Stopped following $name');
    }
  }

  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    final accent = Accent.of(context);
    return ValueListenableBuilder<Set<String>>(
      valueListenable: store.followed,
      builder: (context, set, _) {
        final on = set.contains(fixtureId);
        final name = store.fixture(fixtureId)?.title ?? 'this match';
        return Pressable(
          onTap: () => _toggle(context, store),
          haptic: PressHaptic.selection,
          selected: on,
          semanticLabel: on ? 'Following $name' : 'Follow $name',
          semanticHint: on ? 'Double tap to stop following' : 'Shows the score in your dock',
          excludeSemantics: true,
          child: SizedBox.square(
            dimension: 48,
            child: Center(
              child: AnimatedContainer(
                duration: Dur.base,
                curve: Ease.emphasized,
                width: 40,
                height: 40,
                decoration: BoxDecoration(shape: BoxShape.circle, color: on ? accent : C.ink.withValues(alpha: .6)),
                child: AnimatedSwitcher(
                  duration: Dur.base,
                  transitionBuilder: (child, a) => ScaleTransition(scale: a, child: FadeTransition(opacity: a, child: child)),
                  child: Icon(on ? Icons.notifications_active_rounded : Icons.notifications_none_rounded,
                      key: ValueKey(on), size: 20, color: on ? C.onAccent : C.paper),
                ),
              ),
            ),
          ),
        );
      },
    );
  }
}

// ---------------------------------------------------------------- next on URJA
class _NextCard extends StatelessWidget {
  const _NextCard({required this.fixtureId});
  final String fixtureId;

  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    final f = store.fixture(fixtureId);
    if (f == null) return const SizedBox.shrink();
    final meta = _meta(store, f);
    final teams = f.hasTeams
        ? Text.rich(
            TextSpan(children: [
              TextSpan(text: f.home),
              // The italic "vs" sits on the names' alphabetic baseline. Measured on the rendered glyphs (390 px wide,
              // DPR 2), 7 / 7 leaves an even ~8 px of ink gap either side of it.
              WidgetSpan(
                alignment: PlaceholderAlignment.baseline,
                baseline: TextBaseline.alphabetic,
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 7),
                  child: Text('vs', style: T.serif.copyWith(color: C.paper.withValues(alpha: .7), fontSize: 22), textScaler: TextScaler.noScaling),
                ),
              ),
              TextSpan(text: f.away),
            ]),
            style: T.displayM,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            textScaler: TextScaler.noScaling,
          )
        : FixedText(f.stage, style: T.displayM, maxLines: 2, overflow: TextOverflow.ellipsis);
    return _CardFrame(
      sportId: f.sportId,
      onTap: () => Routes.openMatch(f.id),
      semanticLabel: 'Next on URJA: ${f.title}. $meta. Starts ${Fmt.dayTime(f.startsAt, store.clock.now())}',
      children: [
        _HeroPhoto(fixture: f),
        const _TopScrim(),
        const _BottomScrim(),
        Positioned(
          left: 16,
          top: 18,
          child: ExcludeSemantics(child: Text('Next on URJA', style: T.label.copyWith(color: C.paper.withValues(alpha: .86)))),
        ),
        Positioned(
          left: 16,
          right: 16,
          bottom: 14,
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
              ExcludeSemantics(child: teams),
              const SizedBox(height: 6),
              ExcludeSemantics(child: Text(meta, style: T.bodyS.copyWith(color: C.paper.withValues(alpha: .78)), maxLines: 1, overflow: TextOverflow.ellipsis)),
              const SizedBox(height: 6),
              SizedBox(
                height: 48,
                child: Row(children: [
                  Expanded(
                    child: Countdown(
                      target: f.startsAt,
                      prefix: 'Starts in ',
                      color: C.clay,
                      soonStyle: T.label.copyWith(color: C.clay),
                    ),
                  ),
                  if (f.predictable && f.hasTeams) _CallAction(fixture: f),
                ]),
              ),
            ]),
        ),
      ],
    );
  }
}

/// "Make your call" (opens the pick sheet) or, once picked, "Your call: Falcons".
class _CallAction extends StatelessWidget {
  const _CallAction({required this.fixture});
  final Fixture fixture;
  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    return ValueListenableBuilder<PickState>(
      valueListenable: store.picks.state(fixture.id),
      builder: (context, s, _) {
        final side = s.desired?.side;
        if (side != null) {
          final team = fixture.team(side) ?? '';
          return Pressable(
            onTap: () => Routes.openPick(fixture.id),
            semanticLabel: 'Your call: $team. Change it',
            excludeSemantics: true,
            child: Container(
              height: 40,
              padding: const EdgeInsets.symmetric(horizontal: 14),
              alignment: Alignment.center,
              decoration: ShapeDecoration(color: C.ink.withValues(alpha: .72), shape: R.stadium),
              child: Text.rich(
                TextSpan(children: [
                  TextSpan(text: 'Your call  ', style: T.label.copyWith(color: C.muted)),
                  TextSpan(text: team, style: T.label.copyWith(color: C.indigo)),
                ]),
                maxLines: 1,
              ),
            ),
          );
        }
        if (!fixture.openAt(store.clock.now())) return const SizedBox.shrink();
        return Pressable(
          onTap: () => Routes.openPick(fixture.id),
          haptic: PressHaptic.selection,
          semanticLabel: 'Make your call for ${fixture.title}',
          excludeSemantics: true,
          child: Container(
            height: 40,
            padding: const EdgeInsets.symmetric(horizontal: 16),
            alignment: Alignment.center,
            decoration: const ShapeDecoration(color: C.indigo, shape: R.stadium),
            child: Text('Make your call', style: T.label.copyWith(color: C.ink)),
          ),
        );
      },
    );
  }
}

// ---------------------------------------------------------------- nothing published
/// The era photos crossfading (6 s each, only while Home is visible), graded, with an ink [veil] for long copy. The
/// current era is reported to [builder] so the overlay can follow it. Shared by the empty and the no-signal cards.
class _EraCycle extends StatefulWidget {
  const _EraCycle({required this.builder, this.veil = 0});
  final Widget Function(BuildContext context, Era era) builder;
  final double veil;
  @override
  State<_EraCycle> createState() => _EraCycleState();
}

class _EraCycleState extends State<_EraCycle> {
  Timer? _t;
  int _i = 0;

  @override
  void initState() {
    super.initState();
    _t = Timer.periodic(const Duration(seconds: 6), (_) {
      // only while Home is visible (TickerMode off: hidden tab or under the loader)
      if (!mounted || !TickerMode.valuesOf(context).enabled) return;
      setState(() => _i = (_i + 1) % Era.values.length);
    });
  }

  @override
  void dispose() {
    _t?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final era = Era.values[_i];
    final reduced = Motion.of(context).reduced;
    return ClipRSuperellipse(
      borderRadius: BorderRadius.circular(R.card),
      child: Stack(fit: StackFit.expand, children: [
        const ColoredBox(color: C.ink3),
        AnimatedSwitcher(
          duration: reduced ? Dur.reducedFade : const Duration(milliseconds: 1400),
          switchInCurve: Curves.easeInOut,
          switchOutCurve: Curves.easeInOut,
          layoutBuilder: (current, previous) => Stack(fit: StackFit.expand, children: [...previous, ?current]),
          child: GradedPhoto(era.photo, key: ValueKey(era), scrimFrom: .1),
        ),
        if (widget.veil > 0) IgnorePointer(child: ColoredBox(color: C.ink.withValues(alpha: widget.veil))),
        widget.builder(context, era),
      ]),
    );
  }
}

/// The four era ticks, the current one long and solid.
class _EraTicks extends StatelessWidget {
  const _EraTicks({required this.era});
  final Era era;
  @override
  Widget build(BuildContext context) => Row(children: [
        for (final e in Era.values) ...[
          AnimatedContainer(
            duration: Dur.slow,
            width: e == era ? 28 : 14,
            height: 3,
            color: e.color.withValues(alpha: e == era ? 1 : .35),
          ),
          const SizedBox(width: 4),
        ],
      ]);
}

class _EmptyCard extends StatelessWidget {
  const _EmptyCard();
  @override
  Widget build(BuildContext context) => Semantics(
        label: homeEmptyLine,
        excludeSemantics: true,
        child: _EraCycle(
          builder: (context, era) => Positioned(
            left: 16,
            right: 16,
            bottom: 16,
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
              _EraTicks(era: era),
              const SizedBox(height: 12),
              FixedText('On air soon', style: T.displayM),
              const SizedBox(height: 6),
              Text(homeEmptyLine, style: T.bodyS.copyWith(color: C.paper.withValues(alpha: .82))),
            ]),
          ),
        ),
      );
}

// ---------------------------------------------------------------- couldn't load
class _NoSignalCard extends StatefulWidget {
  const _NoSignalCard();
  @override
  State<_NoSignalCard> createState() => _NoSignalCardState();
}

class _NoSignalCardState extends State<_NoSignalCard> {
  bool _busy = false;

  Future<void> _retry() async {
    setState(() => _busy = true);
    await AppScope.of(context).refreshAll();
    if (mounted) setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    // offline, the notice above the dock carries the one Retry for this request; the era photos sit behind the copy
    // (veiled for legibility) instead of an empty box
    return ValueListenableBuilder<NetState>(
      valueListenable: store.net,
      builder: (context, net, _) => SizedBox(
        height: _h,
        child: _EraCycle(
          veil: .38,
          builder: (context, era) => Padding(
            padding: const EdgeInsets.fromLTRB(16, 20, 16, 16),
            // bottom-anchored, and the copy gives way first, so large text never overflows the card
            child: Column(mainAxisAlignment: MainAxisAlignment.end, crossAxisAlignment: CrossAxisAlignment.start, children: [
              _EraTicks(era: era),
              const SizedBox(height: 12),
              Row(children: [
                // the same glyph as the offline notice above the dock: one state, one icon
                Icon(net.online ? Icons.signal_cellular_connected_no_internet_0_bar_rounded : Icons.wifi_off_rounded, size: 22, color: C.clay),
                const SizedBox(width: 10),
                Expanded(
                  child: FixedText(net.online ? "Couldn't load what's on" : "You're offline", style: T.displayM, maxLines: 1, overflow: TextOverflow.ellipsis),
                ),
              ]),
              const SizedBox(height: 6),
              Flexible(
                child: Text(
                    net.online
                        ? 'Check your connection and try again. Pull down to retune any time.'
                        : "What's on URJA shows up here as soon as you're back online. Pull down to retune any time.",
                    style: T.bodyS.copyWith(color: C.paper.withValues(alpha: .82)),
                    maxLines: 3,
                    overflow: TextOverflow.ellipsis),
              ),
              if (net.online) ...[
                const SizedBox(height: 14),
                UButton.secondary('Retry', icon: Icons.refresh_rounded, busy: _busy, onPressed: _retry),
              ],
            ]),
          ),
        ),
      ),
    );
  }
}
