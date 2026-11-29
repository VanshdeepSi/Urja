import 'dart:async';
import 'package:material_ui/material_ui.dart';
import 'api.dart';
import 'auth.dart';
import 'theme.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await Api.instance.load();
  await Auth.init();
  runApp(const UrjaApp());
}

class UrjaApp extends StatelessWidget {
  const UrjaApp({super.key});
  @override
  Widget build(BuildContext context) =>
      MaterialApp(title: 'URJA 2027', debugShowCheckedModeBanner: false, theme: U.theme(), home: const Shell());
}

// ---------------------------------------------------------------- shell: four tabs
class Shell extends StatefulWidget {
  const Shell({super.key});
  @override
  State<Shell> createState() => _ShellState();
}

class _ShellState extends State<Shell> {
  int tab = 0;
  static const tabs = [('Home', Icons.home_rounded), ('Events', Icons.sports_rounded), ('Live', Icons.sensors_rounded), ('Pass', Icons.confirmation_number_rounded)];
  @override
  Widget build(BuildContext context) {
    final pages = [HomePage(onOpenLive: () => setState(() => tab = 2)), const EventsPage(), const LivePage(), const PassPage()];
    return Scaffold(
      body: AnimatedSwitcher(duration: const Duration(milliseconds: 280), switchInCurve: Curves.easeOutCubic, child: KeyedSubtree(key: ValueKey(tab), child: pages[tab])),
      bottomNavigationBar: _Dock(tab: tab, onTap: (i) => setState(() => tab = i)),
    );
  }
}

class _Dock extends StatelessWidget {
  const _Dock({required this.tab, required this.onTap});
  final int tab;
  final ValueChanged<int> onTap;
  @override
  Widget build(BuildContext context) => SafeArea(
        child: Container(
          margin: const EdgeInsets.fromLTRB(16, 0, 16, 12),
          padding: const EdgeInsets.all(6),
          decoration: BoxDecoration(color: U.ink2, borderRadius: BorderRadius.circular(22), border: Border.all(color: U.line)),
          child: Row(children: [
            for (var i = 0; i < _ShellState.tabs.length; i++)
              Expanded(
                child: GestureDetector(
                  onTap: () => onTap(i),
                  behavior: HitTestBehavior.opaque,
                  child: AnimatedContainer(
                    duration: const Duration(milliseconds: 260),
                    curve: Curves.easeOutCubic,
                    padding: const EdgeInsets.symmetric(vertical: 10),
                    decoration: BoxDecoration(color: i == tab ? U.eras[i].color : Colors.transparent, borderRadius: BorderRadius.circular(16)),
                    child: Column(mainAxisSize: MainAxisSize.min, children: [
                      Icon(_ShellState.tabs[i].$2, size: 20, color: i == tab ? U.ink : U.muted),
                      const SizedBox(height: 2),
                      Text(_ShellState.tabs[i].$1.toUpperCase(), style: U.label(11, color: i == tab ? U.ink : U.muted)),
                    ]),
                  ),
                ),
              ),
          ]),
        ),
      );
}

// ---------------------------------------------------------------- home
class HomePage extends StatefulWidget {
  const HomePage({super.key, required this.onOpenLive});
  final VoidCallback onOpenLive;
  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  final pager = PageController(viewportFraction: .82);
  late Future<List<Fixture>> fixtures = Api.instance.fixtures();
  @override
  Widget build(BuildContext context) => SafeArea(
        bottom: false,
        child: RefreshIndicator(
          onRefresh: () async => setState(() => fixtures = Api.instance.fixtures()),
          child: ListView(padding: const EdgeInsets.only(bottom: 24), children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 16, 20, 4),
              child: Row(children: [
                const _Mark(size: 22),
                const SizedBox(width: 10),
                Text('URJA', style: U.display(22)),
                const SizedBox(width: 6),
                Text('2027', style: U.mono(11)),
              ]),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 18, 20, 14),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('The Evolution of', style: U.body(22, color: U.paper.withValues(alpha: .85)).copyWith(fontStyle: FontStyle.italic)),
                Text('INDIAN SPORTS', style: U.display(52)),
              ]),
            ),
            SizedBox(
              height: 300,
              child: PageView.builder(
                controller: pager,
                itemCount: U.eras.length,
                itemBuilder: (context, i) => AnimatedBuilder(
                  animation: pager,
                  builder: (context, child) {
                    final page = pager.hasClients && pager.position.haveDimensions ? pager.page! : 0.0;
                    final d = (page - i).abs().clamp(0.0, 1.0);
                    return Transform.scale(scale: 1 - d * .08, child: Opacity(opacity: 1 - d * .35, child: child));
                  },
                  child: _EraCard(era: U.eras[i], n: i + 1),
                ),
              ),
            ),
            const SizedBox(height: 26),
            _SectionTitle('Live now', color: U.live),
            FutureBuilder(
              future: fixtures,
              builder: (context, s) {
                if (s.hasError) return const _Offline();
                if (!s.hasData) return const _Loading();
                final live = s.data!.where((f) => f.isLive).toList();
                final next = s.data!.where((f) => f.status == 'scheduled').take(3).toList();
                return Column(children: [
                  if (live.isEmpty) Padding(padding: const EdgeInsets.all(20), child: Text('No match is live right now.', style: U.body(15, color: U.muted))),
                  for (final f in live) _FixtureCard(f: f, onTap: widget.onOpenLive),
                  const SizedBox(height: 18),
                  _SectionTitle('Up next', color: U.blue),
                  if (next.isEmpty) Padding(padding: const EdgeInsets.fromLTRB(20, 0, 20, 8), child: Text('The URJA 2027 schedule will appear here once it’s published.', style: U.body(15, color: U.muted))),
                  for (final f in next) _FixtureCard(f: f),
                ]);
              },
            ),
          ]),
        ),
      );
}

