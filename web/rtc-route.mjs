import {
  create, toBinary, RendezvousMessageSchema, parseRendezvousMessage, WsTransport,
} from 'ferry-core';
import { fragment, reassembler, encodeOffer, decodeAnswer, fingerprint, pairRoute } from './rtc-protocol.mjs';

// Mirror desktop's offer + trickle ICE over the existing ID socket. Never
// take STUN/TURN URLs from the remote peer. Private gateways stay private.
const publicIce = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
const MAX_ICE = 48;

async function bounded(work, ms) {
  let timer;
  try {
    return await Promise.race([work, new Promise(resolve => {
      timer = setTimeout(resolve, ms);
    })]);
  } finally { clearTimeout(timer); }
}

// The DataChannel already has DTLS. This adapter only translates message
// boundaries and close events to Ferry's queue, deadlines and backpressure.
function dataTransport(dc, stop) {
  const unpack = reassembler();
  const wire = {
    get bufferedAmount() { return dc.bufferedAmount; },
    close: stop,
    send(frame) {
      try { fragment(frame, block => dc.send(block)); }
      catch (error) { stop(); throw error; }
    },
  };
  const transport = new WsTransport(wire);
  dc.onclose = dc.onerror = () => {
    wire.onclose?.({ code: 1006, reason: 'WebRTC channel closed' });
    stop();
  };
  dc.binaryType = 'arraybuffer';
  dc.onmessage = event => {
    try {
      if (!(event.data instanceof ArrayBuffer)) throw Error('Non-binary frame');
      const data = unpack(event.data);
      if (data) wire.onmessage?.({ data });
    } catch { stop(); }
  };
  return transport;
}

async function selectedRoute(pc) {
  const ice = pc.sctp?.transport?.iceTransport;
  const pair = ice?.getSelectedCandidatePair?.();
  if (pair) return pairRoute(pair.local, pair.remote);
  const stats = await pc.getStats();
  let selected;
  stats.forEach(row => {
    if (row.type === 'transport' && row.selectedCandidatePairId) selected = stats.get(row.selectedCandidatePairId);
    if (!selected && row.type === 'candidate-pair' && row.nominated && row.state === 'succeeded') selected = row;
  });
  return pairRoute(stats.get(selected?.localCandidateId), stats.get(selected?.remoteCandidateId));
}

