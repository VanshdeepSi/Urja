// ShopPage: the merch shop. Points only (the app never shows money or payment words): an item costs points, "Redeem"
// reserves it, and it is collected at the merch desk by showing the pass. One of each per person.
//   Header: back, "Merch shop", how it works.
//   Balance card: the spendable balance in gold (Odometer), what was earned and spent, and how to earn more.
//   Items: a two-column grid. Each card has an era-coloured art tile (Sample badge while the organisers' list is a
//   sample), the name, a line of copy, the cost in points and one clear state:
//     Redeem · N more pts · Fill your stamp card (2 of 4) · Reserved, collect at the desk (Cancel) · Collected · All gone.
//   Redeem asks once in a sheet ("Redeem the URJA cap for 120 pts? 30 left after."), then a toast; the balance rolls.
// Signed out, the catalogue still shows; the balance card asks to sign in.
import 'dart:async';
import 'package:material_ui/material_ui.dart';
import '../../app/routes.dart';
import '../../core/format.dart';
import '../../core/haptics.dart';
import '../../core/motion.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../data/api.dart';
import '../../data/models.dart';
import '../../data/store.dart';
import '../../ui/brand.dart';
import '../../ui/buttons.dart';
import '../../ui/empty_state.dart';
import '../../ui/odometer.dart';
import '../../ui/pressable.dart';
import '../../ui/sheet_scaffold.dart';
import '../../ui/skeleton.dart';
import '../../ui/toast.dart';
import '../../ui/tune_refresh.dart';

class ShopPage extends StatefulWidget {
  const ShopPage({super.key});
  @override
  State<ShopPage> createState() => _ShopPageState();
}

