import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FrameRate, LiveVideoSink, NetworkHealth, closeStatus, decoderProbe } from './latency.mjs';

const frame = (id, key = false) => ({ id, key, data: new Uint8Array(1) });
const flush = () => new Promise(resolve => setImmediate(resolve));

function fixture(rate) {
  const log = { time: 0, refresh: 0, received: [], batches: [], closed: 0 };
  const pending = [];
  log.resolve = () => pending.shift().resolve();
  log.reject = () => pending.shift().reject();
  const worker = {
    submit(chunks) {
      log.batches.push(chunks.length);
      log.received.push(...chunks.map(chunk => chunk.id));
      return new Promise((resolve, reject) => pending.push({ resolve, reject }));
    },
    close() { log.closed++; },
  };
  log.sink = new LiveVideoSink(worker, () => log.refresh++, { now: () => log.time, rate });
  return log;
}

async function fillBothSlots(f) {
  await f.sink.submit([frame(-1, true)]);
  await f.sink.submit([frame(0)]);
}

test('ordered decoding and last frame delivery even when desktop stops changing', async () => {
  const f = fixture();
  await f.sink.submit([frame(0, true)]);
  assert.deepEqual(f.received, [0]);
  await f.sink.submit([frame(1), frame(2)]);
  await f.sink.submit([frame(3)]);
  assert.deepEqual(f.received, [0, 1, 2]);
  f.time = 30;
  f.resolve();
  await flush();
  f.resolve();
  await flush();
  assert.deepEqual(f.received, [0, 1, 2, 3]);
  assert.deepEqual(f.batches, [1, 2, 1]);
  f.resolve();
  assert.deepEqual(f.sink.takePressure(), { peakMs: 30, resets: 0 });
  assert.equal(f.refresh, 0);
  f.sink.close();
});

test('slow worker bounds a burst, requests one key, and skips dependent deltas', async () => {
  const f = fixture();
  await f.sink.submit([frame(0, true)]);
  for (let i = 1; i <= 300; i++) await f.sink.submit([frame(i)]);
  assert.equal(f.refresh, 1);
  assert.equal(f.sink.takePressure().resets, 1);
  await f.sink.submit([frame(301), frame(302, true), frame(303)]);
  f.resolve();
  await flush();
  f.resolve();
  await flush();
  assert.deepEqual(f.received, [0, 1, 302, 303]);
  f.sink.close();
});

test('one dependent picture can start before the first reply, without an unbounded worker queue', async () => {
  const f = fixture();
  for (let i = 0; i < 7; i++) {
    f.time = i * 8;
    await f.sink.submit([frame(i, i === 0)]);
  }
  assert.deepEqual(f.received, [0, 1]);
  f.resolve();
  await flush();
  assert.deepEqual(f.received, [0, 1, 2, 3, 4]);
  assert.equal(f.sink.inFlight, 4);
  f.reject();
  f.reject();
  await flush();
  assert.equal(f.refresh, 1);
  assert.equal(f.sink.takePressure().resets, 1);
  assert.equal(f.sink.inFlight, 0);
  f.sink.close();
});

test('a late error cannot drop the deltas of a replacement key already in flight', async () => {
  const f = fixture();
  await f.sink.submit([frame(0, true)]);
  await f.sink.submit([frame(1, true)]);
  await f.sink.submit([frame(2)]);
  f.reject();
  await flush();
  assert.deepEqual(f.received, [0, 1, 2]);
  assert.equal(f.refresh, 0);
  f.sink.close();
});

test('stale or oversized queue requires a key and does not flood refresh', async () => {
  const f = fixture();
  await fillBothSlots(f);
  await f.sink.submit([frame(1)]);
  f.time = 151;
  await f.sink.submit([frame(2)]);
  assert.equal(f.refresh, 1);
  await f.sink.submit([frame(3, true), { ...frame(4), data: { byteLength: 9 * 1024 * 1024 } }]);
  assert.equal(f.refresh, 1);
  assert.equal(f.sink.takePressure().resets, 2);
  f.time = 1200;
  await f.sink.submit([frame(5, true)]);
  f.reject();
  await flush();
  assert.deepEqual(f.received, [-1, 0, 5]);
  f.reject();
  await flush();
  assert.equal(f.refresh, 1);
  f.reject();
  await flush();
  assert.equal(f.refresh, 2);
  f.sink.close();
});

