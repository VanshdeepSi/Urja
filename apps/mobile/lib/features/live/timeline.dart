// MatchTimeline ("Score updates"), APP_DESIGN.md §6.4.4. Rows 56 tall, newest first: a 3 px side-colour bar (home
// clay, away blue, muted for neutral events), the label, the team and delta ("Raiders +2"), the running score (scoreS,
// the scoring side in paper) and the time (mono).
// Data: GET /v1/fixtures/{id}/events on open, then `?after=<newest>` whenever store.live(id) moves (lastEventId or the
// score), re-checked on every poll tick (store.net), with a 2/5/10 s retry after a failed fetch, so one flaky request
// never leaves the timeline behind the score block. New rows slide in (360 ms). The "Acquiring signal" skeleton shows for at most 400 ms, then one quiet
// "Loading score updates…" line until the first load lands; a per-section retry row on error. Cancelled fixtures have no timeline (the caller leaves it out).
import 'dart:async';
import 'package:flutter/foundation.dart' show ValueListenable;
import 'package:material_ui/material_ui.dart';
import '../../core/format.dart';
import '../../core/motion.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../data/models.dart';
import '../../data/store.dart';
import '../../ui/empty_state.dart';
import '../../ui/skeleton.dart';

class MatchTimeline extends StatefulWidget {
  const MatchTimeline({super.key, required this.fixtureId});
  final String fixtureId;
  @override
  State<MatchTimeline> createState() => _MatchTimelineState();
}

class _MatchTimelineState extends State<MatchTimeline> {
  late final AppStore store = AppScope.of(context);
  ValueListenable<FixtureLive>? _live;
  List<ScoreEvent> _events = const [];
  final _fresh = <int>{}; // ids that arrived after the first load (they slide in)
  bool _loading = true, _failed = false, _busy = false, _again = false;

  /// The first load has run past 400 ms: the skeleton gives way to one quiet line (§6.4: "Acquiring signal" ≤ 400 ms).
  bool _slow = false;
  Timer? _slowTimer;

  /// A retry after a failed incremental fetch (2, 5, then every 10 s while mounted, until one succeeds).
  Timer? _retry;
  int _failures = 0;

  /// The live state (lastEventId, scores) the last successful fetch already answered: a poll tick that carries the same
  /// state fetches nothing, even when the events can't explain the score (e.g. a score set without events).
  String? _answered;

