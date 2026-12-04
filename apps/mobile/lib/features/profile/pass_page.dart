// PassPage (APP_DESIGN.md §6.6): the pass, full screen on `print`. The QR at 264 (urja:pass:v1:<token>), the name,
// the college and the stamps; "Refreshes in 0:24" with a gold hairline.
//   Brightness goes to max (screen_brightness, not on web) and is restored on exit.
//   The token swaps when less than 30 s of validity remain; GET /v1/me/pass every 10 s, so a volunteer's stamp lands
//   live with the stamp moment (and a gold "+5").
//   Offline: a cached token while it is valid ("Offline · valid for 0:31"), then "Connect to show your pass" + Retry.
// Opening from the Profile card, the paper grows out of the card (a container morph); drag down or the chevron closes.
import 'dart:async';
import 'dart:math' as math;
import 'package:flutter/foundation.dart';
import 'package:flutter/semantics.dart';
import 'package:material_ui/material_ui.dart';
import 'package:screen_brightness/screen_brightness.dart';
import '../../app/routes.dart';
import '../../core/format.dart';
import '../../core/haptics.dart';
import '../../core/motion.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../data/store.dart';
import '../../ui/countdown.dart';
import '../../ui/pressable.dart';
import '../../ui/shake.dart';
import '../../ui/urja_mark.dart';
import 'pass_card.dart';
import 'pass_token.dart';
import 'stamp.dart';

class PassPage extends StatefulWidget {
  const PassPage({super.key});
  @override
  State<PassPage> createState() => _PassPageState();
}

