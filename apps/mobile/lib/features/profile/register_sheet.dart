// RegisterSheet (APP_DESIGN.md §6.6), clay. Gated by Routes.openRegister ("Sign in to register for Chess").
//   individual: "Register for Chess as Aarav Mehta?" with Confirm;
//   team: a team name plus up to 20 players (name, optional email; you are the first), then Confirm;
//   both: a segmented choice first (Individual is preselected, so it is still one tap to Confirm).
// On success: the sheet closes and the toast "Registered for Chess" shows. Registering again updates the entry.
import 'package:material_ui/material_ui.dart';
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
import '../../ui/shake.dart';
import '../../ui/sheet_scaffold.dart';
import '../../ui/toast.dart';
import 'sheet_footer.dart';

const maxMembers = 20;

/// The API's check (zod's `.email()`): dot-separated local parts (no leading, trailing or doubled dots), a host of
/// labels that don't start with a hyphen, and a TLD of two or more letters. Matching it here means an email the
/// server would reject is flagged on its field, never as a vague "try again".
final _emailRe = RegExp(r"^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$");

/// Whether the API would accept [email] (after trimming).
bool isValidEmail(String email) => _emailRe.hasMatch(email.trim());

/// Validation result for a team entry: a message per field (null when fine).
class TeamErrors {
  const TeamErrors({this.team, this.members = const {}, this.emails = const {}, this.form});
  final String? team;
  /// Player index → message (name).
  final Map<int, String> members;
  /// Player index → message (email).
  final Map<int, String> emails;
  /// Whole-form message (no players, too many).
  final String? form;
  bool get ok => team == null && members.isEmpty && emails.isEmpty && form == null;
}

/// Maps the server's zod issue paths (`teamName`, `members.2.email`) onto the form's fields.
TeamErrors serverTeamErrors(List<String> paths) {
  String? team, form;
  final names = <int, String>{}, emails = <int, String>{};
  for (final p in paths) {
    final parts = p.split('.');
    if (parts.first == 'teamName') {
      team = 'Check the team name';
    } else if (parts.first == 'members' && parts.length >= 3 && int.tryParse(parts[1]) != null) {
      final i = int.parse(parts[1]);
      if (parts[2] == 'email') {
        emails[i] = "That email doesn't look right";
      } else {
        names[i] = 'Check this name';
      }
    } else {
      form = 'Check the players, then confirm again.';
    }
  }
  if (team == null && names.isEmpty && emails.isEmpty) form ??= 'Check the team name, player names and emails, then confirm again.';
  return TeamErrors(team: team, members: names, emails: emails, form: form);
}

/// Mirrors the API (POST /v1/registrations): team name 1–60, 1–20 players, names 1–80, emails optional but valid.
TeamErrors validateTeam(String teamName, List<Member> members) {
  final t = teamName.trim();
  String? team;
  if (t.isEmpty) {
    team = 'Give your team a name';
  } else if (t.length > 60) {
    team = 'Keep the team name under 60 characters';
  }
  final names = <int, String>{}, emails = <int, String>{};
  for (var i = 0; i < members.length; i++) {
    final n = members[i].name.trim();
    if (n.isEmpty) {
      names[i] = 'Add a name, or remove this player';
    } else if (n.length > 80) {
      names[i] = 'That name is too long';
    }
    final e = members[i].email?.trim() ?? '';
    if (e.isNotEmpty && !isValidEmail(e)) emails[i] = "That email doesn't look right";
  }
  String? form;
  if (members.isEmpty) form = 'Add at least one player';
  if (members.length > maxMembers) form = 'A team can have up to $maxMembers players';
  return TeamErrors(team: team, members: names, emails: emails, form: form);
}

enum _Mode { individual, team }

class RegisterSheet extends StatefulWidget {
  const RegisterSheet({super.key, required this.sportId});
  final String sportId;
  @override
  State<RegisterSheet> createState() => _RegisterSheetState();
}

class _Player {
  _Player({String name = '', String email = '', this.you = false})
      : name = TextEditingController(text: name),
        email = TextEditingController(text: email);
  final TextEditingController name, email;
  /// The signed-in user (shown with a masked email, not editable).
  final bool you;
  final key = UniqueKey();
  void dispose() {
    name.dispose();
    email.dispose();
  }
}

