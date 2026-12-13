import test from 'node:test';
import assert from 'node:assert/strict';
import { installedMobile, usableLogin } from './mobile-login.mjs';
import { currentLogin, loginExpiry, loginRejected, queryLogin } from './account.mjs';

const identity = { id: 'sample-id', uuid: 'sample-uuid', token: 'test-only' };

test('only the hosted, secure, top-level standalone mobile app persists a public login', () => {
  const env = { isSecureContext: true, navigator: {}, matchMedia: () => ({ matches: false }) };
  env.top = env;
  assert.equal(installedMobile('mobile', true, env), false);
  env.navigator.standalone = true;
  assert.equal(installedMobile('mobile', true, env), true);
  assert.equal(installedMobile('desktop', true, env), false);
  assert.equal(installedMobile('mobile', false, env), false);
  delete env.navigator.standalone;
  env.matchMedia = value => ({ matches: value === '(display-mode: standalone)' });
  assert.equal(installedMobile('mobile', true, env), true);
  env.isSecureContext = false;
  assert.equal(installedMobile('mobile', true, env), false);
  env.isSecureContext = true;
  env.top = {};
  assert.equal(installedMobile('mobile', true, env), false);
});

test('session lifetime respects the earliest token deadline, including opaque tokens', () => {
  const now = 1800000000000;
  const jwt = 'header.' + btoa(JSON.stringify({ exp: now / 1000 + 60 })) + '.signature';
  assert.equal(loginExpiry({ access_token: jwt, expires_in: 3600 }, now), now + 60000);
  assert.equal(loginExpiry({ access_token: jwt, expires_at: now / 1000 + 5 }, now), now + 5000);
  assert.equal(loginExpiry({ access_token: 'opaque', expires_in: 0 }, now), now);
  assert.equal(loginExpiry({ access_token: 'opaque', expires_in: '120' }, now), now + 120000);
  assert.equal(loginExpiry({ access_token: 'an.opaque.token' }, now), undefined);
});

test('missing, expired and inactive mobile sessions cannot be reused', () => {
  const now = 1800000000000;
  const month = 30 * 86400000;
  assert.ok(usableLogin(identity, now - month + 1, now));
  assert.ok(!usableLogin(identity, now - month, now));
  assert.ok(!usableLogin(identity, NaN, now));
  assert.ok(!usableLogin(identity, now + month, now));
  assert.ok(!usableLogin({ ...identity, expiresAt: now }, now, now));
  for (const key of Object.keys(identity)) assert.ok(!usableLogin({ ...identity, [key]: '' }, now, now));
});

test('validation only contacts the fixed account service, never a custom server or redirect', async t => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://admin.rustdesk.com/api/currentUser');
    assert.equal(options.method, 'POST');
    assert.equal(options.redirect, 'error');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.headers.Authorization, 'Bearer test-only');
    assert.deepEqual(JSON.parse(options.body), { id: identity.id, uuid: identity.uuid });
    return new Response(null, { status: 401 });
  });
  assert.equal(await loginRejected({ ...identity, saveId: 'local-only', origin: 'https://other.invalid' },
    new AbortController().signal), true);
});

test('keep a saved login on network errors, rate limits and server failures', async t => {
  const signal = new AbortController().signal;
  const responses = [Response.json({}), new Response(null, { status: 429 }),
    Response.json({ error: 'unauthorized' }, { status: 503 }), new Response('<html>'),
    Response.json({ error: 'expired access token' })];
  t.mock.method(globalThis, 'fetch', async () => {
    if (!responses.length) throw Error('offline');
    return responses.shift();
  });
  for (const rejected of [false, false, false, false, true, false]) {
    assert.equal(await loginRejected(identity, signal), rejected);
  }
});

test('temporary browser logins also expire before starting another connection', async t => {
  const now = 1800000000000;
  assert.ok(currentLogin(identity, now));
  assert.ok(currentLogin({ ...identity, expiresAt: now + 1 }, now));
  assert.ok(!currentLogin({ ...identity, expiresAt: now }, now));
  assert.ok(!currentLogin({ ...identity, expiresAt: 'bad' }, now));
  t.mock.method(globalThis, 'fetch', async () => Response.json({
    type: 'access_token', access_token: 'temporary', expires_in: 0,
  }));
  await assert.rejects(queryLogin({ ...identity, code: 'test' }, new AbortController().signal), /expired/);
});
