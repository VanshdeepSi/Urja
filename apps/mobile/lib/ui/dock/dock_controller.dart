// DockController: the selected tab, compact mode, scroll-to-top registrations and the dock's long-press shortcuts.
// `store.dock`. Tabs switch through Routes.switchTab (which also closes routes); the dock calls [select].
import 'package:flutter/foundation.dart';
import '../../core/haptics.dart';
import '../../core/tokens.dart';

class DockController {
  /// The visible tab.
  final tab = ValueNotifier<AppTab>(AppTab.home);
  /// The tab before the last switch (for the direction of travel).
  AppTab previous = AppTab.home;
  /// Compact mode (fed by TabScroll; restored on tab change and when routes/sheets close).
  final compact = ValueNotifier<bool>(false);
  /// Dock visibility for the entrance (0 hidden → 1 shown). The Shell animates it on `glide` after the loader.
  final reveal = ValueNotifier<double>(0);

  final _toTop = <AppTab, VoidCallback>{};

  /// Long-press shortcuts (set by the Shell; they need routes).
  VoidCallback? onLongPressLive, onLongPressProfile;

  /// TabScroll registers each tab's "spring to the top" (Live: to now).
  void registerScrollToTop(AppTab tab, VoidCallback toTop) => _toTop[tab] = toTop;
  void unregisterScrollToTop(AppTab tab, VoidCallback toTop) {
    if (_toTop[tab] == toTop) _toTop.remove(tab);
  }

  /// Switches tab (selection haptic). Re-selecting the active tab springs it to the top (light haptic).
  void select(AppTab t, {bool haptic = true}) {
    if (t == tab.value) {
      if (haptic) Haptics.light();
      _toTop[t]?.call();
      compact.value = false;
      return;
    }
    if (haptic) Haptics.selection();
    previous = tab.value;
    tab.value = t;
    compact.value = false;
  }

  /// Scrolls [t] to its top without switching (Routes.switchTab(toNow: true)).
  void scrollToTop(AppTab t) => _toTop[t]?.call();

  void restore() => compact.value = false;
}
