// Your call (y 363, 358×116, ink2), APP_DESIGN.md §6.2.3: the next open predictable fixture the user hasn't picked.
//   Row 1: "Who wins?" (title) over "Football · Semifinal" (bodyS), with "Locks in 01:58:12" (mono, indigo) on the
//   right. The question is the heading; the two team buttons are its answers.
//   Row 2: two team buttons (163×56, ink3, displayS). Text and controls share one 12 px inset, and the buttons and
//   chips are concentric with the card (radius 20 − 12).
//   Tap a team: it saves at once. The half floods indigo from the halfway line (a clip on `dockLead`), its name turns
//   ink and the other muted. The strip grows to 176 on `sheet` for the margin chips 1 2 3 4+ (76×48), and row 1 reads
//   "Falcons to win · Saved" with Undo (5 s), then "Clear pick".
//   Signed out: the team shows pending (indigo 30%) and the gate opens ("Sign in to lock in Falcons").
//   Hidden when nothing is open. The fixture featured as "Next on URJA" is skipped (it has its own call button).
//   Kick-off: the fixture on show never swaps silently. It holds for 2 s as "Picks closed at kick-off" with the halves
//   disabled, then crossfades (220 ms) to the next one, and taps within 300 ms of any swap are ignored.
import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/haptics.dart';
import '../../core/motion.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../data/auth_gate.dart';
import '../../data/models.dart';
import '../../data/picks.dart';
import '../../data/store.dart';
import '../../ui/countdown.dart';
import '../../ui/pressable.dart';
import '../../ui/shake.dart';
import '../../ui/skeleton.dart';
import 'home_page.dart';

/// One inner inset for the text and the controls; the controls' radius stays concentric with the card's.
const double _inset = 12, _innerR = R.card - _inset;
const double _row1H = 56, _teamH = 56;
const double _closedH = _row1H + _teamH + _inset, _openH = _closedH + 48 + _inset;
/// How long a fixture that just closed stays on show before the strip moves on.
const _holdClosed = Duration(seconds: 2);
/// Taps this soon after the strip swaps fixtures are ignored (they were aimed at the previous one).
const _swapGuard = Duration(milliseconds: 300);

/// The strip's first choice: the next open predictable fixture without a pick (skipping the one "Next on URJA"
/// features, and any in [done]).
Fixture? yourCallCandidate(AppStore store, {Set<String> done = const {}}) {
  final skip = nextOnAir(store)?.id;
  for (final f in store.openForPicks) {
    if (f.id == skip || done.contains(f.id)) continue;
    if (store.picks.hasPick(f.id) || store.picks.stateOf(f.id).locked) continue;
    return f;
  }
  return null;
}

class YourCall extends StatefulWidget {
  const YourCall({super.key});
  @override
  State<YourCall> createState() => _YourCallState();
}

class _YourCallState extends State<YourCall> {
  /// The fixture the user is working on stays put until it locks (even once it has a pick).
  String? _sticky;
  /// Fixtures that locked while showing here (they move on).
  final _done = <String>{};
  /// The fixture on show, and whether a just-swapped strip is still ignoring taps.
  String? _shown;
  bool _guarding = false;
  Timer? _guardTimer;
  final _holds = <String, Timer>{};

  @override
  void dispose() {
    _guardTimer?.cancel();
    for (final t in _holds.values) {
      t.cancel();
    }
    super.dispose();
  }

  /// The fixture on show has closed by kick-off (the local clock passed, it went live or final, or the server said
  /// locked). Cancelled or removed fixtures simply leave.
  bool _closed(AppStore store, Fixture f, DateTime now) =>
      !f.isCancelled && (store.picks.stateOf(f.id).locked || (!f.openAt(now) && f.predictable && f.hasTeams));

  /// Keeps a fixture that just closed on show, locked, for [_holdClosed]; then the strip moves on.
  void _hold(AppStore store, String id) {
    if (_holds.containsKey(id)) return;
    _holds[id] = Timer(_holdClosed, () => _retire(id));
    WidgetsBinding.instance.addPostFrameCallback((_) => store.picks.markLocked(id));
  }

  void _retire(String id) {
    if (!mounted || _done.contains(id)) return;
    setState(() {
      _done.add(id);
      if (_sticky == id) _sticky = null;
    });
  }

