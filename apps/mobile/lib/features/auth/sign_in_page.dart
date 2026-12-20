import 'package:material_ui/material_ui.dart';
import '../../core/format.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../data/api.dart';
import '../../data/auth.dart';
import '../../data/store.dart';
import '../../ui/buttons.dart';
import '../../ui/pressable.dart';
import '../../ui/urja_mark.dart';

class SignInPage extends StatefulWidget {
  const SignInPage({super.key, this.restoreSession});
  final Future<void> Function()? restoreSession;

  @override
  State<SignInPage> createState() => _SignInPageState();
}

class _SignInPageState extends State<SignInPage> {
  bool _checking = false, _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    if (widget.restoreSession != null) _restore();
  }

  Future<void> _restore() async {
    setState(() {
      _checking = true;
      _error = null;
    });
    try {
      await widget.restoreSession!();
    } catch (_) {
      _error = "Couldn't verify your session. Try logging in again.";
    } finally {
      if (mounted) setState(() => _checking = false);
    }
  }

  Future<void> _signIn() async {
    final store = AppScope.of(context);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      if (webPreview) {
        await store.signInPreview();
      } else {
        await store.signInGoogle();
      }
    } catch (_) {
      _error = "Couldn't log in. Check your connection and try again.";
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final google = GoogleAuth.available;
    final savedSession = AppScope.of(context).hasSavedSession;
    return Scaffold(
      backgroundColor: C.ink,
      body: SafeArea(
        child: LayoutBuilder(builder: (context, constraints) => SingleChildScrollView(
          child: ConstrainedBox(
            constraints: BoxConstraints(minHeight: constraints.maxHeight),
            child: Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 448),
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: Sp.gutter, vertical: 32),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                    const Align(alignment: Alignment.centerLeft, child: UrjaWordmark(height: 68)),
                    const SizedBox(height: 32),
                    Semantics(header: true, child: FixedText('Log in to URJA', style: T.displayXL)),
                    const SizedBox(height: 12),
                    if (_checking)
                      Semantics(liveRegion: true, child: Text('Checking your session…', style: T.body.copyWith(color: C.muted)))
                    else if (savedSession) ...[
                      Text('Connect to verify your saved session.', style: T.body.copyWith(color: C.muted)),
                      const SizedBox(height: 20),
                      UButton.paper('Retry', onPressed: _restore),
                    ] else ...[
                      Text(webPreview
                          ? 'Explore live scores, predictions and your festival pass with sample data.'
                          : 'Follow live scores, make predictions and access your festival pass.', style: T.body.copyWith(color: C.muted)),
                      const SizedBox(height: 24),
                      if (webPreview || google)
                        UButton.paper(webPreview ? 'Open demo' : 'Log in with Google', onPressed: _busy ? null : _signIn, busy: _busy)
                      else if (!devLogin)
                        Text('Log in using the URJA app on Android or iOS.', style: T.bodyS.copyWith(color: C.muted)),
                      if (_error != null) ...[const SizedBox(height: 12), _ErrorLine(_error!)],
                      if (devLogin) ...[
                        if (google) const SizedBox(height: 20),
                        const _DevSignInBlock(),
                      ],
                    ],
                  ]),
                ),
              ),
            ),
          ),
        )),
      ),
    );
  }
}

class _ErrorLine extends StatelessWidget {
  const _ErrorLine(this.text);
  final String text;
  @override
  Widget build(BuildContext context) => Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Icon(Icons.error_outline_rounded, size: 20, color: C.clay),
        const SizedBox(width: 8),
        Expanded(child: Text(text, style: T.bodyS)),
      ]);
}

/// Development login (POST /v1/auth/dev). Only in URJA_DEV_LOGIN builds: callers guard with `if (devLogin)`, so the
/// const flag compiles it out of release builds.
class _DevSignInBlock extends StatefulWidget {
  const _DevSignInBlock();
  @override
  State<_DevSignInBlock> createState() => _DevSignInBlockState();
}

class _DevSignInBlockState extends State<_DevSignInBlock> {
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
    } catch (_) {
      if (mounted) {
        setState(() {
          _busy = null;
          _error = "Couldn't log in. Is the dev API running?";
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
      decoration: ShapeDecoration(color: C.ink2, shape: R.cardShape),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text('Development login', style: T.label.copyWith(color: C.muted)),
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
              decoration: InputDecoration(hintText: 'any@email', fillColor: C.ink4),
              onSubmitted: (v) => v.contains('@') ? _go('email', v.trim().toLowerCase()) : null,
            ),
          ),
          const SizedBox(width: 8),
          ListenableBuilder(
            listenable: _email,
            builder: (context, _) => UButton.secondary('Log in',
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
          decoration: ShapeDecoration(color: C.ink4, shape: R.tileShape),
          child: Row(children: [
            Expanded(
              child: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(title, style: T.label),
                const SizedBox(height: 2),
                Text(sub, style: T.caption.copyWith(color: C.muted), maxLines: 1, overflow: TextOverflow.ellipsis),
              ]),
            ),
            if (busy) SizedBox.square(dimension: 16, child: CircularProgressIndicator(strokeWidth: 2, color: C.paper)),
          ]),
        ),
      );
}
