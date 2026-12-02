// MatchPage(fixtureId, {channel}), APP_DESIGN.md §6.4. Pushed dismissible (drag down at offset 0, or Back).
//   1. Frame (0–266): the graded `-lg` photo (Hero `fx-photo-<id>`) with a slow parallax; Back (8, 51) and Follow
//      (top-right) on ink circles, then a collapsing top bar that fades to ink with "Raiders 21–18 Bulls" once the
//      score has scrolled away. "Watch stream" in the centre when the fixture has a stream (external app).
//   2. Channel bar, with two or more live fixtures: a horizontal PageView (8 px axis lock). A swipe or "Next" (which
//      wraps, and cuts like a real channel change) plays the 180 ms static flash with a 4% roll and a selection click.
//   3. Score block: the names (displayM, side-colour keys) over the score (scoreXL, Hero `fx-score-<id>`, rolling
//      digits); the status line (Live · 32′ / Starts 18:30 · in 1:52:10 / Starts soon / Awaiting kick-off / Final /
//      Cancelled) and "Sport · stage · venue". No teams: the stage in displayL, no score.
//   4. Timeline (MatchTimeline). 5. Call bar (predictable fixtures): PickPanel(compact: true), pinned above the inset.
import 'dart:async';
import 'dart:math' as math;
import 'package:flutter/foundation.dart' show ValueListenable;
import 'package:flutter/gestures.dart' show DeviceGestureSettings;
import 'package:flutter/semantics.dart' show CustomSemanticsAction;
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../app/routes.dart';
import '../../core/format.dart';
import '../../core/haptics.dart';
import '../../core/motion.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../data/cache.dart';
import '../../data/models.dart';
import '../../data/store.dart';
import '../../ui/buttons.dart';
import '../../ui/countdown.dart';
import '../../ui/pressable.dart';
import '../../ui/scorebug.dart';
import '../../ui/skeleton.dart';
import '../../ui/sport_photo.dart';
import '../../ui/static_flash.dart';
import '../../ui/toast.dart';
import '../predict/pick_panel.dart';
import 'channel_bar.dart';
import 'live_card.dart';
import 'timeline.dart';

class MatchPage extends StatefulWidget {
  const MatchPage({super.key, required this.fixtureId, this.channel});
  final String fixtureId;
  /// Live fixture ids for the channel pager (two or more).
  final List<String>? channel;
  @override
  State<MatchPage> createState() => _MatchPageState();
}

class _MatchPageState extends State<MatchPage> {
  late final AppStore store = AppScope.of(context);
  late final List<String> _ids = (widget.channel != null && widget.channel!.length > 1 && widget.channel!.contains(widget.fixtureId))
      ? List.unmodifiable(widget.channel!)
      : [widget.fixtureId];
  late int _index = _ids.indexOf(widget.fixtureId);
  late final PageController _pages = PageController(initialPage: _index);
  final _flash = StaticFlashController();
  // StaticFlash wraps its child in a FractionalTranslation only while it rolls; a GlobalKey lets the pager move
  // into and out of that wrapper without losing its page
  final _pagerKey = GlobalKey(debugLabel: 'match-pager');
  final _hint = ValueNotifier<bool>(false);
  bool _init = false;
  bool _cutting = false;

