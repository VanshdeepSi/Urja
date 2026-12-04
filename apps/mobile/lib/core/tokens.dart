// Design tokens (APP_DESIGN.md §2). Colour `C` (themed) and `D` (always dark), radii `R`, spacing `Sp`, layout `L`, eras `Era`, tabs `AppTab`.
import 'package:material_ui/material_ui.dart';

/// One theme's colours. The names keep their dark-theme meaning ("ink" is the background, "paper" the text): in the
/// light theme they swap roles, so every screen built on [C] follows the theme without knowing about it.
class Palette {
  const Palette({required this.dark, required this.ink, required this.ink2, required this.ink3, required this.ink4, required this.paper,
      required this.muted, required this.faint, required this.line, required this.clay, required this.blue, required this.indigo,
      required this.gold, required this.rose, required this.onAccent});
  final bool dark;
  final Color ink, ink2, ink3, ink4, paper, muted, faint, line, clay, blue, indigo, gold, rose, onAccent;

  /// Dark broadcast glass (the original theme).
  static const night = Palette(dark: true, ink: D.ink, ink2: D.ink2, ink3: D.ink3, ink4: D.ink4, paper: D.paper, muted: D.muted, faint: D.faint,
      line: D.line, clay: D.clay, blue: D.blue, indigo: D.indigo, gold: D.gold, rose: D.rose, onAccent: D.ink);

  /// Daylight: warm newsprint with ink type. Raised surfaces get lighter; the accents deepen so they hold as text on
  /// paper (4.5:1 or better), and text on an accent fill turns cream.
  static const day = Palette(
    dark: false,
    ink: Color(0xFFE9E1D0), // background
    ink2: Color(0xFFF2ECDD), // cards, rows, dock
    ink3: Color(0xFFF9F5EA), // sheets, buttons, pressed, selected
    ink4: Color(0xFFDBD2BE), // skeleton, disabled
    paper: Color(0xFF191512), // primary text
    muted: Color(0xFF5F574B), // secondary text
    faint: Color(0xFF9C9281),
    line: Color(0x24191512),
    clay: Color(0xFFB8501B),
    blue: Color(0xFF2563C4),
    indigo: Color(0xFF4A4ECC),
    gold: Color(0xFF96670B),
    rose: Color(0xFFC22F4B),
    onAccent: Color(0xFFFFF9EC),
  );

  /// The theme in force. Set by the app root (`ThemeDriver`) before it rebuilds the tree; never set it elsewhere.
  static Palette current = night;
}

/// Colour (§2.1), following the theme. Surfaces separate by tone only: no shadows, no borders (except the dock's
/// hairline). These are getters, so they can't sit in `const` expressions; anything that must stay dark whatever the
/// theme (the TV loader, type over photographs, the pitch drawings) uses [D] instead.
abstract final class C {
  static Color get ink => Palette.current.ink; // background
  static Color get ink2 => Palette.current.ink2; // cards, rows, dock
  static Color get ink3 => Palette.current.ink3; // sheets, buttons, pressed, selected
  static Color get ink4 => Palette.current.ink4; // skeleton, disabled
  static Color get paper => Palette.current.paper; // primary text
  static Color get muted => Palette.current.muted; // secondary text; losers and misses
  static Color get faint => Palette.current.faint; // decoration and disabled only, never meaningful text
  static Color get line => Palette.current.line; // hairlines
  static const print = D.print; // printed paper: the pass and the slip (the same object in both themes)
  static const printInk = D.printInk; // text on print
  static Color get clay => Palette.current.clay;
  static Color get blue => Palette.current.blue;
  static Color get indigo => Palette.current.indigo;
  static Color get gold => Palette.current.gold; // also marks points
  static Color get rose => Palette.current.rose; // LIVE ONLY. Countdowns never turn rose.
  static const turf1 = D.turf1;
  static const turf2 = D.turf2;
  static const chalk = D.chalk;
  static const loaderBlack = D.loaderBlack;
  static const loaderInner = D.loaderInner;

  /// Side colours for score flashes and timeline bars: home clay, away blue.
  static Color get home => clay;
  static Color get away => blue;

  /// Text on an accent fill: ink on the dark theme's bright accents, cream on the light theme's deep ones.
  static Color get onAccent => Palette.current.onAccent;

  /// Whether the dark theme is in force.
  static bool get isDark => Palette.current.dark;

  /// An accent as a solid fill (a primary button, the dock's pill, a switch that is on). The light theme's accents are
  /// deepened to hold as text on paper; as a slab of colour that reads as mud, so fills keep the bright festival
  /// colour in both themes, with ink on top ([onFill]).
  static Color fill(Color accent) {
    const from = Palette.day, to = Palette.night;
    if (accent == from.clay) return to.clay;
    if (accent == from.blue) return to.blue;
    if (accent == from.indigo) return to.indigo;
    if (accent == from.gold) return to.gold;
    if (accent == from.rose) return to.rose;
    return accent;
  }

  /// Text and icons on a [fill]: ink in both themes.
  static const onFill = D.ink;

  /// An accent captured under one theme (a route keeps the accent of the tab that opened it), as the theme in force
  /// now spells it. Other colours pass through.
  static Color retheme(Color c) {
    final now = Palette.current;
    for (final p in const [Palette.night, Palette.day]) {
      if (c == p.clay) return now.clay;
      if (c == p.blue) return now.blue;
      if (c == p.indigo) return now.indigo;
      if (c == p.gold) return now.gold;
      if (c == p.rose) return now.rose;
    }
    return c;
  }
}

