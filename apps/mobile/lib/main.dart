// URJA 2027. ensureInitialized → AppStore.create() (prefs, token, cache snapshot) → runApp. The TV loader then tunes in
// with real progress (app/boot.dart) and pushes through the glass onto Home.
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'app/app.dart';
import 'app/qa.dart';
import 'data/api.dart';
import 'data/auth.dart';
import 'data/store.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setSystemUIOverlayStyle(const SystemUiOverlayStyle(
    statusBarColor: Color(0x00000000),
    statusBarIconBrightness: Brightness.light,
    statusBarBrightness: Brightness.dark,
    systemNavigationBarColor: Color(0xFF0E0C0B),
    systemNavigationBarIconBrightness: Brightness.light,
  ));
  SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
  final qa = QaParams.read();
  if (qa.slowmo > 1) timeDilation = qa.slowmo;
  final store = await AppStore.create(api: qa.wrap(HttpApi()));
  GoogleAuth.init().catchError((_) {});
  runApp(UrjaApp(store: store, qa: qa));
}