  bool get _pager => _ids.length > 1;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_init) return;
    _init = true;
    _hint.value = !(store.cache.getBool(PrefKeys.channelHintSeen) ?? false);
    if (_pager) _precacheAround(_index);
  }

  @override
  void dispose() {
    _pages.dispose();
    _hint.dispose();
    super.dispose();
  }

  void _precacheAround(int i) {
    for (final j in [i - 1, i + 1]) {
      final f = store.fixture(_ids[j % _ids.length]);
      if (f != null) Photos.precacheHeader(context, f.sportId);
    }
  }

  void _seenHint() {
    if (!_hint.value) return;
    _hint.value = false;
    store.cache.setBool(PrefKeys.channelHintSeen, true);
  }

  void _onPage(int i) {
    setState(() => _index = i);
    _seenHint();
    _precacheAround(i);
    if (!_cutting) {
      _flash.flash(roll: true);
      Haptics.selection();
    }
  }

  /// "Next" (wraps) and the semantics actions: a cut under static, like a real channel change.
  void _step(int by) {
    if (!_pager || _cutting) return;
    final to = (_index + by) % _ids.length;
    if (Motion.reducedOf(context)) {
      Haptics.selection();
      _cutting = true;
      _pages.jumpToPage(to);
      _cutting = false;
      return;
    }
    _cutting = true;
    _flash.flash(roll: true);
    Haptics.selection();
    // cut while the static is up
    Future.delayed(const Duration(milliseconds: 70), () {
      if (mounted && _pages.hasClients) _pages.jumpToPage(to);
      _cutting = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    final mq = MediaQuery.of(context);
    final page = DragDismiss(
      builder: (context, controller) => StaticFlash(
        controller: _flash,
        child: _pager
            ? PageView.builder(
                key: _pagerKey,
                controller: _pages,
                itemCount: _ids.length,
                onPageChanged: _onPage,
                itemBuilder: (context, i) {
                  final next = store.fixture(_ids[(i + 1) % _ids.length]);
                  return _MatchView(
                    key: ValueKey(_ids[i]),
                    fixtureId: _ids[i],
                    controller: controller,
                    channel: ChannelBar(index: i, count: _ids.length, onNext: () => _step(1), showHint: _hint, nextLabel: next?.title),
                  );
                },
              )
            : _MatchView(fixtureId: widget.fixtureId, controller: controller),
      ),
    );
    return MediaQuery(
      // axis lock after 8 px: the pager and the vertical scroll both decide at 8
      data: mq.copyWith(gestureSettings: const DeviceGestureSettings(touchSlop: 8)),
      child: Semantics(
        customSemanticsActions: _pager
            ? {
                const CustomSemanticsAction(label: 'Next match'): () => _step(1),
                const CustomSemanticsAction(label: 'Previous match'): () => _step(-1),
              }
            : null,
        child: page,
      ),
    );
  }
}

/// One fixture's page (a channel, when paged).
class _MatchView extends StatefulWidget {
  const _MatchView({super.key, required this.fixtureId, required this.controller, this.channel});
  final String fixtureId;
  final ScrollController controller;
  final Widget? channel;
  @override
  State<_MatchView> createState() => _MatchViewState();
}

class _MatchViewState extends State<_MatchView> {
  final _offset = ValueNotifier<double>(0);

  @override
  void dispose() {
    _offset.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    final mq = MediaQuery.of(context);
    return ListenableBuilder(
      listenable: Listenable.merge([store.fixtures, store.live(widget.fixtureId)]),
      builder: (context, _) {
        final f = store.fixture(widget.fixtureId);
        if (f == null) {
          return _Missing(loading: store.publicLoad.value == Load.loading, top: mq.padding.top);
        }
        final callBar = f.predictable && f.hasTeams && !f.isCancelled;
        final bottomPad = callBar ? 88 + mq.padding.bottom + 32 : mq.padding.bottom + 40;
        final channelH = widget.channel == null ? 0.0 : 48.0;
        return Stack(children: [
          NotificationListener<ScrollNotification>(
            onNotification: (n) {
              if (n.depth == 0 && n.metrics.axis == Axis.vertical) _offset.value = n.metrics.pixels;
              return false;
            },
            child: CustomScrollView(
              controller: widget.controller,
              slivers: [
                SliverToBoxAdapter(child: _Frame(fixture: f, offset: _offset)),
                if (widget.channel != null) SliverToBoxAdapter(child: widget.channel),
                SliverToBoxAdapter(child: _ScoreBlock(fixture: f)),
                if (f.isScheduled)
                  SliverToBoxAdapter(child: Padding(padding: const EdgeInsets.only(top: 28), child: _BeforeStart(fixture: f)))
                else if (!f.isCancelled)
                  SliverToBoxAdapter(
                    child: Padding(padding: const EdgeInsets.only(top: 24), child: MatchTimeline(key: ValueKey('tl-${f.id}'), fixtureId: f.id)),
                  ),
                SliverToBoxAdapter(child: SizedBox(height: bottomPad)),
              ],
            ),
          ),
          Positioned(left: 0, right: 0, top: 0, child: _TopBar(fixture: f, offset: _offset, blockTop: _Frame.height + channelH)),
          if (callBar) Positioned(left: 0, right: 0, bottom: 0, child: _CallBar(fixtureId: f.id)),
        ]);
      },
    );
  }
}

// ---------------------------------------------------------------- frame
class _Frame extends StatelessWidget {
  const _Frame({required this.fixture, required this.offset});
  final Fixture fixture;
  final ValueListenable<double> offset;
  static const height = 266.0;

  @override
  Widget build(BuildContext context) {
    final f = fixture;
    final stream = f.streamUrl;
    return SizedBox(
      height: height,
      child: Stack(fit: StackFit.expand, children: [
        ClipRect(
          child: ValueListenableBuilder<double>(
            valueListenable: offset,
            builder: (context, o, child) => Transform.translate(offset: Offset(0, math.max(0, o) * .45), child: child),
            child: Hero(
              tag: 'fx-photo-${f.id}',
              flightShuttleBuilder: livePhotoShuttle,
              child: LivePhoto(sportId: f.sportId, kind: SportPhotoKind.header),
            ),
          ),
        ),
        // the top of the photo darkens a little so Back and Follow always read
        const Positioned(
          left: 0,
          right: 0,
          top: 0,
          height: 120,
          child: IgnorePointer(
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0x800E0C0B), Color(0x000E0C0B)]),
              ),
            ),
          ),
        ),
        if (f.isLive) Positioned(left: 0, right: 0, bottom: 0, height: 3, child: ColoredBox(color: C.rose)),
        if (stream != null && stream.isNotEmpty)
          Center(
            child: Padding(
              padding: EdgeInsets.only(top: MediaQuery.paddingOf(context).top * .6),
              child: _StreamButton(url: stream),
            ),
          ),
      ]),
    );
  }
}

