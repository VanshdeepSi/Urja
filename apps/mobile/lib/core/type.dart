// Type (APP_DESIGN.md §2.2). Tabular figures wherever digits appear.
//
// Laws: PlexMono (`T.mono`) only for ticking numbers (clocks, countdowns, timecode, "updated" ages), at most one per card.
// `T.serif` only for "vs" and the loader tagline. Allowed glyphs: · – • ′ … ; the prime ′ ONLY inside mono text
// (DMSans has no ′, and a missing glyph makes Flutter web fetch a fallback font). Arrows and ticks are Icons.*.
// Display and score styles do not scale with the system text size: render them with [FixedText] or
// `textScaler: TextScaler.noScaling`.
import 'package:material_ui/material_ui.dart';
import 'tokens.dart';

/// The type scale over one palette. [T] follows the theme; [TD] is the dark theme's (for type over photographs and
/// on the TV loader).
class TypeScale {
  const TypeScale(this._palette);
  final Palette? _palette;
  Palette get p => _palette ?? Palette.current;

  static const _tab = [FontFeature.tabularFigures()];
  static List<FontVariation> _dm(double wght, double size) => [FontVariation('wght', wght), FontVariation('opsz', size.clamp(9, 40))];

  // Barlow Condensed (display)
  TextStyle get displayXL => TextStyle(fontFamily: 'Barlow', fontWeight: FontWeight.w800, fontSize: 52, height: .90, letterSpacing: -.5, color: p.paper, fontFeatures: _tab);
  TextStyle get displayL => TextStyle(fontFamily: 'Barlow', fontWeight: FontWeight.w800, fontSize: 40, height: .92, letterSpacing: -.3, color: p.paper, fontFeatures: _tab);
  TextStyle get displayM => TextStyle(fontFamily: 'Barlow', fontWeight: FontWeight.w800, fontSize: 28, height: .95, letterSpacing: -.2, color: p.paper, fontFeatures: _tab);
  TextStyle get displayS => TextStyle(fontFamily: 'Barlow', fontWeight: FontWeight.w700, fontSize: 22, height: 1.05, color: p.paper, fontFeatures: _tab);
  TextStyle get title => TextStyle(fontFamily: 'Barlow', fontWeight: FontWeight.w700, fontSize: 20, height: 1.1, color: p.paper, fontFeatures: _tab);

  // Archivo Black (scores and points)
  TextStyle get scoreXL => TextStyle(fontFamily: 'Archivo', fontSize: 72, height: 1.0, color: p.paper, fontFeatures: _tab);
  TextStyle get scoreL => TextStyle(fontFamily: 'Archivo', fontSize: 40, height: 1.0, color: p.paper, fontFeatures: _tab);
  TextStyle get scoreM => TextStyle(fontFamily: 'Archivo', fontSize: 28, height: 1.0, color: p.paper, fontFeatures: _tab);
  TextStyle get scoreS => TextStyle(fontFamily: 'Archivo', fontSize: 20, height: 1.0, color: p.paper, fontFeatures: _tab);

  // DM Sans (body). A variable font: weight comes from the wght axis only (no fontWeight, which would add synthetic bold).
  TextStyle get body => TextStyle(fontFamily: 'DMSans', fontSize: 16, height: 1.45, color: p.paper, fontVariations: const [FontVariation('wght', 400), FontVariation('opsz', 16)], fontFeatures: _tab);
  TextStyle get bodyS => TextStyle(fontFamily: 'DMSans', fontSize: 14, height: 1.4, color: p.paper, fontVariations: const [FontVariation('wght', 400), FontVariation('opsz', 14)], fontFeatures: _tab);
  TextStyle get label => TextStyle(fontFamily: 'DMSans', fontSize: 13, height: 1.2, letterSpacing: .1, color: p.paper, fontVariations: const [FontVariation('wght', 600), FontVariation('opsz', 13)], fontFeatures: _tab);
  TextStyle get caption => TextStyle(fontFamily: 'DMSans', fontSize: 12, height: 1.3, color: p.paper, fontVariations: const [FontVariation('wght', 500), FontVariation('opsz', 12)], fontFeatures: _tab);
  /// Dock labels and badge numbers.
  TextStyle get captionStrong => TextStyle(fontFamily: 'DMSans', fontSize: 12, height: 1.3, color: p.paper, fontVariations: const [FontVariation('wght', 600), FontVariation('opsz', 12)], fontFeatures: _tab);
  TextStyle get captionBold => TextStyle(fontFamily: 'DMSans', fontSize: 12, height: 1.0, color: p.ink, fontVariations: const [FontVariation('wght', 700), FontVariation('opsz', 12)], fontFeatures: _tab);
  /// A heavier body for emphasis inside rows (e.g. a leaderboard name).
  TextStyle get bodyStrong => TextStyle(fontFamily: 'DMSans', fontSize: 16, height: 1.4, color: p.paper, fontVariations: const [FontVariation('wght', 600), FontVariation('opsz', 16)], fontFeatures: _tab);

