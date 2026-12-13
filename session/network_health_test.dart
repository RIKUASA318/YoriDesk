import 'package:flutter_hbb/models/network_health.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  var now = 0;
  late NetworkHealth network;
  setUp(() {
    now = 0;
    network = NetworkHealth(now: () => now);
  });

  test('only positive, fresh peer reports are displayed', () {
    for (final value in [null, -1, 0, 60001]) {
      network.add(value);
    }
    expect(network.current, isNull);
    network.add(1385);
    now = 5999;
    network.add(0);
    expect(network.current, 1385);
    now++;
    expect(network.current, isNull);
  });

  test('RTT variation keeps arrival order, percentiles use nearest rank', () {
    for (final ms in [120, 80, 100, 60]) {
      network.add(ms);
    }
    expect(network.stats, isNull);
    network.add(100);
    expect(network.stats, (p95: 120, jitter: 35, count: 5));
    now = 6000;
    network.add(64);
    expect(network.stats, isNull);
    expect(network.current, 64);
  });

  test('sliding 30s window ignores old spikes and bounds bursts', () {
    for (var i = 0; i < 32; i++) {
      network.add(i < 2 ? 1385 : 75);
      now += 1000;
    }
    now--;
    expect(network.stats, (p95: 75, jitter: 0, count: 30));
    for (var i = 0; i < 100; i++) {
      network.add(i + 1);
    }
    expect(network.stats, (p95: 97, jitter: 1, count: 60));
  });
}