class _StreamButton extends StatelessWidget {
  const _StreamButton({required this.url});
  final String url;

  Future<void> _open() async {
    final uri = Uri.tryParse(url);
    var ok = false;
    if (uri != null && (uri.scheme == 'https' || uri.scheme == 'http')) {
      try {
        ok = await launchUrl(uri, mode: LaunchMode.externalApplication);
      } catch (_) {
        ok = false;
      }
    }
    if (!ok) Toast.show("Couldn't open the stream.", icon: Icons.error_outline_rounded, iconColor: C.clay);
  }

  @override
  Widget build(BuildContext context) => Pressable(
        onTap: _open,
        haptic: PressHaptic.light,
        semanticLabel: 'Watch stream',
        semanticHint: 'Opens in another app',
        excludeSemantics: true,
        child: Container(
          height: 48,
          padding: const EdgeInsets.only(left: 14, right: 20),
          decoration: ShapeDecoration(color: C.paper, shape: R.stadium),
          child: Row(mainAxisSize: MainAxisSize.min, children: [
            Icon(Icons.play_arrow_rounded, size: 24, color: C.ink),
            const SizedBox(width: 6),
            Text('Watch stream', style: T.label.copyWith(color: C.ink, fontSize: 15)),
          ]),
        ),
      );
}

// ---------------------------------------------------------------- top bar
class _TopBar extends StatelessWidget {
  const _TopBar({required this.fixture, required this.offset, required this.blockTop});
  final Fixture fixture;
  final ValueListenable<double> offset;

  /// Where the score block starts in the scroll content (frame + channel bar).
  final double blockTop;

