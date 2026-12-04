// The sport's cover, information, upcoming fixtures and results.
import 'package:material_ui/material_ui.dart';
import '../../app/routes.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../data/models.dart';
import '../../data/store.dart';
import '../../ui/buttons.dart';
import '../../ui/fixture_row.dart';
import '../../ui/pressable.dart' show Accent;
import '../../ui/sheet_scaffold.dart';
import '../../ui/sport_photo.dart';
import 'sheet_footer.dart';

String _sportKindLabel(Sport s) => s.isTeam ? 'Team' : s.isBoth ? 'Singles or team' : 'Individual';

class SportSheet extends StatelessWidget {
  const SportSheet({super.key, required this.sportId});
  final String sportId;

  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    return Accent(
      color: C.clay,
      child: ListenableBuilder(
        listenable: Listenable.merge([store.sports, store.fixtures, store.session]),
        builder: (context, _) {
          final s = store.sport(sportId);
          final name = s?.name ?? 'Sport';
          final idx = store.sports.value.indexWhere((x) => x.id == sportId);
          final all = [for (final f in store.fixtures.value) if (f.sportId == sportId) store.fixture(f.id)!];
          final coming = [for (final f in all) if (f.isLive || f.isScheduled) f];
          final done = [for (final f in all.reversed) if (f.isFinal || f.isCancelled) f];
          final action = store.signedIn ? null : UButton.primary('Log in', onPressed: Routes.openSignIn);
          return SheetScaffold.slivers(
            footer: action == null ? null : FadingFooter(child: action),
            padding: action == null ? const EdgeInsets.fromLTRB(0, 4, 0, 24) : footerSliverPadding,
            slivers: [
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: Sp.gutter),
                  child: ClipRSuperellipse(
                    borderRadius: BorderRadius.circular(R.card),
                    child: SizedBox(
                      height: 200,
                      child: Photos.header(sportId) != null
                          ? Stack(fit: StackFit.expand, children: [
                              SportPhoto(sportId, kind: SportPhotoKind.header, eraIndex: idx < 0 ? 0 : idx),
                              Positioned(
                                left: 20,
                                right: 20,
                                bottom: 18,
                                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                                  Semantics(header: true, child: FixedText(name, style: TD.displayL, maxLines: 1, overflow: TextOverflow.ellipsis)),
                                  if (s != null) ...[
                                    const SizedBox(height: 6),
                                    Text(_sportKindLabel(s), style: TD.label.copyWith(color: D.paper.withValues(alpha: .85))),
                                  ],
                                ]),
                              ),
                            ])
                          // no photo: the name itself is the cover (one name, cropped by the frame); the kind goes below
                          : _TypeCover(name: name, band: Era.cycle(idx < 0 ? 0 : idx)),
                    ),
                  ),
                ),
              ),
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(Sp.gutter, 16, Sp.gutter, 0),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    if (s != null && Photos.header(sportId) == null) ...[
                      Text(_sportKindLabel(s), style: T.label.copyWith(color: C.muted)),
                      const SizedBox(height: 8),
                    ],
                    if ((s?.blurb ?? '').isNotEmpty) Text(s!.blurb, style: T.body),
                    if ((s?.venue ?? '').isNotEmpty) ...[
                      const SizedBox(height: 8),
                      Row(children: [
                        Icon(Icons.place_rounded, size: 18, color: C.muted),
                        const SizedBox(width: 6),
                        Expanded(child: Text(s!.venue, style: T.bodyS.copyWith(color: C.muted))),
                      ]),
                    ],
                  ]),
                ),
              ),
              if (all.isEmpty)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(Sp.gutter, 28, Sp.gutter, 8),
                    child: Text('$name fixtures appear here once they are published.', style: T.body.copyWith(color: C.muted)),
                  ),
                ),
              if (coming.isNotEmpty) ...[
                const SliverToBoxAdapter(child: SizedBox(height: 20)),
                SliverToBoxAdapter(child: _Heading(coming.any((f) => f.isLive) ? 'On now and coming up' : 'Coming up')),
                SliverList.builder(itemCount: coming.length, itemBuilder: (context, i) => FixtureRow(coming[i].id, showSport: false, showDay: true)),
              ],
              if (done.isNotEmpty) ...[
                const SliverToBoxAdapter(child: SizedBox(height: 16)),
                const SliverToBoxAdapter(child: _Heading('Results')),
                SliverList.builder(itemCount: done.length, itemBuilder: (context, i) => FixtureRow(done[i].id, showSport: false, showDay: true)),
              ],
            ],
          );
        },
      ),
    );
  }
}

/// The typographic header: the sport's name in Barlow 800, as large as the frame allows (two lines for a two-word
/// name when that is bigger), paper on ink2, set on the bottom edge so the frame crops the foot of the letters; a 4 px
/// era band on top. It is the sheet's title.
class _TypeCover extends StatelessWidget {
  const _TypeCover({required this.name, required this.band});
  final String name;
  final Color band;

  static const _max = 150.0, _height = .8;

  static double _widest(String text, double size) {
    var w = 0.0;
    for (final line in text.split('\n')) {
      final tp = TextPainter(
        text: TextSpan(text: line, style: T.displayXL.copyWith(fontSize: size, height: _height, letterSpacing: -2)),
        textDirection: TextDirection.ltr,
        maxLines: 1,
      )..layout();
      w = w > tp.width ? w : tp.width;
      tp.dispose();
    }
    return w;
  }

  @override
  Widget build(BuildContext context) => LayoutBuilder(builder: (context, box) {
        final width = box.maxWidth - 32, height = box.maxHeight - 28;
        // the biggest size at which the name fits the width, on one line or (two words or more) two
        double fit(String text, int lines) {
          final s = _max * width / _widest(text, _max);
          return s.clamp(0.0, (height / (lines * _height)).clamp(0.0, _max));
        }
        final words = name.trim().split(RegExp(r'\s+'));
        var text = name, size = fit(name, 1);
        if (words.length > 1) {
          final mid = (words.length / 2).ceil();
          final two = '${words.take(mid).join(' ')}\n${words.skip(mid).join(' ')}';
          final s2 = fit(two, 2);
          if (s2 > size * 1.15) {
            text = two;
            size = s2;
          }
        }
        return Stack(fit: StackFit.expand, children: [
          ColoredBox(color: C.ink2),
          Positioned(
            left: 14,
            right: 0,
            bottom: -size * .07, // crop the foot of the letters a touch
            child: Semantics(
              header: true,
              label: name,
              excludeSemantics: true,
              child: Text(text, softWrap: false, textScaler: TextScaler.noScaling,
                  style: T.displayXL.copyWith(fontSize: size, height: _height, letterSpacing: -2, color: C.paper)),
            ),
          ),
          Positioned(left: 0, right: 0, top: 0, height: 4, child: ColoredBox(color: band)),
        ]);
      });
}

class _Heading extends StatelessWidget {
  const _Heading(this.text);
  final String text;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(Sp.gutter, 0, Sp.gutter, 4),
        child: Semantics(header: true, child: FixedText(text, style: T.displayS)),
      );
}
