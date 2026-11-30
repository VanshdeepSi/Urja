// Global keys shared by app/, ui/ and data/ (one root navigator: routes and sheets cover the dock).
import 'package:material_ui/material_ui.dart';

final rootNavigatorKey = GlobalKey<NavigatorState>(debugLabel: 'root');

/// How many sheets are on the root navigator (UrjaSheetRoute keeps it). Toasts lift to ink4 over a sheet, which is ink3.
final openSheets = ValueNotifier<int>(0);
