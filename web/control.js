// YoriDesk Web Controller — public sign-in & full remote session controls.
// Protocol, input mapping, audio, clipboard and video decoding use the Ferry core (AGPL-3.0).
import {
  AudioPlayer,
  AudioStream,
  InputController,
  VideoStream,
  WorkerVideoSink,
  create, MessageSchema, CodecAbilitySchema, Chroma, PermissionInfo_Permission as Permission,
  OptionMessage_BoolOption as Bool, BackNotification_PrivacyModeState as PrivacyState,
  connectSession,
  hashPasswordSalted,
  connectWs,
  decodingMessage,
  probeDecoders,
  qualityMessage,
  readClipboardMessage,
  textClipboardMessage,
  videoLoginOption,
} from 'ferry-core';
import { currentLogin, beginLogin, queryLogin, endLogin, needsPublicLogin, loginRejected } from './account.mjs';
import { mobileFavorites } from './mobile-favorites.mjs';
import { installedMobile, mobileLoginStore } from './mobile-login.mjs';
import { FrameRate, LiveVideoSink, closeStatus, decoderProbe } from './latency.mjs';
import { connectRouted } from './rtc-route.mjs';
import { InputFlow } from './input-flow.mjs';
import { mountDesktopSession } from './desktop-session.mjs';
import { icon } from './session-ui.mjs';
import { canControl } from './handset-power.mjs';
import { connectionError } from './connection-errors.mjs';
import { retireDesktopWorker, setupMobileInstall } from './install.mjs';
import { actionsText } from './handset-labels.mjs';
import { fileAccess } from './handset-access.mjs';
import { openTransfer } from './handset-files.mjs';
import { isPhone, mountPhoneSession } from './mobile-session.mjs';
import { I18N } from './controller-i18n.mjs';
import { buildPublicConnection, buildCustomConnection, loadGateway, serverPreferences } from './connection-config.mjs';
import { formatDeviceId, pastedDeviceId } from './device.mjs';

// On static hosting the server cannot set frame-ancestors. The page starts
// hidden and only a secure, top-level controller can activate its inputs.
if (window.top !== window.self || !window.isSecureContext) {
  document.body.replaceChildren('请在独立的 HTTPS 窗口打开网页控制。 / Open in a secure top-level window.');
  throw Error('Controller requires a secure top-level window');
}
document.documentElement.dataset.controller = 'ready';

const LANG_KEY = 'yoridesk-lang';
const SITE_LANG_KEY = 'yoridesk_lang'; // Shared with the website in the hosted build.
const app = document.documentElement.dataset.app;
let handset = false;
const peerPermissions = new Map([
  [Permission.Keyboard, 'keyboardDenied'], [Permission.Restart, 'restartDenied'],
  [Permission.PrivacyMode, 'privacyDenied'],
  [Permission.Clipboard, 'clipboardDenied'], [Permission.File, 'fileDenied'],
]);
// Keep the original desktop preferences. Separate the phone's device list and gateway.
const storagePrefix = app === 'mobile' ? 'yoridesk-mobile-' : 'yoridesk-web-';
const RECENT_KEY = storagePrefix + 'recent';
const SERVER_KEY = storagePrefix + 'server';
const relayOnly = document.getElementById('relay-only');
const relayPreference = storagePrefix + 'relay-only';
if (relayOnly) {
  try { relayOnly.checked = localStorage.getItem(relayPreference) === '1'; }
  catch { relayOnly.checked = true; }
  relayOnly.onchange = () => {
    try { localStorage.setItem(relayPreference, relayOnly.checked ? '1' : '0'); }
    catch { showToast(t('routeStoreError')); }
  };
}

const isPublicDemo = document.documentElement.hasAttribute('data-public-demo');
const get = id => document.getElementById(id);

function detectLang() {
  try {
    if (isPublicDemo) {
      const selected = localStorage.getItem(SITE_LANG_KEY);
      if (Object.hasOwn(I18N, selected)) return selected;
    }
    // Keep the previous controller preference for bookmarks and self-hosted pages.
    const saved = localStorage.getItem(LANG_KEY);
    if (Object.hasOwn(I18N, saved)) return saved;
  } catch { /* ignore */ }
  const nav = (navigator.language || '').toLowerCase();
  if (nav.startsWith('ja')) return 'ja';
  if (nav.startsWith('zh')) return 'zh-cn';
  if (nav.startsWith('en')) return 'en';
  return 'zh-cn';
}

let lang = detectLang();
const t = key => (I18N[lang] && I18N[lang][key]) || I18N['zh-cn'][key] || key;

let current;
let phoneHome;
let qualitySetting = { quality: 'balanced', fps: 60 };
let keyboardMode = 'map';
let activeDrawer = null; // 'clip' | null
let toastTimer;

const form = get('connect-form');
const deviceInput = get('device');
const passwordInput = get('password');
const statusEl = get('status');
const controlsEl = get('controls');
const endBtn = get('end');
const screenEl = get('screen');

function showToast(msg) {
  const el = get('session-toast');
  if (!el) return;
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2200);
}

function setStatus(message, tone = 'idle') {
  statusEl.textContent = message;
  phoneHome?.status(message === t('idlePublic') || message === t('idleSelf'), !!current);
  controlsEl.classList.toggle('is-waiting', tone === 'waiting');
  controlsEl.classList.toggle('is-error', tone === 'error');
}

/* Server settings (public-demo mode supports switching between public relay & custom WSS) */
let serverPrefs;
try { serverPrefs = serverPreferences(localStorage.getItem(SERVER_KEY)); }
catch { serverPrefs = serverPreferences(null); }

// Only the installed phone app can remember a public login. A browser tab
// always owns a separate, memory-only login, including on the same phone.
const phoneApp = installedMobile(app, isPublicDemo);
const loginStore = phoneApp ? mobileLoginStore() : null;
let keepLogin;
let validation;
let lastCheck = 0;
let account;
let pendingLogin;
let accountMessage = 'accountReady';
const onPublicRoute = () => isPublicDemo && serverPrefs.mode === 'public';
const favorites = mobileFavorites(() => {
  if (!loginStore) return;
  if (!onPublicRoute()) return serverPrefs;
  if (account?.saveId && loginStore.valid(account)) return { login: account.saveId };
});

