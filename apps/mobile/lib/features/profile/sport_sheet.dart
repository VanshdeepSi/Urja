// SportSheet (APP_DESIGN.md §6.6), clay: a 200 px photo header with the name, the blurb and venue, the sport's
// fixtures (coming up, then results), and a sticky "Register" (56). Registered: "Registered · Interested", which opens
// the registration. Withdrawn: "Register again".
import 'dart:async';
import 'package:material_ui/material_ui.dart';
import '../../app/routes.dart';
import '../../core/motion.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../data/models.dart';
import '../../data/store.dart';
import '../../ui/buttons.dart';
import '../../ui/fixture_row.dart';
import '../../ui/pressable.dart';
import '../../ui/sheet_scaffold.dart';
import '../../ui/sport_photo.dart';
import 'registrations.dart';
import 'sheet_footer.dart';
import 'sport_picker_sheet.dart';

class SportSheet extends StatelessWidget {
  const SportSheet({super.key, required this.sportId});
  final String sportId;

  @override
  Widget build(BuildContext context) {
    final store = AppScope.of(context);
    return Accent(
      color: C.clay,
      child: ListenableBuilder(
        listenable: Listenable.merge([store.sports, store.fixtures, store.me, store.session]),
        builder: (context, _) {
          final s = store.sport(sportId);
          final name = s?.name ?? 'Sport';
          final idx = store.sports.value.indexWhere((x) => x.id == sportId);
          final all = [for (final f in store.fixtures.value) if (f.sportId == sportId) store.fixture(f.id)!];
          final coming = [for (final f in all) if (f.isLive || f.isScheduled) f];
          final done = [for (final f in all.reversed) if (f.isFinal || f.isCancelled) f];
          final reg = store.signedIn ? store.me.value?.registrationFor(sportId) : null;
          return SheetScaffold.slivers(
            footer: FadingFooter(child: _Footer(sportId: sportId, name: name, reg: reg)),
            padding: footerSliverPadding,
            slivers: [
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: Sp.gutter),
                  child: ClipRSuperellipse(
                    borderRadius: BorderRadius.circular(R.card),
                    child: SizedBox(
                      height: 200,
                      child: Photos.header(sportId) != null
                          ? Stack(fit: StackFit.expand, children: [
                              SportPhoto(sportId, kind: SportPhotoKind.header, eraIndex: idx < 0 ? 0 : idx),
                              Positioned(
                                left: 20,
                                right: 20,
                                bottom: 18,
                                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                                  Semantics(header: true, child: FixedText(name, style: T.displayL, maxLines: 1, overflow: TextOverflow.ellipsis)),
                                  if (s != null) ...[
                                    const SizedBox(height: 6),
                                    Text(sportKindLabel(s), style: T.label.copyWith(color: C.paper.withValues(alpha: .85))),
                                  ],
                                ]),
                              ),
                            ])
                          // no photo: the name itself is the cover (one name, cropped by the frame); the kind goes below
                          : _TypeCover(name: name, band: Era.cycle(idx < 0 ? 0 : idx)),
                    ),
                  ),
                ),
              ),
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(Sp.gutter, 16, Sp.gutter, 0),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    if (s != null && Photos.header(sportId) == null) ...[
                      Text(sportKindLabel(s), style: T.label.copyWith(color: C.muted)),
                      const SizedBox(height: 8),
                    ],
                    if ((s?.blurb ?? '').isNotEmpty) Text(s!.blurb, style: T.body),
                    if ((s?.venue ?? '').isNotEmpty) ...[
                      const SizedBox(height: 8),
                      Row(children: [
                        const Icon(Icons.place_rounded, size: 18, color: C.muted),
                        const SizedBox(width: 6),
                        Expanded(child: Text(s!.venue, style: T.bodyS.copyWith(color: C.muted))),
                      ]),
                    ],
                  ]),
                ),
              ),
              if (all.isEmpty)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(Sp.gutter, 28, Sp.gutter, 8),
                    child: Text('$name fixtures appear here once they are published.', style: T.body.copyWith(color: C.muted)),
                  ),
                ),
              if (coming.isNotEmpty) ...[
                const SliverToBoxAdapter(child: SizedBox(height: 20)),
                SliverToBoxAdapter(child: _Heading(coming.any((f) => f.isLive) ? 'On now and coming up' : 'Coming up')),
                SliverList.builder(itemCount: coming.length, itemBuilder: (context, i) => FixtureRow(coming[i].id, showSport: false, showDay: true)),
              ],
              if (done.isNotEmpty) ...[
                const SliverToBoxAdapter(child: SizedBox(height: 16)),
                const SliverToBoxAdapter(child: _Heading('Results')),
                SliverList.builder(itemCount: done.length, itemBuilder: (context, i) => FixtureRow(done[i].id, showSport: false, showDay: true)),
              ],
            ],
          );
        },
      ),
    );
  }
}

/// The typographic header: the sport's name in Barlow 800, as large as the frame allows (two lines for a two-word
/// name when that is bigger), paper on ink2, set on the bottom edge so the frame crops the foot of the letters; a 4 px
/// era band on top. It is the sheet's title.
class _TypeCover extends StatelessWidget {
  const _TypeCover({required this.name, required this.band});
  final String name;
  final Color band;

  static const _max = 150.0, _height = .8;

  static double _widest(String text, double size) {
    var w = 0.0;
    for (final line in text.split('\n')) {
      final tp = TextPainter(
        text: TextSpan(text: line, style: T.displayXL.copyWith(fontSize: size, height: _height, letterSpacing: -2)),
        textDirection: TextDirection.ltr,
        maxLines: 1,
      )..layout();
      w = w > tp.width ? w : tp.width;
      tp.dispose();
    }
    return w;
  }

