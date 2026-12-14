// Included only in the local build tests. Check the trust boundary at the
// point where the native desktop signs the actual peer DTLS fingerprint.
import assert from 'node:assert/strict';
import nacl from './.build/ferry/core/node_modules/tweetnacl/nacl-fast.js';
import { makeStubWorld, Pipe } from './.build/ferry/core/test/stub-peer';
import {
  create, toBinary, fromBinary, MessageSchema, IdPkSchema, RendezvousMessageSchema, connectSession,
} from 'ferry-core';

const peerId = '123456789';
const pin = 'sha-256 ' + Array(32).fill('AB').join(':');
const encode = (schema, obj) => toBinary(schema, create(schema, obj));
const message = (name, value) => encode(MessageSchema, { union: { case: name, value } });
const signal = (name, value) => encode(RendezvousMessageSchema, { union: { case: name, value } });
const signingSeed = nacl.randomBytes(32);
const signer = nacl.sign.keyPair.fromSeed(signingSeed);

for (const mode of ['missing', 'mismatch', 'closed', 'timeout', 'unavailable']) {
  const world = makeStubWorld({ peerId, signingSeed });
  const server = await world.connect('wss://hbbs.test:21118');
  const id = new Pipe();
  const channel = new Pipe();
  const candidates = [];
  let disposed = false;
  id.onSend = frame => {
    const req = fromBinary(RendezvousMessageSchema, frame).union.value;
    assert.equal(req.webrtcSdpOffer, 'offer');
    assert.equal(req.forceRelay, true);
    server.send(frame);
    server.recv(500).then(bytes => {
      const response = fromBinary(RendezvousMessageSchema, bytes).union.value;
      id.push(signal('iceCandidate', { sessionKey: 'matching', candidate: 'early' }));
      id.push(signal('relayResponse', { ...response, webrtcSdpAnswer: 'answer' }));
    });
  };
  const direct = {
    offer: Promise.resolve('offer'),
    onIce: (key, c) => candidates.push([key, c]),
    async open(socket, answer) {
      assert.equal(socket, id);
      assert.equal(answer, 'answer');
      if (mode === 'unavailable') return;
      if (mode === 'closed') channel.remoteClose(1006, 'lost');
      else if (mode !== 'timeout') {
        const pk = nacl.box.keyPair().publicKey;
        const dtlsFingerprint = mode === 'missing' ? '' : pin.replace('AB', 'CD');
        const proof = encode(IdPkSchema, { id: peerId, pk, dtlsFingerprint });
        channel.push(message('signedId', { id: nacl.sign(proof, signer.secretKey) }));
      }
      return { transport: channel, fingerprint: pin };
    },
    close() { disposed = true; channel.close(); },
  };
  const connection = connectSession({
    peerId, idServer: 'hbbs.test', pageIsHttps: true, serverKey: world.serverKey,
    password: crypto.randomUUID(), direct,
    connect: url => url.includes('hbbs.test') ? Promise.resolve(id) : world.connect(url),
  });
  if (mode === 'missing' || mode === 'mismatch') {
    await assert.rejects(connection, { code: 'BAD_SIGNATURE' });
    assert.equal(world.relaySent.length, 0);
  } else {
    const { session } = await connection;
    assert.equal(world.received.filter(m => m.union.case === 'loginRequest').length, 1);
    await session.close();
  }
  assert.equal(channel.sentRaw.length, 0);
  assert.deepEqual(candidates, [['matching', 'early']]);
  assert.ok(disposed && id.info);
  server.close();
}
console.log('Direct setup: early ICE, DTLS identity rejection and single-login relay fallback passed.');