  @override
  Widget build(BuildContext context) {
    final top = MediaQuery.paddingOf(context).top;
    final barH = top + 56;
    final f = fixture;
    final canFollow = f.hasTeams && (f.isLive || f.isScheduled);
    // The bar is fully opaque ink by the time the photo's bottom edge passes under it, so nothing ever ghosts through.
    // The compact title then rises in step with the score block going under: it starts as the names (or the stage)
    // reach the bar and is complete as the big score's middle passes, so one title is always readable.
    final solidAt = _Frame.height - barH;
    // from the names (or stage) reaching the bar to the big score's upper half under it
    final scored = f.hasTeams && (f.isLive || f.isFinal);
    final titleFrom = blockTop + 20 - barH;
    final titleTo = blockTop + (scored ? 130 : 80) - barH;
    return ValueListenableBuilder<double>(
      valueListenable: offset,
      builder: (context, o, _) {
        final bg = ((o - (solidAt - 56)) / 56).clamp(0.0, 1.0);
        final title = Curves.easeOut.transform(((o - titleFrom) / (titleTo - titleFrom)).clamp(0.0, 1.0));
        return Container(
          height: barH,
          color: C.ink.withValues(alpha: bg),
          padding: EdgeInsets.only(top: top + 4, left: 8, right: 8),
          alignment: Alignment.topCenter,
          child: SizedBox(
            height: 48,
            child: Row(children: [
              _Circle(
                semanticLabel: 'Back',
                onTap: () => Navigator.of(context).maybePop(),
                solid: bg,
                child: Icon(Icons.arrow_back_rounded, size: 22, color: C.paper),
              ),
              Expanded(
                child: IgnorePointer(
                  child: Opacity(
                    opacity: title,
                    child: Transform.translate(offset: Offset(0, (1 - title) * 8), child: Center(child: _CompactTitle(fixture: f))),
                  ),
                ),
              ),
              if (canFollow) _FollowButton(fixture: f, solid: bg) else const SizedBox(width: 48),
            ]),
          ),
        );
      },
    );
  }
}

class _CompactTitle extends StatelessWidget {
  const _CompactTitle({required this.fixture});
  final Fixture fixture;
  @override
  Widget build(BuildContext context) {
    final f = fixture;
    if (!f.hasTeams || !(f.isLive || f.isFinal)) {
      return FixedText(f.title, style: T.title, maxLines: 1, overflow: TextOverflow.ellipsis);
    }
    final score = LiveScore(fixtureId: f.id, style: T.scoreS, gap: 4, dimLoser: true);
    return LayoutBuilder(builder: (context, box) {
      // names that would be cut to "Host…" are left out: the score alone (home left, away right) reads better
      final l = AppScope.of(context).live(f.id).value;
      final scoreW = '${l.homeScore}${l.awayScore}'.length * 15.0 + 24;
      final side = (box.maxWidth - scoreW - 20) / 2;
      final fits = wrappedLines(f.home!, T.title, side) == 1 && wrappedLines(f.away!, T.title, side) == 1;
      if (!fits) return Center(child: score);
      return Row(mainAxisSize: MainAxisSize.min, children: [
        Flexible(child: FixedText(f.home!, style: T.title, maxLines: 1, overflow: TextOverflow.ellipsis)),
        const SizedBox(width: 10),
        score,
        const SizedBox(width: 10),
        Flexible(child: FixedText(f.away!, style: T.title, maxLines: 1, overflow: TextOverflow.ellipsis)),
      ]);
    });
  }
}

/// A 48 target with a 40 ink circle at 60% (fading to clear once the bar behind it turns solid).
class _Circle extends StatelessWidget {
  const _Circle({required this.child, required this.onTap, required this.semanticLabel, this.solid = 0});
  final Widget child;
  final VoidCallback onTap;
  final String semanticLabel;
  final double solid;
  @override
  Widget build(BuildContext context) => Pressable(
        onTap: onTap,
        semanticLabel: semanticLabel,
        excludeSemantics: true,
        child: SizedBox.square(
          dimension: 48,
          child: Center(
            child: Container(
              width: 40,
              height: 40,
              decoration: BoxDecoration(shape: BoxShape.circle, color: C.ink.withValues(alpha: .6 * (1 - solid))),
              alignment: Alignment.center,
              child: child,
            ),
          ),
        ),
      );
}

