// Relay and peer messages may include internal details or untrusted text.
// Return localized actions, never render the upstream message.
export function connectionError(error) {
  const { code, layer } = error || {};
  if (layer === 'secure' && code !== 'TIMEOUT' && code !== 'CLOSED') return 'errIdentity';
  switch (code) {
    case 'WRONG_PASSWORD': return 'errWrongCode';
    case 'TWO_FACTOR_REQUIRED':
    case 'WRONG_TWO_FACTOR': return 'errTwoFactor';
    case 'OFFLINE':
    case 'ID_NOT_EXIST': return 'errOffline';
    case 'TOO_MANY_ATTEMPTS': return 'errRateLimit';
    case 'PASSWORD_REQUIRED':
    case 'NO_PASSWORD_ACCESS': return 'errApproval';
    case 'PRIVACY_MODE':
    case 'NO_DISPLAY':
    case 'NO_SCREEN': return 'errScreen';
    case 'LICENSE_MISMATCH': return 'errIdentity';
    case 'DIRECT_ONLY':
    case 'PEER_VERSION_TOO_OLD': return 'errUnsupported';
    case 'BLOCKED':
    case 'NOT_ALLOWED':
    case 'REJECTED': return 'errRejected';
    case 'TIMEOUT': return 'errTimeout';
    case 'REFUSED': return layer === 'rendezvous' ? 'errTransport' : 'errRejected';
    case 'PEER_CLOSED': return 'statusRemoteEnded';
    default: {
      const message = String(error?.message || '');
      if (/offline|does not exist/i.test(message)) return 'errOffline';
      if (/time.?out|timed out/i.test(message)) return 'errTimeout';
      return 'errTransport';
    }
  }
}
