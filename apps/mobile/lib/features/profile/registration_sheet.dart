// RegistrationSheet (APP_DESIGN.md §6.6), detent .6: one registration. The status (bar + word) with what it means,
// the team and its players (emails masked), the sport's page, and Withdraw with an inline confirm. Withdrawn: "Register
// again".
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
import '../../ui/buttons.dart';
import '../../ui/pressable.dart';
import '../../ui/sheet_scaffold.dart';
import '../../ui/toast.dart';
import 'registrations.dart';
import 'sheet_footer.dart';

/// What a status means for the player (never promises dates, fees or places).
String statusMeaning(RegStatus s) => switch (s) {
      RegStatus.interested => 'The organisers will confirm your entry.',
      RegStatus.pendingPayment => 'The organisers are checking your entry before they confirm it.',
      RegStatus.confirmed => "You're in. Your fixtures show on the sport's page.",
      RegStatus.withdrawn => 'You withdrew from this sport. You can register again.',
    };

class RegistrationSheet extends StatefulWidget {
  const RegistrationSheet({super.key, required this.registrationId});
  final String registrationId;
  @override
  State<RegistrationSheet> createState() => _RegistrationSheetState();
}

class _RegistrationSheetState extends State<RegistrationSheet> {
  late final AppStore store = AppScope.of(context);
  bool _confirming = false, _busy = false;
  String? _error;

  Future<void> _withdraw(Registration r, String name) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await store.withdraw(r.id);
      if (!mounted) return;
      Haptics.medium();
      setState(() {
        _busy = false;
        _confirming = false;
      });
      Toast.show('Withdrawn from $name', icon: Icons.check_rounded);
    } on OfflineException {
      _fail("You're offline. Try again when you're connected.");
    } on ApiException {
      _fail("Couldn't withdraw. Try again in a moment.");
    } catch (_) {
      _fail("Couldn't withdraw. Try again in a moment.");
    }
  }

  void _fail(String msg) {
    if (!mounted) return;
    setState(() {
      _busy = false;
      _error = msg;
    });
  }

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<Me?>(
      valueListenable: store.me,
      builder: (context, me, _) {
        final r = me?.registrations.where((x) => x.id == widget.registrationId).firstOrNull;
        if (r == null) {
          return SheetScaffold(
            title: 'Registration',
            child: Text("This registration isn't on your account any more.", style: T.body.copyWith(color: C.muted)),
          );
        }
        final sport = store.sport(r.sportId);
        final name = sport?.name ?? 'Sport';
        final c = statusColors(r.status);
        final now = store.clock.now();
        final team = (r.teamName ?? '').isNotEmpty;
        return SheetScaffold(
          title: name,
          subtitle: 'Registered ${Fmt.dayLabel(r.createdAt, now)} · ${registrationDetail(r, sport)}',
          footer: FadingFooter(child: _footer(r, name)),
          padding: footerSheetPadding,
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            // status
            Container(
              padding: const EdgeInsets.fromLTRB(20, 16, 16, 16),
              decoration: const ShapeDecoration(color: C.ink2, shape: R.cardShape),
              child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                // the status bar sits inside the card, clear of its curved edge
                AnimatedContainer(
                  duration: Dur.slow,
                  width: 3,
                  height: 52,
                  margin: const EdgeInsets.only(right: 14),
                  decoration: ShapeDecoration(color: c.bar, shape: const StadiumBorder()),
                ),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    AnimatedSwitcher(
                      duration: Dur.base,
                      child: FixedText(r.status.label, key: ValueKey(r.status), style: T.displayS.copyWith(color: c.word)),
                    ),
                    const SizedBox(height: 4),
                    Text(statusMeaning(r.status), style: T.bodyS.copyWith(color: C.muted)),
                  ]),
                ),
              ]),
            ),
            if (team) ...[
              const SizedBox(height: 24),
              Row(children: [
                Expanded(child: FixedText(r.teamName!, style: T.displayS, maxLines: 1, overflow: TextOverflow.ellipsis)),
                Text('${r.members.length} ${r.members.length == 1 ? 'player' : 'players'}', style: T.bodyS.copyWith(color: C.muted)),
              ]),
              const SizedBox(height: 8),
              for (final m in r.members)
                SizedBox(
                  height: 48,
                  child: Row(children: [
                    Container(
                      width: 32,
                      height: 32,
                      alignment: Alignment.center,
                      decoration: const BoxDecoration(shape: BoxShape.circle, color: C.ink4),
                      child: FixedText(Fmt.initials(m.name), style: T.captionStrong.copyWith(color: C.paper)),
                    ),
                    const SizedBox(width: 12),
                    Expanded(child: Text(m.name, style: T.body, maxLines: 1, overflow: TextOverflow.ellipsis)),
                    if ((m.email ?? '').isNotEmpty) Text(Fmt.maskEmail(m.email!), style: T.bodyS.copyWith(color: C.muted)),
                  ]),
                ),
            ],
            const SizedBox(height: 16),
            Wrap(spacing: 8, runSpacing: 8, children: [
              // IntrinsicWidth: UButton fills loose constraints otherwise
              IntrinsicWidth(child: UButton.secondary('$name fixtures', icon: Icons.event_note_rounded, onPressed: () => Routes.openSport(r.sportId))),
              if (team && r.active)
                IntrinsicWidth(child: UButton.secondary('Edit team', icon: Icons.edit_rounded, onPressed: () => Routes.openRegister(r.sportId))),
            ]),
            if (_error != null) ...[
              const SizedBox(height: 16),
              Row(children: [
                const Icon(Icons.error_outline_rounded, size: 20, color: C.clay),
                const SizedBox(width: 8),
                Expanded(child: Text(_error!, style: T.bodyS)),
              ]),
            ],
          ]),
        );
      },
    );
  }

  Widget _footer(Registration r, String name) {
    final reduced = Motion.of(context).reduced;
    final Widget child;
    if (!r.active) {
      child = Accent(
        key: const ValueKey('again'),
        color: C.clay,
        child: UButton.primary('Register again', onPressed: () => Routes.openRegister(r.sportId)),
      );
    } else if (_confirming) {
      child = Column(key: const ValueKey('confirm'), mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Padding(
          padding: const EdgeInsets.only(bottom: 10, left: 4),
          child: Text('Withdraw from $name? The organisers will see that you withdrew.', style: T.bodyS),
        ),
        Row(children: [
          Expanded(child: UButton.secondary('Keep', expand: true, onPressed: _busy ? null : () => setState(() => _confirming = false))),
          const SizedBox(width: 8),
          Expanded(
            child: Accent(
              color: C.clay,
              child: UButton.secondary('Withdraw', expand: true, color: C.clay, busy: _busy, onPressed: () => _withdraw(r, name)),
            ),
          ),
        ]),
      ]);
    } else {
      child = UButton.secondary('Withdraw', key: const ValueKey('withdraw'), expand: true, color: C.muted, onPressed: () {
        Haptics.selection();
        setState(() => _confirming = true);
      });
    }
    return AnimatedSize(
      duration: reduced ? Dur.reducedFade : Dur.slow,
      curve: Ease.emphasized,
      alignment: Alignment.bottomCenter,
      child: AnimatedSwitcher(duration: reduced ? Dur.reducedFade : Dur.base, child: child),
    );
  }
}