class _PassPageState extends State<PassPage> with TickerProviderStateMixin {
  final _pageKey = GlobalKey(debugLabel: 'pass-page');
  late final AppStore store = AppScope.of(context);
  late final PassTokens tokens = PassTokens.of(store);
  late final _dip = AnimationController.unbounded(vsync: this);
  late final _pop = AnimationController(vsync: this, duration: const Duration(milliseconds: 1400));
  late final player = StampPlayer(vsync: this, onContact: (_) {
    _dip.animateWith(Spring.pop.sim(_dip.value, 0, velocity: 190));
    _pop.forward(from: 0);
  });
  Rect? _origin;
  bool _init = false, _dragPopped = false, _closing = false;
  /// Eras the page has shown (inked); anything new from the poll plays its moment.
  Set<Era>? _known;
  Era? _lastStamped;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_init) return;
    _init = true;
    _origin = PassOrigin.rect;
    final me = store.me.value;
    if (me != null) _known = {for (final e in me.stamps) if (!store.unseenStamps.value.contains(e)) e};
    tokens.addListener(_onTokens);
    tokens.watch();
    store.session.addListener(_onSession);
    _brightness(true);
    if (tokens.stamps != null) _onTokens();
  }

  @override
  void dispose() {
    tokens.removeListener(_onTokens);
    tokens.unwatch();
    store.session.removeListener(_onSession);
    _brightness(false);
    _dip.dispose();
    _pop.dispose();
    player.dispose();
    super.dispose();
  }

  Future<void> _brightness(bool max) async {
    if (kIsWeb) return;
    try {
      if (max) {
        await ScreenBrightness.instance.setApplicationScreenBrightness(1);
      } else {
        await ScreenBrightness.instance.resetApplicationScreenBrightness();
      }
    } catch (_) {/* brightness is a nicety */}
  }

  void _onSession() {
    if (!store.signedIn) _close();
  }

  void _close() {
    if (_closing || !mounted) return;
    _closing = true;
    Navigator.of(context).maybePop();
  }

  void _onTokens() {
    final got = tokens.stamps;
    if (got == null) return;
    final known = _known;
    if (known == null) {
      _known = {...got};
      return;
    }
    final fresh = [for (final e in got) if (!known.contains(e)) e];
    if (fresh.isEmpty) return;
    known.addAll(fresh);
    _land(fresh);
  }

  Future<void> _land(List<Era> eras) async {
    player.hold(eras);
    // let the new row build with the slots held blank, then ink them
    await Future<void>.delayed(const Duration(milliseconds: 250));
    if (!mounted) return;
    for (final e in eras) {
      _lastStamped = e;
      if (mounted) {
        SemanticsService.sendAnnouncement(View.of(context), '${e.label} stamp collected. Plus 5 points.', TextDirection.ltr);
      }
    }
    await player.play(eras, reduced: Motion.reducedOf(context));
    // the app learns about it too (points, the dock ring); the user has seen it here
    await store.refreshMe();
    store.markStampsSeen();
  }

  @override
  Widget build(BuildContext context) {
    final mq = MediaQuery.of(context);
    // the GlobalKey lets the page reparent (not remount) when the open animation ends and its wrappers drop away
    final page = KeyedSubtree(key: _pageKey, child: DragDismiss.static(
      onDismiss: () {
        _dragPopped = true;
        _close();
      },
      child: Stack(children: [
        const Positioned.fill(child: PassPaper()),
        Positioned.fill(child: AnimatedBuilder(animation: _dip, builder: (context, child) => Transform.translate(offset: Offset(0, _dip.value), child: child), child: _content(mq))),
      ]),
    ));
    final route = ModalRoute.of(context);
    final anim = route?.animation;
    final origin = _origin;
    if (anim == null || origin == null || Motion.of(context).reduced) return page;
    return AnimatedBuilder(
      animation: anim,
      child: page,
      builder: (context, child) {
        final t = anim.value.clamp(0.0, 1.0);
        if (t >= 1 || _dragPopped) return child!;
        final size = mq.size;
        final rect = Rect.lerp(origin, Offset.zero & size, t)!;
        final radius = R.pass * (1 - t);
        final me = store.me.value;
        final user = me?.user ?? store.session.value.user;
        // the card's face fades out as the paper grows; the page's own content fades in after it
        final faceOut = (1 - t / .3).clamp(0.0, 1.0);
        final contentIn = Curves.easeOut.transform(((t - .3) / .6).clamp(0.0, 1.0));
        return Transform.translate(
          offset: Offset(0, -(1 - t) * 24), // cancel the route's rise: the paper grows from the card where it is
          child: Stack(children: [
            // the paper grows out of the card, the card's face fading as it goes
            Positioned.fromRect(
              rect: rect,
              child: IgnorePointer(
                child: ClipRSuperellipse(
                  borderRadius: BorderRadius.circular(radius),
                  child: Stack(children: [
                    const Positioned.fill(child: PassPaper()),
                    if (faceOut > 0)
                      Positioned(
                        left: 0,
                        top: 0,
                        // the card may be scaled down to fit a narrow screen; draw its face at the card's size
                        width: origin.width,
                        height: origin.width * passSize.height / passSize.width,
                        child: Opacity(
                          opacity: faceOut,
                          child: FittedBox(child: PassFront(name: user?.name ?? '', college: user?.college, stamps: me?.stamps ?? const [])),
                        ),
                      ),
                  ]),
                ),
              ),
            ),
            // the page itself, clipped to the same shape, fading in on top
            ClipPath(clipper: _MorphClipper(rect, radius), child: Opacity(opacity: contentIn, child: child)),
          ]),
        );
      },
    );
  }

  Widget _content(MediaQueryData mq) {
    final ink = C.printInk;
    return ListenableBuilder(
      listenable: Listenable.merge([store.me, store.session]),
      builder: (context, _) {
        final me = store.me.value;
        final user = me?.user ?? store.session.value.user;
        return Padding(
          padding: EdgeInsets.only(top: mq.padding.top, bottom: mq.padding.bottom + 12),
          child: LayoutBuilder(builder: (context, box) {
            // Everything but the QR is fixed; the QR region takes what is left and sizes the QR from it (264 at most),
            // so the page fits a 320×568 phone at text scale 1.3 as well as a tall one. The closing caption only shows
            // when there is room for it. Below [_minHeight] the page scrolls rather than overflow.
            final roomy = box.maxHeight >= 620;
            final column = Column(children: [
              _topBar(ink),
              const Spacer(),
              // who
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 24),
                child: Column(children: [
                  FittedBox(
                    fit: BoxFit.scaleDown,
                    child: FixedText(user?.name ?? '', maxLines: 1, style: T.displayL.copyWith(color: ink)),
                  ),
                  if (user?.college != null) ...[
                    const SizedBox(height: 6),
                    Text(user!.college!, textAlign: TextAlign.center, maxLines: 2, overflow: TextOverflow.ellipsis,
                        style: T.bodyS.copyWith(color: ink.withValues(alpha: .68))),
                  ],
                ]),
              ),
              // the QR and its countdown
              Expanded(flex: 8, child: _qrRegion()),
              // stamps
              SizedBox(
                width: 300,
                child: Stack(clipBehavior: Clip.none, children: [
                  StampRow(stamps: _stampsShown(me?.stamps), player: player),
                  if (_lastStamped != null)
                    AnimatedBuilder(
                      animation: _pop,
                      builder: (context, _) {
                        final i = _lastStamped!.index;
                        final x = i * (300 - 56) / 3 + 28;
                        return Positioned(left: x - 4, top: -30, child: PointsPop(t: _pop.value, text: '+5'));
                      },
                    ),
                ]),
              ),
              if (roomy) ...[
                const SizedBox(height: 18),
                Text('Your pass gets you stamped at each era', textAlign: TextAlign.center, style: T.bodyS.copyWith(color: ink.withValues(alpha: .68))),
                const SizedBox(height: 16),
              ] else
                const SizedBox(height: 8),
            ]);
            if (box.maxHeight >= _minHeight) return column;
            return SingleChildScrollView(child: SizedBox(height: _minHeight, child: column));
          }),
        );
      },
    );
  }

  /// The least height the page lays out in (a QR of about 130 at text scale 1.3); shorter screens scroll.
  static const _minHeight = 470.0;

  Widget _topBar(Color ink) => SizedBox(
        height: 56,
        child: Row(children: [
          const SizedBox(width: 4),
          Pressable(
            onTap: _close,
            semanticLabel: 'Close pass',
            excludeSemantics: true,
            child: SizedBox.square(dimension: 48, child: Icon(Icons.keyboard_arrow_down_rounded, size: 28, color: ink)),
          ),
          Expanded(
            child: FittedBox(
              fit: BoxFit.scaleDown,
              child: Row(mainAxisSize: MainAxisSize.min, children: [
                const UrjaLogo(height: 22, dark: true),
                const SizedBox(width: 8),
                FixedText('2027 pass', style: T.title.copyWith(color: ink)),
              ]),
            ),
          ),
          const SizedBox(width: 52),
        ]),
      );

  /// Stamps on the page: what the pass endpoint says (live), falling back to me.
  List<Era> _stampsShown(List<Era>? fromMe) {
    final live = tokens.stamps;
    if (live == null) return fromMe ?? const [];
    return [for (final e in Era.values) if (live.contains(e) || (fromMe?.contains(e) ?? false)) e];
  }

  Future<void> _retry() async {
    if (!await tokens.retry()) Haptics.light();
  }

  /// Sizes the QR from the room it has (at most 264, at least 120) and centres the block in it.
  Widget _qrRegion() => LayoutBuilder(builder: (context, box) {
        final tight = box.maxHeight < 400;
        final pad = tight ? 8.0 : 16.0;
        // viewfinder padding + bracket inset on both sides, then the gap, the countdown line, the gap and the hairline,
        // plus at least 16–24 px of air shared above the brackets and below the hairline (it never touches the stamps)
        final frame = 2 * (pad + 14);
        final chrome = frame + 4 + 20 + 10 + 2 + (tight ? 16 : 24);
        final room = math.min(box.maxHeight - chrome, box.maxWidth - frame - 32);
        final qrSize = room.clamp(120.0, 264.0).floorToDouble();
        return Center(
          child: ListenableBuilder(listenable: tokens, builder: (context, _) => _qrBlock(qrSize, pad)),
        );
      });

  Widget _qrBlock(double qrSize, double pad) {
    final ink = C.printInk;
    final view = tokens.view;
    final held = tokens.shown;

    Widget plate;
    if (held != null) {
      plate = AnimatedSwitcher(
        duration: Dur.base,
        child: PassQr(key: ValueKey(held.token.token), data: held.token.qrData, size: qrSize),
      );
    } else {
      plate = SizedBox.square(
        dimension: qrSize,
        child: switch (view) {
          // laid out at the full 264 and scaled down with the QR, so the words never overflow a small square
          PassView.connect || PassView.error => FittedBox(
              fit: BoxFit.scaleDown,
              child: SizedBox(
                width: 264,
                child: ConstrainedBox(
                  constraints: const BoxConstraints(minHeight: 264),
                  child: Center(
                    child: _NoPass(view: view, retrying: tokens.retrying, failures: tokens.retryFailures, onRetry: _retry),
                  ),
                ),
              ),
            ),
          _ => _QrLoading(size: qrSize),
        },
      );
    }

    return Column(mainAxisSize: MainAxisSize.min, children: [
      Padding(
        padding: EdgeInsets.all(pad),
        child: CustomPaint(painter: _Viewfinder(color: ink.withValues(alpha: held == null ? .18 : .5)), child: Padding(padding: const EdgeInsets.all(14), child: plate)),
      ),
      const SizedBox(height: 4),
      // only the countdown and its hairline tick each second; the QR above rebuilds when the token changes
      if (held == null)
        const SizedBox(height: 20 + 10 + 2)
      else
        EverySecond(builder: (context, _) => _countdown(held, view, qrSize)),
    ]);
  }

  Widget _countdown(HeldPass held, PassView view, double width) {
    final ink = C.printInk;
    final left = held.left(tokens.now());
    final double frac;
    final Widget line;
    if (view == PassView.offline) {
      frac = (left.inMilliseconds / held.life.inMilliseconds).clamp(0.0, 1.0);
      line = _labelled('Offline · valid for ', Fmt.clock(left));
    } else {
      final r = tokens.refreshesIn() ?? Duration.zero;
      final span = held.life - PassTokens.refreshBelow;
      frac = span.inMilliseconds <= 0 ? 0 : (r.inMilliseconds / span.inMilliseconds).clamp(0.0, 1.0);
      line = _labelled('Refreshes in ', Fmt.clock(r));
    }
    return Column(mainAxisSize: MainAxisSize.min, children: [
      SizedBox(height: 20, child: Center(child: line)),
      const SizedBox(height: 10),
      SizedBox(
        width: width,
        height: 2,
        child: Stack(children: [
          Positioned.fill(child: ColoredBox(color: ink.withValues(alpha: .12))),
          Align(
            alignment: Alignment.centerLeft,
            child: AnimatedContainer(duration: const Duration(milliseconds: 1000), curve: Curves.linear, width: width * frac, height: 2, color: C.gold),
          ),
        ]),
      ),
    ]);
  }

  Widget _labelled(String words, String clock) => Semantics(
        label: '$words$clock',
        excludeSemantics: true,
        child: Text.rich(
          TextSpan(children: [
            TextSpan(text: words, style: T.bodyS.copyWith(color: C.printInk.withValues(alpha: .72))),
            TextSpan(text: clock, style: T.mono.copyWith(color: C.printInk, fontSize: 15)),
          ]),
          textScaler: TextScaler.noScaling,
        ),
      );
}

