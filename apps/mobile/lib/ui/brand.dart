// The URJA logo as a decoded image, for painters (the dock's Home glyph, the pass stamps, the TV loader's ident).
// Loaded once at boot; painters draw the word-mark fallback (nothing, or the old text) until it is ready.
import 'dart:ui' as ui;
import 'package:flutter/services.dart' show rootBundle;
import 'package:material_ui/material_ui.dart';

abstract final class Brand {
  /// The full-colour logo (cream letters, clay-to-gold arrow).
  static ui.Image? logo;
  static Future<void>? _loading;
  static final ready = ValueNotifier<bool>(false);

  static Future<void> load() => _loading ??= () async {
        try {
          final data = await rootBundle.load('assets/brand/urja-logo.png');
          final codec = await ui.instantiateImageCodec(data.buffer.asUint8List());
          logo = (await codec.getNextFrame()).image;
          ready.value = true;
        } catch (_) {/* painters keep their fallback */}
      }();

  /// The logo as a one-colour silhouette (letters and arrow together) in [color], fitted to [width] and centred on
  /// [centre]. Returns false (and paints nothing) until the image has loaded.
  static bool paintSilhouette(Canvas canvas, Offset centre, double width, Color color) {
    final img = logo;
    if (img == null) return false;
    final h = width * img.height / img.width;
    final dst = Rect.fromCenter(center: centre, width: width, height: h);
    canvas.drawImageRect(img, Rect.fromLTWH(0, 0, img.width.toDouble(), img.height.toDouble()), dst,
        Paint()
          ..filterQuality = FilterQuality.medium
          ..colorFilter = ColorFilter.mode(color, BlendMode.srcIn));
    return true;
  }
}
