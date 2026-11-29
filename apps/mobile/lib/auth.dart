// Google sign-in for the app. iOS uses the iOS OAuth client; every platform asks for an ID token issued for the WEB
// client (serverClientId), which is the audience our API verifies. Android additionally needs its own OAuth client
// (package name + signing-key SHA-1) registered in the same Google Cloud project.
import 'package:flutter/foundation.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'api.dart';

const webClientId = '556131763938-4hjd601fpt5kfe92ctt2varslql06oso.apps.googleusercontent.com';
const iosClientId = '556131763938-ujvm8ambe3tftvk1st3drjghtd781oic.apps.googleusercontent.com';

class Auth {
  static bool _ready = false;
  static Future<void> init() async {
    if (_ready || kIsWeb) return; // the website handles web sign-in with Google's button
    await GoogleSignIn.instance.initialize(
      clientId: defaultTargetPlatform == TargetPlatform.iOS ? iosClientId : null,
      serverClientId: webClientId,
    );
    _ready = true;
  }

  static bool get available => !kIsWeb && GoogleSignIn.instance.supportsAuthenticate();

  /// Interactive sign-in → our session. Returns false if the user cancels.
  static Future<bool> signIn() async {
    await init();
    try {
      final account = await GoogleSignIn.instance.authenticate();
      final idToken = account.authentication.idToken;
      if (idToken == null) return false;
      await Api.instance.signInWithGoogle(idToken);
      return true;
    } on GoogleSignInException catch (e) {
      if (e.code == GoogleSignInExceptionCode.canceled) return false;
      rethrow;
    }
  }

  static Future<void> signOut() async {
    await Api.instance.signOut();
    if (_ready) await GoogleSignIn.instance.signOut();
  }
}
