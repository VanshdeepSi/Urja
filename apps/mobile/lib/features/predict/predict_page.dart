// Predict (indigo), APP_DESIGN.md §6.5.
//   1. "Predict" with the gold points Odometer (tap: PointsHistorySheet). Signed out: "Sign in".
//   2. The rules line with "How scoring works" (RulesSheet).
//   3. Just scored: picks scored since the last visit. Each "+N" stamp lands on `pop`, 700 ms apart, and the header
//      counter rolls up as it lands. (Read store.unseenScored first, then store.markPointsSeen.)
//   4. The FaceOffCard pager (viewportFraction .9) for every open fixture, with a segment rail ("2 of 7 called").
//      A card that locks (kick-off, or a 409) plays the shutter, then the pager glides past it and retires it.
//   5. Locked rows, 6. Results rows, 7. The leaderboard row ("You're #14 of 31").
// Signed out everything is browsable; a half tap goes pending and opens the gate. Rose only on live scores.
import 'dart:async';
import 'dart:math' as math;
import 'package:flutter/foundation.dart' show ValueListenable, listEquals;
import 'package:flutter/rendering.dart' show RenderSliver;
import 'package:material_ui/material_ui.dart';
import '../../app/routes.dart';
import '../../core/format.dart';
import '../../core/motion.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../data/auth_gate.dart';
import '../../data/models.dart';
import '../../data/picks.dart';
import '../../data/store.dart';
import '../../ui/buttons.dart';
import '../../ui/empty_state.dart';
import '../../ui/fixture_row.dart';
import '../../ui/odometer.dart';
import '../../ui/pressable.dart';
import '../../ui/section_title.dart';
import '../../ui/skeleton.dart';
import '../../ui/tab_scroll.dart';
import '../../ui/tune_refresh.dart';
import '../home/home_page.dart' show TrimAir;
import 'faceoff_card.dart';
import 'locked_rows.dart';
import 'surfaces.dart';

class PredictPage extends StatefulWidget {
  const PredictPage({super.key});
  @override
  State<PredictPage> createState() => _PredictPageState();
}

class _PredictPageState extends State<PredictPage> with SingleTickerProviderStateMixin {
  late final AppStore store = AppScope.of(context);
  bool _wired = false, _seen = false;

  // pager
  late final PageController _pc = PageController(viewportFraction: .9);
  List<String> _ids = const [];
  final _retired = <String>{};
  /// The pager has landed on the first card without a call (once, when the picks are known).
  bool _pageInit = false, _landScheduled = false;
  /// The user has dragged the pager: never move it for them after that.
  bool _touched = false;
  DateTime? _pagerShownAt;

  // just scored
  final _fresh = <String>[]; // fixture ids, in play order
  /// Unseen ids whose fixture (or pick) hasn't arrived yet: they join [_fresh] once their card can render.
  final _waiting = <String>[];
  /// "Just scored" always sits above the pager. Right after a sign-in from a gated pick on this page it waits until that
  /// pick has settled (saved, its Undo window over, the thumb at rest), so it never shoves the card mid-flow.
  /// Event-driven (no clock polling): the hold re-checks when one of the pager's pick states changes or the thumb has
  /// been off the page for 1.2 s, and gives up after 8 s so a stuck request never hides the result.
  bool _holding = false, _thumbRecent = false;
  Timer? _holdCap, _thumbTimer;
  final _heldOn = <ValueListenable<PickState>>[];
  int _pagePointers = 0;
  final _landed = <String>{};
  final _playing = <String>{};
  final _freshKeys = <String, GlobalKey>{};
  Timer? _stampTimer;
  ScrollController? _scroll;

