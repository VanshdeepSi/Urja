// Client for the URJA API (apps/api, contract packages/contract/openapi.json). `Api` is the interface the store and
// features use; `HttpApi` talks to the network (12 s timeout, ETag on /v1/live); `QaApi` (app/qa.dart) wraps it for
// ?net=offline|slow|hang|empty.
import 'dart:async';
import 'dart:convert';
import 'package:http/http.dart' as http;
import 'models.dart';

/// Production by default; local development passes --dart-define=URJA_API=http://127.0.0.1:8787
const apiBase = String.fromEnvironment('URJA_API', defaultValue: 'https://api.urja.athrv.dev');

/// The server answered with an error status. [code] is the API's `error` string ('locked', 'not_found', …).
class ApiException implements Exception {
  ApiException(this.status, this.code, {this.issues = const []});
  final int status;
  final String code;
  /// For a 400 `invalid_request`: the zod issue paths the server refused, e.g. `members.1.email`, `teamName`.
  final List<String> issues;
  bool get isLocked => status == 409 && code == 'locked';
  bool get isAuth => status == 401;
  @override
  String toString() => 'ApiException($status, $code)';
}

/// No answer: offline, DNS, CORS, or the 12 s timeout.
class OfflineException implements Exception {
  OfflineException([this.cause]);
  final Object? cause;
  @override
  String toString() => 'OfflineException($cause)';
}

/// Result of GET /v1/live: [snapshot] is null when the server said 304 (unchanged).
class LiveResult {
  const LiveResult(this.snapshot, this.etag);
  final LiveSnapshot? snapshot;
  final String? etag;
  bool get notModified => snapshot == null;
}

abstract class Api {
  /// The bearer token (null when signed out). The store persists it.
  String? token;

  Future<List<Sport>> sports();
  /// All fixtures by start time, cancelled ones included (`include=cancelled`).
  Future<List<Fixture>> fixtures();
  Future<Fixture> fixture(String id);
  Future<LiveResult> live({String? etag});
  /// Newest first; [after] returns only events with a greater id.
  Future<FixtureEvents> events(String fixtureId, {int? after, int limit = 100});
  /// Ranked by points earned; [college] narrows it to one college's fans (ranks within it).
  Future<Leaderboard> leaderboard({int limit = 50, String? college});
  /// Colleges ranked by their fans' points.
  Future<CollegeBoard> collegeBoard({int limit = 50});
  /// Colleges ranked by match results (one sport, or all when [sportId] is null).
  Future<Standings> standings({String? sportId});
  /// The merch shop (with the balance when signed in).
  Future<Shop> shop();
  Future<void> sendMessage({required String name, required String email, required String topic, required String body});

  Future<Session> signInWithGoogle(String idToken);
  /// Development only (URJA_DEV_LOGIN): POST /v1/auth/dev.
  Future<Session> signInDev(String email, {String? name});

  Future<Me> me();
  Future<PassToken> pass();
  Future<PointsHistory> points();
  Future<Prediction> putPrediction(String fixtureId, Side winner, String? margin);
  /// 204 before lock; ApiException 409 'locked' after; 404 when there is no pick.
  Future<void> deletePrediction(String fixtureId);
  Future<Registration> register(String sportId, {String? teamName, String? college, List<Member> members = const []});
  Future<Registration> withdraw(String registrationId);
  /// Reserve an item for points; ApiException 409 already_redeemed / out_of_stock / not_enough_points / needs_stamps.
  Future<ShopResult> redeem(String itemId);
  /// Cancel a reservation (points back); 404 once it has been collected.
  Future<ShopResult> cancelRedeem(String itemId);
}

class HttpApi extends Api {
  HttpApi({String? base, http.Client? client, this.timeout = const Duration(seconds: 12)})
      : base = base ?? apiBase,
        _http = client ?? http.Client();
  final String base;
  final http.Client _http;
  final Duration timeout;

  Future<http.Response> _send(String method, String path, {Object? body, Map<String, String>? extra}) async {
    final uri = Uri.parse('$base$path');
    final headers = {
      if (body != null) 'content-type': 'application/json',
      if (token != null) 'authorization': 'Bearer $token',
      ...?extra,
    };
    final req = http.Request(method, uri)..headers.addAll(headers);
    if (body != null) req.body = jsonEncode(body);
    try {
      final streamed = await _http.send(req).timeout(timeout);
      return await http.Response.fromStream(streamed).timeout(timeout);
    } on TimeoutException catch (e) {
      throw OfflineException(e);
    } on http.ClientException catch (e) {
      throw OfflineException(e);
    } catch (e) {
      if (e is ApiException) rethrow;
      throw OfflineException(e);
    }
  }

  Future<dynamic> _json(String method, String path, {Object? body}) async {
    final res = await _send(method, path, body: body);
    final data = _decode(res);
    if (res.statusCode >= 400) throw _error(res.statusCode, data);
    return data;
  }

  static ApiException _error(int status, dynamic data) {
    final code = data is Map && data['error'] is String ? data['error'] as String : 'error';
    final raw = data is Map ? data['issues'] : null;
    final issues = [
      if (raw is List)
        for (final i in raw)
          if (i is Map && i['path'] is String) i['path'] as String,
    ];
    return ApiException(status, code, issues: issues);
  }

