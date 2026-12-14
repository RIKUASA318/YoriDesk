// hbb_common 4aa4ed26, WebRTCStream. One reliable ordered channel,
// one flag byte per SCTP message. A frame may span multiple messages.
const CHUNK = 60_000;
const MAX_FRAME = 64 * 1024 * 1024;

export function fragment(frame, send) {
  if (frame.byteLength > MAX_FRAME) throw Error('Frame too large');
  let offset = 0;
  do {
    const end = Math.min(frame.byteLength, offset + CHUNK);
    const block = new Uint8Array(1 + end - offset);
    block[0] = Number(end < frame.byteLength);
    block.set(frame.subarray(offset, end), 1);
    send(block);
    offset = end;
  } while (offset < frame.byteLength);
}

export function reassembler() {
  let parts = [], length = 0;
  return data => {
    const bytes = new Uint8Array(data);
    if (!bytes.length || bytes.length > CHUNK + 1 || bytes[0] > 1 ||
        (bytes[0] && bytes.length === 1) || parts.length >= 2048 ||
        length + bytes.length - 1 > MAX_FRAME) throw Error('Invalid WebRTC fragment');
    const part = bytes.subarray(1);
    if (!parts.length && !bytes[0]) return part;
    parts.push(part);
    length += part.length;
    if (bytes[0]) return null;
    const result = new Uint8Array(length);
    let at = 0;
    for (const chunk of parts) {
      result.set(chunk, at);
      at += chunk.length;
    }
    parts = [];
    length = 0;
    return result;
  };
}

// The native ICE routing key is the exact fingerprint attribute of the
// offer. Only accept a single data section with one unambiguous SHA-256 pin.
export function fingerprint(sdp) {
  const lines = sdp.split(/\r?\n/);
  const media = lines.filter(s => /^m=/i.test(s));
  const pins = lines.filter(s => /^a=fingerprint:/i.test(s));
  if (media.length !== 1 || !/^m=application \d+ UDP\/DTLS\/SCTP webrtc-datachannel$/i.test(media[0]) ||
      pins.length !== 1 || !/^a=fingerprint:sha-256 (?:[\da-f]{2}:){31}[\da-f]{2}$/i.test(pins[0])) {
    throw Error('Unsupported DTLS description');
  }
  return pins[0].slice('a=fingerprint:'.length);
}

export function encodeOffer(sdp) {
  const stripped = sdp.split(/\r?\n/).filter(line =>
    line && !/^a=(candidate:|end-of-candidates)/.test(line)).join('\r\n') + '\r\n';
  const sessionKey = fingerprint(stripped);
  const envelope = JSON.stringify({ type: 'offer', sdp: stripped, ice_policy: 'all' });
  return { sessionKey, offer: 'webrtc://' + btoa(envelope) };
}

export function decodeAnswer(endpoint) {
  if (!endpoint.startsWith('webrtc://') || endpoint.length > 16384) throw Error('Invalid WebRTC answer');
  const { type, sdp } = JSON.parse(atob(endpoint.slice(9)));
  if (type !== 'answer' || typeof sdp !== 'string' || /[\0]|\r(?!\n)/.test(sdp)) throw Error('Invalid SDP');
  return { type, sdp, pin: fingerprint(sdp) };
}

// Only describe the path as LAN when the selected host pair gives us
// positive evidence. WebKit may redact addresses, in which case keep P2P.
export function pairRoute(local, remote) {
  if (local?.candidateType === 'relay' || remote?.candidateType === 'relay') return 'relay';
  if (local?.candidateType !== 'host' || remote?.candidateType !== 'host') return 'p2p';
  const a = local.address || local.ip || '', b = remote.address || remote.ip || '';
  if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a) &&
      a.split('.').length === 4 && b.startsWith(a.slice(0, a.lastIndexOf('.') + 1))) return 'lan';
  return 'p2p';
}