  // leaderboard summary
  Leaderboard? _board;
  DateTime? _boardAt;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_wired) return;
    _wired = true;
    store.dock.tab.addListener(_onTab);
    store.unseenScored.addListener(_captureUnseen);
    store.session.addListener(_onSession);
    for (final l in _promoters) {
      l.addListener(_promote);
    }
    _sessionToken = store.session.value.token;
    if (store.dock.tab.value == AppTab.predict) WidgetsBinding.instance.addPostFrameCallback((_) => _opened());
  }

  @override
  void dispose() {
    _revealTimer?.cancel();
    _stopHold();
    _thumbTimer?.cancel();
    _glide.dispose();
    store.dock.tab.removeListener(_onTab);
    store.unseenScored.removeListener(_captureUnseen);
    store.session.removeListener(_onSession);
    for (final l in _promoters) {
      l.removeListener(_promote);
    }
    _stampTimer?.cancel();
    _pc.dispose();
    super.dispose();
  }

  bool get _visible => store.dock.tab.value == AppTab.predict;
  List<Listenable> get _promoters => [store.fixtures, store.me, store.publicLoad, store.meLoad];

  void _onTab() {
    if (_visible) {
      _opened();
    } else if (_fresh.isNotEmpty && _fresh.every(_landed.contains)) {
      // seen: next time they sit with the other results
      setState(() {
        _fresh.clear();
        _freshKeys.clear();
        _landed.clear();
        _playing.clear();
      });
    }
  }

  String? _sessionToken;

  /// Only a real change of account resets the page (me refreshes re-set the session with the same token).
  void _onSession() {
    if (!mounted) return;
    final token = store.session.value.token;
    if (token == _sessionToken) return;
    // signed in from a gated pick on this page (not a boot-time or Profile sign-in)
    final signedInHere = _sessionToken == null && token != null && _visible &&
        (AuthGate.hasPending || _ids.any((id) => store.picks.stateOf(id).pendingSide != null));
    _sessionToken = token;
    setState(() {
      _fresh.clear();
      _freshKeys.clear();
      _waiting.clear();
      _landed.clear();
      _playing.clear();
    });
    if (signedInHere) {
      _startHold();
    } else {
      _stopHold();
    }
    unawaited(_loadBoard(force: true));
  }

  Future<void> _opened() async {
    if (!mounted) return;
    if (!_seen) setState(() => _seen = true);
    _captureUnseen();
    _schedule();
    unawaited(_loadBoard());
    await store.refreshMeIfStale();
    _captureUnseen();
  }

  Future<void> _loadBoard({bool force = false}) async {
    final at = _boardAt;
    if (!force && at != null && DateTime.now().difference(at) < const Duration(seconds: 30)) return;
    try {
      // a distinct URL when signed in: the anonymous board is cached for 30 s without `Vary: Authorization`
      final b = await store.api.leaderboard(limit: store.signedIn ? 1 : 2);
      if (!mounted) return;
      setState(() {
        _board = b;
        _boardAt = DateTime.now();
      });
    } catch (_) {/* the row falls back to a plain "Leaderboard" link */}
  }

  /// Predict is open and points arrived: keep the fixtures to stamp, clear the badge, then play the stamps in turn.
  void _captureUnseen() {
    if (!mounted || !_visible) return;
    final ids = store.unseenScored.value;
    if (ids.isEmpty) return;
    final add = [for (final id in ids) if (!_fresh.contains(id) && !_waiting.contains(id)) id];
    store.markPointsSeen();
    if (add.isEmpty) return;
    _waiting.addAll(add);
    _promote();
  }

  /// Moves waiting ids into "Just scored" once their card can actually render (the fixture and the pick are both
  /// here), so a stamp never plays over empty space. Ids that can't render once everything has loaded are dropped.
  void _promote() {
    if (!mounted || _waiting.isEmpty) return;
    if (_holdFresh()) return; // a pick-state change, the thumb lifting or the 8 s cap calls back
    final me = store.me.value;
    final settled = store.publicLoad.value != Load.loading && store.meLoad.value != Load.loading;
    final ready = <String>[], dropped = <String>[];
    for (final id in _waiting) {
      final can = store.fixture(id) != null && me?.predictionFor(id) != null;
      if (can) {
        ready.add(id);
      } else if (settled && (store.fixtures.value.isNotEmpty || store.publicLoad.value == Load.error) && me != null) {
        dropped.add(id);
      }
    }
    if (ready.isEmpty && dropped.isEmpty) return;
    setState(() {
      _waiting.removeWhere((id) => ready.contains(id) || dropped.contains(id));
      _fresh.insertAll(0, ready); // newest on top
    });
    _schedule();
  }

  /// True while a gated pick made just before sign-in is still in motion here (in flight, pending, or undoable) or the
  /// thumb is on the page (or left it under 1.2 s ago).
  bool _holdFresh() {
    if (!_holding) return false;
    final busy = AuthGate.hasPending ||
        _ids.any((id) {
          final s = store.picks.stateOf(id);
          return s.inFlight || s.pendingSide != null || s.canUndo;
        });
    if (busy || _pagePointers > 0 || _thumbRecent) return true;
    _stopHold();
    return false;
  }

  void _startHold() {
    _stopHold();
    _holding = true;
    for (final id in _ids) {
      final l = store.picks.state(id)..addListener(_onHeldPick);
      _heldOn.add(l);
    }
    _holdCap = Timer(const Duration(seconds: 8), () {
      _stopHold();
      _promote();
    });
  }

  void _stopHold() {
    _holding = false;
    _holdCap?.cancel();
    for (final l in _heldOn) {
      l.removeListener(_onHeldPick);
    }
    _heldOn.clear();
  }

  /// Pick states change from taps and replies, never mid-build; still, promote on the next microtask to stay clear of it.
  void _onHeldPick() => scheduleMicrotask(_promote);

  void _schedule() {
    if (!_visible || (_stampTimer?.isActive ?? false)) return;
    final next = _fresh.where((id) => !_playing.contains(id)).firstOrNull;
    if (next == null) return;
    // the first stamp waits for the tab transition and the entrance; the rest follow 700 ms apart
    final first = _playing.isEmpty;
    _stampTimer = Timer(Duration(milliseconds: first ? 650 : 700), () async {
      if (!mounted) return;
      // the stamp lands where it can be seen: glide its card clear of the dock (or the top) first
      if (await _reveal(next)) {
        if (!mounted) return;
        await Future<void>.delayed(const Duration(milliseconds: 80));
        if (!mounted) return;
      }
      setState(() => _playing.add(next));
      _schedule();
    });
  }

  /// Scrolls so the "Just scored" card for [id] sits fully between the top inset and the dock. True if it scrolled.
  Future<bool> _reveal(String id) async {
    final box = _freshKeys[id]?.currentContext?.findRenderObject();
    final sc = _scroll;
    if (box is! RenderBox || !box.attached || sc == null || !sc.hasClients) return false;
    final mq = MediaQuery.of(context);
    final top = box.localToGlobal(Offset.zero).dy;
    final bottom = top + box.size.height;
    final minTop = mq.padding.top + 8;
    final maxBottom = mq.size.height - L.dockTop(mq.padding.bottom) - 16;
    final double delta;
    if (bottom > maxBottom) {
      delta = math.min(bottom - maxBottom, top - minTop);
    } else if (top < minTop) {
      delta = top - minTop;
    } else {
      return false;
    }
    final pos = sc.position;
    final target = (pos.pixels + delta).clamp(pos.minScrollExtent, pos.maxScrollExtent);
    if ((target - pos.pixels).abs() < 1) return false;
    if (Motion.reducedOf(context)) {
      sc.jumpTo(target);
    } else {
      await sc.animateTo(target, duration: Dur.slow, curve: Ease.emphasized);
    }
    return true;
  }

  /// The header shows the total minus the points whose stamps haven't landed yet, so the counter rolls as they land.
  int _shownPoints(Me me) {
    var held = 0;
    for (final id in [..._fresh, ..._waiting]) {
      if (_landed.contains(id)) continue;
      held += me.predictionFor(id)?.earned ?? 0;
    }
    return (me.points - held).clamp(0, 1 << 30);
  }

  // ---------------------------------------------------------------- pager list
  /// Fixtures open for a call right now (local clock; the server decides), not yet retired.
  Set<String> _openNow() {
    final now = store.clock.now();
    return {
      for (final f in store.fixtures.value)
        if (!_retired.contains(f.id) && store.fixture(f.id)!.openAt(now) && !store.picks.stateOf(f.id).locked) f.id,
    };
  }

  /// The pager's list for this build. A build never moves a card that is already in the pager: cards that stopped
  /// being open stay where they are, and newly open ones are appended. [_sweep] then reorders and drops (outside build,
  /// while the pager is idle) together with a page jump that keeps the card under the thumb exactly where it was.
  List<String> _syncIds() {
    final open = _openNow();
    final List<String> list;
    if (_ids.isEmpty) {
      list = _canonical(open, const []);
    } else {
      list = [
        for (final id in _ids)
          if (!_retired.contains(id)) id,
        for (final id in _sorted(open))
          if (!_ids.contains(id)) id,
      ];
    }
    _ids = list;
    if (!listEquals(list, _canonical(open, list))) _scheduleSweep();
    _maybeLand(open);
    return list;
  }

  List<String> _sorted(Iterable<String> ids) =>
      ids.toList()..sort((a, b) => store.fixture(a)!.startsAt.compareTo(store.fixture(b)!.startsAt));

  /// Where the pager should be: the open fixtures soonest first, plus any card that just stopped being open but is on
  /// screen (the current one or a peeking neighbour). Those play their own lock and are retired through [_retire].
  List<String> _canonical(Set<String> open, List<String> shown) {
    final page = pageOf(_pc);
    final keep = <String>{...open};
    if (page != null) {
      for (var i = 0; i < shown.length; i++) {
        final f = store.fixture(shown[i]);
        if ((i - page).abs() < 1.5 && f != null && f.hasTeams) keep.add(shown[i]);
      }
    }
    return _sorted(keep);
  }

  bool _sweepScheduled = false, _sweepPending = false;
  int _pagerPointers = 0;

  void _scheduleSweep() {
    if (_sweepScheduled) return;
    _sweepScheduled = true;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _sweepScheduled = false;
      _sweep();
    });
  }

  /// Applies the canonical order in one frame: the new list plus a jump to wherever the current card now sits, so
  /// cards locking off screen (or a reschedule) never swap the card under the thumb. Waits while the pager is held or
  /// moving (a jump would cancel the gesture).
  void _sweep() {
    if (!mounted) return;
    final scrolling = _pc.hasClients && _pc.positions.length == 1 && _pc.position.isScrollingNotifier.value;
    if (_pagerPointers > 0 || scrolling) {
      _sweepPending = true;
      return;
    }
    _sweepPending = false;
    final shown = _ids;
    final next = _canonical(_openNow(), shown);
    if (listEquals(next, shown)) return;
    final page = pageOf(_pc);
    final cur = page == null || shown.isEmpty ? null : page.round().clamp(0, shown.length - 1);
    int? target;
    if (cur != null) {
      final at = next.indexOf(shown[cur]);
      if (at >= 0) {
        target = at;
      } else {
        // the current card itself went (a fixture vanished): stay on its neighbour
        final before = shown.take(cur).where(next.contains).length;
        target = next.isEmpty ? null : before.clamp(0, next.length - 1);
      }
    }
    setState(() => _ids = next);
    if (target != null && target != cur && _pc.hasClients) _pc.jumpToPage(target);
  }

  void _pagerSettled() {
    if (_sweepPending) _sweep();
  }

  /// Land on the first card without a call, once the picks are known (signed out, or me loaded or failed). Retried on
  /// each build until it happens; never after the user has touched the pager.
  void _maybeLand(Set<String> open) {
    if (_pageInit || _landScheduled || _ids.isEmpty) return;
    final picksKnown = !store.signedIn || store.me.value != null || store.meLoad.value == Load.error;
    if (!picksKnown) return;
    _landScheduled = true;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _landScheduled = false;
      if (!mounted || _pageInit) return;
      if (_touched) {
        _pageInit = true;
        return;
      }
      if (!_pc.hasClients) return; // the pager isn't built yet: the next build retries
      _pageInit = true;
      final i = _ids.indexWhere((id) => open.contains(id) && !store.picks.hasPick(id));
      if (i <= 0 || i == _page()) return;
      // already on screen for a while (a slow me): glide there; otherwise jump before anyone notices
      final shown = _pagerShownAt;
      if (shown != null && DateTime.now().difference(shown) > const Duration(milliseconds: 300) && !Motion.reducedOf(context)) {
        _pc.animateToPage(i, duration: Dur.slower, curve: Ease.emphasized);
      } else {
        _pc.jumpToPage(i);
      }
    });
  }

  int _page() => (pageOf(_pc) ?? _pc.initialPage.toDouble()).round();

  /// A card finished its lock: glide to the neighbour, then drop it without a visual jump.
  Future<void> _retire(String id) async {
    if (!mounted) return;
    final i = _ids.indexOf(id);
    if (i < 0) return;
    var cur = _page();
    if (i == cur && _ids.length > 1 && _pc.hasClients) {
      final target = i + 1 < _ids.length ? i + 1 : i - 1;
      await _pc.animateToPage(target, duration: Motion.reducedOf(context) ? Dur.reducedFade : Dur.slower, curve: Ease.emphasized);
      if (!mounted) return;
      cur = target;
    }
    setState(() => _retired.add(id));
    // items after the removed card shift left by one: shift the scroll with them in the same frame
    if (i < cur && _pc.hasClients) _pc.jumpToPage(cur - 1);
  }

  void _pageLift() {
    _pagePointers = math.max(0, _pagePointers - 1);
    if (!_holding) return;
    _thumbRecent = true;
    _thumbTimer?.cancel();
    _thumbTimer = Timer(const Duration(milliseconds: 1200), () {
      _thumbRecent = false;
      _promote();
    });
  }

  Future<void> _refresh() async {
    await Future.wait([store.refreshAll(), _loadBoard(force: true)]);
  }

  // ---------------------------------------------------------------- build
  @override
  Widget build(BuildContext context) {
    final top = MediaQuery.paddingOf(context).top;
    return Listener(
      onPointerDown: (_) {
        _pagePointers++;
        if (_glide.isAnimating) _glide.stop();
      },
      onPointerUp: (_) => _pageLift(),
      onPointerCancel: (_) => _pageLift(),
      child: TabScroll(
      tab: AppTab.predict,
      builder: (context, controller) {
        _scroll = controller;
        return TuneRefresh(
        onRefresh: _refresh,
        child: ListenableBuilder(
          listenable: Listenable.merge([store.fixtures, store.me, store.session, store.publicLoad, store.meLoad]),
          builder: (context, _) {
            final me = store.me.value;
            final ids = _syncIds();
            final loading = store.publicLoad.value == Load.loading && store.fixtures.value.isEmpty;
            final failed = store.publicLoad.value == Load.error && store.fixtures.value.isEmpty;
            final preds = me?.predictions ?? const <Prediction>[];
            final locked = _lockedPreds(preds, ids);
            final results = _resultPreds(preds);
            var section = 0;
            Widget enter(Widget child) => Entrance(group: 'predict', index: section++, play: _seen, child: child);
            _schedulePagerFit();
            return NotificationListener<ScrollMetricsNotification>(
              // content above the pager changed height ("Just scored" growing in, a text-size change): refit the card
              onNotification: (n) {
                if (n.depth == 0) _schedulePagerFit();
                return false;
              },
              child: CustomScrollView(
              controller: controller,
              physics: const AlwaysScrollableScrollPhysics(),
              slivers: [
                SliverToBoxAdapter(key: const ValueKey('header'), child: enter(_header(top, me))),
                SliverToBoxAdapter(key: const ValueKey('rules'), child: enter(_rules())),
                SliverToBoxAdapter(key: const ValueKey('fresh'), child: _freshSection(me)),
                if (loading)
                  const SliverToBoxAdapter(key: ValueKey('skeleton'), child: _CardSkeleton())
                else if (failed)
                  SliverToBoxAdapter(key: const ValueKey('error'), child: InlineError(message: "Couldn't load the open matches", onRetry: () => store.refreshAll()))
                else if (ids.isEmpty)
                  SliverToBoxAdapter(key: const ValueKey('empty'), child: enter(_empty()))
                else ...[
                  SliverToBoxAdapter(key: const ValueKey('pager'), child: enter(_pager(ids))),
                  SliverToBoxAdapter(key: const ValueKey('rail'), child: _Rail(controller: _pc, ids: ids)),
                ],
                // Rhythm (as on Home): 12 from a title's line to its content and 32 + the title's own air between
                // sections, measured from what shows: the 72 px rows' own 12 px of air is trimmed.
                if (locked.isNotEmpty) ...[
                  const SliverToBoxAdapter(key: ValueKey('locked-gap'), child: SizedBox(height: _sectionGap)),
                  SliverToBoxAdapter(key: const ValueKey('locked-title'), child: SectionTitle('Locked', padding: _titlePad, trailing: Text('${locked.length}', style: T.label.copyWith(color: C.muted)))),
                  SliverToBoxAdapter(
                    key: const ValueKey('locked'),
                    child: TrimAir(top: _rowAir, bottom: _rowAir, child: Column(children: [for (final p in locked) LockedRow(key: ValueKey('locked-${p.fixtureId}'), prediction: p)])),
                  ),
                ],
                if (results.isNotEmpty) ...[
                  const SliverToBoxAdapter(key: ValueKey('results-gap'), child: SizedBox(height: _sectionGap)),
                  SliverToBoxAdapter(key: const ValueKey('results-title'), child: SectionTitle('Results', padding: _titlePad, trailing: _record(results))),
                  SliverToBoxAdapter(
                    key: const ValueKey('results'),
                    child: TrimAir(top: _rowAir, bottom: _rowAir, child: Column(children: [for (final p in results) ResultRow(key: ValueKey('result-${p.fixtureId}'), prediction: p)])),
                  ),
                ],
                const SliverToBoxAdapter(key: ValueKey('board-gap'), child: SizedBox(height: Sp.section)),
                SliverToBoxAdapter(key: const ValueKey('board'), child: _leaderRow(me)),
                const TabBottomSpace(key: ValueKey('bottom')),
              ],
            ),
            );
          },
        ),
      );
      },
    ),
    );
  }

  /// A section title with no padding of its own below: its 48 px box already leaves ~13 under the 22 px line.
  static const _titlePad = EdgeInsets.fromLTRB(Sp.gutter, 0, 4, 0);
  /// The air a 72 px row keeps above its title and below its meta line.
  static const double _rowAir = 12;
  /// Between sections: 32 from the last visible line to the next title's caps (the title carries ~14 of it).
  static const double _sectionGap = Sp.section - 14;

  /// "Just scored": only the cards that can render (fixture and pick both here). It grows in on `emphasized` rather
  /// than shoving what's below it in one frame.
  Widget _freshSection(Me? me) {
    final cards = [
      if (me != null)
        for (final id in _fresh)
          if (store.fixture(id) != null)
            if (me.predictionFor(id) case final p?)
              Padding(
                padding: const EdgeInsets.fromLTRB(Sp.gutter, 0, Sp.gutter, 8),
                child: JustScoredCard(
                  key: _freshKeys.putIfAbsent(id, () => GlobalKey(debugLabel: 'fresh-$id')),
                  prediction: p,
                  play: _playing.contains(id),
                  onLanded: () {
                    if (mounted) setState(() => _landed.add(id));
                  },
                ),
              ),
    ];
    return AnimatedSize(
      duration: Motion.reducedOf(context) ? Dur.reducedFade : Dur.slow,
      curve: Ease.emphasized,
      alignment: Alignment.topCenter,
      child: cards.isEmpty
          ? const SizedBox(width: double.infinity)
          : Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Column(children: [
                SectionTitle(cards.length == 1 ? 'Just scored' : 'Just scored · ${cards.length}', padding: _titlePad),
                ...cards,
              ]),
            ),
    );
  }

  List<Prediction> _lockedPreds(List<Prediction> preds, List<String> openIds) {
    final now = store.clock.now();
    final out = <Prediction>[];
    for (final p in preds) {
      if (p.outcome != Outcome.pending || openIds.contains(p.fixtureId)) continue;
      final f = store.fixture(p.fixtureId);
      if (f == null || f.isCancelled) continue;
      if (f.openAt(now) && !p.locked && !store.picks.stateOf(f.id).locked) continue;
      out.add(p);
    }
    // live first, then by kick-off
    out.sort((a, b) {
      final fa = store.fixture(a.fixtureId)!, fb = store.fixture(b.fixtureId)!;
      if (fa.isLive != fb.isLive) return fa.isLive ? -1 : 1;
      return fa.startsAt.compareTo(fb.startsAt);
    });
    return out;
  }

  List<Prediction> _resultPreds(List<Prediction> preds) {
    final out = [
      for (final p in preds)
        if (!_fresh.contains(p.fixtureId) && !_waiting.contains(p.fixtureId))
          if (store.fixture(p.fixtureId) case final f?)
            if (p.outcome != Outcome.pending || f.isCancelled) p,
    ];
    out.sort((a, b) => (b.scoredAt ?? store.fixture(b.fixtureId)!.startsAt).compareTo(a.scoredAt ?? store.fixture(a.fixtureId)!.startsAt));
    return out;
  }

  /// "2 of 3 right" beside the Results title.
  Widget _record(List<Prediction> results) {
    final scored = [...results, for (final id in _fresh) ?store.me.value?.predictionFor(id)].where((p) => p.outcome != Outcome.pending).toList();
    if (scored.isEmpty) return const SizedBox.shrink();
    final right = scored.where((p) => p.outcome == Outcome.won).length;
    return Text('$right of ${scored.length} right', style: T.bodyS.copyWith(color: C.muted));
  }

  Widget _header(double top, Me? me) {
    final signedIn = store.signedIn;
    return Padding(
      padding: EdgeInsets.fromLTRB(Sp.gutter, top + 12, 8, 4),
      child: Row(crossAxisAlignment: CrossAxisAlignment.center, children: [
        Expanded(child: Semantics(header: true, child: FixedText('Predict', style: T.displayXL))),
        if (signedIn && me != null)
          Pressable(
            onTap: Routes.openPointsHistory,
            semanticLabel: 'Your points: ${me.points}. Open points history',
            excludeSemantics: true,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 4, 4, 4),
              child: Row(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.center, children: [
                Odometer(_shownPoints(me), style: T.scoreM.copyWith(color: C.gold)),
                const SizedBox(width: 6),
                Padding(padding: const EdgeInsets.only(top: 6), child: Text('pts', style: T.label.copyWith(color: C.gold))),
                const SizedBox(width: 2),
                Icon(Icons.chevron_right_rounded, size: 22, color: C.muted),
              ]),
            ),
          )
        else if (signedIn)
          const SkeletonBlock(width: 72, height: 28)
        else
          Pressable(
            onTap: () => Routes.openSignIn(reason: 'Sign in to keep your calls and points'),
            semanticLabel: 'Sign in',
            excludeSemantics: true,
            child: Container(
              height: 48,
              padding: const EdgeInsets.symmetric(horizontal: 12),
              alignment: Alignment.center,
              child: Text('Sign in', style: T.label.copyWith(color: C.indigo, fontSize: 15)),
            ),
          ),
      ]),
    );
  }

  Widget _rules() => Padding(
        padding: const EdgeInsets.fromLTRB(Sp.gutter - 4, 0, Sp.gutter, 12),
        child: Pressable(
          onTap: Routes.openRules,
          scale: .99,
          semanticLabel: 'Winner 10 points, exact margin 15 more, picks lock at kick-off. How scoring works',
          excludeSemantics: true,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 4),
            child: Text.rich(
              TextSpan(children: [
                TextSpan(text: 'Winner +10 · Exact margin +15 · Picks lock at kick-off.  ', style: T.bodyS.copyWith(color: C.muted)),
                TextSpan(text: 'How scoring works', style: T.bodyS.copyWith(color: C.indigo)),
                WidgetSpan(
                  alignment: PlaceholderAlignment.middle,
                  child: Icon(Icons.chevron_right_rounded, size: 18, color: C.indigo),
                ),
              ]),
            ),
          ),
        ),
      );

  final _pagerKey = GlobalKey(debugLabel: 'pager');

  /// The pager's height: the full card when it fits between where the pager rests (scrolled to the top) and the dock,
  /// with the rail under it; otherwise as short as the card goes ([FaceOffCard.minHeight]), so the teams are on screen
  /// at rest and the reveal glide brings up the rest after a tap.
  double _pagerH = FaceOffCard.maxHeight;
  bool _fitScheduled = false;
  /// The rail under the pager: 14 above its line of text, and 8 of air above the dock.
  static const double _railRoom = 14 + 20 + 8;

  void _schedulePagerFit() {
    if (_fitScheduled) return;
    _fitScheduled = true;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _fitScheduled = false;
      _fitPager();
    });
  }

  void _fitPager() {
    if (!mounted) return;
    // layout terms only (no transforms, no scroll offset): the extent of everything above the pager's sliver
    final sliver = _pagerKey.currentContext?.findAncestorRenderObjectOfType<RenderSliver>();
    if (sliver == null || !sliver.attached) return;
    final mq = MediaQuery.of(context);
    final room = mq.size.height - L.dockTop(mq.padding.bottom) - _railRoom - sliver.constraints.precedingScrollExtent;
    final h = room.clamp(FaceOffCard.minHeight, FaceOffCard.maxHeight).roundToDouble();
    if (h != _pagerH) setState(() => _pagerH = h);
  }
  Offset? _downAt;
  /// The reveal waits for a pause in tapping: a scroll animation ignores pointers, so it must never run between a
  /// team tap and the margin tap that quickly follows it.
  Timer? _revealTimer;
  /// The reveal glide: driven by jumpTo from this controller rather than animateTo, so the content never stops taking
  /// taps while it moves, and any touch stops it dead (the chip under the finger stays where it was aimed).
  late final AnimationController _glide = AnimationController(vsync: this, duration: Dur.slow)..addListener(_onGlide);
  double _glideFrom = 0, _glideTo = 0;

  void _onGlide() {
    final sc = _scroll;
    if (sc == null || !sc.hasClients) return;
    final t = Ease.emphasized.transform(_glide.value);
    sc.jumpTo(_glideFrom + (_glideTo - _glideFrom) * t);
  }

  /// After a tap on a card (a half or a margin), glide the page so the whole card, footer included ("Saved", "Undo"),
  /// sits clear of the dock: the confirmation never lands under it.
  Future<void> _revealPager() async {
    if (!mounted) return;
    final box = _pagerKey.currentContext?.findRenderObject();
    final sc = _scroll;
    if (box is! RenderBox || !box.attached || sc == null || !sc.hasClients) return;
    final mq = MediaQuery.of(context);
    final top = box.localToGlobal(Offset.zero).dy;
    final bottom = top + box.size.height;
    final maxBottom = mq.size.height - L.dockTop(mq.padding.bottom) - 8;
    if (bottom <= maxBottom) return;
    final delta = math.min(bottom - maxBottom, top - (mq.padding.top + 8));
    if (delta <= 1) return;
    final pos = sc.position;
    final target = (pos.pixels + delta).clamp(pos.minScrollExtent, pos.maxScrollExtent);
    if (Motion.reducedOf(context)) {
      sc.jumpTo(target);
    } else {
      _glideFrom = pos.pixels;
      _glideTo = target;
      _glide.forward(from: 0);
    }
  }

  Widget _pager(List<String> ids) {
    _pagerShownAt ??= DateTime.now();
    return Listener(
      onPointerDown: (e) {
        _pagerPointers++;
        _downAt = e.position;
        _revealTimer?.cancel();
      },
      onPointerUp: (e) {
        _pagerPointers = math.max(0, _pagerPointers - 1);
        _pagerSettled();
        final d = _downAt;
        _downAt = null;
        if (d != null && (e.position - d).distance < 12) {
          _revealTimer?.cancel();
          _revealTimer = Timer(const Duration(milliseconds: 750), _revealPager);
        }
      },
      onPointerCancel: (_) {
        _pagerPointers = math.max(0, _pagerPointers - 1);
        _downAt = null;
        _pagerSettled();
      },
      child: _pagerBox(ids),
    );
  }

  Widget _pagerBox(List<String> ids) {
    return SizedBox(
      key: _pagerKey,
      height: _pagerH,
      child: NotificationListener<ScrollNotification>(
        onNotification: (n) {
          if (n.depth != 0) return false;
          if (n is ScrollStartNotification && n.dragDetails != null) _touched = true;
          // a swipe can carry a card past its neighbours: re-check what is on screen once it rests
          if (n is ScrollEndNotification) WidgetsBinding.instance.addPostFrameCallback((_) => mounted ? _sweep() : null);
          return false;
        },
        child: PageView.builder(
        controller: _pc,
        itemCount: ids.length,
        padEnds: true,
        findChildIndexCallback: (key) {
          final i = ids.indexOf((key as ValueKey<String>).value);
          return i < 0 ? null : i;
        },
        itemBuilder: (context, i) {
          final id = ids[i];
          return Padding(
            key: ValueKey(id),
            padding: const EdgeInsets.symmetric(horizontal: 4.5),
            child: _Parallax(
              controller: _pc,
              index: i,
              child: FaceOffCard(fixtureId: id, semanticIndex: i + 1, semanticCount: ids.length, onLocked: _retire),
            ),
          );
        },
      ),
      ),
    );
  }

  Widget _empty() {
    final now = store.clock.now();
    final published = store.fixtures.value.isNotEmpty;
    final next = store.fixtures.value.where((f) {
      final m = store.fixture(f.id)!;
      return m.isScheduled && m.startsAt.isAfter(now);
    }).firstOrNull;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      _EmptyFaceOff(
        title: published ? 'Nothing to call right now' : 'No matches to call yet',
        message: published
            ? 'No match is open for picks at the moment. Picks open before a match and lock at kick-off.'
            : 'Picks open here as soon as the URJA 2027 schedule is published, and lock at kick-off.',
      ),
      if (next != null) ...[
        const SizedBox(height: _sectionGap),
        const SectionTitle('Next up', padding: _titlePad),
        TrimAir(top: _rowAir, bottom: _rowAir, child: FixtureRow(next.id, showDay: true)),
      ],
    ]);
  }

  Widget _leaderRow(Me? me) {
    final b = _board;
    final signedIn = store.signedIn;
    final String title, sub;
    if (signedIn && b?.myRank != null) {
      title = "You're #${b!.myRank} of ${b.total}";
      final leader = b.entries.firstOrNull;
      sub = leader == null || leader.isMe ? 'You lead the board' : 'Top: ${leader.displayName} · ${Fmt.pts(leader.points)}';
    } else if (signedIn) {
      title = 'Leaderboard';
      sub = 'Calls that come good put you on it';
    } else {
      title = 'Leaderboard';
      sub = b == null || b.total == 0 ? 'See who is calling it best' : '${b.total} fans on the board · sign in to join';
    }
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: Sp.gutter),
      child: Pressable(
        onTap: Routes.openLeaderboard,
        scale: .98,
        semanticLabel: '$title. $sub',
        excludeSemantics: true,
        child: Container(
          height: 72,
          padding: const EdgeInsets.only(left: 16, right: 8),
          decoration: ShapeDecoration(color: C.ink2, shape: R.cardShape),
          child: Row(children: [
            Container(
              width: 40,
              height: 40,
              decoration: ShapeDecoration(color: C.indigo.withValues(alpha: .14), shape: const CircleBorder()),
              child: Icon(Icons.emoji_events_rounded, size: 22, color: C.indigo),
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.start, children: [
                FixedText(title, style: T.displayS, maxLines: 1),
                const SizedBox(height: 2),
                Text(sub, style: T.bodyS.copyWith(color: C.muted), maxLines: 1, overflow: TextOverflow.ellipsis),
              ]),
            ),
            Icon(Icons.chevron_right_rounded, size: 24, color: C.muted),
          ]),
        ),
      ),
    );
  }
}

