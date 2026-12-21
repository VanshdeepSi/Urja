// ShopPage: the merch shop. Points only (the app never shows money or payment words): an item costs points, "Redeem"
// reserves it, and it is collected at the merch desk by showing the pass. One of each per person.
//   Header: back, "Goodies", how it works.
//   Balance card: the spendable balance in gold (Odometer), what was earned and spent, and how to earn more.
//   Items: a responsive photo grid. Each card has a product preview (Sample badge while the organisers' list is a
//   sample), the name, a line of copy, the cost in points and one clear state:
//     Redeem · N more pts · Venue check-ins (2 of 4) · Reserved, collect at the desk (Cancel) · Collected · All gone.
//   Redeem asks once in a sheet ("Redeem the URJA cap for 120 pts? 30 left after."), then a toast; the balance rolls.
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
import '../../data/auth.dart';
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
    if (!_store.signedIn || _previewOnly(item) || _shop?.balance == null) return;
    final balance = _shop?.balance ?? 0;
    final go = await Routes.sheet<bool>(_ConfirmSheet(item: item, balance: balance), detents: const [.34], name: 'redeem:${item.id}');
    if (go != true || !mounted || !_store.signedIn) return;
    setState(() => _busy.add(item.id));
    try {
      final result = await _store.api.redeem(item.id);
      if (!mounted) {
        if (_store.signedIn) unawaited(_store.refreshMe());
        return;
      }
      _apply(result);
      Haptics.medium();
      Toast.show('Reserved. Show your pass at the merch desk to collect it.', icon: Icons.check_circle_rounded, iconColor: C.gold);
    } on ApiException catch (e) {
      Toast.show(switch (e.code) {
        'not_enough_points' => 'Not enough points for that yet.',
        'out_of_stock' => 'That one just ran out.',
        'needs_stamps' => 'Complete the required venue check-ins first.',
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
      final result = await _store.api.cancelRedeem(item.id);
      if (!mounted) {
        if (_store.signedIn) unawaited(_store.refreshMe());
        return;
      }
      _apply(result);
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
    final scale = mq.textScaler.scale(14) / 14;
    final cols = mq.size.width < 360 && scale > 1.15 ? 1 : (mq.size.width / 200).floor().clamp(2, 6);
    final cardWidth = (mq.size.width - Sp.gutter * 2 - (cols - 1) * 12) / cols;
    final hasActions = s?.items.any((it) => it.mine == Owned.reserved ||
        (it.mine == null && s.balance != null && !_previewOnly(it) && !it.soldOut && (s.balance ?? 0) >= it.cost && (s.stamps ?? 0) >= it.needsStamps)) ?? false;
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
                child: _BalanceCard(shop: s, me: _store.me.value),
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
                  gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                    crossAxisCount: cols,
                    mainAxisSpacing: 12,
                    crossAxisSpacing: 12,
                    mainAxisExtent: cardWidth * .8 + (hasActions ? 215 : 170) * scale.clamp(1, 1.3),
                  ),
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
                child: Text('Reserve one of each item. Cancel before pickup to get your points back. Photos show proposed designs.',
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
          Padding(padding: const EdgeInsets.only(left: 8), child: Semantics(header: true, child: FixedText('Goodies', style: T.displayXL))),
          const SizedBox(height: 8),
          Padding(
            padding: const EdgeInsets.only(left: 8),
            child: Text('Spend the points you earn. Redeem here, then collect it at the merch desk with your pass.', style: T.bodyS.copyWith(color: C.muted)),
          ),
        ]),
      );
}

class _BalanceCard extends StatelessWidget {
  const _BalanceCard({required this.shop, required this.me});
  final Shop? shop;
  final Me? me;
  @override
  Widget build(BuildContext context) {
    final bg = C.isDark ? C.ink2 : Color.alphaBlend(D.gold.withValues(alpha: .13), C.ink2);
    final bal = shop?.balance ?? me?.points ?? 0, earned = me?.earned ?? bal, spent = (earned - bal).clamp(0, 1 << 30);
    return Container(
      padding: const EdgeInsets.fromLTRB(20, 18, 16, 16),
      decoration: ShapeDecoration(color: bg, shape: R.cardShape),
      child: Row(crossAxisAlignment: CrossAxisAlignment.center, children: [
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('To spend', style: T.caption.copyWith(color: C.muted)),
            const SizedBox(height: 2),
            FittedBox(
              fit: BoxFit.scaleDown,
              alignment: Alignment.centerLeft,
              child: Row(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.end, children: [
                Odometer(bal, style: T.scoreL.copyWith(color: C.gold)),
                const SizedBox(width: 8),
                Padding(padding: const EdgeInsets.only(bottom: 4), child: Text('pts', style: T.label.copyWith(color: C.gold))),
              ]),
            ),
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

/// Use the four era colours for fallback tiles.
Color _tint(int i) => [C.clay, C.indigo, C.blue, C.gold][i % 4];

bool _previewOnly(ShopItem item) => item.sample && !webPreview && !devLogin;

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
      _ when _previewOnly(it) => ('Coming soon', C.muted, null),
      _ when balance == null => ('Sign in to reserve', C.muted, null),
      _ when it.soldOut => ('All gone', C.muted, null),
      _ when needStamps => ('Check-ins · ${stamps ?? 0} of ${it.needsStamps}', C.muted, null),
      _ when balance != null && short > 0 => ('${Fmt.pts(short)} more to go', C.muted, null),
      _ => (it.stockLeft <= 10 ? 'Only ${it.stockLeft} left' : '${it.stockLeft} left', C.muted,
          UButton.secondary('Redeem', onPressed: busy ? null : onRedeem, busy: busy, color: C.paper, expand: true)),
    };
    return Semantics(
      container: true,
      label: '${it.name}${it.sample ? ', sample item' : ''}, ${it.stampGoodie ? 'free after venue check-ins' : Fmt.pts(it.cost)}. $state',
      child: Container(
        decoration: ShapeDecoration(color: C.ink2, shape: R.cardShape),
        clipBehavior: Clip.antiAlias,
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          AspectRatio(aspectRatio: 5 / 4, child: _Art(item: it, tint: tint)),
          Expanded(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(it.name, style: T.title, maxLines: 1, overflow: TextOverflow.ellipsis),
                if (it.needsStamps > 0 || it.blurb != null) ...[
                  const SizedBox(height: 4),
                  Text(it.needsStamps > 0 ? 'Check in at each era venue.' : it.blurb!,
                      style: T.bodyS.copyWith(color: C.muted, height: 1.3), maxLines: action == null ? 3 : 2, overflow: TextOverflow.ellipsis),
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

/// Photo previews from the same collection as the website. Unknown items keep a neutral gift icon.
class _Art extends StatelessWidget {
  const _Art({required this.item, required this.tint});
  final ShopItem item;
  final Color tint;
  static const photos = {'wristband', 'stickers', 'cap', 'bottle', 'tee', 'tote'};

  @override
  Widget build(BuildContext context) {
    final dim = item.soldOut || item.mine == Owned.collected;
    final fallback = ColoredBox(
      color: tint.withValues(alpha: .15),
      child: Icon(Icons.redeem_rounded, size: 48, color: C.paper),
    );
    return Stack(fit: StackFit.expand, children: [
      Opacity(
        opacity: dim ? .55 : 1,
        child: photos.contains(item.icon)
            ? Image.asset('assets/goodies/${item.icon}.webp', fit: BoxFit.cover, excludeFromSemantics: true,
                errorBuilder: (_, _, _) => fallback)
            : fallback,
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
          ? 'Your check-ins cover this item. Show your pass at the merch desk to collect it.'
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
