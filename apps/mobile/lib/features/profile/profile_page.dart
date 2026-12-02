// Profile (gold; APP_DESIGN.md §6.6).
// Signed in: "Profile" with settings; the PassCard (flip, tilt); "Show pass"; points with the record; registrations;
// the account (masked email), settings and contact.
// Signed out: a blank pass, three lines on what an account gives you, "Continue with Google", and the dev block.
// When the tab opens: me refreshes if older than 30 s, and unseen stamps play on the card one at a time (700 ms apart),
// then they are marked seen (the dock's ring stops glowing).
import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';
import '../../app/routes.dart';
import '../../core/format.dart';
import '../../core/motion.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../data/auth.dart';
import '../../data/models.dart';
import '../../data/store.dart';
import '../../ui/buttons.dart';
import '../../ui/empty_state.dart';
import '../../ui/odometer.dart';
import '../../ui/pressable.dart';
import '../../ui/section_title.dart';
import '../../ui/skeleton.dart';
import '../../ui/tab_scroll.dart';
import '../../ui/tune_refresh.dart';
import '../auth/sign_in_sheet.dart';
import 'pass_card.dart';
import 'registrations.dart';

/// "7 of 11 picks right · best streak 3": scored picks in the order they were scored.
class PickRecord {
  const PickRecord({required this.right, required this.scored, required this.bestStreak, required this.form, required this.picks});
  final int right, scored, bestStreak, picks;
  /// Most recent last: true = won.
  final List<bool> form;

  factory PickRecord.of(List<Prediction> preds) {
    final scored = [for (final p in preds) if (p.outcome != Outcome.pending) p]
      ..sort((a, b) => (a.scoredAt ?? a.updatedAt ?? DateTime(0)).compareTo(b.scoredAt ?? b.updatedAt ?? DateTime(0)));
    var best = 0, run = 0;
    for (final p in scored) {
      run = p.outcome == Outcome.won ? run + 1 : 0;
      if (run > best) best = run;
    }
    return PickRecord(
      right: scored.where((p) => p.outcome == Outcome.won).length,
      scored: scored.length,
      bestStreak: best,
      form: [for (final p in scored) p.outcome == Outcome.won],
      picks: preds.length,
    );
  }

  String get line => '$right of $scored ${scored == 1 ? 'pick' : 'picks'} right · best streak $bestStreak';
}

class ProfilePage extends StatefulWidget {
  const ProfilePage({super.key});
  @override
  State<ProfilePage> createState() => _ProfilePageState();
}

