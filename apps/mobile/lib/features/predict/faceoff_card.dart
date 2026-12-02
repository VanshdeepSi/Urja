// FaceOffCard (APP_DESIGN.md §6.5): the call. 342×424 on Predict (meta 56 · halves 216 · slip 104 · footer 48), down to 324 in a shorter box, a
// compact 356-tall version in PickSheet.
//   - Tap a half: it saves (no Save button). The half floods indigo from the halfway line outward (a clip on dockLead);
//     its name turns ink, the other turns muted. Signed out: the half shows pending (indigo 30%) and the gate opens.
//   - The slip (print paper with notches): "By how much?" and the margin chips; re-tap the selected margin to clear it.
//   - The footer: "Sending…" (after 300 ms), "Saved" with Undo (5 s), "Clear pick", or "Locked".
//   - At kick-off (the countdown reaches zero) or on a 409 the CRT shutters lock the slip.
// Every sport plays on its own top-down surface (surfaces.dart); its markings show through a flooded half in ink.
import 'dart:async';
import 'dart:math' as math;
import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/format.dart';
import '../../core/haptics.dart';
import '../../core/motion.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../data/auth_gate.dart';
import '../../data/models.dart';
import '../../data/picks.dart';
import '../../data/store.dart';
import '../../ui/countdown.dart';
import '../../ui/loader/noise.dart';
import '../../ui/pressable.dart';
import '../../ui/shake.dart';
import 'lock_shutter.dart';
import 'surfaces.dart';

/// "Falcons by 2", "Falcons" (no margin).
String callLabel(Fixture f, Side side, String? margin) => '${f.team(side) ?? ''}${margin == null ? '' : ' by $margin'}';

/// A text swap that never overlaps: the old line fades (and lifts 20%) over the first 45%, then the new one rises in on
/// `emphasized` over the rest. Use with linear switch curves (see [SeqSwitcher]); AnimatedSwitcher runs the outgoing
/// child's animation in reverse, so the direction tells the two apart.
Widget sequentialTransition(Widget child, Animation<double> a) => AnimatedBuilder(
      animation: a,
      child: child,
      builder: (context, child) {
        final v = a.value;
        final double opacity, dy;
        if (a.status == AnimationStatus.reverse) {
          final t = ((v - .55) / .45).clamp(0.0, 1.0); // 1 → 0 across the first 45% of the time
          opacity = Ease.standard.transform(t);
          dy = -.2 * (1 - t);
        } else {
          final t = Ease.emphasized.transform(((v - .45) / .55).clamp(0.0, 1.0));
          opacity = t;
          dy = .3 * (1 - t);
        }
        final still = Motion.reducedOf(context);
        return Opacity(opacity: opacity, child: FractionalTranslation(translation: Offset(0, still ? 0 : dy), child: child));
      },
    );

/// AnimatedSwitcher with [sequentialTransition]: left-aligned, linear curves (the transition does the easing).
class SeqSwitcher extends StatelessWidget {
  const SeqSwitcher({super.key, required this.child, this.duration = const Duration(milliseconds: 300), this.alignment = Alignment.centerLeft});
  final Widget child;
  final Duration duration;
  final AlignmentGeometry alignment;
  @override
  Widget build(BuildContext context) => AnimatedSwitcher(
        duration: Motion.reducedOf(context) ? Dur.reducedFade : duration,
        switchInCurve: Curves.linear,
        switchOutCurve: Curves.linear,
        transitionBuilder: sequentialTransition,
        layoutBuilder: (cur, prev) => Stack(alignment: alignment, children: [...prev, ?cur]),
        child: child,
      );
}

/// The signed-out-aware pick tap shared by the card and the call bar. Returns once the pick is placed (or abandoned).
Future<void> tapPick(BuildContext context, Fixture f, Side side) async {
  final store = AppScope.of(context);
  final s = store.picks.stateOf(f.id);
  if (s.locked || s.side == side) return;
  if (store.signedIn) {
    store.picks.pick(f.id, side);
    return;
  }
  store.picks.setPending(f.id, side);
  final ran = await AuthGate.require(context, reason: 'Sign in to lock in ${f.team(side)}', action: () async => store.picks.pick(f.id, side));
  if (!ran) store.picks.clearPending(f.id);
}

class FaceOffCard extends StatefulWidget {
  const FaceOffCard({super.key, required this.fixtureId, this.compact = false, this.onLocked, this.semanticIndex, this.semanticCount});
  final String fixtureId;
  /// The PickSheet version (shorter halves and meta).
  final bool compact;
  /// Called a beat after the card locked (the pager retires it).
  final void Function(String fixtureId)? onLocked;
  /// "Card 1 of 5".
  final int? semanticIndex, semanticCount;

