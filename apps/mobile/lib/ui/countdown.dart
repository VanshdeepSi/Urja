// Countdown and the shared 1 Hz tick. Countdowns tick once a second (one shared timer for the whole app, running only
// while something listens), the semantics label changes once a minute, and under 5 minutes it reads "Starts soon".
// Countdowns are mono and never rose.
import 'dart:async';
import 'package:material_ui/material_ui.dart';
import '../core/format.dart';
import '../core/tokens.dart';
import '../core/type.dart';
import '../data/store.dart';

/// A shared once-a-second tick. Listen to it (it only runs while it has listeners, and only while the app is in the
/// foreground: it stops on hidden/paused and catches up with one immediate tick on return).
class SecondTick extends ChangeNotifier {
  SecondTick._();
  static final instance = SecondTick._();
  Timer? _t;
  AppLifecycleListener? _life;
  bool _awake = true;

  static bool _isAwake(AppLifecycleState? s) => s == null || s == AppLifecycleState.resumed || s == AppLifecycleState.inactive;

  void _start() {
    if (_awake && hasListeners) _t ??= Timer.periodic(const Duration(seconds: 1), (_) => notifyListeners());
  }

  void _stop() {
    _t?.cancel();
    _t = null;
  }

  void _onState(AppLifecycleState s) {
    final awake = _isAwake(s);
    if (awake == _awake) return;
    _awake = awake;
    if (awake) {
      notifyListeners(); // clocks jump to the right second at once
      _start();
    } else {
      _stop();
    }
  }

  @override
  void addListener(VoidCallback listener) {
    super.addListener(listener);
    if (_life == null) {
      _awake = _isAwake(WidgetsBinding.instance.lifecycleState);
      _life = AppLifecycleListener(onStateChange: _onState);
    }
    _start();
  }

  @override
  void removeListener(VoidCallback listener) {
    super.removeListener(listener);
    if (!hasListeners) {
      _stop();
      _life?.dispose();
      _life = null;
    }
  }
}

/// Rebuilds once a second with the server-corrected time.
class EverySecond extends StatelessWidget {
  const EverySecond({super.key, required this.builder});
  final Widget Function(BuildContext context, DateTime now) builder;
  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    return ListenableBuilder(listenable: SecondTick.instance, builder: (context, _) => builder(context, store.clock.now()));
  }
}

/// "Starts in 01:58:12" (mono) → "Starts soon" under 5 minutes → [after] once [target] passes.
///   Countdown(target: f.startsAt, prefix: 'Locks in ', color: C.indigo)
class Countdown extends StatefulWidget {
  const Countdown({super.key, required this.target, this.prefix = 'Starts in ', this.soon = 'Starts soon', this.after = 'Awaiting kick-off',
      this.color, this.soonStyle, this.style, this.compact = false, this.onZero, this.soonThreshold = const Duration(minutes: 5)});
  final DateTime target;
  final String prefix, soon, after;
  final Color? color;
  final TextStyle? style;
  /// The style for the "Starts soon"/after words (DMSans label by default; they are words, not ticking numbers).
  final TextStyle? soonStyle;
  /// Kept for call sites in tight rows; every countdown now reads the same ([Fmt.countdown]).
  final bool compact;
  final Duration soonThreshold;
  /// Called once when the countdown reaches zero (e.g. to mark a pick locked).
  final VoidCallback? onZero;
  @override
  State<Countdown> createState() => _CountdownState();
}

class _CountdownState extends State<Countdown> {
  bool _fired = false;

  @override
  void didUpdateWidget(Countdown old) {
    super.didUpdateWidget(old);
    if (old.target != widget.target) _fired = false;
  }

  @override
  Widget build(BuildContext context) {
    final w = widget;
    final (target, prefix, soon, after, color, style, soonStyle, soonThreshold) =
        (w.target, w.prefix, w.soon, w.after, w.color ?? C.paper, w.style ?? T.mono, w.soonStyle, w.soonThreshold);
    return EverySecond(builder: (context, now) {
      final left = target.difference(now);
      final words = soonStyle ?? T.label.copyWith(color: color);
      if (left <= Duration.zero) {
        if (w.onZero != null && !_fired) {
          _fired = true;
          WidgetsBinding.instance.addPostFrameCallback((_) => w.onZero!());
        }
        return Text(after, style: words);
      }
      if (left < soonThreshold) {
        return Semantics(label: soon, excludeSemantics: true, child: Text(soon, style: words));
      }
      final mins = left.inMinutes;
      final sem = mins >= 60 ? '$prefix${mins ~/ 60} hours ${mins % 60} minutes' : '$prefix$mins minutes';
      return Semantics(
        label: sem.trim(),
        excludeSemantics: true,
        child: Text.rich(
          TextSpan(children: [
            if (prefix.isNotEmpty) TextSpan(text: prefix, style: T.bodyS.copyWith(color: color)),
            TextSpan(text: Fmt.countdown(left), style: style.copyWith(color: color)),
          ]),
          maxLines: 1,
        ),
      );
    });
  }
}

/// Elapsed minutes, "32′", in mono. The prime sits in a full mono cell, which leaves a hole after the digits ("32 ′"):
/// the last digit pulls it in. Use this wherever a live minute shows.
TextSpan minuteSpan(int m, TextStyle style) {
  final d = '$m';
  final tight = style.copyWith(letterSpacing: (style.letterSpacing ?? 0) - (style.fontSize ?? 13) * .22);
  return TextSpan(children: [
    if (d.length > 1) TextSpan(text: d.substring(0, d.length - 1), style: style),
    TextSpan(text: d.substring(d.length - 1), style: tight),
    TextSpan(text: '′', style: style),
  ]);
}

/// The ticking live minute of a fixture that started at [start].
class LiveMinute extends StatelessWidget {
  const LiveMinute(this.start, {super.key, this.style});
  final DateTime start;
  final TextStyle? style;
  @override
  Widget build(BuildContext context) => EverySecond(
        builder: (context, now) => Text.rich(minuteSpan(Fmt.elapsedMinutes(start, now), style ?? T.mono.copyWith(color: C.rose)), maxLines: 1),
      );
}