function renderAccount() {
  if (!isPublicDemo) return;
  const visible = onPublicRoute();
  get('account').hidden = !visible;
  if (keepLogin) keepLogin.parentElement.hidden = !!(account || pendingLogin);
  const message = accountMessage === 'accountReady' && phoneApp
    ? (keepLogin ? 'accountPersonal' : 'accountTemporary') : accountMessage;
  get('account-status').textContent = t(message);
  get('account-status').className = account ? 'success' :
    ['accountFailed', 'accountExpired', 'errPublicAuth'].includes(accountMessage) ? 'error' : '';
  get('providers').hidden = !!(account || pendingLogin);
  get('cancel-login').hidden = !pendingLogin;
  get('sign-out').hidden = !account;
  const link = get('authorize');
  link.hidden = !pendingLogin?.url;
  if (pendingLogin?.url) link.href = pendingLogin.url;
  else link.removeAttribute('href');
  if (!current) {
    get('start').disabled = !!pendingLogin && !phoneHome;
    get('start').formNoValidate = visible && !account;
    get('start').textContent = t(visible && !account ? 'signInFirst' : 'connectBtn');
  }
  phoneHome?.account({
    custom: !visible, signedIn: !!account, pending: !!pendingLogin,
    busy: !!current, expired: accountMessage === 'errPublicAuth',
  });
}

function resetAccount(message = 'accountReady') {
  validation?.abort();
  if (account?.saveId) loginStore.forget(account.saveId);
  pendingLogin?.controller.abort();
  pendingLogin = undefined;
  if (account && message !== 'errPublicAuth') endLogin(account).catch(() => {});
  account = undefined;
  accountMessage = message;
  clearCode();
  renderAccount();
}

function expiredLogin() {
  return account && !(account.saveId ? loginStore.valid(account) : currentLogin(account));
}

// Restoring a login never initiates a remote connection. Only check the
// official account endpoint, and ignore stale replies after logout or a switch.
function checkSavedLogin(force = false) {
  if (!account || current || !onPublicRoute()) return;
  if (expiredLogin()) {
    resetAccount('errPublicAuth');
    return;
  }
  if (!account.saveId || !navigator.onLine || document.hidden || (!force && Date.now() - lastCheck < 5 * 60 * 1000)) return;
  lastCheck = Date.now();
  validation?.abort();
  validation = new AbortController();
  const { signal } = validation;
  const identity = account;
  loginRejected(identity, signal).then(rejected => {
    if (rejected && !signal.aborted && account === identity && !current) resetAccount('errPublicAuth');
  });
}

async function signIn(provider) {
  if (!onPublicRoute() || pendingLogin || current || account) return;
  const attempt = { controller: new AbortController(), remember: keepLogin?.checked };
  const { signal } = attempt.controller;
  pendingLogin = attempt;
  accountMessage = 'accountStarting';
  setStatus(t('idlePublic'));
  renderAccount();
  // Open synchronously for browsers that block popups after an await.
  // A regular link remains available even when popups are blocked.
  let popup;
  try {
    popup = window.open('about:blank', '_blank');
    if (popup) popup.opener = null;
  } catch { popup = null; }
  const timeout = setTimeout(() => {
    if (pendingLogin === attempt) resetAccount('accountExpired');
  }, 180000);
  try {
    const challenge = await beginLogin(provider, signal);
    signal.throwIfAborted();
    attempt.url = challenge.url;
    accountMessage = 'accountWaiting';
    renderAccount();
    try { popup?.location.replace(challenge.url); } catch { /* use the link */ }
    while (!signal.aborted) {
      await new Promise(resolve => setTimeout(resolve, 2000));
      signal.throwIfAborted();
      const identity = await queryLogin(challenge, signal);
      signal.throwIfAborted();
      if (!identity) continue;
      const saved = attempt.remember && await loginStore.save(identity, signal);
      if (signal.aborted) {
        if (saved) loginStore.forget(identity.saveId);
        endLogin(identity).catch(() => {});
        return;
      }
      account = identity;
      lastCheck = Date.now();
      pendingLogin = undefined;
      accountMessage = saved ? 'accountRemembered' : attempt.remember ? 'accountTemporary' : 'accountSuccess';
      if (attempt.remember && !saved) showToast(t('accountTemporary'));
      renderAccount();
      if (phoneHome) phoneHome.afterLogin();
      else (deviceInput.value ? passwordInput : deviceInput).focus();
      return;
    }
  } catch {
    if (pendingLogin === attempt) resetAccount('accountFailed');
  } finally {
    clearTimeout(timeout);
    if (!attempt.url) popup?.close();
  }
}

if (isPublicDemo) {
  if (loginStore) {
    const label = document.createElement('label');
    label.className = 'keep-login';
    label.innerHTML = '<input type="checkbox" id="keep-login"><span data-i18n="keepLogin"></span>';
    keepLogin = label.firstElementChild;
    keepLogin.checked = loginStore.enabled;
    keepLogin.onchange = () => { loginStore.enabled = keepLogin.checked; };
    const signOut = get('sign-out');
    signOut.className = 'btn btn-soft';
    get('account').append(label, signOut);
    window.addEventListener('storage', event => {
      if (event.key === loginStore.referenceKey || event.key === null) checkSavedLogin();
    });
    window.addEventListener('pageshow', event => { if (event.persisted) checkSavedLogin(true); });
    window.addEventListener('online', () => checkSavedLogin(true));
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) checkSavedLogin();
    });
  }
  for (const button of document.querySelectorAll('[data-provider]')) {
    button.onclick = () => signIn(button.dataset.provider);
  }
  get('cancel-login').onclick = () => resetAccount();
  get('sign-out').onclick = () => resetAccount();
}

// The active route stays unchanged while the user inspects or edits the form.
// A route switch can sign out the public account, so commit only on confirmation.
function showRoute(custom) {
  for (const mode of ['public', 'custom']) {
    const selected = (mode === 'custom') === custom;
    const button = get('mode-' + mode);
    button.classList.toggle('active', selected);
    button.setAttribute('aria-pressed', String(selected));
  }
  get('server-public-note').hidden = custom;
  get('server-custom-fields').hidden = !custom;
  get('app-public').hidden = custom || (!phoneHome && onPublicRoute());
  get('server-saved-msg').textContent = '';
}

function renderServerPanel() {
  if (!isPublicDemo) return;
  showRoute(!onPublicRoute());
  get('server-current-pill').textContent = t(onPublicRoute() ? 'pillPublic' : 'pillCustom');
  get('custom-gateway').value = serverPrefs.gatewayOrigin;
  get('custom-key').value = serverPrefs.publicKey;
}

function routeMessage(key, error = true) {
  const element = get('server-saved-msg');
  element.classList.toggle('error', error);
  element.textContent = t(key);
}

