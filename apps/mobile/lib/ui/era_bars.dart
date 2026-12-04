// EraBars: the four era colours side by side (the loader ident's 56×6 bars, the avatar ring legend, era moments).
import 'package:material_ui/material_ui.dart';
import '../core/tokens.dart';

/// Four era bars (clay, indigo, blue, gold): the ident's 56×6 bars and similar era moments.
class EraBars extends StatelessWidget {
  const EraBars({super.key, this.barWidth = 56, this.height = 6, this.gap = 0, this.values});
  final double barWidth, height, gap;
  /// Optional fill fraction per era (1 = solid, .25 = dim), e.g. collected stamps.
  final List<double>? values;
  @override
  Widget build(BuildContext context) => Row(mainAxisSize: MainAxisSize.min, children: [
        for (final e in Era.values) ...[
          if (e.index > 0 && gap > 0) SizedBox(width: gap),
          Container(width: barWidth, height: height, color: e.color.withValues(alpha: values == null ? 1 : values![e.index])),
        ],
      ]);
}
