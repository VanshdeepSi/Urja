// Up next, APP_DESIGN.md §6.2.4: the title with "Full schedule" (Live at now), then three FixtureRows. Live fixtures
// are On Air's, and the fixture featured as "Next on URJA" is skipped. Everything else shows in order, so the list is
// literally what is next. Days get a quiet label whenever the rows span more than one ("Today", "Tomorrow").
// Only fixtures that haven't reached their start time: a scheduled fixture past its start is "awaiting kick-off" (On
// Air's Next card and Live say so); as a bare "09:21" row here it would read as upcoming or missed. The list
// re-evaluates at the next start time.
import 'dart:async';
import 'package:material_ui/material_ui.dart';
import '../../app/routes.dart';
import '../../core/format.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../data/store.dart';
import '../../ui/fixture_row.dart';
import '../../ui/section_title.dart';
import '../../ui/skeleton.dart';
import 'home_page.dart';

class UpNext extends StatefulWidget {
  const UpNext({super.key});
  @override
  State<UpNext> createState() => _UpNextState();
}

class _UpNextState extends State<UpNext> {
  Timer? _atStart;
  DateTime? _armedFor;

  @override
  void dispose() {
    _atStart?.cancel();
    super.dispose();
  }

  /// Rebuilds just after [at] (the soonest shown row's start), when that row leaves the list.
  void _arm(DateTime? at, DateTime now) {
    if (at == _armedFor) return;
    _armedFor = at;
    _atStart?.cancel();
    _atStart = null;
    if (at == null) return;
    final wait = at.difference(now) + const Duration(milliseconds: 500);
    // far-off starts: look again in an hour (fixtures refresh in between anyway)
    _atStart = Timer(wait > const Duration(hours: 1) ? const Duration(hours: 1) : wait, () {
      if (!mounted) return;
      _armedFor = null;
      setState(() {});
    });
  }

  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    return ListenableBuilder(
      listenable: Listenable.merge([store.fixtures, store.liveCount, store.publicLoad, store.me]),
      builder: (context, _) {
        final load = store.publicLoad.value;
        final none = store.fixtures.value.isEmpty;
        // nothing published, or the schedule couldn't load: On Air's card says so (one Retry for the one request)
        if (none && load != Load.loading) return const SizedBox.shrink();
        // the title's 12 px of air below its line is the title gap; the rows' own air is trimmed (TrimAir)
        final title = SectionTitle('Up next', action: 'Full schedule', padding: const EdgeInsets.fromLTRB(Sp.gutter, 0, 4, 0),
            onAction: () => Routes.switchTab(AppTab.live, toNow: true));
        Widget body;
        var rowCount = 0;
        if (none && load == Load.loading) {
          rowCount = 3;
          body = const NoSignalSkeleton(semanticLabel: 'Loading the schedule', child: Column(children: [_RowSkeleton(), _RowSkeleton(), _RowSkeleton()]));
        } else {
          // Only the fixture already on the big card is skipped. The one in the Your-call strip stays: "Up next"
          // is the schedule in order, and leaving the soonest match out made the list wrong.
          final skip = {nextOnAir(store)?.id};
          final now = store.clock.now();
          final rows = [for (final f in store.upcoming) if (!skip.contains(f.id) && f.startsAt.isAfter(now)) f].take(3).toList();
          _arm(rows.isEmpty ? null : rows.first.startsAt, now);
          if (rows.isEmpty) {
            body = Padding(
              padding: const EdgeInsets.symmetric(horizontal: Sp.gutter),
              child: Text('Nothing else is scheduled yet. Results and the full schedule are on Live.', style: T.body.copyWith(color: C.muted)),
            );
          } else {
            rowCount = rows.length;
            final today = Fmt.dayOf(now);
            final groups = Fmt.groupByDay(rows, (f) => f.startsAt, now);
            body = Column(children: [
              for (final g in groups) ...[
                if (g.day != today || groups.length > 1)
                  Padding(
                    // first in the list: the trimmed air puts it 12 under the title, like any content
                    padding: EdgeInsets.fromLTRB(Sp.gutter, g == groups.first ? _rowAir : 8, Sp.gutter, 0),
                    child: Align(alignment: Alignment.centerLeft, child: Semantics(header: true, child: Text(g.label, style: T.label.copyWith(color: C.muted)))),
                  ),
                for (final f in g.items) FixtureRow(f.id, key: ValueKey(f.id)),
              ],
            ]);
          }
        }
        return HomeSection(
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            title,
            // the 72 px rows carry ~12 px of air above and below their text: measure the section from what shows
            TrimAir(
              top: rowCount > 0 ? _rowAir : 0,
              // measured to the meta line's baseline, like a tile's edge; a lone row keeps 60 px of tap target
              bottom: rowCount > 1 ? _lastRowAir : (rowCount == 1 ? _rowAir : 0),
              child: AnimatedSize(
                duration: const Duration(milliseconds: 360),
                curve: Curves.easeOutCubic,
                alignment: Alignment.topCenter,
                clipBehavior: Clip.none,
                child: body,
              ),
            ),
          ]),
        );
      },
    );
  }
}

/// The air a 72 px FixtureRow keeps above its title (and below its meta line).
const double _rowAir = 12;
/// The air below the last row's meta baseline (the line box's descender space included), so the next section's gap
/// measures like the gaps after the Your-call card and the sport tiles.
const double _lastRowAir = 17;

class _RowSkeleton extends StatelessWidget {
  const _RowSkeleton();
  @override
  Widget build(BuildContext context) => const SizedBox(
        height: 72,
        child: Padding(
          padding: EdgeInsets.symmetric(horizontal: Sp.gutter),
          child: Row(children: [
            SizedBox(width: 64, child: Align(alignment: Alignment.centerLeft, child: SkeletonBlock(width: 40, height: 12, radius: 4))),
            Expanded(
              child: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.start, children: [
                SkeletonBlock(width: 170, height: 18, radius: 4),
                SizedBox(height: 8),
                SkeletonBlock(width: 120, height: 12, radius: 4),
              ]),
            ),
          ]),
        ),
      );
}
