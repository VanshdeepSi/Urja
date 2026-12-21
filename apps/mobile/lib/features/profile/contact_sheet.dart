// ContactSheet (APP_DESIGN.md §6.6) → POST /v1/messages, prefilled. Signed in, the reply address is your account's
// (shown masked); signed out, you type one. A topic chip, the message, Send. The name is remembered on this device.
import 'package:material_ui/material_ui.dart';
import '../../app/site_links.dart';
import '../../core/format.dart';
import '../../core/haptics.dart';
import '../../core/motion.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../data/api.dart';
import '../../data/cache.dart';
import '../../data/store.dart';
import '../../ui/buttons.dart';
import '../../ui/pressable.dart';
import '../../ui/shake.dart';
import '../../ui/sheet_scaffold.dart';
import 'sheet_footer.dart';

const contactTopics = ['Participation', 'Your pass', 'Predictions', 'Something else'];

class ContactSheet extends StatefulWidget {
  const ContactSheet({super.key});
  @override
  State<ContactSheet> createState() => _ContactSheetState();
}

class _ContactSheetState extends State<ContactSheet> {
  late final AppStore store = AppScope.of(context);
  final _name = TextEditingController(), _email = TextEditingController(), _body = TextEditingController();
  String _topic = contactTopics.first;
  bool _init = false, _busy = false, _sent = false, _tried = false, _otherEmail = false;
  String? _error;
  int _shakes = 0;

  String? get _accountEmail => store.signedIn ? (store.me.value?.user.email ?? store.session.value.user?.email) : null;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_init) return;
    _init = true;
    final user = store.me.value?.user ?? store.session.value.user;
    _name.text = store.cache.getString(PrefKeys.contactName) ?? user?.name ?? '';
  }

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _body.dispose();
    super.dispose();
  }

  String get _replyTo => (!_otherEmail && _accountEmail != null) ? _accountEmail! : _email.text.trim().toLowerCase();

  ({String? name, String? email, String? body}) get _errors => (
        name: _name.text.trim().isEmpty ? 'Add your name' : null,
        email: !Fmt.isValidEmail(_replyTo) ? 'Add an email the organisers can reply to' : null,
        body: _body.text.trim().length < 5 ? 'Write a few words (at least 5 characters)' : null,
      );

  Future<void> _send() async {
    if (_busy) return;
    setState(() => _tried = true);
    final e = _errors;
    if (e.name != null || e.email != null || e.body != null) {
      Haptics.light();
      setState(() => _shakes++);
      // bring the field lines into view (the message is last, often below the fold)
      WidgetsBinding.instance.addPostFrameCallback((_) {
        final c = SheetScope.maybeOf(context)?.controller;
        if (c != null && c.hasClients && e.body != null) {
          c.animateTo(c.position.maxScrollExtent, duration: Dur.slow, curve: Ease.emphasized);
        }
      });
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await store.api.sendMessage(name: _name.text.trim(), email: _replyTo, topic: _topic, body: _body.text.trim());
      store.cache.setString(PrefKeys.contactName, _name.text.trim());
      if (!mounted) return;
      Haptics.medium();
      setState(() {
        _busy = false;
        _sent = true;
      });
    } on OfflineException {
      _fail("You're offline. Your message is still here; send it when you're connected.");
    } on ApiException {
      _fail("Couldn't send. Check the fields and try again.");
    } catch (_) {
      _fail("Couldn't send. Try again in a moment.");
    }
  }

  void _fail(String m) {
    if (!mounted) return;
    setState(() {
      _busy = false;
      _error = m;
      _shakes++;
    });
  }

  @override
  Widget build(BuildContext context) {
    final reduced = Motion.of(context).reduced;
    return SheetScaffold(
      title: _sent ? 'Message sent' : 'Contact & FAQs',
      subtitle: _sent ? null : 'Questions about entries, your pass or results.',
      padding: footerSheetPadding,
      footer: FadingFooter(
        child: _sent
          ? UButton.primary('Done', onPressed: () => Navigator.of(context).pop())
          : Shake(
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
                UButton.primary('Send', icon: Icons.send_rounded, busy: _busy, onPressed: _send),
              ]),
            ),
      ),
      child: AnimatedSwitcher(
        duration: reduced ? Dur.reducedFade : Dur.slow,
        switchInCurve: Ease.emphasized,
        child: _sent ? _done() : _form(),
      ),
    );
  }

  Widget _done() => Column(key: const ValueKey('sent'), crossAxisAlignment: CrossAxisAlignment.start, children: [
        const SizedBox(height: 8),
        Icon(Icons.mark_email_read_rounded, size: 40, color: Accent.of(context)),
        const SizedBox(height: 16),
        Text('The organisers have your message. Replies go to ${Fmt.maskEmail(_replyTo)}.', style: T.body),
      ]);

  Widget _form() {
    final e = _tried ? _errors : (name: null, email: null, body: null);
    final account = _accountEmail;
    return Column(key: const ValueKey('form'), crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      UButton.secondary('Read festival FAQs', onPressed: SiteLinks.faq),
      const SizedBox(height: 16),
      _Label('Topic'),
      const SizedBox(height: 8),
      Wrap(spacing: 8, runSpacing: 8, children: [
        for (final t in contactTopics)
          _Chip(
            label: t,
            selected: t == _topic,
            onTap: () {
              Haptics.selection();
              setState(() => _topic = t);
            },
          ),
      ]),
      const SizedBox(height: 20),
      _Label('Your name'),
      const SizedBox(height: 8),
      _Input(controller: _name, hint: 'Name', error: e.name, onChanged: () => setState(() {}), capitalization: TextCapitalization.words, maxLength: 80),
      const SizedBox(height: 20),
      _Label('Replies go to'),
      const SizedBox(height: 8),
      if (account != null && !_otherEmail)
        Container(
          height: 52,
          padding: const EdgeInsets.only(left: 14, right: 4),
          decoration: ShapeDecoration(color: C.ink2, shape: R.chipShape),
          child: Row(children: [
            Icon(Icons.alternate_email_rounded, size: 20, color: C.muted),
            const SizedBox(width: 10),
            Expanded(child: Text(Fmt.maskEmail(account), style: T.body)),
            UButton.text('Use another', color: C.muted, onPressed: () => setState(() => _otherEmail = true)),
          ]),
        )
      else
        _Input(controller: _email, hint: 'you@example.com', error: e.email, onChanged: () => setState(() {}), keyboard: TextInputType.emailAddress),
      const SizedBox(height: 20),
      _Label('Message'),
      const SizedBox(height: 8),
      _Input(controller: _body, hint: 'How can the organisers help?', error: e.body, onChanged: () => setState(() {}), lines: 5, maxLength: 3000, capitalization: TextCapitalization.sentences),
    ]);
  }
}

