import test from 'node:test';
import assert from 'node:assert/strict';
import { baseRate, streamTarget, canTryColor, mbPerMinute, vp9ColorCodec } from './stream-quality.mjs';

test('stream targets follow the desktop pixel count, independent of phone orientation', () => {
  assert.equal(baseRate(1080, 1920), 2073);
  assert.equal(baseRate(3840, 2160), 5000);
  assert.equal(baseRate(1600, 900), 1500);
  assert.equal(baseRate(1280, 800), Math.round(1100 * 1280 * 800 / (1366 * 768)));
  assert.deepEqual(streamTarget(8, { width: 3840, height: 2160, codec: 'vp9' }), { custom: 80, kbps: 8000 });
  assert.deepEqual(streamTarget(12, { width: 1600, height: 900, codec: 'vp9' }), { custom: 400, kbps: 12000 });
});

test('match host quality ratios at codec transitions and respect encoder bounds', () => {
  const hd = { width: 1280, height: 720 };
  assert.equal(streamTarget(3, { ...hd, codec: 'h265' }).custom, 100);
  assert.equal(streamTarget(4, { ...hd, codec: 'h264' }).custom, 100);
  for (const codec of ['h264', 'h265', 'vp9']) {
    let last = 0;
    for (let mbps = 1; mbps <= 30; mbps++) {
      const { kbps, custom } = streamTarget(mbps, { ...hd, codec });
      assert.ok(Math.abs(kbps - mbps * 1000) <= 20);
      assert.ok(custom > last);
      last = custom;
    }
  }
  assert.deepEqual(streamTarget(30, { width: 640, height: 480, codec: 'vp9' }), { custom: 2000, kbps: 16000 });
  assert.equal(streamTarget(1, { width: 7680, height: 4320, codec: 'vp9' }).custom, 10);
  assert.equal(streamTarget(12, {}), null);
  for (const n of [0, NaN, 31, Infinity]) assert.equal(streamTarget(n, hd), null);
  assert.equal(mbPerMinute(8000), 60);
  assert.equal(mbPerMinute(12000), 90);
});

test('4:4:4 needs the peer and browser to support VP9 profile 1', async () => {
  const peer = { encoding: { i444: { vp9: true } } };
  const decoder = { async isConfigSupported(o) { return { supported: o.codec === vp9ColorCodec }; } };
  assert.equal(await canTryColor(peer, decoder), true);
  assert.equal(await canTryColor({}, decoder), false);
  assert.equal(await canTryColor({ encoding: { i444: { av1: true } } }, decoder), false);
  assert.equal(await canTryColor(peer, null), false);
  assert.equal(await canTryColor(peer, { isConfigSupported() { throw Error('No decoder'); } }), false);
  assert.equal(await canTryColor(peer, { isConfigSupported: () => ({ supported: false }) }), false);
});
