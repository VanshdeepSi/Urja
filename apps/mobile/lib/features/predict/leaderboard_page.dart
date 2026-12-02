// LeaderboardPage (APP_DESIGN.md §6.5): three views under one segmented control.
// - Fans: people ranked by points earned (redeeming in the shop never costs a place), optionally only my college's fans.
// - Colleges: colleges ranked by the points their fans have earned.
// - Standings: colleges ranked by results between college teams (win 3, draw 1), for all sports or one.
// The Fans view, as before: "Leaderboard" with "Updated 0:12" (the board's fetch age: the words in bodyS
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
import '../../ui/segmented.dart';
import '../../ui/skeleton.dart';
import '../../ui/tune_refresh.dart';

enum _View {
  fans('Fans'),
  colleges('Colleges'),
  standings('Standings');

  const _View(this.label);
  final String label;
}

class LeaderboardPage extends StatefulWidget {
  const LeaderboardPage({super.key, this.initialView});
  /// 'fans' | 'colleges' | 'standings' (QA deep links).
  final String? initialView;
  @override
  State<LeaderboardPage> createState() => _LeaderboardPageState();
}

class _LeaderboardPageState extends State<LeaderboardPage> {
  late final AppStore _store = AppScope.of(context);
  final _scroll = ScrollController();
  final _myKey = GlobalKey();
  late _View _view = _View.values.firstWhere((v) => v.name == widget.initialView, orElse: () => _View.fans);
  Leaderboard? _board;
  CollegeBoard? _colleges;
  Standings? _standings;
  /// Fans view: only my college's fans.
  bool _mineOnly = false;
  /// Standings view: one sport, or all (null).
  String? _sportId;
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
    if (!_store.signedIn) _mineOnly = false;
    unawaited(_load());
  }

  String? get _myCollege => _store.me.value?.user.college;

  Future<void> _load() async {
    final view = _view;
    try {
      switch (view) {
        case _View.fans:
          // Anonymous boards are public, max-age=30 without `Vary: Authorization`: a distinct URL when signed in keeps the
          // browser from answering a signed-in request with a cached anonymous board (no "me").
          final b = await _store.api.leaderboard(limit: _store.signedIn ? 100 : 99, college: _mineOnly ? _myCollege : null);
          if (!mounted || view != _view) return;
          _board = b;
        case _View.colleges:
          final c = await _store.api.collegeBoard();
          if (!mounted || view != _view) return;
          _colleges = c;
        case _View.standings:
          final st = await _store.api.standings(sportId: _sportId);
          if (!mounted || view != _view) return;
          _standings = st;
      }
      setState(() {
        _fetchedAt = DateTime.now();
        _error = null;
        _loading = false;
      });
    } catch (e) {
      if (!mounted || view != _view) return;
      setState(() {
        _error = e;
        _loading = false;
      });
    }
    WidgetsBinding.instance.addPostFrameCallback((_) => _checkPin());
  }

  void _switch(_View v) {
    setState(() {
      _view = v;
      _error = null;
      _loading = switch (v) { _View.fans => _board == null, _View.colleges => _colleges == null, _View.standings => _standings == null };
      _pinned = false;
    });
    unawaited(_load());
  }

  void _reload(VoidCallback change) {
    setState(() {
      change();
      _loading = true;
      _error = null;
    });
    unawaited(_load());
  }

  /// Pins my row while it is off screen (or absent from the list). Fans view only.
  void _checkPin() {
    if (!mounted) return;
    final b = _board;
    var pin = false;
    if (b != null && _view == _View.fans) {
      final box = _myKey.currentContext?.findRenderObject() as RenderBox?;
      if (box == null || !box.attached) {
        pin = true; // not in the list (signed out, not ranked, or past the limit)
      } else {
        final mq = MediaQuery.of(context);
        final top = box.localToGlobal(Offset.zero).dy;
        final visibleTop = mq.padding.top, visibleBottom = mq.size.height - mq.padding.bottom - _pinBase;
        pin = top + box.size.height < visibleTop + 8 || top > visibleBottom;
      }
    }
    if (pin != _pinned) setState(() => _pinned = pin);
  }

  /// The pinned row's solid base (12 below the row, the 64 px row, 12 above it) and the fade above that.
  static const double _pinBase = 12 + 64 + 12, _pinFade = 28;

  Future<void> _signIn() async {
    final ok = await Routes.openSignIn(reason: 'Sign in to join the leaderboard');
    if (ok) await _load();
  }

  String get _subtitle => switch (_view) {
        _View.fans => _board == null
            ? 'Points earned from calls and check-ins'
            : '${_board!.total} ${_board!.total == 1 ? 'fan' : 'fans'}${_mineOnly ? ' from your college' : ' on the board'}',
        _View.colleges => 'Colleges by the points their fans have earned',
        _View.standings => 'College teams by results · win ${_standings?.win ?? 3}, draw ${_standings?.draw ?? 1}',
      };

  List<Widget> _body(BuildContext context) {
    final loadingNothing = _loading && switch (_view) { _View.fans => _board == null, _View.colleges => _colleges == null, _View.standings => _standings == null };
    if (loadingNothing) return [const SliverToBoxAdapter(child: _Skeleton())];
    final empty = switch (_view) { _View.fans => _board == null, _View.colleges => _colleges == null, _View.standings => _standings == null };
    if (_error != null && empty) {
      return [
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.only(top: 8),
            child: InlineError(message: "Couldn't load the ${_view == _View.standings ? 'standings' : 'leaderboard'}", onRetry: () => _reload(() {})),
          ),
        ),
      ];
    }
    switch (_view) {
      case _View.fans:
        final b = _board!;
        if (b.entries.isEmpty) {
          return [
            SliverToBoxAdapter(
              child: EmptyState(
                era: Era.aadi,
                message: _mineOnly ? 'Nobody from your college has points yet. Be the first.' : 'Nobody has points yet. Calls that come good put you on the board.',
                actionLabel: 'Make a call',
                onAction: () => Routes.switchTab(AppTab.predict),
              ),
            ),
          ];
        }
        return [
          SliverList.builder(
            itemCount: b.entries.length,
            itemBuilder: (context, i) {
              final e = b.entries[i];
              final row = _LeaderRow(key: e.isMe ? _myKey : null, entry: e);
              return i < 8 ? Entrance(group: 'leaderboard', index: i, child: row) : row;
            },
          ),
        ];
      case _View.colleges:
        final c = _colleges!;
        if (c.entries.isEmpty) {
          return [const SliverToBoxAdapter(child: EmptyState(era: Era.virasat, message: 'No college is on the board yet. Every fan’s points count for their college.'))];
        }
        return [
          SliverList.builder(
            itemCount: c.entries.length,
            itemBuilder: (context, i) {
              final row = _CollegeRow(entry: c.entries[i]);
              return i < 8 ? Entrance(group: 'colleges', index: i, child: row) : row;
            },
          ),
        ];
      case _View.standings:
        final st = _standings!;
        if (st.entries.isEmpty) {
          return [const SliverToBoxAdapter(child: EmptyState(era: Era.udaan, message: 'No college teams yet. Standings fill in as teams are confirmed and matches finish.'))];
        }
        return [
          SliverList.builder(
            itemCount: st.entries.length,
            itemBuilder: (context, i) {
              final row = _StandingRow(entry: st.entries[i], mine: st.entries[i].college == _myCollege);
              return i < 8 ? Entrance(group: 'standings', index: i, child: row) : row;
            },
          ),
        ];
    }
  }

  @override
  Widget build(BuildContext context) {
    final mq = MediaQuery.of(context);
    final b = _board;
    final signedIn = _store.signedIn;
    final mine = b?.entries.where((e) => e.isMe).firstOrNull;
    final pinOn = _pinned && b != null && _view == _View.fans;
    final sports = [for (final sp in _store.sports.value) if (!sp.isIndividual) sp];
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
              SliverToBoxAdapter(
                child: _Header(
                  subtitle: _subtitle,
                  fetchedAt: _fetchedAt,
                  top: mq.padding.top,
                  control: USegmented<_View>(values: _View.values, value: _view, label: (v) => v.label, onChanged: _switch),
                  filters: switch (_view) {
                    _View.fans when signedIn && _myCollege != null => _Chips(
                        options: const ['Everyone', 'My college'],
                        selected: _mineOnly ? 1 : 0,
                        onSelect: (i) => _reload(() => _mineOnly = i == 1),
                      ),
                    _View.standings when sports.isNotEmpty => _Chips(
                        options: ['All sports', for (final sp in sports) sp.name],
                        selected: _sportId == null ? 0 : 1 + sports.indexWhere((sp) => sp.id == _sportId),
                        onSelect: (i) => _reload(() => _sportId = i == 0 ? null : sports[i - 1].id),
                      ),
                    _ => null,
                  },
                  columns: switch (_view) {
                    _View.fans when (b?.entries.isNotEmpty ?? false) => const _Columns(left: 'Rank', right: ['Points']),
                    _View.colleges when (_colleges?.entries.isNotEmpty ?? false) => const _Columns(left: 'Rank', right: ['Points']),
                    _View.standings when (_standings?.entries.isNotEmpty ?? false) => const _Columns(left: 'College', right: ['P', 'W', 'D', 'L', 'Pts']),
                    _ => null,
                  },
                ),
              ),
              ..._body(context),
              // the last row clears the pinned row's base
              SliverToBoxAdapter(child: SizedBox(height: mq.padding.bottom + _pinBase + 16)),
            ],
          ),
        ),
      ),
      // The pinned row's base: solid ink from the screen bottom to 12 above the row, then a short fade. Rows scroll
      // away under the fade and never show beside or below the pinned row.
      Positioned(
        left: 0,
        right: 0,
        bottom: 0,
        height: mq.padding.bottom + _pinBase + _pinFade,
        child: IgnorePointer(
          child: AnimatedOpacity(
            opacity: pinOn ? 1 : 0,
            duration: Dur.base,
            child: Column(children: [
              SizedBox(
                height: _pinFade,
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [C.ink.withValues(alpha: 0), C.ink]),
                  ),
                  child: const SizedBox.expand(),
                ),
              ),
              Expanded(child: ColoredBox(color: C.ink, child: SizedBox.expand())),
            ]),
          ),
        ),
      ),
      // my row, pinned above the inset while it is off screen
      Positioned(
        left: Sp.gutter,
        right: Sp.gutter,
        bottom: mq.padding.bottom + 12,
        child: IgnorePointer(
          ignoring: !pinOn,
          child: AnimatedSlide(
            offset: pinOn ? Offset.zero : const Offset(0, 1.6),
            duration: Dur.slow,
            curve: Ease.emphasized,
            child: AnimatedOpacity(
              opacity: pinOn ? 1 : 0,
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
  const _Header({required this.subtitle, required this.fetchedAt, required this.top, required this.control, this.filters, this.columns});
  final String subtitle;
  final DateTime? fetchedAt;
  final double top;
  final Widget control;
  final Widget? filters, columns;
  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(8, top + 4, Sp.gutter, 4),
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
              decoration: ShapeDecoration(color: C.ink2, shape: CircleBorder()),
              child: Icon(Icons.arrow_back_rounded, size: 22, color: C.paper),
            ),
          ),
        ),
        const SizedBox(height: 8),
        Padding(
          padding: const EdgeInsets.only(left: 8),
          child: Semantics(header: true, child: FixedText('Leaderboard', style: T.displayXL)),
        ),
        const SizedBox(height: 10),
        Padding(
          padding: const EdgeInsets.only(left: 8),
          child: Row(children: [
            Expanded(child: Text(subtitle, style: T.bodyS.copyWith(color: C.muted), maxLines: 2, overflow: TextOverflow.ellipsis)),
            if (fetchedAt != null) ...[const SizedBox(width: 12), _Updated(at: fetchedAt!)],
          ]),
        ),
        const SizedBox(height: 16),
        Padding(padding: const EdgeInsets.only(left: 8), child: control),
        if (filters != null) ...[const SizedBox(height: 12), filters!],
        if (columns != null) ...[const SizedBox(height: 18), columns!],
      ]),
    );
  }
}