test('switch and close discard obsolete work including late worker errors', async () => {
  const f = fixture();
  await fillBothSlots(f);
  await f.sink.submit([frame(1)]);
  f.sink.switchDisplay();
  await f.sink.submit([frame(2, true), frame(3)]);
  f.reject();
  await flush();
  assert.deepEqual(f.received, [-1, 0, 2, 3]);
  f.sink.close();
  f.reject();
  f.reject();
  await flush();
  await f.sink.submit([frame(4, true)]);
  assert.deepEqual(f.received, [-1, 0, 2, 3]);
  assert.equal(f.closed, 1);
  assert.equal(f.refresh, 0);
});

test('bursts drain in bounded batches without crossing a codec change', async () => {
  const f = fixture();
  await f.sink.submit([frame(0, true)]);
  await f.sink.submit([frame(1), frame(2), frame(3), frame(4),
    { ...frame(5), codec: 'h264' }, { ...frame(6), codec: 'h264' }]);
  for (let n = 0; n < 4; n++) {
    f.resolve();
    await flush();
  }
  assert.deepEqual(f.received, [0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(f.batches, [1, 3, 1, 2]);
  f.sink.close();
});

test('retries a missing key even on an idle display and cancels on recovery or close', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const f = fixture();
  const advance = ms => {
    f.time += ms;
    t.mock.timers.tick(ms);
  };
  await f.sink.submit([frame(0, true)]);
  f.reject();
  await flush();
  assert.equal(f.refresh, 1);
  advance(1500);
  assert.equal(f.refresh, 2);
  await f.sink.submit([frame(1, true)]);
  advance(3000);
  assert.equal(f.refresh, 2);
  f.sink.switchDisplay();
  for (const ms of [1500, 1500, 3000, 6000, 60000]) advance(ms);
  assert.equal(f.refresh, 6);
  f.sink.switchDisplay();
  f.sink.close();
  advance(60000);
  assert.equal(f.refresh, 6);
});

test('stable long RTT ramps up, isolated spike and stale samples do not cut FPS', () => {
  const r = new FrameRate(60);
  const ok = { peakMs: 10, resets: 0 };
  for (let i = 0; i < 20; i++) r.sample(ok, r.fps, 450);
  assert.equal(r.fps, 60);
  assert.equal(r.sample(ok, 60, 670), undefined);
  assert.equal(r.sample(ok, 60, undefined), undefined);
  assert.equal(r.sample(ok, 60, 450), undefined);
  assert.equal(r.sample(ok, 60, 650), undefined);
  assert.equal(r.sample(ok, 60, 680), 45);
  assert.equal(r.sample({ ...ok, resets: 1 }, 24), 27);
  r.setCap(30);
  for (let i = 0; i < 16; i++) r.sample(ok, 0, 450);
  assert.equal(r.fps, 27);
  for (let i = 0; i < 12; i++) r.sample(ok, 27, 450);
  assert.equal(r.fps, 30);
});

test('sustained worker pressure cuts the rate without any delay probe', () => {
  const r = new FrameRate(30);
  const busy = { peakMs: 95, resets: 0 };
  assert.equal(r.sample(busy, 18), undefined);
  assert.equal(r.sample(busy, 18), 22);
  for (let i = 0; i < 30; i++) r.sample(busy, 4);
  assert.equal(r.fps, 10);
});

test('healthy high-refresh streams use the selected ceiling without a second startup ramp', () => {
  const r = new FrameRate(60);
  for (const cap of [60, 90, 120, 30]) {
    r.setCap(cap);
    for (let i = 0; i < 10; i++) {
      const fps = i < 2 ? 0 : cap;
      r.sample({ peakMs: 0, resets: 0 }, fps, 220, { decoded: fps, decodeMs: 4 });
      assert.equal(r.fps, cap);
    }
  }
});

test('a 60 Hz browser settles after sustained missed paints; an idle source does not trip it', () => {
  let time = 0;
  const r = new FrameRate(120, () => time);
  const ok = { peakMs: 0, resets: 0 };
  const sample = (fps, dropped) => {
    time += 1000;
    return r.sample(ok, fps, 50, { decoded: fps + dropped, dropped });
  };
  sample(10, 0);
  sample(10, 0);
  sample(60, 60);
  sample(120, 0);
  assert.equal(r.fps, 120);
  assert.equal(sample(60, 60), undefined);
  assert.equal(sample(60, 60), 60);
  for (let i = 0; i < 14; i++) sample(60, 0);
  assert.equal(r.fps, 60);
  for (let i = 0; i < 18; i++) sample(r.fps, 0);
  assert.equal(r.fps, 120);
});

test('high refresh brakes on sustained queue time, slow decoding or worker timeouts', () => {
  for (const [peakMs, load] of [[26, {}], [10, { decodeMs: 14, decoded: 85 }], [0, { timeouts: 1 }]]) {
    const r = new FrameRate(120);
    const pressure = { peakMs, resets: 0 };
    assert.equal(r.sample(pressure, 85, 30, load), undefined);
    assert.equal(r.sample(pressure, 85, 30, load), 90);
    r.setCap(120);
    assert.equal(r.fps, 90);
    r.setCap(30);
    assert.equal(r.fps, 30);
  }
});

test('a high-rate WebKit session adapts to sustained missed paints before its queue grows', () => {
  const r = new FrameRate(120);
  const ok = { peakMs: 0, resets: 0 };
  const stats = { decoded: 80, dropped: 16, decodeMs: 4 };
  assert.equal(r.sample(ok, 64, 76, stats), undefined);
  assert.equal(r.sample(ok, 64, 76, stats), 65);
});

test('30 second RTT summary expires after silence and samples count only once', () => {
  let now = 0;
  const n = new NetworkHealth(() => now);
  for (const ms of [undefined, 0, -1, 0.5, Infinity, NaN, 60001]) n.add(ms);
  assert.equal(n.current, undefined);
  for (const ms of [120, 80, 100, 60]) n.add(ms);
  assert.equal(n.stats, undefined);
  n.add(100);
  assert.deepEqual(n.stats, { p95: 120, jitter: 35, count: 5 });
  assert.equal(n.takeDelay(), 100);
  assert.equal(n.takeDelay(), undefined);
  n.add(1385, 499);
  assert.equal(n.targetKbps, 499);
  now = 5999;
  assert.equal(n.current, 1385);
  now++;
  assert.equal(n.targetKbps, undefined);
  assert.equal(n.takeDelay(), undefined);
  assert.equal(n.stats, undefined);
  for (let i = 0; i < 32; i++) {
    n.add(i < 2 ? 1385 : 75);
    now += 1000;
  }
  now--;
  assert.deepEqual(n.stats, { p95: 75, jitter: 0, count: 30 });
  for (let i = 1; i <= 100; i++) n.add(i);
  assert.deepEqual(n.stats, { p95: 97, jitter: 1, count: 60 });
});

test('short burst on a long path drains in order without another RTT for a key', async () => {
  const f = fixture();
  f.sink.network.add(1385);
  await f.sink.submit([frame(0, true)]);
  f.time = 30;
  await f.sink.submit(Array.from({ length: 9 }, (_, i) => frame(i + 1)));
  for (let i = 0; i < 4; i++) {
    f.resolve();
    await flush();
  }
  assert.deepEqual(f.received, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual(f.batches, [1, 3, 1, 3, 1, 1]);
  assert.equal(f.refresh, 0);
  f.sink.close();
});

test('extra burst capacity expires and cannot override queue limits', async () => {
  for (const [rtt, elapsed, age, count, size] of [
    [299, 0, 0, 7], [1385, 6000, 0, 7], [450, 0, 51, 7],
    [450, 0, 0, 10], [450, 0, 151, 2], [450, 0, 0, 2, 8 * 1024 * 1024],
  ]) {
    const f = fixture();
    f.sink.network.add(rtt);
    f.time = elapsed;
    await fillBothSlots(f);
    await f.sink.submit([frame(1)]);
    f.time += age;
    for (let i = 2; i <= count; i++) {
      await f.sink.submit([{ ...frame(i), data: { byteLength: size || 1 } }]);
    }
    assert.equal(f.refresh, 1);
    assert.equal(f.sink.takePressure().resets, 1);
    f.sink.close();
  }
});

test('high refresh absorbs a 100 ms burst, keeping strict size, age and byte bounds', async () => {
  for (const fps of [90, 120]) {
    for (const reason of ['overflow', 'stale', 'bytes', 'drain']) {
      const f = fixture(new FrameRate(fps));
      for (let i = 0; i < 2 + fps / 10; i++) {
        f.time = i * 1000 / fps;
        await f.sink.submit([frame(i, i === 0)]);
      }
      assert.equal(f.refresh, 0);
      if (reason === 'drain') {
        while (f.sink.inFlight) {
          f.resolve();
          await flush();
        }
        assert.equal(f.refresh, 0);
        assert.deepEqual(f.received, Array.from({ length: 2 + fps / 10 }, (_, i) => i));
      } else {
        if (reason !== 'overflow') {
          f.resolve();
          await flush();
        }
        if (reason === 'stale') f.time += 151;
        const next = frame(100);
        if (reason === 'bytes') next.data = { byteLength: 8 * 1024 * 1024 };
        await f.sink.submit([next]);
        assert.equal(f.refresh, 1);
      }
      f.sink.close();
    }
  }
});

test('continued deltas cannot turn the last retry into a per-second refresh loop', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const f = fixture();
  await f.sink.submit([frame(0, true)]);
  f.reject();
  await flush();
  for (const ms of [1500, 3000, 6000]) {
    f.time += ms;
    t.mock.timers.tick(ms);
  }
  assert.equal(f.refresh, 4);
  for (let i = 1; i <= 11; i++) {
    f.time += 1000;
    await f.sink.submit([frame(i)]);
  }
  assert.equal(f.refresh, 4);
  f.time += 1000;
  await f.sink.submit([frame(12)]);
  assert.equal(f.refresh, 5);
  f.sink.close();
});

test('resume refreshes only an open sink, retaining usable deltas and clearing old delay', async () => {
  const f = fixture();
  f.sink.network.add(500);
  await f.sink.submit([frame(0, true)]);
  await f.sink.submit([frame(1)]);
  f.sink.resume();
  f.sink.resume();
  assert.equal(f.refresh, 1);
  assert.equal(f.sink.network.current, undefined);
  f.resolve();
  await flush();
  assert.deepEqual(f.received, [0, 1]);
  f.sink.close();
  f.time += 6000;
  f.sink.resume();
  assert.equal(f.refresh, 1);
});

test('after a gap a previous path spike cannot hold down the new path FPS', () => {
  let time = 0;
  const r = new FrameRate(60, () => time);
  const ok = { peakMs: 0, resets: 0 };
  r.sample({ ...ok, resets: 1 }, 0);
  assert.equal(r.fps, 36);
  r.sample(ok, 30, 60);
  r.sample(ok, 30, 900);
  time = 6000;
  assert.equal(r.sample(ok, 30, 450), undefined);
  for (let i = 0; i < 3; i++) r.sample(ok, 30, 450);
  assert.equal(r.fps, 45);
});

test('network interruption, timeout, local stop, peer stop and invalid data stay distinct', () => {
  assert.deepEqual(closeStatus('transport'), ['statusInterrupted', 'error']);
  assert.deepEqual(closeStatus('timeout'), ['statusTimedOut', 'error']);
  assert.deepEqual(closeStatus('peer'), ['statusRemoteEnded', 'idle']);
  assert.deepEqual(closeStatus('local'), ['statusEnded', 'idle']);
  assert.deepEqual(closeStatus('error'), ['statusSessionError', 'error']);
});

test('a blocked decoder skips stale dependent frames on wake, but keeps an idle update', async () => {
  const f = fixture();
  await fillBothSlots(f);
  await f.sink.submit([frame(2), frame(3)]);
  f.time = 400;
  f.resolve();
  await flush();
  assert.deepEqual(f.received, [-1, 0]);
  assert.equal(f.refresh, 1);
  await f.sink.submit([frame(4), frame(5, true), frame(6)]);
  f.time = 850;
  f.resolve();
  await flush();
  assert.deepEqual(f.received, [-1, 0, 5, 6]);
  f.sink.close();
});

test('three hours of simulated status reports keep RTT state bounded and reset on resume', () => {
  let time = 0;
  const network = new NetworkHealth(() => time);
  const fps = new FrameRate(60, () => time);
  for (let i = 0; i < 10800; i++) {
    time += 1000;
    network.add(i % 900 < 4 ? 600 : 75, 1800);
    fps.sample({ peakMs: 0, resets: 0 }, fps.fps, network.takeDelay());
    assert.ok(fps.fps >= 10 && fps.fps <= 60);
  }
  assert.equal(network.samples.length, 60);
  assert.equal(network.stats.count, 30);
  assert.equal(fps.delays.length, 20);
  assert.equal(fps.fps, 60);
  network.reset();
  fps.resetPath();
  assert.equal(network.stats, undefined);
  assert.equal(fps.delays.length, 0);
});

test('a connection reuses a pending local decoder probe, then refreshes after a minute', async () => {
  let calls = 0, time = 0, complete;
  const prepare = decoderProbe(() => {
    calls++;
    return new Promise(resolve => { complete = resolve; });
  }, () => time);
  const focus = prepare();
  const connect = prepare();
  assert.equal(focus, connect);
  await flush();
  assert.equal(calls, 1);
  const choices = { h264: { hardware: true } };
  complete(choices);
  assert.equal(await connect, choices);
  time = 59999;
  assert.equal(await prepare(), choices);
  assert.equal(calls, 1);
  time++;
  const later = prepare();
  await flush();
  assert.equal(calls, 2);
  complete({ vp9: { hardware: false } });
  assert.ok((await later).vp9);
});

test('failed and empty decoder probes do not disable hardware on the next attempt', async () => {
  let calls = 0;
  const prepare = decoderProbe(() => {
    if (++calls === 1) throw Error('VideoDecoder unavailable');
    return calls === 2 ? {} : { h265: { hardware: true } };
  });
  assert.deepEqual(await prepare(), {});
  assert.deepEqual(await prepare(), {});
  assert.ok((await prepare()).h265.hardware);
  assert.equal(calls, 3);
});

test('a stuck capability check falls back, retries and ignores late replies', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let late;
  const prepare = decoderProbe(() => late ? { vp9: {} } : new Promise(resolve => { late = resolve; }));
  const first = prepare();
  await flush();
  t.mock.timers.tick(1500);
  assert.deepEqual(await first, {});
  assert.deepEqual(await prepare(), { vp9: {} });
  late({ h264: {} });
  await flush();
  assert.deepEqual(await prepare(), { vp9: {} });
});

