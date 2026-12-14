import test from 'node:test';
import assert from 'node:assert/strict';
import { keyCatalog, validChord } from './handset-keys.mjs';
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
