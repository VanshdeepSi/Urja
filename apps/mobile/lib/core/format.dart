// Formatting helpers. No intl: the app shows English, 24-hour local time.
//
// The prime ′ (minutes, "32′") exists only in PlexMono: render [Fmt.minute] strings with T.mono only.
// Emails are always lowercase and masked: [Fmt.maskEmail]. Never upper-case an email.

/// A group of items that fall on one local calendar day.
class DayGroup<V> {
  DayGroup(this.day, this.label, this.items);
  final DateTime day; // local midnight
  final String label; // "Today", "Tomorrow", "Yesterday", "Sat 14 Feb"
  final List<V> items;
}

abstract final class Fmt {
  static final _emailRe = RegExp(r"^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$");

  /// Whether the API accepts this email after trimming.
  static bool isValidEmail(String email) => _emailRe.hasMatch(email.trim());

  static const _wd = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  static const _mo = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  static String _pad2(int n) => n.toString().padLeft(2, '0');

  /// "aarav.mehta@Thapar.edu" → "a•••@thapar.edu". Always lowercase.
  static String maskEmail(String email) {
    final e = email.trim().toLowerCase();
    final at = e.indexOf('@');
    if (at <= 0) return e.isEmpty ? '' : '${e[0]}•••';
    return '${e[0]}•••${e.substring(at)}';
  }

  /// "Aarav Mehta" → "Aarav M."; one word stays as is.
  static String displayName(String name) {
    final parts = name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
    if (parts.isEmpty) return 'Fan';
    if (parts.length == 1) return parts.first;
    return '${parts.first} ${parts.last[0].toUpperCase()}.';
  }

  /// "Aarav Mehta" → "AM"; "aarav" → "A".
  static String initials(String name) {
    final parts = name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
    if (parts.isEmpty) return '';
    if (parts.length == 1) return parts.first[0].toUpperCase();
    return (parts.first[0] + parts.last[0]).toUpperCase();
  }

  /// First name only: "Aarav Mehta" → "Aarav".
  static String firstName(String name) => name.trim().split(RegExp(r'\s+')).first;

  /// 24-hour local clock: "18:30".
  static String time(DateTime t) {
    final l = t.toLocal();
    return '${_pad2(l.hour)}:${_pad2(l.minute)}';
  }

  /// Countdown, hours padded: "01:58:12". Negative durations clamp to zero.
  static String hms(Duration d) {
    final s = d.isNegative ? 0 : d.inSeconds;
    return '${_pad2(s ~/ 3600)}:${_pad2(s ~/ 60 % 60)}:${_pad2(s % 60)}';
  }

  /// The one countdown format (to kick-off, to a lock): "01:58:12", "58:12" under an hour, "1d 03:49:05" from a day
  /// out. Hours stay padded so the digits never shift as they tick. Negative durations clamp to zero.
  static String countdown(Duration d) {
    final s = d.isNegative ? 0 : d.inSeconds;
    final days = s ~/ 86400, h = s ~/ 3600 % 24, m = s ~/ 60 % 60, sec = s % 60;
    if (days > 0) return '${days}d ${_pad2(h)}:${_pad2(m)}:${_pad2(sec)}';
    return h > 0 ? '${_pad2(h)}:${_pad2(m)}:${_pad2(sec)}' : '${_pad2(m)}:${_pad2(sec)}';
  }

  /// A relative day inside a sentence: "today", "tomorrow", "yesterday"; dates keep their capitals ("Sat 14 Feb").
  static String dayInSentence(DateTime t, DateTime now) {
    final l = dayLabel(t, now);
    return l == 'Today' || l == 'Tomorrow' || l == 'Yesterday' ? l.toLowerCase() : l;
  }

  /// Elapsed or short timers (a refresh age, a pass rotation): "1:52:10" or "52:10" or "0:42". or "52:10" or "0:42" (no leading zero hours).
  static String clock(Duration d) {
    final s = d.isNegative ? 0 : d.inSeconds;
    final h = s ~/ 3600, m = s ~/ 60 % 60, sec = s % 60;
    return h > 0 ? '$h:${_pad2(m)}:${_pad2(sec)}' : '$m:${_pad2(sec)}';
  }

  /// Elapsed minutes with a prime: "32′". MONO ONLY (DMSans has no ′).
  static String minute(int m) => '$m′';

  /// Minutes elapsed since [start] at [now], at least 1: for "Live · 32′".
  static int elapsedMinutes(DateTime start, DateTime now) {
    final m = now.difference(start).inMinutes;
    return m < 1 ? 1 : m;
  }

  /// "just now", "1 min ago", "4 min ago", "2 h ago", "3 days ago".
  static String ago(Duration d) {
    if (d.inSeconds < 45) return 'just now';
    if (d.inMinutes < 60) return '${d.inMinutes < 1 ? 1 : d.inMinutes} min ago';
    if (d.inHours < 24) return '${d.inHours} h ago';
    final days = d.inDays;
    return days == 1 ? '1 day ago' : '$days days ago';
  }

  /// Local midnight of [t].
  static DateTime dayOf(DateTime t) {
    final l = t.toLocal();
    return DateTime(l.year, l.month, l.day);
  }

  /// "Today", "Tomorrow", "Yesterday", else "Sat 14 Feb".
  static String dayLabel(DateTime t, DateTime now) {
    final d = dayOf(t), n = dayOf(now);
    final diff = DateTime.utc(d.year, d.month, d.day).difference(DateTime.utc(n.year, n.month, n.day)).inDays;
    if (diff == 0) return 'Today';
    if (diff == 1) return 'Tomorrow';
    if (diff == -1) return 'Yesterday';
    return '${_wd[d.weekday - 1]} ${d.day} ${_mo[d.month - 1]}';
  }

  /// "Yesterday 18:40", "Today 09:05", "Sat 14 Feb 18:40".
  static String dayTime(DateTime t, DateTime now) => '${dayLabel(t, now)} ${time(t)}';

  /// Groups [items] by local day in the order given (sort first). Labels are relative to [now].
  static List<DayGroup<V>> groupByDay<V>(Iterable<V> items, DateTime Function(V) at, DateTime now) {
    final out = <DayGroup<V>>[];
    for (final it in items) {
      final d = dayOf(at(it));
      if (out.isEmpty || out.last.day != d) out.add(DayGroup<V>(d, dayLabel(d, now), []));
      out.last.items.add(it);
    }
    return out;
  }

  /// "+25", "−5" (true minus sign), "0".
  static String signed(int n) => n > 0 ? '+$n' : n < 0 ? '−${-n}' : '0';

  /// Points with a unit: "1 pt", "60 pts".
  static String pts(int n) => n == 1 ? '1 pt' : '$n pts';

  /// "1st", "2nd", "14th".
  static String ordinal(int n) {
    final t = n % 100;
    if (t >= 11 && t <= 13) return '${n}th';
    return switch (n % 10) { 1 => '${n}st', 2 => '${n}nd', 3 => '${n}rd', _ => '${n}th' };
  }

  /// Margin label for chips and sentences: '1' → "1", '4+' → "4+". [unit] adds the sport-neutral word: "by 2".
  static String margin(String m) => m;
}