function saveServerPrefs(next) {
  if (current) return;
  try { localStorage.setItem(SERVER_KEY, JSON.stringify(next)); }
  catch { return routeMessage('routeStoreError'); }
  if (next.mode !== serverPrefs.mode) resetAccount();
  else if (next.gatewayOrigin !== serverPrefs.gatewayOrigin || next.publicKey !== serverPrefs.publicKey) clearCode();
  serverPrefs = next;
  renderServerPanel();
  renderAccount();
  setStatus(t(onPublicRoute() ? 'idlePublic' : 'idleSelf'));
  routeMessage('savedServer', false);
  phoneHome?.dismiss();
}

function unsavedRoute() {
  if (!isPublicDemo || phoneHome || !get('server-panel').open) return false;
  const custom = !get('server-custom-fields').hidden;
  return custom === onPublicRoute() || (custom && (
    get('custom-gateway').value.trim() !== serverPrefs.gatewayOrigin ||
    get('custom-key').value.trim() !== serverPrefs.publicKey
  ));
}

/* Recent devices */
function loadRecent() {
  try {
    const arr = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    if (Array.isArray(arr)) return arr.filter(x => typeof x === 'string' && /^\d{6,16}$/.test(x)).slice(0, 6);
  } catch { /* ignore */ }
  return [];
}

function saveRecent(peerId) {
  const list = [peerId, ...loadRecent().filter(x => x !== peerId)].slice(0, 6);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(list)); } catch { /* ignore */ }
  renderRecent();
}

function renderRecent() {
  if (phoneHome) return phoneHome.devices();
  const wrap = get('recent-wrap');
  const listEl = get('recent-list');
  if (!wrap || !listEl) return;
  const list = loadRecent();
  wrap.hidden = list.length === 0;
  listEl.replaceChildren();
  for (const id of list) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'recent-chip';
    chip.textContent = formatDeviceId(id);
    chip.onclick = () => {
      selectDevice(id);
      deviceInput.focus();
    };
    listEl.appendChild(chip);
  }
}

/* Capability badges */
function renderCapabilities() {
  const strip = get('cap-strip');
  if (!strip) return;
  const items = [
    { ok: window.isSecureContext, text: window.isSecureContext ? t('capHttpsOk') : t('capHttpsWarn') },
    { ok: typeof window.VideoDecoder === 'function', text: typeof window.VideoDecoder === 'function' ? t('capVideoOk') : t('capVideoWarn') },
    { ok: true, text: t('capEncryption') },
  ];
  strip.replaceChildren();
  for (const item of items) {
    const span = document.createElement('span');
    span.className = 'cap-item' + (item.ok ? '' : ' warn');
    const dot = document.createElement('span');
    dot.className = 'cap-dot';
    span.append(dot, document.createTextNode(item.text));
    strip.appendChild(span);
  }
}

/* Language switching */
function applyLanguage(next, persist = false) {
  lang = Object.hasOwn(I18N, next) ? next : 'zh-cn';
  document.documentElement.lang = lang === 'zh-cn' ? 'zh-CN' : lang;
  document.title = t('pageTitle');
  phoneHome?.language(lang);
  if (persist) {
    try { localStorage.setItem(isPublicDemo ? SITE_LANG_KEY : LANG_KEY, lang); } catch { /* ignore */ }
  }
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    if (key && I18N[lang][key]) el.textContent = I18N[lang][key];
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    const key = el.getAttribute('data-i18n-placeholder');
    if (key && I18N[lang][key]) el.setAttribute('placeholder', I18N[lang][key]);
  });
  document.querySelectorAll('.lang-btn').forEach(btn => {
    const selected = btn.dataset.setLang === lang;
    btn.classList.toggle('active', selected);
    btn.setAttribute('aria-pressed', String(selected));
  });
  if (!current) {
    setStatus(onPublicRoute() ? t('idlePublic') : t('idleSelf'), 'idle');
    endBtn.textContent = t('cancelRequest');
  } else if (current.session) {
    endBtn.textContent = t('disconnect');
  }
  updateAudioButton();
  updateFullscreenButton();
  if (loginStore) get('server-public-note').textContent = t('appPublicNote');
  if (isPublicDemo) get('server-current-pill').textContent = t(onPublicRoute() ? 'pillPublic' : 'pillCustom');
  renderAccount();
  renderCapabilities();
  if (current) get('start').textContent = t('connectingBtn');
  get('display-select').setAttribute('aria-label', t('monitorLabel'));
  get('drawer-close').setAttribute('aria-label', t('closePanel'));
  get('clear-device').title = t('clearDevice');
  get('clear-device').setAttribute('aria-label', t('clearDevice'));
  maskCode();
}

function setFormBusy(busy) {
  if (pasteDevice) pasteDevice.disabled = busy;
  for (const id of ['device', 'password', 'start', 'clear-device', 'toggle-password']) {
    get(id).disabled = busy;
  }
  for (const id of ['recent-wrap', 'server-panel', 'account']) {
    const section = get(id);
    if (section) section.inert = busy;
  }
}

function setCodeVisibility(visible) {
  passwordInput.type = visible ? 'text' : 'password';
  const button = get('toggle-password');
  button.title = t(visible ? 'hideCode' : 'showCode');
  button.setAttribute('aria-label', button.title);
  button.classList.toggle('revealed', visible);
}

function maskCode() { setCodeVisibility(false); }

function clearCode() {
  phoneHome?.clearSavedCode();
  passwordInput.value = '';
  maskCode();
}

function selectDevice(value) {
  if (current) return;
  deviceInput.value = value;
  deviceInput.dispatchEvent(new Event('input'));
}

function updateClearButton() {
  if (pasteDevice) pasteDevice.hidden = !!deviceInput.value;
  const clearBtn = get('clear-device');
  if (clearBtn) clearBtn.hidden = !deviceInput.value;
}

async function resolveConnection() {
  if (isPublicDemo) {
    if (serverPrefs.mode === 'custom') {
      return buildCustomConnection(serverPrefs.gatewayOrigin, serverPrefs.publicKey);
    }
    return buildPublicConnection(account);
  }
  return loadGateway();
}

function transfer(peerId, run, savedRef) {
  if (run ? current !== run || run.fileDenied || !canControl(run) : !handset) return;
  if (isPublicDemo && onPublicRoute() && (!account || expiredLogin())) {
    showToast(t('signInFirst'));
    return;
  }
  const close = openTransfer({
    peerId, lang, t, formatDeviceId, resolveConnection, formatErrorMessage,
    access: run?.fileAccess, myId: run?.myId,
    relayOnly: relayOnly?.checked ?? true, publicRoute: onPublicRoute(),
    loadCode: !run && savedRef ? () => favorites.unlock(peerId, savedRef) : undefined,
  });
  if (run) run.closeFiles = close;
}

function formatErrorMessage(error) {
  if (['invalidKey', 'invalidGateway'].includes(error?.message)) return t(error.message);
  return t(connectionError(error));
}