  /// The Predict card's height range. Given a shorter box (a small phone, or "Just scored" above it) the surface gives
  /// way first, then the meta and slip take their compact heights; the controls keep their 48 px targets.
  static const double maxHeight = 424, minHeight = 324;

  @override
  State<FaceOffCard> createState() => _FaceOffCardState();
}

class _FaceOffCardState extends State<FaceOffCard> {
  final _shutter = LockShutterController();
  late final AppStore _store = AppScope.of(context);
  ValueListenable<PickState>? _listening;
  int _seenLocks = 0;
  bool _lockedView = false, _locking = false, _retireScheduled = false;
  int _nudges = 0;
  /// The last change made here was an Undo (the footer says 'Undone'); any other edit clears it.
  bool _undone = false;
  String? _hint;
  Timer? _hintTimer, _retireTimer;

  bool _wired = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!_wired) {
      _wired = true;
      _store.session.addListener(_onSession);
    }
    _bind();
  }

  /// A sign-out replaces the pick notifiers: re-read them.
  void _onSession() {
    if (!mounted) return;
    setState(_bind);
  }

  @override
  void didUpdateWidget(FaceOffCard old) {
    super.didUpdateWidget(old);
    if (old.fixtureId != widget.fixtureId) _bind();
  }

  void _bind() {
    final l = _store.picks.state(widget.fixtureId);
    if (identical(l, _listening)) return;
    _listening = l;
    final s = l.value;
    _seenLocks = s.locks;
    final f = _store.fixture(widget.fixtureId);
    _lockedView = s.locked || f == null || !f.openAt(_store.clock.now());
  }

  @override
  void dispose() {
    _store.session.removeListener(_onSession);
    _hintTimer?.cancel();
    _retireTimer?.cancel();
    _shutter.dispose();
    super.dispose();
  }

  /// A 409 or kick-off: shutters, then the locked look, then (a beat later) the pager retires the card.
  void _lock() {
    if (_lockedView || _locking) return;
    _locking = true;
    _shutter.play();
  }

  void _onClosed() {
    if (mounted) setState(() => _lockedView = true);
  }

  void _onShutterDone() {
    if (_retireScheduled) return;
    _retireScheduled = true;
    _retireTimer = Timer(const Duration(milliseconds: 1100), () {
      if (mounted) widget.onLocked?.call(widget.fixtureId);
    });
  }

  void _onZero() {
    _store.picks.markLocked(widget.fixtureId);
    _lock();
  }

  void _nudge(String hint) {
    Haptics.selection();
    _hintTimer?.cancel();
    setState(() {
      _nudges++;
      _hint = hint;
    });
    _hintTimer = Timer(const Duration(milliseconds: 1800), () {
      if (mounted) setState(() => _hint = null);
    });
  }

  void _tapMargin(PickState s, String m) {
    if (_lockedView || s.locked) return;
    if (s.side == null) {
      _nudge(s.pendingSide != null ? 'Sign in first, then pick a margin' : 'Pick a winner first');
      return;
    }
    Haptics.selection();
    _undone = false;
    _store.picks.toggleMargin(widget.fixtureId, m);
  }

  @override
  Widget build(BuildContext context) {
    final store = _store;
    final id = widget.fixtureId;
    final c = widget.compact;
    return ValueListenableBuilder<PickState>(
      valueListenable: store.picks.state(id),
      builder: (context, s, _) {
        final f = store.fixture(id);
        if (f == null || !f.hasTeams) return const SizedBox.shrink();
        // lock on a 409, on the server's word (a me refresh), or when the schedule moved kick-off into the past
        final shouldLock = s.locks != _seenLocks || s.locked || !f.openAt(store.clock.now());
        _seenLocks = s.locks;
        if (shouldLock && !_lockedView && !_locking) WidgetsBinding.instance.addPostFrameCallback((_) => mounted ? _lock() : null);
        final sport = store.sport(f.sportId);
        final locked = _lockedView;
        final surface = surfaceFor(f.sportId);
        const footH = 48.0;
        final label = [
          if (widget.semanticIndex != null && widget.semanticCount != null) 'Card ${widget.semanticIndex} of ${widget.semanticCount}',
          f.title,
          [sport?.name, f.stage].whereType<String>().join(' '),
          if (locked) 'locked',
        ].join(', ');
        return LayoutBuilder(builder: (context, box) {
        // Predict hands the card a tight height (see [maxHeight]); the sheet lets it take its compact size
        final fitted = !c && box.maxHeight.isFinite;
        final tight = fitted && box.maxHeight < FaceOffCard.maxHeight - 12;
        final metaH = c || tight ? 48.0 : 56.0, slipH = c || tight ? 100.0 : 104.0;
        final halvesH = fitted ? math.max(96.0, box.maxHeight - metaH - slipH - footH) : (c ? 168.0 : 216.0);
        final short = c || halvesH < 180;
        return Semantics(
          container: true,
          label: label,
          child: LockShutter(
            controller: _shutter,
            onClosed: _onClosed,
            onDone: _onShutterDone,
            child: ClipRSuperellipse(
              borderRadius: BorderRadius.circular(R.card),
              child: ColoredBox(
                color: C.ink2,
                child: Column(mainAxisSize: MainAxisSize.min, children: [
                  SizedBox(height: metaH, child: _Meta(fixture: f, sportName: sport?.name, locked: locked, onZero: _onZero, compact: c)),
                  Shake(
                    trigger: s.shakes,
                    child: SizedBox(
                      height: halvesH,
                      child: _Halves(fixture: f, state: s, locked: locked, surface: surface, compact: short, onTap: (side) {
                        _undone = false;
                        tapPick(context, f, side);
                      }),
                    ),
                  ),
                  Shake(
                    trigger: _nudges,
                    child: SizedBox(
                      height: slipH,
                      child: _Slip(state: s, locked: locked, hint: _hint, compact: c || tight, onTap: (m) => _tapMargin(s, m)),
                    ),
                  ),
                  SizedBox(height: footH, child: _Footer(fixture: f, state: s, locked: locked, undone: _undone && s.saved, onUndo: () => setState(() => _undone = true), onClear: () => _undone = false)),
                ]),
              ),
            ),
          ),
        );
        });
      },
    );
  }
}

