// SportPickerSheet (APP_DESIGN.md §6.6): "Register for a sport" → a grid of sport tiles → SportSheet. Tiles you are
// registered for say so ("Registered · Interested").
import 'package:material_ui/material_ui.dart';
import '../../app/routes.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../data/models.dart';
import '../../data/store.dart';
import '../../ui/empty_state.dart';
import '../../ui/pressable.dart';
import '../../ui/sheet_scaffold.dart';
import '../../ui/skeleton.dart';
import '../../ui/sport_photo.dart';
import 'registrations.dart';

/// "Team", "Individual", "Singles or team".
String sportKindLabel(Sport s) => s.isTeam ? 'Team' : s.isBoth ? 'Singles or team' : 'Individual';

class SportPickerSheet extends StatelessWidget {
  const SportPickerSheet({super.key});

  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    return Accent(
      color: C.clay,
      child: ListenableBuilder(
        listenable: Listenable.merge([store.sports, store.me, store.publicLoad]),
        builder: (context, _) {
          final sports = store.sports.value;
          final load = store.publicLoad.value;
          return SheetScaffold.slivers(
            title: 'Register for a sport',
            subtitle: 'Pick a sport to see its fixtures and register.',
            slivers: [
              if (sports.isEmpty && load == Load.loading)
                SliverPadding(
                  padding: const EdgeInsets.symmetric(horizontal: Sp.gutter),
                  sliver: SliverToBoxAdapter(
                    child: NoSignalSkeleton(
                      child: Wrap(spacing: 12, runSpacing: 12, children: [
                        for (var i = 0; i < 6; i++) const SizedBox(width: 167, child: SkeletonBlock(height: 128, radius: R.tile)),
                      ]),
                    ),
                  ),
                )
              else if (sports.isEmpty && load == Load.error)
                SliverToBoxAdapter(child: InlineError(onRetry: store.refreshAll))
              else if (sports.isEmpty)
                const SliverToBoxAdapter(child: EmptyState(message: 'Sports appear here as soon as they are published.'))
              else
                SliverPadding(
                  padding: const EdgeInsets.symmetric(horizontal: Sp.gutter),
                  sliver: SliverGrid.builder(
                    gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 2, mainAxisSpacing: 12, crossAxisSpacing: 12, mainAxisExtent: 128),
                    itemCount: sports.length,
                    itemBuilder: (context, i) => _Tile(sport: sports[i], index: i, reg: store.me.value?.registrationFor(sports[i].id)),
                  ),
                ),
            ],
          );
        },
      ),
    );
  }
}

class _Tile extends StatelessWidget {
  const _Tile({required this.sport, required this.index, this.reg});
  final Sport sport;
  final int index;
  final Registration? reg;

  @override
  Widget build(BuildContext context) {
    final active = reg?.active ?? false;
    final c = reg == null ? null : statusColors(reg!.status);
    final sub = active ? reg!.status.label : sportKindLabel(sport);
    return Pressable(
      onTap: () => Routes.openSport(sport.id),
      semanticLabel: '${sport.name}, ${active ? 'registered, ' : ''}$sub',
      excludeSemantics: true,
      haptic: PressHaptic.selection,
      child: ClipRSuperellipse(
        borderRadius: BorderRadius.circular(R.tile),
        child: Stack(fit: StackFit.expand, children: [
          // sheets are ink3, so a typographic cover steps down to ink2 here to read as a tile
          if (Photos.tile(sport.id) != null) SportPhoto(sport.id, eraIndex: index) else SheetCover(name: sport.name),
          Positioned(left: 0, right: 0, top: 0, height: 4, child: ColoredBox(color: Era.cycle(index))),
          Positioned(
            left: 12,
            right: 10,
            bottom: 10,
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              FixedText(sport.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: TD.displayS),
              const SizedBox(height: 2),
              Row(children: [
                if (active) ...[Icon(Icons.check_circle_rounded, size: 14, color: c!.word == C.muted ? D.paper : c.word), const SizedBox(width: 4)],
                Expanded(
                  child: Text(sub, maxLines: 1, overflow: TextOverflow.ellipsis,
                      style: TD.caption.copyWith(color: active ? D.paper : D.paper.withValues(alpha: .78))),
                ),
              ]),
            ]),
          ),
        ]),
      ),
    );
  }
}

/// A typographic cover inside a sheet (sheets are ink3): the name in Barlow 800, cropped, on ink2.
class SheetCover extends StatelessWidget {
  const SheetCover({super.key, required this.name, this.size = 96});
  final String name;
  final double size;
  @override
  Widget build(BuildContext context) => ClipRect(
        child: Stack(fit: StackFit.expand, children: [
          const ColoredBox(color: D.ink2),
          // a positioned child with only right/top gets unbounded width, so the one-line name lays out at its natural
          // size and the ClipRect crops it (no OverflowBox: under unbounded constraints it would size to infinity)
          Positioned(
            right: -6,
            top: 6,
            child: Text(name, maxLines: 1, softWrap: false, textScaler: TextScaler.noScaling,
                style: TD.displayXL.copyWith(fontSize: size, height: .85, color: D.paper.withValues(alpha: .12), letterSpacing: -1.5)),
          ),
        ]),
      );
}
