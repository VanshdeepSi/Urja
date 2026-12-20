import 'package:material_ui/material_ui.dart';

import '../../app/routes.dart';
import '../../core/format.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../data/models.dart';
import '../../data/store.dart';
import '../../ui/buttons.dart';
import '../../ui/fixture_row.dart';
import '../../ui/pressable.dart';
import '../../ui/segmented.dart';
import '../../ui/skeleton.dart';
import '../../ui/tab_scroll.dart';
import '../../ui/toast.dart';
import '../../ui/tune_refresh.dart';
import 'live_card.dart';

/// The schedule split around now. Pure: built from (merged) fixtures and the server-corrected clock.
@immutable
class LiveSchedule {
  const LiveSchedule({required this.earlier, required this.live, required this.upcoming, this.next, this.total = 0});

  /// Finished fixtures and past cancellations, grouped by day in time order.
  final List<DayGroup<Fixture>> earlier;

  /// On air now, by start time.
  final List<Fixture> live;

  /// Scheduled fixtures and future cancellations, grouped by day.
  final List<DayGroup<Fixture>> upcoming;

  /// The first scheduled fixture, shown in Live when the field is quiet.
  final Fixture? next;

  /// Fixtures in this view (after the filter).
  final int total;

  bool get isEmpty => total == 0;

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
    return LiveSchedule(
      earlier: Fmt.groupByDay(earlier, (f) => f.startsAt, now),
      live: live,
      upcoming: Fmt.groupByDay(upcoming, (f) => f.startsAt, now),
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

enum _View {
  live('Live'),
  schedule('Schedule'),
  results('Results');

  const _View(this.label);
  final String label;
}

class LivePage extends StatefulWidget {
  const LivePage({super.key});

  /// Score-only polls update the affected card or row without rebuilding the fixture lists.
  @visibleForTesting
  static int debugScheduleBuilds = 0;

  @override
  State<LivePage> createState() => _LivePageState();
}

class _LivePageState extends State<LivePage> {
  late final AppStore store = AppScope.of(context);
  final _scroll = ScrollController();
  late final Listenable _schedule = Listenable.merge([store.fixtures, store.sports, store.publicLoad, store.liveCount]);
  _View _view = _View.live;
  String? _sport;
  bool _refreshing = false;

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  void _changeView(_View view) {
    if (view == _view) return;
    if (_scroll.hasClients) _scroll.jumpTo(0);
    setState(() => _view = view);
  }

  void _changeSport(String? sport) {
    if (sport == _sport) return;
    if (_scroll.hasClients) _scroll.jumpTo(0);
    setState(() => _sport = sport);
  }

  Future<void> _refresh() async {
    if (_refreshing) return;
    setState(() => _refreshing = true);
    try {
      final ok = await store.refreshAll();
      if (mounted && !ok) Toast.show("Couldn't refresh. Check your connection.", icon: Icons.error_outline_rounded, iconColor: C.clay);
    } finally {
      if (mounted) setState(() => _refreshing = false);
    }
  }

  @override
  Widget build(BuildContext context) => ValueListenableBuilder<AppTab>(
    valueListenable: store.dock.tab,
    builder: (context, tab, child) => HeroMode(enabled: tab == AppTab.live, child: child!),
    child: TabScroll(
      tab: AppTab.live,
      controller: _scroll,
      builder: (context, controller) => SafeArea(
        bottom: false,
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(Sp.gutter, 4, 8, 4),
              child: Row(
                children: [
                  Expanded(child: Semantics(header: true, child: FixedText('Live', style: T.displayL))),
                  Pressable(
                    onTap: Routes.openLeaderboard,
                    semanticLabel: 'Leaderboard',
                    excludeSemantics: true,
                    child: SizedBox(
                      height: 48,
                      child: Row(children: [
                        Icon(Icons.leaderboard_rounded, size: 20, color: C.gold),
                        const SizedBox(width: 6),
                        Text('Leaderboard', style: T.label),
                      ]),
                    ),
                  ),
                  Pressable(
                    onTap: _refreshing ? null : _refresh,
                    semanticLabel: 'Refresh scores',
                    excludeSemantics: true,
                    haptic: PressHaptic.light,
                    child: SizedBox.square(
                      dimension: 48,
                      child: Center(
                        child: _refreshing
                            ? SizedBox.square(dimension: 18, child: CircularProgressIndicator(strokeWidth: 2, color: C.muted))
                            : Icon(Icons.refresh_rounded, size: 22, color: C.paper),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: Sp.gutter),
              child: USegmented<_View>(
                values: _View.values,
                value: _view,
                label: (view) => view.label,
                onChanged: _changeView,
              ),
            ),
            Expanded(
              child: ListenableBuilder(
                listenable: _schedule,
                builder: (context, _) {
                  LivePage.debugScheduleBuilds++;
                  final all = [for (final f in store.fixtures.value) store.fixture(f.id) ?? f];
                  final sports = sportsWithFixtures(store.sports.value, all, liveFirst: true);
                  final sport = sports.any((s) => s.id == _sport) ? _sport : null;
                  final schedule = LiveSchedule.of(all, store.clock.now(), sportId: sport);
                  return Column(
                    children: [
                      if (sports.isNotEmpty)
                        _SportFilter(sports: sports, selected: sport, onChanged: _changeSport, fixtures: all),
                      Expanded(
                        child: TuneRefresh(
                          top: 1,
                          onRefresh: _refresh,
                          child: CustomScrollView(
                            controller: controller,
                            slivers: [
                              const SliverToBoxAdapter(child: SizedBox(height: 10)),
                              ..._content(schedule, all.isEmpty, sport == null),
                              const TabBottomSpace(),
                            ],
                          ),
                        ),
                      ),
                    ],
                  );
                },
              ),
            ),
          ],
        ),
      ),
    ),
  );

  List<Widget> _content(LiveSchedule schedule, bool allEmpty, bool showSport) {
    if (allEmpty) {
      switch (store.publicLoad.value) {
        case Load.loading:
          return [
            const SliverToBoxAdapter(
              child: NoSignalSkeleton(
                semanticLabel: 'Loading fixtures',
                child: Padding(
                  padding: EdgeInsets.symmetric(horizontal: Sp.gutter),
                  child: Column(children: [
                    SkeletonBlock(height: 124, radius: R.card),
                    SizedBox(height: 10),
                    SkeletonBlock(height: 124, radius: R.card),
                  ]),
                ),
              ),
            ),
          ];
        case Load.error:
          return [
            SliverToBoxAdapter(
              child: ValueListenableBuilder<NetState>(
                valueListenable: store.net,
                builder: (context, net, _) => net.online
                    ? _LiveMessage("Couldn't load fixtures", action: 'Retry', onAction: _refresh)
                    : const _LiveMessage("You're offline"),
              ),
            ),
          ];
        default:
          return [const SliverToBoxAdapter(child: _LiveMessage('The fixture list hasn’t been published yet.'))];
      }
    }

    switch (_view) {
      case _View.live:
        if (schedule.live.isNotEmpty) {
          final channel = schedule.live.length > 1 ? [for (final f in schedule.live) f.id] : null;
          return [
            SliverPadding(
              padding: const EdgeInsets.symmetric(horizontal: Sp.gutter),
              sliver: SliverList.builder(
                itemCount: schedule.live.length,
                itemBuilder: (context, i) {
                  final f = schedule.live[i];
                  return Padding(
                    key: ValueKey(f.id),
                    padding: EdgeInsets.only(top: i == 0 ? 0 : 10),
                    child: LiveCard(f.id, channel: channel),
                  );
                },
              ),
            ),
          ];
        }
        final next = schedule.next;
        return [
          SliverToBoxAdapter(
            child: _LiveMessage(
              'No matches live right now',
              action: next == null && schedule.earlier.isNotEmpty ? 'View results' : null,
              onAction: () => _changeView(_View.results),
            ),
          ),
          if (next != null)
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(Sp.gutter, 4, Sp.gutter, 0),
                child: LiveCard(next.id),
              ),
            ),
        ];
      case _View.schedule:
        return _groups(schedule.upcoming, showSport: showSport, empty: 'No upcoming fixtures.');
      case _View.results:
        return _groups(schedule.earlier.reversed, showSport: showSport, newestFirst: true, empty: 'No results yet.');
    }
  }

  List<Widget> _groups(Iterable<DayGroup<Fixture>> groups, {required bool showSport, bool newestFirst = false, required String empty}) {
    if (groups.isEmpty) return [SliverToBoxAdapter(child: _LiveMessage(empty))];
    return [
      for (final day in groups) ...[
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(Sp.gutter, 10, Sp.gutter, 2),
            child: Semantics(header: true, child: Text(day.label, style: T.bodyStrong)),
          ),
        ),
        SliverList.builder(
          itemCount: day.items.length,
          itemBuilder: (context, i) {
            final match = day.items[newestFirst ? day.items.length - i - 1 : i];
            return FixtureRow(match.id, key: ValueKey(match.id), showSport: showSport);
          },
        ),
        const SliverToBoxAdapter(child: SizedBox(height: 12)),
      ],
    ];
  }
}

