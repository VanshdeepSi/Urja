// Client for the URJA API (apps/api). The models mirror packages/contract/openapi.json; when the contract changes,
// regenerate or update these together.
import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

// Production by default; for local development pass --dart-define=URJA_API=http://127.0.0.1:8787
const apiBase = String.fromEnvironment('URJA_API', defaultValue: 'https://api.urja.athrv.dev');

class Sport {
  Sport({required this.id, required this.name, required this.kind, required this.venue, required this.blurb});
  final String id, name, kind, venue, blurb;
  factory Sport.fromJson(Map<String, dynamic> j) =>
      Sport(id: j['id'], name: j['name'], kind: j['kind'], venue: j['venue'], blurb: j['blurb']);
}

class Fixture {
  Fixture({required this.id, required this.sportId, required this.stage, this.home, this.away, required this.venue,
      required this.startsAt, required this.status, required this.homeScore, required this.awayScore, this.streamUrl, required this.predictable});
  final String id, sportId, stage, venue, status;
  final String? home, away, streamUrl;
  final DateTime startsAt;
  final int homeScore, awayScore;
  final bool predictable;
  bool get isLive => status == 'live';
  bool get hasTeams => home != null && away != null;
  String get title => hasTeams ? '$home vs $away' : stage;
  factory Fixture.fromJson(Map<String, dynamic> j) => Fixture(
      id: j['id'], sportId: j['sportId'], stage: j['stage'], home: j['home'], away: j['away'], venue: j['venue'],
      startsAt: DateTime.parse(j['startsAt']).toLocal(), status: j['status'], homeScore: j['homeScore'], awayScore: j['awayScore'],
      streamUrl: j['streamUrl'], predictable: j['predictable']);
}

class ApiException implements Exception {
  ApiException(this.status, this.code);
  final int status;
  final String code;
  @override
  String toString() => 'ApiException($status, $code)';
}

class Api {
  Api._();
  static final instance = Api._();
  String? _token;

  Future<void> load() async => _token = (await SharedPreferences.getInstance()).getString('urja.token');
  bool get signedIn => _token != null;

  Future<dynamic> _req(String method, String path, {Object? body}) async {
    final uri = Uri.parse('$apiBase$path');
    final headers = {'content-type': 'application/json', if (_token != null) 'authorization': 'Bearer $_token'};
    final request = switch (method) {
      'GET' => http.get(uri, headers: headers),
      'PUT' => http.put(uri, headers: headers, body: jsonEncode(body)),
      _ => http.post(uri, headers: headers, body: jsonEncode(body)),
    };
    final res = await request.timeout(const Duration(seconds: 12));
    final data = res.body.isEmpty ? null : jsonDecode(res.body);
    if (res.statusCode >= 400) throw ApiException(res.statusCode, (data is Map ? data['error'] : null) ?? 'error');
    return data;
  }

  Future<List<Sport>> sports() async => [for (final j in await _req('GET', '/v1/sports') as List) Sport.fromJson(j)];
  Future<List<Fixture>> fixtures({String? status}) async =>
      [for (final j in await _req('GET', '/v1/fixtures${status == null ? '' : '?status=$status'}') as List) Fixture.fromJson(j)];

  /// Google sign-in hands us an ID token; the API verifies it and returns our session.
  Future<void> signInWithGoogle(String idToken) async {
    final s = await _req('POST', '/v1/auth/google', body: {'idToken': idToken});
    _token = s['token'];
    (await SharedPreferences.getInstance()).setString('urja.token', _token!);
  }

  Future<void> signOut() async {
    _token = null;
    (await SharedPreferences.getInstance()).remove('urja.token');
  }

  Future<Map<String, dynamic>> me() async => await _req('GET', '/v1/me') as Map<String, dynamic>;
  Future<void> predict(String fixtureId, String winner, String? margin) =>
      _req('PUT', '/v1/predictions/$fixtureId', body: {'winner': winner, 'margin': margin});
}
