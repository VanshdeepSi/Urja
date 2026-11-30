// LeaderboardPage (APP_DESIGN.md §6.5): "Leaderboard" with "Updated 0:12" (the board's fetch age: the words in bodyS
// muted, only the ticking number in mono, as on Live). The top 3 rows are 88 tall with
// the rank in scoreL (gold, paper, clay); the rest are 64: rank (mono), name (body), college (bodyS muted), points
// (scoreS). My row is ink3 with a 3 px indigo bar, and is pinned above the inset while it is off screen. Signed out, the
// pinned row reads "Your name here · Sign in" and opens the gate. Pull to refresh re-tunes the board.
import 'dart:async';
import 'package:material_ui/material_ui.dart';
import '../../app/routes.dart';
import '../../core/format.dart';
import '../../core/motion.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../data/models.dart';
import '../../data/store.dart';
import '../../ui/countdown.dart';
import '../../ui/empty_state.dart';
import '../../ui/pressable.dart';
import '../../ui/skeleton.dart';
import '../../ui/tune_refresh.dart';

class LeaderboardPage extends StatefulWidget {
  const LeaderboardPage({super.key});
  @override
  State<LeaderboardPage> createState() => _LeaderboardPageState();
}

class _LeaderboardPageState extends State<LeaderboardPage> {
  late final AppStore _store = AppScope.of(context);
  final _scroll = ScrollController();
  final _myKey = GlobalKey();
  Leaderboard? _board;
  /// When this client last fetched the board (the "Updated" age): the server's updatedAt is the last award, which reads
  /// stale on a board fetched a second ago.
  DateTime? _fetchedAt;
  Object? _error;
  bool _loading = true, _pinned = false, _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    _token = _store.session.value.token;
    _store.session.addListener(_onSession);
    _scroll.addListener(_checkPin);
    unawaited(_load());
  }

  @override
  void dispose() {
    _store.session.removeListener(_onSession);
    _scroll.dispose();
    super.dispose();
  }

  String? _token;
  void _onSession() {
    final t = _store.session.value.token;
    if (t == _token) return;
    _token = t;
    unawaited(_load());
  }

  Future<void> _load() async {
    try {
      // Anonymous boards are public, max-age=30 without `Vary: Authorization`: a distinct URL when signed in keeps the
      // browser from answering a signed-in request with a cached anonymous board (no "me").
      final b = await _store.api.leaderboard(limit: _store.signedIn ? 100 : 99);
      if (!mounted) return;
      setState(() {
        _board = b;
        _fetchedAt = DateTime.now();
        _error = null;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e;
        _loading = false;
      });
    }
    WidgetsBinding.instance.addPostFrameCallback((_) => _checkPin());
  }

  /// Pins my row while it is off screen (or absent from the list).
  void _checkPin() {
    if (!mounted) return;
    final b = _board;
    var pin = false;
    if (b != null) {
      final box = _myKey.currentContext?.findRenderObject() as RenderBox?;
      if (box == null || !box.attached) {
        pin = true; // not in the list (signed out, not ranked, or past the limit)
      } else {
        final mq = MediaQuery.of(context);
        final top = box.localToGlobal(Offset.zero).dy;
        final visibleTop = mq.padding.top, visibleBottom = mq.size.height - mq.padding.bottom - 80;
        pin = top + box.size.height < visibleTop + 8 || top > visibleBottom;
      }
    }
    if (pin != _pinned) setState(() => _pinned = pin);
  }

  Future<void> _signIn() async {
    final ok = await Routes.openSignIn(reason: 'Sign in to join the leaderboard');
    if (ok) await _load();
  }

  @override
  Widget build(BuildContext context) {
    final mq = MediaQuery.of(context);
    final b = _board;
    final signedIn = _store.signedIn;
    final mine = b?.entries.where((e) => e.isMe).firstOrNull;
    return Stack(children: [
      TuneRefresh(
        onRefresh: _load,
        child: NotificationListener<ScrollMetricsNotification>(
          onNotification: (_) {
            _checkPin();
            return false;
          },
          child: CustomScrollView(
            controller: _scroll,
            physics: const BouncingScrollPhysics(parent: AlwaysScrollableScrollPhysics()),
            slivers: [
              SliverToBoxAdapter(child: _Header(board: b, fetchedAt: _fetchedAt, top: mq.padding.top)),
              if (_loading && b == null)
                const SliverToBoxAdapter(child: _Skeleton())
              else if (_error != null && b == null)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: InlineError(message: "Couldn't load the leaderboard", onRetry: () {
                      setState(() => _loading = true);
                      unawaited(_load());
                    }),
                  ),
                )
              else if (b != null && b.entries.isEmpty)
                SliverToBoxAdapter(
                  child: EmptyState(
                    era: Era.aadi,
                    message: 'Nobody has points yet. Calls that come good put you on the board.',
                    actionLabel: 'Make a call',
                    onAction: () => Routes.switchTab(AppTab.predict),
                  ),
                )
              else if (b != null)
                SliverList.builder(
                  itemCount: b.entries.length,
                  itemBuilder: (context, i) {
                    final e = b.entries[i];
                    final row = _LeaderRow(key: e.isMe ? _myKey : null, entry: e);
                    return i < 8 ? Entrance(group: 'leaderboard', index: i, child: row) : row;
                  },
                ),
              SliverToBoxAdapter(child: SizedBox(height: mq.padding.bottom + 104)),
            ],
          ),
        ),
      ),
      // a scrim so the pinned row sits on ink, not on top of rows
      Positioned(
        left: 0,
        right: 0,
        bottom: 0,
        height: mq.padding.bottom + 104,
        child: IgnorePointer(
          child: AnimatedOpacity(
            opacity: _pinned && b != null ? 1 : 0,
            duration: Dur.base,
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, stops: const [0, .45],
                    colors: [C.ink.withValues(alpha: 0), C.ink.withValues(alpha: .92)]),
              ),
            ),
          ),
        ),
      ),
      // my row, pinned above the inset while it is off screen
      Positioned(
        left: Sp.gutter,
        right: Sp.gutter,
        bottom: mq.padding.bottom + 12,
        child: IgnorePointer(
          ignoring: !_pinned || b == null,
          child: AnimatedSlide(
            offset: _pinned && b != null ? Offset.zero : const Offset(0, 1.6),
            duration: Dur.slow,
            curve: Ease.emphasized,
            child: AnimatedOpacity(
              opacity: _pinned && b != null ? 1 : 0,
              duration: Dur.base,
              child: _PinnedRow(
                board: b,
                mine: mine,
                signedIn: signedIn,
                me: _store.me.value,
                onSignIn: _signIn,
                onJump: () {
                  final ctx = _myKey.currentContext;
                  if (ctx != null) {
                    Scrollable.ensureVisible(ctx, alignment: .5, duration: Dur.slower, curve: Ease.emphasized);
                  } else {
                    Routes.switchTab(AppTab.predict);
                  }
                },
              ),
            ),
          ),
        ),
      ),
    ]);
  }
}

