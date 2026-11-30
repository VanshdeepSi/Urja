// Scroll hand-off: lets an owner (a sheet, or a drag-to-dismiss page) take part of a vertical drag before or after the
// inner scroll view, the way native sheets do. The inner scroll only moves when the owner passes the drag on; the
// owner only takes a downward drag when the content is at offset 0.
import 'package:flutter/gestures.dart';
import 'package:material_ui/material_ui.dart';

abstract class ScrollHandoffOwner {
  /// A user drag of [delta] px (finger down positive). Return the part the content should scroll by.
  double handoffDrag(double delta, ScrollMetrics content);
  /// The drag ended with finger velocity [velocity] px/s (down positive). Return true if the owner settled it (the
  /// content then doesn't fling).
  bool handoffRelease(double velocity);
  void handoffStart() {}
}

class HandoffScrollController extends ScrollController {
  HandoffScrollController(this.owner, {super.debugLabel});
  final ScrollHandoffOwner owner;

  @override
  ScrollPosition createScrollPosition(ScrollPhysics physics, ScrollContext context, ScrollPosition? oldPosition) =>
      _HandoffPosition(owner: owner, physics: physics, context: context, oldPosition: oldPosition, debugLabel: debugLabel);
}

class _HandoffPosition extends ScrollPositionWithSingleContext {
  _HandoffPosition({required this.owner, required super.physics, required super.context, super.oldPosition, super.debugLabel});
  final ScrollHandoffOwner owner;
  bool _dragging = false;

  @override
  Drag drag(DragStartDetails details, VoidCallback dragCancelCallback) {
    _dragging = true;
    owner.handoffStart();
    return super.drag(details, dragCancelCallback);
  }

  @override
  void applyUserOffset(double delta) {
    final rest = owner.handoffDrag(delta, copyWith());
    if (rest != 0) super.applyUserOffset(rest);
  }

  @override
  void goBallistic(double velocity) {
    if (_dragging) {
      _dragging = false;
      if (owner.handoffRelease(-velocity)) {
        super.goBallistic(0);
        return;
      }
    }
    super.goBallistic(velocity);
  }
}