/// The pager's page, or null before layout (and while a remount briefly attaches two positions).
double? pageOf(PageController c) {
  if (c.positions.length != 1) return null;
  final p = c.positions.first;
  if (!p.hasContentDimensions || !p.hasPixels) return null;
  return c.page;
}

/// Cards ease back a touch as they leave the centre (scale .96, dimmed), so the pager reads as a deck.
class _Parallax extends StatelessWidget {
  const _Parallax({required this.controller, required this.index, required this.child});
  final PageController controller;
  final int index;
  final Widget child;
  @override
  Widget build(BuildContext context) {
    if (Motion.of(context).reduced) return child;
    return AnimatedBuilder(
      animation: controller,
      child: child,
      builder: (context, child) {
        final page = pageOf(controller);
        final d = page == null ? (index == 0 ? 0.0 : 1.0) : (page - index).abs().clamp(0.0, 1.0);
        return Transform.scale(
          scale: 1 - .04 * d,
          child: Opacity(opacity: 1 - .35 * d, child: child),
        );
      },
    );
  }
}

/// The segment rail under the pager: one 3 px segment per card. Indigo means called (the same indigo that floods a
/// picked half); the card on screen is the wider segment. "2 of 7 called" counts the indigo ones.
class _Rail extends StatelessWidget {
  const _Rail({required this.controller, required this.ids});
  final PageController controller;
  final List<String> ids;

  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    return Padding(
      padding: const EdgeInsets.fromLTRB(Sp.gutter + 4, 14, Sp.gutter + 4, 0),
      child: ListenableBuilder(
        listenable: Listenable.merge([controller, for (final id in ids) store.picks.state(id)]),
        builder: (context, _) {
          final page = pageOf(controller) ?? 0.0;
          final called = ids.where((id) => store.picks.stateOf(id).desired != null).length;
          final n = ids.length;
          final seg = n > 12 ? 8.0 : 14.0;
          return Semantics(
            label: 'Card ${page.round() + 1} of $n. $called of $n called',
            excludeSemantics: true,
            child: Row(children: [
              for (var i = 0; i < n; i++) ...[
                if (i > 0) const SizedBox(width: 4),
                _Segment(width: seg, active: (1 - (page - i).abs()).clamp(0.0, 1.0), called: store.picks.stateOf(ids[i]).desired != null),
              ],
              const Spacer(),
              if (called == 0)
                Text('$n open', style: T.bodyS.copyWith(color: C.muted))
              else
                Text.rich(TextSpan(children: [
                  TextSpan(text: '$called', style: T.bodyS.copyWith(color: C.indigo)),
                  TextSpan(text: ' of $n called', style: T.bodyS.copyWith(color: C.muted)),
                ])),
            ]),
          );
        },
      ),
    );
  }
}