class _EraCard extends StatelessWidget {
  const _EraCard({required this.era, required this.n});
  final ({String id, String name, String sub, Color color}) era;
  final int n;
  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.symmetric(horizontal: 6),
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(borderRadius: BorderRadius.circular(22), border: Border.all(color: era.color.withValues(alpha: .6), width: 1.5)),
        child: Stack(fit: StackFit.expand, children: [
          Image.asset('assets/photos/${era.id}-sd.webp', fit: BoxFit.cover),
          const DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0x00000000), Color(0xE60E0C0B)], stops: [.35, 1]))),
          Positioned(
            left: 18, right: 18, bottom: 18,
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('0$n / 04', style: U.mono(11, color: era.color)),
              const SizedBox(height: 4),
              Text(era.name, style: U.display(44)),
              Text(era.sub, style: U.body(17, color: U.paper.withValues(alpha: .85)).copyWith(fontStyle: FontStyle.italic)),
            ]),
          ),
        ]),
      );
}

// ---------------------------------------------------------------- events
class EventsPage extends StatelessWidget {
  const EventsPage({super.key});
  @override
  Widget build(BuildContext context) => SafeArea(
        bottom: false,
        child: FutureBuilder(
          future: Api.instance.sports(),
          builder: (context, s) => CustomScrollView(slivers: [
            SliverToBoxAdapter(child: Padding(padding: const EdgeInsets.fromLTRB(20, 24, 20, 18), child: Text('NINE SPORTS.\nONE ARENA.', style: U.display(46)))),
            if (s.hasError) const SliverToBoxAdapter(child: _Offline()),
            if (!s.hasData && !s.hasError) const SliverToBoxAdapter(child: _Loading()),
            if (s.hasData)
              SliverPadding(
                padding: const EdgeInsets.symmetric(horizontal: 14),
                sliver: SliverGrid.count(crossAxisCount: 2, mainAxisSpacing: 10, crossAxisSpacing: 10, childAspectRatio: .95, children: [
                  for (final (i, sp) in s.data!.indexed)
                    Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(color: U.ink2, borderRadius: BorderRadius.circular(18), border: Border.all(color: U.line)),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Container(width: 26, height: 4, color: U.eras[i % 4].color),
                        const Spacer(),
                        Text(sp.name.toUpperCase(), style: U.display(26)),
                        const SizedBox(height: 4),
                        Text(sp.venue, style: U.body(12.5, color: U.muted)),
                        Text(sp.kind == 'both' ? 'Team & individual' : sp.kind[0].toUpperCase() + sp.kind.substring(1), style: U.mono(10, color: U.eras[i % 4].color)),
                      ]),
                    ),
                ]),
              ),
            const SliverToBoxAdapter(child: SizedBox(height: 24)),
          ]),
        ),
      );
}

// ---------------------------------------------------------------- live: scores refresh every 10 s (WebSockets come with the live backend)
class LivePage extends StatefulWidget {
  const LivePage({super.key});
  @override
  State<LivePage> createState() => _LivePageState();
}

class _LivePageState extends State<LivePage> {
  List<Fixture>? list;
  Object? error;
  Timer? timer;
  @override
  void initState() {
    super.initState();
    _load();
    timer = Timer.periodic(const Duration(seconds: 10), (_) => _load());
  }

