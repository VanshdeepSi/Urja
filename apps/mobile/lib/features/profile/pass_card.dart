// PassCard (APP_DESIGN.md §6.6): the printed URJA 2027 pass, 358×231 on `print` with grain, radius 16, a 56 px stub
// with "URJA 2027 PASS" and a perforation between notches.
//   Front: the name, the college and four 52 px stamp slots (collected stamps inked in the era colour, tilted).
//   Drag sideways: the card tilts in 3D (at most 10°) with a moving sheen and springs back on `snap`.
//   Tap: it flips on Y (520 ms) to the back: the QR at 168, "Valid for 0:42" and a gold hairline countdown.
//   Signed out: a blank pass ("Your name", dashed slots); a tap opens the gate.
// The pass page opens out of the card (PassOrigin gives it the card's rect).
import 'dart:math' as math;
import 'dart:ui' as ui;
import 'package:material_ui/material_ui.dart';
import 'package:qr_flutter/qr_flutter.dart';
import '../../app/routes.dart';
import '../../core/format.dart';
import '../../core/haptics.dart';
import '../../core/motion.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../data/store.dart';
import '../../ui/countdown.dart';
import '../../ui/loader/noise.dart';
import '../../ui/pressable.dart';
import '../../ui/shake.dart';
import '../../ui/urja_mark.dart';
import 'pass_token.dart';
import 'stamp.dart';

const passSize = Size(358, 231);
const _stubW = 56.0, _notchR = 9.0;
/// The stub's slightly deeper paper.
Color get _stubPaper => C.isDark ? const Color(0xFFE1CAA4) : const Color(0xFFEFE5CF);

/// Where the pass page should open from: the Profile card's rect on screen, when it is visible.
abstract final class PassOrigin {
  static Rect? Function()? _provider;
  static Rect? get rect => _provider?.call();
}

// ---------------------------------------------------------------- the QR
/// The pass QR (`urja:pass:v1:<token>`) in printInk on transparent paper. Encoded once per token: the painter is cached
/// and reused, so rebuilds (the flip's frames, the 1 Hz countdowns) neither re-encode nor repaint it.
class PassQr extends StatelessWidget {
  const PassQr({super.key, required this.data, required this.size, this.semanticsLabel = 'Your pass QR code'});
  final String data;
  final double size;
  final String semanticsLabel;

  static final _cache = <String, QrPainter?>{};

  /// The painter for [data] (null if it can't be encoded). Keeps the last few tokens (the shown and the latest).
  static QrPainter? painterFor(String data) {
    if (_cache.containsKey(data)) return _cache[data];
    final qr = QrValidator.validate(data: data, errorCorrectionLevel: QrErrorCorrectLevel.L).qrCode;
    final p = qr == null
        ? null
        : QrPainter.withQr(
            qr: qr,
            gapless: true,
            eyeStyle: const QrEyeStyle(eyeShape: QrEyeShape.square, color: C.printInk),
            dataModuleStyle: const QrDataModuleStyle(dataModuleShape: QrDataModuleShape.square, color: C.printInk),
          );
    if (_cache.length >= 4) _cache.remove(_cache.keys.first);
    return _cache[data] = p;
  }

  @override
  Widget build(BuildContext context) {
    final painter = painterFor(data);
    return Semantics(
      label: semanticsLabel,
      image: true,
      excludeSemantics: true,
      child: RepaintBoundary(child: CustomPaint(size: Size.square(size), painter: painter)),
    );
  }
}

// ---------------------------------------------------------------- paper
/// Printed paper: `print` with a 256 px grain multiplied at 6%.
class PassPaper extends StatefulWidget {
  const PassPaper({super.key, this.color});
  /// Defaults to the pass stock: a warm print under the dark theme, a brighter sheet under the light one, where the
  /// pass lies on paper-coloured ground and has to read as its own object.
  final Color? color;
  static Color get stock => C.isDark ? const Color(0xFFF3E8CE) : const Color(0xFFFDFAF1);
  @override
  State<PassPaper> createState() => _PassPaperState();
}

class _PassPaperState extends State<PassPaper> {
  @override
  void initState() {
    super.initState();
    if (Noise.image == null) Noise.load().then((_) => mounted ? setState(() {}) : null);
  }

  @override
  Widget build(BuildContext context) => CustomPaint(painter: _GrainPainter(widget.color ?? PassPaper.stock, Noise.image), child: const SizedBox.expand());
}