  @override
  Widget build(BuildContext context) => LayoutBuilder(builder: (context, box) {
        final width = box.maxWidth - 32, height = box.maxHeight - 28;
        // the biggest size at which the name fits the width, on one line or (two words or more) two
        double fit(String text, int lines) {
          final s = _max * width / _widest(text, _max);
          return s.clamp(0.0, (height / (lines * _height)).clamp(0.0, _max));
        }
        final words = name.trim().split(RegExp(r'\s+'));
        var text = name, size = fit(name, 1);
        if (words.length > 1) {
          final mid = (words.length / 2).ceil();
          final two = '${words.take(mid).join(' ')}\n${words.skip(mid).join(' ')}';
          final s2 = fit(two, 2);
          if (s2 > size * 1.15) {
            text = two;
            size = s2;
          }
        }
        return Stack(fit: StackFit.expand, children: [
          const ColoredBox(color: C.ink2),
          Positioned(
            left: 14,
            right: 0,
            bottom: -size * .07, // crop the foot of the letters a touch
            child: Semantics(
              header: true,
              label: name,
              excludeSemantics: true,
              child: Text(text, softWrap: false, textScaler: TextScaler.noScaling,
                  style: T.displayXL.copyWith(fontSize: size, height: _height, letterSpacing: -2, color: C.paper)),
            ),
          ),
          Positioned(left: 0, right: 0, top: 0, height: 4, child: ColoredBox(color: band)),
        ]);
      });
}

class _Heading extends StatelessWidget {
  const _Heading(this.text);
  final String text;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(Sp.gutter, 0, Sp.gutter, 4),
        child: Semantics(header: true, child: FixedText(text, style: T.displayS)),
      );
}

/// The sticky footer: "Register", or "Registered · Interested" once you are in. When "Registered" swaps in under the
/// thumb (a Register sheet has just closed), it ignores taps for a moment, so a fast double tap on Confirm can't open
/// the registration (with Withdraw in the same spot).
class _Footer extends StatefulWidget {
  const _Footer({required this.sportId, required this.name, this.reg});
  final String sportId, name;
  final Registration? reg;

  @override
  State<_Footer> createState() => _FooterState();
}

class _FooterState extends State<_Footer> {
  /// How long "Registered" ignores taps once this sheet is back on top.
  static const _settle = Duration(milliseconds: 600);
  Timer? _armTimer;
  bool _armed = true;

  static bool _registered(Registration? r) => r != null && r.active;

  @override
  void didUpdateWidget(_Footer old) {
    super.didUpdateWidget(old);
    if (_registered(widget.reg) && !_registered(old.reg)) {
      _armed = false;
      _armTimer?.cancel();
      _waitForTop();
    }
  }

  /// The registration usually lands while the Register sheet still covers this one; the settle window starts once
  /// this sheet is the top route again (a popping route already lets taps through to it).
  void _waitForTop() {
    _armTimer = Timer(const Duration(milliseconds: 50), () {
      if (!mounted) return;
      if (!(ModalRoute.of(context)?.isCurrent ?? true)) return _waitForTop();
      _armTimer = Timer(_settle, () {
        if (mounted) setState(() => _armed = true);
      });
    });
  }

  @override
  void dispose() {
    _armTimer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final r = widget.reg;
    final name = widget.name, sportId = widget.sportId;
    final Widget child;
    if (r != null && r.active) {
      final c = statusColors(r.status);
      child = AbsorbPointer(
        key: const ValueKey('registered'),
        absorbing: !_armed, // swallow the tap (an ignored one would fall through to the outgoing Register button)
        child: Pressable(
          onTap: () => Routes.openRegistration(r.id),
          semanticLabel: 'Registered, ${r.status.label}. Details',
          excludeSemantics: true,
          child: Container(
            height: 56,
            padding: const EdgeInsets.only(left: 20, right: 16),
            decoration: const ShapeDecoration(color: C.ink4, shape: StadiumBorder()),
            child: Row(children: [
              const Icon(Icons.check_circle_rounded, size: 20, color: C.clay),
              const SizedBox(width: 10),
              Text('Registered', style: T.label.copyWith(fontSize: 15)),
              Text(' · ', style: T.label.copyWith(fontSize: 15, color: C.muted)),
              Expanded(child: Text(r.status.label, style: T.label.copyWith(fontSize: 15, color: c.word == C.muted ? C.paper.withValues(alpha: .8) : c.word))),
              const Icon(Icons.chevron_right_rounded, size: 22, color: C.muted),
            ]),
          ),
        ),
      );
    } else {
      child = UButton.primary(
        r == null ? 'Register' : 'Register again',
        key: const ValueKey('register'),
        semanticLabel: r == null ? 'Register for $name' : 'Register for $name again',
        onPressed: () => Routes.openRegister(sportId),
      );
    }
    return AnimatedSwitcher(
      duration: Motion.of(context).reduced ? Dur.reducedFade : Dur.base,
      switchInCurve: Ease.emphasized,
      transitionBuilder: (c, a) => FadeTransition(
        opacity: a,
        child: ScaleTransition(scale: Tween(begin: .96, end: 1.0).animate(a), child: c),
      ),
      // the outgoing button is only a fade: it never takes a tap
      layoutBuilder: (current, previous) => Stack(alignment: Alignment.center, children: [
        for (final p in previous) IgnorePointer(child: p),
        if (current != null) IgnorePointer(ignoring: false, child: current), // same wrapper, so its state survives the swap
      ]),
      child: child,
    );
  }
}