// ------------------------------------------------------------------------------------------------------------- meta
class _Meta extends StatelessWidget {
  _Meta({required this.fixture, required this.sportName, required this.locked, required this.onZero, required this.compact});
  final Fixture fixture;
  final String? sportName;
  final bool locked, compact;
  final VoidCallback onZero;

  @override
  Widget build(BuildContext context) {
    final f = fixture;
    final store = AppScope.of(context);
    final line1 = [?sportName, f.stage].join(' · ');
    final line2 = [Fmt.dayTime(f.startsAt, store.clock.now()), f.venue].join(' · ');
    final Widget status = locked
        ? Row(mainAxisSize: MainAxisSize.min, children: [
            Icon(Icons.lock_rounded, size: 16, color: C.muted),
            SizedBox(width: 6),
            Text('Picks closed', style: T.label.copyWith(color: C.muted)),
          ])
        : Countdown(target: f.startsAt, prefix: 'Locks in ', soon: 'Locks soon', color: C.indigo, onZero: onZero, after: 'Locking…');
    return LayoutBuilder(builder: (context, box) {
      // narrow cards (360 dp phones): the sport and stage get the full first line; the countdown sits on the second
      final line1Style = T.label;
      final need = _textWidth(line1, line1Style) + 12 + (locked ? 22 + _textWidth('Picks closed', T.label) : _textWidth('Locks in 00:00:00', T.mono));
      if (box.maxWidth - 32 < need * MediaQuery.textScalerOf(context).scale(13) / 13) {
        return Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text(line1, style: line1Style, maxLines: 1, overflow: TextOverflow.ellipsis),
            const SizedBox(height: 3),
            Row(children: [
              Expanded(child: Text(line2, style: T.caption.copyWith(color: C.muted), maxLines: 1, overflow: TextOverflow.ellipsis)),
              const SizedBox(width: 8),
              // at the largest text sizes the countdown shrinks rather than overflow
              ConstrainedBox(
                constraints: BoxConstraints(maxWidth: (box.maxWidth - 32) * .62),
                child: FittedBox(fit: BoxFit.scaleDown, alignment: Alignment.centerRight, child: status),
              ),
            ]),
          ]),
        );
      }
      return Padding(
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 0),
        child: Row(children: [
          Expanded(
            child: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(line1, style: T.label, maxLines: 1, overflow: TextOverflow.ellipsis),
              const SizedBox(height: 3),
              Text(line2, style: T.caption.copyWith(color: C.muted), maxLines: 1, overflow: TextOverflow.ellipsis),
            ]),
          ),
          const SizedBox(width: 12),
          status,
        ]),
      );
    });
  }
}

double _textWidth(String text, TextStyle style) => _widthCache.putIfAbsent('$text|${style.fontSize}|${style.fontFamily}', () {
      final tp = TextPainter(text: TextSpan(text: text, style: style), maxLines: 1, textDirection: TextDirection.ltr, textScaler: TextScaler.noScaling)
        ..layout();
      final w = tp.width;
      tp.dispose();
      return w;
    });
