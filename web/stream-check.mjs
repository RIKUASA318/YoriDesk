// Bundled by build.sh against the patched sources. No external connections.
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { makeStubWorld, peerInfoResponse } from './.build/ferry/core/test/stub-peer';
import { connectSession, create, MessageSchema, VideoStream } from './.build/ferry/core/src/index';
import { LiveVideoSink } from './latency.mjs';

const peerId = '123456789';
const world = makeStubWorld({
  peerId,
  onLogin(request, reply) {
    assert.equal(request.videoAckRequired, false);
    reply(peerInfoResponse(1));
  },
});
const decoded = [];
const sink = new LiveVideoSink({
  async submit(chunks) { decoded.push(...chunks.map(chunk => chunk.data[0])); },
  close() {},
}, () => assert.fail('unexpected refresh'));
const video = new VideoStream({ sink, ackPolicy: 'streaming' });
const { session } = await connectSession({
  idServer: 'hbbs.test', serverKey: world.serverKey, peerId, password: 'stub',
  myId: 'test-browser', myName: 'Test', pageIsHttps: true, connect: world.connect,
  autoAckVideo: false, videoAckRequired: false, onEvent: e => video.onEvent(e),
});
video.attach(session);
try {
  // Send a burst without waiting for the viewer, including one other display.
  for (let i = 0; i < 5; i++) {
    world.reply(create(MessageSchema, {
      union: { case: 'videoFrame', value: {
        display: i === 4 ? 1 : 0,
        union: { case: 'vp9s', value: {
          frames: [{ key: i === 0, pts: BigInt(i), data: new Uint8Array([i]) }],
        } },
      } },
    }));
  }
  await setImmediate();
  assert.deepEqual(decoded, [0, 1, 2, 3]);
  assert.equal(video.stats.droppedOtherDisplay, 1);
  assert.equal(video.stats.acks, 0);
  assert(!world.received.some(m => m.union.case === 'misc' &&
    m.union.value.union.case === 'videoReceived'));
  console.log('Encrypted video loopback passed without frame acknowledgements');
} finally {
  video.close();
  await session.close();
}
