import {
  FileSession,
  FileType,
  PermissionInfo_Permission as Permission,
  connectSession,
  connectWs,
} from 'ferry-core';
import { connectRouted } from './rtc-route.mjs';
import { sessionText, icon } from './session-ui.mjs';
import {
  childPath,
  downloadBuffer,
  downloadLimit,
  fileNameAllowed,
  uploadAvailable,
} from './handset-transfer.mjs';

const translations = {
  'zh-cn': {
    notice: '输入验证码，或留空由电脑端确认。',
    expired: '原验证码已失效，请输入新的验证码。',
    changed: '设备身份已变化，请重新连接远程桌面。',
    code: '验证码（选填）',
    connect: '请求文件传输',
    close: '关闭',
    upload: '上传文件',
    download: '下载',
    save: '保存到本机',
    cancel: '取消',
    up: '上一级',
    refresh: '刷新',
    oversize: '超出上限',
    limit: '单个文件下载上限 64 MB',
    exists: '已存在同名文件，请先重命名。',
    failed: '传输失败，请重试。',
    done: '已上传',
    invalid: '请选择其他文件名',
    loading: '正在读取…',
    empty: '此目录为空',
    closed: '文件连接已关闭',
  },
  ja: {
    notice: '確認コードを入力するか、空欄のまま PC で承認してください。',
    expired: '新しい確認コードを入力してください。',
    changed: '接続先が変わりました。リモートデスクトップに再接続してください。',
    code: '確認コード（任意）',
    connect: '転送をリクエスト',
    close: '閉じる',
    upload: 'アップロード',
    download: 'ダウンロード',
    save: 'この端末に保存',
    cancel: 'キャンセル',
    up: '上へ',
    refresh: '更新',
    oversize: '上限超過',
    limit: 'ダウンロードは 1 件 64 MB まで',
    exists: '同名のファイルがあります。名前を変更してください。',
    failed: '転送できませんでした。',
    done: '送信完了',
    invalid: 'ファイル名を変更してください',
    loading: '読み込み中…',
    empty: '空のフォルダ',
    closed: '転送接続を終了しました',
  },
  en: {
    notice: 'Enter a code or leave it blank to request approval on the computer.',
    expired: 'The previous code expired. Enter a new code.',
    changed: 'The device identity changed. Reconnect to the remote desktop.',
    code: 'Verification code (optional)',
    connect: 'Request transfer',
    close: 'Close',
    upload: 'Upload file',
    download: 'Download',
    save: 'Save to device',
    cancel: 'Cancel',
    up: 'Up',
    refresh: 'Refresh',
    oversize: 'Over limit',
    limit: 'Download limit of 64 MB per file',
    exists: 'Name already in use. Rename the file first.',
    failed: 'Transfer failed. Try again.',
    done: 'Uploaded',
    invalid: 'Choose a different file name',
    loading: 'Loading…',
    empty: 'Empty folder',
    closed: 'File connection closed',
  },
};
function element(tag, text, cls) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (cls) el.className = cls;
  return el;
}
function button(text, fn, cls) {
  const el = element('button', text, cls);
  el.type = 'button';
  el.onclick = fn;
  return el;
}
function bytes(size) {
  if (size < 1024) return size + ' B';
  return size < 1048576 ? (size / 1024).toFixed(1) + ' KB' : (size / 1048576).toFixed(1) + ' MB';
}

