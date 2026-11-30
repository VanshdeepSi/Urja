// SheetScaffold: the inside of every sheet (UrjaSheetRoute, app/routes.dart). A 36×4 handle in a 48 px drag zone, the
// title (T.title), a scrolling body that hands off to the sheet at offset 0, and an optional sticky footer (e.g. a 56 px
// "Register"). Sheets are ink3 with a 28 px top radius; secondary buttons inside use ink4.
//
//   SheetScaffold(title: 'Sign in to lock in Falcons', child: Column(...), footer: UButton.primary(...))
//   SheetScaffold.slivers(title: 'Points', slivers: [...])
import 'package:material_ui/material_ui.dart';
import '../core/tokens.dart';
import '../core/type.dart';
import 'handoff_scroll.dart';

/// Provided by UrjaSheetRoute to its content.
class SheetScope extends InheritedWidget {
  const SheetScope({super.key, required this.controller, required this.dragBy, required this.release, required this.close, required super.child});
  /// Give this to the sheet's scroll view (SheetScaffold does) so drags hand off to the sheet at offset 0.
  final HandoffScrollController controller;
  /// Header drags (the handle zone): finger delta down positive.
  final void Function(double delta) dragBy;
  final void Function(double velocity) release;
  /// Pops the sheet (same as a flick down).
  final VoidCallback close;
  static SheetScope? maybeOf(BuildContext context) => context.getInheritedWidgetOfExactType<SheetScope>();
  @override
  bool updateShouldNotify(SheetScope old) => false;
}

/// Always scrollable, so even short content hands its drags to the sheet.
const _physics = BouncingScrollPhysics(parent: AlwaysScrollableScrollPhysics());

class SheetScaffold extends StatelessWidget {
  const SheetScaffold({super.key, this.title, this.subtitle, required Widget this.child, this.footer, this.trailing,
      this.padding = const EdgeInsets.fromLTRB(Sp.gutter, 4, Sp.gutter, 24)})
      : slivers = null;
  const SheetScaffold.slivers({super.key, this.title, this.subtitle, required List<Widget> this.slivers, this.footer, this.trailing,
      this.padding = const EdgeInsets.fromLTRB(0, 4, 0, 24)})
      : child = null;

  final String? title, subtitle;
  final Widget? child;
  final List<Widget>? slivers;
  /// Sticky above the bottom inset (e.g. the primary action).
  final Widget? footer;
  /// Top-right (e.g. a close or settings button).
  final Widget? trailing;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) {
    final scope = SheetScope.maybeOf(context);
    final bottom = MediaQuery.paddingOf(context).bottom;
    final header = GestureDetector(
      behavior: HitTestBehavior.opaque,
      onVerticalDragUpdate: scope == null ? null : (d) => scope.dragBy(d.delta.dy),
      onVerticalDragEnd: scope == null ? null : (d) => scope.release(d.velocity.pixelsPerSecond.dy),
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        SizedBox(
          height: title == null ? 32 : 24,
          child: Center(
            child: Semantics(
              label: 'Close',
              button: true,
              onTap: scope?.close,
              child: Container(width: 36, height: 4, decoration: const ShapeDecoration(color: C.faint, shape: StadiumBorder())),
            ),
          ),
        ),
        if (title != null)
          Padding(
            padding: EdgeInsets.fromLTRB(Sp.gutter, 4, trailing == null ? Sp.gutter : 4, subtitle == null ? 12 : 4),
            child: Row(children: [
              Expanded(child: Semantics(header: true, child: FixedText(title!, style: T.title.copyWith(fontSize: 24), maxLines: 3))),
              ?trailing,
            ]),
          ),
        if (subtitle != null)
          Padding(
            padding: const EdgeInsets.fromLTRB(Sp.gutter, 0, Sp.gutter, 12),
            child: Align(alignment: Alignment.centerLeft, child: Text(subtitle!, style: T.bodyS.copyWith(color: C.muted))),
          ),
      ]),
    );
    final controller = scope?.controller;
    final body = slivers != null
        ? CustomScrollView(controller: controller, physics: _physics, slivers: [
            SliverPadding(padding: padding, sliver: SliverMainAxisGroup(slivers: slivers!)),
            if (footer == null) SliverToBoxAdapter(child: SizedBox(height: bottom)),
          ])
        : SingleChildScrollView(controller: controller, physics: _physics, padding: padding.copyWith(bottom: padding.bottom + (footer == null ? bottom : 0)), child: child);
    return Material(
      type: MaterialType.transparency,
      child: Column(children: [
        header,
        Expanded(child: body),
        if (footer != null)
          Container(
            color: C.ink3,
            padding: EdgeInsets.fromLTRB(Sp.gutter, 8, Sp.gutter, 12 + bottom),
            child: footer,
          ),
      ]),
    );
  }
}