class _SportFilter extends StatelessWidget {
  const _SportFilter({required this.sports, required this.selected, required this.onChanged, required this.fixtures});
  final List<Sport> sports;
  final String? selected;
  final ValueChanged<String?> onChanged;
  final List<Fixture> fixtures;

  @override
  Widget build(BuildContext context) {
    final counts = <String, int>{};
    for (final f in fixtures) {
      if (f.isLive) counts.update(f.sportId, (count) => count + 1, ifAbsent: () => 1);
    }
    Widget option(String label, String? id) {
      final count = counts[id] ?? 0;
      final active = selected == id;
      return Padding(
        padding: const EdgeInsets.only(right: 4),
        child: Pressable(
          onTap: () => onChanged(id),
          selected: active,
          haptic: active ? PressHaptic.none : PressHaptic.selection,
          semanticLabel: count == 0 ? label : '$label, $count live',
          excludeSemantics: true,
          child: Container(
            constraints: const BoxConstraints(minHeight: 48),
            alignment: Alignment.center,
            padding: const EdgeInsets.symmetric(horizontal: 12),
            decoration: BoxDecoration(border: Border(bottom: BorderSide(width: 2, color: active ? Accent.of(context) : Colors.transparent))),
            child: Text(label, style: T.label.copyWith(color: active ? C.paper : C.muted)),
          ),
        ),
      );
    }

    return Padding(
      padding: const EdgeInsets.only(top: 4),
      child: SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: Sp.gutter - 12),
        child: Row(children: [
          option('All sports', null),
          for (final sport in sports) option(sport.name, sport.id),
        ]),
      ),
    );
  }
}

class _LiveMessage extends StatelessWidget {
  const _LiveMessage(this.label, {this.action, this.onAction});
  final String label;
  final String? action;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(Sp.gutter, 6, Sp.gutter, 12),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: T.bodyS.copyWith(color: C.muted)),
        if (action != null) UButton.text(action!, onPressed: onAction),
      ],
    ),
  );
}