final _widthCache = <String, double>{};

// ----------------------------------------------------------------------------------------------------------- halves
class _Halves extends StatelessWidget {
  const _Halves({required this.fixture, required this.state, required this.locked, required this.surface, required this.compact, required this.onTap});
  final Fixture fixture;
  final PickState state;
  final bool locked, compact;
  final Surface surface;
  final void Function(Side side) onTap;

  @override
  Widget build(BuildContext context) {
    final chosen = state.side;
    return LayoutBuilder(builder: (context, box) {
      // both names share one fitted size (the smaller of the two), measured against the real half width
      final outer = surface.nameInset, half = box.maxWidth / 2;
      final nameW = half - outer - _Half.innerFor(surface);
      final nameStyle = fitNamePair(fixture.home ?? '', fixture.away ?? '', nameW, compact: compact);
      // where each name sits (surface coordinates): the markings fade out behind it, so no line runs through a letter
      Rect inkOf(Side side) {
        final sz = _nameSize(fixture.team(side) ?? '', nameStyle, nameW);
        final cx = side == Side.home ? outer + nameW / 2 : box.maxWidth - outer - nameW / 2;
        return Rect.fromCenter(center: Offset(cx, box.maxHeight / 2), width: sz.width, height: sz.height);
      }
      final clear = [inkOf(Side.home), inkOf(Side.away)];
      return Stack(fit: StackFit.expand, children: [
        RepaintBoundary(child: CustomPaint(painter: SurfacePainter(surface, clear: clear))),
        Row(children: [
          for (final side in Side.values)
            Expanded(
              child: _Half(
                side: side,
                name: fixture.team(side) ?? '',
                style: nameStyle,
                chosen: chosen == side,
                other: chosen != null && chosen != side,
                pending: chosen == null && state.pendingSide == side,
                locked: locked,
                surface: surface,
                clear: clear,
                compact: compact,
                onTap: locked ? null : () => onTap(side),
              ),
            ),
        ]),
        // the halfway line, drawn above the fills
        IgnorePointer(child: CustomPaint(painter: HalfwayPainter(surface))),
        // "vs" in a 44 px ink disc on the halfway line
        Center(
          child: IgnorePointer(
            child: Container(
              width: 44,
              height: 44,
              alignment: Alignment.center,
              decoration: const ShapeDecoration(color: D.ink, shape: CircleBorder()),
              child: Padding(
                padding: const EdgeInsets.only(bottom: 3),
                child: Text('vs', style: TD.serif.copyWith(fontSize: 20), textScaler: TextScaler.noScaling),
              ),
            ),
          ),
        ),
      ]);
    });
  }
}

class _Half extends StatefulWidget {
  const _Half({required this.side, required this.name, required this.style, required this.chosen, required this.other, required this.pending,
      required this.locked, required this.surface, required this.clear, required this.compact, required this.onTap});
  /// Padding toward the halfway line: clear of the centre circle (radius 33) where there is one, else of the "vs"
  /// disc (radius 22). The outer edge is the surface's
  /// [Surface.nameInset], so a name stays inside the court's lines.
  static double innerFor(Surface s) => s == Surface.football || s == Surface.basketball ? 40 : 30;
  /// The names' ink boxes in surface coordinates (the markings fade out behind them).
  final List<Rect> clear;
  final Side side;
  final String name;
  final TextStyle style;
  final bool chosen, other, pending, locked, compact;
  final Surface surface;
  final VoidCallback? onTap;
  @override
  State<_Half> createState() => _HalfState();
}

class _HalfState extends State<_Half> with TickerProviderStateMixin {
  late final _fill = AnimationController.unbounded(vsync: this, value: widget.chosen || widget.pending ? 1 : 0);
  // fill strength: 1 = solid indigo (chosen), .3 = pending
  late final _strength = AnimationController(vsync: this, duration: Dur.base, value: widget.pending && !widget.chosen ? .3 : 1);

  @override
  void didUpdateWidget(_Half old) {
    super.didUpdateWidget(old);
    final want = widget.chosen || widget.pending;
    final had = old.chosen || old.pending;
    final reduced = Motion.reducedOf(context);
    if (want != had) {
      if (want) _strength.value = widget.chosen ? 1 : .3;
      _fill.springTo(want ? 1 : 0, want ? Spring.dockLead : Spring.dockTrail, reduced: reduced);
    } else if (widget.chosen && !old.chosen) {
      // pending → saved: the 30% wash deepens in place
      _strength.animateTo(1, duration: Dur.base, curve: Ease.standard);
    }
  }