/// Clips the page to the morphing rect.
class _MorphClipper extends CustomClipper<Path> {
  _MorphClipper(this.rect, this.radius);
  final Rect rect;
  final double radius;
  @override
  Path getClip(Size size) => Path()..addRSuperellipse(RSuperellipse.fromRectAndRadius(rect, Radius.circular(radius)));
  @override
  bool shouldReclip(_MorphClipper old) => old.rect != rect || old.radius != radius;
}

/// Four corner brackets around the QR.
class _Viewfinder extends CustomPainter {
  _Viewfinder({required this.color});
  final Color color;
  @override
  void paint(Canvas canvas, Size size) {
    final p = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.5
      ..strokeCap = StrokeCap.round;
    const l = 22.0, r = 10.0;
    final w = size.width, h = size.height;
    for (final (o, sx, sy) in [(Offset.zero, 1.0, 1.0), (Offset(w, 0), -1.0, 1.0), (Offset(0, h), 1.0, -1.0), (Offset(w, h), -1.0, -1.0)]) {
      final path = Path()
        ..moveTo(o.dx, o.dy + sy * l)
        ..lineTo(o.dx, o.dy + sy * r)
        ..arcToPoint(Offset(o.dx + sx * r, o.dy), radius: const Radius.circular(r), clockwise: sx * sy > 0)
        ..lineTo(o.dx + sx * l, o.dy);
      canvas.drawPath(path, p);
    }
  }

