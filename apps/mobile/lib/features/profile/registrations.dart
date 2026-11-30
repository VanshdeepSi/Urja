// Registrations on Profile (APP_DESIGN.md §6.6): rows 64 tall with a 3 px status bar and a status word, then
// "Register for a sport" (SportPickerSheet → SportSheet). A row opens RegistrationSheet (details, Withdraw).
//   Interested: muted bar, muted word · Being confirmed: gold, gold · Confirmed: paper, paper · Withdrawn: faint, muted
import 'package:material_ui/material_ui.dart';
import '../../app/routes.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../data/models.dart';
import '../../data/store.dart';
import '../../ui/pressable.dart';

/// Bar and word colours for a status.
({Color bar, Color word}) statusColors(RegStatus s) => switch (s) {
      RegStatus.interested => (bar: C.muted, word: C.muted),
      RegStatus.pendingPayment => (bar: C.gold, word: C.gold),
      RegStatus.confirmed => (bar: C.paper, word: C.paper),
      RegStatus.withdrawn => (bar: C.faint, word: C.muted),
    };

/// "Hostel J XI · 3 players", "Singles", "Individual".
String registrationDetail(Registration r, Sport? sport) {
  final team = r.teamName?.trim();
  if (team != null && team.isNotEmpty) {
    final n = r.members.length;
    return n == 0 ? team : '$team · $n ${n == 1 ? 'player' : 'players'}';
  }
  if (sport?.isBoth ?? false) return 'Singles';
  return 'Individual';
}

/// Active registrations first (by when you registered), then withdrawn ones.
List<Registration> sortedRegistrations(List<Registration> regs) {
  final list = [...regs];
  list.sort((a, b) {
    if (a.active != b.active) return a.active ? -1 : 1;
    return a.createdAt.compareTo(b.createdAt);
  });
  return list;
}

/// Hairlines between rows, inset 20 on both sides.
const _divider = Padding(padding: EdgeInsets.symmetric(horizontal: 20), child: Divider(height: 1, thickness: 1, color: C.line));

class RegistrationsCard extends StatelessWidget {
  const RegistrationsCard({super.key, required this.registrations});
  final List<Registration> registrations;

  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    final regs = sortedRegistrations(registrations);
    return Container(
      margin: const EdgeInsets.symmetric(horizontal: Sp.gutter),
      decoration: const ShapeDecoration(color: C.ink2, shape: R.cardShape),
      clipBehavior: Clip.antiAlias,
      child: Column(children: [
        if (regs.isEmpty)
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 18, 20, 6),
            child: Row(children: [
              Expanded(child: Text("You haven't registered for a sport yet.", style: T.body.copyWith(color: C.muted))),
            ]),
          ),
        for (var i = 0; i < regs.length; i++) ...[
          if (i > 0) _divider,
          RegistrationRow(registration: regs[i], sport: store.sport(regs[i].sportId)),
        ],
        if (regs.isNotEmpty) _divider,
        Pressable(
          onTap: Routes.openSportPicker,
          semanticLabel: 'Register for a sport',
          excludeSemantics: true,
          scale: .985,
          child: SizedBox(
            height: 56,
            child: Row(children: [
              const SizedBox(width: 20),
              Icon(Icons.add_rounded, size: 22, color: Accent.of(context)),
              const SizedBox(width: 12),
              Expanded(child: Text('Register for a sport', style: T.bodyStrong.copyWith(color: Accent.of(context)))),
              const Icon(Icons.chevron_right_rounded, size: 22, color: C.muted),
              const SizedBox(width: 14),
            ]),
          ),
        ),
      ]),
    );
  }
}

class RegistrationRow extends StatelessWidget {
  const RegistrationRow({super.key, required this.registration, this.sport});
  final Registration registration;
  final Sport? sport;

  @override
  Widget build(BuildContext context) {
    final r = registration;
    final c = statusColors(r.status);
    final name = sport?.name ?? r.sportId;
    final detail = registrationDetail(r, sport);
    return Pressable(
      onTap: () => Routes.openRegistration(r.id),
      semanticLabel: '$name, $detail, ${r.status.label}',
      excludeSemantics: true,
      scale: .985,
      child: SizedBox(
        height: 64,
        child: Row(children: [
          // the status bar sits inside the card (x 20), clear of its curved edge, and lines up with the hairlines
          Container(
            width: 3,
            height: 32,
            margin: const EdgeInsets.only(left: 20, right: 13),
            decoration: ShapeDecoration(color: c.bar, shape: const StadiumBorder()),
          ),
          Expanded(
            child: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.start, children: [
              FixedText(name, maxLines: 1, overflow: TextOverflow.ellipsis,
                  style: T.displayS.copyWith(color: r.active ? C.paper : C.muted, fontSize: 20)),
              const SizedBox(height: 2),
              Text(detail, maxLines: 1, overflow: TextOverflow.ellipsis, style: T.bodyS.copyWith(color: C.muted)),
            ]),
          ),
          const SizedBox(width: 12),
          Text(r.status.label, style: T.label.copyWith(color: c.word)),
          const SizedBox(width: 4),
          const Icon(Icons.chevron_right_rounded, size: 22, color: C.faint),
          const SizedBox(width: 14),
        ]),
      ),
    );
  }
}
