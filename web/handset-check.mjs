// Encrypted loopback. The desktop and file service use different challenges
// and transports, just as they do when a user opens Files during control.
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { makeStubWorld, peerInfoResponse } from './.build/ferry/core/test/stub-peer';
import { connectSession, hashPasswordSalted } from './.build/ferry/core/src/index';
import { fileAccess } from './handset-access.mjs';

const peerId = '123456789';
const signingSeed = randomBytes(32);
const password = randomBytes(10).toString('hex');
const login = (world, extra) => connectSession({
  peerId, idServer: 'hbbs.test', pageIsHttps: true, serverKey: world.serverKey,
  connect: world.connect, password: '', ...extra,
});

const desktop = makeStubWorld({ peerId, signingSeed, challenge: 'desktop' });
const result = await login(desktop, { password, requireDisplay: true });
const run = { peerId, session: result.session };
const salt = result.login.passwordSalt;
assert.equal(salt, 'SALT');
const verifier = hashPasswordSalted(password, salt);
const access = fileAccess(run, result.peerSignPk, salt, verifier);
run.fileAccess = access;
const fileOptions = { fileTransfer: {}, fileKey: access.fileKey };
try {
  for (const challenge of ['first', 'second']) {
    const world = makeStubWorld({
      peerId, signingSeed, challenge,
      onLogin(request, reply) {
        assert.equal(request.union.case, 'fileTransfer');
        const hash = data => createHash('sha256').update(data).digest();
        const expected = hash(Buffer.concat([hash(password + salt), Buffer.from(challenge)]));
        assert.deepEqual(Buffer.from(request.password), expected);
        reply(peerInfoResponse(0));
      },
    });
    const files = await login(world, fileOptions);
    assert.equal(files.login.waitedForApproval, false);
    await files.session.close();
  }
  // A different signing key with the same ID must receive no credential.
  const changed = makeStubWorld({ peerId });
  await assert.rejects(login(changed, fileOptions), { code: 'FILE_PEER_CHANGED' });
  assert.ok(!changed.received.some(m => m.union.case === 'loginRequest'));
  assert.throws(() => access.fileKey(peerId, result.peerSignPk, 'new'), { code: 'FILE_CODE_EXPIRED' });
  assert.throws(() => access.fileKey('987654321', result.peerSignPk, salt), { code: 'FILE_PEER_CHANGED' });
  for (const key of ['viewOnly', 'keyboardDenied', 'fileDenied', 'offline']) {
    run[key] = true;
    assert.throws(() => access.fileKey(peerId, result.peerSignPk, salt));
    run[key] = false;
  }
} finally {
  await run.session.close();
  assert.throws(() => access.fileKey(peerId, result.peerSignPk, salt));
  access.dispose();
}
assert.ok(verifier.every(byte => byte === 0));
assert.equal(run.fileAccess, null);
const manual = await login(makeStubWorld({ peerId }), {});
assert.equal(manual.login.passwordSalt, undefined);
await manual.session.close();
console.log('Desktop and file channels share only live, peer-bound authorization.');
