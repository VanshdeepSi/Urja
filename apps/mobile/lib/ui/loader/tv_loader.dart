// The TV loader (APP_DESIGN.md §4.3). Full sequence: black → dot → line → picture (power curve) → OSD → ticks follow
// REAL progress (BootController) → "Channel locked" (burst + roll) → the RGB-split ident → a clean burst → the push
// through the glass onto the already-built Home. Quick tune (~900 ms): lit picture, ticks race to progress, lock, a
// short push. Reduced motion: a still ident with a filling bar, then a 200 ms fade. After 100% a tap skips to the push.
import 'dart:math' as math;
import 'package:flutter/scheduler.dart';
import 'package:material_ui/material_ui.dart';
import '../../app/boot.dart';
import '../../core/haptics.dart';
import '../../core/motion.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../buttons.dart';
import '../pressable.dart';
import 'noise.dart';
import 'tv_painters.dart';

class TvLoader extends StatefulWidget {
  const TvLoader({super.key, required this.boot, required this.mode, required this.onPush, required this.onFinished, this.hold = Duration.zero});
  /// QA: stay dark this long before the sequence starts.
  final Duration hold;
  final BootController boot;
  final IntroMode mode;
  /// The push began: start Home's entrance and the dock rise.
  final VoidCallback onPush;
  /// Fully faded: remove the loader.
  final VoidCallback onFinished;
  @override
  State<TvLoader> createState() => _TvLoaderState();
}

class _TvLoaderState extends State<TvLoader> with SingleTickerProviderStateMixin {
  late final Ticker _ticker;
  final _text = TvText();
  final _frame = ValueNotifier<int>(0);
  Duration _elapsed = Duration.zero, _last = Duration.zero;
  double _display = 0; // eased progress shown by the ticks
  double? _lockAt, _pushAt;
  bool _pushed = false, _finished = false, _dotHaptic = false;
  int _frames = 0, _seed = 0;

  bool get _full => widget.mode == IntroMode.full;
  bool get _quick => widget.mode == IntroMode.quick;
  bool get _reduced => widget.mode == IntroMode.reduced;

  // timeline constants (ms)
  double get _ticksFrom => _full ? 1300 : 0;
  double get _lockMin => _full ? 2600 : 450;
  double get _pushDelay => _full ? 1360 : (_quick ? 160 : 0);
  double get _pushDur => _full ? 700 : (_quick ? 290 : 200);
  double get _fadeDelay => _full ? 150 : 0;
  double get _fadeDur => _full ? 500 : (_quick ? 290 : 200);

  @override
  void initState() {
    super.initState();
    Noise.load().then((_) {
      if (mounted) _frame.value++;
    });
    _text.loadLogo().then((_) {
      if (mounted) _frame.value++;
    });
    _ticker = createTicker(_tick)..start();
    widget.boot.addListener(_onBoot);
  }

  @override
  void dispose() {
    widget.boot.removeListener(_onBoot);
    _ticker.dispose();
    _frame.dispose();
    super.dispose();
  }

  void _onBoot() {
    if (mounted) setState(() {}); // No-signal buttons
  }

  double get _t => math.max(0, (_elapsed - widget.hold).inMicroseconds / 1000);

  void _tick(Duration elapsed) {
    final dt = (elapsed - _last).inMicroseconds / 1e6;
    _last = elapsed;
    _elapsed = elapsed;
    _frames++;
    if (elapsed < widget.hold) {
      _frame.value++;
      return; // QA hold: dark, nothing advances
    }
    if (_frames % 2 == 0) _seed++;
    final t = _t;
    final real = widget.boot.progress;
    // displayed value eases toward the real value (τ .12 s), capped by the timeline
    final k = 1 - math.exp(-dt / .12);
    _display += (real - _display) * k;
    if (_full) _display = math.min(_display, ((t - 1300) / 1300).clamp(0.0, 1.0));
    if (_quick) _display = math.min(_display, (t / 450).clamp(0.0, 1.0));
    if (real >= .9999 && _display > .995) _display = math.min(_display + dt * 2, 1);

    if (_full && !_dotHaptic && t >= 150) {
      _dotHaptic = true;
      Haptics.light();
    }
    if (_lockAt == null && real >= .9999 && _display >= .999 && t >= _lockMin) {
      _lockAt = t;
      if (!_reduced) Haptics.light();
    }
    if (_lockAt != null && _pushAt == null) _pushAt = _lockAt! + _pushDelay;
    if (_pushAt != null && !_pushed && t >= _pushAt! + _fadeDelay) {
      _pushed = true;
      widget.onPush();
    }
    if (_pushAt != null && !_finished && t >= _pushAt! + _fadeDelay + _fadeDur) {
      _finished = true;
      _ticker.stop();
      widget.onFinished();
      return;
    }
    _frame.value++;
  }

  void _skip() {
    // after 100%, a tap anywhere skips straight to the push
    if (_lockAt == null || _pushAt == null || _t >= _pushAt!) return;
    _pushAt = _t;
  }

