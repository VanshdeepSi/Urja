// RulesSheet (APP_DESIGN.md §6.5): winner +10; exact margin +15; verified check-in +5; picks lock at kick-off by the
// server clock; a draw earns no winner points. Gold numerals for the points, one worked example.
import 'package:material_ui/material_ui.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../ui/sheet_scaffold.dart';

class RulesSheet extends StatelessWidget {
  const RulesSheet({super.key});

  @override
  Widget build(BuildContext context) => SheetScaffold(
        title: 'How scoring works',
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const _Points(points: '+10', title: 'Winner', body: 'Call the team that wins.'),
          const _Points(points: '+15', title: 'Exact margin', body: 'Also call the winning difference: 1, 2, 3 or 4+ (anything from 4 up).'),
          const _Points(points: '+5', title: 'Verified check-in', body: 'Get your pass stamped at each era of the fest.'),
          const SizedBox(height: 8),
          Container(
            padding: const EdgeInsets.all(16),
            decoration: const ShapeDecoration(color: C.ink2, shape: R.tileShape),
            child: Text.rich(
              TextSpan(children: [
                TextSpan(text: 'For example: ', style: T.bodyS.copyWith(color: C.muted)),
                TextSpan(text: 'you call Falcons by 2 and they win 3–1. That is ', style: T.bodyS),
                TextSpan(text: '+25', style: T.bodyS.copyWith(color: C.gold)),
                TextSpan(text: '.', style: T.bodyS),
              ]),
            ),
          ),
          const SizedBox(height: 20),
          const _Rule(icon: Icons.lock_clock_rounded, text: 'Picks lock at kick-off, by the server clock. Until then you can change or clear your call.'),
          const _Rule(icon: Icons.drag_handle_rounded, text: 'A draw earns no winner points.'),
          const _Rule(icon: Icons.emoji_events_rounded, text: 'Points are added once an organiser marks the result final.'),
        ]),
      );
}

class _Points extends StatelessWidget {
  const _Points({required this.points, required this.title, required this.body});
  final String points, title, body;
  @override
  Widget build(BuildContext context) => Semantics(
        label: '$title, $points points. $body',
        excludeSemantics: true,
        child: Padding(
          padding: const EdgeInsets.only(bottom: 16),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            SizedBox(width: 72, child: FixedText(points, style: T.scoreM.copyWith(color: C.gold))),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                FixedText(title, style: T.displayS),
                const SizedBox(height: 2),
                Text(body, style: T.bodyS.copyWith(color: C.muted)),
              ]),
            ),
          ]),
        ),
      );
}

class _Rule extends StatelessWidget {
  const _Rule({required this.icon, required this.text});
  final IconData icon;
  final String text;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 14),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Padding(padding: const EdgeInsets.only(top: 1, right: 14), child: Icon(icon, size: 22, color: C.indigo)),
          Expanded(child: Text(text, style: T.bodyS.copyWith(height: 1.5))),
        ]),
      );
}
