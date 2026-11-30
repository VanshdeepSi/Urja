// OfflineNotice: a 358×48 ink3 bar, radius 16, 8 above the dock: "Offline · last updated 4 min ago" with Retry.
// Slides in on `glide` when the network drops; the cached data stays on screen.
import 'package:material_ui/material_ui.dart';
import '../core/format.dart';
import '../core/motion.dart';
import '../core/tokens.dart';
import '../core/type.dart';
import '../data/store.dart';
import 'buttons.dart';
import 'countdown.dart';

class OfflineNotice extends StatefulWidget {
  const OfflineNotice({super.key});
  @override
  State<OfflineNotice> createState() => _OfflineNoticeState();
}

class _OfflineNoticeState extends State<OfflineNotice> with SingleTickerProviderStateMixin {
  late final _c = AnimationController.unbounded(vsync: this);
  AppStore? _store;
  bool _shown = false, _busy = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_store == null) {
      _store = AppScope.of(context);
      _store!.net.addListener(_sync);
      _sync();
    }
  }

  void _sync() {
    final show = !_store!.net.value.online;
    if (show == _shown) return;
    _shown = show;
    _c.springTo(show ? 1 : 0, Spring.glide, reduced: Motion.reducedOf(context));
    setState(() {});
  }

  Future<void> _retry() async {
    setState(() => _busy = true);
    await _store!.refreshAll();
    if (mounted) setState(() => _busy = false);
  }

  @override
  void dispose() {
    _store?.net.removeListener(_sync);
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final bottom = L.dockTop(MediaQuery.paddingOf(context).bottom) + 8;
    return Positioned(
      left: 16,
      right: 16,
      bottom: bottom,
      child: AnimatedBuilder(
        animation: _c,
        builder: (context, child) {
          final t = _c.value;
          // built only while visible, so its 1 Hz age doesn't tick in the background
          if (t <= 0.001 && !_shown) return const SizedBox.shrink();
          return Opacity(opacity: t.clamp(0.0, 1.0), child: Transform.translate(offset: Offset(0, (1 - t) * 24), child: _content()));
        },
      ),
    );
  }

  Widget _content() => Semantics(
          liveRegion: true,
          container: true,
          child: Container(
            height: 48,
            padding: const EdgeInsets.only(left: 16, right: 4),
            decoration: const ShapeDecoration(color: C.ink3, shape: R.tileShape),
            child: Row(children: [
              const Icon(Icons.wifi_off_rounded, size: 20, color: C.clay),
              const SizedBox(width: 10),
              Expanded(
                child: EverySecond(builder: (context, now) {
                  final last = _store!.net.value.lastSync;
                  final age = last == null ? null : Fmt.ago(DateTime.now().difference(last));
                  return Text(age == null ? 'Offline' : 'Offline · last updated $age', style: T.bodyS, maxLines: 1, overflow: TextOverflow.ellipsis);
                }),
              ),
              UButton.text('Retry', onPressed: _busy ? null : _retry, busy: _busy),
            ]),
          ),
        );
}
