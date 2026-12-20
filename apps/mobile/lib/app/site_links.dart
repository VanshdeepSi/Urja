import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/tokens.dart';
import '../ui/toast.dart';

/// The website handles its own sign-in for organisers.
abstract final class SiteLinks {
  static Future<void> admin() => _open('/admin');
  static Future<void> faq() => _open('/contact#faq');

  static Future<void> _open(String path) async {
    try {
      if (await launchUrl(Uri.parse('https://urja.athrv.dev$path'), mode: LaunchMode.externalApplication)) return;
    } catch (_) {
      // The platform may have no available browser.
    }
    Toast.show("Couldn't open the URJA website.", icon: Icons.error_outline_rounded, iconColor: C.clay);
  }
}
