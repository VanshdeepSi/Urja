// SettingsSheet (APP_DESIGN.md §6.6): Motion (System / Reduced / Full), Haptics, Replay intro, Contact organisers,
// Sign out (with a confirm) and the version.
import 'package:material_ui/material_ui.dart';
import '../../app/routes.dart';
import '../../core/format.dart';
import '../../core/haptics.dart';
import '../../core/motion.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../data/store.dart';
import '../../ui/buttons.dart';
import '../../ui/pressable.dart';
import '../../ui/sheet_scaffold.dart';
import '../../ui/toast.dart';

/// The app version (pubspec `version`).
const appVersion = '1.0.0';
const appBuild = 2;

class SettingsSheet extends StatefulWidget {
  const SettingsSheet({super.key});
  @override
  State<SettingsSheet> createState() => _SettingsSheetState();
}

class _SettingsSheetState extends State<SettingsSheet> {
  late final AppStore store = AppScope.of(context);
  bool _confirmOut = false, _busy = false;

  Future<void> _signOut() async {
    setState(() => _busy = true);
    await store.signOut();
    if (!mounted) return;
    Navigator.of(context).pop();
    Toast.show('Signed out', icon: Icons.logout_rounded);
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: Listenable.merge([store.settings, store.session]),
      builder: (context, _) {
        final s = store.settings;
        final user = store.session.value.user ?? store.me.value?.user;
        final reduced = Motion.of(context).reduced;
        return SheetScaffold(
          title: 'Settings',
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            _Label('Motion'),
            const SizedBox(height: 8),
            _MotionChoice(value: s.motion, onChanged: s.setMotion),
            const SizedBox(height: 8),
            Text(
              switch (s.motion) {
                MotionPref.system => 'Follows your phone. Reduced motion there swaps springs and static for simple fades here.',
                MotionPref.reduced => 'Simple fades instead of springs, static and tilt.',
                MotionPref.full => 'Every spring, flash and flip, whatever your phone says.',
              },
              style: T.bodyS.copyWith(color: C.muted),
            ),
            const SizedBox(height: 24),
            _Group(children: [
              _ToggleRow(
                icon: Icons.vibration_rounded,
                label: 'Haptics',
                sub: 'Taps you can feel on picks, stamps and tabs',
                value: s.haptics,
                onChanged: (v) {
                  s.setHaptics(v);
                  if (v) Haptics.selection();
                },
              ),
              _Row(
                icon: Icons.live_tv_rounded,
                label: 'Replay intro',
                sub: 'Power on the URJA channel again',
                onTap: () {
                  Navigator.of(context).pop();
                  store.replayIntro();
                },
              ),
              _Row(icon: Icons.mail_outline_rounded, label: 'Contact organisers', sub: 'Questions about entries, your pass or results', onTap: Routes.openContact),
            ]),
            const SizedBox(height: 24),
            if (store.signedIn) ...[
              _Label('Account'),
              const SizedBox(height: 8),
              AnimatedSize(
                duration: reduced ? Dur.reducedFade : Dur.slow,
                curve: Ease.emphasized,
                alignment: Alignment.topCenter,
                child: AnimatedSwitcher(
                  duration: reduced ? Dur.reducedFade : Dur.base,
                  child: _confirmOut
                      ? Container(
                          key: const ValueKey('confirm'),
                          padding: const EdgeInsets.all(16),
                          decoration: const ShapeDecoration(color: C.ink2, shape: R.cardShape),
                          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                            Text('Sign out of URJA?', style: T.bodyStrong),
                            const SizedBox(height: 4),
                            Text('Your picks, points and pass stay on your account.', style: T.bodyS.copyWith(color: C.muted)),
                            const SizedBox(height: 14),
                            Row(children: [
                              Expanded(child: UButton.secondary('Cancel', expand: true, onPressed: _busy ? null : () => setState(() => _confirmOut = false))),
                              const SizedBox(width: 8),
                              Expanded(child: UButton.secondary('Sign out', expand: true, color: C.clay, busy: _busy, onPressed: _signOut)),
                            ]),
                          ]),
                        )
                      : _Group(key: const ValueKey('account'), children: [
                          _Row(
                            icon: Icons.logout_rounded,
                            label: 'Sign out',
                            sub: user == null ? null : 'Signed in as ${Fmt.maskEmail(user.email)}',
                            chevron: false,
                            onTap: () {
                              Haptics.selection();
                              setState(() => _confirmOut = true);
                            },
                          ),
                        ]),
                ),
              ),
              const SizedBox(height: 24),
            ],
            Center(child: Text('URJA 2027 · version $appVersion ($appBuild)', style: T.caption.copyWith(color: C.muted))),
          ]),
        );
      },
    );
  }
}

class _Label extends StatelessWidget {
  const _Label(this.text);
  final String text;
  @override
  // a quiet group head: the sheet title stays the only big type
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(left: 4),
        child: Semantics(header: true, child: Text(text, style: T.label.copyWith(color: C.muted))),
      );
}

class _Group extends StatelessWidget {
  const _Group({super.key, required this.children});
  final List<Widget> children;
  @override
  Widget build(BuildContext context) => Container(
        decoration: const ShapeDecoration(color: C.ink2, shape: R.cardShape),
        clipBehavior: Clip.antiAlias,
        child: Column(children: [
          for (var i = 0; i < children.length; i++) ...[
            if (i > 0) const Padding(padding: EdgeInsets.symmetric(horizontal: 16), child: Divider(height: 1, thickness: 1, color: C.line)),
            children[i],
          ],
        ]),
      );
}

