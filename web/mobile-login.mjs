import { vault, decryptRecord, encryptRecord, newKey } from './mobile-vault.mjs';
import { currentLogin } from './account.mjs';

// The installed phone app owns this record. The browser and desktop controller
// never open it. A local reference lets sign-out invalidate it synchronously,
// even if the app closes before IndexedDB finishes deleting the encrypted data.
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

function marker() {
  try {
    const [ref, used] = (localStorage.getItem(REF) || '').split(':');
    return { ref, used: Number(used) };
  } catch { return {}; }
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
    vault.delete(ref).catch(() => {});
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
        const key = await newKey();
        const { iv, sealed } = await encryptRecord(key, ref, JSON.stringify({ id, uuid, token, expiresAt }));
        signal.throwIfAborted();
        await vault.put(ref, { key, iv, sealed });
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
        const { key, iv, sealed } = await vault.get(ref);
        const clear = await decryptRecord(key, ref, { iv, sealed });
        const { id, uuid, token, expiresAt } = JSON.parse(clear);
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
