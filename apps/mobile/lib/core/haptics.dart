// Haptics (APP_DESIGN.md §3), respecting Settings → Haptics. Haptics stay on under reduced motion.
//   selection: tab tap, scrub boundary, channel change, chip, margin
//   light:     re-tap to scroll to top, long-press shortcut, a followed score changes, "Channel locked"
//   medium:    pick saved, lock
//   heavy:     stamp, "+N"
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

abstract final class Haptics {
  /// Set by Settings (AppSettings.haptics).
  static bool enabled = true;
  // web has no reliable haptics (and navigator.vibrate is blocked before a user gesture)
  static bool get _on => enabled && !kIsWeb;
  static void selection() { if (_on) HapticFeedback.selectionClick(); }
  static void light() { if (_on) HapticFeedback.lightImpact(); }
  static void medium() { if (_on) HapticFeedback.mediumImpact(); }
  static void heavy() { if (_on) HapticFeedback.heavyImpact(); }
}
