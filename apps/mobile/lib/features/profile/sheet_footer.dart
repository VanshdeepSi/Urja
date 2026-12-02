// A sticky sheet footer that content fades under: a 32 px ink3 gradient is painted just above the footer (over the
// last pixels of the scrolling body), so a row passing under "Register" dissolves instead of being cut mid-glyph.
// Pair it with [footerSheetPadding] so the last row can scroll clear of the fade.
//
//   SheetScaffold(footer: FadingFooter(child: UButton.primary(...)), padding: footerSheetPadding, ...)
import 'package:material_ui/material_ui.dart';
import '../../core/tokens.dart';

/// Height of the fade above a sticky footer.
const footerFade = 32.0;

/// Body padding for sheets with a sticky footer (the default 24 plus the fade).
const footerSheetPadding = EdgeInsets.fromLTRB(Sp.gutter, 4, Sp.gutter, 24 + footerFade);

/// The same, for sliver sheets (their rows carry their own horizontal padding).
const footerSliverPadding = EdgeInsets.fromLTRB(0, 4, 0, 24 + footerFade);

class FadingFooter extends StatelessWidget {
  const FadingFooter({super.key, required this.child});
  final Widget child;

  /// SheetScaffold pads its footer by 8 on top and the gutter at the sides; the fade spans the full sheet width.
  static const _top = 8.0;

  @override
  Widget build(BuildContext context) => Stack(clipBehavior: Clip.none, children: [
        Positioned(
          left: -Sp.gutter,
          right: -Sp.gutter,
          top: -_top - footerFade,
          height: footerFade + 1, // overlap the footer by a pixel so no seam shows at any DPR
          child: IgnorePointer(
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [C.ink3.withValues(alpha: 0), C.ink3.withValues(alpha: .7), C.ink3],
                  stops: [0, .55, 1],
                ),
              ),
            ),
          ),
        ),
        child,
      ]);
}
