// SectionTitle: "Up next" (displayS) with an optional trailing text action ("Full schedule" + chevron). Gutter 16.
// The 48 px box centres the 22 px line, which already leaves ~12 px under it: that is the title-to-content gap, so
// the default padding adds nothing below. No eyebrow kickers, no uppercase labels.
import 'package:material_ui/material_ui.dart';
import '../core/tokens.dart';
import '../core/type.dart';
import 'buttons.dart';

class SectionTitle extends StatelessWidget {
  const SectionTitle(this.title, {super.key, this.action, this.onAction, this.trailing, this.padding = const EdgeInsets.fromLTRB(Sp.gutter, 0, 4, 0)});
  final String title;
  final String? action;
  final VoidCallback? onAction;
  /// Replaces the action button (e.g. a mono "Updated 0:12").
  final Widget? trailing;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) => Padding(
        padding: padding,
        child: SizedBox(
          height: 48,
          child: Row(crossAxisAlignment: CrossAxisAlignment.center, children: [
            Expanded(child: Semantics(header: true, child: FixedText(title, style: T.displayS, maxLines: 1, overflow: TextOverflow.ellipsis))),
            if (trailing != null) Padding(padding: const EdgeInsets.only(right: 12), child: trailing!),
            if (trailing == null && action != null)
              UButton.text(action!, onPressed: onAction, trailingIcon: Icons.chevron_right_rounded, color: C.muted),
          ]),
        ),
      );
}
