import { mountTouch } from './mobile-touch.mjs';

export function isPhone() {
  return matchMedia('(pointer: coarse) and (max-width: 600px), (pointer: coarse) and (max-height: 600px) and (max-width: 1100px)').matches;
}

const labels = {
  'zh-cn': {
    tools: '控制工具', keyboard: '键盘', hide: '收起工具栏', show: '展开工具栏', end: '断开',
    back: '返回', close: '关闭', type: '输入要发送的文字', send: '发送', zoom: '放大画面',
    hint: '轻点单击，长按右键。双指滑动滚屏，捏合缩放。放大后用双指移动画面。', quick: '双指缩放 · 长按右键 · 横屏看得更大', fit: '适应',
  },
  ja: {
    tools: '操作ツール', keyboard: 'キーボード', hide: 'ツールバーを隠す', show: 'ツールバーを表示', end: '切断',
    back: '戻る', close: '閉じる', type: '送信するテキスト', send: '送信', zoom: '画面を拡大',
    hint: 'タップでクリック、長押しで右クリック。2 本指でスクロール。ピンチで拡大後は 2 本指で画面を移動。', quick: 'ピンチで拡大 · 長押しで右クリック', fit: '全体',
  },
  en: {
    tools: 'Controls', keyboard: 'Keyboard', hide: 'Hide toolbar', show: 'Show toolbar', end: 'End',
    back: 'Back', close: 'Close', type: 'Text to send', send: 'Send', zoom: 'Zoom in',
    hint: 'Tap to click, hold to right-click. Scroll with two fingers. Pinch to zoom, then pan with two fingers.', quick: 'Pinch to zoom · Hold to right-click', fit: 'Fit',
  },
};

