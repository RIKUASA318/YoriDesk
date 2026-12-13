// Bundled by build.sh against the patched sources. No external connections.
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { makeStubWorld, peerInfoResponse } from './.build/ferry/core/test/stub-peer';
import { connectSession, create, MessageSchema, VideoStream } from './.build/ferry/core/src/index';
import { LiveVideoSink, closeStatus } from './latency.mjs';

const peerId = '123456789';
const world = makeStubWorld({
  peerId,
  onLogin(request, reply) {
    assert.equal(request.videoAckRequired, false);
    reply(peerInfoResponse(1));
  },
});
const decoded = [];
let release;
const held = new Promise(resolve => { release = resolve; });
const sink = new LiveVideoSink({
  async submit(chunks) {
    decoded.push(...chunks.map(chunk => chunk.data[0]));
    if (decoded.length === 1) await held;
  },
  close() {},
}, () => assert.fail('unexpected refresh'), () => 0);
const video = new VideoStream({ sink, ackPolicy: 'streaming' });
const { session } = await connectSession({
  idServer: 'hbbs.test', serverKey: world.serverKey, peerId, password: 'stub',
  myId: 'test-browser', myName: 'Test', pageIsHttps: true, connect: world.connect,
  autoAckVideo: false, videoAckRequired: false,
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
  // Use the actual encrypted message path and hold the first decode while
  // nine dependent frames and one unrelated display arrive in a burst.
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
  assert.deepEqual(decoded, [0]);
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
  world.relay().remoteClose(1006, 'test');
  assert.deepEqual(closeStatus((await session.closed).kind), ['statusInterrupted', 'error']);
  console.log('Encrypted video loopback passed without frame acknowledgements');
} finally {
  video.close();
  await session.close();
}
