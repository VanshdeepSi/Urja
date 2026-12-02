// Odometer: an integer whose changed digits roll on `snap` (up when the value rises, down when it falls). Tabular
// figures keep the width steady. Reduced motion: a 120 ms crossfade.
import 'package:material_ui/material_ui.dart';
import '../core/motion.dart';
import '../core/type.dart';

class Odometer extends StatelessWidget {
  const Odometer(this.value, {super.key, TextStyle? style, this.prefix = '', this.suffix = '', this.minDigits = 1, this.semanticsLabel}) : _style = style;
  final int value;
  final TextStyle? _style;
  TextStyle get style => _style ?? T.scoreM;
  /// Static text around the number (e.g. '+' or ' pts'); never rolls.
  final String prefix, suffix;
  final int minDigits;
  final String? semanticsLabel;

  @override
  Widget build(BuildContext context) {
    final digits = value.abs().toString().padLeft(minDigits, '0');
    final sign = value < 0 ? '−' : '';
    final n = digits.length;
    return Semantics(
      label: semanticsLabel ?? '$prefix$value$suffix',
      excludeSemantics: true,
      child: MediaQuery.withNoTextScaling(
        child: Row(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.baseline, textBaseline: TextBaseline.alphabetic, children: [
          if (prefix.isNotEmpty || sign.isNotEmpty) Text('$prefix$sign', style: style),
          for (var i = 0; i < n; i++)
            // key by place value (ones, tens, …) so a 9 → 10 rollover keeps the ones column
            _Digit(key: ValueKey(n - i), digit: int.parse(digits[i]), style: style, value: value),
          if (suffix.isNotEmpty) Text(suffix, style: style),
        ]),
      ),
    );
  }
}

class _Digit extends StatefulWidget {
  const _Digit({super.key, required this.digit, required this.style, required this.value});
  final int digit, value;
  final TextStyle style;
  @override
  State<_Digit> createState() => _DigitState();
}

class _DigitState extends State<_Digit> with SingleTickerProviderStateMixin {
  late final _c = AnimationController.unbounded(vsync: this, value: 1);
  late int _from = widget.digit, _to = widget.digit;
  int _dir = 1; // +1: the new digit comes up from below

  @override
  void didUpdateWidget(_Digit old) {
    super.didUpdateWidget(old);
    if (widget.digit != _to) {
      _from = _to;
      _to = widget.digit;
      _dir = widget.value >= old.value ? 1 : -1;
      if (Motion.reducedOf(context)) {
        _c.value = 0;
        _c.animateTo(1, duration: Dur.fast);
      } else {
        _c.value = 0;
        _c.animateWith(Spring.snap.sim(0, 1));
      }
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final reduced = Motion.reducedOf(context);
    return AnimatedBuilder(
      animation: _c,
      builder: (context, _) {
        final t = _c.value;
        if (t >= 1 && _c.isCompleted || _from == _to) return Text('$_to', style: widget.style);
        if (reduced) {
          return Stack(children: [
            Opacity(opacity: (1 - t).clamp(0.0, 1.0), child: Text('$_from', style: widget.style)),
            Opacity(opacity: t.clamp(0.0, 1.0), child: Text('$_to', style: widget.style)),
          ]);
        }
        return ClipRect(
          child: Stack(children: [
            FractionalTranslation(translation: Offset(0, _dir * (1 - t)), child: Text('$_to', style: widget.style)),
            Positioned.fill(
              child: FractionalTranslation(translation: Offset(0, -_dir * t), child: Text('$_from', style: widget.style)),
            ),
          ]),
        );
      },
    );
  }
}