class _Label extends StatelessWidget {
  const _Label(this.text);
  final String text;
  @override
  Widget build(BuildContext context) => Text(text, style: T.label.copyWith(color: C.muted));
}

class _Chip extends StatelessWidget {
  const _Chip({required this.label, required this.selected, required this.onTap});
  final String label;
  final bool selected;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) {
    final accent = Accent.of(context);
    return Pressable(
      onTap: onTap,
      selected: selected,
      semanticLabel: label,
      excludeSemantics: true,
      child: IntrinsicWidth(
          child: AnimatedContainer(
        duration: Dur.base,
        curve: Ease.standard,
        height: 44,
        padding: const EdgeInsets.symmetric(horizontal: 16),
        alignment: Alignment.center,
        decoration: ShapeDecoration(color: selected ? accent : C.ink2, shape: R.chipShape),
        child: Text(label, style: T.label.copyWith(color: selected ? C.onAccent : C.paper)),
      )),
    );
  }
}

class _Input extends StatelessWidget {
  const _Input({required this.controller, required this.hint, this.error, required this.onChanged, this.keyboard, this.lines = 1, this.maxLength,
      this.capitalization = TextCapitalization.none});
  final TextEditingController controller;
  final String hint;
  final String? error;
  final VoidCallback onChanged;
  final TextInputType? keyboard;
  final int lines;
  final int? maxLength;
  final TextCapitalization capitalization;

  @override
  Widget build(BuildContext context) {
    final border = OutlineInputBorder(borderRadius: BorderRadius.circular(R.chip), borderSide: BorderSide.none);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      TextField(
        controller: controller,
        onChanged: (_) => onChanged(),
        keyboardType: lines > 1 ? TextInputType.multiline : keyboard,
        minLines: lines,
        maxLines: lines > 1 ? 10 : 1,
        maxLength: maxLength,
        autocorrect: keyboard != TextInputType.emailAddress,
        textCapitalization: capitalization,
        style: T.body,
        cursorColor: Accent.of(context),
        decoration: InputDecoration(
          hintText: hint,
          counterText: '',
          filled: true,
          fillColor: C.ink2,
          contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 15),
          border: border,
          enabledBorder: border,
          focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(R.chip), borderSide: BorderSide(color: Accent.of(context).withValues(alpha: .7), width: 1.5)),
        ),
      ),
      if (error != null)
        Padding(
          padding: const EdgeInsets.only(top: 6, left: 2),
          child: Row(children: [
            Icon(Icons.error_outline_rounded, size: 16, color: C.clay),
            const SizedBox(width: 6),
            Expanded(child: Text(error!, style: T.bodyS)),
          ]),
        ),
    ]);
  }
}

