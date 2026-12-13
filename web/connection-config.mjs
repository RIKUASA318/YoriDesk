const PUBLIC_ID_SERVER = 'rs-ny.rustdesk.com';
const PUBLIC_SERVER_KEY = 'OeVuKk5nlHiXp+APNn0Y3pC1Iwpwn44JGqrQCsWqmBw=';
// Read only the fields we persist. A damaged custom configuration must
// still require repair, never silently change the route to the public service.
export function serverPreferences(raw) {
  let value;
  try { value = JSON.parse(raw); } catch { /* Empty storage or invalid JSON. */ }
  if (!['public', 'custom'].includes(value?.mode)) value = { mode: raw == null ? 'public' : 'custom' };
  return {
    mode: value.mode,
    gatewayOrigin: typeof value?.gatewayOrigin === 'string' ? value.gatewayOrigin : '',
    publicKey: typeof value?.publicKey === 'string' ? value.publicKey : '',
  };
}

// Ferry supplies virtual WebSocket service addresses. Never forward a path,
// credentials or query parameters, or let a relay choose another protocol.
function serviceAddress(url) {
  const addr = new URL(url);
  if (!['ws:', 'wss:'].includes(addr.protocol) || addr.username || addr.password ||
      addr.href !== addr.origin + '/' || !['21118', '21119'].includes(addr.port)) {
    throw Error('Invalid service address');
  }
  return addr;
}

export async function loadGateway() {
  const response = await fetch('./config.json', {
    mode: 'same-origin', redirect: 'error', credentials: 'omit', cache: 'no-store',
    referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw Error('invalidGateway');
  const { publicKey, gatewayOrigin = location.origin } = await response.json();
  return buildCustomConnection(gatewayOrigin, publicKey);
}

export function buildCustomConnection(gatewayOrigin, publicKey, origin = location.origin) {
  let gateway;
  try {
    gateway = new URL(gatewayOrigin.trim());
  } catch {
    throw Error('invalidGateway');
  }
  const local = gateway.origin === origin && gateway.protocol === 'http:' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(gateway.hostname);
  if (gateway.origin !== gatewayOrigin.trim().replace(/\/+$/, '') ||
      (gateway.protocol !== 'https:' && !local)) {
    throw Error('invalidGateway');
  }
  const cleanKey = typeof publicKey === 'string' ? publicKey.trim() : '';
  if (!/^[a-zA-Z0-9+/]{43}=$/.test(cleanKey) || btoa(atob(cleanKey)) !== cleanKey) {
    throw Error('invalidKey');
  }
  return {
    idServer: gateway.hostname,
    serverKey: cleanKey,
    endpoint(url) {
      const { port } = serviceAddress(url);
      const target = new URL(port === '21118' ? '/ws/id' : '/ws/relay', gateway.origin);
      target.protocol = gateway.protocol === 'https:' ? 'wss:' : 'ws:';
      return target.href;
    },
  };
}

export function buildPublicConnection(account) {
  return {
    idServer: PUBLIC_ID_SERVER,
    myId: account.id,
    token: account.token,
    serverKey: PUBLIC_SERVER_KEY,
    endpoint(url) {
      const addr = serviceAddress(url);
      if (addr.port === '21118' && addr.hostname === PUBLIC_ID_SERVER) {
        return 'wss://' + PUBLIC_ID_SERVER + '/ws/id';
      }
      if (addr.port === '21119' && /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+rustdesk\.com$/.test(addr.hostname)) {
        return 'wss://' + addr.hostname + '/ws/relay';
      }
      throw Error('Unsupported relay host');
    },
  };
}