  @override
  void dispose() {
    _fill.dispose();
    _strength.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final home = widget.side == Side.home;
    final style = widget.style;
    // names sit on the pitch drawing, which is the same dark object in both themes
    final baseColor = widget.other ? D.muted : D.paper;
    // the fitted size keeps every word whole on two lines (three only for the rare name that needed the fallback)
    Widget name(Color color) => Text(widget.name, style: style.copyWith(color: color), maxLines: 3, textAlign: TextAlign.center,
        overflow: TextOverflow.ellipsis, textScaler: TextScaler.noScaling);
    final outer = widget.surface.nameInset;
    final inner = _Half.innerFor(widget.surface);
    final pad = EdgeInsets.fromLTRB(home ? outer : inner, widget.compact ? 16 : 24, home ? inner : outer, widget.compact ? 16 : 24);
    return Pressable(
      onTap: widget.onTap,
      scale: .985,
      selected: widget.chosen,
      semanticLabel: '${widget.name} to win',
      semanticHint: widget.chosen ? 'Your call' : null,
      excludeSemantics: true,
      child: AnimatedBuilder(
        animation: Listenable.merge([_fill, _strength]),
        builder: (context, _) {
          final p = _fill.value.clamp(0.0, 1.0);
          final strength = _strength.value;
          final solid = strength > .9 && p > 0;
          return LayoutBuilder(builder: (context, box) {
            final w = box.maxWidth, h = box.maxHeight;
            // the fill grows from the halfway line (home: its right edge; away: its left edge) outward
            final fillRect = home ? Rect.fromLTRB(w * (1 - p), 0, w, h) : Rect.fromLTRB(0, 0, w * p, h);
            return Stack(fit: StackFit.expand, children: [
              if (p > 0)
                Positioned.fromRect(
                  rect: fillRect,
                  child: ColoredBox(color: C.indigo.withValues(alpha: strength.clamp(0.0, 1.0))),
                ),
              // the field's markings in ink, so the flooded half still reads as the field
              if (p > 0 && solid)
                ClipRect(
                  clipper: _RectClipper(fillRect),
                  child: RepaintBoundary(child: CustomPaint(painter: SurfaceInkPainter(widget.surface, home: home, clear: widget.clear))),
                ),
              // base name
              AnimatedOpacity(
                opacity: widget.locked && !widget.chosen ? .7 : 1,
                duration: Dur.base,
                child: Padding(
                  padding: pad,
                  child: Center(
                    child: TweenAnimationBuilder<Color?>(
                      tween: ColorTween(end: baseColor),
                      duration: Dur.base,
                      builder: (context, c, _) => name(c ?? baseColor),
                    ),
                  ),
                ),
              ),
              // the ink name, revealed by the solid fill (the wipe crosses the letters)
              if (solid)
                ClipRect(
                  clipper: _RectClipper(fillRect),
                  child: Stack(fit: StackFit.expand, children: [
                    Padding(padding: pad, child: Center(child: name(C.ink))),
                    Positioned(
                      top: widget.compact ? 12 : 16,
                      left: home ? 16 : null,
                      right: home ? null : 16,
                      child: Row(mainAxisSize: MainAxisSize.min, children: [
                        Icon(Icons.check_rounded, size: 16, color: C.ink),
                        const SizedBox(width: 4),
                        Text('Your call', style: T.label.copyWith(color: C.ink)),
                      ]),
                    ),
                  ]),
                ),
            ]);
          });
        },
      ),
    );
  }
}

/// One displayL style for both names on a card: each name's fitted size (see [fitNameSize]) and the smaller of the two,
/// so the face-off never reads lopsided. Cached by names, width and compact.
TextStyle fitNamePair(String home, String away, double maxWidth, {bool compact = false}) {
  final key = '$home|$away|${maxWidth.toStringAsFixed(1)}|$compact';
  return _pairCache.putIfAbsent(key, () {
    final size = math.min(fitNameSize(home, maxWidth, compact: compact), fitNameSize(away, maxWidth, compact: compact));
    return T.displayL.copyWith(fontSize: size);
  });
}

final _pairCache = <String, TextStyle>{};

/// The laid-out size of a name in its half (centred, up to three lines), for the markings' knockout.
Size _nameSize(String name, TextStyle style, double maxWidth) {
  final tp = TextPainter(text: TextSpan(text: name, style: style), maxLines: 3, textAlign: TextAlign.center, textDirection: TextDirection.ltr,
      textScaler: TextScaler.noScaling)
    ..layout(maxWidth: math.max(0, maxWidth));
  final lines = tp.computeLineMetrics();
  final w = lines.isEmpty ? tp.width : lines.map((l) => l.width).reduce(math.max);
  final size = Size(w, tp.height);
  tp.dispose();
  return size;
}
final _sizeCache = <String, double>{};