class _ProfilePageState extends State<ProfilePage> {
  late final AppStore store = AppScope.of(context);
  final _card = GlobalKey<PassCardState>();
  bool _init = false, _visible = false, _playing = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    ModalRoute.of(context); // re-check stamps when a sheet or page above closes
    if (!_init) {
      _init = true;
      _visible = store.dock.tab.value == AppTab.profile;
      store.dock.tab.addListener(_onTab);
      store.unseenStamps.addListener(_onUnseen);
      if (_visible) unawaited(store.refreshMeIfStale());
    }
    WidgetsBinding.instance.addPostFrameCallback((_) => _onUnseen());
  }

  @override
  void dispose() {
    store.dock.tab.removeListener(_onTab);
    store.unseenStamps.removeListener(_onUnseen);
    super.dispose();
  }

  void _onTab() {
    final v = store.dock.tab.value == AppTab.profile;
    if (v == _visible) return;
    setState(() => _visible = v);
    if (v) {
      unawaited(store.refreshMeIfStale());
      _onUnseen();
    }
  }

  /// Holds unseen stamps blank on the card, and plays them once Profile is on screen.
  void _onUnseen() {
    if (!mounted || _playing) return;
    final unseen = store.unseenStamps.value;
    final card = _card.currentState;
    if (card == null) return;
    card.holdStamps(unseen); // also releases eras seen elsewhere (the pass page)
    if (unseen.isEmpty) return;
    if (!_visible || !(ModalRoute.of(context)?.isCurrent ?? true)) return;
    _playing = true;
    // let the tab transition settle first
    Future.delayed(const Duration(milliseconds: 420), () async {
      final c = _card.currentState;
      if (!mounted || c == null || !_visible) {
        _playing = false;
        return;
      }
      final eras = store.unseenStamps.value;
      await c.playStamps(eras);
      _playing = false;
      if (mounted) store.markStampsSeen();
    });
  }

  @override
  Widget build(BuildContext context) {
    final top = MediaQuery.paddingOf(context).top;
    return TabScroll(
      tab: AppTab.profile,
      builder: (context, controller) => TuneRefresh(
        child: ListenableBuilder(
          listenable: Listenable.merge([store.session, store.me, store.meLoad]),
          builder: (context, _) {
            final signedIn = store.signedIn;
            var i = 0;
            Widget enter(Widget child) => Entrance(group: 'profile', index: i++, play: _visible, child: child);
            return CustomScrollView(controller: controller, slivers: [
              SliverToBoxAdapter(child: SizedBox(height: top + 4)),
              SliverToBoxAdapter(child: enter(_Header(signedIn: signedIn))),
              const SliverToBoxAdapter(child: SizedBox(height: 16)),
              SliverToBoxAdapter(child: enter(Center(child: _PassGround(child: PassCard(key: _card))))),
              if (signedIn) ..._signedIn(enter) else ..._signedOut(enter),
              const TabBottomSpace(),
            ]);
          },
        ),
      ),
    );
  }

  List<Widget> _signedIn(Widget Function(Widget) enter) {
    final me = store.me.value;
    final load = store.meLoad.value;
    final waiting = me == null && load == Load.loading;
    final failed = me == null && load == Load.error;
    return [
      const SliverToBoxAdapter(child: SizedBox(height: 16)),
      SliverToBoxAdapter(
        child: enter(Padding(
          padding: const EdgeInsets.symmetric(horizontal: Sp.gutter),
          child: UButton.primary('Show pass', icon: Icons.qr_code_2_rounded, onPressed: Routes.openPass),
        )),
      ),
      const SliverToBoxAdapter(child: SizedBox(height: _sectionTop)),
      SliverToBoxAdapter(child: enter(SectionTitle('Points', action: 'History', onAction: Routes.openPointsHistory))),
      SliverToBoxAdapter(
        child: enter(waiting
            ? const _CardSkeleton(height: 168)
            : failed
                ? InlineError(onRetry: store.refreshMe)
                : _PointsCard(me: me!)),
      ),
      const SliverToBoxAdapter(child: SizedBox(height: _sectionTop)),
      SliverToBoxAdapter(child: enter(const SectionTitle('Registrations'))),
      SliverToBoxAdapter(
        child: enter(waiting
            ? const _CardSkeleton(height: 184)
            : failed
                ? InlineError(onRetry: store.refreshMe)
                : RegistrationsCard(registrations: me!.registrations)),
      ),
      SliverToBoxAdapter(child: SizedBox(height: _sectionTop)),
      SliverToBoxAdapter(child: enter(SectionTitle('Account'))),
      SliverToBoxAdapter(child: enter(_AccountCard(user: me?.user ?? store.session.value.user))),
    ];
  }

  List<Widget> _signedOut(Widget Function(Widget) enter) => [
        SliverToBoxAdapter(child: SizedBox(height: 24)),
        SliverToBoxAdapter(child: enter(_Promise())),
        SliverToBoxAdapter(child: SizedBox(height: 24)),
        SliverToBoxAdapter(child: enter(_SignInBlock())),
        SliverToBoxAdapter(child: SizedBox(height: _sectionTop)),
        SliverToBoxAdapter(child: enter(SectionTitle('More'))),
        SliverToBoxAdapter(child: enter(_AccountCard(user: null))),
      ];
}

/// The space above a section title. The title's 48 px box carries ~14 px of air above its caps, so 26 here reads as
/// the same 40 px section gap Home uses; the box's ~12 px under the line is the title-to-content gap.
const double _sectionTop = 26;

/// Under the light theme the pass lies on paper-coloured ground, so it gets what a real ticket on a table has: a
/// soft contact shadow. The dark theme separates by tone alone and draws none.
class _PassGround extends StatelessWidget {
  const _PassGround({required this.child});
  final Widget child;
  @override
  Widget build(BuildContext context) => C.isDark
      ? child
      : DecoratedBox(
          decoration: const BoxDecoration(
            borderRadius: BorderRadius.all(Radius.circular(R.pass)),
            boxShadow: [
              BoxShadow(color: Color(0x1F4A3410), blurRadius: 28, offset: Offset(0, 14), spreadRadius: -6),
              BoxShadow(color: Color(0x1A4A3410), blurRadius: 3, offset: Offset(0, 1)),
            ],
          ),
          child: child,
        );
}

class _Header extends StatelessWidget {
  const _Header({required this.signedIn});
  final bool signedIn;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(Sp.gutter, 8, 4, 0),
        child: SizedBox(
          height: 56,
          child: Row(children: [
            Expanded(child: Semantics(header: true, child: FixedText('Profile', style: T.displayXL))),
            Pressable(
              onTap: Routes.openSettings,
              semanticLabel: 'Settings',
              excludeSemantics: true,
              haptic: PressHaptic.selection,
              child: SizedBox.square(dimension: 48, child: Icon(Icons.settings_rounded, size: 22, color: C.paper)),
            ),
          ]),
        ),
      );
}

