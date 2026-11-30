// Design tokens (APP_DESIGN.md §2). Colour `C`, radii `R`, spacing `Sp`, layout `L`, eras `Era`, tabs `AppTab`.
import 'package:material_ui/material_ui.dart';

/// Colour (§2.1). Surfaces separate by tone only: no shadows, no borders (except the dock's hairline).
abstract final class C {
  static const ink = Color(0xFF0E0C0B); // background
  static const ink2 = Color(0xFF1A1715); // cards, rows, dock
  static const ink3 = Color(0xFF24201D); // sheets, buttons, pressed, selected
  static const ink4 = Color(0xFF2E2925); // skeleton, disabled
  static const paper = Color(0xFFF3ECDE); // primary text
  static const muted = Color(0xFFA39A8C); // secondary text (7.0:1 on ink); losers and misses
  static const faint = Color(0xFF6F675D); // decoration and disabled only, never meaningful text
  static const line = Color(0x1AF3ECDE); // paper @ 10%: hairlines
  static const print = Color(0xFFF1ECDC); // printed paper: the pass and the slip
  static const printInk = Color(0xFF11100E); // text on print
  static const clay = Color(0xFFD9733B);
  static const blue = Color(0xFF5B9BF2);
  static const indigo = Color(0xFF7C7FE6);
  static const gold = Color(0xFFE3AC4F); // also marks points
  static const rose = Color(0xFFD9536A); // LIVE ONLY. Countdowns never turn rose.
  static const turf1 = Color(0xFF1D3A24); // face-off cards for football, cricket and hockey only
  static const turf2 = Color(0xFF22432A);
  static const chalk = Color(0xB3E9E4D6); // #E9E4D6 @ 70%
  static const loaderBlack = Color(0xFF050404); // the TV loader's outer black = the native splash
  static const loaderInner = Color(0xFF151210);

  /// Side colours for score flashes and timeline bars: home clay, away blue.
  static const home = clay;
  static const away = blue;

  /// Text on an accent fill is always ink (5.4:1 or better).
  static const onAccent = ink;
}

/// The four eras of URJA 2027 (era colours together appear only on era content: stamps, ident bars, avatar ring, tile bands).
enum Era {
  aadi('AADI', 'The Origin', C.clay, 'assets/photos/aadi-sd.webp'),
  virasat('VIRASAT', 'The Legacy', C.indigo, 'assets/photos/virasat-sd.webp'),
  udaan('UDAAN', 'The Transformation', C.blue, 'assets/photos/udaan-sd.webp'),
  vijay('VIJAY', 'The Future', C.gold, 'assets/photos/vijay-sd.webp');

  const Era(this.label, this.meaning, this.color, this.photo);
  final String label, meaning, photo;
  final Color color;

  static Era? fromWire(String? s) => switch (s) { 'aadi' => aadi, 'virasat' => virasat, 'udaan' => udaan, 'vijay' => vijay, _ => null };

  /// Era band colour for the i-th item in a cycling sequence (clay → indigo → blue → gold).
  static Color cycle(int i) => values[i % 4].color;
}

/// The four tabs. Each wears one era colour as its accent; pushed routes keep the accent of the tab that opened them.
enum AppTab {
  home('Home', C.clay),
  live('Live', C.blue),
  predict('Predict', C.indigo),
  profile('Profile', C.gold);

  const AppTab(this.label, this.accent);
  final String label;
  final Color accent;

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
