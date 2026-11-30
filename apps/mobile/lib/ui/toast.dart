// Toast.show: an ink3 bar (paper, inverted, over a sheet), 48 tall, just above the dock, for 3 s. One at a time (a new toast replaces the old).
import 'dart:async';
import 'package:flutter/semantics.dart';
import 'package:material_ui/material_ui.dart';
import '../core/keys.dart';
import '../core/motion.dart';
import '../core/tokens.dart';
import '../core/type.dart';

abstract final class Toast {
  static OverlayEntry? _entry;
  static final _key = GlobalKey<_ToastViewState>();
  static Timer? _timer;

  /// Shows [message] for [duration]. [icon] is drawn in [iconColor] (errors: clay icon, paper text).
  /// [actionLabel]/[onAction] add one text action (e.g. "Undo").
  static void show(String message, {IconData? icon, Color iconColor = C.paper, String? actionLabel, VoidCallback? onAction,
      Duration duration = const Duration(seconds: 3)}) {
    final overlay = rootNavigatorKey.currentState?.overlay;
    if (overlay == null) return;
    _timer?.cancel();
    _entry?.remove();
    _entry = OverlayEntry(
      builder: (_) => _ToastView(key: _key, message: message, icon: icon, iconColor: iconColor, actionLabel: actionLabel, onAction: () {
        hide();
        onAction?.call();
      }),
    );
    overlay.insert(_entry!);
    SemanticsService.sendAnnouncement(View.of(overlay.context), message, TextDirection.ltr);
    _timer = Timer(duration, hide);
  }

  static Future<void> hide() async {
    _timer?.cancel();
    final e = _entry;
    if (e == null) return;
    await _key.currentState?.dismiss();
    if (identical(_entry, e)) {
      e.remove();
      _entry = null;
    }
  }
}

class _ToastView extends StatefulWidget {
  const _ToastView({super.key, required this.message, this.icon, required this.iconColor, this.actionLabel, this.onAction});
  final String message;
  final IconData? icon;
  final Color iconColor;
  final String? actionLabel;
  final VoidCallback? onAction;
  @override
  State<_ToastView> createState() => _ToastViewState();
}

class _ToastViewState extends State<_ToastView> with SingleTickerProviderStateMixin {
  late final _c = AnimationController.unbounded(vsync: this);

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _c.springTo(1, Spring.glide, reduced: Motion.reducedOf(context));
    });
  }

  Future<void> dismiss() async {
    if (!mounted) return;
    await _c.animateTo(0, duration: Dur.fast, curve: Ease.exit);
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final mq = MediaQuery.of(context);
    final bottom = L.dockTop(mq.padding.bottom) + 8;
    return Positioned(
      left: 16,
      right: 16,
      bottom: bottom,
      child: AnimatedBuilder(
        animation: _c,
        builder: (context, child) => Opacity(
          opacity: _c.value.clamp(0.0, 1.0),
          child: Transform.translate(offset: Offset(0, (1 - _c.value) * 16), child: child),
        ),
        child: Semantics(
          liveRegion: true,
          child: Material(
            type: MaterialType.transparency,
            // ink3 over the tabs. Over a sheet (itself ink3) the bar inverts to paper with ink text, so it reads as its
            // own layer instead of text floating on the sheet's content.
            child: ValueListenableBuilder<int>(
              valueListenable: openSheets,
              builder: (context, sheets, _) {
                final inverse = sheets > 0;
                final fg = inverse ? C.ink : C.paper;
                final icon = inverse && widget.iconColor == C.paper ? C.ink : widget.iconColor;
                return AnimatedContainer(
                  duration: Dur.base,
                  constraints: const BoxConstraints(minHeight: 48),
                  padding: EdgeInsets.only(left: 16, right: widget.actionLabel == null ? 16 : 4),
                  decoration: ShapeDecoration(
                      color: inverse ? C.paper : C.ink3, shape: const RoundedSuperellipseBorder(borderRadius: BorderRadius.all(Radius.circular(16)))),
                  child: Row(children: [
                    if (widget.icon != null) ...[Icon(widget.icon, size: 20, color: icon), const SizedBox(width: 10)],
                    Expanded(child: Text(widget.message, style: T.bodyS.copyWith(color: fg), maxLines: 2, overflow: TextOverflow.ellipsis)),
                    if (widget.actionLabel != null)
                      GestureDetector(
                        behavior: HitTestBehavior.opaque,
                        onTap: widget.onAction,
                        child: Container(
                          constraints: const BoxConstraints(minWidth: 48, minHeight: 48),
                          padding: const EdgeInsets.symmetric(horizontal: 12),
                          alignment: Alignment.center,
                          child: Text(widget.actionLabel!, style: T.label.copyWith(color: fg)),
                        ),
                      ),
                  ]),
                );
              },
            ),
          ),
        ),
      ),
    );
  }
}