class _ShopPageState extends State<ShopPage> {
  late final AppStore _store = AppScope.of(context);
  Shop? _shop;
  Object? _error;
  bool _started = false;
  final _busy = <String>{};
  String? _token;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    _token = _store.session.value.token;
    _store.session.addListener(_onSession);
    unawaited(_load());
  }

  @override
  void dispose() {
    _store.session.removeListener(_onSession);
    super.dispose();
  }

  void _onSession() {
    final t = _store.session.value.token;
    if (t == _token) return;
    _token = t;
    unawaited(_load());
  }

  Future<void> _load() async {
    try {
      final s = await _store.api.shop();
      if (!mounted) return;
      setState(() {
        _shop = s;
        _error = null;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = e);
    }
  }

  void _apply(ShopResult r) {
    final s = _shop;
    if (s == null) return;
    setState(() => _shop = Shop(balance: r.balance, stamps: s.stamps, items: [for (final i in s.items) i.id == r.item.id ? r.item : i]));
    // the Profile card and the points history follow
    unawaited(_store.refreshMe());
  }

  Future<void> _redeem(ShopItem item) async {
    if (!_store.signedIn) {
      final ok = await Routes.openSignIn(reason: 'Sign in to redeem your points');
      if (ok) await _load();
      return;
    }
    final balance = _shop?.balance ?? 0;
    final go = await Routes.sheet<bool>(_ConfirmSheet(item: item, balance: balance), detents: const [.34], name: 'redeem:${item.id}');
    if (go != true || !mounted) return;
    setState(() => _busy.add(item.id));
    try {
      _apply(await _store.api.redeem(item.id));
      Haptics.medium();
      Toast.show('Reserved. Show your pass at the merch desk to collect it.', icon: Icons.check_circle_rounded, iconColor: C.gold);
    } on ApiException catch (e) {
      Toast.show(switch (e.code) {
        'not_enough_points' => 'Not enough points for that yet.',
        'out_of_stock' => 'That one just ran out.',
        'needs_stamps' => 'Fill all four stamps on your pass first.',
        'already_redeemed' => 'You already have one.',
        _ => "Couldn't reserve it. Try again.",
      }, icon: Icons.error_outline_rounded, iconColor: C.clay);
      unawaited(_load());
    } catch (_) {
      Toast.show("Couldn't reach URJA. Try again.", icon: Icons.wifi_off_rounded, iconColor: C.clay);
    } finally {
      if (mounted) setState(() => _busy.remove(item.id));
    }
  }

  Future<void> _cancel(ShopItem item) async {
    setState(() => _busy.add(item.id));
    try {
      _apply(await _store.api.cancelRedeem(item.id));
      Toast.show('Cancelled. ${Fmt.pts(item.cost)} back.', icon: Icons.undo_rounded, iconColor: C.gold);
    } catch (_) {
      Toast.show("Couldn't cancel it. It may already be collected.", icon: Icons.error_outline_rounded, iconColor: C.clay);
      unawaited(_load());
    } finally {
      if (mounted) setState(() => _busy.remove(item.id));
    }
  }

  @override
  Widget build(BuildContext context) {
    final mq = MediaQuery.of(context);
    final s = _shop;
    final cols = mq.size.width >= 640 ? 3 : 2;
    return Accent(
      color: C.gold,
      child: TuneRefresh(
        onRefresh: _load,
        child: CustomScrollView(
          physics: const BouncingScrollPhysics(parent: AlwaysScrollableScrollPhysics()),
          slivers: [
            SliverToBoxAdapter(child: _Header(top: mq.padding.top)),
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(Sp.gutter, 8, Sp.gutter, 20),
                child: _BalanceCard(shop: s, signedIn: _store.signedIn, me: _store.me.value),
              ),
            ),
            if (s == null && _error == null)
              const SliverToBoxAdapter(child: _GridSkeleton())
            else if (s == null)
              SliverToBoxAdapter(child: InlineError(message: "Couldn't load the shop", onRetry: () => unawaited(_load())))
            else if (s.items.isEmpty)
              const SliverToBoxAdapter(child: EmptyState(era: Era.vijay, message: 'The shop opens soon. Keep earning: your points will be waiting.'))
            else
              SliverPadding(
                padding: const EdgeInsets.symmetric(horizontal: Sp.gutter),
                sliver: SliverGrid.builder(
                  gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: cols, mainAxisSpacing: 12, crossAxisSpacing: 12, mainAxisExtent: 330),
                  itemCount: s.items.length,
                  itemBuilder: (context, i) => Entrance(
                    group: 'shop',
                    index: i,
                    child: _ItemCard(
                      item: s.items[i],
                      index: i,
                      balance: s.balance,
                      stamps: s.stamps,
                      busy: _busy.contains(s.items[i].id),
                      onRedeem: () => _redeem(s.items[i]),
                      onCancel: () => _cancel(s.items[i]),
                    ),
                  ),
                ),
              ),
            SliverToBoxAdapter(
              child: Padding(
                padding: EdgeInsets.fromLTRB(Sp.gutter + 4, 20, Sp.gutter + 4, mq.padding.bottom + 32),
                child: Text('One of each per person. Reserved items wait at the merch desk until the fest ends; cancel any time before you collect it and the points come back.',
                    style: T.bodyS.copyWith(color: C.muted)),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Header extends StatelessWidget {
  const _Header({required this.top});
  final double top;
  @override
  Widget build(BuildContext context) => Padding(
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
          Padding(padding: const EdgeInsets.only(left: 8), child: Semantics(header: true, child: FixedText('Merch shop', style: T.displayXL))),
          const SizedBox(height: 8),
          Padding(
            padding: const EdgeInsets.only(left: 8),
            child: Text('Spend the points you earn. Redeem here, then collect it at the merch desk with your pass.', style: T.bodyS.copyWith(color: C.muted)),
          ),
        ]),
      );
}

class _BalanceCard extends StatelessWidget {
  const _BalanceCard({required this.shop, required this.signedIn, required this.me});
  final Shop? shop;
  final bool signedIn;
  final Me? me;
  @override
  Widget build(BuildContext context) {
    final bg = C.isDark ? C.ink2 : Color.alphaBlend(D.gold.withValues(alpha: .13), C.ink2);
    if (!signedIn) {
      return Container(
        padding: const EdgeInsets.fromLTRB(20, 20, 20, 20),
        decoration: ShapeDecoration(color: bg, shape: R.cardShape),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('Your points live in your account', style: T.bodyStrong),
          const SizedBox(height: 6),
          Text('Sign in to see what you can redeem. Calls that come good and check-ins at the venue earn points.', style: T.bodyS.copyWith(color: C.muted)),
          const SizedBox(height: 16),
          UButton.primary('Sign in', onPressed: () => Routes.openSignIn(reason: 'Sign in to redeem your points')),
        ]),
      );
    }
    final bal = shop?.balance ?? me?.points ?? 0, earned = me?.earned ?? bal, spent = (earned - bal).clamp(0, 1 << 30);
    return Container(
      padding: const EdgeInsets.fromLTRB(20, 18, 16, 16),
      decoration: ShapeDecoration(color: bg, shape: R.cardShape),
      child: Row(crossAxisAlignment: CrossAxisAlignment.center, children: [
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('To spend', style: T.caption.copyWith(color: C.muted)),
            const SizedBox(height: 2),
            Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
              Odometer(bal, style: T.scoreL.copyWith(color: C.gold)),
              const SizedBox(width: 8),
              Padding(padding: const EdgeInsets.only(bottom: 4), child: Text('pts', style: T.label.copyWith(color: C.gold))),
            ]),
            const SizedBox(height: 6),
            Text(spent > 0 ? '${Fmt.pts(earned)} earned · ${Fmt.pts(spent)} redeemed' : '${Fmt.pts(earned)} earned so far',
                style: T.bodyS.copyWith(color: C.muted)),
          ]),
        ),
        UButton.secondary('How to earn', onPressed: Routes.openRules),
      ]),
    );
  }
}

