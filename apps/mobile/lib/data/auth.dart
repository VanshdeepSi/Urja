// Google sign-in for the app. iOS uses the iOS OAuth client; every platform asks for an ID token issued for the WEB
// client (serverClientId), which is the audience our API verifies. Android additionally needs its own OAuth client
// (package name + signing-key SHA-1) registered in the same Google Cloud project.
//
// The dev sign-in (POST /v1/auth/dev) is compiled in only with --dart-define=URJA_DEV_LOGIN=true.
import 'package:flutter/foundation.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'api.dart';
import 'models.dart';

const webClientId = '556131763938-4hjd601fpt5kfe92ctt2varslql06oso.apps.googleusercontent.com';
const iosClientId = '556131763938-ujvm8ambe3tftvk1st3drjghtd781oic.apps.googleusercontent.com';

/// Development-only sign-in and QA params. Const, so release builds compile the dev paths out.
const bool devLogin = bool.fromEnvironment('URJA_DEV_LOGIN');

abstract final class GoogleAuth {
  static bool _ready = false;
  static Future<void> init() async {
    if (_ready || kIsWeb) return; // web: the website handles Google sign-in with Google's button
    await GoogleSignIn.instance.initialize(
      clientId: defaultTargetPlatform == TargetPlatform.iOS ? iosClientId : null,
      serverClientId: webClientId,
    );
    _ready = true;
  }

  /// Google sign-in runs in the Android and iOS apps (not on web).
  static bool get available {
    if (kIsWeb) return false;
    try {
      return GoogleSignIn.instance.supportsAuthenticate();
    } catch (_) {
      return false;
    }
  }

  /// Interactive sign-in → our session. Returns null if the user cancels.
  static Future<Session?> signIn(Api api) async {
    await init();
    try {
      final account = await GoogleSignIn.instance.authenticate();
      final idToken = account.authentication.idToken;
      if (idToken == null) return null;
      return await api.signInWithGoogle(idToken);
    } on GoogleSignInException catch (e) {
      if (e.code == GoogleSignInExceptionCode.canceled) return null;
      rethrow;
    }
  }

  static Future<void> signOut() async {
    if (_ready) await GoogleSignIn.instance.signOut();
  }
}
