// Photography (APP_DESIGN.md §2.3). Every photo is graded: −20% saturation, a warm multiply (#F3E3CC), and a bottom
// scrim from ink 0% to 90%. Lists decode `-sm` at display px × dpr; `-lg` only on the On Air card and the Match frame.
// Tennis, table tennis and shooting (and unknown sports) get a typographic cover.
import 'package:material_ui/material_ui.dart';
import '../core/tokens.dart';
import '../core/type.dart';
import '../data/store.dart';

class GalleryPhoto {
  const GalleryPhoto(this.n, this.w, this.h);
  final String n; // '01'…'23'
  final int w, h;
  double get aspect => w / h;
  String get sm => 'assets/gallery/urja26-$n-sm.webp';
}

abstract final class Photos {
  static const _tile = {'cricket': '02', 'badminton': '07', 'football': '11', 'volleyball': '16', 'chess': '18', 'basketball': '20', 'athletics': '23'};
  static const _header = {'cricket': '03', 'badminton': '08', 'football': '11', 'volleyball': '15', 'chess': '17', 'basketball': '21', 'athletics': '22'};
  static const _eraSports = {'kabaddi': 'assets/photos/virasat-sd.webp'};

  /// The URJA '26 strip, at natural aspect (Home's gallery and the PhotoViewer).
  static const strip = [
    GalleryPhoto('01', 600, 400), GalleryPhoto('03', 600, 400), GalleryPhoto('08', 600, 400), GalleryPhoto('09', 600, 400),
    GalleryPhoto('10', 600, 399), GalleryPhoto('11', 600, 399), GalleryPhoto('15', 600, 400), GalleryPhoto('16', 400, 600),
    GalleryPhoto('17', 600, 400), GalleryPhoto('20', 400, 600), GalleryPhoto('21', 400, 600), GalleryPhoto('23', 400, 600),
  ];

  /// Tile asset (`-sm`) for a sport, or null for a typographic cover.
  static String? tile(String sportId) => _eraSports[sportId] ?? (_tile[sportId] == null ? null : 'assets/gallery/urja26-${_tile[sportId]}-sm.webp');
  /// Header asset (`-lg`) for a sport, or null for a typographic cover.
  static String? header(String sportId) => _eraSports[sportId] ?? (_header[sportId] == null ? null : 'assets/gallery/urja26-${_header[sportId]}-lg.webp');
  /// Portrait headers are framed on the athlete, not the photo's middle (a wide frame would crop the head).
  static Alignment headerAlignment(String sportId) => switch (sportId) {
        'basketball' => const Alignment(0, -.3),
        'athletics' => const Alignment(0, -.62),
        _ => Alignment.center,
      };

  /// Exposure lift for the floodlit night photos (football), which otherwise grade to a near-black card.
  static double gain(String sportId) => sportId == 'football' ? 1.55 : 1;

  /// Decodes the header photo ahead of a Match open (call on pointer-down).
  static void precacheHeader(BuildContext context, String sportId) {
    final a = header(sportId);
    if (a == null) return;
    final w = (MediaQuery.sizeOf(context).width * MediaQuery.devicePixelRatioOf(context)).round();
    precacheImage(ResizeImage(AssetImage(a), width: w, policy: ResizeImagePolicy.fit), context);
  }

  /// The grade: −20% saturation then a warm multiply (#F3E3CC), as one colour matrix.
  static const grade = ColorFilter.matrix(_gradeMatrix);

  /// The grade with an exposure [gain] (1 = the plain grade).
  static ColorFilter gradeWith(double gain) => gain == 1
      ? grade
      : ColorFilter.matrix([for (var i = 0; i < 20; i++) i < 15 && i % 5 < 3 ? _gradeMatrix[i] * gain : _gradeMatrix[i]]);
  static const List<double> _gradeMatrix = [
    // saturation .8 (Rec. 709 luma), then × (0xF3, 0xE3, 0xCC) / 255
    0.8851 * .9529, 0.1430 * .9529, 0.0144 * .9529, 0, 0,
    0.0425 * .8902, 0.9430 * .8902, 0.0144 * .8902, 0, 0,
    0.0425 * .8000, 0.1430 * .8000, 0.8144 * .8000, 0, 0,
    0, 0, 0, 1, 0,
  ];
}

/// A graded photo with the bottom scrim. Decodes at [decodeWidth] logical px × dpr (defaults to the layout width).
class GradedPhoto extends StatelessWidget {
  const GradedPhoto(this.asset, {super.key, this.fit = BoxFit.cover, this.alignment = Alignment.center, this.decodeWidth, this.scrim = true,
      this.scrimFrom = .35, this.semanticLabel, this.gain = 1});
  final String asset;
  final BoxFit fit;
  final Alignment alignment;
  final double? decodeWidth;
  final bool scrim;
  /// Where (0 top – 1 bottom) the scrim starts.
  final double scrimFrom;
  final String? semanticLabel;
  /// Exposure lift ([Photos.gain]).
  final double gain;