/* Session toolbar & drawer helpers */
const menuKinds = ['quality', 'keys'];
function closePopovers() {
  current?.desktop?.closeMenus();
  for (const kind of menuKinds) {
    get(kind + '-menu').hidden = true;
    get(kind + '-btn').setAttribute('aria-expanded', 'false');
  }
}

for (const kind of menuKinds) {
  const button = get(kind + '-btn');
  const menu = get(kind + '-menu');
  button.setAttribute('aria-controls', menu.id);
  button.setAttribute('aria-expanded', 'false');
  button.addEventListener('click', event => {
    event.stopPropagation();
    if (current?.phone) return current.phone.panel(kind);
    current?.desktop?.toggle(kind);
  });
}

// Escape belongs to the remote computer unless a local overlay is open.
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !current || current.phone) return;
  if (event.target.closest('dialog') || !current.desktop?.escape()) return;
  event.preventDefault();
  event.stopPropagation();
}, true);

function setDrawer(kind) {
  const drawer = get('side-drawer');
  const clipPane = get('clip-pane');
  if (!drawer) return;
  if (activeDrawer === kind) kind = null;
  activeDrawer = kind;
  drawer.hidden = !kind;
  clipPane.hidden = kind !== 'clip';
  get('clip-btn')?.classList.toggle('active', kind === 'clip');
  if (kind === 'clip') {
    get('drawer-title').textContent = t('tbClip');
    get('clip-dot').hidden = true;
  }
}

function updateAudioButton() {
  const btn = get('audio-btn');
  if (!btn) return;
  btn.disabled = Boolean(current?.audioUnavailable);
  const muted = Boolean(current?.muted);
  btn.textContent = muted ? t('tbAudioOff') : t('tbAudioOn');
  btn.classList.toggle('active', !muted && Boolean(current?.session));
}

function updateFullscreenButton() {
  const btn = get('fs-btn');
  if (!btn) return;
  btn.textContent = document.fullscreenElement ? t('tbExitFullscreen') : t('tbFullscreen');
}

function updateStatsText(run) {
  const el = get('session-stats');
  if (!el || current !== run) return;
  const video = [];
  const details = [[t('requestedRate'), `${run.rate.fps} fps`]];
  if (run.videoStats) {
    details.push([t('decodeQueue'), `${Math.round(run.queuePeakMs)} ms`]);
    details.push([t('decodeTime'), `${Math.round(run.videoStats.decodeMs)} ms`]);
    if (run.videoStats.width && run.videoStats.height) {
      video.push(`${run.videoStats.width}×${run.videoStats.height}`);
    }
    if (typeof run.videoStats.fps === 'number') {
      video.push(`${Math.round(run.videoStats.fps)} fps`);
    }
    if (run.videoStats.codec) {
      video.push(String(run.videoStats.codec).toUpperCase());
    }
  }
  const rtt = run.live.network.current;
  if (rtt) {
    details.push([t('roundTrip'), `${rtt} ms`]);
    const target = run.live.network.targetKbps;
    if (target) details.push([t('targetRate'), `${target} kbps`]);
    const stats = run.live.network.stats;
    if (stats) {
      details.push([t('rttP95'), `${stats.p95} ms`], [t('rttJitter'), `${stats.jitter} ms`]);
    }
  }
  const delay = rtt ? `RTT ${rtt} ms` : '';
  run.controls?.status(rtt, video.join(' · '), delay, details);
  el.title = details.map(pair => pair.join('  ')).join('\n');
}

function populateDisplays(run) {
  const sel = get('display-select');
  if (!sel || !run.session) return;
  const displays = run.session.peerInfo.displays || [];
  sel.replaceChildren();
  if (displays.length <= 1) {
    sel.hidden = true;
    return;
  }
  displays.forEach((d, idx) => {
    const opt = document.createElement('option');
    opt.value = String(idx);
    opt.textContent = `${t('monitorLabel')} ${idx + 1} (${d.width}×${d.height})`;
    sel.appendChild(opt);
  });
  sel.value = String(run.session.peerInfo.currentDisplay ?? 0);
  sel.hidden = false;
}

/* Dock #end cleanly between pre-session controls bar and active session toolbar */
function dockEndButton(inSession) {
  if (inSession) {
    endBtn.className = 'tb-btn tb-btn-danger';
    endBtn.textContent = t('disconnect');
    endBtn.hidden = false;
    get('session-right')?.appendChild(endBtn);
  } else {
    endBtn.className = 'btn btn-soft';
    endBtn.textContent = t('cancelRequest');
    endBtn.hidden = true;
    controlsEl.appendChild(endBtn);
  }
}

function finish(run, message, tone = 'idle') {
  if (current !== run) return;
  clearTimeout(run.pathTimer);
  run.fileAccess?.dispose();
  run.closeFiles?.();
  run.controls?.dispose();
  current = undefined;
  clearTimeout(toastTimer);
  get('session-toast').hidden = true;
  closePopovers();
  setDrawer(null);
  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  }
  run.input?.detach();
  run.inputFlow?.close();
  run.session?.close();
  run.audio?.close();
  run.video?.close();
  for (const socket of run.sockets) {
    try { socket.close(); } catch { /* ignore */ }
  }
  screenEl.replaceChildren();
  document.body.classList.remove('in-session');
  get('connect').hidden = false;
  get('connect-shell').hidden = false;
  setFormBusy(false);
  get('start').textContent = t('connectBtn');
  if (isPublicDemo) {
    if (expiredLogin()) resetAccount('errPublicAuth');
    else renderAccount();
  }
  dockEndButton(false);
  setStatus(message, tone);
  // Neither clipboard pane belongs to the next computer.
  for (const id of ['clip-remote', 'clip-send-text']) {
    const field = get(id);
    if (field) field.value = '';
  }
  get('clip-dot').hidden = true;
  get('display-select').hidden = true;
}

/* Wire static UI events */
endBtn.onclick = () => {
  if (current?.phone) current.phone.confirmEnd();
  else if (current) finish(current, t('statusEnded'), 'idle');
};
window.addEventListener('offline', () => {
  const run = current;
  if (!run?.session || run.offline) return;
  run.offline = true;
  clearTimeout(run.pathTimer);
  run.controls?.networkOffline(true);
  run.inputFlow?.discard();
  run.input?.setEnabled(false);
  run.live.network.reset();
  updateStatsText(run);
  if (!phoneHome) showToast(t('statusOffline'));
});

