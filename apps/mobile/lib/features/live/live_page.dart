// Live (blue), APP_DESIGN.md §6.3.
//
// A collapsing header ("Live", "Updated 0:12", refresh: it slides away 1:1 with the first 64 px of scroll, in either
// direction) over a pinned sport filter bar (a 2 px blue underline slides on `glide`; the list fades into ink under
// it), over one centre-anchored CustomScrollView:
//   above the anchor (it grows upward): earlier days and today's earlier results, in time order;
//   at the anchor (offset 0, "now"):     "On air now", one LiveCard per live fixture (or "Nothing on air right now" plus
//                                         the next fixture's card);
//   below:                                upcoming fixtures under sticky day headers.
// Opening the tab and re-tapping it both spring to offset 0. A "Now" capsule slides in at the end of the pinned filter
// bar whenever now is out of view: it never sits over the list.
// The page rebuilds only when the schedule changes (fixtures, sports, load state, live count): a /v1/live poll that
// only moves a score rebuilds that fixture's card or row, nothing else.
import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/foundation.dart' show listEquals;
import 'package:material_ui/material_ui.dart';

import '../../core/format.dart';
import '../../core/haptics.dart';
import '../../core/motion.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../data/models.dart';
import '../../data/store.dart';
import '../../ui/buttons.dart';
import '../../ui/countdown.dart';
import '../../ui/fixture_row.dart';
import '../../ui/pressable.dart';
import '../../ui/skeleton.dart';
import '../../ui/tab_scroll.dart';
import '../../ui/toast.dart';
import '../../ui/tune_refresh.dart';
import 'live_card.dart';

/// The schedule split around now. Pure: built from (merged) fixtures and the server-corrected clock.
@immutable
class LiveSchedule {
  const LiveSchedule({required this.earlier, required this.live, required this.upcoming, this.next, this.total = 0});

  /// Finished fixtures, and cancelled ones whose start has passed, grouped by day in time order (the last group is
  /// nearest to now).
  final List<DayGroup<Fixture>> earlier;

  /// On air now, by start time.
  final List<Fixture> live;

  /// Scheduled fixtures (including late ones still awaiting kick-off) and future cancelled ones, by day. With nothing
  /// live, [next] is left out (it is the card at now).
  final List<DayGroup<Fixture>> upcoming;

  /// The next fixture that will actually be played (not cancelled), for the "Nothing on air" slot.
  final Fixture? next;

  /// Fixtures in this view (after the filter).
  final int total;

  bool get isEmpty => total == 0;

  static const empty = LiveSchedule(earlier: [], live: [], upcoming: []);

  /// [fixtures] sorted by start time. [sportId] filters to one sport.
  static LiveSchedule of(Iterable<Fixture> fixtures, DateTime now, {String? sportId}) {
    final earlier = <Fixture>[], live = <Fixture>[], upcoming = <Fixture>[];
    for (final f in fixtures) {
      if (sportId != null && f.sportId != sportId) continue;
      if (f.isLive) {
        live.add(f);
      } else if (f.isFinal || (f.isCancelled && !f.startsAt.isAfter(now))) {
        earlier.add(f);
      } else {
        upcoming.add(f);
      }
    }
    Fixture? next;
    for (final f in upcoming) {
      if (f.isScheduled) {
        next = f;
        break;
      }
    }
    final total = earlier.length + live.length + upcoming.length;
    // with nothing on air the next fixture is the card at now: it is not repeated as the first row below it
    final below = live.isEmpty && next != null
        ? [
            for (final f in upcoming)
              if (f.id != next.id) f,
          ]
        : upcoming;
    return LiveSchedule(
      earlier: Fmt.groupByDay(earlier, (f) => f.startsAt, now),
      live: live,
      upcoming: Fmt.groupByDay(below, (f) => f.startsAt, now),
      next: next,
      total: total,
    );
  }
}

/// Sports that have at least one fixture, in the API's sport order. [liveFirst] moves the sports that are on air now
/// to the front (keeping API order within each part), so a live sport is never a swipe away in the filter bar.
List<Sport> sportsWithFixtures(List<Sport> sports, List<Fixture> fixtures, {bool liveFirst = false}) {
  final ids = {for (final f in fixtures) f.sportId};
  final withFixtures = [
    for (final s in sports)
      if (ids.contains(s.id)) s,
  ];
  if (!liveFirst) return withFixtures;
  final live = {
    for (final f in fixtures)
      if (f.isLive) f.sportId,
  };
  return [
    for (final s in withFixtures)
      if (live.contains(s.id)) s,
    for (final s in withFixtures)
      if (!live.contains(s.id)) s,
  ];
}

class LivePage extends StatefulWidget {
  const LivePage({super.key});

  /// Counts LivePage schedule rebuilds (tests: a score-only poll must not rebuild the page).
  @visibleForTesting
  static int debugScheduleBuilds = 0;