  // IBM Plex Mono: ticking numbers only
  TextStyle get mono => TextStyle(fontFamily: 'PlexMono', fontWeight: FontWeight.w500, fontSize: 13, height: 1.2, letterSpacing: .4, color: p.paper, fontFeatures: _tab);

  // Instrument Serif italic: "vs" and the loader tagline only
  TextStyle get serif => TextStyle(fontFamily: 'InstrumentSerif', fontStyle: FontStyle.italic, fontSize: 20, height: 1.2, color: p.paper);

  /// DMSans at any weight/size (keeps the variable axes consistent).
  TextStyle dm(double size, {double weight = 400, Color? color, double height = 1.4}) =>
      TextStyle(fontFamily: 'DMSans', fontSize: size, height: height, color: color ?? p.paper,
          fontVariations: _dm(weight, size), fontFeatures: _tab);
}


/// The type scale, following the theme (§2.2). Getters: not usable in `const` expressions.
abstract final class T {
  static const _s = TypeScale(null);
  static TextStyle get displayXL => _s.displayXL;
  static TextStyle get displayL => _s.displayL;
  static TextStyle get displayM => _s.displayM;
  static TextStyle get displayS => _s.displayS;
  static TextStyle get title => _s.title;
  static TextStyle get scoreXL => _s.scoreXL;
  static TextStyle get scoreL => _s.scoreL;
  static TextStyle get scoreM => _s.scoreM;
  static TextStyle get scoreS => _s.scoreS;
  static TextStyle get body => _s.body;
  static TextStyle get bodyS => _s.bodyS;
  static TextStyle get label => _s.label;
  static TextStyle get caption => _s.caption;
  static TextStyle get captionStrong => _s.captionStrong;
  static TextStyle get captionBold => _s.captionBold;
  static TextStyle get bodyStrong => _s.bodyStrong;
  static TextStyle get mono => _s.mono;
  static TextStyle get serif => _s.serif;
  static TextStyle dm(double size, {double weight = 400, Color? color, double height = 1.4}) => _s.dm(size, weight: weight, color: color, height: height);
}

/// The dark theme's type scale, whatever the theme: type over photographs, scrims and the TV loader.
abstract final class TD {
  static const _s = TypeScale(Palette.night);
  static TextStyle get displayXL => _s.displayXL;
  static TextStyle get displayL => _s.displayL;
  static TextStyle get displayM => _s.displayM;
  static TextStyle get displayS => _s.displayS;
  static TextStyle get title => _s.title;
  static TextStyle get scoreXL => _s.scoreXL;
  static TextStyle get scoreL => _s.scoreL;
  static TextStyle get scoreM => _s.scoreM;
  static TextStyle get scoreS => _s.scoreS;
  static TextStyle get body => _s.body;
  static TextStyle get bodyS => _s.bodyS;
  static TextStyle get label => _s.label;
  static TextStyle get caption => _s.caption;
  static TextStyle get captionStrong => _s.captionStrong;
  static TextStyle get captionBold => _s.captionBold;
  static TextStyle get bodyStrong => _s.bodyStrong;
  static TextStyle get mono => _s.mono;
  static TextStyle get serif => _s.serif;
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