class _RegisterSheetState extends State<RegisterSheet> {
  late final AppStore store = AppScope.of(context);
  final _team = TextEditingController();
  /// The college the team represents (once confirmed by the organisers, the team plays as this college).
  final _college = TextEditingController();
  final _players = <_Player>[];
  _Mode _mode = _Mode.individual;
  bool _busy = false, _tried = false, _init = false, _done = false;
  /// The entry as the sheet opened. After a successful Confirm the sheet keeps showing this while it slides away
  /// (otherwise its title would flip to "You're registered" mid-exit).
  Registration? _openedWith;
  String? _error;
  int _shakes = 0;

  Sport? get _sport => store.sport(widget.sportId);
  String get _name => _sport?.name ?? 'this sport';

  /// The form is filled from the account once it is known, and the mode from the sport once it is known (a deep link
  /// can open this before either has loaded); the sheet follows both as they arrive.
  bool _seeded = false, _modeSettled = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_init) return;
    _init = true;
    _seed();
    _settleMode();
    store.sports.addListener(_onData);
    store.me.addListener(_onData);
    store.meLoad.addListener(_onData);
  }

  void _onData() {
    if (!mounted) return;
    setState(() {
      _seed();
      _settleMode();
    });
  }

  void _seed() {
    if (_seeded) return;
    final me = store.me.value;
    // signed in, the account (with any existing entry) is on its way unless it failed to load
    if (me == null && store.signedIn && store.meLoad.value != Load.error) return;
    final user = me?.user ?? store.session.value.user;
    if (user == null) return;
    _seeded = true;
    final existing = me?.registrationFor(widget.sportId);
    _openedWith = existing;
    _college.text = existing?.college ?? user.college ?? '';
    if (existing != null && (existing.teamName ?? '').isNotEmpty) {
      _mode = _Mode.team;
      _modeSettled = true;
      _team.text = existing.teamName!;
      for (final m in existing.members) {
        final isYou = m.email?.toLowerCase() == user.email.toLowerCase();
        _players.add(_Player(name: m.name, email: isYou ? user.email : (m.email ?? ''), you: isYou));
      }
    }
    if (!_players.any((p) => p.you)) _players.insert(0, _Player(name: user.name, email: user.email, you: true));
    if (_players.length < 2) _players.add(_Player());
  }

  void _settleMode() {
    if (_modeSettled) return;
    final s = _sport;
    if (s == null) return;
    _modeSettled = true;
    _mode = s.isTeam ? _Mode.team : _Mode.individual;
  }

  @override
  void dispose() {
    store.sports.removeListener(_onData);
    store.me.removeListener(_onData);
    store.meLoad.removeListener(_onData);
    _team.dispose();
    _college.dispose();
    for (final p in _players) {
      p.dispose();
    }
    super.dispose();
  }

  List<Member> get _members => [
        for (final p in _players)
          if (p.you || p.name.text.trim().isNotEmpty || p.email.text.trim().isNotEmpty)
            Member(p.name.text.trim(), p.email.text.trim().isEmpty ? null : p.email.text.trim().toLowerCase()),
      ];

  TeamErrors get _errors {
    final local = validateTeam(_team.text, _members);
    final server = _server;
    if (server == null || _serverFor != _formKey) return local;
    return TeamErrors(
      team: local.team ?? server.team,
      members: {...server.members, ...local.members},
      emails: {...server.emails, ...local.emails},
      form: local.form ?? server.form,
    );
  }

  /// What the server refused on its last 400 (by zod issue path), shown while the form still holds what was sent.
  TeamErrors? _server;
  String? _serverFor;
  String get _formKey => '${_team.text.trim()}\u0000${_members.map((m) => '${m.name}\u0001${m.email ?? ''}').join('\u0000')}';

  Future<void> _confirm() async {
    if (_busy) return;
    final team = _mode == _Mode.team;
    final existing = store.me.value?.registrationFor(widget.sportId);
    final updating = existing != null && existing.active;
    if (team) {
      setState(() => _tried = true);
      if (!validateTeam(_team.text, _members).ok) {
        Haptics.light();
        setState(() => _shakes++);
        return;
      }
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await store.register(widget.sportId, teamName: team ? _team.text.trim() : null, college: team ? _college.text.trim() : null, members: team ? _members : const []);
      if (!mounted) return;
      Haptics.medium();
      setState(() => _done = true);
      Navigator.of(context).pop(true);
      final teamName = _team.text.trim();
      Toast.show(updating && team ? '$teamName updated' : 'Registered for $_name', icon: Icons.check_circle_rounded, iconColor: C.clay);
    } on OfflineException {
      _fail("You're offline. Try again when you're connected.");
    } on ApiException catch (e) {
      if (e.status == 400) {
        // the server refused the entry itself: retrying can't help, so point at the fields (the client check mirrors
        // the API's, so any field it can flag is now flagged)
        _tried = true;
        if (team) {
          _server = serverTeamErrors(e.issues);
          _serverFor = _formKey;
        }
        _fail(team ? 'Check the highlighted fields, then confirm again.' : "This entry wasn't accepted. Contact the organisers.");
        return;
      }
      _fail(e.status == 404 ? "This sport isn't open for registration." : "Couldn't register. Try again in a moment.");
    } catch (_) {
      _fail("Couldn't register. Try again in a moment.");
    }
  }

  void _fail(String msg) {
    if (!mounted) return;
    setState(() {
      _busy = false;
      _error = msg;
      _shakes++;
    });
  }

  @override
  Widget build(BuildContext context) {
    final s = _sport;
    final me = store.me.value;
    final user = me?.user ?? store.session.value.user;
    final existing = _done ? _openedWith : me?.registrationFor(widget.sportId);
    final updating = existing != null && existing.active;
    final team = _mode == _Mode.team;
    final title = team
        ? (updating ? 'Update your $_name team' : 'Register a team for $_name')
        : (updating ? "You're registered for $_name" : 'Register for $_name as ${user?.name ?? 'you'}?');
    final reduced = Motion.of(context).reduced;
    return Accent(
      color: C.clay,
      child: SheetScaffold(
        title: title,
        padding: footerSheetPadding,
        footer: FadingFooter(
          child: Shake(
          trigger: _shakes,
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            if (_error != null)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Row(children: [
                  Icon(Icons.error_outline_rounded, size: 20, color: C.clay),
                  const SizedBox(width: 8),
                  Expanded(child: Text(_error!, style: T.bodyS)),
                ]),
              ),
            UButton.primary(
              updating && !team ? 'Done' : (updating ? 'Save team' : 'Confirm'),
              busy: _busy && !_done,
              onPressed: updating && !team ? () => Navigator.of(context).pop() : _confirm,
            ),
          ]),
        ),
        ),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          if (s?.isBoth ?? false) ...[
            _Segmented(
              value: _mode,
              onChanged: (m) => setState(() {
                _mode = m;
                _modeSettled = true;
                _error = null;
              }),
            ),
            const SizedBox(height: 20),
          ],
          AnimatedSize(
            duration: reduced ? Dur.reducedFade : Dur.slow,
            curve: Ease.emphasized,
            alignment: Alignment.topCenter,
            child: AnimatedSwitcher(
              duration: reduced ? Dur.reducedFade : Dur.base,
              child: team
                  ? KeyedSubtree(key: const ValueKey('team'), child: _teamForm())
                  : KeyedSubtree(key: const ValueKey('solo'), child: _solo(user, existing)),
            ),
          ),
        ]),
      ),
    );
  }

  Widget _solo(User? user, Registration? existing) {
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Container(
        padding: const EdgeInsets.all(16),
        decoration: ShapeDecoration(color: C.ink2, shape: R.cardShape),
        child: Row(children: [
          Container(
            width: 44,
            height: 44,
            alignment: Alignment.center,
            decoration: BoxDecoration(shape: BoxShape.circle, color: C.ink4),
            child: FixedText(Fmt.initials(user?.name ?? ''), style: T.label.copyWith(color: C.clay, fontSize: 15)),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(user?.name ?? '', style: T.bodyStrong, maxLines: 1, overflow: TextOverflow.ellipsis),
              Text(Fmt.maskEmail(user?.email ?? ''), style: T.bodyS.copyWith(color: C.muted)),
            ]),
          ),
        ]),
      ),
      const SizedBox(height: 16),
      Text(
        existing != null && existing.active
            ? 'Your entry is ${existing.status.label.toLowerCase()}. The organisers confirm entries.'
            : "You'll show as Interested until the organisers confirm your entry.",
        style: T.bodyS.copyWith(color: C.muted),
      ),
    ]);
  }

  Widget _teamForm() {
    final errs = _tried ? _errors : const TeamErrors();
    // players who will be sent (empty rows are dropped), not the rows on screen
    final filled = _members.length;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      _Field(
        controller: _team,
        label: 'Team name',
        hint: 'e.g. Hostel J XI',
        error: errs.team,
        maxLength: 60,
        onChanged: (_) => setState(() {}),
        textCapitalization: TextCapitalization.words,
      ),
      const SizedBox(height: 16),
      _Field(
        controller: _college,
        label: 'College',
        hint: 'e.g. Thapar Institute of Engineering & Technology',
        maxLength: 120,
        textCapitalization: TextCapitalization.words,
      ),
      const SizedBox(height: 4),
      Text('Once the organisers confirm your entry, your team plays as this college.', style: T.bodyS.copyWith(color: C.muted)),
      const SizedBox(height: 20),
      Row(children: [
        // a field-level head (like "Team name"), quieter than the sheet title
        Expanded(child: Semantics(header: true, child: Text('Players', style: T.label.copyWith(color: C.muted)))),
        Text('$filled of $maxMembers', style: T.label.copyWith(color: C.muted)),
      ]),
      const SizedBox(height: 4),
      Text('Emails are optional. They help the organisers reach your team.', style: T.bodyS.copyWith(color: C.muted)),
      const SizedBox(height: 12),
      for (var i = 0; i < _players.length; i++)
        Padding(
          key: _players[i].key,
          padding: const EdgeInsets.only(bottom: 10),
          child: _PlayerCard(
            index: i,
            player: _players[i],
            nameError: errs.members[_memberIndex(i)],
            emailError: errs.emails[_memberIndex(i)],
            onRemove: _players.length > 1
                ? () => setState(() {
                      _players.removeAt(i).dispose();
                    })
                : null,
            onChanged: () => setState(() {}),
          ),
        ),
      if (errs.form != null) Padding(padding: const EdgeInsets.only(bottom: 10), child: Text(errs.form!, style: T.bodyS.copyWith(color: C.clay))),
      if (_players.length < maxMembers)
        Align(
          alignment: Alignment.centerLeft,
          child: IntrinsicWidth(
              child: UButton.secondary('Add player', icon: Icons.person_add_alt_1_rounded, onPressed: () {
            Haptics.selection();
            setState(() => _players.add(_Player()));
          })),
        ),
    ]);
  }

  /// Index of player [i] within [_members] (empty rows are skipped there).
  int _memberIndex(int i) {
    var k = 0;
    for (var j = 0; j < i; j++) {
      final p = _players[j];
      if (p.you || p.name.text.trim().isNotEmpty || p.email.text.trim().isNotEmpty) k++;
    }
    final p = _players[i];
    final included = p.you || p.name.text.trim().isNotEmpty || p.email.text.trim().isNotEmpty;
    return included ? k : -1;
  }
}