  Fixture? _target(AppStore store) {
    final now = store.clock.now();
    final shown = _shown == null ? null : store.fixture(_shown!);
    if (shown != null && !_done.contains(shown.id) && _closed(store, shown, now)) {
      _hold(store, shown.id);
      return shown;
    }
    if (_sticky != null) {
      final f = store.fixture(_sticky!);
      if (f != null && f.openAt(now) && !_done.contains(f.id)) return f;
      _sticky = null;
    }
    return yourCallCandidate(store, done: _done);
  }

  /// Tells Up next which fixture the strip shows (after the frame: it is a sibling section).
  void _report(String? id) {
    final slot = HomeShared.yourCallOf(context);
    if (slot == null || (slot.known && slot.id == id)) return;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) slot.report(id);
    });
  }

  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    return ListenableBuilder(
      listenable: Listenable.merge([store.fixtures, store.me, store.session, store.liveCount, store.publicLoad]),
      builder: (context, _) {
        final loading = store.fixtures.value.isEmpty && store.publicLoad.value == Load.loading;
        final f = loading ? null : _target(store);
        _report(f?.id);
        // one fixture replacing another (never the first showing): swallow taps for a beat, crossfade quickly
        final swapping = f != null && _shown != null && f.id != _shown;
        if (swapping) {
          _guarding = true;
          _guardTimer?.cancel();
          _guardTimer = Timer(_swapGuard, () {
            if (mounted) setState(() => _guarding = false);
          });
        }
        if (!loading) _shown = f?.id;
        final Widget child;
        if (loading) {
          child = const Padding(
            key: ValueKey('loading'),
            padding: EdgeInsets.fromLTRB(Sp.gutter, Sp.x4, Sp.gutter, 0),
            child: NoSignalSkeleton(semanticLabel: 'Loading', child: SkeletonBlock(height: _closedH, radius: R.card)),
          );
        } else if (f == null) {
          child = const SizedBox(key: ValueKey('none'), width: double.infinity);
        } else {
          child = Padding(
            key: ValueKey(f.id),
            padding: const EdgeInsets.fromLTRB(Sp.gutter, Sp.x4, Sp.gutter, 0),
            child: _CallStrip(
              fixtureId: f.id,
              onEngage: () => _sticky = f.id,
              onRetire: () => _retire(f.id),
            ),
          );
        }
        final switcher = AnimatedSwitcher(
          duration: swapping ? Dur.base : Dur.slow,
          reverseDuration: Dur.base,
          switchInCurve: Ease.emphasized,
          switchOutCurve: Ease.exit,
          layoutBuilder: (current, previous) => Stack(alignment: Alignment.topCenter, children: [...previous, ?current]),
          transitionBuilder: (child, a) => SizeTransition(
            sizeFactor: a,
            alignment: Alignment.topCenter,
            child: FadeTransition(opacity: a, child: child),
          ),
          child: child,
        );
        return IgnorePointer(ignoring: _guarding, child: switcher);
      },
    );
  }
}

class _CallStrip extends StatefulWidget {
  const _CallStrip({required this.fixtureId, required this.onEngage, required this.onRetire});
  final String fixtureId;
  /// The user touched this strip: keep it here even after it has a pick.
  final VoidCallback onEngage;
  /// The fixture locked: move on to the next one.
  final VoidCallback onRetire;
  @override
  State<_CallStrip> createState() => _CallStripState();
}