export function createDirectRoute({ peerId, publicRoute, onRoute }) {
  if (!globalThis.RTCPeerConnection || !globalThis.isSecureContext) return;
  let pc, dc, transport, closed = false, sessionKey, signal;
  let ready = false, opened, resend, disconnected;
  const connected = new Promise(resolve => { opened = resolve; });
  const local = [], pending = [], seen = new Set();
  function end() {
    if (closed) return;
    closed = true;
    opened(false);
    clearTimeout(resend);
    clearTimeout(disconnected);
    signal = null;
    if (pc) pc.onicecandidate = null;
    if (dc) dc.onmessage = null;
    transport?.close();
    dc?.close();
    pc?.close();
  }
  try {
    pc = new RTCPeerConnection({ iceServers: publicRoute ? publicIce : [] });
    dc = pc.createDataChannel('bootstrap', { ordered: true });
    transport = dataTransport(dc, end);
    dc.onopen = () => opened(true);
    pc.ondatachannel = event => event.channel.close();
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') end();
    };
    pc.oniceconnectionstatechange = () => {
      clearTimeout(disconnected);
      if (pc.iceConnectionState === 'disconnected') disconnected = setTimeout(end, 8000);
      if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'closed') end();
    };
  } catch { end(); return; }

  function sendIce(candidate) {
    if (!signal || closed) return;
    try {
      signal.send(toBinary(RendezvousMessageSchema, create(RendezvousMessageSchema, {
        union: { case: 'iceCandidate', value: { id: peerId, sessionKey, candidate } },
      })));
    } catch { /* ICE checks can finish even after signaling closes. */ }
  }
  pc.onicecandidate = ({ candidate }) => {
    // A policy-restricted browser may finish gathering without any route.
    if (!candidate && !local.length && dc.readyState !== 'open') opened(false);
    if (!candidate?.candidate || candidate.type === 'relay' || local.length >= MAX_ICE) return;
    const json = JSON.stringify(candidate.toJSON());
    local.push(json);
    sendIce(json);
  };
  const offer = bounded((async () => {
    const description = await pc.createOffer();
    const encoded = encodeOffer(description.sdp);
    sessionKey = encoded.sessionKey;
    await pc.setLocalDescription(description);
    return encoded.offer;
  })(), 900).catch(() => '').then(value => {
    if (!value) end();
    return closed ? '' : value;
  });

  function add(candidate) {
    pc.addIceCandidate({ candidate, sdpMLineIndex: 0 }).catch(() => {});
  }
  function onIce(key, json) {
    if (closed || !sessionKey || key !== sessionKey || json.length > 2048 || seen.size >= MAX_ICE) return;
    try {
      const { candidate } = JSON.parse(json);
      if (typeof candidate !== 'string' || !/^candidate:[^\r\n]+ typ (host|srflx|prflx)\b/.test(candidate) ||
          /[\r\n]/.test(candidate) || seen.has(candidate)) return;
      seen.add(candidate);
      if (ready) add(candidate);
      else pending.push(candidate);
    } catch { /* One malformed candidate must not invalidate the others. */ }
  }
  async function readIce(socket) {
    try {
      while (!closed && signal) {
        const { union } = parseRendezvousMessage(await socket.recv(3000));
        if (union.case === 'iceCandidate') onIce(union.value.sessionKey, union.value.candidate);
      }
    } catch { /* A legacy ID server can close after its answer. */ }
  }
  async function negotiate(socket, answer) {
    const { type, sdp, pin } = decodeAnswer(answer);
    signal = socket;
    local.forEach(sendIce);
    // The last hop from the ID server to a desktop may be UDP.
    resend = setTimeout(() => local.forEach(sendIce), 240);
    void readIce(socket);
    await pc.setRemoteDescription({ type, sdp });
    if (closed || fingerprint(pc.remoteDescription.sdp).toLowerCase() !== pin.toLowerCase()) return;
    ready = true;
    pending.splice(0).forEach(add);
    if (!await connected || closed || dc.readyState !== 'open') return;
    // The browser verifies DTLS against the remote SDP. Ferry additionally
    // requires this same fingerprint in the peer's signed identity.
    return { transport, fingerprint: pin };
  }
  async function open(socket, answer) {
    let channel;
    try {
      if (!closed) channel = await bounded(negotiate(socket, answer), 2500);
      return channel;
    } catch { return; }
    finally {
      clearTimeout(resend);
      signal = null;
      pc.onicecandidate = null;
      if (!channel) end();
    }
  }
  function identify() {
    if (closed || dc.readyState !== 'open') return;
    onRoute('p2p');
    const refresh = () => selectedRoute(pc).then(route => {
      if (!closed) onRoute(route);
    }).catch(() => {});
    pc.sctp?.transport?.iceTransport?.addEventListener?.('selectedcandidatepairchange', refresh);
    refresh();
  }
  return { offer, open, onIce, close: end, identify, get bufferedAmount() { return dc.bufferedAmount; } };
}

// Login and file authorization stay in the shared session layer. Only
// retry a legacy ID server before a session or credential exchange exists.
export async function connectRouted(connectSession, opts, attempt, relayOnly) {
  attempt.route = 'relay';
  const direct = !relayOnly && createDirectRoute({
    peerId: opts.peerId,
    publicRoute: attempt.publicRoute,
    onRoute(name) { attempt.route = name; },
  });
  if (!direct) return connectSession(opts);
  attempt.sockets.add(direct);
  try {
    const result = await connectSession({ ...opts, direct });
    if (!result.relayUrl) direct.identify();
    else {
      direct.close();
      attempt.sockets.delete(direct);
    }
    return result;
  } catch (error) {
    direct.close();
    attempt.sockets.delete(direct);
    if (error.layer === 'rendezvous' && ['CLOSED', 'TIMEOUT', 'DIRECT_ONLY'].includes(error.code) &&
        await direct.offer) return connectSession(opts);
    throw error;
  }
}