/// The column labels, said once (no "pts" on every row).
class _Columns extends StatelessWidget {
  const _Columns({required this.left, required this.right});
  final String left;
  final List<String> right;
  @override
  Widget build(BuildContext context) => ExcludeSemantics(
        child: Padding(
          padding: const EdgeInsets.only(left: 16, right: 8),
          child: Row(children: [
            Expanded(child: Text(left, style: T.caption.copyWith(color: C.muted))),
            if (right.length == 1)
              Text(right.single, style: T.caption.copyWith(color: C.muted))
            else
              for (final r in right) SizedBox(width: r == 'Pts' ? 40 : 26, child: Text(r, textAlign: TextAlign.right, style: T.caption.copyWith(color: C.muted))),
          ]),
        ),
      );
}

/// A row of filter chips (one selected), scrolling sideways when they run out of room.
class _Chips extends StatelessWidget {
  const _Chips({required this.options, required this.selected, required this.onSelect});
  final List<String> options;
  final int selected;
  final ValueChanged<int> onSelect;
  @override
  Widget build(BuildContext context) {
    final accent = Accent.of(context);
    return SizedBox(
      height: 40,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.only(left: 8),
        itemCount: options.length,
        separatorBuilder: (_, _) => const SizedBox(width: 8),
        itemBuilder: (context, i) {
          final on = i == selected;
          return Pressable(
            onTap: on ? null : () => onSelect(i),
            selected: on,
            semanticLabel: options[i],
            excludeSemantics: true,
            minSize: const Size(44, 40),
            child: AnimatedContainer(
              duration: Dur.base,
              padding: const EdgeInsets.symmetric(horizontal: 14),
              alignment: Alignment.center,
              decoration: ShapeDecoration(color: on ? C.fill(accent) : C.ink2, shape: R.chipShape),
              child: Text(options[i], style: T.label.copyWith(fontSize: 14, color: on ? C.onFill : C.paper)),
            ),
          );
        },
      ),
    );
  }
}