  /// Our API always answers JSON. Anything else (a captive-portal login page, a proxy's or the edge's HTML 502/503,
  /// a truncated body) means we didn't really reach it: a connection problem the app retries and shows as offline,
  /// not a server verdict that rolls a pick back.
  static dynamic _decode(http.Response res) {
    if (res.body.isEmpty) return null;
    final type = res.headers['content-type'] ?? '';
    if (type.isNotEmpty && !type.contains('json')) throw OfflineException('non-JSON ${res.statusCode} ($type)');
    try {
      return jsonDecode(res.body);
    } on FormatException catch (e) {
      throw OfflineException(e);
    }
  }

  /// Maps a decoded body to a model; a body of the wrong shape (an intercepting proxy's JSON) is also "not our API".
  static T _shape<T>(T Function() parse) {
    try {
      return parse();
    } on TypeError catch (e) {
      throw OfflineException(e);
    }
  }

  @override
  Future<List<Sport>> sports() async => [for (final j in await _json('GET', '/v1/sports') as List) Sport.fromJson(j)];

  @override
  Future<List<Fixture>> fixtures() async =>
      [for (final j in await _json('GET', '/v1/fixtures?include=cancelled') as List) Fixture.fromJson(j)];

  @override
  Future<Fixture> fixture(String id) async => Fixture.fromJson(await _json('GET', '/v1/fixtures/${Uri.encodeComponent(id)}'));

  @override
  Future<LiveResult> live({String? etag}) async {
    final res = await _send('GET', '/v1/live', extra: {'if-none-match': ?etag});
    final tag = res.headers['etag'] ?? etag;
    if (res.statusCode == 304) return LiveResult(null, tag);
    final data = _decode(res);
    if (res.statusCode >= 400) throw _error(res.statusCode, data);
    return LiveResult(_shape(() => LiveSnapshot.fromJson(data as Map<String, dynamic>)), tag);
  }

  @override
  Future<FixtureEvents> events(String fixtureId, {int? after, int limit = 100}) async {
    final q = ['limit=$limit', if (after != null) 'after=$after'].join('&');
    final j = await _json('GET', '/v1/fixtures/${Uri.encodeComponent(fixtureId)}/events?$q') as Map<String, dynamic>;
    return FixtureEvents(Fixture.fromJson(j['fixture']), [for (final e in j['events'] as List) ScoreEvent.fromJson(e)]);
  }

  @override
  Future<Leaderboard> leaderboard({int limit = 50, String? college}) async => Leaderboard.fromJson(
      await _json('GET', '/v1/leaderboard?limit=$limit${college == null ? '' : '&college=${Uri.encodeQueryComponent(college)}'}'));

  @override
  Future<CollegeBoard> collegeBoard({int limit = 50}) async => CollegeBoard.fromJson(await _json('GET', '/v1/leaderboard/colleges?limit=$limit'));

  @override
  Future<Standings> standings({String? sportId}) async =>
      Standings.fromJson(await _json('GET', '/v1/standings${sportId == null ? '' : '?sport=${Uri.encodeQueryComponent(sportId)}'}'));

  @override
  Future<Shop> shop() async => Shop.fromJson(await _json('GET', '/v1/shop'));

  @override
  Future<void> sendMessage({required String name, required String email, required String topic, required String body}) =>
      _json('POST', '/v1/messages', body: {'name': name, 'email': email, 'topic': topic, 'body': body});

  /// Google sign-in hands us an ID token; the API verifies it and returns our session.
  @override
  Future<Session> signInWithGoogle(String idToken) async => Session.fromJson(await _json('POST', '/v1/auth/google', body: {'idToken': idToken}));

  @override
  Future<Session> signInDev(String email, {String? name}) async =>
      Session.fromJson(await _json('POST', '/v1/auth/dev', body: {'email': email, 'name': ?name}));

  @override
  Future<Me> me() async => Me.fromJson(await _json('GET', '/v1/me'));

  @override
  Future<PassToken> pass() async => PassToken.fromJson(await _json('GET', '/v1/me/pass'));

  @override
  Future<PointsHistory> points() async => PointsHistory.fromJson(await _json('GET', '/v1/me/points'));

  @override
  Future<Prediction> putPrediction(String fixtureId, Side winner, String? margin) async => Prediction.fromJson(
      await _json('PUT', '/v1/predictions/${Uri.encodeComponent(fixtureId)}', body: {'winner': winner.name, 'margin': margin}));

  @override
  Future<void> deletePrediction(String fixtureId) => _json('DELETE', '/v1/predictions/${Uri.encodeComponent(fixtureId)}');

  @override
  Future<Registration> register(String sportId, {String? teamName, String? college, List<Member> members = const []}) async => Registration.fromJson(await _json(
      'POST', '/v1/registrations', body: {
        'sportId': sportId, if (teamName != null && teamName.isNotEmpty) 'teamName': teamName, if (college != null && college.trim().isNotEmpty) 'college': college.trim(),
        'members': [for (final m in members) m.toJson()],
      }));

  @override
  Future<Registration> withdraw(String registrationId) async =>
      Registration.fromJson(await _json('DELETE', '/v1/registrations/${Uri.encodeComponent(registrationId)}'));

  @override
  Future<ShopResult> redeem(String itemId) async => ShopResult.fromJson(await _json('POST', '/v1/me/shop/${Uri.encodeComponent(itemId)}/redeem'));

  @override
  Future<ShopResult> cancelRedeem(String itemId) async => ShopResult.fromJson(await _json('POST', '/v1/me/shop/${Uri.encodeComponent(itemId)}/cancel'));
}
