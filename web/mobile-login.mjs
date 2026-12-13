import { currentLogin } from './account.mjs';

// The installed phone app owns this record. The browser and desktop controller
// never open it. A local reference lets sign-out invalidate it synchronously,
// even if the app closes before IndexedDB finishes deleting the encrypted data.
const DB = 'yoridesk-mobile-login';
const STORE = 'public';
const REF = 'yoridesk-mobile-login-ref';
const OPT_OUT = 'yoridesk-mobile-no-remember';
const IDLE = 30 * 24 * 60 * 60 * 1000;

export function installedMobile(app, hosted, env = window) {
  return hosted && app === 'mobile' && env.isSecureContext && env.top === env &&
    (env.navigator.standalone === true || env.matchMedia('(display-mode: standalone)').matches);
}

export function usableLogin(identity, lastUsed, now = Date.now()) {
  return Number.isFinite(lastUsed) && lastUsed > now - IDLE && lastUsed <= now + 60000 &&
    currentLogin(identity, now);
}

function access(mode, action) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    let tx, done = false;
    const fail = () => {
      done = true;
      clearTimeout(timer);
      reject(Error('Mobile sign-in storage unavailable'));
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

function marker() {
  try {
    const [ref, used] = (localStorage.getItem(REF) || '').split(':');
    return { ref, used: Number(used) };
  } catch { return {}; }
}

function algorithm(ref, iv) {
  return { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(DB + ':' + ref) };
}

export function mobileLoginStore() {
  try {
    if (!window.indexedDB || !window.crypto?.subtle) return null;
    localStorage.getItem(REF);
  } catch { return null; }

  function forget(ref) {
    if (!ref) return;
    try {
      if (marker().ref === ref) localStorage.removeItem(REF);
    } catch { /* still erase the key and ciphertext below */ }
    access('readwrite', store => store.delete(ref)).catch(() => {});
  }
  function valid(identity) {
    const { ref, used } = marker();
    return enabled() && !!ref && identity?.saveId === ref && usableLogin(identity, used);
  }

  function enabled() {
    try { return localStorage.getItem(OPT_OUT) !== '1'; } catch { return false; }
  }

  return {
    referenceKey: REF, forget, valid,
    get enabled() { return enabled(); },
    set enabled(value) {
      try {
        if (value) localStorage.removeItem(OPT_OUT);
        else localStorage.setItem(OPT_OUT, '1');
      } catch { /* preference is still respected for this attempt */ }
      if (!value) forget(marker().ref);
    },
    clear() { forget(marker().ref); },
    async save(identity, signal) {
      const ref = crypto.randomUUID();
      try {
        if (!enabled() || !currentLogin(identity) || signal.aborted) return false;
        const previous = marker().ref;
        const { id, uuid, token, expiresAt } = identity;
        // Non-exportable key, fresh for each sign-in. Same-origin scripts are
        // still trusted. Never store OAuth challenges, user profiles or peer codes.
        const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const bytes = new TextEncoder().encode(JSON.stringify({ id, uuid, token, expiresAt }));
        const sealed = await crypto.subtle.encrypt(algorithm(ref, iv), key, bytes);
        signal.throwIfAborted();
        await access('readwrite', store => store.put({ key, iv, sealed }, ref));
        signal.throwIfAborted();
        // Another window can opt out, sign out or replace the record while
        // Web Crypto and IndexedDB are working. Do not undo that decision.
        if (!enabled() || marker().ref !== previous || !currentLogin(identity)) {
          forget(ref);
          return false;
        }
        localStorage.setItem(REF, ref + ':' + Date.now());
        identity.saveId = ref;
        forget(previous);
        return true;
      } catch {
        forget(ref);
        return false;
      }
    },
    async restore() {
      const { ref } = marker();
      if (!ref) return;
      try {
        const { key, iv, sealed } = await access('readonly', store => store.get(ref));
        const clear = await crypto.subtle.decrypt(algorithm(ref, iv), key, sealed);
        const { id, uuid, token, expiresAt } = JSON.parse(new TextDecoder().decode(clear));
        const identity = { id, uuid, token, expiresAt, saveId: ref };
        if (valid(identity)) return identity;
      } catch { /* missing, corrupt or inaccessible record */ }
      forget(ref);
    },
    // Only a successful remote connection extends local retention.
    touch(identity) {
      if (!valid(identity)) return;
      try { localStorage.setItem(REF, identity.saveId + ':' + Date.now()); } catch { /* keep old deadline */ }
    },
  };
}