/// Colleges view: rank, the college (two lines when it needs them), its fan count, and its points.
class _CollegeRow extends StatelessWidget {
  const _CollegeRow({required this.entry});
  final CollegeEntry entry;
  static List<Color> get _podium => [C.gold, C.paper, C.clay];
  @override
  Widget build(BuildContext context) {
    final e = entry, top = e.rank <= 3;
    return Semantics(
      label: '${Fmt.ordinal(e.rank)}, ${e.college}${e.isMine ? ', your college' : ''}, ${e.fans} ${e.fans == 1 ? 'fan' : 'fans'}, ${Fmt.pts(e.points)}',
      excludeSemantics: true,
      child: Container(
        constraints: BoxConstraints(minHeight: top ? 84 : 68),
        margin: e.isMine ? const EdgeInsets.symmetric(horizontal: 8, vertical: 2) : EdgeInsets.zero,
        decoration: e.isMine ? ShapeDecoration(color: C.ink3, shape: R.tileShape) : null,
        child: Stack(children: [
          if (e.isMine) Positioned(left: 0, top: 14, bottom: 14, width: 3, child: ColoredBox(color: C.indigo)),
          Padding(
            padding: EdgeInsets.symmetric(horizontal: e.isMine ? 16 : 24, vertical: 12),
            child: Row(children: [
              SizedBox(
                width: top ? 56 : 44,
                child: top
                    ? FixedText('${e.rank}', style: T.scoreL.copyWith(color: _podium[e.rank - 1]))
                    : Text('${e.rank}', style: T.mono.copyWith(color: e.isMine ? C.indigo : C.muted)),
              ),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.center, children: [
                  Text(e.college, style: (top ? T.bodyStrong : T.body).copyWith(height: 1.25), maxLines: 2, overflow: TextOverflow.ellipsis),
                  const SizedBox(height: 2),
                  Text('${e.fans} ${e.fans == 1 ? 'fan' : 'fans'}${e.isMine ? ' · your college' : ''}', style: T.bodyS.copyWith(color: C.muted)),
                ]),
              ),
              const SizedBox(width: 12),
              FixedText('${e.points}', style: (top ? T.scoreM : T.scoreS).copyWith(color: e.isMine ? C.indigo : C.paper)),
            ]),
          ),
        ]),
      ),
    );
  }
}

