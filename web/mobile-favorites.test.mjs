import test from 'node:test';
import assert from 'node:assert/strict';
import { mobileFavorites } from './mobile-favorites.mjs';
import { newKey, vault } from './mobile-vault.mjs';

const id = '123456789', other = '987654321';
const custom = { gatewayOrigin: 'https://example.test', publicKey: 'key-a' };

function setup(t, profile = custom) {
  const state = { profile };
  const disk = new Map();
  const data = new Map();
  // Structured clones mirror IndexedDB. Encryption uses real Web Crypto.
  t.mock.method(vault, 'get', async key => structuredClone(disk.get(JSON.stringify(key))));
  t.mock.method(vault, 'put', async (key, record) => disk.set(JSON.stringify(key), structuredClone(record)));
  t.mock.method(vault, 'delete', async key => disk.delete(JSON.stringify(key)));
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const storage = {
    getItem(key) { return data.get(key) ?? null; },
    setItem(key, value) { data.set(key, value); },
  };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else delete globalThis.localStorage;
  });
  const open = () => mobileFavorites(() => state.profile);
  const favorites = open();
  const code = crypto.randomUUID();
  return { code, disk, storage, favorites, state, open, key: favorites.storageKey };
}

test('old favorites survive adding a code, renaming and reopening without a plaintext copy', async t => {
  const { code, disk, storage, favorites, open, key } = setup(t);
  storage.setItem(key, JSON.stringify([[other, 'office'], [id, 'home']]));
  assert.equal(favorites.reference(id), undefined);
  await favorites.save(id, 'home', { code });
  const ref = favorites.reference(id);
  assert.ok(ref);
  assert.ok(!storage.getItem(key).includes(code));
  const record = [...disk.values()][0];
  assert.equal(record.key.extractable, false);
  assert.deepEqual(Object.keys(record).sort(), ['iv', 'key', 'sealed']);
  await open().save(id, 'renamed');
  assert.deepEqual([...open().labels()], [[other, 'office'], [id, 'renamed']]);
  assert.equal(await open().unlock(id, ref), code);
  assert.equal(open().reference(other), undefined);
});

test('changing gateway, signing key or device ID cannot redirect a saved code', async t => {
  const { code, storage, favorites, state, key } = setup(t);
  await favorites.save(id, 'PC', { code });
  const ref = favorites.reference(id);
  for (const profile of [null, { login: 'public' }, { ...custom, publicKey: 'other' },
    { ...custom, gatewayOrigin: 'https://other.test' }]) {
    state.profile = profile;
    assert.equal(favorites.reference(id), undefined);
    await assert.rejects(favorites.unlock(id, ref));
  }
  state.profile = custom;
  const rows = JSON.parse(storage.getItem(key));
  rows[0][0] = other;
  storage.setItem(key, JSON.stringify(rows));
  await assert.rejects(favorites.unlock(other, ref));
});

test('public code requires the remembered login and cannot survive key deletion', async t => {
  const { code, favorites, state } = setup(t, { login: 'one' });
  await vault.put('one', { key: await newKey() });
  await favorites.save(id, 'home', { code });
  const ref = favorites.reference(id);
  assert.equal((await vault.get(['favorite', ref])).key, undefined);
  assert.equal(await favorites.unlock(id, ref), code);
  state.profile = { login: 'two' };
  assert.equal(favorites.reference(id), undefined);
  await assert.rejects(favorites.unlock(id, ref));
  await vault.delete('one');
  state.profile = { login: 'one' };
  await assert.rejects(favorites.unlock(id, ref));
});

test('replacement, clearing and unfavoriting discard old encrypted records', async t => {
  const { code, disk, favorites } = setup(t);
  await favorites.save(id, 'home', { code });
  const old = favorites.reference(id);
  await favorites.save(id, 'home', { code: code + '2' });
  await assert.rejects(favorites.unlock(id, old));
  assert.equal(disk.size, 1);
  assert.equal(await favorites.unlock(id, favorites.reference(id)), code + '2');
  await favorites.save(id, 'home', { clear: true });
  assert.equal(favorites.labels().get(id), 'home');
  assert.equal(favorites.reference(id), undefined);
  assert.equal(disk.size, 0);
  await favorites.save(id, 'home', { code });
  await favorites.save(id, null);
  assert.equal(disk.size, 0);
  assert.equal(favorites.labels().size, 0);
});

test('write failures and cancellation never replace a working code or leave a pending one', async t => {
  const { code, disk, favorites, storage } = setup(t);
  await favorites.save(id, 'home', { code });
  const ref = favorites.reference(id);
  await assert.rejects(favorites.save(id, 'new', { code: code + '2', signal: AbortSignal.abort() }));
  storage.setItem = () => { throw Error('quota'); };
  await assert.rejects(favorites.save(id, 'new', { code: code + '3' }));
  assert.equal(disk.size, 1);
  assert.equal(await favorites.unlock(id, ref), code);
  assert.equal(favorites.labels().get(id), 'home');
});
