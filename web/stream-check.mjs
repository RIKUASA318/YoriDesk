// Bundled by build.sh against the patched sources. No external connections.
import './handset-check.mjs';
import './rtc-check.mjs';
import { vp9ColorCodec, streamTarget } from './stream-quality.mjs';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { makeStubWorld, peerInfoResponse } from './.build/ferry/core/test/stub-peer';
import { connectSession, create, MessageSchema, VideoStream, qualityMessage, videoLoginOption } from './.build/ferry/core/src/index';
import { InputFlow } from './input-flow.mjs';
import { FrameRate, LiveVideoSink, closeStatus } from './latency.mjs';

const peerId = '123456789';
const rate = new FrameRate(60);
const world = makeStubWorld({
  peerId,
  onLogin(request, reply) {
    assert.equal(request.videoAckRequired, false);
    assert.equal(request.option.customFps, 60);
    reply(peerInfoResponse(1));
  },
});
const decoded = [];
let release;
const held = new Promise(resolve => { release = resolve; });
const sink = new LiveVideoSink({
  async submit(chunks) {
    decoded.push(...chunks.map(chunk => chunk.data[0]));
    if (decoded.length <= 2) await held;
  },
  close() {},
}, () => assert.fail('unexpected refresh'), { now: () => 0, rate });
const video = new VideoStream({ sink, ackPolicy: 'streaming' });
const { session } = await connectSession({
  idServer: 'hbbs.test', serverKey: world.serverKey, peerId, password: 'stub',
  myId: 'test-browser', myName: 'Test', pageIsHttps: true, connect: world.connect,
  autoAckVideo: false, videoAckRequired: false,
  option: videoLoginOption({ quality: 'balanced', fps: rate.fps }),
  onEvent(e) {
    video.onEvent(e);
    if (e.type === 'message' && e.message.union.case === 'testDelay') {
      const { lastDelay, targetBitrate } = e.message.union.value;
      sink.network.add(lastDelay, targetBitrate);
    }
  },
});
video.attach(session);
try {
  // Hold both decode slots while the remaining frames arrive in a burst.
  world.reply(create(MessageSchema, {
    union: { case: 'testDelay', value: { lastDelay: 1385, targetBitrate: 499 } },
  }));
  for (let i = 0; i < 11; i++) {
    world.reply(create(MessageSchema, {
      union: { case: 'videoFrame', value: {
        display: i === 10 ? 1 : 0,
        union: { case: 'vp9s', value: {
          frames: [{ key: i === 0, pts: BigInt(i), data: new Uint8Array([i]) }],
        } },
      } },
    }));
  }
  await setImmediate();
  assert.deepEqual(decoded, [0, 1]);
  assert.equal(sink.network.current, 1385);
  assert.equal(sink.network.targetKbps, 499);
  release();
  await setImmediate();
  assert.deepEqual(decoded, Array.from({ length: 10 }, (_, i) => i));
  assert.equal(sink.takePressure().resets, 0);
  assert.equal(video.stats.droppedOtherDisplay, 1);
  assert.equal(video.stats.acks, 0);
  assert(!world.received.some(m => m.union.case === 'misc' &&
    m.union.value.union.case === 'videoReceived'));
  const caps = [90, 120, 30, 60];
  for (const cap of caps) {
    rate.setCap(cap);
    session.send(qualityMessage({ fps: rate.fps }));
  }
  await setImmediate();
  const requests = world.received.filter(m => m.union.case === 'misc' &&
    m.union.value.union.case === 'option').map(m => m.union.value.union.value.customFps);
  assert.deepEqual(requests, caps);
  const { custom } = streamTarget(8, { width: 3840, height: 2160, codec: 'vp9' });
  session.send(qualityMessage({ quality: { custom } }));
  await setImmediate();
  const choice = world.received.at(-1).union.value.union.value;
  assert.equal(choice.customImageQuality, 80 << 8);
  assert.equal(choice.customFps, 0, 'changing bitrate must not override frame pacing');
  // Use the real protobuf and encrypted session, with a backed-up sender.
  const input = new InputFlow(session, [{ bufferedAmount: 65536 }], () => 0);
  const move = (x, mask = 0) => input.send(create(MessageSchema, {
    union: { case: 'mouseEvent', value: { mask, x, y: 10 } },
  }));
  for (let x = 1; x <= 100; x++) move(x);
  move(100, 9);
  move(101);
  move(102);
  move(102, 10);
  await setImmediate();
  const received = world.received.filter(m => m.union.case === 'mouseEvent')
    .map(m => [m.union.value.x, m.union.value.mask]);
  assert.deepEqual(received, [[1, 0], [100, 0], [100, 9], [101, 0], [102, 0], [102, 10]]);
  world.relay().remoteClose(1006, 'test');
  assert.deepEqual(closeStatus((await session.closed).kind), ['statusInterrupted', 'error']);
  assert.ok(session.isClosed);
  assert.doesNotThrow(() => move(102, 10));
  assert.doesNotThrow(() => input.send(create(MessageSchema, { union: { case: 'keyEvent', value: { down: false } } })));
  input.close();
  console.log('Encrypted video loopback passed without frame acknowledgements');
} finally {
  video.close();
  await session.close();
}

