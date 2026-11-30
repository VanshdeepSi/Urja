// AuthGate (APP_DESIGN.md §6.7). Signed in: runs the action. Signed out: keeps the action in ONE pending slot and opens
// SignInSheet(reason). On success: me is refreshed, the sheet closes, then the action runs in place with its normal
// confirmation. On cancel: the slot clears and the caller reverts its pending UI (no shake).
//
//   final ran = await AuthGate.require(context, reason: 'Sign in to lock in Falcons', action: () async => picks.pick(id, Side.home));
//   if (!ran) picks.clearPending(id);
import 'package:material_ui/material_ui.dart';
import '../app/routes.dart';
import 'store.dart';

abstract final class AuthGate {
  static Future<void> Function()? _pending;

  /// True when [action] ran (signed in already, or after a successful sign-in).
  static Future<bool> require(BuildContext context, {required String reason, required Future<void> Function() action}) async {
    final store = AppScope.of(context);
    if (store.signedIn) {
      await action();
      return true;
    }
    _pending = action;
    final ok = await Routes.openSignIn(reason: reason);
    final a = _pending;
    _pending = null;
    if (ok && store.signedIn && a != null) {
      await a();
      return true;
    }
    return false;
  }

  /// Whether an action is waiting for sign-in.
  static bool get hasPending => _pending != null;
}