const paths = {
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

export function mountPhoneSession(run, { lang, t, setDrawer, closePopovers }) {
  const text = labels[lang] || labels.en;
  const get = id => document.getElementById(id);
  const stage = get('session-stage');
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
  viewport.content = originalViewport + ', viewport-fit=cover';
  const visual = window.visualViewport;
  function size() {
    stage.classList.toggle('short-viewport', (visual?.height || window.innerHeight) < 220);
    const style = document.body.style;
    style.setProperty('--phone-width', (visual?.width || window.innerWidth) + 'px');
    style.setProperty('--phone-left', (visual?.offsetLeft || 0) + 'px');
    style.setProperty('--phone-height', (visual?.height || window.innerHeight) + 'px');
    style.setProperty('--phone-top', (visual?.offsetTop || 0) + 'px');
  }
  if (visual) {
    on(visual, 'resize', size);
    on(visual, 'scroll', size);
  }
  on(window, 'resize', size);
  size();

  const status = document.createElement('span');
  status.className = 'phone-status';
  bar.querySelector('.session-left').append(status);
  const actions = document.createElement('div');
  actions.className = 'phone-actions';
  actions.innerHTML = button('keyboard') + button('tools') + button('hide');
  end.before(actions);
  end.textContent = text.end;
  end.setAttribute('aria-label', t('disconnect'));

  // Only local UI strings and icons are interpolated here. Peer data stays in text nodes.
  const controls = document.createElement('div');
  controls.className = 'phone-controls';
  controls.innerHTML = `
    ${button('show')}
    <div class="phone-zoom" hidden>
      <div role="group" aria-label="${text.zoom}">
        <button type="button" data-zoom="1">${text.fit}</button>
        <button type="button" data-zoom="1.5">1.5×</button>
        <button type="button" data-zoom="2">2×</button>
        <button type="button" data-zoom="3">3×</button>
      </div>
      <span>${text.quick}</span>
    </div>
    <form class="phone-type" hidden>
      <div class="phone-keys">
        <button type="button" data-code="Escape">Esc</button>
        <button type="button" data-code="Tab">Tab</button>
        <button type="button" data-code="Backspace">⌫</button>
        <button type="button" data-code="Enter">Enter ↵</button>
        ${button('close')}
      </div>
      <div class="phone-compose">
        <input type="text" placeholder="${text.type}" aria-label="${text.type}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="send">
        <button type="submit">${text.send}</button>
      </div>
    </form>
    <dialog class="phone-sheet" aria-labelledby="phone-title">
      <div class="phone-card">
        <div class="phone-head">${button('back')}<strong id="phone-title" tabindex="-1"></strong>${button('close', 'dismiss')}</div>
        <div class="phone-content">
          <div class="phone-main"><p>${text.hint}</p></div>
        </div>
      </div>
    </dialog>`;
  stage.append(controls);
  const dialog = controls.querySelector('dialog');
  const content = dialog.querySelector('.phone-content');
  const home = dialog.querySelector('.phone-main');
  const keyboard = controls.querySelector('form');
  const field = keyboard.querySelector('input');
  const zoom = controls.querySelector('.phone-zoom');
  const presets = zoom.querySelectorAll('button');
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
  move(stats, home);
  move(get('quality-menu'), content);
  move(get('keys-menu'), content);
  move(get('side-drawer'), content);
  for (const el of menu.querySelectorAll('.tb-btn')) {
    const name = el.id.split('-')[0];
    el.style.setProperty('--phone-icon', `url("data:image/svg+xml,${encodeURIComponent(icon(name))}")`);
  }
  get('fs-btn').hidden = !document.fullscreenEnabled || !stage.requestFullscreen;

  function showKeyboard(open) {
    keyboard.hidden = !open;
    stage.classList.toggle('typing', open);
    get('phone-keyboard').setAttribute('aria-expanded', String(open));
    if (open) field.focus({ preventScroll: true });
    else {
      field.blur();
      field.value = '';
    }
  }
  on(get('phone-keyboard'), 'click', () => showKeyboard(keyboard.hidden));
  on(get('phone-close'), 'click', () => showKeyboard(false));
  on(keyboard, 'submit', event => {
    event.preventDefault();
    run.input.sendText(field.value);
    field.value = '';
    field.focus({ preventScroll: true });
  });
  on(keyboard, 'click', event => {
    const code = event.target.closest('button')?.dataset.code;
    if (code) {
      run.input.sendKeys([code]);
      field.focus({ preventScroll: true });
    }
  });

  on(get('phone-hide'), 'click', () => {
    showKeyboard(false);
    stage.classList.add('bar-hidden');
  });
  on(get('phone-show'), 'click', () => stage.classList.remove('bar-hidden'));

  function panel(view) {
    const titles = { tools: text.tools, quality: t('tbQuality'), keys: t('tbKeys'), clip: t('tbClip') };
    home.hidden = view !== 'tools';
    get('phone-back').hidden = !home.hidden;
    get('phone-title').textContent = titles[view];
    closePopovers();
    setDrawer(view === 'clip' ? 'clip' : null);
    if (view === 'clip') dialog.append(toast);
    if (view === 'quality' || view === 'keys') get(view + '-menu').hidden = false;
    content.scrollTop = 0;
    if (!dialog.open) {
      showKeyboard(false);
      dialog.showModal();
    }
    get('phone-title').focus({ preventScroll: true });
  }
  function dismiss() {
    closePopovers();
    setDrawer(null);
    dialog.close();
    stage.after(toast);
    run.canvas.focus({ preventScroll: true });
  }
  on(get('phone-tools'), 'click', () => panel('tools'));
  on(get('phone-back'), 'click', () => panel('tools'));
  on(get('phone-dismiss'), 'click', dismiss);
  on(dialog, 'cancel', event => { event.preventDefault(); dismiss(); });
  on(dialog, 'click', event => {
    event.stopPropagation();
    if (event.target === dialog || event.target.closest('.tb-menu-item, #fit-btn, #audio-btn, #shot-btn, #fs-btn')) dismiss();
  });
  on(get('display-select'), 'change', dismiss);

  const touch = mountTouch(run, get('screen'), signal, (scale, margin, rightMargin) => {
    // Only use spare space below the picture. Never cover the remote taskbar.
    get('phone-show').classList.toggle('in-gutter', rightMargin >= 43);
    zoom.hidden = margin < 68;
    zoom.classList.toggle('compact', margin < 110);
    for (const btn of presets) btn.setAttribute('aria-pressed', String(Number(btn.dataset.zoom) === scale));
    const action = scale > 1 ? t('tbFit') : text.zoom;
    if (get('fit-btn').textContent !== action) get('fit-btn').textContent = action;
  });
  on(zoom, 'click', event => {
    const scale = event.target.dataset.zoom;
    if (scale) touch.setZoom(Number(scale));
  });
  return {
    ...touch, panel,
    status(rtt) { status.textContent = t('relay') + (rtt ? ` · ${rtt} ms` : ''); },
    dispose() {
      lifetime.abort();
      if (dialog.open) dismiss();
      for (const undo of restore.reverse()) undo();
      for (const el of menu.querySelectorAll('.tb-btn')) el.style.removeProperty('--phone-icon');
      get('fs-btn').hidden = false;
      end.removeAttribute('aria-label');
      controls.remove();
      actions.remove();
      status.remove();
      stage.classList.remove('typing', 'bar-hidden', 'short-viewport');
      document.body.classList.remove('phone-session');
      for (const key of ['width', 'height', 'top', 'left']) document.body.style.removeProperty('--phone-' + key);
      viewport.content = originalViewport;
    },
  };
}