// Exercise the patched worker renderer without relying on the machine's
// display cadence. Decode callbacks are async, as in WebCodecs.
const { VideoPipeline } = await import('./.build/ferry/core/src/video/pipeline');
const draws = [], closedFrames = [], ticks = [];
let clock = 0;
globalThis.performance = { now: () => clock };
globalThis.requestAnimationFrame = callback => ticks.push(callback);
globalThis.EncodedVideoChunk = class {
  constructor({ timestamp }) { this.timestamp = timestamp; }
};
globalThis.VideoDecoder = class {
  constructor({ output }) { this.output = output; }
  configure() {}
  decode({ timestamp }) {
    queueMicrotask(() => this.output({
      displayWidth: 640, displayHeight: 360, timestamp,
      close() { closedFrames.push(timestamp); },
    }));
  }
  close() {}
};
const sizes = [];
const pipeline = new VideoPipeline({
  onResize: (w, h) => sizes.push([w, h]),
  canvas: { width: 640, height: 360, getContext: () => ({ drawImage(frame) { draws.push(frame.timestamp); } }) },
});
const paint = timestampUs => pipeline.submit([{
  codec: 'vp9', key: timestampUs === 0, data: new Uint8Array(1), timestampUs,
}]);
await paint(0);
assert.deepEqual(draws, [0]);
assert.equal(ticks.length, 0);
clock = 8;
await paint(8000);
clock = 16;
await paint(16000);
assert.equal(ticks.length, 1);
ticks.shift()();
assert.deepEqual(draws, [0, 16000]);
clock = 200;
await paint(200000);
assert.deepEqual(draws, [0, 16000, 200000]);
assert.equal(ticks.length, 0);
clock = 215;
await paint(215000);
pipeline.close();
ticks.shift()();
assert.deepEqual(draws, [0, 16000, 200000]);
assert.deepEqual(sizes, [[640, 360]]);
assert.deepEqual(closedFrames, [0, 8000, 16000, 200000, 215000]);
console.log('First and idle frames paint immediately. Bursts coalesce and close cleanly.');

// A timed-out WebCodecs input may produce a late output or no output at
// all. Neither may shift the reply queue permanently or grow it forever.
const waiting = [];
globalThis.VideoDecoder = class extends globalThis.VideoDecoder {
  decode(chunk) { waiting.push(() => super.decode(chunk)); }
};
const slow = new VideoPipeline({
  ackTimeoutMs: 15,
  canvas: { getContext: () => ({ drawImage() {} }) },
});
const delayed = id => slow.submit([{
  codec: 'vp9', key: true, data: new Uint8Array(1), timestampUs: id,
}]);
await delayed(1);
assert.equal(slow.stats.ackTimeouts, 1);
assert.equal(slow.fifo.length, 0);
let done = false;
const next = delayed(2).then(() => { done = true; });
waiting.shift()();
await Promise.resolve();
await Promise.resolve();
assert.equal(done, false);
waiting.shift()();
await next;
assert.equal(slow.stats.ackTimeouts, 1);
for (let id = 3; id <= 5; id++) {
  clock += 250;
  await delayed(id);
  assert.equal(slow.fifo.length, 0);
}
clock += 250;
await assert.rejects(delayed(6), /decoder stopped/);
assert.equal(slow.stats.decodeErrors, 1);
const recovery = delayed(7);
for (const finish of waiting.splice(0)) finish();
await recovery;
assert.equal(slow.stats.decoded, 3);
slow.close();
console.log('Delayed outputs cannot settle newer requests. A silent decoder recovers on the next key.');

// Same-codec chroma switches reconfigure at a VP9 keyframe. A profile
// request alone cannot mark a decoded 4:2:0 frame as true color.
const configured = [];
globalThis.VideoDecoder = class {
  constructor({ output }) { this.output = output; }
  configure(config) { configured.push(config.codec); }
  decode({ timestamp }) {
    queueMicrotask(() => this.output({
      displayWidth: 640, displayHeight: 360, timestamp,
      format: timestamp === 2 ? 'I444' : 'I420', close() {},
    }));
  }
  close() {}
};
const color = new VideoPipeline({ canvas: { getContext: () => ({ drawImage() {} }) } });
for (const [timestampUs, header] of [0x82, 0xa2, 0xa2, 0x82].entries()) {
  clock += 200;
  await color.submit([{ codec: 'vp9', key: true, data: Uint8Array.of(header), timestampUs }]);
  assert.equal(color.stats.vp9I444, timestampUs === 2);
}
assert.deepEqual(configured, ['vp09.00.41.08', vp9ColorCodec, 'vp09.00.41.08']);
color.close();
console.log('VP9 profile switches and rendered chroma confirmation passed.');
