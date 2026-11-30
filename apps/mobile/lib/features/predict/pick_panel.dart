// PickPanel(fixtureId, {compact}) (APP_DESIGN.md §6.4–6.5).
//   compact: the content of MatchPage's 88 px call bar (it is at most 72 tall; the bar supplies ink2 and padding):
//     open      "Make your call" + "Locks in 1:52:10", then two 48 px team buttons (one tap saves; the half floods
//               indigo from the middle). Once picked, a third chip "by 2" / "Margin" opens PickSheet.
//     locked    "Your call: Falcons by 2 · leading" (indigo) / "· trailing" (muted) / "Awaiting kick-off"
//     scored    "+25 · winner and margin" (gold), or "No points this time"
//   full: the compact FaceOffCard (PickSheet uses it).
// Signed out: the team shows pending (indigo 30%) and the gate opens with "Sign in to lock in Falcons".
import 'package:material_ui/material_ui.dart';

import '../../app/routes.dart';
import '../../core/format.dart';
import '../../core/motion.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../data/models.dart';
import '../../data/picks.dart';
import '../../data/store.dart';
import '../../ui/countdown.dart';
import '../../ui/pressable.dart';
import '../../ui/shake.dart';
import 'faceoff_card.dart';
import 'locked_rows.dart';

class PickPanel extends StatelessWidget {
  const PickPanel({super.key, required this.fixtureId, this.compact = false});
  final String fixtureId;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    if (!compact) return FaceOffCard(fixtureId: fixtureId, compact: true);
    final store = AppScope.of(context);
    // a sign-out replaces the pick notifiers: rebuild the merge per session
    return ValueListenableBuilder<SessionState>(
      valueListenable: store.session,
      builder: (context, _, _) => ListenableBuilder(
        listenable: Listenable.merge([store.live(fixtureId), store.picks.state(fixtureId), store.me]),
        builder: (context, _) {
          final f = store.fixture(fixtureId);
          if (f == null || !f.hasTeams || !f.predictable) return const SizedBox.shrink();
          final s = store.picks.stateOf(fixtureId);
          final p = store.me.value?.predictionFor(fixtureId);
          final now = store.clock.now();
          final Widget child;
          final String key;
          if (f.isCancelled) {
            key = 'cancelled';
            child = _Line(
              lead: p == null ? 'Match cancelled' : 'Your call: ${callLabel(f, p.winner, p.margin)}',
              tail: p == null ? null : 'cancelled, no points',
            );
          } else if (p != null && p.outcome != Outcome.pending) {
            key = 'scored';
            child = _Scored(fixture: f, prediction: p);
          } else if (f.openAt(now) && !s.locked) {
            key = 'open';
            child = _Open(fixture: f, state: s);
          } else {
            key = 'locked';
            final side = s.side ?? p?.winner;
            if (side == null) {
              child = const _Line(lead: 'Picks closed at kick-off');
            } else {
              final (word, color) = standingWords(standingOf(store.live(fixtureId).value, side));
              child = _Line(lead: 'Your call: ${callLabel(f, side, s.side != null ? s.margin : p?.margin)}', tail: word, tailColor: color);
            }
          }
          // sequential: the old state is gone before the new one rises (no overlapping words)
          return SeqSwitcher(child: KeyedSubtree(key: ValueKey(key), child: child));
        },
      ),
    );
  }
}

class _Line extends StatelessWidget {
  const _Line({required this.lead, this.tail, this.tailColor = C.muted});
  final String lead;
  final String? tail;
  final Color tailColor;
  @override
  Widget build(BuildContext context) => SizedBox(
    height: 48,
    child: Row(
      children: [
        Flexible(
          child: Text.rich(
            TextSpan(
              children: [
                TextSpan(text: lead, style: T.bodyStrong),
                if (tail != null)
                  TextSpan(
                    text: ' · $tail',
                    style: T.body.copyWith(color: tailColor),
                  ),
              ],
            ),
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
          ),
        ),
      ],
    ),
  );
}