class _Segment extends StatelessWidget {
  const _Segment({required this.width, required this.active, required this.called});
  final double width, active;
  final bool called;
  @override
  Widget build(BuildContext context) {
    // colour says called (indigo) or not (paper, brighter under the thumb); width and height say where you are
    final color = called ? C.indigo : Color.lerp(C.paper.withValues(alpha: .22), C.paper.withValues(alpha: .8), active)!;
    return Container(
      width: width + 12 * active,
      height: 3 + active,
      decoration: ShapeDecoration(color: color, shape: const StadiumBorder()),
    );
  }
}

/// Nothing is open for picks: an unprinted face-off (the bare card, its halfway line and "vs") with the reason and the
/// way to the rules. No photo: Live's empty state has one, and this is a card waiting for two names.
class _EmptyFaceOff extends StatelessWidget {
  const _EmptyFaceOff({required this.title, required this.message});
  final String title, message;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(horizontal: Sp.gutter),
        child: ClipRSuperellipse(
          borderRadius: BorderRadius.circular(R.card),
          child: ColoredBox(
            color: C.ink2,
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              SizedBox(
                height: 132,
                child: ExcludeSemantics(
                  child: Stack(fit: StackFit.expand, children: [
                    CustomPaint(painter: SurfacePainter(Surface.plain)),
                    CustomPaint(painter: HalfwayPainter(Surface.plain)),
                    // where the two names will be: blank lines on each half
                    Row(children: [
                      for (var i = 0; i < 2; i++)
                        Expanded(
                          child: Center(
                            child: Container(
                              width: 76,
                              height: 12,
                              margin: EdgeInsets.only(left: i == 0 ? 0 : 24, right: i == 0 ? 24 : 0),
                              decoration: ShapeDecoration(color: C.paper.withValues(alpha: .1), shape: const StadiumBorder()),
                            ),
                          ),
                        ),
                    ]),
                    Center(
                      child: Container(
                        width: 44,
                        height: 44,
                        alignment: Alignment.center,
                        decoration: ShapeDecoration(color: C.ink, shape: CircleBorder()),
                        child: Padding(
                          padding: const EdgeInsets.only(bottom: 3),
                          child: Text('vs', style: T.serif.copyWith(fontSize: 20, color: C.muted), textScaler: TextScaler.noScaling),
                        ),
                      ),
                    ),
                  ]),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 16),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  FixedText(title, style: T.displayS),
                  const SizedBox(height: 6),
                  Text(message, style: T.body.copyWith(color: C.muted)),
                  const SizedBox(height: 14),
                  UButton.secondary('How scoring works', onPressed: Routes.openRules),
                ]),
              ),
            ]),
          ),
        ),
      );
}

class _CardSkeleton extends StatelessWidget {
  const _CardSkeleton();
  @override
  Widget build(BuildContext context) => const Padding(
        padding: EdgeInsets.fromLTRB(24, 0, 24, 0),
        child: NoSignalSkeleton(
          semanticLabel: 'Loading matches',
          // the card's final shapes: meta, the two halves, the slip and the footer (424 tall)
          child: SizedBox(
            height: 424,
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              SizedBox(height: 14),
              SkeletonBlock(width: 150, height: 14, radius: 4),
              SizedBox(height: 8),
              SkeletonBlock(width: 200, height: 10, radius: 4),
              SizedBox(height: 20),
              SizedBox(
                height: 216,
                child: Row(children: [
                  Expanded(child: SkeletonBlock(height: 216, radius: 16)),
                  SizedBox(width: 4),
                  Expanded(child: SkeletonBlock(height: 216, radius: 16)),
                ]),
              ),
              SizedBox(height: 4),
              SkeletonBlock(height: 100, radius: 16),
              SizedBox(height: 18),
              SkeletonBlock(width: 180, height: 12, radius: 4),
            ]),
          ),
        ),
      );
}
