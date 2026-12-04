// The Material theme, configured so nothing Material-looking leaks through: no ink ripples, no shadows, ink surfaces,
// DM Sans everywhere, era-coloured selection.
import 'package:material_ui/material_ui.dart';
import 'tokens.dart';
import 'type.dart';

ThemeData buildTheme() {
  final dark = C.isDark;
  final scheme = (dark ? ColorScheme.dark : ColorScheme.light)(
    primary: C.paper, onPrimary: C.ink, secondary: C.clay, onSecondary: C.ink, surface: C.ink, onSurface: C.paper,
    surfaceContainerLowest: C.ink, surfaceContainerLow: C.ink2, surfaceContainer: C.ink2, surfaceContainerHigh: C.ink3, surfaceContainerHighest: C.ink4,
    error: C.clay, onError: C.ink, outline: C.line, outlineVariant: C.line,
  );
  return ThemeData(
    useMaterial3: true,
    brightness: dark ? Brightness.dark : Brightness.light,
    colorScheme: scheme,
    scaffoldBackgroundColor: C.ink,
    canvasColor: C.ink,
    fontFamily: 'DMSans',
    splashFactory: NoSplash.splashFactory, // no ink ripples (law 4); Pressable scales instead
    splashColor: Colors.transparent,
    highlightColor: Colors.transparent,
    hoverColor: Colors.transparent,
    focusColor: C.line,
    dividerColor: C.line,
    materialTapTargetSize: MaterialTapTargetSize.padded,
    visualDensity: VisualDensity.standard,
    textTheme: TextTheme(
      displayLarge: T.displayXL, displayMedium: T.displayL, displaySmall: T.displayM,
      headlineMedium: T.displayS, titleLarge: T.title, titleMedium: T.label, bodyLarge: T.body, bodyMedium: T.bodyS,
      bodySmall: T.caption, labelLarge: T.label, labelMedium: T.caption, labelSmall: T.caption,
    ),
    textSelectionTheme: TextSelectionThemeData(cursorColor: C.paper, selectionColor: C.paper.withValues(alpha: .25), selectionHandleColor: C.paper),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: C.ink3,
      hintStyle: T.body.copyWith(color: C.muted),
      labelStyle: T.bodyS.copyWith(color: C.muted),
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(R.button), borderSide: BorderSide.none),
      enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(R.button), borderSide: BorderSide.none),
      focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(R.button), borderSide: BorderSide(color: C.muted, width: 1)),
      errorBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(R.button), borderSide: BorderSide(color: C.clay, width: 1)),
      focusedErrorBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(R.button), borderSide: BorderSide(color: C.clay, width: 1)),
      errorStyle: T.caption.copyWith(color: C.paper),
    ),
    switchTheme: SwitchThemeData(
      thumbColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? C.onFill : C.muted),
      trackColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? C.fill(C.gold) : C.ink4),
      trackOutlineColor: const WidgetStatePropertyAll(Colors.transparent),
    ),
    progressIndicatorTheme: ProgressIndicatorThemeData(color: C.paper, linearTrackColor: C.ink4),
    scrollbarTheme: const ScrollbarThemeData(thickness: WidgetStatePropertyAll(0)),
    iconTheme: IconThemeData(color: C.paper, size: 22),
    pageTransitionsTheme: const PageTransitionsTheme(builders: {
      TargetPlatform.android: FadeForwardsPageTransitionsBuilder(),
      TargetPlatform.iOS: FadeForwardsPageTransitionsBuilder(),
    }),
  );
}
