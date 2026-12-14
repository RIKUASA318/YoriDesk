import { mountPhoneQuality } from './phone-quality.mjs';
import { keyboardDeck } from './handset-keys.mjs';
import { actionsText } from './handset-labels.mjs';
import { mountHandsetActions } from './handset-actions.mjs';
import { attachKeyboard } from './phone-keyboard.mjs';
import { phoneBar, movableBar } from './session-bars.mjs';
import { mountTouch } from './mobile-touch.mjs';

export function isPhone() {
  return matchMedia('(pointer: coarse) and (max-width: 600px), (pointer: coarse) and (max-height: 600px) and (max-width: 1100px)').matches;
}

// WebKit can retain an old visual offset after rotating a standalone app.
// Let CSS size the fixed stage and apply its safe areas exactly once. Only
// follow the visual viewport when editing, page-zoomed or in a browser tab.
export function sessionViewport(standalone, editing, visual, frame) {
  if (standalone && !editing && (visual?.scale ?? 1) === 1) {
    return { width: '100vw', height: '100dvh', top: '0px', left: '0px' };
  }
  return {
    width: (visual?.width || frame.innerWidth) + 'px',
    height: (visual?.height || frame.innerHeight) + 'px',
    top: (visual?.offsetTop || 0) + 'px',
    left: (visual?.offsetLeft || 0) + 'px',
  };
}

// On iPhones both safe-area insets can be as wide as the sensor housing.
// Only the reversed landscape orientation puts it beside the right rail.
export function cutoutOnRight(frame) {
  const angle = frame.screen?.orientation?.angle || frame.orientation;
  return angle === -90 || angle === 270;
}

const labels = {
  'zh-cn': {
    dock: '工具栏归位', fill: '铺满',
    direct: '触摸', pad: '触控板', live: '实时输入', scroll: '上下滑动滚屏', confirm: '断开远程连接？', stay: '继续控制',
    tools: '控制工具', keyboard: '键盘', hide: '收起工具栏', show: '展开工具栏', end: '断开',
    back: '返回', close: '关闭', type: '输入要发送的文字', send: '发送', zoom: '画面缩放', fit: '适应', mode: '操控方式',
  },
  ja: {
    dock: 'ツールバーを元の位置に戻す', fill: '画面いっぱい',
    direct: 'タッチ', pad: 'トラックパッド', live: '即時入力', scroll: '上下にスクロール', confirm: '接続を終了しますか？', stay: '続ける',
    tools: '操作ツール', keyboard: 'キーボード', hide: 'ツールバーを隠す', show: 'ツールバーを表示', end: '切断',
    back: '戻る', close: '閉じる', type: '送信するテキスト', send: '送信', zoom: '画面のズーム', fit: '全体表示', mode: '操作方法',
  },
  en: {
    dock: 'Dock toolbar', fill: 'Fill',
    direct: 'Touch', pad: 'Trackpad', live: 'Live typing', scroll: 'Slide to scroll', confirm: 'End this session?', stay: 'Keep connected',
    tools: 'Controls', keyboard: 'Keyboard', hide: 'Hide toolbar', show: 'Show toolbar', end: 'End',
    back: 'Back', close: 'Close', type: 'Text to send', send: 'Send', zoom: 'Zoom', fit: 'Fit', mode: 'Input mode',
  },
};

