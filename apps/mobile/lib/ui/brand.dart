// The URJA crest and its ink rendering, decoded once for custom painters.
import 'dart:ui' as ui;
import 'package:flutter/services.dart' show rootBundle;
import 'package:material_ui/material_ui.dart';

abstract final class Brand {
  static const crestAsset = 'assets/brand/urja27-crest.webp';
  static ui.Image? logo;
  static ui.Image? _ink;
  static Future<void>? _loading;
  static final ready = ValueNotifier<bool>(false);

  static Future<void> load() => _loading ??= () async {
        try {
          final images = await Future.wait([
            _decode(crestAsset),
            _decode('assets/brand/urja27-crest-ink.png'),
          ]);
          logo = images[0];
          _ink = images[1];
          ready.value = true;
        } catch (_) {/* painters keep their fallback */}
      }();

  static Future<ui.Image> _decode(String asset) async {
    final data = await rootBundle.load(asset);
    final codec = await ui.instantiateImageCodec(data.buffer.asUint8List(data.offsetInBytes, data.lengthInBytes));
    try {
      return (await codec.getNextFrame()).image;
    } finally {
      codec.dispose();
    }
  }

  /// The one-colour crest fitted to [width] and centred on [centre].
  static bool paintInk(Canvas canvas, Offset centre, double width, Color color) {
    final img = _ink;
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