/// The art tile's colour: the four era colours in turn, so the grid reads as the festival palette.
Color _tint(int i) => [C.clay, C.indigo, C.blue, C.gold][i % 4];

IconData _iconFor(String key) => switch (key) {
      'wristband' => Icons.watch_rounded,
      'stickers' => Icons.auto_awesome_rounded,
      'bottle' => Icons.local_drink_rounded,
      'tee' => Icons.checkroom_rounded,
      'tote' => Icons.work_outline_rounded,
      _ => Icons.redeem_rounded,
    };

class _ItemCard extends StatelessWidget {
  const _ItemCard({required this.item, required this.index, required this.balance, required this.stamps, required this.busy, required this.onRedeem, required this.onCancel});
  final ShopItem item;
  final int index;
  final int? balance, stamps;
  final bool busy;
  final VoidCallback onRedeem, onCancel;

  @override
  Widget build(BuildContext context) {
    final it = item, tint = _tint(index);
    final short = balance == null ? 0 : it.cost - balance!;
    final needStamps = it.needsStamps > 0 && (stamps ?? 0) < it.needsStamps;
    // the one state line under the price, and the action
    final (String state, Color stateColor, Widget? action) = switch (it) {
      ShopItem(mine: Owned.collected) => ('Collected', C.muted, null),
      ShopItem(mine: Owned.reserved) => ('Reserved · collect at the desk', C.indigo, UButton.text('Cancel', onPressed: busy ? null : onCancel, color: C.muted, expand: true)),
      _ when it.soldOut => ('All gone', C.muted, null),
      _ when needStamps => ('Fill your stamp card · ${stamps ?? 0} of ${it.needsStamps}', C.muted, null),
      _ when balance != null && short > 0 => ('${Fmt.pts(short)} more to go', C.muted, null),
      _ => (it.stockLeft <= 10 ? 'Only ${it.stockLeft} left' : '${it.stockLeft} left', C.muted,
          UButton.secondary('Redeem', onPressed: busy ? null : onRedeem, busy: busy, color: C.paper, expand: true)),
    };
    return Semantics(
      container: true,
      label: '${it.name}${it.sample ? ', sample item' : ''}, ${it.stampGoodie ? 'free with a full stamp card' : Fmt.pts(it.cost)}. $state',
      child: Container(
        decoration: ShapeDecoration(color: C.ink2, shape: R.cardShape),
        clipBehavior: Clip.antiAlias,
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          SizedBox(height: 132, child: ClipRect(child: _Art(item: it, tint: tint))),
          Expanded(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(it.name, style: T.title, maxLines: 1, overflow: TextOverflow.ellipsis),
                if (it.blurb != null) ...[
                  const SizedBox(height: 4),
                  Text(it.blurb!, style: T.bodyS.copyWith(color: C.muted, height: 1.3), maxLines: 2, overflow: TextOverflow.ellipsis),
                ],
                const Spacer(),
                Row(crossAxisAlignment: CrossAxisAlignment.baseline, textBaseline: TextBaseline.alphabetic, children: [
                  if (it.stampGoodie)
                    Text('Free', style: T.scoreS.copyWith(color: C.gold))
                  else ...[
                    FixedText('${it.cost}', style: T.scoreS.copyWith(color: C.gold)),
                    const SizedBox(width: 4),
                    Text('pts', style: T.caption.copyWith(color: C.gold)),
                  ],
                ]),
                const SizedBox(height: 4),
                Text(state, style: T.caption.copyWith(color: stateColor), maxLines: 2, overflow: TextOverflow.ellipsis),
                // keyed by state: Redeem (full width) and Cancel are different buttons, never one animating into the other
                if (action != null) ...[const SizedBox(height: 8), SizedBox(key: ValueKey(it.mine), width: double.infinity, child: action)],
              ]),
            ),
          ),
        ]),
      ),
    );
  }
}