  /// The live state the request in flight was sent for: the same state arriving again mid-flight (the poll's net tick
  /// right after its score notification) does not queue a second request.
  String? _asking;
  static String _key(FixtureLive l) => '${l.lastEventId}|${l.homeScore}|${l.awayScore}';
  static const _backoff = [Duration(seconds: 2), Duration(seconds: 5), Duration(seconds: 10)];

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_live == null) {
      _live = store.live(widget.fixtureId)..addListener(_onLive);
      // every poll (even a 304) touches net: compare again, so an event missed by a failed fetch, or one that landed
      // while the first load was in flight, is picked up on the next tick without waiting for another score change
      store.net.addListener(_onLive);
      _load();
    }
  }

  @override
  void dispose() {
    _slowTimer?.cancel();
    _retry?.cancel();
    _live?.removeListener(_onLive);
    store.net.removeListener(_onLive);
    super.dispose();
  }

  int? get _newest => _events.isEmpty ? null : _events.first.id;

  Future<void> _load() async {
    setState(() {
      _loading = _events.isEmpty;
      _failed = false;
      _slow = false;
    });
    _slowTimer?.cancel();
    if (_loading) {
      _slowTimer = Timer(const Duration(milliseconds: 400), () {
        if (mounted && _loading) setState(() => _slow = true);
      });
    }
    try {
      final r = await store.api.events(widget.fixtureId);
      if (!mounted) return;
      setState(() {
        _events = r.events;
        _loading = false;
      });
      // the score may have moved while the first load was in flight
      _onLive();
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _failed = _events.isEmpty;
      });
    } finally {
      _slowTimer?.cancel();
    }
  }

  void _onLive() {
    if (!mounted || _loading || _failed || _retry != null) return;
    final l = _live!.value;
    if (_key(l) == _answered) return;
    final newest = _events.isEmpty ? null : _events.first;
    final moved = (l.lastEventId != null && l.lastEventId != newest?.id) ||
        (l.homeScore != (newest?.homeScore ?? 0) || l.awayScore != (newest?.awayScore ?? 0));
    if (moved) _fetchNew();
  }

  /// Fetches events after the newest one we have (one request at a time; a change mid-flight fetches again after).
  Future<void> _fetchNew() async {
    final asked = _key(_live!.value);
    if (_busy) {
      if (asked != _asking) _again = true;
      return;
    }
    _busy = true;
    _asking = asked;
    _retry?.cancel();
    _retry = null;
    try {
      final r = await store.api.events(widget.fixtureId, after: _newest);
      if (!mounted) return;
      _answered = asked;
      final known = {for (final e in _events) e.id};
      _failures = 0;
      final add = [for (final e in r.events) if (!known.contains(e.id)) e];
      if (add.isNotEmpty) {
        setState(() {
          _fresh.addAll(add.map((e) => e.id));
          _events = [...add, ..._events]..sort((a, b) => b.id.compareTo(a.id));
        });
      }
    } catch (_) {
      // retry on a backoff (a later poll may never notify: the score it carries no longer changes)
      if (mounted) {
        final wait = _backoff[_failures.clamp(0, _backoff.length - 1)];
        _failures++;
        _retry = Timer(wait, () {
          _retry = null;
          if (mounted) unawaited(_fetchNew());
        });
      }
    } finally {
      _busy = false;
      if (_again && mounted) {
        _again = false;
        unawaited(_fetchNew());
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final f = store.fixture(widget.fixtureId);
    final Widget body;
    if (_loading && _slow) {
      body = Padding(
        padding: const EdgeInsets.symmetric(horizontal: Sp.gutter),
        child: Text('Loading score updates…', style: T.body.copyWith(color: C.muted)),
      );
    } else if (_loading) {
      body = const NoSignalSkeleton(
        semanticLabel: 'Acquiring signal',
        child: Padding(
          padding: EdgeInsets.symmetric(horizontal: Sp.gutter),
          child: Column(children: [_SkeletonRow(), _SkeletonRow(), _SkeletonRow()]),
        ),
      );
    } else if (_failed) {
      body = InlineError(message: "Couldn't load score updates", onRetry: _load);
    } else if (_events.isEmpty) {
      final over = f != null && (f.isFinal || f.isCancelled);
      body = Padding(
        padding: const EdgeInsets.symmetric(horizontal: Sp.gutter),
        child: Text(over ? 'No score updates were posted for this match.' : 'Score updates appear here as they happen.',
            style: T.body.copyWith(color: C.muted)),
      );
    } else {
      body = Column(children: [
        for (final e in _events)
          _Entering(
            key: ValueKey(e.id),
            play: _fresh.contains(e.id),
            child: _EventRow(event: e, fixture: f, showScore: f?.hasTeams ?? false),
          ),
      ]);
    }
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Padding(
        padding: const EdgeInsets.fromLTRB(Sp.gutter, 0, Sp.gutter, 4),
        child: SizedBox(
          height: 48,
          child: Row(children: [
            Semantics(header: true, child: const FixedText('Score updates', style: T.displayS)),
            const SizedBox(width: 12),
            Expanded(
              child: AnimatedOpacity(
                opacity: _loading && !_slow ? 1 : 0,
                duration: Dur.base,
                child: Text('Acquiring signal…', textAlign: TextAlign.right, style: T.bodyS.copyWith(color: C.muted), maxLines: 1, overflow: TextOverflow.ellipsis),
              ),
            ),
          ]),
        ),
      ),
      AnimatedSize(duration: Dur.slow, curve: Ease.emphasized, alignment: Alignment.topCenter, child: body),
    ]);
  }
}

class _EventRow extends StatelessWidget {
  const _EventRow({required this.event, required this.fixture, required this.showScore});
  final ScoreEvent event;
  final Fixture? fixture;
  final bool showScore;

