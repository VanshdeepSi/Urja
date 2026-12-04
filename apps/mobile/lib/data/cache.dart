// Persistence: JSON snapshots of sports, fixtures and me (`urja.cache.*` + savedAt) after every success, plus small
// preferences. The pass token is never persisted (memory only).
import 'dart:convert';
import 'package:shared_preferences/shared_preferences.dart';

abstract final class PrefKeys {
  static const token = 'urja.token';
  static const sports = 'urja.cache.sports';
  static const fixtures = 'urja.cache.fixtures';
  static const me = 'urja.cache.me';
  static const followed = 'urja.followed';
  /// Badge state ("seen" points and stamps) belongs to one account: [badgeOwner] names it, and both are dropped on
  /// sign-out or when another account's /v1/me arrives, so a second account never inherits the first one's "seen".
  static const lastSeenLedgerId = 'urja.lastSeenLedgerId';
  static const seenStamps = 'urja.seenStamps';
  static const badgeOwner = 'urja.badgeOwner';
  static const motion = 'urja.motion'; // 'system' | 'reduced' | 'full'
  static const theme = 'urja.theme'; // 'system' | 'light' | 'dark'
  static const haptics = 'urja.haptics';
  static const introDay = 'urja.introDay'; // yyyy-mm-dd of the last full intro
  static const introVersion = 'urja.introVersion';
  static const coldStarts = 'urja.coldStarts';
  static const channelHintSeen = 'urja.channelHintSeen';
  static const contactName = 'urja.contactName';
}

/// A cached JSON value and when it was saved.
class Snapshot {
  const Snapshot(this.data, this.savedAt);
  final Object? data;
  final DateTime savedAt;
}

class Cache {
  Cache(this.prefs);
  final SharedPreferences prefs;

  static Future<Cache> open() async => Cache(await SharedPreferences.getInstance());

  Snapshot? read(String key) {
    final raw = prefs.getString(key);
    if (raw == null) return null;
    try {
      final j = jsonDecode(raw) as Map<String, dynamic>;
      return Snapshot(j['data'], DateTime.parse(j['savedAt'] as String).toLocal());
    } catch (_) {
      return null;
    }
  }

  Future<void> write(String key, Object? data) =>
      prefs.setString(key, jsonEncode({'data': data, 'savedAt': DateTime.now().toUtc().toIso8601String()}));

  Future<void> remove(String key) => prefs.remove(key);

  bool get hasData => prefs.containsKey(PrefKeys.fixtures) || prefs.containsKey(PrefKeys.sports);

  String? getString(String k) => prefs.getString(k);
  Future<void> setString(String k, String v) => prefs.setString(k, v);
  bool? getBool(String k) => prefs.getBool(k);
  Future<void> setBool(String k, bool v) => prefs.setBool(k, v);
  int? getInt(String k) => prefs.getInt(k);
  Future<void> setInt(String k, int v) => prefs.setInt(k, v);
  List<String>? getList(String k) => prefs.getStringList(k);
  Future<void> setList(String k, List<String> v) => prefs.setStringList(k, v);
}
