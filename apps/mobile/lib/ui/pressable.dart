// Pressable: the one tappable primitive. Scale .97 over 80 ms on press, release on `snap`, an optional haptic,
// Semantics(button), and a 48×48 minimum target. No ink ripples anywhere.
import 'package:flutter/semantics.dart';
import 'package:material_ui/material_ui.dart';
import '../core/haptics.dart';
import '../core/motion.dart';
import '../core/tokens.dart';

enum PressHaptic { none, selection, light, medium }

/// The tab accent in effect for a subtree (the Shell wraps each tab; routes keep the accent of the tab that opened them).
class Accent extends InheritedWidget {
  const Accent({super.key, required this.color, required super.child});
  final Color color;
  static Color of(BuildContext context) => context.dependOnInheritedWidgetOfExactType<Accent>()?.color ?? C.clay;
  static Color? maybeOf(BuildContext context) => context.getInheritedWidgetOfExactType<Accent>()?.color;
  @override
  bool updateShouldNotify(Accent old) => old.color != color;
}

class Pressable extends StatefulWidget {
  const Pressable({
    super.key, required this.child, this.onTap, this.onLongPress, this.semanticLabel, this.semanticHint, this.selected, this.haptic = PressHaptic.none,
    this.scale = .97, this.minSize = const Size(L.target, L.target), this.behavior = HitTestBehavior.opaque, this.excludeSemantics = false,
    this.customSemanticsActions,
  });
  final Widget child;
  final VoidCallback? onTap, onLongPress;
  final String? semanticLabel, semanticHint;
  final bool? selected;
  final PressHaptic haptic;
  final double scale;
  final Size minSize;
  final HitTestBehavior behavior;
  /// Replace the children's semantics with [semanticLabel].
  final bool excludeSemantics;
  final Map<CustomSemanticsAction, VoidCallback>? customSemanticsActions;
  bool get enabled => onTap != null || onLongPress != null;
  @override
  State<Pressable> createState() => _PressableState();
}

class _PressableState extends State<Pressable> with SingleTickerProviderStateMixin {
  late final _c = AnimationController.unbounded(vsync: this, value: 1);

  void _down() {
    if (!widget.enabled) return;
    if (Motion.reducedOf(context)) return;
    _c.animateTo(widget.scale, duration: const Duration(milliseconds: 80), curve: Ease.standard);
  }

  void _up() {
    if (Motion.reducedOf(context)) {
      _c.value = 1;
      return;
    }
    _c.springTo(1, Spring.snap);
  }

  void _tap() {
    switch (widget.haptic) {
      case PressHaptic.selection:
        Haptics.selection();
      case PressHaptic.light:
        Haptics.light();
      case PressHaptic.medium:
        Haptics.medium();
      case PressHaptic.none:
        break;
    }
    widget.onTap?.call();
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      enabled: widget.enabled,
      selected: widget.selected,
      label: widget.semanticLabel,
      hint: widget.semanticHint,
      excludeSemantics: widget.excludeSemantics,
      customSemanticsActions: widget.customSemanticsActions,
      onTap: widget.onTap == null ? null : _tap,
      onLongPress: widget.onLongPress,
      child: GestureDetector(
        behavior: widget.behavior,
        excludeFromSemantics: true,
        onTapDown: widget.enabled ? (_) => _down() : null,
        onTapUp: widget.enabled ? (_) => _up() : null,
        onTapCancel: widget.enabled ? _up : null,
        onTap: widget.onTap == null ? null : _tap,
        onLongPress: widget.onLongPress == null
            ? null
            : () {
                _up();
                widget.onLongPress!();
              },
        child: ConstrainedBox(
          constraints: BoxConstraints(minWidth: widget.minSize.width, minHeight: widget.minSize.height),
          child: AnimatedBuilder(
            animation: _c,
            child: widget.child,
            builder: (context, child) => Transform.scale(scale: _c.value, child: child),
          ),
        ),
      ),
    );
  }
}
