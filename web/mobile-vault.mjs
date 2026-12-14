const DB = 'yoridesk-mobile-login';
const STORE = 'public';

function access(mode, action) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    let tx, done = false;
    const fail = () => {
      done = true;
      clearTimeout(timer);
      reject(Error('Mobile storage unavailable'));
    };
    // Do not strand the app at startup if storage is locked by the OS.
    const timer = setTimeout(() => {
      fail();
      try { tx?.abort(); } catch { /* already finished */ }
    }, 2000);
    open.onblocked = open.onerror = fail;
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onsuccess = () => {
      const db = open.result;
      try {
        if (done) return;
        tx = db.transaction(STORE, mode);
        tx.onabort = fail;
        const request = action(tx.objectStore(STORE));
        tx.oncomplete = () => {
          clearTimeout(timer);
          resolve(request.result);
        };
      } catch { fail(); }
      finally { db.close(); }
    };
  });
}

export const vault = {
  get: id => access('readonly', store => store.get(id)),
  put: (id, value) => access('readwrite', store => store.put(value, id)),
  delete: id => access('readwrite', store => store.delete(id)),
};

function algorithm(ref, iv) {
  return { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(DB + ':' + ref) };
}

export function newKey() {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function encryptRecord(key, ref, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = new TextEncoder().encode(value);
  try {
    const sealed = await crypto.subtle.encrypt(algorithm(ref, iv), key, bytes);
    return { iv, sealed };
  } finally { bytes.fill(0); }
}

export async function decryptRecord(key, ref, { iv, sealed }) {
  const bytes = new Uint8Array(await crypto.subtle.decrypt(algorithm(ref, iv), key, sealed));
  try { return new TextDecoder().decode(bytes); }
  finally { bytes.fill(0); }
}
