import test from 'node:test';
import assert from 'node:assert/strict';
import { keyCatalog, shortcutList, validChord } from './handset-keys.mjs';
import { canPower, privacyChoices, shutdownWindows } from './handset-power.mjs';
import { downloadBuffer, childPath, downloadLimit, fileNameAllowed, uploadAvailable } from './handset-transfer.mjs';

test('shortcuts use the peer OS and expose only supported system actions', () => {
  const shortcuts = (...args) => new Map(keyCatalog(...args).map(([label, ...keys]) => [label, keys]));
  const win = shortcuts(false, true);
  const mac = shortcuts(true, false);
  const linux = shortcuts(false, false);
  assert.deepEqual(win.get('copy'), ['ControlLeft', 'KeyC']);
  assert.deepEqual(win.get('taskView'), ['MetaLeft', 'Tab']);
  assert.deepEqual(mac.get('copy'), ['MetaLeft', 'KeyC']);
  assert.deepEqual(mac.get('missionControl'), ['ControlLeft', 'ArrowUp']);
  assert.equal(mac.has('taskView'), false);
  assert.equal(linux.has('Ctrl + Alt + Del'), false);
  for (const catalog of [win, mac, linux]) {
    const chords = [...catalog.values()];
    assert.equal(new Set(chords.map(k => k.join('+'))).size, chords.length);
    assert.ok(chords.every(k => validChord(k) || k.length === 1));
  }
});

test('translated desktop shortcuts match the peer key codes', () => {
  for (const lang of ['zh-cn', 'en', 'ja']) {
    const win = shortcutList(lang, false, true);
    const mac = shortcutList(lang, true, false);
    const paste = list => list.find(item => item.keys.at(-1) === 'KeyV');
    assert.equal(paste(win).chord, 'Ctrl + V');
    assert.equal(paste(mac).chord, '⌘ + V');
    assert.equal(paste(win).label, paste(mac).label);
    assert.equal(win.find(item => item.keys[0] === 'cad').chord, '');
    assert.ok(mac.every(item => !item.keys.includes('cad')));
  }
});

test('a saved custom shortcut can only contain unique modifiers and one physical key', () => {
  for (const code of ['F12', 'ArrowDown', 'Space', 'BracketRight', 'KeyK', 'Digit6']) {
    assert.equal(validChord(['MetaLeft', 'ShiftLeft', code]), true);
  }
  for (const chord of [null, 'abc', [], ['KeyA'], ['KeyA', 'KeyB'], ['AltLeft', 'AltLeft', 'Tab'],
    ['ControlLeft', 'cad'], ['MetaLeft', 'constructor'], ['ShiftLeft', 'F13'], ['MetaLeft', ['KeyA']]]) {
    assert.equal(validChord(chord), false);
  }
});

test('phone file browser only accepts one safe path segment on each platform', () => {
  assert.equal(childPath('C:\\Users\\test', '图片'), 'C:\\Users\\test\\图片');
  assert.equal(childPath('/Users/guest/', 'notes.txt'), '/Users/guest/notes.txt');
  for (const name of ['', '..', '../nested', 'sub\\item', '/root', 'Z:', 'photo.png.', 'NUL.txt', 'LPT1', 'a\x00', 'ab\u202ecd']) {
    assert.equal(fileNameAllowed(name), false);
    assert.throws(() => childPath('/home', name));
  }
});

test('upload checks existing names and in-progress files before sending bytes', () => {
  const entries = [{name:'Résumé.pdf'}, {name:'plans.txt.download'}];
  assert.equal(uploadAvailable('RE\u0301SUMÉ.pdf', entries), false);
  assert.equal(uploadAvailable('plans.TXT', entries), false);
  assert.equal(uploadAvailable('photo.png', entries), true);
});

test('a phone download cannot exceed the advertised size or include another file', async () => {
  assert.throws(() => downloadBuffer(downloadLimit + 1));
  const buffer = downloadBuffer(4);
  assert.throws(() => buffer.begin([{name:'nested/file', size:4n}]));
  assert.throws(() => buffer.begin([{name:'', size:5n}]));
  assert.throws(() => buffer.write(0, new Uint8Array(4)));
  buffer.begin([{name:'', size:4n}]);
  assert.throws(() => buffer.write(1, new Uint8Array(1)));
  buffer.write(0, Uint8Array.of(97,98));
  assert.throws(() => buffer.write(0, new Uint8Array(3)));
  assert.throws(() => buffer.blob());
  buffer.write(0, Uint8Array.of(99,100));
  assert.equal(await buffer.blob().text(), 'abcd');
});

test('Windows power shortcut is scoped to a live authorized session', async () => {
  const sent = [];
  const run = { windows: true, input: { sendKeys: chord => sent.push(chord) }, session: {} };
  const { signal } = new AbortController();
  const immediate = () => {};
  for (const key of ['keyboardDenied', 'restartDenied', 'offline', 'viewOnly', 'shutdownSent', 'restartSent']) {
    const blocked = { ...run, [key]: true };
    assert.equal(canPower(blocked), false);
    assert.equal(await shutdownWindows(blocked, signal, immediate), false);
  }
  assert.equal(await shutdownWindows({ ...run, windows: false }, signal, immediate), false);
  assert.equal(canPower({ ...run, session: { isClosed: true } }), false);
  assert.equal(sent.length, 0);
  assert.equal(await shutdownWindows(run, signal, immediate), true);
  assert.deepEqual(sent, [['MetaLeft', 'KeyX'], ['KeyU'], ['KeyU']]);
});

test('no delayed keys survive a cancellation, a closed connection or a revoked permission', async () => {
  for (const stop of [1, 2]) {
    for (const reason of ['abort', 'offline', 'restartDenied', 'keyboardDenied', 'closed']) {
      const controller = new AbortController();
      let sent = 0;
      const run = { windows: true, input: { sendKeys() { sent++; } }, session: {} };
      assert.equal(await shutdownWindows(run, controller.signal, () => {
        if (sent !== stop) return;
        if (reason === 'abort') controller.abort();
        else if (reason === 'closed') run.session.isClosed = true;
        else run[reason] = true;
      }), false);
      assert.equal(sent, stop);
    }
  }
});

test('only advertise recognized implementations of host-enabled screen privacy', () => {
  const choices = extras => privacyChoices({ features: { privacyMode: true }, platformAdditions: extras });
  const key = 'privacy_mode_impl_virtual_display';
  const mac = 'privacy_mode_impl_macos';
  const extras = JSON.stringify({ supported_privacy_mode_impl: [['unknown'], [mac], [key], [key]] });
  assert.deepEqual(privacyChoices({ platformAdditions: extras }), []);
  for (const malformed of ['{', undefined, 'null', '{}', '{"supported_privacy_mode_impl":["invalid"]}']) {
    assert.deepEqual(choices(malformed), []);
  }
  assert.deepEqual(choices(extras), [[mac, 'overlay'], [key, 'blank']]);
});