  Future<void> _load() async {
    try {
      final l = await Api.instance.fixtures();
      if (mounted) setState(() { list = l; error = null; });
    } catch (e) {
      if (mounted) setState(() => error = e);
    }
  }

  @override
  void dispose() { timer?.cancel(); super.dispose(); }

  @override
  Widget build(BuildContext context) => SafeArea(
        bottom: false,
        child: ListView(padding: const EdgeInsets.only(bottom: 24), children: [
          Padding(padding: const EdgeInsets.fromLTRB(20, 24, 20, 8), child: Text('THE MATCH DESK', style: U.display(44))),
          Padding(padding: const EdgeInsets.fromLTRB(20, 0, 20, 16), child: Text('Scores update by themselves while you watch.', style: U.body(14, color: U.muted))),
          if (error != null && list == null) const _Offline(),
          if (list == null && error == null) const _Loading(),
          if (list != null && list!.isEmpty)
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 24, 20, 0),
              child: Text('No fixtures yet. The schedule appears here as soon as the organisers publish it, and scores update live.', style: U.body(15, color: U.muted)),
            ),
          for (final f in list ?? <Fixture>[]) _FixtureCard(f: f, big: f.isLive),
        ]),
      );
}

// ---------------------------------------------------------------- pass: your account, points and stamp card
class PassPage extends StatefulWidget {
  const PassPage({super.key});
  @override
  State<PassPage> createState() => _PassPageState();
}

class _PassPageState extends State<PassPage> {
  Map<String, dynamic>? me;
  bool busy = false;
  @override
  void initState() { super.initState(); _load(); }

  Future<void> _load() async {
    if (!Api.instance.signedIn) { setState(() => me = null); return; }
    try {
      final m = await Api.instance.me();
      if (mounted) setState(() => me = m);
    } on ApiException catch (e) {
      if (e.status == 401) await Auth.signOut();
      if (mounted) setState(() => me = null);
    } catch (_) {}
  }

  Future<void> _signIn() async {
    if (!Auth.available) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Sign in with Google from the URJA app on your phone, or on urja.athrv.dev.')));
      return;
    }
    setState(() => busy = true);
    try {
      if (await Auth.signIn()) await _load();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Sign-in didn’t go through. Please try again.')));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = me?['user'] as Map<String, dynamic>?;
    final stamps = ((me?['stamps'] as List?) ?? const []).cast<String>();
    final regs = (me?['registrations'] as List?) ?? const [];
    return SafeArea(
      bottom: false,
      child: RefreshIndicator(
        onRefresh: _load,
        child: ListView(padding: const EdgeInsets.all(20), children: [
          Text('COLLECT\nALL FOUR.', style: U.display(46)),
          const SizedBox(height: 10),
          Text(user == null ? 'Your fest pass and stamp card. A volunteer scans it at each era to stamp it.' : 'Hi ${user['name'].toString().split(' ').first}. Show this pass at each era to collect its stamp.',
              style: U.body(15, color: U.muted)),
          const SizedBox(height: 22),
          Container(
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(color: const Color(0xFFF1ECDC), borderRadius: BorderRadius.circular(18)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                const _Mark(size: 18, dark: true), const SizedBox(width: 8), Text('URJA 2027', style: U.display(20, color: U.ink)),
                const Spacer(),
                if (me != null) Text('${me!['points']} PTS', style: U.display(20, color: U.ink)),
              ]),
              if (user != null) ...[
                const SizedBox(height: 14),
                Text('HOLDER', style: U.mono(10, color: U.ink.withValues(alpha: .55))),
                Text(user['name'].toString().toUpperCase(), style: U.display(28, color: U.ink)),
                if (user['isThapar'] == true) Text('Thapar Institute', style: U.body(12, color: U.ink.withValues(alpha: .6))),
              ],
              const SizedBox(height: 18),
              Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
                for (final e in U.eras)
                  AnimatedContainer(
                    duration: const Duration(milliseconds: 400),
                    width: 62, height: 62,
                    decoration: BoxDecoration(shape: BoxShape.circle,
                        color: stamps.contains(e.id) ? e.color.withValues(alpha: .18) : null,
                        border: Border.all(color: stamps.contains(e.id) ? e.color : U.ink.withValues(alpha: .3), width: stamps.contains(e.id) ? 3 : 1.5)),
                    alignment: Alignment.center,
                    child: Text(e.name, style: U.label(10, color: stamps.contains(e.id) ? e.color : U.ink.withValues(alpha: .45))),
                  ),
              ]),
              const SizedBox(height: 20),
              SizedBox(
                width: double.infinity,
                child: user == null
                    ? FilledButton(
                        style: FilledButton.styleFrom(backgroundColor: U.ink, foregroundColor: U.paper, padding: const EdgeInsets.symmetric(vertical: 16), shape: const StadiumBorder()),
                        onPressed: busy ? null : _signIn,
                        child: Text(busy ? 'SIGNING IN…' : 'SIGN IN WITH GOOGLE', style: U.label(14, color: U.paper)),
                      )
                    : OutlinedButton(
                        style: OutlinedButton.styleFrom(foregroundColor: U.ink, side: BorderSide(color: U.ink.withValues(alpha: .4)), padding: const EdgeInsets.symmetric(vertical: 14), shape: const StadiumBorder()),
                        onPressed: () async { await Auth.signOut(); await _load(); },
                        child: Text('SIGN OUT', style: U.label(13, color: U.ink)),
                      ),
              ),
            ]),
          ),
          if (regs.isNotEmpty) ...[
            const SizedBox(height: 26),
            _SectionTitle('Registered for', color: U.indigo),
            for (final r in regs)
              Padding(padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 6), child: Text((r['sportId'] as String).toUpperCase(), style: U.display(22))),
          ],
        ]),
      ),
    );
  }
}

