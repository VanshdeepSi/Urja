// URJA '26, APP_DESIGN.md §6.2.6: a 160-tall strip of last year's photos (-sm) at their natural aspect. Tap opens the
// PhotoViewer; each photo flies there as a Hero (uniform scale: same aspect at both ends). While the viewer is open the
// strip keeps the photo on show in view, so the flight home lands where the photo lives.
import 'package:material_ui/material_ui.dart';
import '../../app/routes.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../ui/pressable.dart';
import '../../ui/section_title.dart';
import '../../ui/sport_photo.dart';
import 'home_page.dart';
import 'photo_viewer.dart';

const double _stripH = 160, _gap = 8;

class GalleryStrip extends StatefulWidget {
  const GalleryStrip({super.key});
  @override
  State<GalleryStrip> createState() => _GalleryStripState();
}

class _GalleryStripState extends State<GalleryStrip> {
  final _scroll = ScrollController();

  @override
  void initState() {
    super.initState();
    PhotoViewer.current.addListener(_follow);
  }

  @override
  void dispose() {
    PhotoViewer.current.removeListener(_follow);
    _scroll.dispose();
    super.dispose();
  }

  /// Keeps the viewer's photo fully in view behind it (the return flight lands there).
  void _follow() {
    final i = PhotoViewer.current.value;
    if (i == null || !_scroll.hasClients) return;
    final p = _scroll.position;
    var left = Sp.gutter;
    for (var k = 0; k < i; k++) {
      left += _stripH * Photos.strip[k].aspect + _gap;
    }
    final w = _stripH * Photos.strip[i].aspect;
    var target = p.pixels;
    if (left - Sp.gutter < p.pixels) target = left - Sp.gutter;
    if (left + w + Sp.gutter > p.pixels + p.viewportDimension) target = left + w + Sp.gutter - p.viewportDimension;
    target = target.clamp(p.minScrollExtent, p.maxScrollExtent);
    if (target != p.pixels) p.jumpTo(target);
  }

  @override
  Widget build(BuildContext context) {
    const photos = Photos.strip;
    return HomeSection(
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        const SectionTitle("URJA '26", padding: EdgeInsets.fromLTRB(Sp.gutter, 0, 4, 0)),
        Padding(
          padding: const EdgeInsets.fromLTRB(Sp.gutter, 0, Sp.gutter, Sp.titleGap),
          child: Text("Moments from last year's festival.", style: T.bodyS.copyWith(color: C.muted)),
        ),
        SizedBox(
          height: _stripH,
          child: ListView.separated(
            controller: _scroll,
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: Sp.gutter),
            itemCount: photos.length,
            separatorBuilder: (_, _) => const SizedBox(width: _gap),
            itemBuilder: (context, i) {
              final p = photos[i];
              return Listener(
                onPointerDown: (_) => precacheViewerPhoto(context, p),
                child: Pressable(
                onTap: () => Routes.openPhoto(i),
                scale: .97,
                semanticLabel: "URJA '26 photo ${i + 1} of ${photos.length}",
                semanticHint: 'Opens the photo',
                excludeSemantics: true,
                child: SizedBox(
                  width: _stripH * p.aspect,
                  height: _stripH,
                  child: Hero(
                    tag: galleryHeroTag(p),
                    flightShuttleBuilder: galleryHeroShuttle,
                    child: ClipRSuperellipse(
                      borderRadius: BorderRadius.circular(R.tile),
                      child: GradedPhoto(p.sm, scrimFrom: .55, decodeWidth: _stripH * p.aspect),
                    ),
                  ),
                ),
              ),
              );
            },
          ),
        ),
      ]),
    );
  }
}

String galleryHeroTag(GalleryPhoto p) => 'gallery-${p.n}';

/// The gallery flight: the photo itself (no scrim) with its corner radius easing between the tile (16) and the viewer (0).
Widget galleryHeroShuttle(BuildContext flight, Animation<double> animation, HeroFlightDirection direction, BuildContext from, BuildContext to) {
  final tag = ((direction == HeroFlightDirection.push ? to.widget : from.widget) as Hero).tag as String;
  final n = tag.substring('gallery-'.length);
  final asset = 'assets/gallery/urja26-$n-sm.webp';
  return AnimatedBuilder(
    animation: animation,
    builder: (context, child) => ClipRSuperellipse(borderRadius: BorderRadius.circular(R.tile * (1 - animation.value)), child: child),
    child: GradedPhoto(asset, scrim: false, decodeWidth: viewerDecodeWidth),
  );
}
