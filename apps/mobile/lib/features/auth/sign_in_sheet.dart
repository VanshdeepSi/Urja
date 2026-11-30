// SignInSheet (APP_DESIGN.md §6.7), detent .6. The title is the reason ("Sign in to lock in Falcons"), one line about
// what an account keeps, and "Continue with Google" (paper, 56). On web without the dev flag: the app-only note
// (dev builds show the dev block in its place).
// DevSignInBlock (URJA_DEV_LOGIN builds only; compiled out otherwise): Seeded fan, New fan, or any email.
// Pops with true once signed in (AuthGate then runs the pending action).
import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/format.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../data/auth.dart';
import '../../data/store.dart';
import '../../ui/buttons.dart';
import '../../ui/pressable.dart';
import '../../ui/sheet_scaffold.dart';

class SignInSheet extends StatefulWidget {
  const SignInSheet({super.key, this.reason});
  /// "Sign in to lock in Falcons", "Sign in to show your pass", "Sign in to register for Chess".
  final String? reason;
  @override
  State<SignInSheet> createState() => _SignInSheetState();
}

class _SignInSheetState extends State<SignInSheet> {
  bool _busy = false;
  String? _error;

  Future<void> _google() async {
    final store = AppScope.of(context);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final ok = await store.signInGoogle();
      if (!mounted) return;
      if (ok) {
        Navigator.of(context).pop(true);
      } else {
        setState(() => _busy = false);
      }
    } catch (_) {
      if (mounted) {
        setState(() {
          _busy = false;
          _error = "Couldn't sign in. Check your connection and try again.";
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final google = GoogleAuth.available;
    return Accent(
      color: C.paper,
      child: SheetScaffold(
        title: widget.reason ?? 'Sign in',
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text('Your picks, points and pass are saved to your account.', style: T.body.copyWith(color: C.muted)),
          const SizedBox(height: 20),
          if (google)
            UButton.paper('Continue with Google', onPressed: _busy ? null : _google, busy: _busy)
          else if (kIsWeb && !devLogin)
            Container(
              padding: const EdgeInsets.all(16),
              decoration: const ShapeDecoration(color: C.ink2, shape: R.tileShape),
              child: Row(children: [
                const Icon(Icons.phone_iphone_rounded, size: 22, color: C.muted),
                const SizedBox(width: 12),
                Expanded(child: Text('Sign-in works in the URJA app on Android and iOS.', style: T.bodyS)),
              ]),
            ),
          if (_error != null) ...[const SizedBox(height: 12), _ErrorLine(_error!)],
          if (devLogin) ...[
            if (google || _error != null) const SizedBox(height: 24),
            DevSignInBlock(onSignedIn: () {
              if (mounted) Navigator.of(context).pop(true);
            }),
          ],
        ]),
      ),
    );
  }
}

class _ErrorLine extends StatelessWidget {
  const _ErrorLine(this.text);
  final String text;
  @override
  Widget build(BuildContext context) => Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Icon(Icons.error_outline_rounded, size: 20, color: C.clay),
        const SizedBox(width: 8),
        Expanded(child: Text(text, style: T.bodyS)),
      ]);
}

/// Development sign-in (POST /v1/auth/dev). Only in URJA_DEV_LOGIN builds: callers guard with `if (devLogin)`, so the
/// const flag compiles it out of release builds. Used by SignInSheet and the signed-out Profile.
class DevSignInBlock extends StatefulWidget {
  const DevSignInBlock({super.key, this.onSignedIn});
  final VoidCallback? onSignedIn;
  @override
  State<DevSignInBlock> createState() => _DevSignInBlockState();
}

class _DevSignInBlockState extends State<DevSignInBlock> {
  final _email = TextEditingController();
  String? _busy, _error;

  @override
  void dispose() {
    _email.dispose();
    super.dispose();
  }

  Future<void> _go(String key, String email, {String? name}) async {
    if (_busy != null) return;
    final store = AppScope.of(context);
    setState(() {
      _busy = key;
      _error = null;
    });
    try {
      await store.signInDev(email, name: name);
      if (!mounted) return;
      setState(() => _busy = null);
      widget.onSignedIn?.call();
    } catch (_) {
      if (mounted) {
        setState(() {
          _busy = null;
          _error = "Couldn't sign in. Is the dev API running?";
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!devLogin) return const SizedBox.shrink();
    final n = DateTime.now().millisecondsSinceEpoch % 100000;
    return Container(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 16),
      decoration: const ShapeDecoration(color: C.ink2, shape: R.cardShape),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text('Development sign-in', style: T.label.copyWith(color: C.muted)),
        const SizedBox(height: 10),
        Row(children: [
          Expanded(
            child: _DevChoice(
              title: 'Seeded fan',
              sub: Fmt.maskEmail('dev@thapar.edu'),
              busy: _busy == 'seeded',
              onTap: () => _go('seeded', 'dev@thapar.edu', name: 'Aarav Mehta'),
            ),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: _DevChoice(
              title: 'New fan',
              sub: Fmt.maskEmail('new+$n@thapar.edu'),
              busy: _busy == 'new',
              onTap: () => _go('new', 'new+$n@thapar.edu', name: 'New Fan'),
            ),
          ),
        ]),
        const SizedBox(height: 10),
        Row(children: [
          Expanded(
            child: TextField(
              controller: _email,
              keyboardType: TextInputType.emailAddress,
              autocorrect: false,
              textInputAction: TextInputAction.go,
              style: T.body,
              decoration: const InputDecoration(hintText: 'any@email', fillColor: C.ink4),
              onSubmitted: (v) => v.contains('@') ? _go('email', v.trim().toLowerCase()) : null,
            ),
          ),
          const SizedBox(width: 8),
          ListenableBuilder(
            listenable: _email,
            builder: (context, _) => UButton.secondary('Sign in',
                busy: _busy == 'email', onPressed: _email.text.contains('@') ? () => _go('email', _email.text.trim().toLowerCase()) : null),
          ),
        ]),
        if (_error != null) ...[const SizedBox(height: 10), _ErrorLine(_error!)],
      ]),
    );
  }
}

class _DevChoice extends StatelessWidget {
  const _DevChoice({required this.title, required this.sub, required this.onTap, this.busy = false});
  final String title, sub;
  final VoidCallback onTap;
  final bool busy;
  @override
  Widget build(BuildContext context) => Pressable(
        onTap: onTap,
        semanticLabel: '$title, $sub',
        excludeSemantics: true,
        child: Container(
          height: 64,
          padding: const EdgeInsets.symmetric(horizontal: 12),
          decoration: const ShapeDecoration(color: C.ink4, shape: R.tileShape),
          child: Row(children: [
            Expanded(
              child: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(title, style: T.label),
                const SizedBox(height: 2),
                Text(sub, style: T.caption.copyWith(color: C.muted), maxLines: 1, overflow: TextOverflow.ellipsis),
              ]),
            ),
            if (busy) const SizedBox.square(dimension: 16, child: CircularProgressIndicator(strokeWidth: 2, color: C.paper)),
          ]),
        ),
      );
}
