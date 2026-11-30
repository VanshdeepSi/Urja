// EmptyState (an era photo, a line, an optional action) and InlineError ("Couldn't load · Retry", one per section).
// Errors are paper text with a clay icon. Never invent facts in empty copy.
import 'package:material_ui/material_ui.dart';
import '../core/tokens.dart';
import '../core/type.dart';
import 'buttons.dart';
import 'sport_photo.dart';

class EmptyState extends StatelessWidget {
  const EmptyState({super.key, required this.message, this.title, this.era, this.actionLabel, this.onAction, this.photoHeight = 160});
  final String message;
  final String? title;
  /// Shows that era's graded photo above the text (empty states use era photos).
  final Era? era;
  final String? actionLabel;
  final VoidCallback? onAction;
  final double photoHeight;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(horizontal: Sp.gutter),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
          if (era != null) ...[
            ClipRSuperellipse(
              borderRadius: BorderRadius.circular(R.card),
              child: SizedBox(height: photoHeight, width: double.infinity, child: GradedPhoto(era!.photo, scrimFrom: .2)),
            ),
            const SizedBox(height: 16),
          ],
          if (title != null) ...[FixedText(title!, style: T.displayS), const SizedBox(height: 6)],
          Text(message, style: T.body.copyWith(color: C.muted)),
          if (actionLabel != null) ...[
            const SizedBox(height: 12),
            UButton.secondary(actionLabel!, onPressed: onAction),
          ],
        ]),
      );
}

/// "Couldn't load · Retry": the per-section error row.
class InlineError extends StatelessWidget {
  const InlineError({super.key, required this.onRetry, this.message = "Couldn't load"});
  final VoidCallback onRetry;
  final String message;
  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.symmetric(horizontal: Sp.gutter),
        padding: const EdgeInsets.only(left: 16, right: 4),
        height: 56,
        decoration: const ShapeDecoration(color: C.ink2, shape: R.tileShape),
        child: Row(children: [
          const Icon(Icons.signal_cellular_connected_no_internet_0_bar_rounded, size: 20, color: C.clay),
          const SizedBox(width: 10),
          Expanded(child: Text(message, style: T.bodyS)),
          UButton.text('Retry', onPressed: onRetry),
        ]),
      );
}