class _GrainPainter extends CustomPainter {
  _GrainPainter(this.color, this.image);
  final Color color;
  final ui.Image? image;
  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    canvas.drawRect(rect, Paint()..color = color);
    final img = image;
    if (img == null) return;
    canvas.drawRect(
      rect,
      Paint()
        ..shader = ImageShader(img, TileMode.repeated, TileMode.repeated, Matrix4.identity().storage, filterQuality: FilterQuality.none)
        ..blendMode = BlendMode.multiply
        ..color = const Color.fromRGBO(0, 0, 0, .06),
    );
  }

  @override
  bool shouldRepaint(_GrainPainter old) => old.color != color || old.image != image;
}

/// The ticket outline: a radius-16 superellipse with two notches at the perforation ([stubAt] from the left).
class TicketClipper extends CustomClipper<Path> {
  const TicketClipper({this.stubAt = _stubW});
  final double stubAt;
  @override
  Path getClip(Size size) {
    final body = Path()..addRSuperellipse(RSuperellipse.fromRectAndRadius(Offset.zero & size, const Radius.circular(R.pass)));
    final notches = Path()
      ..addOval(Rect.fromCircle(center: Offset(stubAt, 0), radius: _notchR))
      ..addOval(Rect.fromCircle(center: Offset(stubAt, size.height), radius: _notchR));
    return Path.combine(PathOperation.difference, body, notches);
  }

  @override
  bool shouldReclip(TicketClipper old) => old.stubAt != stubAt;
}

class _Perforation extends StatelessWidget {
  const _Perforation();
  @override
  Widget build(BuildContext context) => CustomPaint(painter: _PerforationPainter(), child: const SizedBox(width: 1, height: double.infinity));
}

class _PerforationPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final p = Paint()
      ..color = const Color(0xFF806045)
      ..strokeWidth = 1.2
      ..strokeCap = StrokeCap.round;
    for (var y = _notchR + 6; y < size.height - _notchR - 6; y += 7) {
      canvas.drawLine(Offset(.5, y), Offset(.5, y + 3), p);
    }
  }

  @override
  bool shouldRepaint(_PerforationPainter old) => false;
}

class _Stub extends StatelessWidget {
  const _Stub();
  @override
  Widget build(BuildContext context) => ColoredBox(
        color: _stubPaper.withValues(alpha: .55),
        child: Column(children: [
          const SizedBox(height: 18),
          const UrjaLogo(height: 20, dark: true),
          Expanded(
            child: Center(
              child: RotatedBox(
                quarterTurns: 3,
                child: FixedText('URJA 2027 PASS',
                    style: const TextStyle(fontFamily: 'Barlow', fontWeight: FontWeight.w700, fontSize: 14, height: 1, letterSpacing: 2.2, color: C.printInk)),
              ),
            ),
          ),
          // the era bars, small: the pass belongs to all four
          Column(children: [
            for (final e in Era.values) Container(width: 18, height: 3, margin: const EdgeInsets.only(top: 2), color: e.color),
          ]),
          const SizedBox(height: 18),
        ]),
      );
}

class _PrintFrame extends StatelessWidget {
  const _PrintFrame();

  @override
  Widget build(BuildContext context) => IgnorePointer(
    // one printed keyline, quiet enough to frame the pass without boxing it in
    child: DecoratedBox(
      decoration: BoxDecoration(border: Border.fromBorderSide(BorderSide(color: C.printInk.withValues(alpha: .16)))),
    ),
  );
}

// ---------------------------------------------------------------- faces
/// The front face: stub, name, college, stamps. Also drawn by the pass page's opening morph.
class PassFront extends StatelessWidget {
  const PassFront({super.key, required this.name, this.college, required this.stamps, this.player, this.blank = false, this.hint = true});
  final String name;
  final String? college;
  final List<Era> stamps;
  final StampPlayer? player;
  final bool blank, hint;