test('a single low RTT outlier cannot repeatedly throttle an otherwise steady long route', () => {
  const r = new FrameRate(120);
  const normal = { peakMs: 0, resets: 0 };
  for (const delay of [...Array(10).fill(310), 18, ...Array(30).fill(310)]) {
    assert.equal(r.sample(normal, r.fps, delay), undefined);
  }
  assert.equal(r.sample(normal, 120, 480), undefined);
  assert.equal(r.sample(normal, 120, 510), 90);
});

test('a short stall recovers in six clean intervals; a failed probe backs off', () => {
  let now = 0;
  const r = new FrameRate(60, () => now);
  const step = (resets = 0, delay = 280) => {
    now += 1000;
    return r.sample({ peakMs: 2, resets }, r.fps, delay, { decoded: r.fps, decodeMs: 3 });
  };
  assert.equal(step(1), 36);
  assert.deepEqual(Array.from({ length: 6 }, () => step()), [undefined, 45, undefined, 56, undefined, 60]);
  assert.equal(step(1), 36);
  for (let i = 0; i < 7; i++) assert.equal(step(), undefined);
  assert.equal(step(), undefined);
  assert.equal(step(), 45);
  assert.equal(step(0, 0), undefined);
  assert.equal(step(), undefined);
  assert.equal(step(), 56);
});