function refreshPath(run) {
  if (current !== run || run.offline || !run.session) return;
  if (phoneHome) {
    clearTimeout(run.pathTimer);
    if (document.hidden) {
      run.needsRefresh = true;
      return;
    }
    run.needsRefresh = false;
  }
  run.rate.resetPath();
  run.live.resume();
  updateStatsText(run);
}
window.addEventListener('online', () => {
  const run = current;
  if (!run?.session || !run.offline) return;
  run.offline = false;
  run.controls?.networkOffline(false);
  if (!run.controls?.permissions) run.input?.setEnabled(!run.keyboardDenied && !run.viewOnly);
  refreshPath(run);
  if (!run.needsRefresh) showToast(t('statusResuming'));
});
// Some mobile browsers switch between Wi-Fi and cellular without going offline.
// Ignore bandwidth fluctuations, and combine rapid path changes into one refresh.
if (app === 'mobile' && navigator.connection) {
  const connection = navigator.connection;
  let route = connection.type || connection.effectiveType;
  connection.addEventListener?.('change', () => {
    const next = connection.type || connection.effectiveType;
    if (route === next) return;
    route = next;
    const run = current;
    if (!run?.phone || run.offline || !next || next === 'none') return;
    clearTimeout(run.pathTimer);
    run.pathTimer = setTimeout(() => refreshPath(run), 400);
  });
}
// Restore only the existing authenticated session. A dead socket still goes
// through finish() and a new connection requires explicit user action.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) maskCode();
  const run = current;
  if (!run?.session) return;
  if (document.hidden) {
    run.inputFlow?.discard();
    run.hiddenAt = performance.now();
    if (run.phone && !run.muted) run.audio?.setMuted(true);
  } else if (run.hiddenAt !== undefined) {
    const elapsed = performance.now() - run.hiddenAt;
    run.hiddenAt = undefined;
    if (!run.muted) {
      if (run.phone) run.audio?.setMuted(false);
      run.audioPlayer?.resume();
    }
    if (elapsed >= 1000 || run.needsRefresh) refreshPath(run);
  }
});

window.addEventListener('pagehide', () => {
  if (current) finish(current, t('statusEnded'), 'idle');
  validation?.abort();
  if (!account?.saveId) return resetAccount();
  // Do not revoke a remembered login on close, even when iOS caches this page.
  clearCode();
});

document.querySelectorAll('.lang-btn').forEach(btn => {
  btn.onclick = () => applyLanguage(btn.getAttribute('data-set-lang'), true);
});

// Read only after an explicit click. Never overwrite a device typed
// while the browser permission prompt was open or import a shared code.
let pasteDevice;
if (app !== 'mobile' && navigator.clipboard?.readText) {
  pasteDevice = document.createElement('button');
  pasteDevice.type = 'button';
  pasteDevice.className = 'input-action desktop-paste';
  pasteDevice.innerHTML = icon('paste') + '<span data-i18n="pasteDevice"></span>';
  deviceInput.after(pasteDevice);
  pasteDevice.onclick = async () => {
    if (current || deviceInput.value) return;
    try {
      const id = pastedDeviceId(await navigator.clipboard.readText());
      if (current || deviceInput.value || document.hidden) return;
      if (!id) return setStatus(t('errInvalidId'), 'error');
      selectDevice(id);
      passwordInput.focus();
    } catch {
      if (current || deviceInput.value) return;
      deviceInput.focus();
      setStatus(t('pasteManually'), 'error');
    }
  };
}

const prepareDecoders = decoderProbe(probeDecoders);
deviceInput.addEventListener('focus', prepareDecoders);
passwordInput.addEventListener('focus', prepareDecoders);
deviceInput.addEventListener('input', () => {
  if (deviceInput.value && document.activeElement !== deviceInput) prepareDecoders();
  // A verification code belongs only to the previously entered target.
  clearCode();
  const formatted = formatDeviceId(deviceInput.value);
  if (deviceInput.value !== formatted) {
    deviceInput.value = formatted;
  }
  updateClearButton();
});

deviceInput.addEventListener('paste', event => {
  const text = event.clipboardData?.getData('text');
  if (!text) return;
  event.preventDefault();
  selectDevice(pastedDeviceId(text));
  if (!deviceInput.value) setStatus(t('errInvalidId'), 'error');
});

get('clear-device')?.addEventListener('click', () => {
  selectDevice('');
  deviceInput.focus();
});

get('toggle-password')?.addEventListener('click', () => {
  setCodeVisibility(passwordInput.type === 'password');
});

get('clear-recent')?.addEventListener('click', () => {
  try { localStorage.removeItem(RECENT_KEY); } catch { /* ignore */ }
  renderRecent();
});

if (isPublicDemo) {
  get('server-panel').addEventListener('toggle', () => {
    if (!get('server-panel').open) renderServerPanel();
  });
  get('mode-public').onclick = () => showRoute(false);
  get('mode-custom').onclick = () => showRoute(true);
  get('app-public').onclick = () => saveServerPrefs({ ...serverPrefs, mode: 'public' });
  get('save-server').onclick = () => {
    const gatewayOrigin = get('custom-gateway').value.trim().replace(/\/+$/, '');
    const publicKey = get('custom-key').value.trim();
    try { buildCustomConnection(gatewayOrigin, publicKey); }
    catch (e) { return routeMessage(e.message); }
    saveServerPrefs({ mode: 'custom', gatewayOrigin, publicKey });
  };
}

/* Session toolbar interactions */
get('display-select')?.addEventListener('change', event => {
  if (!current?.session || !current.video) return;
  const idx = Number(event.target.value);
  const d = current.session.peerInfo.displays[idx];
  if (!d) return;
  current.inputFlow?.discard();
  current.live.switchDisplay();
  current.video.switchDisplay(idx);
  current.geometry = { x: d.x, y: d.y, width: d.width, height: d.height };
  current.input?.setGeometry(current.geometry);
  current.controls?.resize();
  current.canvas?.focus();
});

get('quality-menu')?.addEventListener('click', event => {
  if (current?.desktop) return;
  const btn = event.target.closest('button');
  if (!btn) return;
  const q = btn.getAttribute('data-quality');
  const fps = btn.getAttribute('data-fps');
  if (q) {
    qualitySetting.quality = q;
    get('quality-menu').querySelectorAll('[data-quality]').forEach(el => {
      el.classList.toggle('selected', el.getAttribute('data-quality') === q);
    });
  }
  if (fps) {
    qualitySetting.fps = Number(fps);
    get('quality-menu').querySelectorAll('[data-fps]').forEach(el => {
      const selected = el.getAttribute('data-fps') === fps;
      el.classList.toggle('selected', selected);
      el.setAttribute('aria-pressed', String(selected));
    });
  }
  if (current?.session) {
    try {
      if (fps) current.rate.setCap(qualitySetting.fps);
      current.session.send(qualityMessage({ quality: qualitySetting.quality, fps: current.rate.fps }));
      showToast(t('toastQualityUpdated'));
    } catch { /* ignore */ }
  }
  closePopovers();
  current?.canvas?.focus();
});