/// displayL (40) stepping down until [name] fits [maxWidth] without a word ever breaking: one line at a generous size
/// reads best, then two lines down to 22. A word too long even at 22 (a rare one-word giant) gets the size at which it
/// fits on its own line. Never a mid-word break.
double fitNameSize(String name, double maxWidth, {bool compact = false}) {
  if (name.trim().isEmpty || maxWidth <= 0) return compact ? 34 : 40;
  return _sizeCache.putIfAbsent('$name|${maxWidth.toStringAsFixed(1)}|$compact', () => _measureName(name, maxWidth, compact));
}

double _measureName(String name, double maxW, bool compact) {
  final sizes = compact ? const [34.0, 31.0, 28.0, 26.0, 24.0, 22.0] : const [40.0, 36.0, 32.0, 28.0, 26.0, 24.0, 22.0];
  final words = name.trim().split(RegExp(r'\s+'));
  double wordWidth(String word, double size) {
    final wp = TextPainter(text: TextSpan(text: word, style: T.displayL.copyWith(fontSize: size)), maxLines: 1, textDirection: TextDirection.ltr,
        textScaler: TextScaler.noScaling)
      ..layout();
    final w = wp.width;
    wp.dispose();
    return w;
  }

  bool fits(double size, int lines) {
    // a word must never break mid-word
    for (final word in words) {
      if (wordWidth(word, size) > maxW) return false;
    }
    final tp = TextPainter(text: TextSpan(text: name, style: T.displayL.copyWith(fontSize: size)), maxLines: lines,
        textDirection: TextDirection.ltr, textAlign: TextAlign.center, textScaler: TextScaler.noScaling)
      ..layout(maxWidth: maxW);
    final ok = !tp.didExceedMaxLines;
    tp.dispose();
    return ok;
  }

  // a name that starts with an initial ("A. Sharma") never breaks after it, so it may go down to 24 on one line
  final initial = RegExp(r'^\S{1,2}\s').hasMatch(name);
  final oneLine = sizes.where((s) => s >= (initial ? 24 : (compact ? 31 : 32)));
  for (final size in oneLine) {
    if (fits(size, 1)) return size;
  }
  for (final size in sizes) {
    if (fits(size, 2)) return size;
  }
  // the longest word sets the size: scale 22 down until it sits whole on its own line
  final widest = words.map((w) => wordWidth(w, 22)).reduce(math.max);
  return widest <= maxW ? 22 : (22 * maxW / widest * 2).floorToDouble() / 2 - .5;
}

class _RectClipper extends CustomClipper<Rect> {
  _RectClipper(this.rect);
  final Rect rect;
  @override
  Rect getClip(Size size) => rect;
  @override
  bool shouldReclip(_RectClipper old) => old.rect != rect;
}

// ------------------------------------------------------------------------------------------------------------- slip
class _Slip extends StatefulWidget {
  const _Slip({required this.state, required this.locked, required this.hint, required this.compact, required this.onTap});
  final PickState state;
  final bool locked, compact;
  final String? hint;
  final void Function(String margin) onTap;
  @override
  State<_Slip> createState() => _SlipState();
}

class _SlipState extends State<_Slip> {
  @override
  void initState() {
    super.initState();
    if (Noise.image == null) {
      Noise.load().then((_) {
        if (mounted) setState(() {});
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.state;
    final hasSide = s.side != null;
    final hint = widget.hint;
    final title = !widget.locked ? 'By how much?' : s.side == null ? 'Closed at kick-off' : s.margin == null ? 'No margin called' : 'Your margin';
    return ClipPath(
      clipper: const _NotchClipper(),
      child: CustomPaint(
        painter: _PaperPainter(Noise.image),
        child: Padding(
          padding: EdgeInsets.fromLTRB(18, widget.compact ? 10 : 12, 18, widget.compact ? 10 : 12),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            SizedBox(
              height: 18,
              child: Row(children: [
                Expanded(
                  child: SeqSwitcher(
                    child: Text(hint ?? title, key: ValueKey(hint ?? title), style: T.label.copyWith(color: C.printInk), maxLines: 1,
                        overflow: TextOverflow.ellipsis),
                  ),
                ),
                if (!widget.locked)
                  Flexible(
                    child: FittedBox(
                      fit: BoxFit.scaleDown,
                      alignment: Alignment.centerRight,
                      child: Text('Exact margin +15', style: T.caption.copyWith(color: C.printInk.withValues(alpha: .8))),
                    ),
                  ),
              ]),
            ),
            const Spacer(),
            // 72-wide chips with up to 8 px gaps; on narrow phones (360 dp) the gaps close to 4 and the chips share the rest
            LayoutBuilder(builder: (context, box) {
              const n = 4, chipMax = 72.0;
              final gap = ((box.maxWidth - n * chipMax) / (n - 1)).clamp(4.0, 8.0);
              final chipW = math.min(chipMax, (box.maxWidth - (n - 1) * gap) / n);
              return Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
                for (final m in margins)
                  _MarginChip(
                    label: m,
                    width: chipW,
                    selected: s.margin == m,
                    enabled: hasSide && !widget.locked,
                    locked: widget.locked,
                    height: widget.compact ? 52 : 56,
                    onTap: widget.locked ? null : () => widget.onTap(m),
                  ),
              ]);
            }),
          ]),
        ),
      ),
    );
  }
}