  @override
  State<LivePage> createState() => _LivePageState();
}

class _LivePageState extends State<LivePage> with TickerProviderStateMixin {
  late final AppStore store = AppScope.of(context);
  final _nowKey = const ValueKey('live-now');
  ScrollController? _scroll;
  String? _sport; // the filter (null: All)
  late final _swap = AnimationController(vsync: this, duration: const Duration(milliseconds: 260), value: 1);
  bool _fadingOut = false;
  bool _listening = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!_listening) {
      _listening = true;
      store.dock.tab.addListener(_onTab);
    }
  }

  @override
  void dispose() {
    store.dock.tab.removeListener(_onTab);
    _swap.dispose();
    super.dispose();
  }

  /// Opening the tab springs to now (offset 0), like a re-tap.
  void _onTab() {
    if (store.dock.tab.value != AppTab.live) return;
    final c = _scroll;
    if (c == null || !c.hasClients || c.position.pixels.abs() < 1) return;
    store.dock.scrollToTop(AppTab.live);
  }

  String? _target;

  /// Fades the list out (90 ms), swaps the filter, jumps to now and fades back in. Taps during the fade retarget it.
  Future<void> _setFilter(String? sportId) async {
    if (_fadingOut) {
      if (_target != sportId) Haptics.selection();
      _target = sportId;
      return;
    }
    if (sportId == _sport) return;
    Haptics.selection();
    _target = sportId;
    final reduced = Motion.reducedOf(context);
    if (!reduced) {
      _fadingOut = true;
      await _swap.animateTo(0, duration: const Duration(milliseconds: 90), curve: Ease.exit);
      _fadingOut = false;
      if (!mounted) return;
    }
    setState(() => _sport = _target);
    final c = _scroll;
    if (c != null && c.hasClients) c.jumpTo(0);
    // nothing at or after now in this view (a sport whose fixtures are all played): its results sit above the now line,
    // so bring the latest of them into view instead of leaving an empty screen and a pointer upward
    final all = [for (final f in store.fixtures.value) store.fixture(f.id) ?? f];
    final s = LiveSchedule.of(all, store.clock.now(), sportId: _sport);
    if (s.live.isEmpty && s.next == null && s.earlier.isNotEmpty) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        final c = _scroll;
        if (!mounted || c == null || !c.hasClients) return;
        final p = c.position;
        c.jumpTo(math.max(p.minScrollExtent, -p.viewportDimension * .5));
      });
    }
    if (reduced) {
      _swap.value = 1;
    } else {
      _swap.value = 0;
      unawaited(_swap.animateTo(1, duration: const Duration(milliseconds: 260), curve: Ease.emphasized));
    }
  }

  @override
  Widget build(BuildContext context) {
    final top = MediaQuery.paddingOf(context).top;
    // only this tab's heroes may fly while it is the visible tab (Home shares the fixture hero tags)
    return ValueListenableBuilder<AppTab>(
      valueListenable: store.dock.tab,
      builder: (context, tab, child) => HeroMode(enabled: tab == AppTab.live, child: child!),
      child: TabScroll(
        tab: AppTab.live,
        builder: (context, controller) {
          _scroll = controller;
          return ListenableBuilder(
            listenable: Listenable.merge([store.fixtures, store.sports, store.publicLoad, store.liveCount]),
            builder: (context, _) {
              LivePage.debugScheduleBuilds++;
              final all = [for (final f in store.fixtures.value) store.fixture(f.id) ?? f];
              final sports = sportsWithFixtures(store.sports.value, all, liveFirst: true);
              final onAir = <String, int>{};
              for (final f in all) {
                if (f.isLive) onAir[f.sportId] = (onAir[f.sportId] ?? 0) + 1;
              }
              // a filter whose sport vanished falls back to All
              final sport = sports.any((s) => s.id == _sport) ? _sport : null;
              final schedule = LiveSchedule.of(all, store.clock.now(), sportId: sport);
              final load = store.publicLoad.value;
              final loading = load == Load.loading && all.isEmpty;
              final failed = load == Load.error && all.isEmpty;
              final chips = loading || sports.isNotEmpty;
              final unpublished = !loading && !failed && schedule.isEmpty && sport == null;
              // the pinned part of the header: the top inset and the filter bar. The title row above it collapses.
              final pinnedH = top + (chips ? _chipsH : 8.0);
              // with nothing above now the list cannot scroll up, so the title stays open during a pull-to-refresh:
              // the tuning ticks sit below it
              final titleStays = loading || failed || unpublished || schedule.earlier.isEmpty;
              return LayoutBuilder(
                builder: (context, box) {
                  final listH = math.max(1.0, box.maxHeight - pinnedH);
                  return Stack(
                    children: [
                      Positioned(
                        left: 0,
                        right: 0,
                        top: pinnedH,
                        bottom: 0,
                        child: TuneRefresh(
                          top: 10 + (titleStays ? _titleH : 0),
                          child: AnimatedBuilder(
                            animation: _swap,
                            builder: (context, child) {
                              final t = _swap.value;
                              return Opacity(
                                opacity: t.clamp(0.0, 1.0),
                                child: Transform.translate(offset: Offset(0, (1 - t) * 12), child: child),
                              );
                            },
                            child: CustomScrollView(
                              controller: controller,
                              center: _nowKey,
                              // offset 0 ("now") sits just under the open title; the title then collapses 1:1 with
                              // the scroll, so the list and the filter bar travel together until the bar pins
                              anchor: (_titleH / listH).clamp(0.0, .5),
                              slivers: loading
                                  ? _skeleton()
                                  : failed
                                  ? _failed()
                                  : unpublished
                                  ? _unpublished()
                                  : _slivers(schedule, sport),
                            ),
                          ),
                        ),
                      ),
                      Positioned(
                        left: 0,
                        right: 0,
                        top: 0,
                        child: _CollapsingHeader(
                          controller: controller,
                          top: top,
                          chipsH: chips ? _chipsH : 8,
                          title: _Header(onRefresh: store.refreshAll),
                          chips: !chips
                              ? null
                              : loading
                              ? const _FilterSkeleton()
                              : Row(
                                  children: [
                                    Expanded(child: _FilterBar(sports: sports, live: onAir, selected: sport, onSelect: _setFilter)),
                                    if (!failed && !schedule.isEmpty)
                                      _NowCapsule(controller: controller, onTap: () => store.dock.scrollToTop(AppTab.live)),
                                  ],
                                ),
                        ),
                      ),
                    ],
                  );
                },
              );
            },
          );
        },
      ),
    );
  }

  /// The collapsing title row (8 + 56) and the pinned filter bar.
  static const double _titleH = 64, _chipsH = 48;

  // ---------------------------------------------------------------- slivers
  List<Widget> _slivers(LiveSchedule s, String? sportId) {
    final sportName = sportId == null ? null : store.sport(sportId)?.name;
    final channel = s.live.length > 1 ? [for (final f in s.live) f.id] : null;
    final showSport = sportId == null;
    final now = store.clock.now();
    return [
      // ---- above the anchor: the earlier groups, oldest first. Slivers before the centre grow upward, so each
      // group's children run newest (bottom, nearest now) to header (top).
      for (var g = 0; g < s.earlier.length; g++)
        SliverList.list(
          children: [
            for (final f in s.earlier[g].items.reversed) FixtureRow(f.id, key: ValueKey('row-${f.id}'), showSport: showSport),
            _DayHeader(
              label: Fmt.dayOf(now) == s.earlier[g].day ? 'Earlier today' : s.earlier[g].label,
              date: _dateFor(s.earlier[g].day, now),
              topGap: g == 0 ? 8 : 24,
            ),
          ],
        ),
      // ---- the anchor: now
      SliverToBoxAdapter(
        key: _nowKey,
        child: _NowSection(schedule: s, sportName: sportName, channel: channel, hasEarlier: s.earlier.isNotEmpty, onEarlier: _showEarlier),
      ),
      // ---- below: upcoming, with sticky day headers
      for (final g in s.upcoming)
        SliverMainAxisGroup(
          slivers: [
            SliverPersistentHeader(
              pinned: true,
              delegate: _StickyDay(label: g.label, date: _dateFor(g.day, now)),
            ),
            SliverList.list(
              children: [for (final f in g.items) FixtureRow(f.id, key: ValueKey('row-${f.id}'), showSport: showSport)],
            ),
          ],
        ),
      // the next card is the only fixture to come (with no next card, the now section already says so)
      if (s.upcoming.isEmpty && s.live.isEmpty && s.next != null)
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(Sp.gutter, 24, Sp.gutter, 0),
            child: Text(
              sportName == null ? 'Nothing else is scheduled yet.' : 'No other ${sportName.toLowerCase()} fixtures are scheduled yet.',
              style: T.bodyS.copyWith(color: C.muted),
            ),
          ),
        ),
      const TabBottomSpace(extra: 24),
    ];
  }

  static const _wd = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  static const _mo = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  /// "Mon 1 Dec" beside a relative label ("Today", "Tomorrow", "Yesterday"); null when the label already is the date.
  String? _dateFor(DateTime day, DateTime now) {
    final rel = Fmt.dayLabel(day, now);
    if (rel != 'Today' && rel != 'Tomorrow' && rel != 'Yesterday') return null;
    return '${_wd[day.weekday - 1]} ${day.day} ${_mo[day.month - 1]}';
  }

  void _showEarlier() {
    final c = _scroll;
    if (c == null || !c.hasClients) return;
    final p = c.position;
    final target = math.max(p.minScrollExtent, p.pixels - p.viewportDimension * .7);
    if (Motion.reducedOf(context)) {
      p.jumpTo(target);
    } else {
      p.animateTo(target, duration: Dur.slower, curve: Ease.emphasized);
    }
  }

  List<Widget> _skeleton() => [
    SliverToBoxAdapter(
      key: _nowKey,
      child: NoSignalSkeleton(
        semanticLabel: 'Loading the schedule',
        child: Padding(
          padding: const EdgeInsets.fromLTRB(Sp.gutter, 8, Sp.gutter, 0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const SizedBox(height: 14),
              const SkeletonBlock(width: 132, height: 20, radius: 6),
              const SizedBox(height: 22),
              const SkeletonBlock(height: 128, radius: R.card),
              const SizedBox(height: 12),
              const SkeletonBlock(height: 128, radius: R.card),
              const SizedBox(height: 36),
              const SkeletonBlock(width: 90, height: 20, radius: 6),
              const SizedBox(height: 12),
              for (var i = 0; i < 4; i++)
                SizedBox(
                  height: 72,
                  child: Row(
                    children: [
                      const SkeletonBlock(width: 40, height: 12, radius: 4),
                      const SizedBox(width: 24),
                      Expanded(child: SkeletonLines(lines: 2, widths: [.62 - i * .06, .8], height: 12, gap: 10)),
                    ],
                  ),
                ),
            ],
          ),
        ),
      ),
    ),
  ];

  // Couldn't load, with nothing cached. Offline, the notice above the dock owns the one Retry for this request; this
  // card only says where things stand.
  List<Widget> _failed() => [
    SliverToBoxAdapter(
      key: _nowKey,
      child: Padding(
        padding: const EdgeInsets.only(top: 12),
        child: ValueListenableBuilder<NetState>(
          valueListenable: store.net,
          builder: (context, net, _) => net.online
              ? _StateCard(
                  icon: Icons.signal_cellular_connected_no_internet_0_bar_rounded,
                  title: "Couldn't load the schedule",
                  message: 'Check your connection and try again.',
                  actionLabel: 'Retry',
                  onAction: store.refreshAll,
                )
              : const _StateCard(
                  icon: Icons.wifi_off_rounded,
                  title: "You're offline",
                  message: "Fixtures, live scores and results show up here as soon as you're back online.",
                ),
        ),
      ),
    ),
  ];

  List<Widget> _unpublished() => [
    SliverToBoxAdapter(
      key: _nowKey,
      child: Padding(
        padding: const EdgeInsets.only(top: 12),
        child: _StateCard(
          icon: Icons.calendar_month_rounded,
          iconColor: C.blue,
          title: 'Nothing scheduled yet',
          message: "The URJA 2027 schedule appears here as soon as it's published.",
          actionLabel: 'Check again',
          onAction: store.refreshAll,
        ),
      ),
    ),
  ];
}

