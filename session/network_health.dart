// RTT is reported by the peer. Missing reports do not measure packet loss.
class NetworkHealth {
  NetworkHealth({int Function()? now}) {
    _now = now ?? (() => _clock.elapsedMilliseconds);
  }

  static const _staleMs = 6000;
  final _clock = Stopwatch()..start();
  late final int Function() _now;
  final _samples = <({int at, int ms})>[];

  void _expire(int now) {
    if (_samples.isEmpty) return;
    if (now - _samples.last.at >= _staleMs) {
      _samples.clear();
    } else {
      _samples.removeWhere((s) => now - s.at >= 30000);
    }
  }

  void add(int? ms) {
    if (ms == null || ms <= 0 || ms > 60000) return;
    final now = _now();
    _expire(now);
    if (_samples.length == 60) _samples.removeAt(0);
    _samples.add((at: now, ms: ms));
  }

  int? get current {
    _expire(_now());
    return _samples.isEmpty ? null : _samples.last.ms;
  }

  // Nearest-rank P95 and mean absolute difference between successive RTTs.
  ({int p95, int jitter, int count})? get stats {
    _expire(_now());
    if (_samples.length < 5) return null;
    final values = _samples.map((s) => s.ms).toList();
    var variation = 0;
    for (var i = 1; i < values.length; i++) {
      variation += (values[i] - values[i - 1]).abs();
    }
    values.sort();
    return (
      p95: values[(values.length * .95).ceil() - 1],
      jitter: (variation / (values.length - 1)).round(),
      count: values.length,
    );
  }
}
