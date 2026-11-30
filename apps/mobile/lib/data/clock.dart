// The app clock: device time plus the offset from the server's `serverNow`, so countdowns and the local pick lock agree
// with the server (which still decides; a 409 is authoritative).

class Clock {
  Clock({DateTime Function()? device}) : _device = device ?? DateTime.now;
  final DateTime Function() _device;
  Duration offset = Duration.zero;

  /// Server-corrected local time.
  DateTime now() => _device().add(offset);

  /// Call with a response's server time (ignores tiny drifts to avoid countdown jitter).
  void sync(DateTime serverNow) {
    final next = serverNow.difference(_device());
    if ((next - offset).abs() > const Duration(milliseconds: 750)) offset = next;
  }
}
