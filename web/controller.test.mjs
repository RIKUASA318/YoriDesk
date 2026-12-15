import test from 'node:test';
import assert from 'node:assert/strict';
import { beginLogin, queryLogin, endLogin, needsPublicLogin } from './account.mjs';
import { connectionError } from './connection-errors.mjs';
import { formatDeviceId, pastedDeviceId } from './device.mjs';
import { fitDesktopMenu } from './session-bars.mjs';

test('desktop menus clear wrapped toolbar rows and stay reachable in a short window', () => {
  const props = {};
  const menu = {
    parentElement: { getBoundingClientRect: () => ({ left: 710, bottom: 42 }) },
    closest: () => ({ getBoundingClientRect: () => ({ bottom: 104 }) }),
    offsetWidth: 412,
    style: { setProperty: (name, value) => { props[name] = value; } },
  };
  fitDesktopMenu(menu, { innerWidth: 820, innerHeight: 386 });
  assert.deepEqual(props, { '--menu-left': '-310px', '--menu-gap': '70px', '--menu-height': '266px' });
  fitDesktopMenu(menu, { innerWidth: 1200, innerHeight: 180 });
  assert.deepEqual(props, { '--menu-left': '0px', '--menu-gap': '26px', '--menu-height': '104px' });
});

test('IDs match the native client, including older 10-digit machines', () => {
  assert.equal(formatDeviceId('123456789'), '123 456 789');
  assert.equal(formatDeviceId('123 456 789 0'), '1 234 567 890');
  assert.equal(formatDeviceId('1234567890123456'), '1 234 567 890 123 456');
  assert.equal(pastedDeviceId('本机设备码: 123 456 789\n临时验证码: 12345678'), '123 456 789');
  assert.equal(pastedDeviceId('This device ID: 1 234 567 890\r\nTemporary code: a1b2'), '1 234 567 890');
  assert.equal(pastedDeviceId('12345678901234567'), '');
  assert.equal(pastedDeviceId('123456789 | a1b2'), '');
  assert.equal(pastedDeviceId('临时验证码: 12345678'), '');
});

test('OIDC challenge, pending, success and logout use the same browser identity', async t => {
  const responses = [
    { url: 'https://github.com/login/oauth/authorize?state=mock', code: 'one+time&code' },
    { error: 'No authed oidc is found' },
    { type: 'access_token', access_token: 'test-token' },
    {},
  ];
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(new URL(url).origin, 'https://admin.rustdesk.com');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    assert.equal(options.cache, 'no-store');
    requests.push({ url: new URL(url), ...options });
    return Response.json(responses.shift());
  });
  const signal = new AbortController().signal;
  const challenge = await beginLogin('github', signal);
  assert.equal(await queryLogin(challenge, signal), null);
  const account = await queryLogin(challenge, signal);
  assert.equal(account.token, 'test-token');
  await endLogin(account);
  const [auth, query, , logout] = requests;
  assert.equal(auth.url.pathname, '/api/oidc/auth');
  const { op, id, uuid } = JSON.parse(auth.body);
  assert.equal(op, 'github');
  assert.equal(query.url.pathname, '/api/oidc/auth-query');
  assert.deepEqual(Object.fromEntries(query.url.searchParams), { code: challenge.code, id, uuid });
  assert.equal(logout.url.pathname, '/api/logout');
  assert.deepEqual(JSON.parse(logout.body), { id, uuid });
  assert.equal(logout.headers.Authorization, 'Bearer test-token');
});

test('wrong sign-in origins and incomplete authentication fail closed', async t => {
  const signal = new AbortController().signal;
  let result;
  t.mock.method(globalThis, 'fetch', async () => Response.json(result));
  for (const url of ['https://github.com.invalid/login/oauth/authorize',
    'http://github.com/login/oauth/authorize', 'https://github.com/other',
    'https://github.com@invalid.example/login/oauth/authorize',
    'https://login.microsoftonline.com/common/oauth2/v2.0/authorize']) {
    result = { url, code: 'one-time' };
    await assert.rejects(beginLogin('github', signal));
  }
  for (result of [{ type: '2fa', access_token: 'challenge' }, { type: 'access_token', access_token: '' }, { error: 'expired' }]) {
    await assert.rejects(queryLogin({ id: 'browser', uuid: 'uuid', code: 'code' }, signal));
  }
});

test('only explicit public rendezvous login failures should trigger reauthentication', () => {
  const message = 'This public server currently requires users to log in before connecting.';
  assert.equal(needsPublicLogin({ layer: 'rendezvous', message }), true);
  assert.equal(needsPublicLogin({ layer: 'session', message }), false);
  for (const msg of ['Connection not allowed', 'Login timeout', 'Wrong Password', 'Peer offline']) {
    assert.equal(needsPublicLogin({ layer: 'rendezvous', message: msg }), false);
  }
});


test('connection errors give a local action without displaying arbitrary relay text', () => {
  for (const [code, expected] of Object.entries({
    WRONG_PASSWORD: 'errWrongCode', NO_DISPLAY: 'errScreen', TOO_MANY_ATTEMPTS: 'errRateLimit',
    DIRECT_ONLY: 'errUnsupported', TIMEOUT: 'errTimeout', PASSWORD_REQUIRED: 'errApproval',
    WRONG_TWO_FACTOR: 'errTwoFactor', ID_NOT_EXIST: 'errOffline', UNKNOWN: 'errTransport',
  })) assert.equal(connectionError({ code, message: 'do not show this' }), expected);
  assert.equal(connectionError({ code: 'BAD_SIGNATURE', layer: 'secure' }), 'errIdentity');
  assert.equal(connectionError({ code: 'REFUSED', layer: 'rendezvous' }), 'errTransport');
});