class _PlayerCard extends StatelessWidget {
  const _PlayerCard({required this.index, required this.player, this.nameError, this.emailError, this.onRemove, required this.onChanged});
  final int index;
  final _Player player;
  final String? nameError, emailError;
  final VoidCallback? onRemove;
  final VoidCallback onChanged;

  @override
  Widget build(BuildContext context) {
    final p = player;
    return Container(
      padding: const EdgeInsets.fromLTRB(14, 6, 4, 10),
      decoration: ShapeDecoration(color: C.ink2, shape: R.tileShape),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [
          Text(p.you ? 'You' : 'Player ${index + 1}', style: T.label.copyWith(color: C.muted)),
          const Spacer(),
          if (onRemove != null)
            Pressable(
              onTap: onRemove,
              semanticLabel: p.you ? 'Remove yourself' : 'Remove player ${index + 1}',
              excludeSemantics: true,
              child: SizedBox.square(dimension: 48, child: Icon(Icons.close_rounded, size: 20, color: C.muted)),
            )
          else
            const SizedBox(height: 48),
        ]),
        if (p.you)
          Padding(
            padding: const EdgeInsets.only(right: 10, bottom: 2),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(p.name.text, style: T.bodyStrong),
              Text(Fmt.maskEmail(p.email.text), style: T.bodyS.copyWith(color: C.muted)),
            ]),
          )
        else ...[
          Padding(
            padding: const EdgeInsets.only(right: 10),
            child: _Field(controller: p.name, label: 'Name', error: nameError, maxLength: 80, onChanged: (_) => onChanged(), textCapitalization: TextCapitalization.words, dense: true),
          ),
          const SizedBox(height: 8),
          Padding(
            padding: const EdgeInsets.only(right: 10),
            child: _Field(controller: p.email, label: 'Email (optional)', error: emailError, keyboard: TextInputType.emailAddress, onChanged: (_) => onChanged(), dense: true),
          ),
        ],
      ]),
    );
  }
}