test('queued byte accounting follows drain, key replacement, worker error and teardown', async () => {
  const f = fixture();
  await fillBothSlots(f);
  await f.sink.submit([frame(1), frame(2), frame(3), frame(4)]);
  assert.equal(f.sink.queuedBytes, 4);
  f.resolve();
  await flush();
  assert.equal(f.sink.queuedBytes, 1);
  await f.sink.submit([frame(5, true), frame(6)]);
  assert.equal(f.sink.queuedBytes, 2);
  f.resolve();
  await flush();
  assert.equal(f.sink.queuedBytes, 1);
  f.resolve();
  await flush();
  assert.equal(f.sink.queuedBytes, 0);
  await f.sink.submit([frame(7)]);
  f.reject();
  await flush();
  assert.equal(f.sink.queuedBytes, 0);
  assert.ok(f.sink.waitForKey);
  await f.sink.submit([frame(8, true), frame(9)]);
  f.sink.close();
  assert.equal(f.sink.queuedBytes, 0);
});

test('failed high-refresh probes hold the actual panel cadence without weakening network brakes', () => {
  let now = 0;
  const r = new FrameRate(120, () => now);
  const step = (resets = 0) => {
    now += 1000;
    const painted = Math.min(r.fps, 60);
    r.sample({ peakMs: 1, resets }, painted, 270, { decoded: r.fps, dropped: r.fps - painted, decodeMs: 4 });
    return r.fps;
  };
  for (let i = 0; i < 20; i++) step();
  assert.equal(r.fps, 60);
  for (let i = 0; i < 55; i++) assert.equal(step(), 60);
  for (let i = 0; i < 6; i++) step();
  assert.equal(r.fps, 75);
  assert.equal(step(1), 45);
  r.resetPath();
  assert.equal(r.probeAfter, 0);
});