class _CardSkeleton extends StatelessWidget {
  const _CardSkeleton({required this.height});
  final double height;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(horizontal: Sp.gutter),
        child: NoSignalSkeleton(child: SkeletonBlock(height: height, radius: R.card)),
      );
}

/// Points: the total (gold), how points are earned, the record and a form strip, and the leaderboard.
class _PointsCard extends StatelessWidget {
  const _PointsCard({required this.me});
  final Me me;

  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    final rec = PickRecord.of(me.predictions);
    return Container(
      margin: const EdgeInsets.symmetric(horizontal: Sp.gutter),
      decoration: ShapeDecoration(color: C.isDark ? C.ink2 : Color.alphaBlend(D.gold.withValues(alpha: .13), C.ink2), shape: R.cardShape),
      clipBehavior: Clip.antiAlias,
      child: Column(children: [
        Pressable(
          onTap: Routes.openPointsHistory,
          semanticLabel: '${Fmt.pts(me.points)}. Points history',
          excludeSemantics: true,
          scale: .985,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 20, 16, 16),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
                ValueListenableBuilder<PointsHistory?>(
                  valueListenable: store.points,
                  builder: (context, p, _) => Odometer(p?.total ?? me.points, style: T.scoreL.copyWith(color: C.gold)),
                ),
                const SizedBox(width: 8),
                Padding(padding: const EdgeInsets.only(bottom: 4), child: Text('pts', style: T.label.copyWith(color: C.gold))),
              ]),
              const SizedBox(height: 10),
              Text(me.earned > me.points ? '${Fmt.pts(me.earned)} earned · ${Fmt.pts(me.earned - me.points)} redeemed' : '+5 check-in · +10 winner · +15 margin',
                  style: T.bodyS.copyWith(color: C.muted)),
            ]),
          ),
        ),
        Padding(padding: EdgeInsets.symmetric(horizontal: 20), child: Divider(height: 1, thickness: 1, color: C.line)),
        if (rec.scored > 0)
          Pressable(
            onTap: () => Routes.switchTab(AppTab.predict),
            semanticLabel: '${rec.line}. Open Predict',
            excludeSemantics: true,
            scale: .985,
            child: SizedBox(
              height: 64,
              child: Row(children: [
                const SizedBox(width: 20),
                Expanded(child: Text(rec.line, style: T.bodyS, maxLines: 2)),
                const SizedBox(width: 12),
                _FormStrip(form: rec.form),
                const SizedBox(width: 16),
              ]),
            ),
          )
        else
          Pressable(
            onTap: () => Routes.switchTab(AppTab.predict),
            semanticLabel: rec.picks == 0 ? 'No calls yet. Make a call' : 'Your record starts when your first pick is scored',
            excludeSemantics: true,
            scale: .985,
            child: SizedBox(
              height: 64,
              child: Row(children: [
                const SizedBox(width: 20),
                Expanded(
                  child: Text(rec.picks == 0 ? 'No calls yet' : 'Your record starts when your first pick is scored',
                      style: T.bodyS.copyWith(color: C.muted), maxLines: 2),
                ),
                if (rec.picks == 0) Text('Make a call', style: T.label.copyWith(color: C.indigo)),
                Icon(Icons.chevron_right_rounded, size: 22, color: C.muted),
                const SizedBox(width: 14),
              ]),
            ),
          ),
        Padding(padding: EdgeInsets.symmetric(horizontal: 20), child: Divider(height: 1, thickness: 1, color: C.line)),
        Pressable(
          onTap: Routes.openLeaderboard,
          semanticLabel: 'Leaderboard',
          excludeSemantics: true,
          scale: .985,
          child: SizedBox(
            height: 56,
            child: Row(children: [
              const SizedBox(width: 20),
              Icon(Icons.leaderboard_rounded, size: 22, color: C.muted),
              SizedBox(width: 12),
              Expanded(child: Text('Leaderboard', style: T.bodyStrong)),
              Icon(Icons.chevron_right_rounded, size: 22, color: C.muted),
              SizedBox(width: 14),
            ]),
          ),
        ),
        Padding(padding: EdgeInsets.symmetric(horizontal: 20), child: Divider(height: 1, thickness: 1, color: C.line)),
        Pressable(
          onTap: Routes.openShop,
          semanticLabel: 'Merch shop. Redeem your points',
          excludeSemantics: true,
          scale: .985,
          child: SizedBox(
            height: 56,
            child: Row(children: [
              const SizedBox(width: 20),
              Icon(Icons.redeem_rounded, size: 22, color: C.muted),
              SizedBox(width: 12),
              Expanded(child: Text('Merch shop', style: T.bodyStrong)),
              Icon(Icons.chevron_right_rounded, size: 22, color: C.muted),
              SizedBox(width: 14),
            ]),
          ),
        ),
      ]),
    );
  }
}

