// UrjaApp: the theme, bouncing scroll physics everywhere,
// text scale clamped to 1.3, reduced motion (platform or Settings), and QA inset emulation (47/34) on dev web builds.
// The authenticated navigator is created only when the session is verified.
import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import '../core/keys.dart';
import '../core/motion.dart';
import '../core/theme.dart';
import '../core/tokens.dart';
import '../data/store.dart';
import '../features/auth/sign_in_page.dart';
import 'qa.dart';
import 'routes.dart';
import 'shell.dart';

class UrjaApp extends StatefulWidget {
  const UrjaApp({super.key, required this.store, this.qa = QaParams.none});
  final AppStore store;
  final QaParams qa;

  @override
  State<UrjaApp> createState() => _UrjaAppState();
}

class _UrjaAppState extends State<UrjaApp> {
  bool _qaSignInAttempted = false;

  Future<void> _restoreSession() async {
    final email = _qaSignInAttempted ? null : widget.qa.signInAs;
    _qaSignInAttempted = true;
    final store = widget.store;
    if (email != null) {
      try {
        await store.signInDev(email, name: email == 'dev@thapar.edu' ? 'Aarav Mehta' : null);
        return;
      } catch (_) {}
    }
    await store.refreshMe();
  }

  @override
  Widget build(BuildContext context) {
    final store = widget.store, qa = widget.qa;
    Routes.store = store;
    if (qa.reducedMotion) store.settings.forceReduced = true;
    if (qa.theme != null) store.settings.forceTheme = switch (qa.theme) { 'light' => ThemePref.light, 'dark' => ThemePref.dark, _ => null };
    return AppScope(
      store: store,
      child: ThemeDriver(settings: store.settings, builder: (context) => ValueListenableBuilder<SessionState>(
        valueListenable: store.session,
        builder: (context, session, _) {
          final signedIn = session.signedIn;
          Widget signInPage() => SignInPage(
            restoreSession: store.hasSavedSession || (!_qaSignInAttempted && qa.signInAs != null) ? _restoreSession : null,
          );
          return MaterialApp(
            title: 'URJA 2027',
            debugShowCheckedModeBanner: false,
            // Changing the navigator key destroys the previous session's route stack.
            navigatorKey: signedIn ? rootNavigatorKey : null,
            navigatorObservers: signedIn ? [_DockRestorer(store)] : const [],
            theme: buildTheme(),
            color: C.ink,
            scrollBehavior: const _UrjaScroll(),
            onGenerateInitialRoutes: (_) => [
              UrjaPageRoute<void>(
                builder: (_) => signedIn ? Shell(qa: qa) : signInPage(),
                settings: const RouteSettings(name: '/'),
              ),
            ],
            // Protected pages are opened through Routes.* rather than named routes.
            onGenerateRoute: (_) => null,
            onUnknownRoute: (s) => UrjaPageRoute<void>(builder: (_) => signedIn ? const SizedBox.shrink() : signInPage(), settings: s),
            builder: (context, child) {
              var mq = MediaQuery.of(context);
              // QA builds emulate the phone insets so screenshots match the spec's coordinates.
              if (kIsWeb && qa.emulateInsets && const bool.fromEnvironment('URJA_DEV_LOGIN')) {
                const pad = EdgeInsets.only(top: 47, bottom: 34);
                mq = mq.copyWith(padding: pad, viewPadding: pad);
              }
              mq = mq.copyWith(textScaler: mq.textScaler.clamp(maxScaleFactor: 1.3));
              return MediaQuery(
                data: mq,
                child: ListenableBuilder(
                  listenable: store.settings,
                  builder: (context, _) => Motion(reduced: store.settings.reducedFor(mq.disableAnimations), child: child!),
                ),
              );
            },
          );
        },
      )),
    );
  }
}

/// Applies the theme (Settings → Appearance, or the phone's own setting): sets [Palette.current], the system bars'
/// icon colours, and rebuilds and repaints the whole tree in place, so switching keeps every route, sheet and scroll
/// position where it was. [C] and [T] are plain getters over the palette, which is why the tree is told by hand.
class ThemeDriver extends StatefulWidget {
  const ThemeDriver({super.key, required this.settings, required this.builder});
  final AppSettings settings;
  final WidgetBuilder builder;
  @override
  State<ThemeDriver> createState() => _ThemeDriverState();
}

class _ThemeDriverState extends State<ThemeDriver> with WidgetsBindingObserver {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    widget.settings.addListener(_apply);
    _apply(first: true);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    widget.settings.removeListener(_apply);
    super.dispose();
  }

  @override
  void didChangePlatformBrightness() => _apply();

  void _apply({bool first = false}) {
    final platformDark = WidgetsBinding.instance.platformDispatcher.platformBrightness == Brightness.dark;
    final next = widget.settings.darkFor(platformDark) ? Palette.night : Palette.day;
    if (!first && identical(next, Palette.current)) return;
    Palette.current = next;
    SystemChrome.setSystemUIOverlayStyle(SystemUiOverlayStyle(
      statusBarColor: const Color(0x00000000),
      statusBarIconBrightness: next.dark ? Brightness.light : Brightness.dark,
      statusBarBrightness: next.dark ? Brightness.dark : Brightness.light,
      systemNavigationBarColor: next.ink,
      systemNavigationBarIconBrightness: next.dark ? Brightness.light : Brightness.dark,
    ));
    if (first || !mounted) return;
    void visit(Element e) {
      e.markNeedsBuild();
      final r = e.renderObject;
      if (r != null && r.attached) r.markNeedsPaint();
      e.visitChildren(visit);
    }

    visit(context as Element);
  }

  @override
  Widget build(BuildContext context) => widget.builder(context);
}

class _UrjaScroll extends MaterialScrollBehavior {
  const _UrjaScroll();
  @override
  ScrollPhysics getScrollPhysics(BuildContext context) => const BouncingScrollPhysics(parent: AlwaysScrollableScrollPhysics());
  @override
  Widget buildOverscrollIndicator(BuildContext context, Widget child, ScrollableDetails details) => child;
  @override
  Widget buildScrollbar(BuildContext context, Widget child, ScrollableDetails details) => child;
  @override
  Set<PointerDeviceKind> get dragDevices => const {PointerDeviceKind.touch, PointerDeviceKind.mouse, PointerDeviceKind.stylus, PointerDeviceKind.trackpad};
}

/// A route or sheet closing restores the compact dock.
class _DockRestorer extends NavigatorObserver {
  _DockRestorer(this.store);
  final AppStore store;
  @override
  void didPop(Route<dynamic> route, Route<dynamic>? previousRoute) => store.dock.restore();
  @override
  void didRemove(Route<dynamic> route, Route<dynamic>? previousRoute) => store.dock.restore();
}
