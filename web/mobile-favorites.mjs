import { vault, decryptRecord, encryptRecord, newKey } from './mobile-vault.mjs';

const storageKey = 'yoridesk-mobile-favorites';
const validId = id => typeof id === 'string' && /^\d{6,16}$/.test(id);

// Existing [id, name] pairs stay valid. The optional third element is an
// opaque reference only. Codes and CryptoKeys never enter localStorage.
function entries(raw = localStorage.getItem(storageKey)) {
  const records = new Map();
  const rows = JSON.parse(raw || '[]');
  if (!Array.isArray(rows)) throw Error('Invalid favorites');
  for (const row of rows) {
    if (!Array.isArray(row)) continue;
    const [id, name, saved] = row;
    if (!validId(id) || typeof name !== 'string') continue;
    const record = [id, name.slice(0, 32)];
    if (typeof saved?.ref === 'string' && typeof saved.scope === 'string')
      record.push({ ref: saved.ref, scope: saved.scope });
    records.set(id, record);
  }
  return records;
}

// Separate key namespace from account records, even if a reference is corrupted.
const slot = ref => ['favorite', ref];
const context = (id, scope, ref) => JSON.stringify(['favorite', id, scope, ref]);
function discard(ref) {
  return vault.delete(slot(ref)).catch(() => {});
}

export function mobileFavorites(owner) {
  // Public codes use the remembered login's key. Signing out destroys that
  // key. A self-hosted route is isolated by gateway and server public key.
  function active() {
    const current = owner();
    if (current?.login) return { scope: JSON.stringify(['public', current.login]), login: current.login };
    if (current?.gatewayOrigin && current.publicKey)
      return { scope: JSON.stringify(['custom', current.gatewayOrigin, current.publicKey]) };
    return {};
  }
  async function loginKey(login) {
    const record = await vault.get(login);
    if (!record?.key) throw Error('Login inactive');
    return record.key;
  }
  function reference(id) {
    try {
      const saved = entries().get(id)?.[2];
      if (saved && saved.scope === active().scope) return saved.ref;
    } catch { /* No automatic fill when storage is unavailable. */ }
  }
  async function unlock(id, ref) {
    const { scope, login } = active();
    if (!scope || !ref || reference(id) !== ref) throw Error('Saved code unavailable');
    const record = await vault.get(slot(ref));
    const key = login ? await loginKey(login) : record.key;
    const code = await decryptRecord(key, context(id, scope, ref), record);
    if (!code || reference(id) !== ref) throw Error('Saved code changed');
    return code;
  }
  async function save(id, name, { code, clear, signal } = {}) {
    if (!validId(id)) throw Error('Invalid device');
    const before = localStorage.getItem(storageKey);
    const records = entries(before);
    const previous = records.get(id)?.[2];
    let saved = previous;
    let pending;
    try {
      if (name === null || clear) saved = undefined;
      else if (code) {
        const { scope, login } = active();
        if (!scope) throw Error('No active profile');
        const ref = crypto.randomUUID();
        const key = login ? await loginKey(login) : await newKey();
        const record = await encryptRecord(key, context(id, scope, ref), code);
        if (!login) record.key = key;
        pending = ref;
        await vault.put(slot(ref), record);
        if (active().scope !== scope || localStorage.getItem(storageKey) !== before)
          throw Error('Favorites changed');
        saved = { ref, scope };
      }
      signal?.throwIfAborted();
      if (name === null) records.delete(id);
      else records.set(id, saved ? [id, name, saved] : [id, name]);
      localStorage.setItem(storageKey, JSON.stringify([...records.values()]));
    } catch (error) {
      if (pending) await discard(pending);
      throw error;
    }
    if (previous && previous !== saved) await discard(previous.ref);
  }
  return {
    storageKey, reference, unlock, save,
    get available() { return !!active().scope; },
    labels() {
      try { return new Map([...entries()].map(([id, [, name]]) => [id, name])); }
      catch { return new Map(); }
    },
  };
}