const paths = {
  picture: 'M3 4h18v16H3zM3 17l6-6 4 4 2-2 6 6M16 9h.1',
  traffic: 'M7 20V4m-4 4 4-4 4 4m6-4v16m-4-4 4 4 4-4',
  minus: 'M5 12h14', plus: 'M5 12h14M12 5v14',
  bars: 'M4 20v-3m5 3v-8m5 8V8m5 12V4',
  next: 'm9 5 7 7-7 7',
  security: 'M12 2 4 5v6c0 5.4 3.3 8.4 8 11 4.7-2.6 8-5.6 8-11V5zM8.6 11.6 11 14l4.6-5',
  manager: 'M8 20h8m-4-3v3M4 4h16q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V6q0-2 2-2zM6 11h3l2-4 2 7 2-4h3',
  forceQuit: 'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2zM9 9l6 6m0-6-6 6',
  lock: 'M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2ZM7 10V7a5 5 0 1 1 10 0v3',
  restart: 'M4 11a8 8 0 1 1 2 6M4 5v6h6',
  mute: 'M3 9h4l5-4v14l-5-4H3zm13 0 6 6m0-6-6 6',
  paste: 'M8 5H6q-2 0-2 2v12q0 2 2 2h6M8 3h8v4H8zM16 5h2q2 0 2 2v2M10 14h11m-4-4 4 4-4 4',

  desktop: 'M4 4h16q2 0 2 2v10H2V6q0-2 2-2ZM8 20h8m-4-4v4',
  tasks: 'M3 4h13v11H3zM8 18v2h13V9h-2',
  files: 'M3 6h7l2 2h9v12H3ZM7 13h10m-3-3 3 3-3 3',
  view: 'M2 12q10-16 20 0-10 16-20 0ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  power: 'M12 2v10M6 5a9 9 0 1 0 12 0',
  end: 'M9 4H4v16h5M9 12h12m-5-5 5 5-5 5',
  dock: 'M8 3h8m-7 0v6l-4 5h14l-4-5V3m-3 11v7',
  keyboard: 'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2z M6 9h.2M10 9h.2M14 9h.2M18 9h.2M6 12h.2M10 12h.2M14 12h.2M18 12h.2M8 15.5h8',
  tools: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  hide: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  show: 'm6 9 6 6 6-6',
  close: 'M6 6l12 12M18 6 6 18',
  back: 'm15 5-7 7 7 7',
  quality: 'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  fit: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6M7 10h6m-3-3v6',
  audio: 'M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6M19 6q5 6 0 12',
  keys: 'M9 9H6a3 3 0 1 1 3-3v12a3 3 0 1 1-3-3h12a3 3 0 1 1-3 3V6a3 3 0 1 1 3 3z',
  clip: 'M8 5H5v16h14V5h-3M8 3h8v4H8zM9 12h6M9 16h4',
  shot: 'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  fs: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M4 4l6 6m4 4 6 6',
};

function icon(name) {
  return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
}

// The same landscape is letterboxed or cropped inside the same frame.
function zoomIllustration(fill) {
  return `<svg aria-hidden="true" viewBox="0 0 88 64" fill="none">
    <path d="M24 5h-6a5 5 0 0 0-5 5v6M64 5h6a5 5 0 0 1 5 5v6M13 48v6a5 5 0 0 0 5 5h6M75 48v6a5 5 0 0 1-5 5h-6"
      stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
    <svg x="16" y="${fill ? 8 : 19}" width="56" height="${fill ? 48 : 26}"
        viewBox="0 0 56 26" preserveAspectRatio="xMidYMid slice" overflow="hidden" fill="currentColor">
      <rect width="56" height="26" rx="3" opacity=".2"/>
      <circle cx="37" cy="7" r="3.5"/>
      <path d="M0 24 18 9q2-2 4 0l19 17H3q-3 0-3-2Z" opacity=".85"/>
      <path d="M20 26 36 15q2-1.5 4 0l16 9q0 2-3 2Z" opacity=".55"/>
    </svg>
  </svg>`;
}

