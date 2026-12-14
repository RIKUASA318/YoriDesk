// A verifier is a credential. It stays in the closure of one live desktop,
// never in the device list, account store, URLs, or file transfer form.
export function fileAccess(run, peerSignPk, salt, verifier) {
  const identity = peerSignPk.slice();
  function dispose() {
    verifier.fill(0);
    if (run.fileAccess === access) run.fileAccess = null;
  }
  function fileKey(peerId, signingKey, nextSalt) {
    if (run.fileAccess !== access || run.session.isClosed || run.viewOnly ||
        run.offline || run.fileDenied || run.keyboardDenied) {
      throw Error('Inactive file authorization');
    }
    if (peerId !== run.peerId || signingKey.length !== identity.length ||
        !identity.every((byte, i) => byte === signingKey[i])) {
      throw Object.assign(Error('Device identity changed'), { code: 'FILE_PEER_CHANGED' });
    }
    if (salt !== nextSalt) {
      throw Object.assign(Error('Device code expired'), { code: 'FILE_CODE_EXPIRED' });
    }
    return verifier;
  }
  const access = { fileKey, dispose };
  return access;
}
