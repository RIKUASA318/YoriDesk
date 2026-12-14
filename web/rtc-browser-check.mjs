// Local browser test only. No STUN, real ID servers, secrets or remote machines.
// Use two real RTC endpoints and Ferry's in-memory ID and relay fixtures.
import nacl from './.build/ferry/core/node_modules/tweetnacl/nacl-fast.js';
import { makeStubWorld, Pipe, peerInfoResponse } from './.build/ferry/core/test/stub-peer';
import {
  connectSession, create, fromBinary, toBinary, MessageSchema, IdPkSchema, RendezvousMessageSchema,
} from 'ferry-core';
import { connectRouted } from './rtc-route.mjs';
import { fingerprint, fragment, reassembler } from './rtc-protocol.mjs';

function check(ok, msg) { if (!ok) throw Error(msg); }
const encode = (schema, value) => toBinary(schema, create(schema, value));
const bytes = (name, value) => encode(MessageSchema, { union: { case: name, value } });
const signal = (name, value) => encode(RendezvousMessageSchema, { union: { case: name, value } });

export async function exercise(mode) {
  const id = '123456789';
  const signingSeed = nacl.randomBytes(32);
  const signing = nacl.sign.keyPair.fromSeed(signingSeed);
  const box = nacl.box.keyPair();
  let logins = 0, publicKeys = 0, relay = 0, offers = 0;
  const world = makeStubWorld({ signingSeed, peerId: id, onLogin(_, reply) {
    logins++;
    reply(peerInfoResponse(1));
  } });
  const server = await world.connect('wss://hbbs.test:21118');
  const path = new Pipe();
  let pc, send, error;
  const attempt = { sockets: new Set() };
  const counters = { up: 0, down: 0 };
  const payload = new Uint8Array(130001).fill(79);
  async function answer(request, reply) {
    const desc = JSON.parse(atob(request.webrtcSdpOffer.slice(9)));
    check(desc.ice_policy === 'all' && request.forceRelay, 'offer lost its fallback');
    const sessionKey = fingerprint(desc.sdp);
    pc = new RTCPeerConnection({ iceServers: [] });
    pc.onicecandidate = ({ candidate }) => {
      if (!candidate || mode === 'blocked') return;
      const json = JSON.stringify(candidate.toJSON());
      path.push(signal('iceCandidate', { sessionKey, candidate: json }));
    };
    pc.ondatachannel = ({ channel }) => {
      check(channel.label === 'bootstrap' && channel.ordered, 'wrong data channel');
      channel.binaryType = 'arraybuffer';
      const receive = reassembler();
      send = frame => fragment(frame, part => channel.send(part));
      const start = () => {
        const dtlsFingerprint = mode === 'bad-pin' ? sessionKey : fingerprint(pc.localDescription.sdp);
        const signed = nacl.sign(encode(IdPkSchema, { id, pk: box.publicKey, dtlsFingerprint }), signing.secretKey);
        send(bytes('signedId', { id: signed }));
      };
      if (channel.readyState === 'open') start();
      else channel.onopen = start;
      channel.onmessage = ({ data }) => {
        const frame = receive(data);
        if (!frame) return;
        const { union: msg } = fromBinary(MessageSchema, frame);
        if (msg.case === 'publicKey') {
          publicKeys++;
          const key = nacl.box.open(msg.value.symmetricValue, new Uint8Array(24), msg.value.asymmetricValue, box.secretKey);
          check(key?.length === 32, 'key exchange failed');
          send(bytes('hash', { salt: 'SALT', challenge: 'CHAL' }));
        } else if (msg.case === 'loginRequest') {
          logins++;
          check(msg.value.password.length === 32, 'missing challenge response');
          send(toBinary(MessageSchema, peerInfoResponse(1)));
        } else if (msg.case === 'clipboard') counters.up = msg.value.content.length;
      };
    };
    await pc.setRemoteDescription(desc);
    const local = await pc.createAnswer();
    await pc.setLocalDescription(local);
    reply.union.value.webrtcSdpAnswer = 'webrtc://' + btoa(JSON.stringify({ type: 'answer', sdp: local.sdp }));
    path.push(toBinary(RendezvousMessageSchema, reply));
  }
  async function receiveSignal(frame) {
    const { union: msg } = fromBinary(RendezvousMessageSchema, frame);
    if (msg.case === 'iceCandidate') {
      if (mode !== 'blocked') await pc.addIceCandidate(JSON.parse(msg.value.candidate));
      return;
    }
    if (msg.value.webrtcSdpOffer) {
      offers++;
      if (mode === 'dropped') return path.remoteClose(1006, 'legacy ID server');
    }
    server.send(frame);
    const response = await server.recv(500);
    if (mode === 'legacy' || mode === 'relay-only') return path.push(response);
    await answer(msg.value, fromBinary(RendezvousMessageSchema, response));
  }
  path.onSend = frame => receiveSignal(frame).catch(e => { error = e; path.close(); });
  const options = {
    idServer: 'hbbs.test', serverKey: world.serverKey, peerId: id, password: crypto.randomUUID(),
    myId: 'browser', myName: 'fixture', pageIsHttps: true,
    connect: async url => {
      if (url.includes('hbbs.test')) return mode === 'dropped' && offers ? server : path;
      relay++;
      return world.connect(url);
    },
    onEvent(event) {
      const u = event.message?.union;
      if (u?.case === 'clipboard') counters.down = u.value.content.length;
    },
  };
  let session;
  try {
    const result = await connectRouted(connectSession, options, attempt, mode === 'relay-only');
    session = result.session;
    check(logins === 1 && offers === Number(mode !== 'relay-only'), 'login or offer count');
    check(mode !== 'bad-pin', 'unbound channel accepted');
    if (mode === 'direct') {
      check(!relay && attempt.route !== 'relay' && publicKeys === 1, 'direct path required');
      send(bytes('clipboard', { content: payload }));
      session.send(create(MessageSchema, { union: { case: 'clipboard', value: { content: payload } } }));
      for (let i = 0; i < 60 && !(counters.up && counters.down); i++) await new Promise(r => setTimeout(r, 40));
      check(counters.up === payload.length && counters.down === payload.length, 'bidirectional reassembly');
    } else check(relay === 1 && attempt.route === 'relay', 'expected relay');
    return { mode, route: attempt.route, relay, offers, logins, ...counters };
  } catch (e) {
    if (error) throw error;
    if (mode === 'bad-pin' && e.code === 'BAD_SIGNATURE' && !relay && !logins && !publicKeys) return 'mismatched pin rejected before key or login';
    throw e;
  } finally {
    await session?.close();
    for (const socket of attempt.sockets) socket.close();
    pc?.close();
    path.close();
    server.close();
  }
}