get('fit-btn')?.addEventListener('click', event => {
  event.stopPropagation();
  if (current?.phone) return current.phone.panel('zoom');
  current?.desktop?.toggle('fit');
});

get('audio-btn')?.addEventListener('click', () => {
  if (!current?.audio) return;
  current.muted = !current.muted;
  current.audio.setMuted(current.muted);
  if (!current.muted) current.audioPlayer?.resume();
  updateAudioButton();
  current.canvas?.focus();
});

get('keys-menu')?.addEventListener('click', event => {
  const btn = event.target.closest('button');
  if (!btn) return;
  const action = btn.getAttribute('data-key-action');
  const mode = btn.getAttribute('data-key-mode');
  if (action && current?.offline) {
    showToast(t('statusOffline'));
  } else if (action && current?.input && canControl(current)) {
    if (action === 'cad') current.input.sendCtrlAltDel();
    else if (action === 'win') current.input.sendKeys(['MetaLeft']);
    else if (action === 'alttab') current.input.sendKeys(['AltLeft', 'Tab']);
    else if (action === 'taskmgr') current.input.sendKeys(['ControlLeft', 'ShiftLeft', 'Escape']);
    else if (action === 'lock') current.input.sendKeys(['MetaLeft', 'KeyL']);
    else if (['KeyA', 'KeyC', 'KeyV', 'KeyZ'].includes(action)) current.input.sendKeys(['ControlLeft', action]);
    showToast(t('toastKeySent'));
  }
  if (mode) {
    keyboardMode = mode;
    get('keys-menu').querySelectorAll('[data-key-mode]').forEach(el => {
      el.classList.toggle('selected', el.getAttribute('data-key-mode') === mode);
    });
    current?.input?.setKeyboardMode(mode);
  }
  closePopovers();
  current?.canvas?.focus();
});

get('clip-btn')?.addEventListener('click', () => {
  if (current?.phone) return current.phone.panel('clip');
  closePopovers();
  setDrawer('clip');
});

get('drawer-close')?.addEventListener('click', () => {
  setDrawer(null);
  current?.canvas?.focus();
});

get('clip-copy-local')?.addEventListener('click', async () => {
  const run = current;
  const field = get('clip-remote');
  const text = field.value;
  if (!run || !text || (run.controls?.clipAllowed && !run.controls.clipAllowed())) return;
  let copied = false;
  try {
    await navigator.clipboard.writeText(text);
    copied = true;
  } catch {
    if (current !== run || field.value !== text || activeDrawer !== 'clip') return;
    field.select();
    try { copied = document.execCommand('copy'); } catch { /* Manual copy remains available. */ }
  }
  if (current === run) showToast(t(copied ? 'toastClipCopied' : 'toastCopyFailed'));
});

get('clip-paste-send')?.addEventListener('click', () => {
  if (!current || current.clipboardDenied || current.viewOnly || current.keyboardDenied) return;
  if (current.controls?.clipAllowed && !current.controls.clipAllowed()) return;
  if (current?.offline) return showToast(t('statusOffline'));
  const input = get('clip-send-text');
  const text = input?.value || '';
  if (!text) {
    showToast(t('toastClipEmpty'));
    return;
  }
  if (current?.session) {
    current.session.send(textClipboardMessage(text));
    showToast(t('toastClipSent'));
  }
});

get('shot-btn')?.addEventListener('click', () => {
  if (!current?.canvas) return;
  try {
    const link = document.createElement('a');
    link.download = `YoriDesk-${current.peerId}-${Date.now()}.png`;
    link.href = current.canvas.toDataURL('image/png');
    link.click();
    showToast(t('toastShotSaved'));
  } catch { showToast(t('toastShotFailed')); }
  current.canvas.focus();
});

get('fs-btn')?.addEventListener('click', async () => {
  const stage = get('session-stage');
  if (!stage) return;
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await stage.requestFullscreen();
  } catch { showToast(t('fullscreenError')); }
  current?.canvas?.focus();
});

document.addEventListener('fullscreenchange', updateFullscreenButton);
document.addEventListener('click', closePopovers);