/// One considered state for the whole tab (nothing published, couldn't load, offline): an ink2 card at the now anchor
/// with a title, one honest line and, when there is something to do, one action.
class _StateCard extends StatefulWidget {
  const _StateCard({required this.icon, required this.title, required this.message, this.iconColor, this.actionLabel, this.onAction});
  final IconData icon;
  final Color? iconColor;
  final String title, message;
  final String? actionLabel;
  final Future<void> Function()? onAction;
  @override
  State<_StateCard> createState() => _StateCardState();
}

class _StateCardState extends State<_StateCard> {
  bool _busy = false;

  Future<void> _run() async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      await widget.onAction!();
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Semantics(
    container: true,
    child: Container(
      margin: const EdgeInsets.symmetric(horizontal: Sp.gutter),
      padding: const EdgeInsets.fromLTRB(20, 20, 20, 20),
      decoration: ShapeDecoration(color: C.ink2, shape: R.cardShape),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 48,
            height: 48,
            decoration: ShapeDecoration(color: C.ink3, shape: R.chipShape),
            child: Icon(widget.icon, size: 24, color: widget.iconColor ?? C.clay),
          ),
          const SizedBox(height: 20),
          FixedText(widget.title, style: T.displayM, maxLines: 2, overflow: TextOverflow.ellipsis),
          const SizedBox(height: 8),
          Text(widget.message, style: T.body.copyWith(color: C.muted)),
          if (widget.actionLabel != null && widget.onAction != null) ...[
            const SizedBox(height: 20),
            UButton.secondary(widget.actionLabel!, icon: Icons.refresh_rounded, busy: _busy, onPressed: _run),
          ],
        ],
      ),
    ),
  );
}