class _CallStripState extends State<_CallStrip> with SingleTickerProviderStateMixin {
  late final AppStore store = AppScope.of(context);
  late final _open = AnimationController.unbounded(vsync: this);
  late ValueListenable<PickState> _state;
  bool _init = false;
  Timer? _retire;
  double _openTarget = 0;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_init) return;
    _init = true;
    _state = store.picks.state(widget.fixtureId);
    _open.value = _openTarget = _state.value.desired != null && !_state.value.locked ? 1 : 0;
    _state.addListener(_onPick);
    if (_state.value.locked) _scheduleRetire();
  }

  void _scheduleRetire() => _retire ??= Timer(_holdClosed, widget.onRetire);

  @override
  void dispose() {
    _retire?.cancel();
    _state.removeListener(_onPick);
    _open.dispose();
    super.dispose();
  }

  void _onPick() {
    final s = _state.value;
    final target = s.desired != null && !s.locked ? 1.0 : 0.0;
    if (target != _openTarget) {
      _openTarget = target;
      _open.springTo(target, Spring.sheet, reduced: Motion.reducedOf(context));
    }
    if (s.locked) _scheduleRetire();
  }

  Future<void> _tapTeam(Fixture f, Side side) async {
    widget.onEngage();
    final picks = store.picks;
    final s = picks.stateOf(f.id);
    if (s.locked) return;
    if (store.signedIn) {
      // re-tapping the chosen team keeps it (Clear pick removes it); a new team switches and keeps the margin
      if (s.desired?.side != side) picks.pick(f.id, side);
      return;
    }
    picks.setPending(f.id, side);
    final team = f.team(side) ?? 'your team';
    final ran = await AuthGate.require(context, reason: 'Sign in to lock in $team', action: () async => picks.pick(f.id, side));
    if (!ran) picks.clearPending(f.id);
  }

  void _onZero() {
    store.picks.markLocked(widget.fixtureId);
  }

  @override
  Widget build(BuildContext context) {
    final f = store.fixture(widget.fixtureId);
    if (f == null) return const SizedBox.shrink();
    final sport = store.sport(f.sportId)?.name;
    final meta = [?sport, f.stage].join(' · ');
    return ValueListenableBuilder<PickState>(
      valueListenable: _state,
      builder: (context, s, _) {
        // the chosen side stays filled when the pick locks; the margins fold away and the strip moves on
        final side = s.desired?.side;
        // the strip has no visible heading (the buttons speak for it); a screen reader hears what it is first
        return Semantics(
          container: true,
          label: s.locked ? 'Picks closed: ${f.title}' : 'Your call: ${f.title}',
          child: Shake(
          trigger: s.shakes,
          child: AnimatedBuilder(
            animation: _open,
            builder: (context, child) {
              final t = _open.value;
              final h = _closedH + (_openH - _closedH) * t.clamp(0.0, 1.08);
              return Container(
                height: h,
                decoration: ShapeDecoration(color: C.ink2, shape: R.cardShape),
                clipBehavior: Clip.antiAlias,
                child: OverflowBox(
                  alignment: Alignment.topCenter,
                  minHeight: _openH,
                  maxHeight: _openH,
                  child: Column(children: [
                    SizedBox(
                      height: _row1H,
                      child: Padding(
                        // the trailing actions carry 10 px of their own padding: their text lines up at 12 too
                        padding: const EdgeInsets.only(left: _inset, right: _inset - 10),
                        child: Row(children: [
                          Expanded(child: _StatusLine(fixture: f, state: s, meta: meta)),
                          // at the largest text sizes the countdown shrinks rather than push the row over
                          ConstrainedBox(
                            constraints: const BoxConstraints(maxWidth: 176),
                            child: FittedBox(fit: BoxFit.scaleDown, alignment: Alignment.centerRight,
                                child: _Trailing(fixture: f, state: s, onZero: _onZero)),
                          ),
                        ]),
                      ),
                    ),
                    Padding(
                      padding: const EdgeInsets.symmetric(horizontal: _inset),
                      child: Row(children: [
                        for (final sd in Side.values) ...[
                          if (sd == Side.away) const SizedBox(width: 8),
                          Expanded(
                            child: _TeamButton(
                              name: f.team(sd) ?? '',
                              side: sd,
                              selected: side == sd,
                              pending: s.pendingSide == sd && side == null,
                              dim: side != null && side != sd,
                              locked: s.locked,
                              onTap: () => _tapTeam(f, sd),
                            ),
                          ),
                        ],
                      ]),
                    ),
                    const SizedBox(height: _inset),
                    IgnorePointer(
                      ignoring: t < .5,
                      child: Opacity(
                        opacity: ((t - .35) / .65).clamp(0.0, 1.0),
                        child: Transform.translate(
                          offset: Offset(0, (1 - t.clamp(0.0, 1.0)) * -10),
                          child: _Margins(fixtureId: f.id, team: f.team(side ?? Side.home) ?? '', selected: s.desired?.margin, enabled: side != null),
                        ),
                      ),
                    ),
                  ]),
                ),
              );
            },
          ),
        ));
      },
    );
  }
}

/// Row 1, left. Before a pick: "Football · Semifinal". After: "Falcons to win" (or "Falcons by 2") over "Saved" /
/// "Sending…". Closed at kick-off: "Picks closed at kick-off" over "Football · Semifinal".
class _StatusLine extends StatelessWidget {
  const _StatusLine({required this.fixture, required this.state, required this.meta});
  final Fixture fixture;
  final PickState state;
  final String meta;

