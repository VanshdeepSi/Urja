import 'package:material_ui/material_ui.dart';

/// The URJA design language, shared with the website: warm ink, paper, and one colour per era.
class U {
  static const ink = Color(0xFF0E0C0B);
  static const ink2 = Color(0xFF1A1715);
  static const paper = Color(0xFFF3ECDE);
  static const muted = Color(0xFFA39A8C);
  static const line = Color(0x1FF3ECDE);
  static const clay = Color(0xFFD9733B);
  static const indigo = Color(0xFF7C7FE6);
  static const blue = Color(0xFF5B9BF2);
  static const gold = Color(0xFFE3AC4F);
  static const rose = Color(0xFFD9536A);
  static const live = Color(0xFFD9536A);

  static const eras = [
    (id: 'aadi', name: 'AADI', sub: 'The Origin', color: clay),
    (id: 'virasat', name: 'VIRASAT', sub: 'The Legacy', color: indigo),
    (id: 'udaan', name: 'UDAAN', sub: 'The Transformation', color: blue),
    (id: 'vijay', name: 'VIJAY', sub: 'The Future', color: gold),
  ];

  static TextStyle display(double size, {Color color = paper}) =>
      TextStyle(fontFamily: 'Barlow', fontWeight: FontWeight.w800, fontSize: size, height: .9, color: color, letterSpacing: -.2);
  static TextStyle label(double size, {Color color = muted}) =>
      TextStyle(fontFamily: 'Barlow', fontWeight: FontWeight.w700, fontSize: size, letterSpacing: 1.4, color: color);
  static TextStyle body(double size, {Color color = paper}) => TextStyle(fontFamily: 'DMSans', fontSize: size, height: 1.45, color: color);
  static TextStyle mono(double size, {Color color = muted}) =>
      TextStyle(fontFamily: 'PlexMono', fontSize: size, letterSpacing: 1.2, color: color);

  static ThemeData theme() => ThemeData(
        brightness: Brightness.dark,
        scaffoldBackgroundColor: ink,
        colorScheme: const ColorScheme.dark(primary: gold, secondary: clay, surface: ink2),
        fontFamily: 'DMSans',
        splashFactory: InkSparkle.splashFactory,
      );
}