/// A labelled text field on the sheet (ink4 fill, no outline; errors: a clay line under it).
class _Field extends StatelessWidget {
  const _Field({required this.controller, required this.label, this.hint, this.error, this.maxLength, this.onChanged, this.keyboard,
      this.textCapitalization = TextCapitalization.none, this.dense = false});
  final TextEditingController controller;
  final String label;
  final String? hint, error;
  final int? maxLength;
  final ValueChanged<String>? onChanged;
  final TextInputType? keyboard;
  final TextCapitalization textCapitalization;
  final bool dense;

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        if (!dense) ...[Text(label, style: T.label.copyWith(color: C.muted)), const SizedBox(height: 8)],
        TextField(
          controller: controller,
          onChanged: onChanged,
          keyboardType: keyboard,
          autocorrect: keyboard != TextInputType.emailAddress,
          textCapitalization: textCapitalization,
          maxLength: maxLength,
          style: T.body,
          cursorColor: Accent.of(context),
          decoration: InputDecoration(
            hintText: dense ? label : hint,
            counterText: '',
            filled: true,
            fillColor: dense ? C.ink3 : C.ink2,
            isDense: dense,
            contentPadding: EdgeInsets.symmetric(horizontal: 14, vertical: dense ? 13 : 16),
            border: OutlineInputBorder(borderRadius: BorderRadius.circular(R.chip), borderSide: BorderSide.none),
            enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(R.chip), borderSide: BorderSide.none),
            focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(R.chip), borderSide: BorderSide(color: Accent.of(context).withValues(alpha: .7), width: 1.5)),
          ),
        ),
        AnimatedSize(
          duration: Dur.base,
          curve: Ease.emphasized,
          child: error == null
              ? const SizedBox(width: double.infinity)
              : Padding(
                  padding: const EdgeInsets.only(top: 6, left: 2),
                  child: Row(children: [
                    Icon(Icons.error_outline_rounded, size: 16, color: C.clay),
                    const SizedBox(width: 6),
                    Expanded(child: Text(error!, style: T.bodyS)),
                  ]),
                ),
        ),
      ]);
}