class _FollowButton extends StatelessWidget {
  const _FollowButton({required this.fixture, this.solid = 0});
  final Fixture fixture;
  final double solid;

  void _toggle(BuildContext context, AppStore store) {
    final f = fixture;
    final following = store.isFollowed(f.id);
    if (!following && f.isLive) {
      // one live match in the dock at a time: following this one replaces another live follow
      for (final id in [...store.followed.value]) {
        if (id != f.id && (store.fixture(id)?.isLive ?? false)) store.toggleFollow(id);
      }
    }
    store.toggleFollow(f.id);
    Haptics.selection();
    if (!following) {
      Toast.show(
        f.isLive ? 'Following ${f.title}. The score sits in your dock.' : 'Following ${f.title}. Its score shows in your dock once it starts.',
        icon: Icons.notifications_active_rounded,
        iconColor: Accent.maybeOf(context) ?? C.blue,
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    final accent = Accent.of(context);
    return ValueListenableBuilder<Set<String>>(
      valueListenable: store.followed,
      builder: (context, set, _) {
        final on = set.contains(fixture.id);
        return Pressable(
          onTap: () => _toggle(context, store),
          selected: on,
          semanticLabel: on ? 'Following ${fixture.title}' : 'Follow ${fixture.title}',
          semanticHint: on ? 'Double tap to stop following' : 'Shows the score in your dock',
          excludeSemantics: true,
          child: SizedBox(
            height: 48,
            child: Center(
              child: AnimatedContainer(
                duration: Dur.base,
                curve: Ease.emphasized,
                height: 40,
                padding: const EdgeInsets.only(left: 12, right: 16),
                decoration: ShapeDecoration(
                  color: on ? accent : Color.lerp(C.ink.withValues(alpha: .6), C.ink3, solid),
                  shape: R.stadium,
                ),
                child: Row(mainAxisSize: MainAxisSize.min, children: [
                  AnimatedSwitcher(
                    duration: Dur.base,
                    transitionBuilder: (child, a) => ScaleTransition(scale: a, child: FadeTransition(opacity: a, child: child)),
                    child: Icon(on ? Icons.notifications_active_rounded : Icons.notifications_none_rounded,
                        key: ValueKey(on), size: 20, color: on ? C.onAccent : C.paper),
                  ),
                  const SizedBox(width: 6),
                  Text(on ? 'Following' : 'Follow', style: T.label.copyWith(color: on ? C.onAccent : C.paper, fontSize: 14)),
                ]),
              ),
            ),
          ),
        );
      },
    );
  }
}

// ---------------------------------------------------------------- score block
class _ScoreBlock extends StatelessWidget {
  const _ScoreBlock({required this.fixture});
  final Fixture fixture;

  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    final f = fixture;
    final sport = store.sport(f.sportId);
    final cancelled = f.isCancelled;
    final meta = [if (sport != null) sport.name, if (f.hasTeams) f.stage, f.venue].join(' · ');
    final Widget main;
    if (!f.hasTeams) {
      main = FixedText(f.stage, style: T.displayL.copyWith(color: cancelled ? C.muted : C.paper), textAlign: TextAlign.center, maxLines: 3);
    } else {
      final scored = f.isLive || f.isFinal;
      main = Column(children: [
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Expanded(child: _TeamName(name: f.home!, college: f.college(Side.home), side: Side.home, muted: cancelled)),
          SizedBox(
            width: 56,
            child: scored
                ? null
                : Padding(
                    padding: const EdgeInsets.only(top: 14),
                    child: Text('vs', textAlign: TextAlign.center, style: T.serif.copyWith(color: C.muted, fontSize: 24), textScaler: TextScaler.noScaling),
                  ),
          ),
          Expanded(child: _TeamName(name: f.away!, college: f.college(Side.away), side: Side.away, muted: cancelled)),
        ]),
        if (scored) ...[
          const SizedBox(height: 6),
          Hero(
            tag: 'fx-score-${f.id}',
            flightShuttleBuilder: scoreHeroShuttle,
            child: Material(type: MaterialType.transparency, child: _BigScore(fixtureId: f.id)),
          ),
        ],
      ]);
    }
    final scoreboard = f.hasTeams && (f.isLive || f.isFinal);
    final details = Text(meta, textAlign: TextAlign.center, style: T.bodyS.copyWith(color: C.muted), maxLines: 2, overflow: TextOverflow.ellipsis);
    final content = Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (scoreboard) ...[details, const SizedBox(height: 12)],
      main,
      const SizedBox(height: 16),
      Center(child: _StatusLine(fixture: f)),
      // before the start the details card below says where and what: no second copy here
      if (!scoreboard && !f.isScheduled) ...[const SizedBox(height: 6), details],
    ]);
    return Semantics(
      container: true,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(Sp.gutter, 12, Sp.gutter, 0),
        child: scoreboard
            ? DecoratedBox(
                decoration: BoxDecoration(
                  color: C.ink2,
                  border: Border(
                    top: BorderSide(color: f.isLive ? C.rose : C.gold, width: 3),
                    bottom: BorderSide(color: C.line, width: 3),
                    left: BorderSide(color: C.line),
                    right: BorderSide(color: C.line),
                  ),
                ),
                child: Padding(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 14), child: content),
              )
            : content,
      ),
    );
  }
}

