// A live host may revoke either permission during a power action. Keep the
// shortcut scoped to this session and never replay it when a link recovers.
export function canControl(run) {
  return !run.viewOnly && !run.keyboardDenied && !run.offline && !run.session.isClosed;
}

export function canPower(run) {
  return canControl(run) && !run.restartDenied && !run.restartSent && !run.shutdownSent;
}

// Older Windows hosts have a reboot message only. Win+X, U, U is the
// Windows 10/11 power shortcut. Never overload restartRemoteDevice(false):
// existing hosts interpret either value as a reboot.
export async function shutdownWindows(run, signal, wait = ms => new Promise(resolve => setTimeout(resolve, ms))) {
  const allowed = () => run.windows && !signal.aborted && canPower(run);
  if (!allowed()) return false;
  run.input.sendKeys(['MetaLeft', 'KeyX']);
  for (const delay of [450, 250]) {
    await wait(delay);
    if (!allowed()) return false;
    run.input.sendKeys(['KeyU']);
  }
  return true;
}

export function privacyChoices(peer) {
  if (!peer.features?.privacyMode) return [];
  let implementations;
  try { implementations = JSON.parse(peer.platformAdditions)?.supported_privacy_mode_impl; }
  catch { return []; }
  if (!Array.isArray(implementations)) return [];
  const advertised = new Set(implementations.filter(Array.isArray).map(([key]) => key));
  const choices = [];
  const overlay = ['exclude_from_capture', 'mag', 'macos']
    .map(name => 'privacy_mode_impl_' + name).find(key => advertised.has(key));
  if (overlay) choices.push([overlay, 'overlay']);
  const blank = 'privacy_mode_impl_virtual_display';
  if (advertised.has(blank)) choices.push([blank, 'blank']);
  return choices;
}