  @override
  Widget build(BuildContext context) => SizedBox.fromSize(
        size: passSize,
        child: ClipPath(
          clipper: const TicketClipper(),
          child: Stack(children: [
            const Positioned.fill(child: PassPaper()),
            const Positioned(left: 0, top: 0, bottom: 0, width: _stubW, child: _Stub()),
            const Positioned(left: _stubW, top: 0, bottom: 0, child: _Perforation()),
            const Positioned(left: _stubW + 9, right: 8, top: 9, bottom: 9, child: _PrintFrame()),
            Positioned(
              left: _stubW + 18,
              right: 14,
              top: 18,
              bottom: 14,
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      FittedBox(
                        fit: BoxFit.scaleDown,
                        alignment: Alignment.centerLeft,
                        child: FixedText(name,
                            maxLines: 1,
                            style: TextStyle(
                                fontFamily: 'Barlow', fontWeight: FontWeight.w800, fontSize: 30, height: 1, letterSpacing: -.2,
                                color: blank ? C.faint : C.printInk)),
                      ),
                      const SizedBox(height: 5),
                      Text(college ?? '', maxLines: 2, overflow: TextOverflow.ellipsis,
                          textScaler: TextScaler.noScaling, style: T.bodyS.copyWith(color: C.printInk.withValues(alpha: .66), height: 1.2)),
                    ]),
                  ),
                  if (hint) Padding(padding: const EdgeInsets.only(left: 8, top: 2), child: Icon(Icons.qr_code_2_rounded, size: 22, color: C.printInk.withValues(alpha: .5))),
                ]),
                const Spacer(),
                Padding(
                  padding: const EdgeInsets.only(right: 4),
                  child: StampRow(stamps: stamps, player: player, blank: blank),
                ),
              ]),
            ),
          ]),
        ),
      );
}

/// The back face: the QR at 168, "Valid for 0:42" and the gold hairline countdown. The stub is on the right (the card
/// turned over). Only the countdown ticks each second; the QR rebuilds when the token changes.
class _PassBack extends StatelessWidget {
  const _PassBack({required this.tokens});
  final PassTokens tokens;

  @override
  Widget build(BuildContext context) {
    const stubAt = 358 - _stubW;
    return SizedBox.fromSize(
      size: passSize,
      child: ClipPath(
        clipper: const TicketClipper(stubAt: stubAt),
        child: Stack(children: [
          const Positioned.fill(child: PassPaper()),
          const Positioned(right: 0, top: 0, bottom: 0, width: _stubW, child: _Stub()),
          const Positioned(left: stubAt, top: 0, bottom: 0, child: _Perforation()),
          Positioned(
            left: 0,
            top: 0,
            bottom: 0,
            width: stubAt,
            child: ListenableBuilder(listenable: tokens, builder: (context, _) => _content(context)),
          ),
        ]),
      ),
    );
  }

  Future<void> _retry() async {
    if (!await tokens.retry()) Haptics.light();
  }

  Widget _content(BuildContext context) {
    final held = tokens.shown;
    final view = tokens.view;
    final retrying = tokens.retrying;
    final ink = C.printInk;
    final qr = SizedBox.square(
      dimension: 168,
      child: held != null
          ? PassQr(data: held.token.qrData, size: 168, semanticsLabel: 'Pass QR code')
          : DecoratedBox(
              decoration: ShapeDecoration(color: ink.withValues(alpha: .06), shape: R.tileShape),
              child: Center(
                child: view == PassView.loading || retrying
                    ? SizedBox.square(dimension: 20, child: CircularProgressIndicator(strokeWidth: 2, color: ink.withValues(alpha: .5)))
                    : Icon(view == PassView.error ? Icons.error_outline_rounded : Icons.wifi_off_rounded, size: 28, color: ink.withValues(alpha: .6)),
              ),
            ),
    );
    final Widget status = switch (view) {
      PassView.ready || PassView.offline => EverySecond(builder: (context, _) {
          final left = held?.left(tokens.now()) ?? Duration.zero;
          final frac = held == null ? 0.0 : (left.inMilliseconds / held.life.inMilliseconds).clamp(0.0, 1.0);
          return Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
            Text(view == PassView.offline ? 'Offline · valid for' : 'Valid for',
                textScaler: TextScaler.noScaling, style: T.bodyS.copyWith(color: ink.withValues(alpha: .7), height: 1.2)),
            const SizedBox(height: 4),
            Text(Fmt.clock(left), textScaler: TextScaler.noScaling, style: T.mono.copyWith(fontSize: 22, color: ink, letterSpacing: 0)),
            const SizedBox(height: 10),
            _Hairline(fraction: frac),
          ]);
        }),
      // one line: the column beside the QR is narrow, and a wrapped ellipsis reads as a glitch
      _ when retrying => FittedBox(
          fit: BoxFit.scaleDown,
          alignment: Alignment.centerLeft,
          child: Text('Connecting…', maxLines: 1, softWrap: false, style: T.bodyS.copyWith(color: ink)),
        ),
      PassView.loading => Text('Getting your pass', style: T.bodyS.copyWith(color: ink.withValues(alpha: .7))),
      PassView.connect => Text('Connect to show your pass', style: T.bodyS.copyWith(color: ink)),
      PassView.error => Text("Couldn't load your pass", style: T.bodyS.copyWith(color: ink)),
    };
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 0, 14, 0),
      child: Row(children: [
        qr,
        const SizedBox(width: 16),
        Expanded(
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 22),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              status,
              const Spacer(),
              if (view == PassView.connect || view == PassView.error)
                Shake(
                  trigger: tokens.retryFailures,
                  child: _PaperButton(label: retrying ? 'Connecting' : 'Retry', icon: Icons.refresh_rounded, busy: retrying, onTap: _retry),
                )
              else
                _PaperButton(label: 'Full screen', icon: Icons.open_in_full_rounded, onTap: Routes.openPass),
            ]),
          ),
        ),
      ]),
    );
  }
}