  TvFrame _compose() {
    final t = _t;
    final boot = widget.boot;
    // picture power-on (full sequence only)
    double sx = 1, sy = 1, bright = 1, flash = 0;
    if (_full) {
      if (t < 150) {
        sx = sy = 0;
      } else if (t < 450) {
        sx = sy = .004;
        bright = 8;
      } else if (t < 750) {
        final u = Ease.power.transform(((t - 450) / 300).clamp(0, 1));
        sx = .004 + (1 - .004) * u;
        sy = .004 + (.006 - .004) * u;
        bright = 8 - 2 * u;
      } else if (t < 1150) {
        final u = Ease.power.transform(((t - 750) / 400).clamp(0, 1));
        sy = .006 + (1 - .006) * u;
        bright = 6 - (6 - 2.6) * u;
      } else {
        final u = Ease.power.transform(((t - 1150) / 300).clamp(0, 1));
        bright = 2.6 - 1.6 * u;
      }
      if (t >= 150 && t < 1050) {
        final u = (t - 150) / 900;
        flash = u < .28 ? 0 : (u < .45 ? (u - .28) / .17 : math.max(0, 1 - (u - .45) / .55));
      }
    }
    final osd = _full ? ((t - 1150) / 400).clamp(0.0, 1.0) : 1.0;
    // bursts and roll around the lock
    var staticO = .14;
    var roll = 0.0;
    double ident = _reduced ? 1 : 0, split = _reduced ? 1.5 : 18;
    (double, double) jitter = (0, 0);
    var label = boot.noSignal ? 'No signal' : 'Tuning';
    final lock = _lockAt;
    if (lock != null) {
      label = 'Channel locked';
      final since = t - lock;
      final burst = _full ? 260 : 160;
      if (!_reduced && since < burst) {
        staticO = .75;
        if (_full) {
          final step = (since / (burst / 8)).floor() % 4;
          roll = const [0.0, -.06, -.12, -.06][step];
        }
      }
      if (_full) {
        if (since >= 240) {
          ident = 1;
          final u = Ease.ident.transform(((since - 240) / 900).clamp(0, 1));
          split = 18 + (1.5 - 18) * u;
          final cyc = ((since - 240) % 2400) / 2400;
          if (cyc >= .12 && cyc < .13) jitter = (4, -4);
          if (cyc >= .61 && cyc < .62) jitter = (-3, 0);
        }
        if (since >= 1140 && since < 1360) staticO = .75;
      }
    }
    if (_reduced) staticO = 0;
    // timecode 00:mm:ss:ff at 25 fps
    final ms = t.round();
    final ff = (ms % 1000) * 25 ~/ 1000, ss = ms ~/ 1000 % 60, mm = ms ~/ 60000 % 60;
    String two(int n) => n.toString().padLeft(2, '0');
    final p = _display;
    final signal = boot.noSignal ? 'none' : (boot.weak ? 'weak' : (p >= .9 ? 'locked' : (p >= .4 ? 'fair' : 'weak')));
    return TvFrame(
      picScaleX: sx, picScaleY: sy, brightness: bright, flash: flash, osd: _reduced ? 1 : osd,
      progress: t < _ticksFrom ? 0 : p, timecode: '00:${two(mm)}:${two(ss)}:${two(ff)}', label: label, signal: signal,
      staticOpacity: staticO, seed: _seed, roll: roll, ident: ident, identSplit: split, jitter: jitter,
      hum: _reduced ? .4 : (t % 6500) / 6500, recOn: _reduced || (t % 1000) < 500, noSignal: boot.noSignal,
    );
  }

  @override
  Widget build(BuildContext context) {
    final boot = widget.boot;
    return Semantics(
      label: 'Loading URJA 2027',
      value: '${(widget.boot.progress * 100).round()}%',
      liveRegion: true,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: _skip,
        child: Stack(fit: StackFit.expand, children: [
          RepaintBoundary(
            child: ValueListenableBuilder<int>(
              valueListenable: _frame,
              builder: (context, _, _) {
                final t = _t;
                var push = 1.0, opacity = 1.0;
                if (_pushAt != null && t >= _pushAt!) {
                  final since = t - _pushAt!;
                  final pushTo = _full ? 2.4 : (_quick ? 1.6 : 1.0);
                  push = 1 + (pushTo - 1) * Ease.tube.transform((since / _pushDur).clamp(0, 1));
                  opacity = 1 - ((since - _fadeDelay) / _fadeDur).clamp(0.0, 1.0);
                }
                return Opacity(
                  opacity: opacity,
                  child: Stack(fit: StackFit.expand, children: [
                    CustomPaint(painter: TvBackgroundPainter()),
                    CustomPaint(painter: TvPainter(frame: _compose(), push: push, text: _text)),
                  ]),
                );
              },
            ),
          ),
          if (boot.noSignal) _NoSignal(boot: boot),
        ]),
      ),
    );
  }
}

class _NoSignal extends StatelessWidget {
  const _NoSignal({required this.boot});
  final BootController boot;
  @override
  Widget build(BuildContext context) {
    final g = TvGeometry(MediaQuery.sizeOf(context));
    return Positioned(
      left: g.glass.left + 20,
      right: MediaQuery.sizeOf(context).width - g.glass.right + 20,
      top: g.glass.center.dy - 64,
      child: Accent(
        color: D.paper,
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
          Text("We can't reach URJA right now.", style: TD.body.copyWith(color: const Color(0xFFEDE6D6))),
          const SizedBox(height: 14),
          Row(children: [
            // an equal pair: one height (56), one shape (stadium); paper marks Retry as the primary choice
            Expanded(child: UButton.paper('Retry', onPressed: boot.retry)),
            const SizedBox(width: 10),
            Expanded(child: UButton.tonal('Continue', onPressed: boot.continueAnyway)),
          ]),
        ]),
      ),
    );
  }
}