  @override
  Widget build(BuildContext context) {
    final e = event;
    final side = e.side;
    final bar = side == null ? C.muted.withValues(alpha: .5) : (side == Side.home ? C.home : C.away);
    final team = side == null ? null : fixture?.team(side);
    final label = (e.label == null || e.label!.trim().isEmpty) ? (side == null ? 'Update' : 'Score update') : e.label!;
    final delta = side == null || e.delta == 0 ? null : Fmt.signed(e.delta);
    final sem = [
      label,
      ?team,
      ?delta,
      if (showScore) '${e.homeScore} to ${e.awayScore}',
      Fmt.time(e.at),
    ].join(', ');
    Color sc(Side s) => side == s ? C.paper : C.muted;
    return Semantics(
      label: sem,
      excludeSemantics: true,
      child: SizedBox(
        height: 56,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: Sp.gutter),
          child: Row(children: [
            Container(width: 3, height: 36, decoration: BoxDecoration(color: bar, borderRadius: BorderRadius.circular(1.5))),
            const SizedBox(width: 14),
            Expanded(
              child: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(label, style: T.body.copyWith(height: 1.25), maxLines: 1, overflow: TextOverflow.ellipsis),
                if (team != null || delta != null)
                  Text.rich(
                    TextSpan(children: [
                      if (team != null) TextSpan(text: team, style: T.bodyS.copyWith(color: C.muted)),
                      if (team != null && delta != null) const TextSpan(text: ' '),
                      if (delta != null) TextSpan(text: delta, style: T.label.copyWith(color: bar, fontSize: 14)),
                    ]),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
              ]),
            ),
            const SizedBox(width: 12),
            Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.end, children: [
              if (showScore)
                Text.rich(
                  TextSpan(children: [
                    TextSpan(text: '${e.homeScore}', style: T.scoreS.copyWith(color: sc(Side.home))),
                    TextSpan(text: '–', style: T.scoreS.copyWith(color: C.muted, fontSize: 14)),
                    TextSpan(text: '${e.awayScore}', style: T.scoreS.copyWith(color: sc(Side.away))),
                  ]),
                  textScaler: TextScaler.noScaling,
                ),
              if (showScore) const SizedBox(height: 4),
              Text(Fmt.time(e.at), style: T.mono.copyWith(color: C.muted)),
            ]),
          ]),
        ),
      ),
    );
  }
}

/// A new timeline row: grows from 0 and slides in from above over 360 ms (reduced motion: a 150 ms fade).
class _Entering extends StatefulWidget {
  const _Entering({super.key, required this.play, required this.child});
  final bool play;
  final Widget child;
  @override
  State<_Entering> createState() => _EnteringState();
}

class _EnteringState extends State<_Entering> with SingleTickerProviderStateMixin {
  late final _c = AnimationController(vsync: this, duration: Dur.slow, value: widget.play ? 0 : 1);

  @override
  void initState() {
    super.initState();
    if (widget.play) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted) return;
        if (Motion.reducedOf(context)) {
          _c.duration = Dur.reducedFade;
        }
        _c.forward();
      });
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (!widget.play) return widget.child;
    final reduced = Motion.of(context).reduced;
    final t = CurvedAnimation(parent: _c, curve: Ease.emphasized);
    if (reduced) return FadeTransition(opacity: _c, child: widget.child);
    return SizeTransition(
      sizeFactor: t,
      alignment: Alignment.topCenter,
      child: FadeTransition(
        opacity: t,
        child: SlideTransition(position: Tween(begin: const Offset(0, -.35), end: Offset.zero).animate(t), child: widget.child),
      ),
    );
  }
}

class _SkeletonRow extends StatelessWidget {
  const _SkeletonRow();
  @override
  Widget build(BuildContext context) => const SizedBox(
        height: 56,
        child: Row(children: [
          SkeletonBlock(width: 3, height: 36, radius: 2),
          SizedBox(width: 14),
          Expanded(child: SkeletonLines(lines: 2, widths: [.5, .32], height: 11, gap: 9)),
          SizedBox(width: 12),
          SkeletonBlock(width: 52, height: 18, radius: 4),
        ]),
      );
}