/// The dark theme's colours as constants: for everything that stays dark in both themes (the TV loader, scrims and type
/// over photographs, the pitch surfaces) and for the printed-paper objects.
abstract final class D {
  static const ink = Color(0xFF0E0C0B);
  static const ink2 = Color(0xFF1A1715);
  static const ink3 = Color(0xFF24201D);
  static const ink4 = Color(0xFF2E2925);
  static const paper = Color(0xFFF3ECDE);
  static const muted = Color(0xFFA39A8C); // 7.0:1 on ink
  static const faint = Color(0xFF6F675D);
  static const line = Color(0x1AF3ECDE); // paper @ 10%
  static const print = Color(0xFFF1ECDC);
  static const printInk = Color(0xFF11100E);
  static const clay = Color(0xFFD9733B);
  static const blue = Color(0xFF5B9BF2);
  static const indigo = Color(0xFF7C7FE6);
  static const gold = Color(0xFFE3AC4F);
  static const rose = Color(0xFFD9536A);
  static const turf1 = Color(0xFF1D3A24); // grass: football, cricket and hockey surfaces (and the athletics infield) only
  static const turf2 = Color(0xFF22432A);
  static const chalk = Color(0xB3E9E4D6); // #E9E4D6 @ 70%
  static const loaderBlack = Color(0xFF050404); // the TV loader's outer black = the native splash
  static const loaderInner = Color(0xFF151210);
  static const home = clay;
  static const away = blue;
  static const onAccent = ink;
}

/// The four eras of URJA 2027 (era colours together appear only on era content: stamps, ident bars, avatar ring, tile
/// bands). They are the festival's own colours, the same in both themes.
enum Era {
  aadi('AADI', 'Era of Kings', D.clay, 'assets/photos/aadi-sd.webp'),
  virasat('VIRASAT', 'The Legacy', D.indigo, 'assets/photos/virasat-sd.webp'),
  udaan('UDAAN', 'The Transformation', D.blue, 'assets/photos/udaan-sd.webp'),
  vijay('VIJAY', 'The Future', D.gold, 'assets/photos/vijay-sd.webp');

  const Era(this.label, this.meaning, this.color, this.photo);
  final String label, meaning, photo;
  final Color color;

  static Era? fromWire(String? s) => switch (s) { 'aadi' => aadi, 'virasat' => virasat, 'udaan' => udaan, 'vijay' => vijay, _ => null };

  /// Era band colour for the i-th item in a cycling sequence (clay → indigo → blue → gold).
  static Color cycle(int i) => values[i % 4].color;
}

/// The four tabs. Each wears one era colour as its accent; pushed routes keep the accent of the tab that opened them.
enum AppTab {
  home('Home'),
  live('Live'),
  predict('Predict'),
  profile('Profile');

  const AppTab(this.label);
  final String label;
  Color get accent => switch (this) { home => C.clay, live => C.blue, predict => C.indigo, profile => C.gold };

  static AppTab? fromWire(String? s) => switch (s) { 'home' => home, 'live' => live, 'predict' => predict, 'profile' => profile, _ => null };
}

/// Radii (§2.3). Cards and tiles use [RoundedSuperellipseBorder].
abstract final class R {
  static const double card = 20, tile = 16, chip = 14, button = 16, sheet = 28, dock = 32, pass = 16;
  static ShapeBorder shape(double r) => RoundedSuperellipseBorder(borderRadius: BorderRadius.circular(r));
  static const cardShape = RoundedSuperellipseBorder(borderRadius: BorderRadius.all(Radius.circular(card)));
  static const tileShape = RoundedSuperellipseBorder(borderRadius: BorderRadius.all(Radius.circular(tile)));
  static const chipShape = RoundedSuperellipseBorder(borderRadius: BorderRadius.all(Radius.circular(chip)));
  static const buttonShape = RoundedSuperellipseBorder(borderRadius: BorderRadius.all(Radius.circular(button)));
  static const stadium = StadiumBorder();
}

/// Spacing scale 4/8/12/16/20/24/32/40/56 (§2.3).
abstract final class Sp {
  static const double x1 = 4, x2 = 8, x3 = 12, x4 = 16, x5 = 20, x6 = 24, x8 = 32, x10 = 40, x14 = 56;
  static const double gutter = 16, section = 32, titleGap = 12;
}

/// Layout constants (§5, §6.1) at the 390×844 reference.
abstract final class L {
  static const double target = 48; // minimum tap target
  static const double edgeInset = 24; // horizontal-gesture zones stay this far from the screen edges
  static const double tabBottomPadding = 128; // every tab's CustomScrollView ends with this much space (the dock lives there)
  static const double dockHeight = 64, dockGap = 12, dockSide = 16; // capsule 358×64, 12 above the bottom inset
  static const double dockCompactHeight = 52, dockCompactWidth = 264;
  static const double dockScrim = 120;
  static const double topBar = 56; // y 47–103 below the top inset
  /// Distance from the screen bottom to the top of the dock capsule, given the bottom inset.
  static double dockTop(double bottomInset) => bottomInset + dockGap + dockHeight;
}