/// Home score – away score in scoreXL, each centred under its team (scaled down to fit three-digit scores).
class _BigScore extends StatelessWidget {
  const _BigScore({required this.fixtureId});
  final String fixtureId;
  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    return ValueListenableBuilder<FixtureLive>(
      valueListenable: store.live(fixtureId),
      builder: (context, l, _) {
        Color? c(Side s) => l.status == FxStatus.finished && l.homeScore != l.awayScore && l.score(s) < l.score(s.other) ? C.muted : null;
        return Semantics(
          label: '${l.homeScore} to ${l.awayScore}',
          excludeSemantics: true,
          child: SizedBox(
            height: 80,
            child: Row(children: [
              Expanded(child: Padding(padding: const EdgeInsets.only(left: 12), child: Center(child: FittedBox(fit: BoxFit.scaleDown, child: SideScore(fixtureId: fixtureId, side: Side.home, style: T.scoreXL, color: c(Side.home)))))),
              SizedBox(
                width: 56,
                child: Text('–', textAlign: TextAlign.center, style: T.scoreL.copyWith(color: C.faint), textScaler: TextScaler.noScaling),
              ),
              Expanded(child: Padding(padding: const EdgeInsets.only(right: 12), child: Center(child: FittedBox(fit: BoxFit.scaleDown, child: SideScore(fixtureId: fixtureId, side: Side.away, style: T.scoreXL, color: c(Side.away)))))),
            ]),
          ),
        );
      },
    );
  }
}

/// A team name in displayM under a 16×3 key in the side colour (the timeline's bars use the same colours). It never
/// breaks inside a word: the size steps 28 → 18 until the name fits two lines, then 20 → 16 allowing three, and only
/// then ellipsizes.
class _TeamName extends StatelessWidget {
  const _TeamName({required this.name, this.college, required this.side, this.muted = false});
  final String name;
  /// The team's college, under the name, when the side is a college team.
  final String? college;
  final Side side;
  final bool muted;