  @override
  bool shouldRepaint(_Viewfinder old) => old.color != color;
}

class _QrLoading extends StatefulWidget {
  const _QrLoading({required this.size});
  final double size;
  @override
  State<_QrLoading> createState() => _QrLoadingState();
}

class _QrLoadingState extends State<_QrLoading> with SingleTickerProviderStateMixin {
  late final _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 1600));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (Motion.of(context).reduced) {
      _c.stop();
    } else if (!_c.isAnimating) {
      _c.repeat();
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Semantics(
        label: 'Loading your pass',
        child: AnimatedBuilder(
          animation: _c,
          builder: (context, _) {
            final x = -1.6 + _c.value * 3.2;
            return DecoratedBox(
              decoration: ShapeDecoration(
                shape: R.tileShape,
                gradient: LinearGradient(
                  begin: Alignment(x - .6, -.3),
                  end: Alignment(x + .6, .3),
                  colors: [C.printInk.withValues(alpha: .05), C.printInk.withValues(alpha: .1), C.printInk.withValues(alpha: .05)],
                ),
              ),
            );
          },
        ),
      );
}

class _NoPass extends StatelessWidget {
  const _NoPass({required this.view, required this.retrying, required this.failures, required this.onRetry});
  final PassView view;
  final bool retrying;
  /// Failed Retries so far: the pill shakes on each, and the line says it is still not connected.
  final int failures;
  final VoidCallback onRetry;
  @override
  Widget build(BuildContext context) {
    final ink = C.printInk;
    final offline = view == PassView.connect;
    final again = failures > 0 && !retrying;
    return Column(mainAxisSize: MainAxisSize.min, children: [
      Icon(offline ? Icons.wifi_off_rounded : Icons.error_outline_rounded, size: 30, color: ink.withValues(alpha: .7)),
      const SizedBox(height: 12),
      FixedText(offline ? 'Connect to show your pass' : "Couldn't load your pass", textAlign: TextAlign.center, style: T.displayS.copyWith(color: ink)),
      const SizedBox(height: 8),
      Text(
        offline
            ? "${again ? 'Still no connection. ' : ''}Your pass refreshes every minute so it can't be copied. Turn on mobile data or Wi-Fi."
            : "${again ? 'Still not working. ' : ''}Something went wrong on our side. Try again in a moment.",
        textAlign: TextAlign.center,
        style: T.bodyS.copyWith(color: ink.withValues(alpha: .72)),
      ),
      const SizedBox(height: 16),
      Shake(
        trigger: failures,
        child: Pressable(
          // busy: the tap is swallowed (the attempt is already running)
          onTap: retrying ? () {} : onRetry,
          semanticLabel: retrying ? 'Connecting' : 'Retry',
          excludeSemantics: true,
          child: AnimatedContainer(
            duration: Dur.base,
            curve: Ease.standard,
            height: 48,
            padding: const EdgeInsets.symmetric(horizontal: 22),
            decoration: ShapeDecoration(color: retrying ? ink.withValues(alpha: .78) : ink, shape: const StadiumBorder()),
            child: AnimatedSize(
              duration: Dur.base,
              curve: Ease.emphasized,
              child: Row(mainAxisSize: MainAxisSize.min, children: [
                SizedBox.square(
                  dimension: 18,
                  child: AnimatedSwitcher(
                    duration: Dur.fast,
                    child: retrying
                        ? const CircularProgressIndicator(key: ValueKey('busy'), strokeWidth: 2, color: C.print)
                        : const Icon(Icons.refresh_rounded, key: ValueKey('icon'), size: 18, color: C.print),
                  ),
                ),
                const SizedBox(width: 8),
                Text(retrying ? 'Connecting…' : 'Retry', textScaler: TextScaler.noScaling, style: T.label.copyWith(color: C.print, fontSize: 15)),
              ]),
            ),
          ),
        ),
      ),
    ]);
  }
}
