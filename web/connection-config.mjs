const PUBLIC_ID_SERVER = 'rs-ny.rustdesk.com';
const PUBLIC_SERVER_KEY = 'OeVuKk5nlHiXp+APNn0Y3pC1Iwpwn44JGqrQCsWqmBw=';
// Read only the fields we persist. A damaged custom configuration must
// still require repair, never silently change the route to the public service.
export function serverPreferences(raw) {
  let value;
  try { value = JSON.parse(raw); } catch { /* Empty storage or invalid JSON. */ }
  return {
    mode: value?.mode === 'custom' ? 'custom' : 'public',
    gatewayOrigin: typeof value?.gatewayOrigin === 'string' ? value.gatewayOrigin : '',
    publicKey: typeof value?.publicKey === 'string' ? value.publicKey : '',
  };
}

export function buildCustomConnection(gatewayOrigin, publicKey, origin = location.origin) {
  let gateway;
  try {
    gateway = new URL(gatewayOrigin.trim());
  } catch {
    throw Error('invalidGateway');
  }
  if (gateway.origin !== gatewayOrigin.trim().replace(/\/+$/, '') ||
      (gateway.protocol !== 'https:' && gateway.origin !== origin)) {
    throw Error('invalidGateway');
  }
  const cleanKey = typeof publicKey === 'string' ? publicKey.trim() : '';
  if (!/^[a-zA-Z0-9+/]{43}=$/.test(cleanKey)) {
    throw Error('invalidKey');
  }
  return {
    idServer: gateway.hostname,
    serverKey: cleanKey,
    endpoint(url) {
      const port = new URL(url).port;
      if (!['21118', '21119'].includes(port)) throw Error('Invalid service port');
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
      const addr = new URL(url);
      if (addr.port === '21118' && addr.hostname === PUBLIC_ID_SERVER) {
        return 'wss://' + PUBLIC_ID_SERVER + '/ws/id';
      }
      if (addr.port === '21119' && addr.hostname.endsWith('.rustdesk.com')) {
        return 'wss://' + addr.hostname + '/ws/relay';
      }
      throw Error('Unsupported relay host: ' + addr.hostname);
    },
  };
}