// ---------------------------------------------------------------- shared pieces
class _FixtureCard extends StatelessWidget {
  const _FixtureCard({required this.f, this.onTap, this.big = false});
  final Fixture f;
  final VoidCallback? onTap;
  final bool big;
  @override
  Widget build(BuildContext context) {
    final t = TimeOfDay.fromDateTime(f.startsAt).format(context);
    return GestureDetector(
      onTap: onTap,
      child: Container(
        margin: const EdgeInsets.fromLTRB(16, 0, 16, 10),
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(color: U.ink2, borderRadius: BorderRadius.circular(18), border: Border.all(color: f.isLive ? U.live.withValues(alpha: .55) : U.line)),
        child: Row(children: [
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                if (f.isLive) ...[const _Pulse(), const SizedBox(width: 6), Text('LIVE', style: U.label(11, color: U.live)), const SizedBox(width: 10)],
                Text('${f.sportId.toUpperCase()} · ${f.stage}', style: U.mono(10)),
              ]),
              const SizedBox(height: 6),
              Text(f.title.toUpperCase(), style: U.display(big ? 28 : 22)),
              const SizedBox(height: 4),
              Text(f.isLive ? f.venue : '$t · ${f.venue}', style: U.body(12.5, color: U.muted)),
            ]),
          ),
          if (f.hasTeams && f.status != 'scheduled') Text('${f.homeScore}–${f.awayScore}', style: U.display(big ? 40 : 30, color: f.isLive ? U.paper : U.muted)),
        ]),
      ),
    );
  }
}

class _Pulse extends StatefulWidget {
  const _Pulse();
  @override
  State<_Pulse> createState() => _PulseState();
}

class _PulseState extends State<_Pulse> with SingleTickerProviderStateMixin {
  late final c = AnimationController(vsync: this, duration: const Duration(milliseconds: 1600))..repeat();
  @override
  void dispose() { c.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) => FadeTransition(
        opacity: Tween(begin: 1.0, end: .25).animate(CurvedAnimation(parent: c, curve: Curves.easeInOut)),
        child: Container(width: 8, height: 8, decoration: const BoxDecoration(color: U.live, shape: BoxShape.circle)),
      );
}

class _SectionTitle extends StatelessWidget {
  const _SectionTitle(this.text, {required this.color});
  final String text;
  final Color color;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
        child: Row(children: [Container(width: 18, height: 3, color: color), const SizedBox(width: 10), Text(text.toUpperCase(), style: U.label(15, color: U.paper))]),
      );
}

class _Mark extends StatelessWidget {
  const _Mark({required this.size, this.dark = false});
  final double size;
  final bool dark;
  @override
  Widget build(BuildContext context) => SizedBox(
        width: size, height: size,
        child: Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, crossAxisAlignment: CrossAxisAlignment.end, children: [
          for (final (c, h) in [(U.clay, .7), (U.indigo, 1.0), (U.gold, .75)])
            Transform(transform: Matrix4.skewX(-.35), child: Container(width: size * .2, height: size * h, color: c)),
        ]),
      );
}

class _Loading extends StatelessWidget {
  const _Loading();
  @override
  Widget build(BuildContext context) => const Padding(padding: EdgeInsets.all(32), child: Center(child: CircularProgressIndicator(strokeWidth: 2)));
}

class _Offline extends StatelessWidget {
  const _Offline();
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.all(20),
        child: Text('Can’t reach the URJA server. Pull to retry.', style: U.body(14, color: U.muted)),
      );
}
