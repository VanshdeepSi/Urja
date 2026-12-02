// The URJA '26 photo viewer (pushed dismissible from Home's strip). Swipe between photos, drag down to close (the
// page behind un-dims as you drag), tap to hide or show the chrome. Each photo is the Hero `gallery-<n>`.
import 'package:flutter/semantics.dart';
import 'package:material_ui/material_ui.dart';
import '../../app/routes.dart';
import '../../core/haptics.dart';
import '../../core/motion.dart';
import '../../core/tokens.dart';
import '../../core/type.dart';
import '../../ui/pressable.dart';
import '../../ui/sport_photo.dart';
import 'gallery_strip.dart';

/// The viewer decodes the -sm photos at their native size (600 px); the strip's flight uses the same cache key.
const double viewerDecodeWidth = 1000;

/// Decodes a photo for the viewer ahead of the push (call on pointer-down).
void precacheViewerPhoto(BuildContext context, GalleryPhoto p) {
  final dpr = MediaQuery.devicePixelRatioOf(context);
  precacheImage(ResizeImage(AssetImage(p.sm), width: (viewerDecodeWidth * dpr).round(), policy: ResizeImagePolicy.fit), context);
}

class PhotoViewer extends StatefulWidget {
  const PhotoViewer({super.key, required this.index});
  final int index;

  /// The photo on show while the viewer is open (null when closed). Home's strip follows it.
  static final current = ValueNotifier<int?>(null);

  @override
  State<PhotoViewer> createState() => _PhotoViewerState();
}

class _PhotoViewerState extends State<PhotoViewer> {
  static const _photos = Photos.strip;
  // a little wider than the screen: a 16 px gutter between photos while swiping, each photo still full width
  static const _fraction = 1.04;
  late final _pc = PageController(initialPage: widget.index, viewportFraction: _fraction);
  late int _i = widget.index.clamp(0, _photos.length - 1);
  bool _chrome = true;

  @override
  void initState() {
    super.initState();
    PhotoViewer.current.value = _i;
  }

  @override
  void dispose() {
    PhotoViewer.current.value = null;
    _pc.dispose();
    super.dispose();
  }

  void _go(int delta) {
    final next = (_i + delta).clamp(0, _photos.length - 1);
    if (next == _i) return;
    if (Motion.reducedOf(context)) {
      _pc.jumpToPage(next);
    } else {
      _pc.animateToPage(next, duration: Dur.slow, curve: Ease.emphasized);
    }
  }

  @override
  Widget build(BuildContext context) {
    final pad = MediaQuery.paddingOf(context);
    final width = MediaQuery.sizeOf(context).width;
    return DragDismiss.static(
      child: Semantics(
        label: "URJA '26 photo ${_i + 1} of ${_photos.length}",
        customSemanticsActions: {
          if (_i < _photos.length - 1) const CustomSemanticsAction(label: 'Next photo'): () => _go(1),
          if (_i > 0) const CustomSemanticsAction(label: 'Previous photo'): () => _go(-1),
        },
        child: ValueListenableBuilder<double>(
          valueListenable: UrjaPageRoute.dragReveal,
          builder: (context, r, child) => Stack(fit: StackFit.expand, children: [
            // the backdrop thins as the photo is dragged away
            ColoredBox(color: D.ink.withValues(alpha: (1 - r * 1.4).clamp(0.0, 1.0))),
            child!,
            // chrome
            IgnorePointer(
              ignoring: !_chrome || r > 0,
              child: AnimatedOpacity(
                opacity: _chrome ? (1 - r * 3).clamp(0.0, 1.0) : 0,
                duration: Dur.base,
                curve: Ease.standard,
                child: Stack(children: [
                  Positioned(
                    left: 0,
                    right: 0,
                    top: 0,
                    height: pad.top + 72,
                    child: DecoratedBox(
                      decoration: BoxDecoration(
                        gradient: LinearGradient(
                          begin: Alignment.topCenter,
                          end: Alignment.bottomCenter,
                          colors: [D.ink.withValues(alpha: .7), D.ink.withValues(alpha: 0)],
                        ),
                      ),
                    ),
                  ),
                  Positioned(
                    left: 8,
                    top: pad.top + 4,
                    child: Pressable(
                      onTap: () => Navigator.maybePop(context),
                      semanticLabel: 'Close photos',
                      excludeSemantics: true,
                      child: SizedBox.square(
                        dimension: 48,
                        child: Center(
                          child: Container(
                            width: 40,
                            height: 40,
                            decoration: BoxDecoration(shape: BoxShape.circle, color: D.ink.withValues(alpha: .6)),
                            child: const Icon(Icons.close_rounded, size: 22, color: D.paper),
                          ),
                        ),
                      ),
                    ),
                  ),
                  Positioned(
                    left: 64,
                    right: 64,
                    top: pad.top + 4,
                    height: 48,
                    child: Center(
                      child: ExcludeSemantics(
                        child: Text('${_i + 1} of ${_photos.length}', style: TD.label.copyWith(color: D.paper.withValues(alpha: .86))),
                      ),
                    ),
                  ),
                  Positioned(
                    left: Sp.gutter,
                    right: Sp.gutter,
                    bottom: pad.bottom + 20,
                    child: ExcludeSemantics(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
                        FixedText("URJA '26", style: TD.displayS),
                        const SizedBox(height: 2),
                        Text('Swipe for more · drag down to close', style: TD.bodyS.copyWith(color: D.muted)),
                      ]),
                    ),
                  ),
                ]),
              ),
            ),
          ]),
          child: GestureDetector(
            behavior: HitTestBehavior.opaque,
            onTap: () => setState(() => _chrome = !_chrome),
            child: PageView.builder(
              controller: _pc,
              itemCount: _photos.length,
              onPageChanged: (i) {
                Haptics.selection();
                setState(() => _i = i);
                PhotoViewer.current.value = i;
              },
              itemBuilder: (context, i) {
                final p = _photos[i];
                return Padding(
                  padding: EdgeInsets.symmetric(horizontal: width * (_fraction - 1) / 2),
                  child: Center(
                    child: AspectRatio(
                      aspectRatio: p.aspect,
                      child: Hero(
                        tag: galleryHeroTag(p),
                        flightShuttleBuilder: galleryHeroShuttle,
                        child: GradedPhoto(p.sm, scrim: false, decodeWidth: viewerDecodeWidth, semanticLabel: "URJA '26 photo ${i + 1}"),
                      ),
                    ),
                  ),
                );
              },
            ),
          ),
        ),
      ),
    );
  }
}