class _Header extends StatelessWidget {
  const _Header({required this.board, required this.fetchedAt, required this.top});
  final Leaderboard? board;
  final DateTime? fetchedAt;
  final double top;
  @override
  Widget build(BuildContext context) {
    final b = board;
    return Padding(
      padding: EdgeInsets.fromLTRB(8, top + 4, Sp.gutter, 12),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Pressable(
          onTap: () => Navigator.of(context).maybePop(),
          semanticLabel: 'Back',
          child: Container(
            width: 48,
            height: 48,
            alignment: Alignment.center,
            child: Container(
              width: 40,
              height: 40,
              decoration: const ShapeDecoration(color: C.ink2, shape: CircleBorder()),
              child: const Icon(Icons.arrow_back_rounded, size: 22, color: C.paper),
            ),
          ),
        ),
        const SizedBox(height: 8),
        Padding(
          padding: const EdgeInsets.only(left: 8),
          child: Semantics(header: true, child: const FixedText('Leaderboard', style: T.displayXL)),
        ),
        const SizedBox(height: 10),
        Padding(
          padding: const EdgeInsets.only(left: 8),
          child: Row(children: [
            Expanded(
              child: Text(b == null ? 'Points from calls and check-ins' : '${b.total} ${b.total == 1 ? 'fan' : 'fans'} on the board',
                  style: T.bodyS.copyWith(color: C.muted), maxLines: 1, overflow: TextOverflow.ellipsis),
            ),
            if (b != null && fetchedAt != null) _Updated(at: fetchedAt!),
          ]),
        ),
      ]),
    );
  }
}

