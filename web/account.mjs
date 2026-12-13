// The public account service is independent of the remote computer's access code.
// Never derive the API or sign-in destination from a custom gateway or peer.
const API = 'https://admin.rustdesk.com';
const providers = {
  google: 'https://accounts.google.com/o/oauth2/v2/auth',
  github: 'https://github.com/login/oauth/authorize',
  microsoft: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
};
const options = {
  credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer',
};

function post(body) {
  return { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

async function request(path, signal, init) {
  const response = await fetch(API + '/api/' + path, {
    ...options, ...init, signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
  });
  if (!response.ok) throw Error('Account service unavailable');
  return response.json();
}

export async function beginLogin(op, signal) {
  if (!Object.hasOwn(providers, op)) throw Error('Invalid provider');
  const id = crypto.randomUUID();
  const uuid = btoa(crypto.randomUUID());
  const result = await request('oidc/auth', signal, post({
    op, id, uuid, apiDomain: API,
    deviceInfo: { type: 'browser', os: 'Web', name: 'YoriDesk Web' },
  }));
  const url = new URL(result.url);
  if (url.username || url.password || url.origin + url.pathname !== providers[op] ||
      typeof result.code !== 'string' || !result.code || result.error) {
    throw Error('Invalid sign-in response');
  }
  return { id, uuid, code: result.code, url: url.href };
}

export async function queryLogin({ id, uuid, code }, signal) {
  const result = await request('oidc/auth-query?' + new URLSearchParams({ code, id, uuid }), signal);
  if (result.error?.includes('No authed oidc is found')) return null;
  if (result.error || result.type !== 'access_token' ||
      typeof result.access_token !== 'string' || !result.access_token.trim()) {
    throw Error('Sign-in not completed');
  }
  const identity = { id, uuid, token: result.access_token };
  const expiresAt = loginExpiry(result);
  if (expiresAt != null) identity.expiresAt = expiresAt;
  if (!currentLogin(identity)) throw Error('Sign-in expired');
  return identity;
}

export function currentLogin(identity, now = Date.now()) {
  return (identity?.expiresAt == null || (Number.isFinite(identity.expiresAt) && identity.expiresAt > now)) &&
    [identity?.id, identity?.uuid, identity?.token].every(v => typeof v === 'string' && v.trim().length > 0);
}

// Expiry hints can shorten local retention. The server still authenticates
// every connection, including when its access token is opaque.
export function loginExpiry(result, now = Date.now()) {
  const limits = [];
  const add = value => {
    if (value == null || value === '') return;
    const n = Number(value);
    const ms = Number.isFinite(n) ? (n < 1e12 ? n * 1000 : n) : Date.parse(value);
    if (Number.isFinite(ms)) limits.push(ms);
  };
  add(result.expires_at);
  if (result.expires_in != null && result.expires_in !== '' && Number.isFinite(Number(result.expires_in))) {
    limits.push(now + Number(result.expires_in) * 1000);
  }
  const parts = result.access_token?.split('.');
  if (parts?.length === 3) {
    try { add(JSON.parse(atob(parts[1].replaceAll('-', '+').replaceAll('_', '/'))).exp); }
    catch { /* not a JWT */ }
  }
  return limits.length ? Math.min(...limits) : undefined;
}

// Only an explicit rejection revokes a remembered login. Temporary outages,
// unsupported account APIs and browser CORS restrictions are not sign-outs.
export async function loginRejected({ id, uuid, token }, signal) {
  const init = post({ id, uuid });
  init.headers.Authorization = 'Bearer ' + token;
  try {
    const response = await fetch(API + '/api/currentUser', {
      ...options, ...init, signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
    });
    if (response.status === 401) return true;
    if (response.status >= 500 || response.status === 429) return false;
    const data = await response.json();
    return typeof data?.error === 'string' && needsPublicLogin({ layer: 'rendezvous', message: data.error });
  } catch { return false; }
}

export async function endLogin({ id, uuid, token }) {
  const init = post({ id, uuid });
  init.headers.Authorization = 'Bearer ' + token;
  await fetch(API + '/api/logout', { ...options, ...init, signal: AbortSignal.timeout(5000), keepalive: true });
}

export function needsPublicLogin(error) {
  return error?.layer === 'rendezvous' &&
    /log[ -]?in before connecting|please log[ -]?in first|login[-_ ]required|unauthorized|(?:invalid|expired) (?:access )?token/i.test(error.message);
}
