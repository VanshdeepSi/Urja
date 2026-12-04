import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/tokens.dart';
import '../../ui/toast.dart';

Uri? matchStreamUri(String? value) {
  final uri = value == null ? null : Uri.tryParse(value.trim());
  if (uri == null || (uri.scheme != 'https' && uri.scheme != 'http') || uri.host.isEmpty) return null;
  return uri;
}

Future<void> openMatchStream(Uri uri) async {
  try {
    if (await launchUrl(uri, mode: LaunchMode.externalApplication)) return;
  } catch (_) {
    // The launcher can fail if the device has no handler or the host denies the request.
  }
  Toast.show("Couldn't open the stream.", icon: Icons.error_outline_rounded, iconColor: C.clay);
}