/// "Updated 0:12": the words in bodyS muted, only the ticking age in mono (Law 2); past an hour, plain words.
class _Updated extends StatelessWidget {
  const _Updated({required this.at});
  final DateTime at;
  @override
  Widget build(BuildContext context) => EverySecond(builder: (context, _) {
        final age = DateTime.now().difference(at);
        final sem = 'Updated ${Fmt.ago(age)}';
        return Semantics(
          label: sem,
          excludeSemantics: true,
          child: age.inHours >= 1
              ? Text(sem, style: T.bodyS.copyWith(color: C.muted), maxLines: 1)
              : Text.rich(
                  TextSpan(children: [
                    TextSpan(text: 'Updated ', style: T.bodyS.copyWith(color: C.muted)),
                    TextSpan(text: Fmt.clock(age), style: T.mono.copyWith(color: C.muted)),
                  ]),
                  maxLines: 1,
                ),
        );
      });
}

class _LeaderRow extends StatelessWidget {
  const _LeaderRow({super.key, required this.entry});
  final LeaderEntry entry;

  static const _podium = [C.gold, C.paper, C.clay];

  @override
  Widget build(BuildContext context) {
    final e = entry;
    final top = e.rank <= 3;
    final name = e.isMe ? '${e.displayName} (you)' : e.displayName;
    final row = Row(children: [
      SizedBox(
        width: top ? 56 : 44,
        child: top
            ? FixedText('${e.rank}', style: T.scoreL.copyWith(color: _podium[e.rank - 1]))
            : Text('${e.rank}', style: T.mono.copyWith(color: e.isMe ? C.indigo : C.muted)),
      ),
      Expanded(
        child: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.start, children: [
          top
              ? FixedText(name, style: T.displayS, maxLines: 1, overflow: TextOverflow.ellipsis)
              : Text(name, style: e.isMe ? T.bodyStrong : T.body, maxLines: 1, overflow: TextOverflow.ellipsis),
          if (e.college != null) ...[
            const SizedBox(height: 2),
            Text(e.college!, style: T.bodyS.copyWith(color: C.muted), maxLines: 1, overflow: TextOverflow.ellipsis),
          ],
        ]),
      ),
      const SizedBox(width: 12),
      Row(crossAxisAlignment: CrossAxisAlignment.baseline, textBaseline: TextBaseline.alphabetic, mainAxisSize: MainAxisSize.min, children: [
        FixedText('${e.points}', style: (top ? T.scoreM : T.scoreS).copyWith(color: e.isMe ? C.indigo : C.paper)),
        const SizedBox(width: 4),
        Text('pts', style: T.caption.copyWith(color: C.muted)),
      ]),
    ]);
    return Semantics(
      label: '${Fmt.ordinal(e.rank)}, ${e.isMe ? 'you, ' : ''}${e.displayName}${e.college == null ? '' : ', ${e.college}'}, ${Fmt.pts(e.points)}',
      excludeSemantics: true,
      child: Container(
        height: top ? 88 : 64,
        margin: e.isMe ? const EdgeInsets.symmetric(horizontal: 8, vertical: 2) : EdgeInsets.zero,
        decoration: e.isMe ? const ShapeDecoration(color: C.ink3, shape: R.tileShape) : null,
        child: Stack(children: [
          if (e.isMe) const Positioned(left: 0, top: 14, bottom: 14, width: 3, child: ColoredBox(color: C.indigo)),
          Padding(padding: EdgeInsets.symmetric(horizontal: e.isMe ? 16 : 24), child: row),
        ]),
      ),
    );
  }
}

class _PinnedRow extends StatelessWidget {
  const _PinnedRow({required this.board, required this.mine, required this.signedIn, required this.me, required this.onSignIn, required this.onJump});
  final Leaderboard? board;
  final LeaderEntry? mine;
  final bool signedIn;
  final Me? me;
  final VoidCallback onSignIn, onJump;

