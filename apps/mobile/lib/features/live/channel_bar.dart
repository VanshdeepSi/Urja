// ChannelBar (APP_DESIGN.md §6.4.2): shown on Match when two or more fixtures are live. One 16×3 segment per channel
// (paper at 30%; the active one solid and wider), the first-time hint "Swipe or tap Next" (until the first channel
// change), and "Next" with a chevron, which wraps around.
import 'package:flutter/foundation.dart' show ValueListenable;
import 'package:material_ui/material_ui.dart';
import '../../core/motion.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../ui/pressable.dart';

class ChannelBar extends StatelessWidget {
  const ChannelBar({super.key, required this.index, required this.count, required this.onNext, required this.showHint, this.nextLabel});
  final int index, count;
  final VoidCallback onNext;
  /// Show "Swipe or tap Next" (first time only).
  final ValueListenable<bool> showHint;
  /// The next channel's title, for the semantics hint ("Next match: Hawks vs Comets").
  final String? nextLabel;

  @override
  Widget build(BuildContext context) {
    final reduced = Motion.of(context).reduced;
    return SizedBox(
      height: 48,
      child: Padding(
        padding: const EdgeInsets.only(left: Sp.gutter, right: 4),
        child: Row(children: [
          Semantics(
            label: 'Channel ${index + 1} of $count',
            excludeSemantics: true,
            child: Row(mainAxisSize: MainAxisSize.min, children: [
              for (var i = 0; i < count; i++)
                AnimatedContainer(
                  duration: reduced ? Duration.zero : Dur.base,
                  curve: Ease.emphasized,
                  margin: const EdgeInsets.only(right: 4),
                  width: i == index ? 24 : 16,
                  height: 3,
                  decoration: BoxDecoration(
                    color: i == index ? C.paper : C.paper.withValues(alpha: .3),
                    borderRadius: BorderRadius.circular(1.5),
                  ),
                ),
            ]),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: ValueListenableBuilder<bool>(
              valueListenable: showHint,
              builder: (context, show, _) => AnimatedOpacity(
                opacity: show ? 1 : 0,
                duration: Dur.slow,
                curve: Ease.standard,
                child: Text('Swipe or tap Next', style: T.bodyS.copyWith(color: C.muted), maxLines: 1, overflow: TextOverflow.ellipsis),
              ),
            ),
          ),
          Pressable(
            onTap: onNext,
            semanticLabel: nextLabel == null ? 'Next match' : 'Next match: $nextLabel',
            excludeSemantics: true,
            child: Padding(
              padding: const EdgeInsets.only(left: 12, right: 8),
              child: Row(mainAxisSize: MainAxisSize.min, children: [
                Text('Next', style: T.label.copyWith(fontSize: 14)),
                const SizedBox(width: 2),
                const Icon(Icons.chevron_right_rounded, size: 22, color: C.paper),
              ]),
            ),
          ),
        ]),
      ),
    );
  }
}
