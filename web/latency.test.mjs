import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FrameRate, LiveVideoSink } from './latency.mjs';

const frame = (id, key = false) => ({ id, key, data: new Uint8Array(1) });
const flush = () => new Promise(resolve => setImmediate(resolve));

function fixture() {
  const log = { time: 0, refresh: 0, received: [], batches: [], closed: 0 };
  const worker = {
    submit(chunks) {
      log.batches.push(chunks.length);
      log.received.push(...chunks.map(chunk => chunk.id));
      return new Promise((resolve, reject) => Object.assign(log, { resolve, reject }));
    },
    close() { log.closed++; },
  };
  log.sink = new LiveVideoSink(worker, () => log.refresh++, () => log.time);
  return log;
}

test('ordered decoding and last frame delivery even when desktop stops changing', async () => {
  const f = fixture();
  await f.sink.submit([frame(0, true)]);
  assert.deepEqual(f.received, [0]);
  await f.sink.submit([frame(1), frame(2)]);
  f.time = 30;
  f.resolve();
  await flush();
  f.resolve();
  await flush();
  assert.deepEqual(f.received, [0, 1, 2]);
  assert.deepEqual(f.batches, [1, 2]);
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
  assert.deepEqual(f.received, [0, 302, 303]);
  f.sink.close();
});

test('stale or oversized queue requires a key and does not flood refresh', async () => {
  const f = fixture();
  await f.sink.submit([frame(0, true)]);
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
  assert.deepEqual(f.received, [0, 5]);
  f.reject();
  await flush();
  assert.equal(f.refresh, 2);
  f.sink.close();
});

test('switch and close discard obsolete work including late worker errors', async () => {
  const f = fixture();
  await f.sink.submit([frame(0, true)]);
  await f.sink.submit([frame(1)]);
  f.sink.switchDisplay();
  await f.sink.submit([frame(2, true), frame(3)]);
  f.reject();
  await flush();
  assert.deepEqual(f.received, [0, 2, 3]);
  f.sink.close();
  f.reject();
  await flush();
  await f.sink.submit([frame(4, true)]);
  assert.deepEqual(f.received, [0, 2, 3]);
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
