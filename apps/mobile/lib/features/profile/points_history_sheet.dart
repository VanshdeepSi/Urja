// PointsHistorySheet (APP_DESIGN.md §6.6): the total, then one row per award, newest first:
//   "+25 · Strikers vs Royals · winner and margin · Yesterday 18:40"
// A pick's winner and margin rows are one line; pick rows open the match.
import 'dart:async';
import 'package:material_ui/material_ui.dart';
import '../../app/routes.dart';
import '../../core/format.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../data/models.dart';
import '../../data/store.dart';
import '../../ui/empty_state.dart';
import '../../ui/odometer.dart';
import '../../ui/pressable.dart';
import '../../ui/sheet_scaffold.dart';
import '../../ui/skeleton.dart';

/// One line of history.
class PointsLine {
  const PointsLine({required this.delta, required this.title, required this.what, required this.at, this.fixtureId});
  final int delta;
  final String title, what;
  final DateTime at;
  /// Set for pick awards (the row opens the match).
  final String? fixtureId;
}

/// Ledger entries (newest first) → lines, merging a pick's winner and margin awards into one.
List<PointsLine> pointsLines(List<PointsEntry> entries, {String Function(String ref)? titleFor}) {
  final out = <PointsLine>[];
  final used = <int>{};
  for (var i = 0; i < entries.length; i++) {
    if (used.contains(i)) continue;
    final e = entries[i];
    if (e.isPick && e.ref != null) {
      var winner = e.reason == 'winner' ? e.delta : 0, margin = e.reason == 'margin' ? e.delta : 0;
      for (var j = i + 1; j < entries.length; j++) {
        final o = entries[j];
        if (!used.contains(j) && o.isPick && o.ref == e.ref && o.reason != e.reason) {
          used.add(j);
          if (o.reason == 'winner') winner += o.delta;
          if (o.reason == 'margin') margin += o.delta;
          break;
        }
      }
      final what = winner != 0 && margin != 0 ? 'winner and margin' : margin != 0 ? 'margin' : 'winner';
      out.add(PointsLine(delta: winner + margin, title: e.refLabel ?? titleFor?.call(e.ref!) ?? 'Your call', what: what, at: e.at, fixtureId: e.ref));
      continue;
    }
    final what = switch (e.reason) {
      'checkin' => 'check-in',
      'stamp' => 'stamp',
      'redeem' => 'redeemed',
      _ => 'adjustment',
    };
    out.add(PointsLine(delta: e.delta, title: e.refLabel ?? (e.reason == 'adjustment' ? 'From the organisers' : 'Points'), what: what, at: e.at));
  }
  return out;
}

class PointsHistorySheet extends StatefulWidget {
  const PointsHistorySheet({super.key});
  @override
  State<PointsHistorySheet> createState() => _PointsHistorySheetState();
}

class _PointsHistorySheetState extends State<PointsHistorySheet> {
  late final AppStore store = AppScope.of(context);
  bool _init = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_init) return;
    _init = true;
    if (store.signedIn) unawaited(store.refreshMeIfStale());
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: Listenable.merge([store.points, store.me, store.session, store.meLoad]),
      builder: (context, _) {
        if (!store.signedIn) {
          return SheetScaffold(
            title: 'Points',
            child: EmptyState(
              title: 'Sign in to see your points',
              message: 'Your calls, check-ins and points are saved to your account.',
              actionLabel: 'Sign in',
              onAction: () => Routes.openSignIn(reason: 'Sign in to see your points'),
            ),
          );
        }
        final p = store.points.value;
        final total = p?.total ?? store.me.value?.points ?? 0;
        final lines = p == null
            ? null
            : pointsLines(p.entries, titleFor: (ref) => store.fixture(ref)?.title ?? 'Your call');
        final now = store.clock.now();
        return SheetScaffold.slivers(
          title: 'Points',
          slivers: [
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(Sp.gutter, 0, Sp.gutter, 20),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
                    Odometer(total, style: T.scoreXL.copyWith(color: C.gold, fontSize: 56)),
                    const SizedBox(width: 8),
                    Padding(padding: const EdgeInsets.only(bottom: 6), child: Text('pts', style: T.label.copyWith(color: C.gold, fontSize: 15))),
                  ]),
                  const SizedBox(height: 8),
                  Text('+5 check-in · +10 winner · +15 margin', style: T.bodyS.copyWith(color: C.muted)),
                ]),
              ),
            ),
            if (lines == null && store.meLoad.value == Load.error)
              SliverToBoxAdapter(child: InlineError(onRetry: store.refreshMe))
            else if (lines == null)
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: Sp.gutter),
                  child: NoSignalSkeleton(
                    child: Column(children: [
                      for (var i = 0; i < 4; i++)
                        const Padding(padding: EdgeInsets.only(bottom: 8), child: SkeletonBlock(height: 64, radius: R.tile)),
                    ]),
                  ),
                ),
              )
            else if (lines.isEmpty)
              SliverToBoxAdapter(
                child: EmptyState(
                  title: 'No points yet',
                  message: 'Call a winner on Predict for +10, and the exact margin for +15 more. Each era stamp on your pass is +5.',
                  actionLabel: 'Make a call',
                  onAction: () => Routes.switchTab(AppTab.predict),
                ),
              )
            else
              SliverList.builder(
                itemCount: lines.length,
                itemBuilder: (context, i) => _Row(line: lines[i], now: now),
              ),
          ],
        );
      },
    );
  }
}

class _Row extends StatelessWidget {
  const _Row({required this.line, required this.now});
  final PointsLine line;
  final DateTime now;

  @override
  Widget build(BuildContext context) {
    final l = line;
    final when = Fmt.dayTime(l.at, now);
    final up = l.delta > 0;
    final body = SizedBox(
      height: 68,
      child: Row(children: [
        SizedBox(
          width: 72,
          child: FixedText(Fmt.signed(l.delta), style: T.scoreS.copyWith(color: up ? C.gold : C.muted)),
        ),
        Expanded(
          child: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(l.title, style: T.bodyStrong, maxLines: 1, overflow: TextOverflow.ellipsis),
            const SizedBox(height: 2),
            Text('${l.what} · $when', style: T.bodyS.copyWith(color: C.muted), maxLines: 1, overflow: TextOverflow.ellipsis),
          ]),
        ),
        if (l.fixtureId != null) const Icon(Icons.chevron_right_rounded, size: 22, color: C.faint),
      ]),
    );
    final label = '${Fmt.signed(l.delta)} points, ${l.title}, ${l.what}, $when';
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: Sp.gutter),
      child: l.fixtureId == null
          ? Semantics(label: label, excludeSemantics: true, child: body)
          : Pressable(onTap: () => Routes.openMatch(l.fixtureId!), semanticLabel: '$label. Open the match', excludeSemantics: true, scale: .985, child: body),
    );
  }
}