/* Main connection handler */
form.onsubmit = async event => {
  event.preventDefault();
  if (current) return;
  if (unsavedRoute()) {
    routeMessage('routeDraft');
    get(get('server-custom-fields').hidden ? 'app-public' : 'save-server').focus();
    return;
  }
  if (expiredLogin()) resetAccount('errPublicAuth');
  if (onPublicRoute() && !account) {
    if (phoneHome) return phoneHome.open('account');
    if (pendingLogin) return;
    get('account-status').className = 'error';
    get('account').scrollIntoView({ block: 'center' });
    get('providers').querySelector('button').focus();
    return;
  }
  if (!navigator.onLine) {
    setStatus(t('errTransport'), 'error');
    return;
  }
  const peerId = deviceInput.value.replace(/\s+/g, '');
  let password = passwordInput.value.trim();
  const savedRef = !password && phoneHome?.savedCode();
  if (!/^\d{6,16}$/.test(peerId)) {
    setStatus(t('errInvalidId'), 'error');
    return;
  }
  if (!window.isSecureContext || typeof window.VideoDecoder !== 'function') {
    setStatus(t('errNoVideo'), 'error');
    return;
  }

  const run = {
    handset, publicRoute: onPublicRoute(),
    peerId,
    sockets: new Set(),
    muted: false,
    videoStats: null,
  };
  current = run;
  setFormBusy(true);
  clearCode();
  get('start').textContent = t('connectingBtn');
  endBtn.textContent = t('cancelRequest');
  endBtn.hidden = false;
  setStatus(t('statusRequesting'), 'waiting');

  // Create AudioPlayer inside the click gesture so browsers allow playback.
  let audioPlayer;
  try {
    audioPlayer = new AudioPlayer({
      workletUrl: new URL('./audio-worklet.js', import.meta.url).href,
      // Avoid carrying seconds of stale audio after a background pause.
      maxTargetMs: 500,
      onUnavailable() {
        if (current !== run) return;
        run.muted = run.audioUnavailable = true;
        updateAudioButton();
      },
    });
  } catch {
    run.muted = run.audioUnavailable = true;
  }

  try {
    // Self-hosted configuration and local codec checks are independent.
    // Only open sockets after both are ready and the attempt is still active.
    // Resolve the masked selection only on explicit submission, never on tap.
    // An unavailable code must not turn into an empty approval request.
    const [config, decoders] = await Promise.all([
      resolveConnection(), prepareDecoders(),
      savedRef && favorites.unlock(peerId, savedRef).then(value => { password = value; }, () => { password = ''; }),
    ]);
    if (current !== run) {
      audioPlayer?.close?.();
      return;
    }
    if (savedRef && (!password || favorites.reference(peerId) !== savedRef)) {
      audioPlayer?.close?.();
      finish(run, t('errSavedCode'), 'error');
      return;
    }
    const able = { h264: Boolean(decoders.h264), h265: Boolean(decoders.h265) };
    let decodeStrikes = 0;
    let lastSeen = { decodeErrors: 0, rendered: 0, decoded: 0, droppedStale: 0, ackTimeouts: 0 };

    const canvas = document.createElement('canvas');
    canvas.tabIndex = 0;
    canvas.setAttribute('aria-label', 'Remote desktop');
    run.canvas = canvas;

    run.rate = new FrameRate(qualitySetting.fps);
    const worker = new WorkerVideoSink(new Worker(new URL('./video-worker.js?v=3', import.meta.url), { type: 'module' }), canvas, {
      decoders,
      onStats(stats) {
        if (current !== run || !run.session) return;
        run.videoStats = stats;
        const pressure = run.live.takePressure();
        run.queuePeakMs = pressure.peakMs;
        const fps = document.hidden ? undefined : run.rate.sample(pressure, stats.fps, run.live.network.takeDelay(), {
          decoded: stats.decoded - lastSeen.decoded,
          dropped: stats.droppedStale - lastSeen.droppedStale,
          timeouts: stats.ackTimeouts - lastSeen.ackTimeouts,
          decodeMs: stats.decodeMs,
        });
        if (fps !== undefined) {
          try { run.session.send(qualityMessage({ fps })); } catch { /* session ended */ }
        }
        if (stats.rendered > 0 && !lastSeen.rendered) {
          canvas.dataset.rendered = 'true';
          statusEl.textContent = `${t('statusConnected')} · ${formatDeviceId(peerId)}`;
        }
        // Auto-fallback to VP9 if hardware H.264/H.265 fails repeatedly.
        const failing = stats.decodeErrors > lastSeen.decodeErrors && stats.rendered === lastSeen.rendered;
        if (stats.rendered > lastSeen.rendered) decodeStrikes = 0;
        lastSeen = stats;
        if (failing && (stats.codec === 'h264' || stats.codec === 'h265') && able[stats.codec] && ++decodeStrikes >= 3) {
          decodeStrikes = 0;
          able[stats.codec] = false;
          try { run.session.send(decodingMessage(able)); } catch { /* ignore */ }
        }
        updateStatsText(run);
      },
      onResize(width, height) {
        if (current !== run || !run.geometry) return;
        run.inputFlow?.discard();
        run.geometry = { ...run.geometry, width, height };
        run.input?.setGeometry(run.geometry);
        run.controls?.resize();
      },
      onFatal() {
        finish(run, t('statusVideoFatal'), 'error');
      },
    });

    run.live = new LiveVideoSink(worker, () => run.video.refresh(), { rate: run.rate });
    run.video = new VideoStream({
      sink: run.live,
      ackPolicy: 'streaming',
      onSwitchDisplay(d) {
        if (current !== run) return;
        run.inputFlow?.discard();
        run.live.switchDisplay();
        run.geometry = { x: d.x, y: d.y, width: d.width, height: d.height };
        run.input?.setGeometry(run.geometry);
        run.controls?.resize();
        const sel = get('display-select');
        if (sel && !sel.hidden) sel.value = String(d.display);
      },
    });

    if (audioPlayer) {
      run.audioPlayer = audioPlayer;
      run.audio = new AudioStream(audioPlayer);
    }

    const onEvent = evt => {
      if (current !== run) return;
      run.video.onEvent(evt);
      run.audio?.onEvent(evt);
      if (evt.type !== 'message') return;
      const msg = evt.message;
      if (msg.union.case === 'misc' && msg.union.value.union.case === 'permissionInfo') {
        const { permission, enabled } = msg.union.value.union.value;
        const key = peerPermissions.get(permission);
        if (key) {
          run[key] = !enabled;
          run.controls?.permissions?.();
          if (key === 'keyboardDenied' && run.input && !run.controls?.permissions) run.input.setEnabled(canControl(run));
        }
      }
      if (msg.union.case === 'testDelay' && !msg.union.value.fromClient) {
        run.live.network.add(msg.union.value.lastDelay, msg.union.value.targetBitrate);
        updateStatsText(run);
      }
      if (msg.union.case === 'misc' && msg.union.value.union.case === 'backNotification') {
        const { union, implKey } = msg.union.value.union.value;
        if (union.case === 'privacyModeState') run.controls?.privacyResult?.(PrivacyState[union.value], implKey);
      }
      if (run.clipboardOff || run.clipboardDenied || run.keyboardDenied || run.viewOnly || run.offline) return;
      const clipText = readClipboardMessage(msg);
      if (typeof clipText === 'string' && clipText.length > 0) {
        const remoteClip = get('clip-remote');
        if (remoteClip) remoteClip.value = clipText;
        if (activeDrawer !== 'clip') get('clip-dot').hidden = false;
      }
    };

    run.myId = config.myId ?? crypto.randomUUID();
    const result = await connectRouted(connectSession, {
      idServer: config.idServer,
      serverKey: config.serverKey,
      peerId,
      password,
      timeouts: password ? undefined : { loginMs: 180000 },
      myId: run.myId,
      token: config.token,
      myName: 'YoriDesk Web',
      myPlatform: 'Web',
      version: CLIENT_VERSION,
      pageIsHttps: location.protocol === 'https:',
      requireDisplay: true,
      autoAckVideo: false,
      videoAckRequired: false,
      option: videoLoginOption({
        quality: qualitySetting.quality,
        fps: run.rate.fps,
        ...able,
      }),
      connect: async (url, options) => {
        if (current !== run) throw Error('请求已取消');
        const socket = await connectWs(config.endpoint(url), options);
        if (current !== run) {
          socket.close();
          throw Error('请求已取消');
        }
        run.sockets.add(socket);
        return socket;
      },
      onWaitingForApproval() {
        if (current === run) setStatus(t('statusWaiting'), 'waiting');
      },
      onEvent,
    }, run, relayOnly?.checked ?? true);

    const { session } = result;
    if (current !== run) {
      await session.close();
      return;
    }

    run.session = session;
    // Only a successful code login can authorize another challenge. A manual
    // approval cannot be silently converted to a password-based grant.
    const salt = result.login.passwordSalt;
    if (password && salt !== undefined && !result.login.waitedForApproval) {
      run.fileAccess = fileAccess(run, result.peerSignPk, salt, hashPasswordSalted(password, salt));
    }
    password = '';
    if (run.publicRoute && account?.saveId) loginStore.touch(account);
    run.video.attach(session);
    run.audio?.attach(session);

    const display = session.peerInfo.displays[session.peerInfo.currentDisplay] ?? session.peerInfo.displays[0];
    run.geometry = {
      x: display?.x ?? 0,
      y: display?.y ?? 0,
      width: display?.width ?? 0,
      height: display?.height ?? 0,
    };

    saveRecent(peerId);
    get('session-peer-id').textContent = formatDeviceId(peerId);
    populateDisplays(run);

    get('connect').hidden = true;
    get('connect-shell').hidden = true;
    document.body.classList.add('in-session');
    dockEndButton(true);
    screenEl.replaceChildren(canvas);

    const phone = app ? app === 'mobile' : isPhone();
    run.inputFlow = new InputFlow(session, run.sockets);
    run.input = new InputController({
      touch: phone ? 'app' : 'mouse',
      element: canvas,
      geometry: run.geometry,
      peerPlatform: session.peerInfo.platform,
      keyboardMode,
      send: msg => run.inputFlow.send(msg),
    });

    updateAudioButton();
    run.windows = /windows/i.test(session.peerInfo.platform);
    run.mac = /mac|darwin/i.test(session.peerInfo.platform);
    const usable = () => current === run && !session.isClosed && !run.offline;
    const controls = { lang, t, setDrawer, closePopovers,
      applyQuality({ fps, quality }) {
        if (!usable()) return false;
        try {
          if (fps !== undefined) {
            const previous = run.rate.cap;
            run.rate.setCap(fps);
            try { session.send(qualityMessage({ fps: run.rate.fps })); }
            catch { run.rate.setCap(previous); return false; }
            qualitySetting.fps = fps;
          } else session.send(qualityMessage({ quality }));
          return true;
        } catch { return false; }
      },
      setColor(enable) {
        if (!usable()) return false;
        try {
          const message = decodingMessage(enable ? { ...able, prefer: 'vp9' } : able);
          if (enable) {
            const decoding = message.union.value.union.value.supportedDecoding;
            decoding.i444 = create(CodecAbilitySchema, { vp9: true });
            decoding.preferChroma = Chroma.I444;
          }
          session.send(message);
          return true;
        } catch { return false; }
      },
      openFiles: () => transfer(peerId, run), toast: showToast,
      alias: handset ? favorites.labels().get(peerId) : '',
      send(kind, payload) {
        if (current !== run || run.offline || run.keyboardDenied || run.viewOnly || session.isClosed) throw Error('Session ended');
        if (kind === 'restartRemoteDevice' && run.restartDenied) throw Error('Permission revoked');
        if (kind === 'togglePrivacyMode' && payload.on && run.privacyDenied) throw Error('Permission revoked');
        const value = kind === 'option'
          ? Object.fromEntries(Object.entries(payload).map(([key, enabled]) => [key, enabled ? Bool.Yes : Bool.No]))
          : payload;
        session.send(create(MessageSchema, { union: { case: 'misc', value: { union: { case: kind, value } } } }));
      },
      startPad: phoneHome?.trackpad(), attachGrip: phoneHome?.attachGrip,
      disconnect: () => finish(run, t('statusEnded'), 'idle'),
    };
    if (phone) run.controls = run.phone = mountPhoneSession(run, controls);
    else run.controls = run.desktop = mountDesktopSession(run, controls);
    if (!run.controls.permissions) run.input.setEnabled(canControl(run));
    updateStatsText(run);
    // The mobile connection dialog keeps the canvas inert until it closes.
    setStatus(t('statusApproved'), 'waiting');
    canvas.focus({ preventScroll: true });

    session.closed.then(({ kind }) => {
      const [key, tone] = closeStatus(kind);
      if (run.restartSent) finish(run, (actionsText[lang] || actionsText.en).reconnect);
      else finish(run, t(key), tone);
    });
  } catch (error) {
    audioPlayer?.close?.();
    if (current !== run) return;
    if (run.publicRoute && needsPublicLogin(error)) {
      resetAccount('errPublicAuth');
      finish(run, phoneHome ? t('signInFirst') : t('errPublicAuth'), 'error');
      if (phoneHome) phoneHome.open('account');
      else get('providers').querySelector('button').focus();
    } else if (savedRef && error.code === 'WRONG_PASSWORD') {
      finish(run, t('errSavedWrong'), 'error');
    } else {
      finish(run, t('statusFailedPrefix') + formatErrorMessage(error), 'error');
    }
  } finally {
    password = '';
  }
};