class _MarginChip extends StatelessWidget {
  const _MarginChip({required this.label, required this.width, required this.selected, required this.enabled, required this.locked,
      required this.height, this.onTap});
  final String label;
  final bool selected, enabled, locked;
  final double width, height;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    // Waiting for a winner, the numbers stay readable (5.5:1 on print) and the chip's fill drops back to an outline;
    // locked and unselected they fade, since they no longer mean anything.
    final fg = selected ? C.print : C.printInk.withValues(alpha: enabled ? 1 : (locked ? .45 : .64));
    final bg = selected ? C.printInk : C.printInk.withValues(alpha: enabled ? .1 : 0);
    final edge = selected || enabled ? Colors.transparent : C.printInk.withValues(alpha: locked ? .14 : .26);
    return Pressable(
      onTap: onTap,
      scale: .94,
      selected: selected,
      semanticLabel: 'Win by $label',
      semanticHint: selected ? 'Selected. Tap again to clear' : null,
      excludeSemantics: true,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 160),
        curve: Ease.standard,
        width: width,
        height: height,
        alignment: Alignment.center,
        decoration: ShapeDecoration(
          color: bg,
          shape: RoundedSuperellipseBorder(borderRadius: BorderRadius.circular(R.chip), side: BorderSide(color: edge, width: 1.5)),
        ),
        child: AnimatedDefaultTextStyle(
          duration: const Duration(milliseconds: 160),
          style: T.scoreS.copyWith(color: fg),
          child: Text(label, textScaler: TextScaler.noScaling),
        ),
      ),
    );
  }
}

/// A ticket: 9 px semicircle notches cut from both sides at mid-height.
class _NotchClipper extends CustomClipper<Path> {
  const _NotchClipper();
  @override
  Path getClip(Size size) {
    final r = Offset.zero & size;
    final notch = Path()
      ..addOval(Rect.fromCircle(center: Offset(0, size.height / 2), radius: 9))
      ..addOval(Rect.fromCircle(center: Offset(size.width, size.height / 2), radius: 9));
    return Path.combine(PathOperation.difference, Path()..addRect(r), notch);
  }

  @override
  bool shouldReclip(_NotchClipper old) => false;
}

/// Print paper with a 256 px grain at 6% multiply.
class _PaperPainter extends CustomPainter {
  _PaperPainter(this.grain);
  final dynamic grain;
  @override
  void paint(Canvas canvas, Size size) {
    canvas.drawRect(Offset.zero & size, Paint()..color = C.print);
    if (grain != null) StaticPainter(image: grain, seed: 11, opacity: .06, blend: BlendMode.multiply).paint(canvas, size);
    // a perforation along the top edge, where the slip tears from the card
    final dash = Paint()..color = C.printInk.withValues(alpha: .14);
    for (var x = 14.0; x < size.width - 14; x += 8) {
      canvas.drawRect(Rect.fromLTWH(x, 0, 4, 1), dash);
    }
  }

  @override
  bool shouldRepaint(_PaperPainter old) => old.grain != grain;
}