/// Standings view: rank and college, then played / won / drawn / lost and the points.
class _StandingRow extends StatelessWidget {
  const _StandingRow({required this.entry, required this.mine});
  final CollegeStanding entry;
  final bool mine;
  @override
  Widget build(BuildContext context) {
    final e = entry, lead = e.rank == 1 && e.points > 0;
    Widget n(int v, {bool strong = false}) => SizedBox(
          width: strong ? 40 : 26,
          child: Text('$v', textAlign: TextAlign.right, style: (strong ? T.scoreS : T.mono).copyWith(color: strong ? (mine ? C.indigo : C.paper) : C.muted)),
        );
    return Semantics(
      label: '${Fmt.ordinal(e.rank)}, ${e.college}${mine ? ', your college' : ''}: played ${e.played}, won ${e.won}, drawn ${e.drawn}, lost ${e.lost}, ${e.points} points',
      excludeSemantics: true,
      child: Container(
        constraints: const BoxConstraints(minHeight: 64),
        margin: mine ? const EdgeInsets.symmetric(horizontal: 8, vertical: 2) : EdgeInsets.zero,
        decoration: mine ? ShapeDecoration(color: C.ink3, shape: R.tileShape) : null,
        child: Stack(children: [
          if (mine) Positioned(left: 0, top: 14, bottom: 14, width: 3, child: ColoredBox(color: C.indigo)),
          Padding(
            padding: EdgeInsets.fromLTRB(mine ? 16 : 24, 12, mine ? 16 : 16, 12),
            child: Row(children: [
              SizedBox(width: 32, child: Text('${e.rank}', style: T.mono.copyWith(color: lead ? C.gold : (mine ? C.indigo : C.muted)))),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(e.college, style: (lead ? T.bodyStrong : T.body).copyWith(height: 1.25), maxLines: 2, overflow: TextOverflow.ellipsis),
                  Text('${e.teams} ${e.teams == 1 ? 'team' : 'teams'}', style: T.bodyS.copyWith(color: C.muted)),
                ]),
              ),
              n(e.played), n(e.won), n(e.drawn), n(e.lost), n(e.points, strong: true),
            ]),
          ),
        ]),
      ),
    );
  }
}