  static Widget _swap(String key, Widget child) => AnimatedSwitcher(
        duration: Dur.base,
        reverseDuration: const Duration(milliseconds: 90),
        switchInCurve: Ease.emphasized,
        switchOutCurve: Ease.exit,
        layoutBuilder: (current, previous) => Stack(alignment: Alignment.centerLeft, children: [...previous, ?current]),
        transitionBuilder: (child, a) => FadeTransition(
          opacity: a,
          child: SlideTransition(position: Tween(begin: const Offset(0, .35), end: Offset.zero).animate(a), child: child),
        ),
        child: KeyedSubtree(key: ValueKey(key), child: child),
      );

  @override
  Widget build(BuildContext context) {
    final s = state;
    final d = s.desired;
    final String k1, k2;
    final Widget l1, l2;
    final detail = T.bodyS.copyWith(color: C.muted);
    if (s.locked) {
      k1 = 'locked';
      l1 = Row(mainAxisSize: MainAxisSize.min, children: [
        Icon(Icons.lock_rounded, size: 16, color: C.paper),
        const SizedBox(width: 6),
        Flexible(child: FixedText('Picks closed at kick-off', style: T.title, maxLines: 1, overflow: TextOverflow.ellipsis)),
      ]);
      k2 = 'meta';
      l2 = Text(meta, style: detail, maxLines: 1, overflow: TextOverflow.ellipsis);
    } else if (d == null) {
      // the question is the heading: the two buttons under it are the answers
      k1 = 'ask';
      l1 = FixedText('Who wins?', style: T.title, maxLines: 1);
      k2 = 'meta';
      l2 = Text(meta, style: detail, maxLines: 1, overflow: TextOverflow.ellipsis);
    } else {
      final team = fixture.team(d.side) ?? '';
      k1 = 'pick:${d.side.name}:${d.margin}';
      l1 = FixedText(d.margin == null ? '$team to win' : '$team by ${d.margin}', style: T.title, maxLines: 1, overflow: TextOverflow.ellipsis);
      switch (s.phase) {
        case PickPhase.sending:
          k2 = 'sending';
          l2 = Text('Sending…', style: detail, maxLines: 1);
        case PickPhase.saved:
          // with no margin yet, the line also says what the chips are for
          k2 = d.margin == null ? 'saved' : 'saved-margin';
          l2 = Row(mainAxisSize: MainAxisSize.min, children: [
            Text('Saved', style: detail, maxLines: 1),
            const SizedBox(width: 4),
            Icon(Icons.check_rounded, size: 16, color: C.indigo),
            if (d.margin == null) Flexible(child: Text('  ·  Exact margin +15', style: detail, maxLines: 1, overflow: TextOverflow.ellipsis)),
          ]);
        default:
          k2 = 'meta';
          l2 = Text(meta, style: detail, maxLines: 1, overflow: TextOverflow.ellipsis);
      }
    }
    // its own node, so a change announces just this line (not the whole strip)
    return Semantics(
      container: true,
      liveRegion: true,
      child: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.start, children: [
        _swap(k1, l1),
        if (k2 != 'none') ...[const SizedBox(height: 1), _swap(k2, l2)],
      ]),
    );
  }
}

/// Row 1, right: the lock countdown, then Undo (5 s, draining), then "Clear pick".
class _Trailing extends StatelessWidget {
  const _Trailing({required this.fixture, required this.state, required this.onZero});
  final Fixture fixture;
  final PickState state;
  final VoidCallback onZero;

  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    final s = state;
    final String key;
    final Widget child;
    if (s.locked || (s.desired != null && (s.inFlight || s.sending))) {
      // nothing to offer while locked, or while a change is on its way
      key = 'none';
      child = const SizedBox(height: 48);
    } else if (s.desired == null) {
      key = 'count';
      child = Padding(
        padding: const EdgeInsets.only(right: 10),
        child: Countdown(target: fixture.startsAt, prefix: 'Locks in ', soon: 'Locks soon', after: 'Locked', color: C.indigo, onZero: onZero),
      );
    } else if (s.canUndo) {
      key = 'undo';
      child = _UndoButton(onTap: () => store.picks.undo(fixture.id));
    } else {
      key = 'clear';
      child = _TextAction(label: 'Clear pick', color: C.muted, semantics: 'Clear your pick', onTap: () => store.picks.clear(fixture.id));
    }
    return AnimatedSwitcher(
      duration: Dur.base,
      reverseDuration: const Duration(milliseconds: 90),
      switchInCurve: Ease.emphasized,
      layoutBuilder: (current, previous) => Stack(alignment: Alignment.centerRight, children: [...previous, ?current]),
      transitionBuilder: (child, a) => FadeTransition(opacity: a, child: child),
      child: KeyedSubtree(key: ValueKey(key), child: child),
    );
  }
}