// ----------------------------------------------------------------------------------------------------------- footer
class _Footer extends StatelessWidget {
  const _Footer({required this.fixture, required this.state, required this.locked, required this.undone, required this.onUndo, required this.onClear});
  final Fixture fixture;
  final PickState state;
  final bool locked;
  /// The last change was an Undo (say "Undone", not "Saved").
  final bool undone;
  final VoidCallback onUndo, onClear;

  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    final s = state, f = fixture, id = f.id;
    final side = s.side;
    late final Widget status;
    Widget? action;
    late final String key;
    if (locked) {
      key = 'locked';
      status = _status(Icons.lock_rounded, C.muted,
          side == null ? 'Locked · no call made' : 'Locked · ${callLabel(f, side, s.margin)}', C.muted);
    } else if (s.sending) {
      key = 'sending';
      status = _status(null, null, 'Sending…', C.muted);
    } else if (s.pendingSide != null && side == null) {
      key = 'pending';
      status = _status(null, null, 'Waiting for sign-in to save ${f.team(s.pendingSide!)}', C.muted);
    } else if (s.saved && undone) {
      key = 'undone';
      status = _status(Icons.undo_rounded, C.muted, side == null ? 'Undone · no call' : 'Undone · ${callLabel(f, side, s.margin)}', C.muted);
    } else if (s.saved && side != null) {
      key = 'saved';
      status = _SavedTick(text: callLabel(f, side, s.margin));
    } else if (side != null) {
      key = 'picked';
      status = _status(null, null, 'Your call: ${callLabel(f, side, s.margin)}', C.paper);
    } else if (s.saved) {
      key = 'cleared';
      status = _status(Icons.check_rounded, C.muted, 'Pick cleared', C.muted);
    } else {
      key = 'idle';
      status = _status(null, null, 'Tap a team to make your call', C.muted);
    }
    if (!locked && !s.sending) {
      if (s.canUndo) {
        action = _FooterButton(key: const ValueKey('undo'), label: 'Undo', icon: Icons.undo_rounded, onTap: () {
          Haptics.selection();
          onUndo();
          store.picks.undo(id);
        });
      } else if (side != null) {
        action = _FooterButton(key: const ValueKey('clear'), label: 'Clear pick', onTap: () {
          Haptics.selection();
          onClear();
          store.picks.clear(id);
        });
      }
    }
    return Padding(
      padding: const EdgeInsets.only(left: 16, right: 4),
      child: Row(children: [
        Expanded(
          // sequential: the old line is gone before the new one rises (no overlapping words)
          child: SeqSwitcher(child: KeyedSubtree(key: ValueKey(key), child: status)),
        ),
        SeqSwitcher(
          alignment: Alignment.centerRight,
          child: action ?? const SizedBox(key: ValueKey('none'), width: 0, height: 48),
        ),
      ]),
    );
  }

  Widget _status(IconData? icon, Color? iconColor, String text, Color color) => Row(mainAxisSize: MainAxisSize.min, children: [
        if (icon != null) ...[Icon(icon, size: 16, color: iconColor), const SizedBox(width: 6)],
        Flexible(child: Text(text, style: T.bodyS.copyWith(color: color), maxLines: 1, overflow: TextOverflow.ellipsis)),
      ]);
}

class _FooterButton extends StatelessWidget {
  const _FooterButton({super.key, required this.label, required this.onTap, this.icon});
  final String label;
  final IconData? icon;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Pressable(
        onTap: onTap,
        semanticLabel: label,
        excludeSemantics: true,
        child: Container(
          height: 48,
          padding: const EdgeInsets.symmetric(horizontal: 12),
          alignment: Alignment.center,
          child: Row(mainAxisSize: MainAxisSize.min, children: [
            if (icon != null) ...[Icon(icon, size: 18, color: C.indigo), const SizedBox(width: 6)],
            Text(label, style: T.label.copyWith(color: icon != null ? C.indigo : C.muted)),
          ]),
        ),
      );
}

/// "✓ Saved · Falcons by 2": the tick pops in on `pop` when the server confirms.
class _SavedTick extends StatefulWidget {
  const _SavedTick({required this.text});
  final String text;
  @override
  State<_SavedTick> createState() => _SavedTickState();
}

class _SavedTickState extends State<_SavedTick> with SingleTickerProviderStateMixin {
  late final _c = AnimationController.unbounded(vsync: this, value: 0);

  @override
  void initState() {
    super.initState();
    // the footer swap is sequential: the tick pops as the line arrives, not while the old line is still leaving
    Future.delayed(const Duration(milliseconds: 140), () {
      if (mounted) _c.springTo(1, Spring.pop, reduced: Motion.reducedOf(context));
    });
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Row(mainAxisSize: MainAxisSize.min, children: [
        AnimatedBuilder(
          animation: _c,
          builder: (context, child) => Transform.scale(scale: _c.value.clamp(0.0, 1.4), child: child),
          child: Container(
            width: 20,
            height: 20,
            decoration: ShapeDecoration(color: C.indigo, shape: CircleBorder()),
            child: Icon(Icons.check_rounded, size: 14, color: C.ink),
          ),
        ),
        const SizedBox(width: 8),
        Text('Saved', style: T.label.copyWith(color: C.paper)),
        Flexible(
          child: Text(' · ${widget.text}', style: T.bodyS.copyWith(color: C.muted), maxLines: 1, overflow: TextOverflow.ellipsis),
        ),
      ]);
}
