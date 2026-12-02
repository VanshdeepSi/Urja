// UButton.primary (56, stadium, accent fill, ink text) / .paper (56, stadium, paper fill) / .tonal (56, stadium, ink3 fill,
// paper text) / .secondary (48, ink3, paper text) / .text (48, no fill).
// Sentence case labels in T.label. No gradients, no outlines, no ripples.
import 'package:material_ui/material_ui.dart';
import '../core/tokens.dart';
import '../core/type.dart';
import 'pressable.dart';
import 'sheet_scaffold.dart';

enum _Kind { primary, secondary, text, paper, tonal }

class UButton extends StatelessWidget {
  /// 56 tall, stadium, filled with [color] (default: the tab accent), ink label.
  const UButton.primary(this.label, {super.key, this.onPressed, this.icon, this.trailingIcon, this.color, this.expand = true, this.busy = false, this.semanticLabel})
      : _kind = _Kind.primary;
  /// 48 tall, radius 16, ink3 fill, paper label.
  const UButton.secondary(this.label, {super.key, this.onPressed, this.icon, this.trailingIcon, this.color, this.expand = false, this.busy = false, this.semanticLabel})
      : _kind = _Kind.secondary;
  /// 48 tall, no fill; label in [color] (default paper).
  const UButton.text(this.label, {super.key, this.onPressed, this.icon, this.trailingIcon, this.color, this.expand = false, this.busy = false, this.semanticLabel})
      : _kind = _Kind.text;
  /// 56 tall, stadium, ink3 fill, paper label: the quiet partner of a primary/paper button in an equal pair
  /// (the loader's "Retry" / "Continue"), so the two read as one family.
  const UButton.tonal(this.label, {super.key, this.onPressed, this.icon, this.trailingIcon, this.color, this.expand = true, this.busy = false, this.semanticLabel})
      : _kind = _Kind.tonal;
  /// 56 tall, stadium, paper fill, ink label ("Continue with Google").
  UButton.paper(this.label, {super.key, this.onPressed, this.icon, this.trailingIcon, this.expand = true, this.busy = false, this.semanticLabel})
      : _kind = _Kind.paper,
        color = C.paper;

  final String label;
  final VoidCallback? onPressed;
  final IconData? icon, trailingIcon;
  final Color? color;
  final bool expand, busy;
  final String? semanticLabel;
  final _Kind _kind;

  @override
  Widget build(BuildContext context) {
    final accent = color ?? Accent.of(context);
    final enabled = onPressed != null && !busy;
    final (double h, Color bg, Color fg, ShapeBorder shape, double padX) = switch (_kind) {
      _Kind.primary => (56.0, C.fill(accent), C.onFill, R.stadium, 24.0),
      _Kind.paper => (56.0, C.paper, C.ink, R.stadium, 24.0),
      _Kind.tonal => (56.0, SheetScope.maybeOf(context) != null ? C.ink4 : C.ink3, color ?? C.paper, R.stadium, 24.0),
      // sheets are ink3, so a secondary button inside one steps up to ink4
      _Kind.secondary => (48.0, SheetScope.maybeOf(context) != null ? C.ink4 : C.ink3, color ?? C.paper, R.buttonShape, 16.0),
      _Kind.text => (48.0, Colors.transparent, color ?? C.paper, R.buttonShape, 12.0),
    };
    final dim = onPressed == null && !busy;
    final fill = dim && _kind != _Kind.text ? C.ink4 : bg;
    final ink = dim ? C.faint : fg;
    final content = Row(
      mainAxisSize: expand ? MainAxisSize.max : MainAxisSize.min,
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        if (busy)
          SizedBox.square(dimension: 18, child: CircularProgressIndicator(strokeWidth: 2, color: ink))
        else ...[
          if (icon != null) ...[Icon(icon, size: 20, color: ink), const SizedBox(width: 8)],
          Flexible(
            child: Text(label, style: (_kind == _Kind.primary || _kind == _Kind.paper || _kind == _Kind.tonal ? T.label.copyWith(fontSize: 15) : T.label).copyWith(color: ink),
                maxLines: 1, overflow: TextOverflow.ellipsis),
          ),
          if (trailingIcon != null) ...[const SizedBox(width: 6), Icon(trailingIcon, size: 18, color: ink)],
        ],
      ],
    );
    return Pressable(
      onTap: enabled ? onPressed : null,
      semanticLabel: semanticLabel ?? label,
      excludeSemantics: true,
      minSize: Size(L.target, h),
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 220),
        height: h,
        width: expand ? double.infinity : null,
        padding: EdgeInsets.symmetric(horizontal: padX),
        decoration: ShapeDecoration(color: fill, shape: shape),
        alignment: Alignment.center,
        child: content,
      ),
    );
  }
}
