import { mobileWord, feedback, filterDevices, swipeRows, homeTabs, connectingView, homePinchGuard, homeViewport } from './mobile-ui.mjs?v=6';

// Mobile view. Account state, code validation and connections stay in control.js.
const copy = {
  'zh-cn': {
    expired: '公共线路登录已过期，请重新登录。',
    home: '连接', title: '远程控制', devices: '设备', prefs: '设置', saved: '收藏设备',
    favorite: '收藏设备', edit: '编辑设备', remove: '取消收藏', alias: '设备名称', aliasHint: '例如，家里的电脑',
    save: '保存', add: '添加设备', local: '可粘贴分享文字，只提取设备码。', noSaved: '还没有收藏设备',
    customCode: '自定义验证码（选填）', enterCode: '输入电脑端设置的验证码', replaceCode: '已保存，输入新码可替换',
    codeNote: '仅在本机加密保存。临时验证码会失效。', codeLogin: '在本机保持公共线路登录后，可保存自定义验证码。',
    clearCode: '移除', undoCode: '撤销', willClear: '保存后移除验证码', useCode: '验证码 · 已填入', skipCode: '本次不用',
    recent: '最近连接', more: '全部',
    clear: '清空连接记录？', clearNote: '收藏的设备会保留。', close: '关闭',
    paste: '粘贴', pasteError: '请长按设备码输入框，选择「粘贴」。', optional: '验证码', placeholder: '留空由对方确认',
    login: '登录后连接', waiting: '查看登录进度', account: '公共线路账号', signed: '已登录', guest: '未登录',
    route: '连接线路', auth: 'RustDesk 公共线路',
    operation: '默认操控方式', touch: '触摸', pad: '触控板', language: '语言', help: '使用帮助', about: '关于 YoriDesk',
    general: '通用', privacy: '本机记录', controlHint: '下次连接时生效。连接中也可以随时从控制工具切换。',
    codeHelp: '在对方电脑打开 YoriDesk，在「开始协助」中查看设备码。请先核对设备，再输入验证码或让对方确认。',
    keyboard: '手机键盘', keyboardHelp: '点键盘图标可切换输入法、快捷键和电脑键盘。在电脑键盘上左右滑动可切换字母键和功能键。先点 Ctrl 等组合键，再点字母。点锁形图标可连续使用组合键。',
    touchHelp: '轻点单击，长按右键，双指滑动滚屏。放大后双指移动画面，滑动右侧滚轮滚屏。',
    padHelp: '单指滑动移动鼠标，轻点单击，长按右键，长按再移动可拖拽。双指滑动滚屏。',
    zoom: '画面缩放', zoomHelp: '双指捏合可自由缩放。点「控制工具」里的「画面缩放」可选择固定倍率。「适应」显示完整桌面，「铺满」填满可用区域，部分画面可能超出屏幕。',
    storeError: '本机存储不可用，请检查浏览器设置。',
    num: '设备码', savedHint: '输入设备码，把常用电脑保存在这台手机上。',
  },
  en: {
    expired: 'Your public server session expired. Sign in again.',
    home: 'Connect', title: 'Remote control', devices: 'Devices', prefs: 'Settings', saved: 'Favorites',
    favorite: 'Add to favorites', edit: 'Edit device', remove: 'Remove from favorites', alias: 'Device name', aliasHint: 'e.g. Home PC',
    save: 'Save', add: 'Add device', local: 'Paste an invitation to extract only the device ID.', noSaved: 'No favorites yet',
    customCode: 'Custom code (optional)', enterCode: 'Code set on the computer', replaceCode: 'Saved · type to replace',
    codeNote: 'Encrypted on this device only. Use a custom code because temporary codes expire.', codeLogin: 'Stay signed in on this device to save a custom code for the public server.',
    clearCode: 'Remove', undoCode: 'Undo', willClear: 'Removed when you save', useCode: 'Code · filled in', skipCode: 'Skip once',
    recent: 'Recent connections', more: 'All',
    clear: 'Clear recent connections?', clearNote: 'Your favorites will be kept.', close: 'Close',
    paste: 'Paste', pasteError: 'Touch and hold the device ID field and choose Paste.', optional: 'Code', placeholder: 'Leave blank for approval',
    login: 'Sign in to connect', waiting: 'Check sign-in', account: 'Public server account', signed: 'Signed in', guest: 'Signed out',
    route: 'Connection', auth: 'RustDesk public server',
    operation: 'Default input', touch: 'Touch', pad: 'Trackpad', language: 'Language', help: 'Help', about: 'About YoriDesk',
    general: 'General', privacy: 'On this device', controlHint: 'Applies to new sessions. You can change this from the controls at any time.',
    codeHelp: 'Find the ID in the YoriDesk assistance screen on the computer. Verify the device, then enter its code or ask the other person to approve.',
    keyboard: 'Phone keyboard', keyboardHelp: 'Tap the keyboard icon for typing, shortcuts or PC keys. Swipe between letters and function keys. Choose a modifier before a letter. Tap the lock to keep modifiers selected.',
    touchHelp: 'Tap to click, hold to right-click. Scroll with two fingers. When zoomed in, pan with two fingers and scroll with the wheel on the right.',
    padHelp: 'Slide one finger to move, tap to click, hold to right-click or hold and slide to drag. Scroll with two fingers.',
    zoom: 'Zoom', zoomHelp: 'Pinch to zoom, or open Zoom in Controls to choose a preset. Fit shows the entire desktop. Fill covers the available space and may crop the edges.',
    storeError: 'Storage unavailable. Check your browser settings.',
    num: 'Device ID', savedHint: 'Enter a device ID to save a computer on this phone.',
  },
  ja: {
    expired: '認証の有効期限が切れました。もう一度ログインしてください。',
    home: '接続', title: 'リモート操作', devices: 'デバイス', prefs: '設定', saved: 'お気に入り',
    favorite: 'お気に入りに追加', edit: 'デバイスを編集', remove: 'お気に入りから削除', alias: 'デバイス名', aliasHint: '例：自宅のパソコン',
    save: '保存', add: 'デバイスを追加', local: '招待文を貼り付けると ID だけを読み取ります。', noSaved: 'お気に入りはありません',
    customCode: '固定認証コード（任意）', enterCode: 'パソコンで設定したコード', replaceCode: '保存済み・入力して変更',
    codeNote: 'この端末にのみ暗号化して保存します。一時コードには有効期限があります。', codeLogin: '公開サーバーのログインを維持すると、固定認証コードを保存できます。',
    clearCode: '削除', undoCode: '戻す', willClear: '保存時にコードを削除', useCode: '認証コード · 入力済み', skipCode: '今回は使わない',
    recent: '最近の接続', more: 'すべて',
    clear: '接続履歴を消去しますか？', clearNote: 'お気に入りは残ります。', close: '閉じる',
    paste: 'ペースト', pasteError: 'デバイス ID 欄を長押ししてペーストしてください。', optional: '認証コード', placeholder: '空欄で承認を依頼',
    login: 'ログインして接続', waiting: 'ログイン状況', account: '公開アカウント', signed: 'ログイン中', guest: '未ログイン',
    route: '接続先', auth: 'RustDesk 公開サーバー',
    operation: '操作モード', touch: 'タッチ', pad: 'トラックパッド', language: '言語', help: '使い方', about: 'YoriDesk について',
    general: '一般', privacy: 'この端末', controlHint: '次の接続から適用されます。接続中もツールから変更できます。',
    codeHelp: '相手のパソコンで YoriDesk の接続画面を開き、デバイス ID を確認してください。認証コードを入力するか、相手に承認を依頼してください。',
    keyboard: 'キーボード', keyboardHelp: 'キーボードアイコンで文字入力、ショートカット、PC キーを切り替えます。スワイプで英数字と機能キーを切り替え、修飾キーは文字の前に選択します。鍵で固定できます。',
    touchHelp: 'タップでクリック、長押しで右クリック。ピンチで拡大後は 2 本指で移動し、右のホイールでスクロール。',
    padHelp: '指を滑らせて移動、タップでクリック、長押しで右クリック、長押しして移動でドラッグ。2 本指でスクロール。',
    zoom: '画面のズーム', zoomHelp: 'ピンチ操作で拡大・縮小できます。「操作ツール」の「画面のズーム」で倍率を選べます。「全体表示」ではデスクトップ全体が表示され、「画面いっぱい」では端が隠れる場合があります。',
    storeError: '保存できません。ブラウザの設定をご確認ください。',
    num: 'デバイス ID', savedHint: 'デバイス ID を入力して、この端末にパソコンを保存します。',
  },
};
const paths = {
  search: 'M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0m12 5 6 6',
  appearance: 'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M12 2v20m3-17v14m3-10v6',
  book: 'M12 6C9 4 6 4 2 5v14q6-2 10 0 4-2 10 0V5q-6-1-10 1v13',
  home: 'M4.5 3.5h15q2 0 2 2v10q0 2-2 2h-15q-2 0-2-2v-10q0-2 2-2zM8 21h8m-4-3.5V21M7.8 10.5h8m-3-3 3 3-3 3',
  devices: 'M15 9V5a1.5 1.5 0 0 0-1.5-1.5h-10A1.5 1.5 0 0 0 2 5v10a1.5 1.5 0 0 0 1.5 1.5H9M5 20h4m-2-3v3m6-11h7a1.5 1.5 0 0 1 1.5 1.5V20a1.5 1.5 0 0 1-1.5 1.5h-7a1.5 1.5 0 0 1-1.5-1.5v-9.5A1.5 1.5 0 0 1 13 9zm3 9.5h1',
  prefs: 'M9 4l.8-2h4.4l.8 2 2.1 1.2 2.3-.3 2.1 3.7-1.4 1.8v3.2l1.4 1.8-2.1 3.7-2.3-.3L15 20l-.8 2H9.8L9 20l-2.1-1.2-2.3.3-2.1-3.7 1.4-1.8v-3.2L2.5 8.6l2.1-3.7 2.3.3zM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
  route: 'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M2 12h20M12 2c-6 5-6 15 0 20 6-5 6-15 0-20',
  down: 'm6 9 6 6 6-6', next: 'm9 6 6 6-6 6', add: 'M5 12h14M12 5v14', close: 'M6 6l12 12M18 6 6 18',
  help: 'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M9 9a3 3 0 1 1 4 2.8c-.8.4-1 1-1 2.2M12 17h.01',
  recent: 'M3 11a9 9 0 1 1 2.2 7M3 6v5h5m4-4v5l3 2',
  saved: 'M12 3l2.9 5.8 6.5 1-4.7 4.6 1.1 6.5L12 17.8l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-1z',
  account: 'M8 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0M4 21v-1a8 6 0 0 1 16 0v1',
  operation: 'M9 13V5a2 2 0 1 1 4 0v5-1a2 2 0 0 1 4 0v2a2 2 0 0 1 4 0v4q0 7-7 7-4 0-6-3l-5-6q-1-3 2-3z',
  language: 'M2 5h12M8 2v3m3 0q0 7-9 11m3-8q1 4 6 6m0 7 5-13 5 13m-8-4h6',
  about: 'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M12 11v6M12 7h.01',
  paste: 'M8 5H6a2 2 0 0 0-2 2v12q0 2 2 2h12q2 0 2-2V7q0-2-2-2h-2M9 3h6q1 0 1 1v2q0 1-1 1H9q-1 0-1-1V4q0-1 1-1zM8 12h8M8 16h5',
  lock: 'M6 10h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM7 10V7a5 5 0 1 1 10 0v3M12 15v2',
  clear: 'M3 6h18M10 3h4M6 6l1 15h10l1-15M10 10v7m4-7v7',
  check: 'm5 12 4 4L19 6',
  menu: 'M5 12h.01M12 12h.01M19 12h.01',
};
const icon = name => `<svg width="22" height="22" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
const byId = id => document.getElementById(id);
const modeKey = 'yoridesk-mobile-control';
const idPattern = /^\d{6,16}$/;
function read(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
// Gesture input is confined to the local title bar. The remote canvas never receives it.
function attachGrip(grip, sheet, dismiss) {
  let startY;
  grip.onpointerdown = e => {
    if (!e.isPrimary || e.target.closest('button')) return;
    startY = e.clientY;
    grip.setPointerCapture(e.pointerId);
  };
  grip.onpointermove = e => {
    if (grip.hasPointerCapture(e.pointerId)) sheet.style.translate = '0 ' + Math.max(0, e.clientY - startY) + 'px';
  };
  grip.onpointerup = e => {
    if (grip.hasPointerCapture(e.pointerId) && e.clientY - startY > 70) dismiss();
  };
  grip.onlostpointercapture = () => { sheet.style.translate = ''; };
}

export function mountHome({ t, lang, libraryStore, filesLabel, openFiles, installed, formatDeviceId, pastedDeviceId, loadRecent, removeRecent, setStatus, renderServerPanel, maskCode }) {
  const tr = key => copy[lang][key] || mobileWord(lang, key) || t(key);
  const text = key => `<span data-copy="${key}"></span>`;
  const row = (id, key = id) => `<button type="button" class="app-row" data-open="${id}">
    <i>${icon(id)}</i>${text(key)}<small id="app-${id}-value"></small>${icon('next')}</button>`;
  const action = (id, key) => `<button type="button" class="btn btn-primary" id="app-${id}">${text(key)}</button>`;
  const heading = key => `<h2>${text(key)}</h2>`;
  const shell = byId('connect-shell');
  const connect = byId('connect');
  const field = byId('device');
  const password = byId('password');
  const accountPanel = byId('account');
  const routePanel = byId('server-panel');
  const install = shell.querySelector('.install-entry');
  const header = document.querySelector('.topbar');
  const languageButtons = header.querySelector('.lang-switcher');
  const logo = header.querySelector('img');
  const footer = document.querySelector('footer');
  const controls = byId('controls');
  const strip = byId('cap-strip');
  const tabs = ['home', 'devices', 'prefs'];
  const tabFace = id => icon(id) + text(id);
  const pages = document.createElement('div');
  pages.className = 'app-pages';
  pages.innerHTML = `
    <section data-page="home">
      <div class="app-hero">
        <div><h1>${text('title')}</h1>
          <button class="app-route" data-open="route">${icon('route')}<span id="app-route"></span>${icon('down')}</button>
        </div>
        <img src="./devices.svg?v=2" alt="" width="174" height="126">
      </div>
      <div id="app-form"></div>
      <div class="app-security">${icon('lock')}${text('capEncryption')}
        <span id="app-signed" hidden>${text('ready')}</span></div>
      <div class="app-section">${heading('recent')}<button id="app-more">${text('more')}${icon('next')}</button></div>
      <div id="app-recent"></div>
      <div id="app-quick" hidden>
        <button id="app-quick-add"><i>${icon('add')}</i>${text('add')}${icon('next')}</button>
        <button data-open="help"><i>${icon('book')}</i>${text('guide')}${icon('next')}</button>
      </div>
    </section>
    <section data-page="devices" hidden>
      <div class="app-title"><h1>${text('devices')}</h1><button class="app-round" data-label="add" id="app-add">${icon('add')}</button></div>
      <div id="app-empty" class="app-empty" hidden>
        <div class="app-empty-icon">${icon('saved')}</div>
        <strong>${text('noSaved')}</strong>${text('savedHint')}
        <button id="app-first-add">${icon('add')}${text('add')}</button>
      </div>
      <div class="device-search">${icon('search')}<input id="app-search" type="search" data-label="search" maxlength="64" autocomplete="off" enterkeyhint="search"></div>
      <p id="app-no-result" role="status" hidden>${text('nothing')}</p>
      ${heading('saved')}<div id="app-saved"></div>
      ${heading('recent')}<div id="app-history"></div>
      <p id="app-swipe-hint">${text('swipeHelp')}</p>
    </section>
    <section data-page="prefs" hidden>
      <div class="app-title"><h1>${text('prefs')}</h1></div>
      ${heading('home')}<div class="app-list">${row('route')}${row('account')}${row('operation')}</div>
      ${heading('general')}<div class="app-list" id="app-general">${row('appearance')}${row('language')}${row('help')}${row('about')}</div>
      <div id="app-data">${heading('privacy')}<div class="app-list">${row('clear', 'clearRecent')}</div></div>
    </section>
    <nav class="app-nav">
      ${tabs.map(id => `<button data-tab="${id}">${tabFace(id)}</button>`).join('')}
      <div class="app-lens" aria-hidden="true">
        <div class="lens-strip">${tabs.map(id => `<span class="lens-tab">${tabFace(id)}</span>`).join('')}</div>
      </div>
    </nav>`;
  const sheet = document.createElement('dialog');
  sheet.className = 'app-sheet';
  sheet.setAttribute('aria-labelledby', 'app-heading');
  sheet.innerHTML = `
    <div class="app-handle"><div></div><h2 id="app-heading" tabindex="-1"></h2>
      <button type="button" class="app-round" data-label="close" id="app-close">${icon('close')}</button>
    </div>
    <div class="app-sheet-body">
      <section data-panel="route"></section>
      <section data-panel="account"></section>
      <section data-panel="language"></section>
      <section data-panel="appearance">
        ${['system','light','dark'].map(key => `<button class="app-choice" data-look="${key}"><i></i>${text(key)}${icon('check')}</button>`).join('')}
      </section>
      <section data-panel="forget"><p id="app-forget-label"></p>${action('forget', 'forget')}</section>
      <section data-panel="operation">
        <button class="app-choice" data-trackpad="false">${text('touch')}${icon('check')}</button>
        <button class="app-choice" data-trackpad="true">${text('pad')}${icon('check')}</button>
        <p>${text('controlHint')}</p>
      </section>
      <section data-panel="help">
        ${heading('num')}<p>${text('codeHelp')}</p>
        ${heading('touch')}<p>${text('touchHelp')}</p>
        ${heading('pad')}<p>${text('padHelp')}</p><p>${text('gestures')}</p>
        ${filesLabel ? heading('keyboard') + '<p>' + text('keyboardHelp') + '</p>' : ''}
        ${heading('zoom')}<p>${text('zoomHelp')}</p>
      </section>
      <section data-panel="about"><div class="app-about"><img src="./touch.png" width="60" height="60" alt="">YoriDesk Mobile</div></section>
      <section data-panel="clear"><p>${text('clearNote')}</p>${action('clear', 'clearRecent')}</section>
      <section data-panel="favorite">
        <form id="app-editor" autocomplete="off">
          <label class="field">${text('num')}<input type="text" required id="app-id" inputmode="numeric" placeholder="000 000 000" maxlength="21"></label>
          <label class="field">${text('alias')}<input type="text" id="app-name" maxlength="32"></label>
          <div class="field" id="app-code-field" hidden>
            <label for="app-code">${text('customCode')}</label>
            <div class="input-wrap">
              <input id="app-code" type="password" autocomplete="off" spellcheck="false" autocapitalize="none" autocorrect="off" aria-describedby="app-code-hint">
              <button type="button" id="app-code-clear" hidden></button>
            </div>
            <small id="app-code-hint">${text('codeNote')}</small>
          </div>
          <small id="app-code-login" hidden>${text('codeLogin')}</small>
          <small id="app-invitation">${text('local')}</small>
          <button class="btn btn-primary" type="submit">${text('save')}</button>
          ${filesLabel ? '<button class="btn btn-soft" type="button" id="app-files"></button>' : ''}
          <button class="app-remove" type="button" id="app-forget-one">${text('forget')}</button>
          <button class="app-remove" type="button" id="app-remove">${text('remove')}</button>
        </form>
      </section>
      <p id="app-error" role="alert" hidden></p>
    </div>`;
  const panel = name => sheet.querySelector(`[data-panel="${name}"]`);
  const nav = pages.querySelector('nav');
  document.body.append(sheet);
  document.documentElement.classList.toggle('app-standalone', installed);
  if (installed) {
    header.replaceChildren();
    header.hidden = true;
  } else {
    header.innerHTML = `<div class="app-brand">YoriDesk</div>
      <button class="app-round" data-label="help" data-open="help">${icon('help')}</button>`;
    logo.alt = '';
    header.firstElementChild.prepend(logo);
    if (install) header.lastElementChild.before(install);
  }
  panel('language').append(languageButtons);
  panel('account').append(accountPanel);
  const marks = {
    microsoft: '<path fill="#f35325" d="M1 1h10.4v10.4H1z"/><path fill="#81bc06" d="M12.6 1H23v10.4H12.6z"/><path fill="#05a6f0" d="M1 12.6h10.4V23H1z"/><path fill="#ffba08" d="M12.6 12.6H23V23H12.6z"/>',
    google: '<path fill="#4285f4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h6c-.3 1.4-1.1 2.5-2.2 3.2V20h3.6c2.1-1.9 3.2-4.5 3.2-7.8"/><path fill="#34a853" d="M12 23c3 0 5.5-1 7.4-3l-3.6-2.6c-1 .7-2.3 1-3.8 1a6.5 6.5 0 0 1-6.1-4.5H2.2v2.8A11 11 0 0 0 12 23"/><path fill="#fbbc05" d="M5.9 13.9a6.6 6.6 0 0 1 0-3.9V7.2H2.2a11 11 0 0 0 0 9.5z"/><path fill="#ea4335" d="M12 5.4q2.6 0 4.6 1.8l3.2-3.1A11 11 0 0 0 2.2 7.2L5.9 10A6.5 6.5 0 0 1 12 5.4"/>',
    github: '<path fill="currentColor" d="M12 1a11 11 0 0 0-3.5 21.4c.6.1.8-.2.8-.5v-2c-3 .7-3.7-1.3-3.7-1.3-.5-1.2-1.2-1.5-1.2-1.5-1-.7.1-.7.1-.7 1.1.1 1.7 1.2 1.7 1.2 1 1.6 2.6 1.2 3.2.9.1-.7.4-1.1.7-1.4-2.4-.3-5-1.2-5-5.4q0-1.8 1.1-3c-.1-.3-.5-1.4.1-3 0 0 .9-.3 3 1a10.7 10.7 0 0 1 5.5 0c2.1-1.3 3-1 3-1 .6 1.6.2 2.7.1 3q1.1 1.2 1.1 3c0 4.2-2.6 5.1-5 5.4.4.3.7 1 .7 2v2.8c0 .3.2.6.8.5A11 11 0 0 0 12 1"/>',
  };
  for (const btn of accountPanel.querySelectorAll('[data-provider]')) {
    btn.insertAdjacentHTML('afterbegin', `<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24">${marks[btn.dataset.provider]}</svg>`);
  }
  panel('route').prepend(routePanel);
  routePanel.open = true;
  panel('about').append(strip);
  for (const link of [...footer.querySelectorAll('a')]) {
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    panel('about').append(link);
  }
  footer.remove();
  shell.append(pages);
  byId('app-form').append(connect, controls);
  connect.querySelector('.card-head').remove();
  const paste = document.createElement('button');
  paste.type = 'button';
  paste.className = 'app-paste';
  paste.innerHTML = icon('paste') + text('paste');
  field.after(paste);
  byId('app-more').setAttribute('aria-controls', 'app-history');
  field.enterKeyHint = 'next';
  password.enterKeyHint = 'go';
  password.autocapitalize = 'none';
  password.spellcheck = false;
  password.removeAttribute('data-i18n-placeholder');
  const label = connect.querySelector('label[for=password]');
  label.removeAttribute('data-i18n');
  label.dataset.copy = 'optional';
  const idInput = byId('app-id');
  const nameInput = byId('app-name');
  const editorError = byId('app-error');
  const trackpad = () => read(modeKey) === 'pad';
  let favorites = libraryStore.labels();
  const codeInput = byId('app-code');
  const removeCode = byId('app-code-clear');
  const editor = byId('app-editor');
  const reveal = byId('toggle-password');
  const skipCode = document.createElement('button');
  skipCode.type = 'button';
  skipCode.className = 'app-skip-code';
  skipCode.hidden = true;
  reveal.after(skipCode);
  let selection, pendingSave;
  let clearing = false;
  // The masked placeholder is a selection, never a copy of the stored secret.
  function selectCode(ref) {
    selection = ref;
    label.dataset.copy = ref ? 'useCode' : 'optional';
    label.textContent = tr(label.dataset.copy);
    password.placeholder = ref ? '••••••••' : tr('placeholder');
    skipCode.textContent = tr('skipCode');
    skipCode.hidden = !ref;
    reveal.hidden = !!ref;
  }
  function clearSavedCode() { if (selection) selectCode(); }
  skipCode.onclick = clearSavedCode;
  password.addEventListener('input', clearSavedCode);
  function fillCode() {
    const id = field.value.replace(/\s/g, '');
    selectCode(!password.value && favorites.has(id) ? libraryStore.reference(id) : undefined);
  }
  field.addEventListener('input', fillCode);
  function updateEditorCode() {
    const available = installed && libraryStore.available;
    const ref = available && libraryStore.reference(idInput.value.replace(/\s/g, ''));
    byId('app-code-field').hidden = !available;
    byId('app-code-login').hidden = !installed || available || pages.querySelector('[data-open=account]').hidden;
    byId('app-invitation').hidden = installed || idInput.readOnly;
    codeInput.disabled = !available;
    if (!available) codeInput.value = '';
    codeInput.placeholder = tr(clearing ? 'willClear' : ref ? 'replaceCode' : 'enterCode');
    removeCode.hidden = !ref || !!codeInput.value;
    removeCode.textContent = tr(clearing ? 'undoCode' : 'clearCode');
  }
  removeCode.onclick = () => {
    clearing = !clearing;
    updateEditorCode();
  };
  codeInput.oninput = () => {
    clearing = false;
    updateEditorCode();
  };
  function resetEditor() {
    pendingSave?.abort();
    pendingSave = undefined;
    editor.inert = false;
    clearing = false;
    codeInput.value = '';
  }
  sheet.addEventListener('close', () => { if (!sheet.open) resetEditor(); });
  window.addEventListener('pagehide', resetEditor);
  window.addEventListener('storage', event => {
    if (event.key !== null && event.key !== libraryStore.storageKey) return;
    favorites = libraryStore.labels();
    clearSavedCode();
    if (sheet.open && sheet.dataset.view === 'favorite') dismiss();
    devices();
  });
  let active = 'home';
  let connected = false;
  let busy = false;
  const page = id => pages.querySelector(`[data-page="${id}"]`);
  const resetSwipe = swipeRows(pages);
  const lockHomeZoom = installed ? homePinchGuard(document) : null;
  const restoreHome = installed ? homeViewport(window, () => active === 'home' && !busy) : null;
  const progress = connectingView();
  const query = byId('app-search');
  const themeKey = 'yoridesk-mobile-theme';
  const scheme = matchMedia('(prefers-color-scheme: dark)');
  const setTheme = () => {
    const selected = read(themeKey);
    const choice = ['dark','light'].includes(selected) ? selected : 'system';
    const dark = choice === 'dark' || (choice === 'system' && scheme.matches);
    document.documentElement.dataset.look = dark ? 'dark' : 'light';
    byId('app-appearance-value').textContent = tr(choice);
    for (const item of sheet.querySelectorAll('[data-look]')) {
      item.setAttribute('aria-pressed', String(item.dataset.look === choice));
    }
    const inRemote = document.body.classList.contains('phone-session') && !!document.querySelector('.compact-tools');
    const iosBar = document.querySelector('meta[name=apple-mobile-web-app-status-bar-style]');
    if (iosBar && !document.documentElement.dataset.tablet) {
      iosBar.content = inRemote || dark ? 'black-translucent' : 'default';
    }
    const top = inRemote ? '#000000' : getComputedStyle(document.documentElement).getPropertyValue('--app-top').trim();
    if (top) document.querySelector('meta[name=theme-color]').content = top;
  };
  new MutationObserver(setTheme).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  for (const item of sheet.querySelectorAll('[data-look]')) {
    item.onclick = () => {
      try { localStorage.setItem(themeKey, item.dataset.look); }
      catch { return error(tr('storeError')); }
      setTheme();
      feedback();
      dismiss();
    };
  }
  scheme.addEventListener('change', setTheme);

  function select(tab) {
    if (busy) return;
    resetSwipe();
    if (tab !== active) {
      feedback();
      maskCode();
    }
    active = tab;
    lockHomeZoom?.(tab === 'home');
    for (const item of nav.querySelectorAll('[data-tab]')) {
      const selected = item.dataset.tab === tab;
      page(item.dataset.tab).hidden = !selected;
      if (selected) item.setAttribute('aria-current', 'page');
      else item.removeAttribute('aria-current');
    }
    window.scrollTo(0, 0);
  }
  function dismiss() { resetEditor(); sheet.close(); }
  function open(name, title = name) {
    if (busy) return;
    resetSwipe();
    if (name !== 'favorite') resetEditor();
    if (name === 'route') renderServerPanel();
    maskCode();
    for (const pane of sheet.querySelectorAll('[data-panel]')) pane.hidden = pane.dataset.panel !== name;
    byId('app-heading').textContent = tr(name === 'account' ? 'auth' : title);
    editorError.hidden = true;
    sheet.dataset.view = name;
    if (!sheet.open) sheet.showModal();
    resizeSheet();
    byId('app-heading').focus({ preventScroll: true });
    sheet.querySelector('.app-sheet-body').scrollTop = 0;
  }
  const cancelTabDrag = homeTabs(nav, select);
  for (const btn of document.querySelectorAll('[data-open]')) {
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.onclick = () => open(btn.dataset.open);
  }
  byId('app-close').onclick = dismiss;
  sheet.addEventListener('click', e => {
    if (e.target !== sheet) return;
    const box = sheet.getBoundingClientRect();
    if (e.clientY < box.top || e.clientY > box.bottom || e.clientX < box.left || e.clientX > box.right) dismiss();
  });
  attachGrip(sheet.firstElementChild, sheet, dismiss);
  byId('app-more').onclick = () => {
    query.value = '';
    devices();
    select('devices');
  };
  byId('app-clear').onclick = () => clearHistory();
  function clearHistory(id) {
    if (!removeRecent(id)) return error(tr('errorStorage'));
    devices();
    dismiss();
  }
  function forget(id, pinned = false) {
    const key = pinned ? 'remove' : 'forget';
    byId('app-forget-label').textContent = formatDeviceId(id);
    byId('app-forget').textContent = tr(key);
    byId('app-forget').onclick = () => pinned ? store(id, true) : clearHistory(id);
    open('forget', key);
  }
  languageButtons.addEventListener('click', e => { if (e.target.closest('button')) dismiss(); });
  function error(message) {
    editorError.textContent = message;
    editorError.hidden = false;
    editorError.scrollIntoView({ block: 'nearest' });
  }
  function updateMode() {
    byId('app-operation-value').textContent = tr(trackpad() ? 'pad' : 'touch');
    for (const option of sheet.querySelectorAll('[data-trackpad]')) {
      option.setAttribute('aria-pressed', String(option.dataset.trackpad === String(trackpad())));
    }
  }
  for (const option of sheet.querySelectorAll('[data-trackpad]')) {
    option.onclick = () => {
      try { localStorage.setItem(modeKey, option.dataset.trackpad === 'true' ? 'pad' : 'touch'); }
      catch { return error(tr('storeError')); }
      updateMode();
      dismiss();
    };
  }

  function fill(id) {
    if (busy) return;
    select('home');
    field.value = formatDeviceId(id);
    field.dispatchEvent(new Event('input'));
    // Choosing a saved PC should not bring up the numeric keyboard.
    field.blur();
  }
  function edit(id = '') {
    resetEditor();
    const saved = favorites.has(id);
    idInput.value = formatDeviceId(id);
    idInput.readOnly = !!id;
    nameInput.value = favorites.get(id) || '';
    updateEditorCode();
    if (filesLabel) {
      const files = byId('app-files');
      files.hidden = !id;
      files.textContent = filesLabel;
      files.onclick = () => {
        // Never submit an unsaved edit or a code marked for removal.
        const ref = !clearing && !codeInput.value && libraryStore.reference(id);
        dismiss();
        openFiles(id, ref);
      };
    }
    byId('app-remove').hidden = !saved;
    byId('app-forget-one').hidden = !loadRecent().includes(id);
    byId('app-forget-one').onclick = () => forget(id);
    open('favorite', saved ? 'edit' : 'favorite');
  }
  async function store(id, remove = false) {
    if (pendingSave) return;
    if (!idPattern.test(id)) return error(t('errInvalidId'));
    const attempt = new AbortController();
    pendingSave = attempt;
    editor.inert = true;
    const code = codeInput.disabled || remove ? '' : codeInput.value.trim();
    try {
      await libraryStore.save(id, remove ? null : nameInput.value.trim(), {
        code, clear: clearing, signal: attempt.signal,
      });
    } catch {
      if (pendingSave !== attempt) return;
      pendingSave = undefined;
      editor.inert = false;
      return error(tr('storeError'));
    }
    favorites = libraryStore.labels();
    if (field.value.replace(/\s/g, '') === id && (remove || code || clearing)) {
      password.value = '';
      fillCode();
    }
    query.value = '';
    devices();
    if (pendingSave === attempt) dismiss();
  }
  for (const id of ['app-add', 'app-quick-add', 'app-first-add']) byId(id).onclick = () => edit();
  idInput.oninput = () => {
    editorError.hidden = true;
    idInput.value = formatDeviceId(idInput.value);
    clearing = false;
    codeInput.value = '';
    updateEditorCode();
  };
  // Parse before the single-line field strips newlines or truncates a shared
  // invitation. A verification code must never become part of a saved ID.
  idInput.onpaste = event => {
    event.preventDefault();
    if (idInput.readOnly) return;
    const id = pastedDeviceId(event.clipboardData?.getData('text/plain') || '');
    idInput.value = id;
    idInput.oninput();
    if (!idPattern.test(id.replace(/\s/g, ''))) error(t('errInvalidId'));
  };
  byId('app-editor').onsubmit = event => {
    event.preventDefault();
    store(idInput.value.replace(/\s/g, ''));
  };
  byId('app-remove').onclick = () => store(idInput.value.replace(/\s/g, ''), true);

  function list(host, ids, saved = false) {
    host.replaceChildren();
    host.className = 'app-list';
    for (const id of ids) {
      const item = document.createElement('div');
      item.className = 'app-device';
      const label = favorites.get(id);
      const pick = document.createElement('button');
      pick.innerHTML = `<i>${icon('home')}</i><span><strong></strong><small></small></span>`;
      pick.querySelector('strong').textContent = label || formatDeviceId(id);
      pick.querySelector('small').textContent = label ? formatDeviceId(id) : '';
      pick.onclick = () => fill(id);
      const manage = document.createElement('button');
      manage.className = favorites.has(id) ? 'is-saved' : '';
      manage.innerHTML = icon(saved ? 'menu' : 'saved');
      manage.setAttribute('aria-label', tr(favorites.has(id) ? 'edit' : 'favorite') + ' ' + formatDeviceId(id));
      manage.onclick = () => edit(id);
      item.append(pick, manage);
      const row = document.createElement('div');
      row.className = 'device-row';
      const actions = document.createElement('div');
      actions.className = 'device-actions';
      actions.inert = true;
      actions.innerHTML = `<button>${tr(favorites.has(id) ? 'editAction' : 'star')}</button>
        <button>${tr(saved ? 'unstar' : 'deleteAction')}</button>`;
      actions.firstElementChild.onclick = () => edit(id);
      actions.lastElementChild.onclick = () => forget(id, saved);
      row.append(item, actions);
      host.append(row);
    }
  }
  function library(recent) {
    resetSwipe();
    const empty = !recent.length && !favorites.size;
    if (empty) query.value = '';
    query.parentElement.hidden = empty;
    byId('app-empty').hidden = !empty;
    const saved = filterDevices([...favorites.keys()], favorites, query.value);
    const history = filterDevices(recent, favorites, query.value);
    const none = !saved.length && !history.length;
    byId('app-no-result').hidden = !none || empty;
    byId('app-swipe-hint').hidden = none;
    for (const [host, ids, pinned] of [[byId('app-saved'), saved, true], [byId('app-history'), history, false]]) {
      list(host, ids, pinned);
      host.hidden = !ids.length;
      host.previousElementSibling.hidden = host.hidden;
    }
  }
  query.oninput = () => library(loadRecent());
  query.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) query.blur(); };
  function devices() {
    const recent = loadRecent();
    const homeIds = recent.length ? recent : [...favorites.keys()];
    const empty = !homeIds.length;
    const title = pages.querySelector('.app-section h2');
    title.textContent = tr(empty ? 'quickStart' : recent.length ? 'recent' : 'saved');
    byId('app-quick').hidden = !empty;
    byId('app-recent').hidden = empty;
    if (!empty) list(byId('app-recent'), homeIds.slice(0, 3), !recent.length);
    else byId('app-recent').replaceChildren();
    library(recent);
    byId('app-more').hidden = empty;
    byId('app-data').hidden = !recent.length;
  }
  function updateField() {
    paste.hidden = !navigator.clipboard?.readText || !!field.value;
    field.classList.toggle('long-code', field.value.length > 13);
    if (!busy && active === 'home') controls.hidden = true;
  }
  field.addEventListener('input', updateField);
  field.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      password.focus();
    }
  });
  paste.onclick = async () => {
    try {
      const value = pastedDeviceId(await navigator.clipboard.readText());
      if (field.value || active !== 'home' || busy || sheet.open) return;
      if (value && idPattern.test(value.replace(/\s/g, ''))) return fill(value);
      setStatus(t('errInvalidId'), 'error');
    } catch {
      if (active === 'home' && !busy) setStatus(tr('pasteError'), 'error');
    }
    field.focus();
  };
  function language(next) {
    lang = next;
    document.title = 'YoriDesk Mobile';
    for (const el of document.querySelectorAll('[data-copy]')) el.textContent = tr(el.dataset.copy);
    for (const el of document.querySelectorAll('[data-label]')) el.setAttribute('aria-label', tr(el.dataset.label));
    byId('app-language-value').textContent = languageButtons.querySelector(`[data-set-lang="${lang}"]`).textContent;
    query.placeholder = tr('search');
    setTheme();
    selectCode(selection);
    nameInput.placeholder = tr('aliasHint');
    updateMode();
    devices();
  }
  function account({ custom, signedIn, pending, busy: connecting, expired }) {
    if (expired) byId('account-status').textContent = tr('expired');
    const routeName = t(custom ? 'pillCustom' : 'pillPublic');
    byId('app-route').textContent = routeName;
    byId('app-route').parentNode.setAttribute('aria-label', tr('route') + ' · ' + routeName);
    byId('app-route-value').textContent = routeName;
    byId('app-account-value').textContent = tr(signedIn ? 'signed' : pending ? 'waiting' : 'guest');
    pages.querySelector('[data-open=account]').hidden = custom;
    if (!connecting && !custom && !signedIn) byId('start').textContent = tr(pending ? 'waiting' : 'login');
    if (signedIn && !connected && sheet.open && sheet.dataset.view === 'account') dismiss();
    byId('app-signed').hidden = !signedIn || custom;
    connected = signedIn;
    if (sheet.open && sheet.dataset.view === 'favorite') updateEditorCode();
  }
  function status(idle, connecting) {
    const returning = busy && !connecting;
    busy = connecting;
    lockHomeZoom?.(active === 'home' && !busy && !document.body.classList.contains('in-session'));
    const waiting = busy && !document.body.classList.contains('in-session');
    progress(waiting, lang, t, field.value);
    controls.hidden = idle || waiting;
    byId('app-quick').inert = busy;
    if (busy) cancelTabDrag();
    nav.inert = busy;
    header.inert = busy;
    page('home').querySelector('.app-hero').inert = busy;
    byId('app-recent').inert = busy;
    byId('app-more').disabled = busy;
    paste.disabled = busy;
    if (returning && restoreHome) {
      resetSwipe();
      keyboard();
      restoreHome();
    } else if (!idle && !busy && !sheet.open) {
      controls.scrollIntoView({ block: 'nearest' });
    }
  }
  // A focused input inside a sheet must remain above the soft keyboard on iOS.
  function resizeSheet() {
    const view = window.visualViewport;
    if (!view || !sheet.open) return;
    const inset = Math.max(0, window.innerHeight - view.height - view.offsetTop);
    sheet.style.setProperty('--ime-top', Math.max(0, view.offsetTop) + 'px');
    sheet.style.setProperty('--ime-inset', inset + 'px');
    sheet.style.setProperty('--ime-height', view.height + 'px');
  }
  window.visualViewport?.addEventListener('resize', resizeSheet);
  window.visualViewport?.addEventListener('scroll', resizeSheet);
  // Keep the bottom toolbar out of the keyboard area when typing on small phones.
  function keyboard() {
    const typing = shell.contains(document.activeElement) && document.activeElement.matches('input');
    const reduced = window.visualViewport && window.visualViewport.height < window.innerHeight - 110;
    nav.hidden = !!(typing && reduced);
    if (nav.hidden) cancelTabDrag();
  }
  window.visualViewport?.addEventListener('resize', keyboard);
  document.addEventListener('focusin', keyboard);
  document.addEventListener('focusout', () => requestAnimationFrame(keyboard));
  document.documentElement.classList.add('app-ready');
  setTheme();
  select('home');
  updateField();
  function afterLogin() {
    // Never replay a connection or pop up the keyboard over another screen.
    if (active !== 'home' || sheet.open) return;
    if (!field.value) field.focus({ preventScroll: true });
    else byId('start').focus({ preventScroll: true });
  }
  return { clearSavedCode, savedCode: () => selection, devices, account, language, status, trackpad, open, dismiss, attachGrip, afterLogin };
}