/// A gold hairline that drains with the token's validity (2 px, on a faint track).
class _Hairline extends StatelessWidget {
  const _Hairline({required this.fraction});
  final double fraction;
  @override
  Widget build(BuildContext context) => SizedBox(
        height: 2,
        child: LayoutBuilder(
          builder: (context, box) => Stack(children: [
            Positioned.fill(child: ColoredBox(color: C.printInk.withValues(alpha: .12))),
            // eases between the 1 Hz ticks so the line drains smoothly
            AnimatedContainer(duration: const Duration(milliseconds: 1000), curve: Curves.linear, width: box.maxWidth * fraction, color: C.gold),
          ]),
        ),
      );
}

/// A small action on paper: a 44 px ink-tinted circle with an icon (the column beside the QR is narrow). Busy: a small
/// spinner in place of the icon, and taps do nothing.
class _PaperButton extends StatelessWidget {
  const _PaperButton({required this.label, required this.icon, required this.onTap, this.busy = false});
  final String label;
  final IconData icon;
  final VoidCallback onTap;
  final bool busy;
  static void _swallow() {}
  @override
  Widget build(BuildContext context) => Pressable(
        onTap: busy ? _swallow : onTap, // never null: a disabled button would let the tap through to the card (a flip)
        semanticLabel: label,
        excludeSemantics: true,
        child: Container(
          width: 44,
          height: 44,
          decoration: ShapeDecoration(color: C.printInk.withValues(alpha: busy ? .12 : .08), shape: const CircleBorder()),
          child: AnimatedSwitcher(
            duration: Dur.fast,
            child: busy
                ? SizedBox.square(
                    key: const ValueKey('busy'),
                    dimension: 18,
                    child: CircularProgressIndicator(strokeWidth: 2, color: C.printInk.withValues(alpha: .7)),
                  )
                : Icon(icon, key: ValueKey(icon), size: 20, color: C.printInk),
          ),
        ),
      );
}

// ---------------------------------------------------------------- the card
class PassCard extends StatefulWidget {
  const PassCard({super.key});
  @override
  State<PassCard> createState() => PassCardState();
}

class PassCardState extends State<PassCard> with TickerProviderStateMixin {
  late final AppStore store = AppScope.of(context);
  late final _flip = AnimationController(vsync: this, duration: Dur.slower);
  late final _tiltX = AnimationController.unbounded(vsync: this);
  late final _tiltY = AnimationController.unbounded(vsync: this);
  late final _dip = AnimationController.unbounded(vsync: this);
  late final player = StampPlayer(vsync: this, onContact: (_) => _dip.animateWith(Spring.pop.sim(_dip.value, 0, velocity: 190)));
  PassTokens? _tokens;
  bool _watching = false, _init = false;