class _TextAction extends StatelessWidget {
  const _TextAction({required this.label, required this.color, required this.semantics, required this.onTap, this.under});
  final String label, semantics;
  final Color color;
  final VoidCallback onTap;
  final Widget? under;
  @override
  Widget build(BuildContext context) => Pressable(
        onTap: onTap,
        haptic: PressHaptic.selection,
        semanticLabel: semantics,
        excludeSemantics: true,
        child: SizedBox(
          height: 48,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 10),
            // the hairline under "Undo" is exactly as wide as the word
            child: IntrinsicWidth(
              child: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Text(label, style: T.label.copyWith(color: color), textAlign: TextAlign.center),
                ?under,
              ]),
            ),
          ),
        ),
      );
}

/// "Undo" with a 2 px indigo hairline draining over the 5 s window.
class _UndoButton extends StatelessWidget {
  const _UndoButton({required this.onTap});
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => _TextAction(
        label: 'Undo',
        color: C.indigo,
        semantics: 'Undo your pick',
        onTap: onTap,
        under: Padding(
          padding: const EdgeInsets.only(top: 5),
          child: TweenAnimationBuilder<double>(
            tween: Tween(begin: 1, end: 0),
            duration: PickService.undoWindow,
            builder: (context, v, _) => Align(
              alignment: Alignment.centerLeft,
              child: FractionallySizedBox(widthFactor: v, child: Container(height: 2, color: C.indigo.withValues(alpha: .7))),
            ),
          ),
        ),
      );
}

/// A team half of the strip. Selected: indigo floods from the halfway line outward (the clip springs on dockLead) and
/// the letters turn ink exactly where the fill passes. Pending (signed out): indigo at 30%.
class _TeamButton extends StatefulWidget {
  const _TeamButton({required this.name, required this.side, required this.selected, required this.pending, required this.dim,
      required this.locked, required this.onTap});
  final String name;
  final Side side;
  final bool selected, pending, dim, locked;
  final VoidCallback onTap;
  @override
  State<_TeamButton> createState() => _TeamButtonState();
}

class _TeamButtonState extends State<_TeamButton> with SingleTickerProviderStateMixin {
  late final _fill = AnimationController.unbounded(vsync: this, value: widget.selected ? 1 : 0);

  @override
  void didUpdateWidget(_TeamButton old) {
    super.didUpdateWidget(old);
    if (old.selected != widget.selected) {
      _fill.springTo(widget.selected ? 1 : 0, widget.selected ? Spring.dockLead : Spring.snap, reduced: Motion.reducedOf(context));
    }
  }

  @override
  void dispose() {
    _fill.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    Widget label(Color c) => Padding(
          padding: const EdgeInsets.symmetric(horizontal: 10),
          child: Center(child: _FitName(widget.name, color: c)),
        );
    return Pressable(
      onTap: widget.locked ? null : widget.onTap,
      haptic: PressHaptic.selection,
      selected: widget.selected,
      semanticLabel: '${widget.name} to win',
      excludeSemantics: true,
      child: SizedBox(
        height: 56,
        child: ClipRSuperellipse(
          borderRadius: BorderRadius.circular(_innerR),
          child: Stack(fit: StackFit.expand, children: [
            ColoredBox(color: C.ink3),
            AnimatedOpacity(
              opacity: widget.pending ? 1 : 0,
              duration: Dur.base,
              child: ColoredBox(color: C.indigo.withValues(alpha: .3)),
            ),
            TweenAnimationBuilder<Color?>(
              tween: ColorTween(end: widget.dim || widget.locked ? C.muted : C.paper),
              duration: Dur.base,
              builder: (context, c, _) => label(c!),
            ),
            AnimatedBuilder(
              animation: _fill,
              builder: (context, _) {
                final t = _fill.value.clamp(0.0, 1.0);
                if (t <= 0) return const SizedBox.shrink();
                return ClipRect(
                  clipper: _HalfwayClip(t, fromRight: widget.side == Side.home),
                  child: Stack(fit: StackFit.expand, children: [ColoredBox(color: C.indigo), label(C.ink)]),
                );
              },
            ),
          ]),
        ),
      ),
    );
  }
}