class _Row extends StatelessWidget {
  const _Row({required this.icon, required this.label, this.sub, required this.onTap, this.chevron = true});
  final IconData icon;
  final String label;
  final String? sub;
  final VoidCallback onTap;
  final bool chevron;
  @override
  Widget build(BuildContext context) => Pressable(
        onTap: onTap,
        semanticLabel: sub == null ? label : '$label. $sub',
        excludeSemantics: true,
        scale: .985,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 64),
          child: Row(children: [
            const SizedBox(width: 16),
            Icon(icon, size: 22, color: C.muted),
            const SizedBox(width: 16),
            Expanded(
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 10),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
                  Text(label, style: T.bodyStrong),
                  if (sub != null) Text(sub!, style: T.bodyS.copyWith(color: C.muted)),
                ]),
              ),
            ),
            if (chevron) const Icon(Icons.chevron_right_rounded, size: 22, color: C.muted),
            const SizedBox(width: 14),
          ]),
        ),
      );
}

class _ToggleRow extends StatelessWidget {
  const _ToggleRow({required this.icon, required this.label, this.sub, required this.value, required this.onChanged});
  final IconData icon;
  final String label;
  final String? sub;
  final bool value;
  final ValueChanged<bool> onChanged;
  @override
  Widget build(BuildContext context) => Semantics(
        toggled: value,
        label: label,
        hint: sub,
        excludeSemantics: true,
        onTap: () => onChanged(!value),
        child: Pressable(
          onTap: () => onChanged(!value),
          scale: .985,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 64),
            child: Row(children: [
              const SizedBox(width: 16),
              Icon(icon, size: 22, color: C.muted),
              const SizedBox(width: 16),
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: 10),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
                    Text(label, style: T.bodyStrong),
                    if (sub != null) Text(sub!, style: T.bodyS.copyWith(color: C.muted)),
                  ]),
                ),
              ),
              const SizedBox(width: 12), // the sub line never runs into the toggle
              _Toggle(on: value),
              const SizedBox(width: 16),
            ]),
          ),
        ),
      );
}

/// A 52×32 toggle: the track fills with the accent and the knob springs across (`snap`).
class _Toggle extends StatefulWidget {
  const _Toggle({required this.on});
  final bool on;
  @override
  State<_Toggle> createState() => _ToggleState();
}

class _ToggleState extends State<_Toggle> with SingleTickerProviderStateMixin {
  late final _c = AnimationController.unbounded(vsync: this, value: widget.on ? 1 : 0);

  @override
  void didUpdateWidget(_Toggle old) {
    super.didUpdateWidget(old);
    if (old.on != widget.on) _c.springTo(widget.on ? 1 : 0, Spring.snap, reduced: Motion.reducedOf(context));
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final accent = Accent.of(context);
    return AnimatedBuilder(
      animation: _c,
      builder: (context, _) {
        final t = _c.value;
        final k = t.clamp(0.0, 1.0);
        return Container(
          width: 52,
          height: 32,
          padding: const EdgeInsets.all(3),
          decoration: ShapeDecoration(color: Color.lerp(C.ink4, accent, k), shape: const StadiumBorder()),
          child: Align(
            alignment: Alignment(-1 + 2 * t, 0),
            child: Container(width: 26, height: 26, decoration: BoxDecoration(shape: BoxShape.circle, color: Color.lerp(C.muted, C.ink, k))),
          ),
        );
      },
    );
  }
}

/// System | Reduced | Full, with a sliding accent pill.
class _MotionChoice extends StatelessWidget {
  const _MotionChoice({required this.value, required this.onChanged});
  final MotionPref value;
  final ValueChanged<MotionPref> onChanged;
  static const _labels = {MotionPref.system: 'System', MotionPref.reduced: 'Reduced', MotionPref.full: 'Full'};

  @override
  Widget build(BuildContext context) {
    final accent = Accent.of(context);
    final reduced = Motion.of(context).reduced;
    return Container(
      height: 52,
      padding: const EdgeInsets.all(4),
      decoration: const ShapeDecoration(color: C.ink2, shape: R.buttonShape),
      child: LayoutBuilder(builder: (context, box) {
        final w = box.maxWidth / 3;
        return Stack(children: [
          AnimatedPositioned(
            duration: reduced ? Dur.reducedFade : Dur.slow,
            curve: Ease.emphasized,
            left: value.index * w,
            top: 0,
            bottom: 0,
            width: w,
            child: DecoratedBox(decoration: ShapeDecoration(color: accent, shape: R.shape(12))),
          ),
          Row(children: [
            for (final m in MotionPref.values)
              Expanded(
                child: Pressable(
                  onTap: () {
                    if (m == value) return;
                    Haptics.selection();
                    onChanged(m);
                  },
                  selected: m == value,
                  semanticLabel: 'Motion: ${_labels[m]}',
                  excludeSemantics: true,
                  minSize: const Size(48, 44),
                  child: Center(
                    child: AnimatedDefaultTextStyle(
                      duration: Dur.base,
                      style: T.label.copyWith(fontSize: 15, color: m == value ? C.onAccent : C.paper),
                      child: Text(_labels[m]!),
                    ),
                  ),
                ),
              ),
          ]),
        ]);
      }),
    );
  }
}