  @override
  Widget build(BuildContext context) {
    final dpr = MediaQuery.devicePixelRatioOf(context);
    return LayoutBuilder(builder: (context, box) {
      final w = decodeWidth ?? (box.maxWidth.isFinite ? box.maxWidth : MediaQuery.sizeOf(context).width);
      final img = Image(
        image: ResizeImage(AssetImage(asset), width: (w * dpr).round(), policy: ResizeImagePolicy.fit),
        fit: fit,
        alignment: alignment,
        width: double.infinity,
        height: double.infinity,
        gaplessPlayback: true,
        semanticLabel: semanticLabel,
        excludeFromSemantics: semanticLabel == null,
        frameBuilder: (context, child, frame, sync) => sync
            ? child
            : AnimatedOpacity(opacity: frame == null ? 0 : 1, duration: const Duration(milliseconds: 220), curve: Curves.easeOut, child: child),
        errorBuilder: (context, error, stack) => const ColoredBox(color: D.ink3),
      );
      return Stack(fit: StackFit.expand, children: [
        const ColoredBox(color: D.ink3),
        ColorFiltered(colorFilter: Photos.gradeWith(gain), child: img),
        if (scrim)
          DecoratedBox(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                stops: [scrimFrom, 1],
                colors: [D.ink.withValues(alpha: 0), D.ink.withValues(alpha: .9)],
              ),
            ),
          ),
      ]);
    });
  }
}

enum SportPhotoKind { tile, header }

/// A sport's photo (graded) or its typographic cover: the name in Barlow 800 at 120, cropped by the frame, on ink3,
/// with a 4 px era band. [eraIndex] picks the band colour (clay → indigo → blue → gold).
class SportPhoto extends StatelessWidget {
  const SportPhoto(this.sportId, {super.key, this.kind = SportPhotoKind.tile, this.eraIndex, this.scrim = true, this.band = true, this.decodeWidth});
  final String sportId;
  /// Fixed decode width in logical px (a stable image key, e.g. for Hero flights that change the layout width).
  final double? decodeWidth;
  final SportPhotoKind kind;
  final int? eraIndex;
  final bool scrim;
  /// Draw the 4 px era band on typographic covers.
  final bool band;

  @override
  Widget build(BuildContext context) {
    final asset = kind == SportPhotoKind.tile ? Photos.tile(sportId) : Photos.header(sportId);
    if (asset != null) {
      return GradedPhoto(asset,
          alignment: kind == SportPhotoKind.header ? Photos.headerAlignment(sportId) : Alignment.center, scrim: scrim, decodeWidth: decodeWidth, gain: Photos.gain(sportId));
    }
    final store = AppScope.of(context);
    final sports = store.sports.value;
    final idx = eraIndex ?? sports.indexWhere((s) => s.id == sportId).clamp(0, 99);
    final name = store.sport(sportId)?.name ?? sportId;
    return TypographicCover(name: name, color: Era.cycle(idx), band: band);
  }
}

class TypographicCover extends StatelessWidget {
  const TypographicCover({super.key, required this.name, required this.color, this.band = true});
  final String name;
  final Color color;
  final bool band;
  @override
  Widget build(BuildContext context) {
    return ClipRect(
      child: Stack(fit: StackFit.expand, children: [
        const ColoredBox(color: D.ink3),
        // a Positioned with only left/bottom lays the name out at its natural width; the ClipRect crops it
        Positioned(
          left: -6,
          bottom: -22,
          child: Text(name, maxLines: 1, softWrap: false, textScaler: TextScaler.noScaling,
              style: TD.displayXL.copyWith(fontSize: 120, height: .85, color: D.paper.withValues(alpha: .09), letterSpacing: -2)),
        ),
        if (band) Positioned(left: 0, right: 0, top: 0, height: 4, child: ColoredBox(color: color)),
      ]),
    );
  }
}

/// Hero shuttle for the match photo (`fx-photo-<id>`): the clip radius lerps from 20 (card) to 0 (frame).
Widget photoHeroShuttle(BuildContext flight, Animation<double> animation, HeroFlightDirection direction, BuildContext from, BuildContext to) {
  final hero = (direction == HeroFlightDirection.push ? to.widget : from.widget) as Hero;
  return AnimatedBuilder(
    animation: animation,
    builder: (context, child) => ClipRSuperellipse(
      borderRadius: BorderRadius.circular(R.card * (1 - animation.value)),
      child: child,
    ),
    child: hero.child,
  );
}
