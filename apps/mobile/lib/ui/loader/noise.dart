// TV static: a seeded 256 px greyscale noise image (decodeImageFromPixels), tiled through an ImageShader whose offset
// jumps every 2 frames. Shared by the loader, StaticFlash, TuneRefresh and the pick-lock shutter.
import 'dart:async';
import 'dart:math' as math;
import 'dart:typed_data';
import 'dart:ui' as ui;
import 'package:material_ui/material_ui.dart';

abstract final class Noise {
  static const size = 256;
  static ui.Image? image;
  static Future<ui.Image>? _loading;

  /// Decodes the noise tile once (fast: ~1 ms). Safe to call repeatedly.
  static Future<ui.Image> load() {
    if (image != null) return Future.value(image!);
    return _loading ??= () {
      final rnd = math.Random(27);
      final px = Uint8List(size * size * 4);
      for (var i = 0; i < size * size; i++) {
        // fractal-ish: mostly fine grain with occasional bright specks, like the website's feTurbulence
        final v = rnd.nextDouble();
        final g = (math.pow(v, 1.6) * 255).round();
        px[i * 4] = g;
        px[i * 4 + 1] = g;
        px[i * 4 + 2] = g;
        px[i * 4 + 3] = 255;
      }
      final c = Completer<ui.Image>();
      ui.decodeImageFromPixels(px, size, size, ui.PixelFormat.rgba8888, (img) {
        image = img;
        c.complete(img);
      });
      return c.future;
    }();
  }
}

/// Paints tiled static at [opacity], offset by [seed] (change it every 2 frames for the boil).
class StaticPainter extends CustomPainter {
  StaticPainter({required this.image, required this.seed, required this.opacity, this.blend = BlendMode.screen, this.scale = 1});
  final ui.Image? image;
  final int seed;
  final double opacity;
  final BlendMode blend;
  final double scale;

  @override
  void paint(Canvas canvas, Size size) {
    final img = image;
    if (img == null || opacity <= 0) return;
    final r = math.Random(seed);
    final dx = r.nextDouble() * Noise.size, dy = r.nextDouble() * Noise.size;
    final m = Matrix4.identity()
      ..translateByDouble(-dx, -dy, 0, 1)
      ..scaleByDouble(scale, scale, 1, 1);
    final paint = Paint()
      ..shader = ImageShader(img, TileMode.repeated, TileMode.repeated, m.storage, filterQuality: FilterQuality.none)
      ..blendMode = blend
      ..color = Color.fromRGBO(255, 255, 255, opacity.clamp(0, 1));
    canvas.drawRect(Offset.zero & size, paint);
  }

  @override
  bool shouldRepaint(StaticPainter old) => old.seed != seed || old.opacity != opacity || old.image != image;
}
