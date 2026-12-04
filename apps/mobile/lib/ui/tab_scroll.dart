// TabScroll: owns a tab's ScrollController, registers its "spring to the top" with the dock (re-tap the active tab;
// Live's top is "now", offset 0), and feeds the dock's compact mode:
//   enter: 64 px of cumulative scroll down on a page taller than the viewport;
//   restore: 12 px of scroll up, offset < 8, or the end of the list.
//
//   TabScroll(tab: AppTab.home, builder: (context, controller) => TuneRefresh(child: CustomScrollView(controller: controller, ...)))
import 'package:flutter/rendering.dart' show ScrollDirection;
import 'package:material_ui/material_ui.dart';
import '../core/motion.dart';
import '../core/tokens.dart';
import '../data/store.dart';

class TabScroll extends StatefulWidget {
  const TabScroll({super.key, required this.tab, required this.builder, this.controller});
  final AppTab tab;
  final Widget Function(BuildContext context, ScrollController controller) builder;
  /// Supply your own controller (e.g. to keep a reference); TabScroll creates one otherwise.
  final ScrollController? controller;
  @override
  State<TabScroll> createState() => _TabScrollState();
}

class _TabScrollState extends State<TabScroll> {
  late final ScrollController _c = widget.controller ?? ScrollController(debugLabel: 'tab-${widget.tab.name}');
  AppStore? _store;
  double _down = 0, _up = 0;
  bool _programmatic = false, _userScrolling = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_store == null) {
      _store = AppScope.of(context);
      _store!.dock.registerScrollToTop(widget.tab, toTop);
    }
  }

  /// Springs to offset 0 (long distances jump close first, then glide).
  Future<void> toTop() async {
    if (!_c.hasClients) return;
    final p = _c.position;
    if (p.pixels == 0) return;
    _programmatic = true;
    try {
      if (Motion.reducedOf(context)) {
        p.jumpTo(0);
        return;
      }
      final vp = p.viewportDimension;
      if (p.pixels.abs() > vp * 2) p.jumpTo(p.pixels.sign * vp * 1.5);
      await p.animateTo(0, duration: Dur.slower, curve: Ease.emphasized);
    } finally {
      _programmatic = false;
    }
  }

  bool _onScroll(ScrollNotification n) {
    if (n.depth != 0 || n.metrics.axis != Axis.vertical) return false;
    final dock = _store!.dock;
    if (dock.tab.value != widget.tab) return false;
    final m = n.metrics;
    // only the user's own scrolling (a drag or its fling) compacts the dock; a page's programmatic glide does not
    if (n is UserScrollNotification) _userScrolling = n.direction != ScrollDirection.idle;
    if (n is ScrollStartNotification) _userScrolling = n.dragDetails != null;
    if (n is ScrollUpdateNotification && !_programmatic && (_userScrolling || n.dragDetails != null)) {
      final d = n.scrollDelta ?? 0;
      final tall = m.maxScrollExtent - m.minScrollExtent > 0;
      if (d > 0) {
        _down += d;
        _up = 0;
        if (tall && _down >= 64 && !dock.compact.value && m.pixels > 8) dock.compact.value = true;
      } else if (d < 0) {
        _up -= d;
        _down = 0;
        if (_up >= 12 && dock.compact.value) dock.compact.value = false;
      }
      if (dock.compact.value && (m.pixels < 8 || m.pixels >= m.maxScrollExtent - 1)) dock.compact.value = false;
    }
    return false;
  }

  @override
  void dispose() {
    _store?.dock.unregisterScrollToTop(widget.tab, toTop);
    if (widget.controller == null) _c.dispose();
    super.dispose();
  }

  // raw finger travel: the scroll view loses the first ~18 px of a drag to the touch slop, so a short pull back up
  // (12 px of finger) restores the dock even before the content moves
  double _finger = 0;
  void _onMove(PointerMoveEvent e) {
    final dock = _store!.dock;
    if (dock.tab.value != widget.tab || !dock.compact.value) return;
    _finger = e.delta.dy > 0 ? _finger + e.delta.dy : 0;
    if (_finger >= 12) {
      dock.compact.value = false;
      _finger = 0;
    }
  }

  @override
  Widget build(BuildContext context) => Listener(
        onPointerDown: (_) => _finger = 0,
        onPointerMove: _onMove,
        child: NotificationListener<ScrollNotification>(onNotification: _onScroll, child: widget.builder(context, _c)),
      );
}

/// The end of every tab's scroll view: [L.tabBottomPadding] (+ [extra]) of air for the dock, growing by the offline
/// notice's height (48 + 8) while it shows, so the notice never covers the last content.
class TabBottomSpace extends StatelessWidget {
  const TabBottomSpace({super.key, this.extra = 0});
  final double extra;
  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    return SliverToBoxAdapter(
      child: ValueListenableBuilder<NetState>(
        valueListenable: store.net,
        builder: (context, net, _) => AnimatedContainer(
          duration: Dur.slow,
          curve: Ease.emphasized,
          height: L.tabBottomPadding + extra + (net.online ? 0 : 48 + 8),
        ),
      ),
    );
  }
}