/// "Updated 0:12": the words in bodyS muted, only the ticking age in mono (Law 2); past an hour, plain words.
class _Updated extends StatelessWidget {
  _Updated({required this.at});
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
  _LeaderRow({super.key, required this.entry});
  final LeaderEntry entry;

  static List<Color> get _podium => [C.gold, C.paper, C.clay];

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
            // the whole name, on two lines when it needs them (the row grows): a clipped college tells nobody apart
            Text(e.college!, style: T.bodyS.copyWith(color: C.muted, height: 1.25), maxLines: 2, overflow: TextOverflow.ellipsis),
          ],
        ]),
      ),
      const SizedBox(width: 12),
      // the unit is said once, by the header's "Points" column label
      FixedText('${e.points}', style: (top ? T.scoreM : T.scoreS).copyWith(color: e.isMe ? C.indigo : C.paper)),
    ]);
    return Semantics(
      label: '${Fmt.ordinal(e.rank)}, ${e.isMe ? 'you, ' : ''}${e.displayName}${e.college == null ? '' : ', ${e.college}'}, ${Fmt.pts(e.points)}',
      excludeSemantics: true,
      child: Container(
        constraints: BoxConstraints(minHeight: top ? 88 : 64),
        margin: e.isMe ? const EdgeInsets.symmetric(horizontal: 8, vertical: 2) : EdgeInsets.zero,
        decoration: e.isMe ? ShapeDecoration(color: C.ink3, shape: R.tileShape) : null,
        child: Stack(children: [
          if (e.isMe) Positioned(left: 0, top: 14, bottom: 14, width: 3, child: ColoredBox(color: C.indigo)),
          Padding(padding: EdgeInsets.symmetric(horizontal: e.isMe ? 16 : 24, vertical: 10), child: row),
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
      trailing = Icon(Icons.chevron_right_rounded, size: 22, color: C.muted);
      onTap = () => Routes.switchTab(AppTab.predict);
    }
    return Pressable(
      onTap: onTap,
      scale: .98,
      semanticLabel: signedIn && b?.myRank != null ? '${Fmt.ordinal(b!.myRank!)} of ${b.total}, $lead. $sub' : '$lead. $sub',
      excludeSemantics: true,
      child: Container(
        height: 64,
        decoration: ShapeDecoration(color: C.ink3, shape: R.tileShape),
        child: Stack(children: [
          Positioned(left: 0, top: 14, bottom: 14, width: 3, child: ColoredBox(color: C.indigo)),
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