/* Initial hydration */
if (app === 'mobile') {
  setupMobileInstall();
  if (loginStore) {
    if (onPublicRoute()) {
      const saved = await loginStore.restore();
      if (saved && onPublicRoute() && !pendingLogin && !account && !current) {
        account = saved;
        accountMessage = 'accountRemembered';
        checkSavedLogin(true);
      }
    } else loginStore.clear();
  }
  const phoneStyles = document.querySelector('link[data-handset]');
  const entry = document.querySelector('link[data-home]');
  const theme = document.querySelector('link[data-theme]');
  // WebKit can run this module while the phone stylesheet is still loading.
  // A missing stylesheet can also produce a sheet with zero rules.
  const themeReady = () => theme?.sheet?.cssRules?.length > 0;
  if (theme && (!themeReady() || !phoneStyles?.sheet) && document.readyState !== 'complete') {
    await new Promise(resolve => window.addEventListener('load', resolve, { once: true }));
  }
  // All touch layouts share controls. Preserve basic operation if their CSS is unavailable.
  handset = !!phoneStyles?.sheet?.cssRules?.length;
  if (entry && themeReady()) {
    const module = await import(entry.href).catch(() => null);
    if (module) {
      phoneHome = module.mountHome({
        t, lang, formatDeviceId, pastedDeviceId, loadRecent, setStatus, installed: phoneApp, libraryStore: favorites,
        removeRecent(id) {
          try {
            if (!id) localStorage.removeItem(RECENT_KEY);
            else localStorage.setItem(RECENT_KEY, JSON.stringify(loadRecent().filter(value => value !== id)));
            return true;
          } catch { return false; }
        },
        renderServerPanel, maskCode,
        filesLabel: handset ? (actionsText[lang] || actionsText.en).files : null,
        openFiles: (id, ref) => transfer(id, null, ref),
      });
    }
  }
  document.documentElement.classList.remove('app-loading');
}
renderRecent();
renderServerPanel();
applyLanguage(lang);
updateClearButton();
if (app === 'desktop') void retireDesktopWorker();