class _Scored extends StatelessWidget {
  const _Scored({required this.fixture, required this.prediction});
  final Fixture fixture;
  final Prediction prediction;
  @override
  Widget build(BuildContext context) {
    final p = prediction;
    final won = p.earned > 0;
    return SizedBox(
      height: 56,
      child: Row(
        children: [
          Expanded(
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Your call: ${callLabel(fixture, p.winner, p.margin)}',
                  style: T.bodyS.copyWith(color: C.muted),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
                const SizedBox(height: 2),
                won
                    ? Text.rich(
                        TextSpan(
                          children: [
                            TextSpan(
                              text: Fmt.signed(p.earned),
                              style: T.scoreS.copyWith(color: C.gold),
                            ),
                            TextSpan(
                              text: '  ${p.earnedWhat}',
                              style: T.bodyS.copyWith(color: C.gold),
                            ),
                          ],
                        ),
                        textScaler: TextScaler.noScaling,
                      )
                    : Text('No points this time', style: T.bodyStrong.copyWith(color: C.muted)),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _Open extends StatelessWidget {
  const _Open({required this.fixture, required this.state});
  final Fixture fixture;
  final PickState state;

  @override
  Widget build(BuildContext context) {
    final f = fixture, s = state;
    final store = AppScope.of(context);
    final side = s.side;
    final status = s.sending
        ? 'Sending…'
        : side == null
        ? (s.pendingSide != null ? 'Sign in to lock it in' : 'Make your call')
        : s.saved
        ? 'Saved · ${callLabel(f, side, s.margin)}'
        : 'Your call: ${callLabel(f, side, s.margin)}';
    return Shake(
      trigger: s.shakes,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SizedBox(
            height: 18,
            child: Row(
              children: [
                Expanded(
                  child: SeqSwitcher(
                    child: Row(
                      key: ValueKey(status),
                      children: [
                        if (s.saved && side != null && !s.sending) ...[const Icon(Icons.check_rounded, size: 16, color: C.indigo), const SizedBox(width: 4)],
                        Flexible(
                          child: Text(
                            status,
                            style: T.label.copyWith(color: side == null ? C.muted : C.paper),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                Countdown(target: f.startsAt, prefix: 'Locks in ', soon: 'Locks soon', color: C.indigo, compact: true, onZero: () => store.picks.markLocked(f.id)),
              ],
            ),
          ),
          const SizedBox(height: 8),
          SizedBox(
            height: 48,
            child: Row(
              children: [
                Expanded(
                  child: _TeamButton(fixture: f, side: Side.home, state: s),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: _TeamButton(fixture: f, side: Side.away, state: s),
                ),
                AnimatedSize(
                  duration: Dur.slow,
                  curve: Ease.emphasized,
                  child: side == null
                      ? const SizedBox(height: 48)
                      : Padding(
                          padding: const EdgeInsets.only(left: 8),
                          child: Pressable(
                            onTap: () => Routes.openPick(f.id),
                            haptic: PressHaptic.selection,
                            semanticLabel: s.margin == null ? 'Add a margin' : 'Margin ${s.margin}. Change',
                            excludeSemantics: true,
                            child: Container(
                              height: 48,
                              padding: const EdgeInsets.symmetric(horizontal: 12),
                              alignment: Alignment.center,
                              decoration: const ShapeDecoration(color: C.ink3, shape: R.buttonShape),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Text(s.margin == null ? 'Margin' : 'by ${s.margin}', style: T.label.copyWith(color: s.margin == null ? C.muted : C.paper)),
                                  const SizedBox(width: 2),
                                  const Icon(Icons.expand_more_rounded, size: 18, color: C.muted),
                                ],
                              ),
                            ),
                          ),
                        ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// A 48 px team button: one tap saves; the chosen one floods indigo from the middle.
class _TeamButton extends StatefulWidget {
  const _TeamButton({required this.fixture, required this.side, required this.state});
  final Fixture fixture;
  final Side side;
  final PickState state;
  @override
  State<_TeamButton> createState() => _TeamButtonState();
}

class _TeamButtonState extends State<_TeamButton> with SingleTickerProviderStateMixin {
  bool get _on => widget.state.side == widget.side || (widget.state.side == null && widget.state.pendingSide == widget.side);
  late final _fill = AnimationController.unbounded(vsync: this, value: _on ? 1 : 0);

  @override
  void didUpdateWidget(_TeamButton old) {
    super.didUpdateWidget(old);
    final was = old.state.side == widget.side || (old.state.side == null && old.state.pendingSide == widget.side);
    if (was != _on) _fill.springTo(_on ? 1 : 0, _on ? Spring.dockLead : Spring.dockTrail, reduced: Motion.reducedOf(context));
  }

  @override
  void dispose() {
    _fill.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.state;
    final chosen = s.side == widget.side;
    final pending = s.side == null && s.pendingSide == widget.side;
    final other = s.side != null && !chosen;
    final name = widget.fixture.team(widget.side) ?? '';
    return Pressable(
      onTap: () => tapPick(context, widget.fixture, widget.side),
      selected: chosen,
      semanticLabel: '$name to win',
      excludeSemantics: true,
      child: ClipRSuperellipse(
        borderRadius: BorderRadius.circular(R.button),
        child: AnimatedBuilder(
          animation: _fill,
          builder: (context, _) {
            final p = _fill.value.clamp(0.0, 1.0);
            final fillColor = pending ? C.indigo.withValues(alpha: .3) : C.indigo;
            Widget label(Color c) => Center(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 8),
                child: FixedText(
                  name,
                  style: T.displayS.copyWith(color: c),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
              ),
            );
            return Stack(
              fit: StackFit.expand,
              children: [
                const ColoredBox(color: C.ink3),
                // floods from the halfway side (home: right edge; away: left edge)
                FractionallySizedBox(
                  alignment: widget.side == Side.home ? Alignment.centerRight : Alignment.centerLeft,
                  widthFactor: p,
                  child: ColoredBox(color: fillColor),
                ),
                label(other ? C.muted : C.paper),
                if (chosen && p > 0) ClipRect(clipper: _FracClipper(p, widget.side == Side.home), child: label(C.ink)),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _FracClipper extends CustomClipper<Rect> {
  _FracClipper(this.p, this.fromRight);
  final double p;
  final bool fromRight;
  @override
  Rect getClip(Size size) => fromRight ? Rect.fromLTRB(size.width * (1 - p), 0, size.width, size.height) : Rect.fromLTRB(0, 0, size.width * p, size.height);
  @override
  bool shouldReclip(_FracClipper old) => old.p != p || old.fromRight != fromRight;
}