/// Individual | Team, with a sliding clay pill (glide).
class _Segmented extends StatelessWidget {
  const _Segmented({required this.value, required this.onChanged});
  final _Mode value;
  final ValueChanged<_Mode> onChanged;

  @override
  Widget build(BuildContext context) {
    final accent = Accent.of(context);
    final reduced = Motion.of(context).reduced;
    return Container(
      height: 52,
      padding: const EdgeInsets.all(4),
      decoration: ShapeDecoration(color: C.ink2, shape: R.buttonShape),
      child: LayoutBuilder(builder: (context, box) {
        final w = box.maxWidth / 2;
        return Stack(children: [
          AnimatedPositioned(
            duration: reduced ? Dur.reducedFade : Dur.slow,
            curve: Ease.emphasized,
            left: value == _Mode.individual ? 0 : w,
            top: 0,
            bottom: 0,
            width: w,
            child: DecoratedBox(decoration: ShapeDecoration(color: accent, shape: R.shape(12))),
          ),
          Row(children: [
            for (final m in _Mode.values)
              Expanded(
                child: Pressable(
                  onTap: () {
                    if (m == value) return;
                    Haptics.selection();
                    onChanged(m);
                  },
                  selected: m == value,
                  semanticLabel: m == _Mode.individual ? 'Individual' : 'Team',
                  excludeSemantics: true,
                  minSize: const Size(48, 44),
                  child: Center(
                    child: AnimatedDefaultTextStyle(
                      duration: Dur.base,
                      style: T.label.copyWith(fontSize: 15, color: m == value ? C.onAccent : C.paper),
                      child: Text(m == _Mode.individual ? 'Individual' : 'Team'),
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