  @override
  Widget build(BuildContext context) {
    final b = board;
    final String lead, sub;
    final Widget trailing;
    final VoidCallback onTap;
    if (!signedIn) {
      lead = 'Your name here';
      sub = 'Sign in to make calls and climb';
      trailing = Text('Sign in', style: T.label.copyWith(color: C.indigo));
      onTap = onSignIn;
    } else if (b?.myRank != null) {
      final name = mine?.displayName ?? me?.user.displayName ?? 'You';
      lead = '$name (you)';
      // the rank sits in the column on the left; the second line says what it takes to climb
      final rank = b!.myRank!, pts = b.myPoints ?? mine?.points ?? 0;
      final above = b.entries.where((e) => e.rank < rank).fold<LeaderEntry?>(null, (a, e) => a == null || e.rank > a.rank ? e : a);
      if (rank == 1) {
        sub = b.total > 1 ? 'Top of the board · ${b.total} fans' : 'Top of the board';
      } else if (above != null && above.points > pts) {
        sub = '${Fmt.pts(above.points - pts)} to climb a place';
      } else {
        sub = '${mine?.college ?? 'On the board'} · ${b.total} fans';
      }
      trailing = Row(crossAxisAlignment: CrossAxisAlignment.baseline, textBaseline: TextBaseline.alphabetic, mainAxisSize: MainAxisSize.min, children: [
        FixedText('${b.myPoints ?? mine?.points ?? 0}', style: T.scoreS.copyWith(color: C.indigo)),
        const SizedBox(width: 4),
        Text('pts', style: T.caption.copyWith(color: C.muted)),
      ]);
      onTap = onJump;
    } else {
      lead = '${me?.user.displayName ?? 'You'} (you)';
      sub = 'Not on the board yet · make a call';
      trailing = const Icon(Icons.chevron_right_rounded, size: 22, color: C.muted);
      onTap = () => Routes.switchTab(AppTab.predict);
    }
    return Pressable(
      onTap: onTap,
      scale: .98,
      semanticLabel: signedIn && b?.myRank != null ? '${Fmt.ordinal(b!.myRank!)} of ${b.total}, $lead. $sub' : '$lead. $sub',
      excludeSemantics: true,
      child: Container(
        height: 64,
        decoration: const ShapeDecoration(color: C.ink3, shape: R.tileShape),
        child: Stack(children: [
          const Positioned(left: 0, top: 14, bottom: 14, width: 3, child: ColoredBox(color: C.indigo)),
          Padding(
            padding: const EdgeInsets.only(left: 16, right: 16),
            child: Row(children: [
              SizedBox(
                width: 44,
                child: Text(b?.myRank == null || !signedIn ? '–' : '${b!.myRank}', style: T.mono.copyWith(color: C.indigo)),
              ),
              Expanded(
                child: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(lead, style: T.bodyStrong.copyWith(color: signedIn ? C.paper : C.muted), maxLines: 1, overflow: TextOverflow.ellipsis),
                  Text(sub, style: T.bodyS.copyWith(color: C.muted), maxLines: 1, overflow: TextOverflow.ellipsis),
                ]),
              ),
              trailing,
            ]),
          ),
        ]),
      ),
    );
  }
}

class _Skeleton extends StatelessWidget {
  const _Skeleton();
  @override
  Widget build(BuildContext context) => NoSignalSkeleton(
        semanticLabel: 'Loading the leaderboard',
        child: Column(children: [
          for (var i = 0; i < 9; i++)
            SizedBox(
              height: i < 3 ? 88 : 64,
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 24),
                child: Row(children: [
                  SkeletonBlock(width: i < 3 ? 28 : 20, height: i < 3 ? 32 : 14, radius: 4),
                  const SizedBox(width: 24),
                  const Expanded(child: SkeletonLines(lines: 2, widths: [.55, .8])),
                  const SizedBox(width: 24),
                  const SkeletonBlock(width: 44, height: 20, radius: 4),
                ]),
              ),
            ),
        ]),
      );
}