/// The item's art: a field in its era colour with soft rings, the item's glyph (the cap wears the URJA logo, as the
/// real one is embroidered), and a "Sample" badge while the organisers' list is a sample.
class _Art extends StatelessWidget {
  const _Art({required this.item, required this.tint});
  final ShopItem item;
  final Color tint;
  @override
  Widget build(BuildContext context) {
    final dim = item.soldOut || item.mine == Owned.collected;
    return Stack(fit: StackFit.expand, children: [
      DecoratedBox(
        decoration: BoxDecoration(
          gradient: RadialGradient(center: const Alignment(-.3, -.4), radius: 1.2, colors: [tint.withValues(alpha: .38), tint.withValues(alpha: .14)]),
        ),
      ),
      CustomPaint(painter: _Rings(tint)),
      Center(
        child: Opacity(
          opacity: dim ? .45 : 1,
          child: item.icon == 'cap'
              ? SizedBox(width: 96, height: 40, child: CustomPaint(painter: _LogoPainter(C.isDark ? C.paper : D.ink)))
              : Icon(_iconFor(item.icon), size: 52, color: C.isDark ? C.paper : D.ink),
        ),
      ),
      if (item.sample)
        Positioned(
          left: 10,
          top: 10,
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
            decoration: ShapeDecoration(color: C.ink.withValues(alpha: .72), shape: R.chipShape),
            child: Text('Sample', style: T.caption.copyWith(color: C.paper)),
          ),
        ),
      if (item.mine != null)
        Positioned(
          right: 10,
          top: 10,
          child: Container(
            width: 28,
            height: 28,
            decoration: ShapeDecoration(color: item.mine == Owned.collected ? C.ink.withValues(alpha: .72) : C.indigo, shape: const CircleBorder()),
            child: Icon(item.mine == Owned.collected ? Icons.done_all_rounded : Icons.bookmark_rounded, size: 16, color: C.paper),
          ),
        ),
    ]);
  }
}

class _Rings extends CustomPainter {
  _Rings(this.tint);
  final Color tint;
  @override
  void paint(Canvas canvas, Size size) {
    final p = Paint()
      ..style = PaintingStyle.stroke
      ..color = tint.withValues(alpha: .35)
      ..strokeWidth = 1.2;
    final c = Offset(size.width * .78, size.height * .9);
    for (var r = 40.0; r < size.width * 1.2; r += 26) {
      canvas.drawCircle(c, r, p);
    }
  }

  @override
  bool shouldRepaint(_Rings old) => old.tint != tint;
}

class _LogoPainter extends CustomPainter {
  _LogoPainter(this.color) : super(repaint: Brand.ready);
  final Color color;
  @override
  void paint(Canvas canvas, Size size) => Brand.paintSilhouette(canvas, size.center(Offset.zero), size.width, color);
  @override
  bool shouldRepaint(_LogoPainter old) => old.color != color;
}

class _ConfirmSheet extends StatelessWidget {
  const _ConfirmSheet({required this.item, required this.balance});
  final ShopItem item;
  final int balance;
  @override
  Widget build(BuildContext context) {
    final after = balance - item.cost;
    return SheetScaffold(
      title: item.stampGoodie ? 'Claim the ${item.name}?' : 'Redeem the ${item.name}?',
      subtitle: item.stampGoodie
          ? 'Your stamp card is full, so this one is free. Collect it at the merch desk by showing your pass.'
          : 'Uses ${Fmt.pts(item.cost)} of your ${Fmt.pts(balance)}, leaving ${Fmt.pts(after)}. Collect it at the merch desk by showing your pass.',
      footer: Row(children: [
        Expanded(child: UButton.tonal('Not now', onPressed: () => Navigator.of(context).pop(false))),
        const SizedBox(width: 12),
        Expanded(child: UButton.primary(item.stampGoodie ? 'Claim' : 'Redeem', color: C.gold, onPressed: () => Navigator.of(context).pop(true))),
      ]),
      child: const SizedBox(height: 8),
    );
  }
}

class _GridSkeleton extends StatelessWidget {
  const _GridSkeleton();
  @override
  Widget build(BuildContext context) => NoSignalSkeleton(
        semanticLabel: 'Loading the shop',
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: Sp.gutter),
          child: Wrap(spacing: 12, runSpacing: 12, children: [
            for (var i = 0; i < 4; i++)
              LayoutBuilder(builder: (context, _) {
                final w = (MediaQuery.of(context).size.width - Sp.gutter * 2 - 12) / 2;
                return SkeletonBlock(width: w, height: 300, radius: 20);
              }),
          ]),
        ),
      );
}