/// The header: the title row slides up and fades as the list leaves now (1:1 with the first 64 px of scroll, in
/// either direction), the filter bar pins under the top inset, and the list fades into ink below it.
class _CollapsingHeader extends StatelessWidget {
  const _CollapsingHeader({required this.controller, required this.top, required this.chipsH, required this.title, required this.chips});
  final ScrollController controller;
  final double top, chipsH;
  final Widget title;
  final Widget? chips;

  static const double titleH = _LivePageState._titleH;

  /// How far the title has collapsed (0 … [titleH]). Overscroll does not count: a pull-to-refresh at now keeps it open.
  double _collapse() {
    final c = controller;
    if (!c.hasClients || c.positions.length != 1) return 0;
    final p = c.position;
    if (!p.hasContentDimensions || !p.hasPixels) return 0;
    return p.pixels.clamp(p.minScrollExtent, p.maxScrollExtent).abs().clamp(0.0, titleH);
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: controller,
    builder: (context, _) {
      final k = _collapse();
      final fade = (1 - k / 36).clamp(0.0, 1.0);
      return Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          SizedBox(
            height: top + titleH + chipsH - k,
            child: ClipRect(
              child: Stack(
                children: [
                  Positioned.fill(child: ColoredBox(color: C.ink)),
                  Positioned(
                    left: 0,
                    right: 0,
                    top: top + 8 - k,
                    height: 56,
                    child: IgnorePointer(
                      ignoring: fade < .5,
                      child: ExcludeSemantics(excluding: fade < .5, child: Opacity(opacity: fade, child: title)),
                    ),
                  ),
                  if (chips != null) Positioned(left: 0, right: 0, bottom: 0, height: chipsH, child: chips!),
                ],
              ),
            ),
          ),
          // the list fades in under the pinned bar
          IgnorePointer(
            child: SizedBox(
              height: 16,
              width: double.infinity,
              child: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [C.ink, C.ink.withValues(alpha: 0)]),
                ),
              ),
            ),
          ),
        ],
      );
    },
  );
}