test('repeated high-rate stalls bound memory and resume only from an independent picture', async () => {
  let now = 0, refresh = 0, last = -1;
  const jobs = [];
  const sink = new LiveVideoSink({
    submit(chunks) {
      for (const chunk of chunks) {
        if (!chunk.key) assert.equal(chunk.id, last + 1);
        last = chunk.id;
      }
      return new Promise(resolve => jobs.push(resolve));
    },
    close() {},
  }, () => refresh++, { now: () => now, rate: { cap: 120 } });
  // Hold both decoder slots for 20 frames in every second, then deliver
  // a new key. Repeat across alternating fast and distant network paths.
  for (let second = 0; second < 60; second++) {
    sink.network.add(second % 2 ? 380 : 28);
    for (let i = 0; i < 120; i++) {
      const id = second * 120 + i;
      now = Math.round(id * 1000 / 120);
      await sink.submit([frame(id, i === 0 || i === 24)]);
      assert.ok(jobs.length <= 2 && sink.inFlight <= 4);
      assert.ok(sink.queue.length <= 12 && sink.queuedBytes === sink.queue.length);
      if (i >= 20 && jobs.length) jobs.shift()();
    }
    assert.equal(last, second * 120 + 119);
    assert.equal(sink.takePressure().resets, 1);
    assert.equal(sink.timer, undefined);
  }
  await flush();
  assert.equal(sink.inFlight, 0);
  assert.equal(jobs.length, 0);
  sink.close();
  assert.equal(refresh, 60);
  assert.equal(sink.queuedBytes, 0);
});