  static const _maxTilt = 10 * math.pi / 180;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_init) return;
    _init = true;
    _tokens = PassTokens.of(store);
    store.dock.tab.addListener(_onTab);
    store.session.addListener(_onSession);
    _flip.addStatusListener(_onFlipStatus);
    PassOrigin._provider = _originRect;
  }

  @override
  void dispose() {
    if (PassOrigin._provider == _originRect) PassOrigin._provider = null;
    store.dock.tab.removeListener(_onTab);
    store.session.removeListener(_onSession);
    if (_watching) _tokens?.unwatch();
    _flip.dispose();
    _tiltX.dispose();
    _tiltY.dispose();
    _dip.dispose();
    player.dispose();
    super.dispose();
  }

  /// The card's rect while it is on screen on the visible Profile tab (front up), for the pass page's morph.
  Rect? _originRect() {
    if (!mounted || !store.signedIn || _flip.value > 0 || store.dock.tab.value != AppTab.profile) return null;
    // the Shell's route (the pass page has just been pushed above it when this is asked)
    if (!(ModalRoute.of(context)?.isFirst ?? false)) return null;
    final box = context.findRenderObject() as RenderBox?;
    if (box == null || !box.hasSize || !box.attached) return null;
    final r = box.localToGlobal(Offset.zero) & box.size;
    final h = MediaQuery.sizeOf(context).height;
    // mostly on screen and clear of the dock
    if (r.top < 0 || r.bottom > h - 90) return null;
    return r;
  }

  /// Plays the stamp moments for [eras] (one at a time, 700 ms apart).
  Future<void> playStamps(List<Era> eras) => player.play(eras, reduced: Motion.reducedOf(context));

  /// Holds [eras] blank until [playStamps] inks them.
  void holdStamps(List<Era> eras) => player.holdOnly(eras);

  void _onTab() {
    if (store.dock.tab.value != AppTab.profile && _flip.value > 0) {
      _flip.value = 0; // leave the tab with the card face up; stops the token poll
    }
  }

  void _onSession() {
    if (!store.signedIn && _flip.value > 0) _flip.value = 0;
  }

  void _onFlipStatus(AnimationStatus s) {
    final back = s == AnimationStatus.forward || s == AnimationStatus.completed;
    if (back && !_watching) {
      _watching = true;
      _tokens!.watch();
    } else if (!back && _watching && s == AnimationStatus.dismissed) {
      _watching = false;
      _tokens!.unwatch();
    }
  }

  void _tap() {
    if (!store.signedIn) {
      Routes.openPass(); // the gate: "Sign in to show your pass"
      return;
    }
    Haptics.selection();
    final d = Motion.reducedOf(context) ? Dur.reducedFade : null; // reduced: a 150 ms crossfade
    if (_flip.status == AnimationStatus.forward || _flip.status == AnimationStatus.completed) {
      _flip.animateBack(0, curve: Ease.standard, duration: d);
    } else {
      _flip.animateTo(1, curve: Ease.standard, duration: d);
    }
  }

  // ---- tilt (horizontal drags only; vertical drags scroll the page) ----
  void _panUpdate(DragUpdateDetails d) {
    if (Motion.reducedOf(context)) return;
    _tiltX.stop();
    _tiltY.stop();
    double rubber(double v) => _maxTilt * (2 / (1 + math.exp(-2 * v / _maxTilt)) - 1); // soft limit at 10°
    _rawY += d.delta.dx / 160 * _maxTilt * 1.4;
    _rawX -= d.delta.dy / 120 * _maxTilt * 1.4;
    _tiltY.value = rubber(_rawY);
    _tiltX.value = rubber(_rawX);
  }

  double _rawX = 0, _rawY = 0;

  /// A press leans the card toward the finger (4°), like pressing on a real card.
  void _press(TapDownDetails d) {
    if (Motion.reducedOf(context)) return;
    final p = d.localPosition;
    const lean = 4 * math.pi / 180;
    final nx = (p.dx / passSize.width - .5) * 2, ny = (p.dy / passSize.height - .5) * 2;
    _tiltY.animateTo(-nx * lean, duration: const Duration(milliseconds: 90), curve: Ease.standard);
    _tiltX.animateTo(ny * lean, duration: const Duration(milliseconds: 90), curve: Ease.standard);
  }

  void _release() {
    if (_tiltX.isAnimating && _rawX != 0) return;
    _tiltY.springTo(0, Spring.snap);
    _tiltX.springTo(0, Spring.snap);
  }

  void _panEnd(DragEndDetails d) {
    _rawX = _rawY = 0;
    final v = d.velocity.pixelsPerSecond;
    _tiltY.springTo(0, Spring.snap, velocity: (v.dx / 160 * _maxTilt).clamp(-3.0, 3.0));
    _tiltX.springTo(0, Spring.snap, velocity: (-v.dy / 120 * _maxTilt).clamp(-3.0, 3.0));
  }

  @override
  Widget build(BuildContext context) {
    final reduced = Motion.of(context).reduced;
    return ListenableBuilder(
      listenable: Listenable.merge([store.session, store.me]),
      builder: (context, _) {
        final signedIn = store.signedIn;
        final me = store.me.value;
        final user = me?.user ?? store.session.value.user;
        final stamps = me?.stamps ?? const <Era>[];
        final front = PassFront(
          name: signedIn ? (user?.name ?? '') : 'Your name',
          college: signedIn ? user?.college : 'Sign in to get your pass',
          stamps: stamps,
          player: player,
          blank: !signedIn,
          hint: signedIn,
        );
        // built once per data change, not per frame: the AnimatedBuilder below only transforms them
        final back = _PassBack(tokens: _tokens!);
        final sem = signedIn
            ? 'Your pass. ${stamps.length} of 4 stamps. '
            : 'A blank pass. Sign in to get your pass.';
        final card = AnimatedBuilder(
          animation: Listenable.merge([_flip, _tiltX, _tiltY, _dip]),
          builder: (context, _) {
            final f = _flip.value;
            final showBack = reduced ? f >= .5 : f > .5;
            final semantics = showBack
                ? 'Your pass QR code. Double tap to flip back.'
                : signedIn
                    ? '${sem}Double tap to show QR.'
                    : sem;
            Widget face = showBack ? back : front;
            if (reduced) {
              // a crossfade instead of the turn
              final o = (f < .5 ? 1 - f * 2 : (f - .5) * 2).clamp(0.0, 1.0);
              face = Opacity(opacity: o, child: face);
            } else {
              final angle = f * math.pi + _tiltY.value;
              final lift = 1 - .05 * math.sin(f * math.pi);
              final m = Matrix4.identity()
                ..setEntry(3, 2, .0011)
                ..rotateX(_tiltX.value)
                ..rotateY(angle)
                ..scaleByDouble(lift, lift, 1, 1);
              if (showBack) m.rotateY(math.pi); // the back reads the right way round
              face = Transform(
                alignment: Alignment.center,
                transform: m,
                child: Stack(children: [
                  face,
                  // a sheen that slides with the tilt
                  Positioned.fill(
                    child: IgnorePointer(
                      child: ClipPath(
                        clipper: TicketClipper(stubAt: showBack ? 358 - _stubW : _stubW),
                        child: _Sheen(x: (_tiltY.value / _maxTilt).clamp(-1.4, 1.4), strength: (_tiltX.value.abs() + _tiltY.value.abs()) / _maxTilt),
                      ),
                    ),
                  ),
                ]),
              );
            }
            return Transform.translate(
              offset: Offset(0, _dip.value),
              child: Semantics(
                label: semantics,
                button: true,
                excludeSemantics: !showBack,
                onTap: _tap,
                child: GestureDetector(
                  behavior: HitTestBehavior.opaque,
                  onTap: _tap,
                  onTapDown: _press,
                  onTapCancel: _release,
                  onTapUp: (_) => _release(),
                  onHorizontalDragUpdate: _panUpdate,
                  onHorizontalDragEnd: _panEnd,
                  onHorizontalDragCancel: () => _panEnd(DragEndDetails()),
                  child: SizedBox.fromSize(size: passSize, child: face),
                ),
              ),
            );
          },
        );
        // laid out at its design size and scaled to fit narrow screens (16 px gutters), so it never overflows
        return LayoutBuilder(builder: (context, box) {
          final w = math.min(passSize.width, box.maxWidth - 2 * Sp.gutter);
          if (w >= passSize.width) return card;
          return SizedBox(width: w, height: w * passSize.height / passSize.width, child: FittedBox(child: card));
        });
      },
    );
  }
}

class _Sheen extends StatelessWidget {
  const _Sheen({required this.x, required this.strength});
  final double x, strength;
  @override
  Widget build(BuildContext context) {
    final a = (.04 + .1 * strength.clamp(0.0, 1.0));
    return DecoratedBox(
      decoration: BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment(-1.6 + x, -1),
          end: Alignment(1.6 + x, 1),
          colors: [Colors.white.withValues(alpha: 0), Colors.white.withValues(alpha: a), Colors.white.withValues(alpha: 0)],
          stops: const [.3, .5, .7],
        ),
      ),
    );
  }
}