// ---------------------------------------------------------------- header
class _Header extends StatefulWidget {
  const _Header({required this.onRefresh});
  final Future<bool> Function() onRefresh;
  @override
  State<_Header> createState() => _HeaderState();
}

class _HeaderState extends State<_Header> with SingleTickerProviderStateMixin {
  late final _spin = AnimationController.unbounded(vsync: this);
  bool _busy = false;

  @override
  void dispose() {
    _spin.dispose();
    super.dispose();
  }

  Future<void> _refresh() async {
    if (_busy) return;
    _busy = true;
    final reduced = Motion.reducedOf(context);
    // one full turn per 700 ms while the request runs, then settle on the next whole turn
    if (!reduced) {
      final from = _spin.value;
      unawaited(_spin.animateWith(_LinearSpin(from)));
    }
    final ok = await widget.onRefresh();
    _busy = false;
    if (!mounted) return;
    if (!reduced) {
      final target = _spin.value.ceilToDouble() + (_spin.value % 1 > .6 ? 1 : 0);
      unawaited(_spin.springTo(target, Spring.snap, velocity: 1.4));
    }
    if (!ok) Toast.show("Couldn't refresh. Check your connection.", icon: Icons.signal_cellular_connected_no_internet_0_bar_rounded, iconColor: C.clay);
  }

  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    return Padding(
      padding: const EdgeInsets.fromLTRB(Sp.gutter, 0, 4, 0),
      child: SizedBox(
        height: 56,
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.center,
          children: [
            Semantics(header: true, child: FixedText('Live', style: T.displayXL)),
            const SizedBox(width: 12),
            Expanded(
              child: Align(
                alignment: Alignment.centerRight,
                child: ValueListenableBuilder<NetState>(
                  valueListenable: store.net,
                  builder: (context, net, _) {
                    final at = net.lastSync;
                    if (at == null) return const SizedBox.shrink();
                    return EverySecond(
                      builder: (context, _) {
                        final age = DateTime.now().difference(at);
                        final sem = 'Updated ${Fmt.ago(age)}';
                        return Semantics(
                          label: sem,
                          excludeSemantics: true,
                          child: age.inHours >= 1
                              ? Text(
                                  sem,
                                  style: T.bodyS.copyWith(color: C.muted),
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                )
                              : Text.rich(
                                  TextSpan(
                                    children: [
                                      TextSpan(
                                        text: 'Updated ',
                                        style: T.bodyS.copyWith(color: C.muted),
                                      ),
                                      TextSpan(
                                        text: Fmt.clock(age),
                                        style: T.mono.copyWith(color: C.muted),
                                      ),
                                    ],
                                  ),
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                ),
                        );
                      },
                    );
                  },
                ),
              ),
            ),
            Pressable(
              onTap: _refresh,
              semanticLabel: 'Refresh scores',
              haptic: PressHaptic.light,
              child: SizedBox.square(
                dimension: 48,
                child: Center(
                  child: AnimatedBuilder(
                    animation: _spin,
                    builder: (context, child) => Transform.rotate(angle: _spin.value * 2 * math.pi, child: child),
                    child: Icon(Icons.refresh_rounded, size: 22, color: C.paper),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Unbounded linear rotation (turns per second) for the refresh glyph while a request runs.
class _LinearSpin extends Simulation {
  _LinearSpin(this.from);
  final double from;
  static const turnsPerSecond = 1 / .7;
  @override
  double x(double time) => from + time * turnsPerSecond;
  @override
  double dx(double time) => turnsPerSecond;
  @override
  bool isDone(double time) => false;
}

// ---------------------------------------------------------------- filter bar
class _FilterBar extends StatefulWidget {
  const _FilterBar({required this.sports, required this.live, required this.selected, required this.onSelect});
  final List<Sport> sports;

  /// Live fixtures per sport. Liveness is shown by the list (rose card lines and row bars), never as a mark on a chip:
  /// the count only goes into the chip's semantics ("Basketball, 1 live").
  final Map<String, int> live;
  final String? selected;
  final ValueChanged<String?> onSelect;
  @override
  State<_FilterBar> createState() => _FilterBarState();
}

class _FilterBarState extends State<_FilterBar> with TickerProviderStateMixin {
  final _row = GlobalKey();
  final _keys = <String, GlobalKey>{};
  late final _x = AnimationController.unbounded(vsync: this);
  late final _w = AnimationController.unbounded(vsync: this);
  bool _placed = false;
  final _scroll = ScrollController();

  /// How much of each edge fade is on (0..1): only where chips are scrolled out of view on that side.
  final _edges = ValueNotifier<(double, double)>((0, 0));

  static const _leadFade = 16.0, _trailFade = 48.0;

  bool _onScrollMetrics(ScrollMetrics m) {
    final lead = (m.pixels - m.minScrollExtent).clamp(0.0, _leadFade) / _leadFade;
    final trail = (m.maxScrollExtent - m.pixels).clamp(0.0, _trailFade) / _trailFade;
    _edges.value = (lead, trail);
    return false;
  }

  static const _style = TextStyle(fontFamily: 'DMSans', fontSize: 15, height: 1.2, fontVariations: [FontVariation('wght', 600), FontVariation('opsz', 15)]);

  GlobalKey _key(String id) => _keys.putIfAbsent(id, () => GlobalKey(debugLabel: 'chip-$id'));

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _place(animate: false));
  }

  @override
  void didUpdateWidget(_FilterBar old) {
    super.didUpdateWidget(old);
    if (old.selected != widget.selected || !listEquals([for (final s in old.sports) s.id], [for (final s in widget.sports) s.id])) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _place(animate: _placed));
    }
  }

  @override
  void dispose() {
    _x.dispose();
    _w.dispose();
    _scroll.dispose();
    _edges.dispose();
    super.dispose();
  }

  /// Moves the underline under the selected chip's text (two springs on `glide`) and brings the chip into view.
  void _place({required bool animate}) {
    if (!mounted) return;
    final chip = _keys[widget.selected ?? '*']?.currentContext?.findRenderObject() as RenderBox?;
    final row = _row.currentContext?.findRenderObject() as RenderBox?;
    if (chip == null || row == null || !chip.attached) return;
    final x = chip.localToGlobal(Offset.zero, ancestor: row).dx;
    final w = chip.size.width;
    final reduced = Motion.reducedOf(context);
    if (!animate || reduced) {
      _x.value = x;
      _w.value = w;
    } else {
      _x.springTo(x, Spring.glide);
      _w.springTo(w, Spring.glide);
    }
    _placed = true;
    final ctx = _keys[widget.selected ?? '*']?.currentContext;
    if (ctx != null && animate) {
      Scrollable.ensureVisible(ctx, alignment: .5, duration: reduced ? Duration.zero : Dur.slow, curve: Ease.emphasized);
    }
  }

  @override
  Widget build(BuildContext context) {
    final accent = Accent.of(context);
    Widget chip(String id, String label) {
      final on = (widget.selected ?? '*') == id;
      final live = id == '*' ? 0 : (widget.live[id] ?? 0);
      return Pressable(
        onTap: () => widget.onSelect(id == '*' ? null : id),
        selected: on,
        semanticLabel: id == '*' ? 'All sports' : (live > 0 ? '$label, $live live' : label),
        excludeSemantics: true,
        scale: .94,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 10),
          child: Center(
            child: AnimatedDefaultTextStyle(
              duration: Dur.base,
              curve: Ease.standard,
              style: _style.copyWith(color: on ? C.paper : C.muted),
              child: Text(label, key: _key(id), textScaler: TextScaler.noScaling),
            ),
          ),
        ),
      );
    }

    // edge fades (16 px leading, 48 px trailing) only on a side with chips out of view, so the overflow reads as "more"
    // and the last chip is never dimmed once it is scrolled in
    return NotificationListener<ScrollMetricsNotification>(
      onNotification: (n) => _onScrollMetrics(n.metrics),
      child: NotificationListener<ScrollNotification>(
        onNotification: (n) => _onScrollMetrics(n.metrics),
        child: ValueListenableBuilder<(double, double)>(
          valueListenable: _edges,
          builder: (context, edges, child) => ShaderMask(
            blendMode: BlendMode.dstIn,
            shaderCallback: (r) => LinearGradient(
              colors: [Color.fromRGBO(0, 0, 0, 1 - edges.$1), const Color(0xFF000000), const Color(0xFF000000), Color.fromRGBO(0, 0, 0, 1 - edges.$2)],
              stops: [0, _leadFade / r.width, 1 - _trailFade / r.width, 1],
            ).createShader(r),
            child: child,
          ),
          child: SingleChildScrollView(
            controller: _scroll,
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: Sp.gutter - 10),
            child: Stack(
              key: _row,
              children: [
                Row(children: [chip('*', 'All'), for (final s in widget.sports) chip(s.id, s.name)]),
                Positioned(
                  left: 0,
                  bottom: 6,
                  child: AnimatedBuilder(
                    animation: Listenable.merge([_x, _w]),
                    builder: (context, _) => Transform.translate(
                      offset: Offset(_x.value, 0),
                      child: Container(
                        width: math.max(0, _w.value),
                        height: 2,
                        decoration: BoxDecoration(color: _placed ? accent : Colors.transparent, borderRadius: BorderRadius.circular(1)),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _FilterSkeleton extends StatelessWidget {
  const _FilterSkeleton();
  @override
  Widget build(BuildContext context) => const NoSignalSkeleton(
    child: Padding(
      padding: EdgeInsets.symmetric(horizontal: Sp.gutter),
      child: Row(
        children: [
          SkeletonBlock(width: 24, height: 12, radius: 4),
          SizedBox(width: 24),
          SkeletonBlock(width: 58, height: 12, radius: 4),
          SizedBox(width: 24),
          SkeletonBlock(width: 64, height: 12, radius: 4),
          SizedBox(width: 24),
          SkeletonBlock(width: 70, height: 12, radius: 4),
        ],
      ),
    ),
  );
}

// ---------------------------------------------------------------- now
class _NowSection extends StatelessWidget {
  const _NowSection({required this.schedule, required this.sportName, required this.channel, required this.hasEarlier, required this.onEarlier});
  final LiveSchedule schedule;
  final String? sportName;
  final List<String>? channel;
  final bool hasEarlier;
  final VoidCallback onEarlier;

  @override
  Widget build(BuildContext context) {
    final live = schedule.live;
    final next = schedule.next;
    final name = sportName?.toLowerCase();
    final String title;
    if (live.isNotEmpty) {
      title = 'On air now';
    } else if (schedule.isEmpty) {
      title = 'No $name fixtures yet';
    } else {
      title = name == null ? 'Nothing on air right now' : 'No $name on air right now';
    }
    return Padding(
      padding: const EdgeInsets.only(top: 4),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(Sp.gutter, 0, 4, 4),
            child: SizedBox(
              height: 48,
              child: Row(
                children: [
                  Expanded(
                    child: Semantics(
                      header: true,
                      child: FixedText(
                        title,
                        style: T.displayS.copyWith(color: live.isEmpty ? C.muted : C.paper),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                  ),
                  if (hasEarlier)
                    UButton.text('Earlier', icon: Icons.north_rounded, color: C.muted, onPressed: onEarlier, semanticLabel: 'Show earlier results'),
                ],
              ),
            ),
          ),
          for (var i = 0; i < live.length; i++)
            Padding(
              padding: EdgeInsets.fromLTRB(Sp.gutter, i == 0 ? 0 : 12, Sp.gutter, 0),
              child: LiveCard(live[i].id, key: ValueKey('card-${live[i].id}'), channel: channel),
            ),
          if (live.isEmpty && next != null)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: Sp.gutter),
              child: LiveCard(next.id, key: ValueKey('card-${next.id}')),
            ),
          if (live.isEmpty && next == null && !schedule.isEmpty)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: Sp.gutter),
              child: Text(
                name == null ? 'New fixtures appear here as soon as they are published.' : 'No more $name fixtures are scheduled yet.',
                style: T.bodyS.copyWith(color: C.muted),
              ),
            ),
          const SizedBox(height: 20),
        ],
      ),
    );
  }
}

/// "Now" (with an arrow toward it) whenever the now section is out of view; it widens into the end of the filter bar on
/// `glide`.
class _NowCapsule extends StatefulWidget {
  const _NowCapsule({required this.controller, required this.onTap});
  final ScrollController controller;
  final VoidCallback onTap;
  @override
  State<_NowCapsule> createState() => _NowCapsuleState();
}

class _NowCapsuleState extends State<_NowCapsule> with SingleTickerProviderStateMixin {
  late final _show = AnimationController.unbounded(vsync: this);
  int _dir = 0; // -1: now is below (we're in earlier results), +1: now is above, 0: hidden

  @override
  void initState() {
    super.initState();
    widget.controller.addListener(_onScroll);
  }

  @override
  void didUpdateWidget(_NowCapsule old) {
    super.didUpdateWidget(old);
    if (old.controller != widget.controller) {
      old.controller.removeListener(_onScroll);
      widget.controller.addListener(_onScroll);
    }
  }

  @override
  void dispose() {
    widget.controller.removeListener(_onScroll);
    _show.dispose();
    super.dispose();
  }

  void _onScroll() {
    final c = widget.controller;
    if (!c.hasClients || c.positions.length != 1) return;
    final p = c.position;
    final vp = p.viewportDimension;
    final d = p.pixels < -vp * .6 ? -1 : (p.pixels > vp * 1.1 ? 1 : 0);
    if (d == _dir) return;
    final reduced = Motion.reducedOf(context);
    if (d != 0) setState(() => _dir = d);
    _show.springTo(d == 0 ? 0 : 1, Spring.glide, reduced: reduced).whenCompleteOrCancel(() {
      if (mounted && d == 0 && _show.value < .01) setState(() => _dir = 0);
    });
    if (d == 0) _dir = 0;
  }

  @override
  Widget build(BuildContext context) {
    final accent = Accent.of(context);
    // at the end of the pinned filter bar: the chips give it room (their trailing fade meets it), so it never covers
    // a row of the list, and it shares no spot with the "Earlier" button
    return AnimatedBuilder(
      animation: _show,
      builder: (context, child) {
        final t = _show.value;
        if (t <= .01) return const SizedBox.shrink();
        return ClipRect(
          child: Align(
            alignment: Alignment.centerLeft,
            widthFactor: t.clamp(0.0, 1.0),
            child: Opacity(opacity: t.clamp(0.0, 1.0), child: child),
          ),
        );
      },
      child: Padding(
        padding: const EdgeInsets.only(left: 4, right: Sp.gutter - 4),
        child: Pressable(
          onTap: widget.onTap,
          semanticLabel: 'Back to now',
          haptic: PressHaptic.light,
          child: Center(
            widthFactor: 1,
            child: Container(
              height: 36,
              padding: const EdgeInsets.only(left: 10, right: 14),
              decoration: ShapeDecoration(color: accent, shape: R.stadium),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(_dir < 0 ? Icons.south_rounded : Icons.north_rounded, size: 18, color: C.onAccent),
                  const SizedBox(width: 4),
                  Text('Now', style: T.label.copyWith(color: C.onAccent, fontSize: 14), textScaler: TextScaler.noScaling),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

// ---------------------------------------------------------------- day headers
class _DayHeader extends StatelessWidget {
  const _DayHeader({required this.label, this.date, this.topGap = 24});
  final String label;
  final String? date;
  final double topGap;
  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.fromLTRB(Sp.gutter, topGap, Sp.gutter, 0),
    child: SizedBox(
      height: 44,
      child: _DayLabel(label: label, date: date),
    ),
  );
}

class _DayLabel extends StatelessWidget {
  const _DayLabel({required this.label, this.date});
  final String label;
  final String? date;
  @override
  Widget build(BuildContext context) => Semantics(
    header: true,
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.center,
      children: [
        Flexible(
          child: FixedText(label, style: T.displayS, maxLines: 1, overflow: TextOverflow.ellipsis),
        ),
        if (date != null) ...[
          const SizedBox(width: 10),
          Flexible(
            child: Padding(
              padding: const EdgeInsets.only(top: 3),
              child: Text(
                date!,
                style: T.bodyS.copyWith(color: C.muted),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
            ),
          ),
        ],
      ],
    ),
  );
}

class _StickyDay extends SliverPersistentHeaderDelegate {
  _StickyDay({required this.label, this.date});
  final String label;
  final String? date;
  @override
  double get minExtent => 52;
  @override
  double get maxExtent => 52;
  @override
  Widget build(BuildContext context, double shrinkOffset, bool overlapsContent) => SizedBox(
    // the header's child gets loose constraints inside a SliverMainAxisGroup: fill the extent explicitly
    height: maxExtent,
    child: ColoredBox(
      color: C.ink,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(Sp.gutter, 8, Sp.gutter, 0),
        child: _DayLabel(label: label, date: date),
      ),
    ),
  );
  @override
  bool shouldRebuild(_StickyDay old) => old.label != label || old.date != date;
}
