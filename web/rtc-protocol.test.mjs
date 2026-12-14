import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeOffer, decodeAnswer, fingerprint, fragment, reassembler, pairRoute } from './rtc-protocol.mjs';

const pin = 'sha-256 ' + Array(32).fill('8A').join(':');
const sdp = 'v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\na=fingerprint:' + pin + '\r\n';
const wrap = (sdp, type = 'answer') => 'webrtc://' + btoa(JSON.stringify({ type, sdp }));

test('native offer envelope keeps its ICE routing key and trickles addresses separately', () => {
  const data = encodeOffer(sdp + 'a=candidate:host\r\na=end-of-candidates\r\n');
  assert.equal(data.sessionKey, pin);
  assert.deepEqual(JSON.parse(atob(data.offer.slice(9))), { type: 'offer', ice_policy: 'all', sdp });
  assert.equal(decodeAnswer(wrap(sdp)).pin, pin);
});

test('a direct answer must identify a single DTLS channel', () => {
  for (const invalid of [sdp + sdp, sdp.replace(pin, ''), sdp + 'a=fingerprint:' + pin,
    sdp.replace('application', 'audio'), sdp.replace('sha-256', 'sha-1')]) {
    assert.throws(() => fingerprint(invalid));
  }
  for (const value of [wrap(sdp, 'offer'), wrap(sdp + '\rfoo'), 'http://invalid', 'webrtc://?']) {
    assert.throws(() => decodeAnswer(value));
  }
});

test('RustDesk SCTP fragments preserve empty frames, boundaries and consecutive video packets', () => {
  const receive = reassembler();
  for (const length of [0, 1, 60000, 60001, 120000, 130001]) {
    const frame = Uint8Array.from({ length }, (_, i) => i % 251);
    const parts = [];
    fragment(frame, part => parts.push(part));
    assert.equal(parts.length, Math.max(1, Math.ceil(length / 60000)));
    parts.forEach((part, i) => {
      const final = i === parts.length - 1;
      assert.equal(part[0], final ? 0 : 1);
      assert.ok(part.length <= 60001);
      assert.deepEqual(receive(part.buffer), final ? frame : null);
    });
  }
});

test('reject invalid and unbounded fragments', () => {
  for (const bad of [[], [1], [2, 33], new Uint8Array(60002)]) {
    assert.throws(() => reassembler()(new Uint8Array(bad).buffer));
  }
  const receive = reassembler();
  const chunk = new Uint8Array([1, 7]).buffer;
  for (let i = 0; i < 2048; i++) assert.equal(receive(chunk), null);
  assert.throws(() => receive(chunk));
});

test('a low RTT or a hidden IP is never sufficient evidence for a LAN label', () => {
  const host = address => ({ candidateType: 'host', address });
  const pc = host('192.168.8.20');
  assert.equal(pairRoute(host('192.168.8.5'), pc), 'lan');
  assert.equal(pairRoute(host('192.168.1.5'), pc), 'p2p');
  assert.equal(pairRoute(host('hidden.local'), pc), 'p2p');
  assert.equal(pairRoute({ candidateType: 'srflx' }, pc), 'p2p');
  assert.equal(pairRoute(undefined, undefined), 'p2p');
  assert.equal(pairRoute(pc, { candidateType: 'relay' }), 'relay');
});