/// A team name that fits its 56 px button: displayS on one line, stepping down to 16 if needed, then two lines at
/// 16 ("Thapar Engineering / Strikers"), and only then an ellipsis.
class _FitName extends StatelessWidget {
  const _FitName(this.name, {required this.color});
  final String name;
  final Color color;

  static bool _fits(String text, TextStyle style, double maxWidth, int lines) {
    final tp = TextPainter(text: TextSpan(text: text, style: style), textDirection: TextDirection.ltr, maxLines: lines, textScaler: TextScaler.noScaling)
      ..layout(maxWidth: maxWidth);
    final ok = !tp.didExceedMaxLines && tp.width <= maxWidth + .5;
    tp.dispose();
    return ok;
  }

  /// (font size, lines) per name and width: the label rebuilds every frame of the fill and colour animations.
  static final _cache = <String, (double, int)>{};

  static (double, int) _fit(String name, TextStyle base, double w) {
    final key = '$name|${w.toStringAsFixed(1)}';
    final hit = _cache[key];
    if (hit != null) return hit;
    var fit = (17.0, 2);
    for (var size = base.fontSize ?? 22; size >= 16; size--) {
      if (_fits(name, base.copyWith(fontSize: size), w, 1)) {
        fit = (size, 1);
        break;
      }
    }
    if (_cache.length > 64) _cache.clear();
    return _cache[key] = fit;
  }

  @override
  Widget build(BuildContext context) => LayoutBuilder(builder: (context, box) {
        final base = T.displayS.copyWith(color: color);
        final (size, lines) = box.maxWidth.isFinite ? _fit(name, base, box.maxWidth) : (base.fontSize ?? 22, 1);
        final style = lines == 1 ? base.copyWith(fontSize: size) : base.copyWith(fontSize: size, height: 1.0);
        return FixedText(name, style: style, maxLines: lines, overflow: TextOverflow.ellipsis, textAlign: TextAlign.center);
      });
}

/// The fill grows from the halfway line: the home half fills right-to-left, the away half left-to-right.
class _HalfwayClip extends CustomClipper<Rect> {
  _HalfwayClip(this.t, {required this.fromRight});
  final double t;
  final bool fromRight;
  @override
  Rect getClip(Size size) => fromRight ? Rect.fromLTRB(size.width * (1 - t), 0, size.width, size.height) : Rect.fromLTRB(0, 0, size.width * t, size.height);
  @override
  bool shouldReclip(_HalfwayClip old) => old.t != t || old.fromRight != fromRight;
}

/// Margin chips 1 2 3 4+ (76×48), on the strip's 12 px inset. Re-tapping the selected margin clears it.
class _Margins extends StatelessWidget {
  const _Margins({required this.fixtureId, required this.team, required this.selected, required this.enabled});
  final String fixtureId, team;
  final String? selected;
  final bool enabled;
  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: _inset),
      child: Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
        for (final m in margins)
          _Chip(
            label: m,
            selected: selected == m,
            semantics: '$team by $m',
            onTap: enabled
                ? () {
                    Haptics.selection();
                    store.picks.toggleMargin(fixtureId, m);
                  }
                : null,
          ),
      ]),
    );
  }
}

class _Chip extends StatelessWidget {
  const _Chip({required this.label, required this.selected, required this.semantics, required this.onTap});
  final String label, semantics;
  final bool selected;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) => Pressable(
        onTap: onTap,
        selected: selected,
        semanticLabel: semantics,
        excludeSemantics: true,
        scale: .94,
        child: TweenAnimationBuilder<double>(
          tween: Tween(end: selected ? 1 : 0),
          duration: Dur.base,
          curve: Ease.emphasized,
          builder: (context, v, _) => Container(
            width: 76,
            height: 48,
            alignment: Alignment.center,
            decoration: ShapeDecoration(color: Color.lerp(C.ink3, C.indigo, v), shape: R.shape(_innerR)),
            child: FixedText(label, style: T.scoreS.copyWith(fontSize: 18, color: Color.lerp(C.paper, C.ink, v))),
          ),
        ),
      );
}
