// Sports, APP_DESIGN.md §6.2.5: one tile per sport (124×168): the photo or typographic cover, the name in displayS,
// an era band cycling clay → indigo → blue → gold, and a quiet line ("3 fixtures", or "Registered" in gold).
// The tiles tilt in Y with scroll velocity (at most 6°) and spring back flat on `snap`. Tap opens the SportSheet.
import 'dart:math' as math;
import 'package:material_ui/material_ui.dart';
import '../../app/routes.dart';
import '../../core/motion.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../data/models.dart';
import '../../data/store.dart';
import '../../ui/pressable.dart';
import '../../ui/section_title.dart';
import '../../ui/skeleton.dart';
import '../../ui/sport_photo.dart';
import 'home_page.dart';

const double _tileW = 124, _tileH = 168, _gap = 10;
const _maxTilt = 6 * math.pi / 180;

class SportsRail extends StatefulWidget {
  const SportsRail({super.key});
  @override
  State<SportsRail> createState() => _SportsRailState();
}

class _SportsRailState extends State<SportsRail> with SingleTickerProviderStateMixin {
  /// −1…1 of the maximum tilt.
  late final _tilt = AnimationController.unbounded(vsync: this);
  final _clock = Stopwatch()..start();
  Duration _last = Duration.zero;

  bool _onScroll(ScrollNotification n) {
    if (n.metrics.axis != Axis.horizontal || Motion.reducedOf(context)) return false;
    if (n is ScrollUpdateNotification && n.scrollDelta != null) {
      final now = _clock.elapsed;
      final dt = math.max(8, (now - _last).inMicroseconds / 1000.0);
      _last = now;
      final v = n.scrollDelta! / dt * 1000; // px/s
      final target = (v / 2600).clamp(-1.0, 1.0);
      _tilt.stop();
      _tilt.value += (target - _tilt.value) * .35;
    } else if (n is ScrollEndNotification) {
      _tilt.springTo(0, Spring.snap);
    }
    return false;
  }

  @override
  void dispose() {
    _tilt.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    return ListenableBuilder(
      listenable: Listenable.merge([store.sports, store.publicLoad]),
      builder: (context, _) {
        final sports = store.sports.value;
        final load = store.publicLoad.value;
        // none published, or they couldn't load (On Air's card carries the Retry for the shared request)
        if (sports.isEmpty && load != Load.loading) return const SizedBox.shrink();
        Widget body;
        if (sports.isEmpty && load == Load.loading) {
          body = SizedBox(
            height: _tileH,
            child: NoSignalSkeleton(
              semanticLabel: 'Loading sports',
              child: ListView(
                scrollDirection: Axis.horizontal,
                physics: const NeverScrollableScrollPhysics(),
                padding: const EdgeInsets.symmetric(horizontal: Sp.gutter),
                children: [for (var i = 0; i < 4; i++) const Padding(padding: EdgeInsets.only(right: _gap), child: SkeletonBlock(width: _tileW, height: _tileH, radius: R.tile))],
              ),
            ),
          );
        } else {
          body = SizedBox(
            height: _tileH,
            child: NotificationListener<ScrollNotification>(
              onNotification: _onScroll,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: Sp.gutter),
                itemCount: sports.length,
                separatorBuilder: (_, _) => const SizedBox(width: _gap),
                itemBuilder: (context, i) => AnimatedBuilder(
                  animation: _tilt,
                  child: _SportTile(sport: sports[i], index: i),
                  builder: (context, child) {
                    // always a Transform (identity when flat): a fixed tree shape, so tiles never remount mid-scroll
                    final raw = _tilt.value * _maxTilt;
                    final a = raw.abs() < .0005 ? 0.0 : raw;
                    return Transform(
                      alignment: Alignment.center,
                      transform: Matrix4.identity()
                        ..setEntry(3, 2, .0014)
                        ..rotateY(-a),
                      child: child,
                    );
                  },
                ),
              ),
            ),
          );
        }
        return HomeSection(
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            // the title's own 12 px of air below the line is the title-to-content gap
            const SectionTitle('Sports', padding: EdgeInsets.fromLTRB(Sp.gutter, 0, 4, 0)),
            body,
          ]),
        );
      },
    );
  }
}

class _SportTile extends StatelessWidget {
  const _SportTile({required this.sport, required this.index});
  final Sport sport;
  final int index;

  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    return ListenableBuilder(
      listenable: Listenable.merge([store.me, store.fixtures]),
      builder: (context, _) {
        final reg = store.me.value?.registrationFor(sport.id);
        final registered = reg != null && reg.active;
        final count = store.fixtures.value.where((f) => f.sportId == sport.id && !f.isCancelled && !f.isFinal).length;
        final line = registered ? 'Registered' : count > 0 ? (count == 1 ? '1 fixture' : '$count fixtures') : sport.venue;
        return Pressable(
          onTap: () => Routes.openSport(sport.id),
          semanticLabel: '${sport.name}. $line',
          semanticHint: 'Opens the sport',
          excludeSemantics: true,
          child: SizedBox(
            width: _tileW,
            height: _tileH,
            child: ClipRSuperellipse(
              borderRadius: BorderRadius.circular(R.tile),
              child: Stack(fit: StackFit.expand, children: [
                SportPhoto(sport.id, eraIndex: index, band: false),
                Positioned(left: 0, right: 0, top: 0, height: 4, child: ColoredBox(color: Era.cycle(index))),
                Positioned(
                  left: 12,
                  right: 10,
                  bottom: 12,
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
                    FixedText(sport.name, style: T.displayS, maxLines: 2, overflow: TextOverflow.ellipsis),
                    const SizedBox(height: 3),
                    Row(children: [
                      if (registered) ...[const Icon(Icons.check_circle_rounded, size: 14, color: C.gold), const SizedBox(width: 4)],
                      Flexible(
                        child: Text(line, maxLines: 1, overflow: TextOverflow.ellipsis,
                            style: T.caption.copyWith(color: registered ? C.gold : C.paper.withValues(alpha: .74))),
                      ),
                    ]),
                  ]),
                ),
              ]),
            ),
          ),
        );
      },
    );
  }
}