// The host still authenticates and checks permissions on the file channel.
// A live code login answers its challenge without prompting for a second code.
export function openTransfer({
  peerId, lang, t, formatDeviceId, resolveConnection, formatErrorMessage, access, myId, loadCode, publicRoute, relayOnly,
}) {
  const text = translations[lang] || translations.en;
  const labels = sessionText(lang);
  const dialog = element('dialog', '', 'handset-files');
  dialog.setAttribute('aria-label', labels.files);
  const head = element('header');
  const exit = button('', close);
  exit.innerHTML = icon('close');
  exit.setAttribute('aria-label', text.close);
  head.append(element('strong', labels.files), element('small', formatDeviceId(peerId)), exit);
  const login = element('form');
  login.hidden = !!(access || loadCode);
  const code = element('input');
  code.type = 'password';
  code.autocomplete = 'off';
  code.placeholder = text.code;
  code.setAttribute('aria-label', text.code);
  const connect = element('button', text.connect, 'primary');
  login.append(element('p', text.notice), code, connect);
  const status = element('p');
  status.setAttribute('role', 'status');
  const browser = element('div', '', 'transfer-browser');
  const list = element('div', '', 'transfer-list');
  const tools = element('div', '', 'transfer-tools');
  const picker = element('input');
  picker.type = 'file';
  picker.hidden = true;
  const up = button('', () => browse(path.slice(0, -1)));
  up.innerHTML = icon('parent');
  up.title = text.up;
  up.setAttribute('aria-label', text.up);
  const upload = button(text.upload, () => picker.click(), 'primary');
  tools.append(
    up,
    button(text.refresh, () => browse(path)),
    upload,
    picker,
  );
  const locationLabel = element('small');
  browser.append(locationLabel, tools, list);
  browser.hidden = true;
  const progress = element('progress');
  progress.setAttribute('aria-label', labels.files);
  progress.hidden = true;
  const cancel = button(text.cancel, () => {
    cancel.disabled = true;
    job?.cancel();
  });
  cancel.hidden = true;
  const save = element('a', text.save, 'primary');
  save.hidden = true;
  dialog.append(head, login, browser, status, progress, cancel, save);
  (document.fullscreenElement || document.body).append(dialog);
  dialog.autofocus = true;
  dialog.showModal();
  const lifetime = new AbortController();
  let active, path, job, timer;
  function clearSave() {
    if (save.hasAttribute('href')) URL.revokeObjectURL(save.href);
    save.removeAttribute('href');
    save.hidden = true;
  }
  function reset(message) {
    const old = active;
    active = null;
    path = null;
    clearTimeout(timer);
    clearSave();
    job?.cancel();
    job = null;
    old?.session?.close();
    for (const socket of old?.sockets || []) socket.close();
    progress.hidden = cancel.hidden = true;
    login.hidden = !!access;
    code.disabled = connect.disabled = false;
    browser.hidden = true;
    list.replaceChildren();
    code.value = '';
    status.textContent = message;
  }
  function close() {
    if (lifetime.signal.aborted) return;
    lifetime.abort();
    reset('');
    dialog.close();
    dialog.remove();
  }
  dialog.oncancel = (e) => {
    e.preventDefault();
    close();
  };
  // Stay inside the visible iOS viewport when entering a verification code.
  function fitDialog() {
    const view = window.visualViewport;
    dialog.style.setProperty('--visible-top', view.offsetTop + 'px');
    dialog.style.setProperty('--visible-height', view.height + 'px');
  }
  if (window.visualViewport) {
    fitDialog();
    for (const event of ['resize', 'scroll']) {
      window.visualViewport.addEventListener(event, fitDialog, { signal: lifetime.signal });
    }
  }
  window.addEventListener('pagehide', close, { signal: lifetime.signal });
  window.addEventListener('offline', close, { signal: lifetime.signal });

  login.onsubmit = event => {
    event.preventDefault();
    if (!access) start();
  };
  async function start(savedCode) {
    if (active || !dialog.open) return;
    const attempt = { sockets: new Set(), publicRoute };
    active = attempt;
    let password = code.value.trim();
    code.value = '';
    code.disabled = connect.disabled = true;
    status.textContent = t('statusRequesting');
    try {
      const config = await resolveConnection();
      if (active !== attempt) return;
      // The saved reference is passed only on an explicit Files tap. If
      // decryption fails, never fall through to an empty approval request.
      if (savedCode) {
        password = await savedCode().catch(() => '');
        if (active !== attempt) return;
        if (!password) return reset(t('errSavedCode'));
      }
      const { session } = await connectRouted(connectSession, {
        idServer: config.idServer,
        serverKey: config.serverKey,
        peerId,
        password,
        fileKey: access?.fileKey,
        myId: myId ?? config.myId ?? crypto.randomUUID(),
        token: config.token,
        myName: document.documentElement.dataset.app === 'mobile' ? 'YoriDesk Mobile' : 'YoriDesk Web',
        myPlatform: 'Web',
        version: CLIENT_VERSION,
        fileTransfer: {},
        requireDisplay: false,
        pageIsHttps: location.protocol === 'https:',
        timeouts: access || password ? undefined : { loginMs: 180000 },
        connect: async (url, options) => {
          if (active !== attempt) throw Error('Cancelled');
          const socket = await connectWs(config.endpoint(url), options);
          if (active !== attempt) {
            socket.close();
            throw Error('Cancelled');
          }
          attempt.sockets.add(socket);
          return socket;
        },
        onWaitingForApproval() {
          if (active === attempt) status.textContent = t('statusWaiting');
        },
        onEvent(event) {
          if (active !== attempt || event.type !== 'message') return;
          const msg = event.message.union;
          if (msg.case !== 'misc') return;
          const info = msg.value.union;
          if (info.case === 'permissionInfo' && info.value.permission === Permission.File && !info.value.enabled)
            reset(labels.denied);
        },
      }, attempt, relayOnly);
      if (active !== attempt) return session.close();
      attempt.session = session;
      attempt.files = new FileSession(session);
      session.on(attempt.files.onEvent);
      session.closed.then(() => {
        if (active === attempt) reset(text.closed);
      });
      login.hidden = true;
      browser.hidden = false;
      browse(['']);
    } catch (error) {
      if (active !== attempt) return;
      if (access && ['WRONG_PASSWORD', 'FILE_CODE_EXPIRED'].includes(error.code)) {
        access.dispose();
        access = null;
        reset(text.expired);
      } else if (savedCode && error.code === 'WRONG_PASSWORD') {
        reset(t('errSavedWrong'));
      } else {
        reset(error.code === 'FILE_PEER_CHANGED' ? text.changed : formatErrorMessage(error));
      }
    } finally {
      password = '';
    }
  }

  function busy(message) {
    clearSave();
    browser.inert = true;
    status.textContent = message;
    clearTimeout(timer);
    timer = setTimeout(() => reset(text.failed), 30000);
  }
  function idle(message) {
    clearTimeout(timer);
    job = null;
    browser.inert = false;
    progress.hidden = cancel.hidden = true;
    status.textContent = message;
  }
  async function browse(next, message) {
    const attempt = active;
    busy(text.loading);
    try {
      const dir = await attempt.files.listDir(next.at(-1));
      if (active !== attempt) return;
      if (!dir.path) throw Error('Missing path');
      path = [...next.slice(0, -1), dir.path];
      locationLabel.textContent = dir.path;
      up.disabled = path.length === 1;
      list.replaceChildren();
      const entries = dir.entries.filter(
        (e) => [FileType.Dir, FileType.File].includes(e.entryType) && fileNameAllowed(e.name),
      );
      entries.sort((a, b) => a.entryType - b.entryType || a.name.localeCompare(b.name));
      for (const entry of entries) {
        const folder = entry.entryType === FileType.Dir;
        const target = childPath(dir.path, entry.name);
        const row = button('', () => (folder ? browse([...path, target]) : download(entry, target)));
        // Only trusted glyphs are markup. A remote filename is always text.
        row.insertAdjacentHTML('afterbegin', icon(folder ? 'folder' : 'document'));
        const name = element('span', entry.name);
        name.dir = 'auto';
        row.append(name);
        const size = Number(entry.size);
        if (!folder) row.append(element('small', bytes(size)));
        if (!folder && size > downloadLimit) {
          row.disabled = true;
          row.title = text.limit;
          row.append(element('small', text.oversize, 'transfer-limit'));
        } else {
          row.insertAdjacentHTML('beforeend', icon(folder ? 'next' : 'download'));
        }
        list.append(row);
      }
      list.scrollTop = 0;
      idle(message || (entries.length ? text.limit : text.empty));
    } catch {
      if (active !== attempt) return;
      if (!path || list.childElementCount === 0) reset(text.failed);
      else idle(text.failed);
    }
  }
  async function transfer(next) {
    job = next;
    cancel.disabled = false;
    cancel.hidden = false;
    try {
      await job.done;
      return true;
    } catch (error) {
      if (error?.kind !== 'cancelled') throw error;
      if (next === job) idle(text.limit);
      return false;
    } finally {
      if (next === job) {
        job = null;
        progress.hidden = cancel.hidden = true;
      }
    }
  }
  function onProgress({ bytes, totalBytes }) {
    if (!job || !active) return;
    progress.hidden = false;
    progress.value = bytes / Math.max(totalBytes, 1);
    clearTimeout(timer);
    timer = setTimeout(() => reset(text.failed), 30000);
  }
  async function download(entry, target) {
    const attempt = active;
    if (Number(entry.size) > downloadLimit) {
      clearSave();
      status.textContent = text.limit;
      return;
    }
    busy(text.download + ' · ' + entry.name);
    try {
      const buffer = downloadBuffer(Number(entry.size));
      if (!(await transfer(attempt.files.download(target, buffer, { onProgress })))) return;
      if (active !== attempt) return;
      save.href = URL.createObjectURL(buffer.blob());
      save.download = entry.name;
      save.hidden = false;
      idle(entry.name);
    } catch {
      if (active === attempt) idle(text.failed);
    }
  }
  picker.onchange = async () => {
    const file = picker.files?.[0];
    picker.value = '';
    const attempt = active;
    if (!file || !attempt || browser.inert) return;
    if (!fileNameAllowed(file.name)) {
      clearSave();
      status.textContent = text.invalid;
      return;
    }
    busy(text.upload + ' · ' + file.name);
    try {
      const dest = path.at(-1);
      const dir = await attempt.files.listDir(dest, true);
      if (active !== attempt) return;
      if (!uploadAvailable(file.name, dir.entries)) return idle(text.exists);
      const uploadJob = attempt.files.upload(
        dest,
        [
          {
            name: file.name,
            size: file.size,
            modifiedMs: file.lastModified,
            read: async (offset, length) =>
              new Uint8Array(await file.slice(offset, offset + length).arrayBuffer()),
          },
        ],
        { onProgress },
      );
      if ((await transfer(uploadJob)) && active === attempt) browse(path, text.done + ' · ' + file.name);
    } catch {
      if (active === attempt) idle(text.failed);
    }
  };
  if (access || loadCode) start(loadCode);
  return close;
}