/// The last few results, oldest left: gold for a correct call, a quiet block for a miss.
class _FormStrip extends StatelessWidget {
  _FormStrip({required this.form});
  final List<bool> form;
  @override
  Widget build(BuildContext context) {
    final last = form.length > 8 ? form.sublist(form.length - 8) : form;
    return ExcludeSemantics(
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        for (var i = 0; i < last.length; i++) ...[
          if (i > 0) SizedBox(width: 4),
          Container(
            width: 10,
            height: 18,
            decoration: ShapeDecoration(color: last[i] ? C.gold : C.faint.withValues(alpha: .55), shape: R.shape(3)),
          ),
        ],
      ]),
    );
  }
}

class _AccountCard extends StatelessWidget {
  _AccountCard({required this.user});
  final User? user;

  @override
  Widget build(BuildContext context) {
    final u = user;
    Widget row(IconData icon, String label, VoidCallback onTap) => Pressable(
          onTap: onTap,
          semanticLabel: label,
          excludeSemantics: true,
          scale: .985,
          child: SizedBox(
            height: 56,
            child: Row(children: [
              SizedBox(width: 20),
              Icon(icon, size: 22, color: C.muted),
              SizedBox(width: 12),
              Expanded(child: Text(label, style: T.bodyStrong)),
              Icon(Icons.chevron_right_rounded, size: 22, color: C.muted),
              SizedBox(width: 14),
            ]),
          ),
        );
    final divider = Padding(padding: EdgeInsets.symmetric(horizontal: 20), child: Divider(height: 1, thickness: 1, color: C.line));
    return Container(
      margin: const EdgeInsets.symmetric(horizontal: Sp.gutter),
      decoration: ShapeDecoration(color: C.ink2, shape: R.cardShape),
      clipBehavior: Clip.antiAlias,
      child: Column(children: [
        if (u != null) ...[
          Semantics(
            label: 'Signed in as ${u.name}, ${Fmt.maskEmail(u.email)}',
            excludeSemantics: true,
            child: SizedBox(
              height: 72,
              child: Row(children: [
                const SizedBox(width: 16),
                Container(
                  width: 40,
                  height: 40,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(shape: BoxShape.circle, color: C.ink4),
                  child: FixedText(Fmt.initials(u.name), style: T.label.copyWith(color: C.gold, fontSize: 14)),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(u.name, style: T.bodyStrong, maxLines: 1, overflow: TextOverflow.ellipsis),
                    Text(Fmt.maskEmail(u.email), style: T.bodyS.copyWith(color: C.muted), maxLines: 1),
                  ]),
                ),
                const SizedBox(width: 16),
              ]),
            ),
          ),
          divider,
        ],
        // Settings lives on the gear beside the title: one way in, not two
        row(Icons.mail_outline_rounded, 'Contact organisers', Routes.openContact),
      ]),
    );
  }
}

/// Signed out: what the pass and an account give you, set as a short stanza under the blank pass (no icon tiles).
class _Promise extends StatelessWidget {
  const _Promise();
  static const lines = ['Get it stamped at each era.', 'Make your calls and earn points.', 'Register for your sports.'];
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(horizontal: Sp.gutter),
        child: Semantics(
          container: true,
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Semantics(header: true, child: FixedText('Make this pass yours', style: T.displayM)),
            const SizedBox(height: Sp.titleGap),
            for (final l in lines) Text(l, style: T.body.copyWith(color: C.paper.withValues(alpha: .86))),
          ]),
        ),
      );
}

class _SignInBlock extends StatefulWidget {
  const _SignInBlock();
  @override
  State<_SignInBlock> createState() => _SignInBlockState();
}

class _SignInBlockState extends State<_SignInBlock> {
  bool _busy = false;
  String? _error;

  Future<void> _google() async {
    final store = AppScope.of(context);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await store.signInGoogle();
    } catch (_) {
      _error = "Couldn't sign in. Check your connection and try again.";
    }
    if (mounted) setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(horizontal: Sp.gutter),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          // the tab's one confident action: gold, 56, stadium
          if (GoogleAuth.available)
            UButton.primary('Continue with Google', onPressed: _busy ? null : _google, busy: _busy)
          else if (kIsWeb && !devLogin)
            Text('Sign-in works in the URJA app on Android and iOS.', style: T.bodyS.copyWith(color: C.muted)),
          if (_error != null) ...[
            const SizedBox(height: 12),
            Row(children: [
              Icon(Icons.error_outline_rounded, size: 20, color: C.clay),
              const SizedBox(width: 8),
              Expanded(child: Text(_error!, style: T.bodyS)),
            ]),
          ],
          if (devLogin) ...[if (GoogleAuth.available) const SizedBox(height: 16), const DevSignInBlock()],
        ]),
      );
}
