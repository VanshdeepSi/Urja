// Type (APP_DESIGN.md §2.2). Tabular figures wherever digits appear.
//
// Laws: PlexMono (`T.mono`) only for ticking numbers (clocks, countdowns, timecode, "updated" ages), at most one per card.
// `T.serif` only for "vs" and the loader tagline. Allowed glyphs: · – • ′ … ; the prime ′ ONLY inside mono text
// (DMSans has no ′, and a missing glyph makes Flutter web fetch a fallback font). Arrows and ticks are Icons.*.
// Display and score styles do not scale with the system text size: render them with [FixedText] or
// `textScaler: TextScaler.noScaling`.
import 'package:material_ui/material_ui.dart';
import 'tokens.dart';

abstract final class T {
  static const _tab = [FontFeature.tabularFigures()];
  static List<FontVariation> _dm(double wght, double size) => [FontVariation('wght', wght), FontVariation('opsz', size.clamp(9, 40))];

  // Barlow Condensed (display)
  static const displayXL = TextStyle(fontFamily: 'Barlow', fontWeight: FontWeight.w800, fontSize: 52, height: .90, letterSpacing: -.5, color: C.paper, fontFeatures: _tab);
  static const displayL = TextStyle(fontFamily: 'Barlow', fontWeight: FontWeight.w800, fontSize: 40, height: .92, letterSpacing: -.3, color: C.paper, fontFeatures: _tab);
  static const displayM = TextStyle(fontFamily: 'Barlow', fontWeight: FontWeight.w800, fontSize: 28, height: .95, letterSpacing: -.2, color: C.paper, fontFeatures: _tab);
  static const displayS = TextStyle(fontFamily: 'Barlow', fontWeight: FontWeight.w700, fontSize: 22, height: 1.05, color: C.paper, fontFeatures: _tab);
  static const title = TextStyle(fontFamily: 'Barlow', fontWeight: FontWeight.w700, fontSize: 20, height: 1.1, color: C.paper, fontFeatures: _tab);

  // Archivo Black (scores and points)
  static const scoreXL = TextStyle(fontFamily: 'Archivo', fontSize: 72, height: 1.0, color: C.paper, fontFeatures: _tab);
  static const scoreL = TextStyle(fontFamily: 'Archivo', fontSize: 40, height: 1.0, color: C.paper, fontFeatures: _tab);
  static const scoreM = TextStyle(fontFamily: 'Archivo', fontSize: 28, height: 1.0, color: C.paper, fontFeatures: _tab);
  static const scoreS = TextStyle(fontFamily: 'Archivo', fontSize: 20, height: 1.0, color: C.paper, fontFeatures: _tab);

  // DM Sans (body). A variable font: weight comes from the wght axis only (no fontWeight, which would add synthetic bold).
  static const body = TextStyle(fontFamily: 'DMSans', fontSize: 16, height: 1.45, color: C.paper, fontVariations: [FontVariation('wght', 400), FontVariation('opsz', 16)], fontFeatures: _tab);
  static const bodyS = TextStyle(fontFamily: 'DMSans', fontSize: 14, height: 1.4, color: C.paper, fontVariations: [FontVariation('wght', 400), FontVariation('opsz', 14)], fontFeatures: _tab);
  static const label = TextStyle(fontFamily: 'DMSans', fontSize: 13, height: 1.2, letterSpacing: .1, color: C.paper, fontVariations: [FontVariation('wght', 600), FontVariation('opsz', 13)], fontFeatures: _tab);
  static const caption = TextStyle(fontFamily: 'DMSans', fontSize: 12, height: 1.3, color: C.paper, fontVariations: [FontVariation('wght', 500), FontVariation('opsz', 12)], fontFeatures: _tab);
  /// Dock labels and badge numbers.
  static const captionStrong = TextStyle(fontFamily: 'DMSans', fontSize: 12, height: 1.3, color: C.paper, fontVariations: [FontVariation('wght', 600), FontVariation('opsz', 12)], fontFeatures: _tab);
  static const captionBold = TextStyle(fontFamily: 'DMSans', fontSize: 12, height: 1.0, color: C.ink, fontVariations: [FontVariation('wght', 700), FontVariation('opsz', 12)], fontFeatures: _tab);
  /// A heavier body for emphasis inside rows (e.g. a leaderboard name).
  static const bodyStrong = TextStyle(fontFamily: 'DMSans', fontSize: 16, height: 1.4, color: C.paper, fontVariations: [FontVariation('wght', 600), FontVariation('opsz', 16)], fontFeatures: _tab);

  // IBM Plex Mono: ticking numbers only
  static const mono = TextStyle(fontFamily: 'PlexMono', fontWeight: FontWeight.w500, fontSize: 13, height: 1.2, letterSpacing: .4, color: C.paper, fontFeatures: _tab);

  // Instrument Serif italic: "vs" and the loader tagline only
  static const serif = TextStyle(fontFamily: 'InstrumentSerif', fontStyle: FontStyle.italic, fontSize: 20, height: 1.2, color: C.paper);

  /// DMSans at any weight/size (keeps the variable axes consistent).
  static TextStyle dm(double size, {double weight = 400, Color color = C.paper, double height = 1.4}) =>
      TextStyle(fontFamily: 'DMSans', fontSize: size, height: height, color: color,
          fontVariations: _dm(weight, size), fontFeatures: _tab);
}

/// Text that ignores the system text scale (display and score styles, §2.2).
class FixedText extends StatelessWidget {
  const FixedText(this.data, {super.key, required this.style, this.maxLines, this.textAlign, this.overflow, this.softWrap, this.semanticsLabel});
  final String data;
  final TextStyle style;
  final int? maxLines;
  final TextAlign? textAlign;
  final TextOverflow? overflow;
  final bool? softWrap;
  final String? semanticsLabel;
  @override
  Widget build(BuildContext context) => Text(data, style: style, maxLines: maxLines, textAlign: textAlign, overflow: overflow, softWrap: softWrap,
      semanticsLabel: semanticsLabel, textScaler: TextScaler.noScaling);
}
