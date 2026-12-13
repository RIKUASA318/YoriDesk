import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { I18N } from './controller-i18n.mjs';
import { buildCustomConnection, buildPublicConnection, serverPreferences } from './connection-config.mjs';

const page = 'https://control.example';
const gateway = 'https://desk.example:8443';
const publicKey = 'A'.repeat(43) + '=';

test('custom routes use only the selected gateway and key, never browser account fields', () => {
  const raw = JSON.stringify({ mode: 'custom', gatewayOrigin: gateway, publicKey, token: 'unused', id: 'unused' });
  const prefs = serverPreferences(raw);
  assert.deepEqual(prefs, { mode: 'custom', gatewayOrigin: gateway, publicKey });
  const route = buildCustomConnection(prefs.gatewayOrigin, prefs.publicKey, page);
  assert.equal(route.idServer, 'desk.example');
  assert.equal(route.endpoint('ws://internal:21118'), 'wss://desk.example:8443/ws/id');
  assert.equal(route.endpoint('ws://internal:21119'), 'wss://desk.example:8443/ws/relay');
  assert.throws(() => route.endpoint('ws://internal:21000'));
  assert.ok(!('token' in route) && !('myId' in route));
});

test('an incomplete custom configuration needs repair before it can be used', () => {
  assert.equal(serverPreferences(null).mode, 'public');
  assert.equal(serverPreferences('corrupt').mode, 'public');
  const prefs = serverPreferences('{"mode":"custom","gatewayOrigin":4,"publicKey":{}}');
  assert.deepEqual(prefs, { mode: 'custom', gatewayOrigin: '', publicKey: '' });
  assert.throws(() => buildCustomConnection(prefs.gatewayOrigin, prefs.publicKey, page), /invalidGateway/);
  for (const bad of ['http://desk.example', 'https://user@desk.example', gateway + '/path', gateway + '?x=1']) {
    assert.throws(() => buildCustomConnection(bad, publicKey, page), /invalidGateway/);
  }
  for (const key of [null, {}, 'invalid', undefined]) {
    assert.throws(() => buildCustomConnection(gateway, key, page), /invalidKey/);
  }
});

test('public route restricts both WebSocket endpoints to the expected services', () => {
  const route = buildPublicConnection({ id: 'browser', token: 'sample' });
  assert.equal(route.myId, 'browser');
  assert.equal(route.token, 'sample');
  assert.equal(route.endpoint('ws://' + route.idServer + ':21118'), 'wss://' + route.idServer + '/ws/id');
  assert.equal(route.endpoint('ws://relay.rustdesk.com:21119'), 'wss://relay.rustdesk.com/ws/relay');
  assert.throws(() => route.endpoint('ws://relay.rustdesk.com:21118'));
  assert.throws(() => route.endpoint('ws://rustdesk.com.example:21119'));
});

test('all three controller languages cover both connection forms and toolbar labels', () => {
  const keys = Object.keys(I18N['zh-cn']).sort();
  assert.deepEqual(Object.keys(I18N).sort(), ['en', 'ja', 'zh-cn']);
  for (const [lang, catalog] of Object.entries(I18N)) {
    assert.deepEqual(Object.keys(catalog).sort(), keys, lang);
    for (const key of keys) assert.ok(catalog[key].trim(), lang + '/' + key);
  }
  for (const file of ['index.html', 'public-demo.html']) {
    const html = readFileSync(new URL(file, import.meta.url), 'utf8');
    for (const [, key] of html.matchAll(/data-i18n(?:-placeholder)?="([^"]+)"/g)) {
      assert.ok(keys.includes(key), file + '/' + key);
    }
  }
});