  @override
  Widget build(BuildContext context) => LayoutBuilder(builder: (context, box) {
        final base = T.displayM.copyWith(color: muted ? C.muted : C.paper);
        final w = box.maxWidth - 6; // sub-pixel slack
        var style = base.copyWith(fontSize: 16);
        var lines = 3; // nothing fits cleanly: 16 px over three lines, then the ellipsis
        for (final (size, max) in const [(28.0, 2), (26.0, 2), (24.0, 2), (22.0, 2), (20.0, 2), (18.0, 2), (18.0, 3), (16.0, 3)]) {
          final s = base.copyWith(fontSize: size);
          if (wrappedLines(name, s, w) <= max) {
            style = s;
            lines = max;
            break;
          }
        }
        return Column(children: [
          Container(
            width: 16,
            height: 3,
            decoration: BoxDecoration(color: muted ? C.faint : (side == Side.home ? C.home : C.away), borderRadius: BorderRadius.circular(1.5)),
          ),
          const SizedBox(height: 10),
          SizedBox(
            height: 56,
            child: Center(
              child: FixedText(name, style: style, textAlign: TextAlign.center, maxLines: lines, overflow: TextOverflow.ellipsis),
            ),
          ),
          if (college != null && college != name) ...[
            const SizedBox(height: 4),
            Text(college!, textAlign: TextAlign.center, style: T.bodyS.copyWith(color: C.muted, height: 1.25), maxLines: 2, overflow: TextOverflow.ellipsis),
          ],
        ]);
      });
}

class _StatusLine extends StatelessWidget {
  const _StatusLine({required this.fixture});
  final Fixture fixture;

  @override
  Widget build(BuildContext context) {
    final f = fixture;
    final store = AppScope.of(context);
    if (f.isLive) {
      return ValueListenableBuilder<NetState>(
        valueListenable: store.net,
        builder: (context, net, _) {
          if (!net.online || net.fromCache) {
            return Text(
              net.online ? 'Cached · Last known score' : 'Offline · Last known score',
              textAlign: TextAlign.center,
              style: T.label.copyWith(color: C.gold, fontSize: 15),
            );
          }
          return EverySecond(builder: (context, now) {
            final m = Fmt.elapsedMinutes(f.startsAt, now);
            return Semantics(
              label: 'Live, $m minutes',
              excludeSemantics: true,
              child: Text.rich(TextSpan(children: [
                TextSpan(text: 'Live · ', style: T.label.copyWith(color: C.rose, fontSize: 15)),
                minuteSpan(m, T.mono.copyWith(color: C.rose, fontSize: 14)),
              ])),
            );
          });
        },
      );
    }
    if (f.isCancelled) return Text('Cancelled', style: T.label.copyWith(color: C.muted, fontSize: 15));
    if (f.isFinal) {
      return Text('Final · ${Fmt.dayTime(f.startsAt, store.clock.now())}', style: T.label.copyWith(color: C.paper, fontSize: 15));
    }
    final accent = Accent.of(context);
    return EverySecond(builder: (context, now) {
      final left = f.startsAt.difference(now);
      if (left <= Duration.zero) return Text('Awaiting kick-off', style: T.label.copyWith(fontSize: 15));
      if (left < const Duration(minutes: 5)) return Text('Starts soon', style: T.label.copyWith(color: accent, fontSize: 15));
      // a relative day sits mid-sentence ("Starts tomorrow 02:32"); a date keeps its capitals ("Starts Sat 14 Feb 02:32")
      final rel = Fmt.dayLabel(f.startsAt, now);
      final day = rel == 'Tomorrow' || rel == 'Yesterday' ? rel.toLowerCase() : rel;
      final at = rel == 'Today' ? Fmt.time(f.startsAt) : '$day ${Fmt.time(f.startsAt)}';
      final mins = left.inMinutes;
      return Semantics(
        label: 'Starts $at, in ${mins >= 60 ? '${mins ~/ 60} hours ${mins % 60} minutes' : '$mins minutes'}',
        excludeSemantics: true,
        child: Text.rich(
          TextSpan(children: [
            TextSpan(text: 'Starts $at', style: T.label.copyWith(fontSize: 15)),
            if (left < const Duration(hours: 48)) ...[
              TextSpan(text: ' · in ', style: T.label.copyWith(color: C.muted, fontSize: 15)),
              TextSpan(text: Fmt.countdown(left), style: T.mono.copyWith(color: accent, fontSize: 14)),
            ],
          ]),
          textAlign: TextAlign.center,
        ),
      );
    });
  }
}

