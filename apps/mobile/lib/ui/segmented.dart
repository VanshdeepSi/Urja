// USegmented: a 52-tall ink2 track with a sliding accent thumb (the registration sheet's Individual / Team control,
// for any number of options). The thumb glides on the emphasized curve; reduced motion cross-fades it in place.
import 'package:material_ui/material_ui.dart';
import '../core/haptics.dart';
import '../core/motion.dart';
import '../core/tokens.dart';
import '../core/type.dart';
import 'pressable.dart';

class USegmented<V> extends StatelessWidget {
  const USegmented({super.key, required this.values, required this.value, required this.label, required this.onChanged, this.color});
  final List<V> values;
  final V value;
  final String Function(V) label;
  final ValueChanged<V> onChanged;
  /// The thumb colour (default: the tab accent).
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final accent = color ?? Accent.of(context);
    final reduced = Motion.of(context).reduced;
    final i = values.indexOf(value).clamp(0, values.length - 1);
    return Container(
      height: 52,
      padding: const EdgeInsets.all(4),
      decoration: ShapeDecoration(color: C.ink2, shape: R.buttonShape),
      child: LayoutBuilder(builder: (context, box) {
        final w = box.maxWidth / values.length;
        return Stack(children: [
          AnimatedPositioned(
            duration: reduced ? Dur.reducedFade : Dur.slow,
            curve: Ease.emphasized,
            left: i * w,
            top: 0,
            bottom: 0,
            width: w,
            child: DecoratedBox(decoration: ShapeDecoration(color: C.fill(accent), shape: R.shape(12))),
          ),
          Row(children: [
            for (final v in values)
              Expanded(
                child: Pressable(
                  onTap: () {
                    if (v == value) return;
                    Haptics.selection();
                    onChanged(v);
                  },
                  selected: v == value,
                  semanticLabel: label(v),
                  excludeSemantics: true,
                  minSize: const Size(48, 44),
                  child: Center(
                    child: AnimatedDefaultTextStyle(
                      duration: Dur.base,
                      style: T.label.copyWith(fontSize: 15, color: v == value ? C.onFill : C.paper),
                      child: Text(label(v), maxLines: 1, overflow: TextOverflow.fade, softWrap: false),
                    ),
                  ),
                ),
              ),
          ]),
        ]);
      }),
    );
  }
}