export function mountPhoneSession(run, {
  lang, t, setDrawer, closePopovers, disconnect, startPad = false, attachGrip, openFiles, send, alias, toast: notify, applyQuality, setColor,
}) {
  const text = { ...(labels[lang] || labels.en), ...(actionsText[lang] || actionsText.en) };
  const get = id => document.getElementById(id);
  const stage = get('session-stage');
  stage.classList.toggle('handset', !!run.handset);
  const standalone = document.documentElement.classList.contains('app-standalone');
  const rail = standalone || run.handset;
  document.documentElement.classList.toggle('app-rail', rail);
  const bar = stage.querySelector('.session-bar');
  const menu = bar.querySelector('.session-center');
  const end = get('end');
  const stats = get('session-stats');
  const viewport = document.querySelector('meta[name=viewport]');
  const originalViewport = viewport.content;
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const on = (target, event, fn) => target.addEventListener(event, fn, { signal });
  const button = (name, id = name) => `<button type="button" class="phone-icon" id="phone-${id}" aria-label="${text[name]}">${icon(name)}</button>`;

  document.body.classList.add('phone-session');
  if (!originalViewport.includes('viewport-fit')) viewport.content = originalViewport + ', viewport-fit=cover';
  const visual = window.visualViewport;
  function layoutDisplay() {
    const { width, height } = run.geometry;
    if (width && height) stage.style.setProperty('--peer-ratio', String(width / height));
    if (rail) stage.classList.toggle('right-cutout', cutoutOnRight(window));
  }
  function size() {
    // Keep the form stationary when focus moves from its input to Send.
    const editing = standalone && (stage.classList.contains('typing') || !get('clip-pane').hidden);
    const bounds = sessionViewport(standalone, editing, visual, window);
    stage.classList.toggle('short-viewport', (visual?.height || window.innerHeight) < 220);
    const style = document.body.style;
    for (const [key, value] of Object.entries(bounds)) style.setProperty('--phone-' + key, value);
    if (standalone && !editing && (visual?.scale ?? 1) === 1 && (window.scrollX || window.scrollY)) {
      window.scrollTo(0, 0);
    }
  }
  if (visual) {
    on(visual, 'resize', size);
    on(visual, 'scroll', size);
  }
  on(window, 'resize', size);
  if (rail) {
    on(window, 'pageshow', size);
    on(window, 'resize', layoutDisplay);
    on(window, 'orientationchange', layoutDisplay);
    if (window.screen.orientation?.addEventListener) on(window.screen.orientation, 'change', layoutDisplay);
  }
  layoutDisplay();
  size();

  const offline = document.createElement('div');
  offline.className = 'phone-offline';
  offline.setAttribute('role', 'status');
  offline.textContent = t('statusOffline');
  offline.hidden = true;
  stage.append(offline);
  const status = document.createElement('span');
  status.className = 'phone-status';
  const route = document.createElement('span');
  route.className = 'phone-route';
  const latency = document.createTextNode('');
  status.append(route, latency);
  bar.querySelector('.session-left').append(status);
  const actions = document.createElement('div');
  actions.className = 'phone-actions';
  const quick = run.handset && (run.windows || run.mac)
    ? (run.windows ? button('desktop') : '') + button('tasks') : '';
  if (run.handset) {
    actions.innerHTML = quick + button('keyboard') + button('paste') + button('tools') + button('hide');
    for (const el of actions.children) {
      const name = text.dockNames[el.id.slice(6)];
      if (name) el.append(name);
    }
  } else {
    actions.innerHTML = button('keyboard') + button('tools') + button('hide');
  }
  if (attachGrip && !run.handset) actions.insertAdjacentHTML('afterbegin', button('dock'));
  end.before(actions);
  const dockBar = attachGrip && !run.handset ? movableBar(stage, bar, get('phone-dock'), signal) : null;
  if (standalone && dockBar) {
    on(matchMedia('(orientation: landscape)'), 'change', dockBar);
  }
  end.textContent = text.end;
  end.setAttribute('aria-label', t('disconnect'));

  // Only local UI strings and icons are interpolated here. Peer data stays in text nodes.
  const controls = document.createElement('div');
  controls.className = 'phone-controls';
  controls.innerHTML = `
    ${button('show')}
    <form class="phone-type" hidden>
      <div class="phone-keys">
        <button type="button" data-live aria-pressed="false">${text.live}</button>
        <button type="button" data-code="Escape">Esc</button>
        <button type="button" data-code="Tab">Tab</button>
        <button type="button" data-code="Backspace">⌫</button>
        <button type="button" data-code="Enter">↵</button>
        ${button('close')}
      </div>
      <div class="phone-compose">
        <input type="text" placeholder="${text.type}" aria-label="${text.type}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="send">
        <button type="submit">${text.send}</button>
      </div>
    </form>
    <dialog class="phone-end" aria-labelledby="phone-confirm-title">
      <strong id="phone-confirm-title">${text.confirm}</strong>
      <span></span>
      <button type="button" id="phone-stay" autofocus>${text.stay}</button>
      <button type="button" id="phone-end">${t('disconnect')}</button>
    </dialog>
    <dialog class="phone-sheet" aria-labelledby="phone-title">
      <div class="phone-card">
        <div class="phone-head">${button('back')}<strong id="phone-title" tabindex="-1"></strong>${button('close', 'dismiss')}</div>
        <div class="phone-content">
          <div class="phone-main">
            <div class="phone-modes" role="group" aria-label="${text.mode}">
              <button type="button" data-pad="false" aria-pressed="true">${text.direct}</button>
              <button type="button" data-pad="true" aria-pressed="false">${text.pad}</button>
            </div>
          </div>
          <div class="phone-zoom-panel" role="group" aria-label="${text.zoom}" hidden>
            <button type="button" data-zoom="1">${zoomIllustration(false)}${text.fit}</button>
            <button type="button" data-zoom="fill">${zoomIllustration(true)}${text.fill}</button>
            <button type="button" data-zoom="1.5">1.5×</button>
            <button type="button" data-zoom="2">2×</button>
            <button type="button" data-zoom="3">3×</button>
          </div>
        </div>
      </div>
    </dialog>`;
  stage.append(controls);
  const dialog = controls.querySelector('.phone-sheet');
  // Focus a stationary target before the card enters. Focusing a moving
  // button here can cause WebKit to scroll the whole sheet on open.
  dialog.autofocus = true;
  const confirm = controls.querySelector('.phone-end');
  confirm.querySelector('span').textContent = get('session-peer-id').textContent;
  on(get('phone-stay'), 'click', () => confirm.close());
  on(get('phone-end'), 'click', () => {
    confirm.close();
    disconnect();
  });
  const schedule = phoneBar(stage, get('phone-show'), signal);
  const focusScreen = () => run.canvas.focus({ preventScroll: true });
  on(confirm, 'close', () => {
    schedule();
    focusScreen();
  });
  const content = dialog.querySelector('.phone-content');
  const home = dialog.querySelector('.phone-main');
  const keyboard = controls.querySelector('form');
  const field = keyboard.querySelector('input');
  const zoom = dialog.querySelector('.phone-zoom-panel');
  const presets = new Map();
  for (const btn of zoom.querySelectorAll('[data-zoom]')) {
    const value = btn.dataset.zoom;
    presets.set(value === 'fill' ? value : Number(value), btn);
    btn.setAttribute('aria-pressed', 'false');
  }
  const toast = get('session-toast');
  const restore = [];
  // Reuse the real session actions, their selected states and available displays.
  function move(node, host, first = false) {
    const marker = document.createComment(node.id || 'toolbar');
    node.before(marker);
    restore.push(() => marker.replaceWith(node));
    if (first) host.prepend(node);
    else host.append(node);
  }
  move(menu, home, true);
  const details = run.handset ? document.createElement('button') : standalone ? document.createElement('div') : null;
  const peer = alias || get('session-peer-id').textContent;
  let highLatency = false;
  if (details) {
    details.className = 'phone-peer-details';
    if (run.handset) {
      details.type = 'button';
      details.setAttribute('aria-label', text.network);
    }
    home.prepend(details);
  }
  move(stats, get('quality-menu'));
  const stream = document.createElement('span');
  const delay = document.createElement('span');
  const path = document.createTextNode(t(run.route));
  stats.replaceChildren(path, stream, delay);
  get('fit-btn').textContent = text.zoom;
  move(get('quality-menu'), content);
  move(get('keys-menu'), content);
  if (!run.handset) {
    const shortcuts = document.createElement('div');
    shortcuts.className = 'phone-shortcuts';
    for (const key of ['A', 'C', 'V', 'Z']) {
      const shortcut = document.createElement('button');
      shortcut.className = 'tb-menu-item';
      shortcut.dataset.keyAction = 'Key' + key;
      shortcut.textContent = 'Ctrl + ' + key;
      shortcuts.append(shortcut);
    }
    get('keys-menu').querySelector('.tb-popover-title').after(shortcuts);
    restore.push(() => shortcuts.remove());
  }
  move(get('side-drawer'), content);
  function decorateButtons() {
    for (const el of menu.querySelectorAll('.tb-btn')) {
      const name = el.id.split('-')[0];
      el.style.setProperty('--phone-icon', `url("data:image/svg+xml,${encodeURIComponent(icon(name))}")`);
    }
  }
  get('fs-btn').hidden = (standalone && run.handset) || !document.fullscreenEnabled || !stage.requestFullscreen;

  const resetKeyboard = attachKeyboard(keyboard, run.input, text, signal);
  const deck = run.handset ? keyboardDeck(keyboard, run, lang, signal, size) : null;
  function showKeyboard(open) {
    const wasOpen = !keyboard.hidden;
    keyboard.hidden = !open;
    stage.classList.toggle('typing', open);
    get('phone-keyboard').setAttribute('aria-expanded', String(open));
    if (open) {
      dockBar?.();
      if (deck) deck.open();
      else field.focus({ preventScroll: true });
    } else {
      deck?.close();
      field.blur();
      resetKeyboard();
      if (wasOpen) focusScreen();
    }
    if (standalone) size();
  }
  on(get('phone-keyboard'), 'click', () => showKeyboard(keyboard.hidden));
  on(get('phone-close'), 'click', () => showKeyboard(false));
  on(get('phone-hide'), 'click', () => {
    showKeyboard(false);
    stage.classList.add('bar-hidden');
  });

  const quality = run.handset && mountPhoneQuality({
    run, lang, t, icon, content, on, signal, toast: notify, apply: applyQuality, setColor,
    network: () => panel('network', 'quality'),
  });
  if (quality) {
    get('quality-btn').setAttribute('aria-controls', 'phone-quality');
    restore.push(() => get('quality-btn').setAttribute('aria-controls', 'quality-menu'));
  }
  let parent = 'tools';
  function panel(view, back = 'tools') {
    parent = back;
    dialog.classList.toggle('show-quality', !!quality && view === 'quality');
    if (quality) quality.show(view === 'quality');
    const titles = { network: text.network, security: text.security, power: text.power, tools: text.tools, zoom: text.zoom, quality: t('tbQuality'), keys: t('tbKeys'), clip: t('tbClip') };
    if (extra) extra.show(view);
    home.hidden = view !== 'tools';
    zoom.hidden = view !== 'zoom';
    get('phone-back').hidden = view === 'tools';
    get('phone-title').textContent = titles[view];
    closePopovers();
    if (quality && view === 'quality') get('quality-btn').setAttribute('aria-expanded', 'true');
    setDrawer(view === 'clip' ? 'clip' : null);
    if (view === 'clip' || extra) dialog.append(toast);
    if ((!quality && view === 'quality') || view === 'keys') get(view + '-menu').hidden = false;
    content.scrollTop = 0;
    if (!dialog.open) {
      showKeyboard(false);
      dialog.showModal();
    }
    get('phone-title').focus({ preventScroll: true });
    if (standalone) size();
  }
  function dismiss(refocus = true) {
    closePopovers();
    setDrawer(null);
    if (extra) extra.show(null);
    if (quality) quality.show(false);
    dialog.close();
    stage.after(toast);
    if (!refocus) return;
    schedule();
    focusScreen();
    if (standalone) size();
  }
  attachGrip?.(dialog.querySelector('.phone-head'), dialog.querySelector('.phone-card'), dismiss);
  on(get('phone-tools'), 'click', () => panel('tools'));
  on(get('phone-back'), 'click', () => panel(parent));
  on(get('phone-dismiss'), 'click', dismiss);
  on(dialog, 'cancel', event => { event.preventDefault(); dismiss(); });
  on(dialog, 'click', event => {
    event.stopPropagation();
    if (event.target === dialog || event.target.closest('.tb-menu-item, #audio-btn, #shot-btn, #fs-btn')) dismiss();
  });
  on(get('display-select'), 'change', dismiss);

  const screen = get('screen');
  const cursor = document.createElement('div');
  cursor.className = 'phone-cursor';
  cursor.innerHTML = '<svg width="23" height="27" viewBox="0 0 23 27"><path d="M2 2l18 13-8 .7 4 8-4 1.8-4-8L2 23Z" fill="#171625" stroke="white" stroke-width="1.7" stroke-linejoin="round"/></svg>';
  cursor.hidden = true;
  const wheel = document.createElement('button');
  wheel.type = 'button';
  wheel.className = 'phone-wheel';
  wheel.setAttribute('aria-label', text.scroll);
  wheel.innerHTML = '<svg width="18" height="28" viewBox="0 0 18 28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m4 8 5-5 5 5M4 20l5 5 5-5M9 12v4"/></svg>';
  screen.before(wheel, cursor);
  let pad = false;
  let zoomed = false;
  let selectedPreset;
  const touch = mountTouch(run, screen, signal, (scale, rightMargin, filling) => {
    get('phone-show').classList.toggle('in-gutter', rightMargin >= 43);
    zoomed = scale > 1;
    wheel.hidden = pad || !zoomed;
    const selected = presets.get(filling ? 'fill' : scale);
    if (selectedPreset !== selected) {
      selectedPreset?.setAttribute('aria-pressed', 'false');
      selected?.setAttribute('aria-pressed', 'true');
      selectedPreset = selected;
    }
  }, (visible, x, y) => {
    cursor.hidden = !visible;
    cursor.style.transform = `translate(${x - 2}px, ${y - 2}px)`;
  });
  let lastY;
  on(wheel, 'pointerdown', event => {
    lastY = event.clientY;
    wheel.setPointerCapture(event.pointerId);
  });
  on(wheel, 'pointermove', event => {
    if (!wheel.hasPointerCapture(event.pointerId)) return;
    touch.wheel((lastY - event.clientY) * 3);
    lastY = event.clientY;
  });
  const modeButtons = controls.querySelectorAll('[data-pad]');
  function setMode(trackpad) {
    pad = trackpad;
    for (const item of modeButtons) item.setAttribute('aria-pressed', String(item.dataset.pad === String(pad)));
    wheel.hidden = pad || !zoomed;
    touch.setTrackpad(pad);
  }
  if (startPad) setMode(true);
  for (const btn of modeButtons) on(btn, 'click', () => {
    if (run.keyboardDenied) return;
    setMode(btn.dataset.pad === 'true');
    if (run.viewOnly) {
      run.viewOnly = false;
      extra.permissions();
    }
    if (dialog.open) dismiss();
  });
  for (const [scale, btn] of presets) on(btn, 'click', () => {
    touch.setZoom(scale);
    dismiss();
  });
  if (run.handset) {
    move(end, home);
    end.style.setProperty('--phone-icon', `url("data:image/svg+xml,${encodeURIComponent(icon('end'))}")`);
  }
  const extra = run.handset && mountHandsetActions({
    signal, details, getMode: () => pad, icon, t,
    run, text, menu, content, restore, on, panel, dismiss, openFiles, send, alias, toast: notify, showKeyboard, touch,
  });
  decorateButtons();
  return {
    ...touch, panel, permissions: extra?.permissions, privacyResult: extra?.privacyResult, clipAllowed: extra?.clipAllowed,
    resize() {
      layoutDisplay();
      touch.resize();
    },
    networkOffline(value) {
      if (value) {
        touch.cancel();
        showKeyboard(false);
        if (dialog.open) dismiss();
        stage.classList.remove('bar-hidden');
      }
      if (extra) {
        actions.hidden = value;
        if (value) bar.querySelector('.session-right').append(end);
        else { home.append(end); schedule(); }
        extra.permissions();
      }
      screen.inert = value;
      actions.inert = value;
      zoom.inert = value;
      wheel.inert = value;
      offline.hidden = !value;
    },
    confirmEnd() {
      if (dialog.open) dismiss();
      showKeyboard(false);
      confirm.showModal();
    },
    status(rtt, video, roundTrip) {
      if (quality) quality.status();
      stream.textContent = video;
      delay.textContent = roundTrip;
      path.data = t(run.route);
      route.textContent = rtt ? path.data + ' · ' : '';
      latency.data = rtt ? `${rtt} ms` : path.data;
      if (details) details.textContent = peer + ' · ' + status.textContent;
      if (extra) {
        extra.info.textContent = [status.textContent, video].filter(Boolean).join(' · ');
        if (rtt >= 350 && !highLatency) notify(text.slow);
        if (rtt >= 350 || rtt < 250) highLatency = rtt >= 350;
      }
    },
    dispose() {
      if (stage.contains(document.activeElement)) document.activeElement.blur();
      if (dialog.open) dismiss(false);
      if (confirm.open) confirm.close();
      run.closeFiles?.();
      lifetime.abort();
      screen.inert = false;
      offline.remove();
      wheel.remove();
      cursor.remove();
      for (const undo of restore.reverse()) undo();
      for (const el of menu.querySelectorAll('.tb-btn')) el.style.removeProperty('--phone-icon');
      get('fs-btn').hidden = false;
      end.style.removeProperty('--phone-icon');
      end.removeAttribute('aria-label');
      controls.remove();
      actions.remove();
      status.remove();
      stage.classList.remove('typing', 'bar-hidden', 'short-viewport', 'right-cutout', 'handset', 'watching', 'keep-rail');
      stage.style.removeProperty('--peer-ratio');
      document.documentElement.classList.remove('app-rail');
      document.body.classList.remove('phone-session');
      for (const key of ['width', 'height', 'top', 'left']) document.body.style.removeProperty('--phone-' + key);
      // Rewriting an unchanged viewport during rotation can reset iOS hit testing.
      if (viewport.content !== originalViewport) viewport.content = originalViewport;
    },
  };
}
