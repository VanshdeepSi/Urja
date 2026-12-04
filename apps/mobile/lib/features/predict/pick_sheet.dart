// PickSheet(fixtureId), detent .6: a compact FaceOffCard. Opened from "Pick" on a row, Next on URJA, and the call bar.
// Every tap saves in place; "Done" (or a flick, or the scrim) closes it.
import 'package:material_ui/material_ui.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../core/motion.dart';
import '../../data/store.dart';
import '../../ui/buttons.dart';
import '../../ui/pressable.dart';
import '../../ui/sheet_scaffold.dart';
import '../../ui/skeleton.dart';
import 'faceoff_card.dart';

class PickSheet extends StatelessWidget {
  const PickSheet({super.key, required this.fixtureId});
  final String fixtureId;

  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    return Accent(
      color: C.indigo,
      child: ListenableBuilder(
        listenable: Listenable.merge([store.fixtures, store.publicLoad, store.picks.state(fixtureId)]),
        builder: (context, _) {
          final f = store.fixture(fixtureId);
          final s = store.picks.stateOf(fixtureId);
          final loading = f == null && store.publicLoad.value == Load.loading;
          final title = f == null || !f.hasTeams
              ? (loading ? 'Make your call' : 'Predictions')
              : s.side == null
                  ? 'Make your call'
                  : 'Your call';
          final Widget body;
          if (loading) {
            body = const NoSignalSkeleton(semanticLabel: 'Loading the match', child: SkeletonBlock(height: 264, radius: R.card));
          } else if (f == null || !f.hasTeams || !f.predictable) {
            body = Text("This match isn't open for predictions.", style: T.body.copyWith(color: C.muted));
          } else {
            body = FaceOffCard(fixtureId: fixtureId, compact: true);
          }
          return SheetScaffold(
            title: title,
            trailing: UButton.text('Done', color: C.indigo, onPressed: () => Navigator.of(context).maybePop()),
            padding: const EdgeInsets.fromLTRB(Sp.gutter, 0, Sp.gutter, 16),
            child: AnimatedSwitcher(duration: Dur.base, child: KeyedSubtree(key: ValueKey(loading), child: body)),
          );
        },
      ),
    );
  }
}