// ---------------------------------------------------------------- before the start
/// A scheduled fixture has no score updates yet: instead of an empty timeline, the page says when and where it is
/// played, and what will happen here once it starts.
class _BeforeStart extends StatelessWidget {
  const _BeforeStart({required this.fixture});
  final Fixture fixture;

  static const _wd = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  static const _mo = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  @override
  Widget build(BuildContext context) {
    final f = fixture;
    final store = AppScope.of(context);
    final at = f.startsAt.toLocal();
    final sport = store.sport(f.sportId);
    final rows = <(String, String)>[
      ('When', '${_wd[at.weekday - 1]} ${at.day} ${_mo[at.month - 1]}, ${Fmt.time(f.startsAt)}'),
      if (f.venue.trim().isNotEmpty) ('Where', f.venue),
      if (sport != null) ('Sport', sport.name),
      if (f.hasTeams && f.stage.trim().isNotEmpty) ('Stage', f.stage),
    ];
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: Sp.gutter),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
          decoration: ShapeDecoration(color: C.ink2, shape: R.cardShape),
          child: Column(children: [
            for (var i = 0; i < rows.length; i++) ...[
              if (i > 0) Divider(height: 1, thickness: 1, color: C.line),
              MergeSemantics(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(minHeight: 48),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(vertical: 10),
                    child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      SizedBox(width: 84, child: Text(rows[i].$1, style: T.bodyS.copyWith(color: C.muted))),
                      Expanded(child: Text(rows[i].$2, style: T.body.copyWith(height: 1.3))),
                    ]),
                  ),
                ),
              ),
            ],
          ]),
        ),
        const SizedBox(height: 16),
        Text(
          f.hasTeams ? 'The live score and every score update appear here once it starts.' : 'Updates appear here once it starts.',
          style: T.bodyS.copyWith(color: C.muted),
        ),
      ]),
    );
  }
}

// ---------------------------------------------------------------- call bar
class _CallBar extends StatelessWidget {
  const _CallBar({required this.fixtureId});
  final String fixtureId;
  @override
  Widget build(BuildContext context) {
    final bottom = MediaQuery.paddingOf(context).bottom;
    return Container(
      constraints: BoxConstraints(minHeight: 88 + bottom),
      padding: EdgeInsets.fromLTRB(Sp.gutter, 12, Sp.gutter, 12 + bottom),
      decoration: ShapeDecoration(
        color: C.ink2,
        shape: RoundedSuperellipseBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      ),
      alignment: Alignment.center,
      child: Accent(color: C.indigo, child: PickPanel(fixtureId: fixtureId, compact: true)),
    );
  }
}

// ---------------------------------------------------------------- missing / loading
class _Missing extends StatelessWidget {
  const _Missing({required this.loading, required this.top});
  final bool loading;
  final double top;
  @override
  Widget build(BuildContext context) {
    return Stack(children: [
      if (loading)
        NoSignalSkeleton(
          semanticLabel: 'Acquiring signal',
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            const SkeletonBlock(height: _Frame.height, radius: 0),
            const SizedBox(height: 40),
            Center(child: SkeletonBlock(width: 220, height: 64, radius: R.tile)),
            const SizedBox(height: 20),
            Center(child: SkeletonBlock(width: 160, height: 14, radius: 4)),
          ]),
        )
      else
        Center(
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 32),
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              FixedText('Off the schedule', style: T.displayM, textAlign: TextAlign.center),
              const SizedBox(height: 10),
              Text("This match isn't on the schedule any more.", textAlign: TextAlign.center, style: T.body.copyWith(color: C.muted)),
              const SizedBox(height: 20),
              UButton.secondary('Back to Live', onPressed: () => Routes.switchTab(AppTab.live, toNow: true)),
            ]),
          ),
        ),
      Positioned(
        left: 8,
        top: top + 4,
        child: _Circle(semanticLabel: 'Back', onTap: () => Navigator.of(context).maybePop(), child: Icon(Icons.arrow_back_rounded, size: 22, color: C.paper)),
      ),
    ]);
  }
}
