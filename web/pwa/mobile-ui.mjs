// Local interactions only. No remote input or account state lives here.
const words = {
  appearance: ['外观', 'Appearance', '外観'],
  system: ['跟随系统', 'System', 'システム'],
  light: ['浅色', 'Light', 'ライト'],
  dark: ['深色', 'Dark', 'ダーク'],
  search: ['搜索设备名称或设备码', 'Search by name or ID', 'デバイス名または ID で検索'],
  nothing: ['没有找到匹配的设备', 'No matching devices', '一致するデバイスはありません'],
  editAction: ['编辑', 'Edit', '編集'],
  star: ['收藏', 'Save', '追加'],
  unstar: ['移除', 'Remove', '解除'],
  deleteAction: ['删除', 'Delete', '削除'],
  forget: ['从最近连接中删除', 'Remove from recents', '履歴から削除'],
  quickStart: ['快速开始', 'Get started', 'はじめに'],
  guide: ['连接指南', 'How to connect', '接続ガイド'],
  checking: ['正在连接', 'Connecting', '接続中'],
  confirmation: ['等待对方确认', 'Waiting for approval', '承認待ち'],
  approveHint: ['请对方在电脑上点「允许」完成连接。', 'Ask the other person to select Allow on their PC.', '相手のパソコンで「許可」を押してもらってください。'],
  ready: ['已登录', 'Signed in', 'ログイン済み'],
  swipeHelp: ['左滑可以编辑或移除设备', 'Swipe left to edit or remove a device', '左にスワイプして編集・削除'],
  errorStorage: ['无法更新记录，请检查本机存储。', 'Could not update history. Check local storage.', '履歴を更新できません。ストレージをご確認ください。'],
  gestures: ['快速轻点两次可双击。拖动顶栏的设备码可悬浮移动工具栏，点图钉复位。', 'Tap twice to double-click. Drag the device ID to float the toolbar. Tap the pin to dock it.', '素早く 2 回タップでダブルクリック。デバイス ID をドラッグしてツールバーを移動し、ピンを押して元の位置に戻します。'],
};
export function mobileWord(lang, key) {
  return words[key]?.[lang === 'zh-cn' ? 0 : lang === 'ja' ? 2 : 1];
}

// Share one WebKit guard across all installed phone tabs. Keep the tablet's
// connection-only behavior and release the listeners before remote input.
export function homePinchGuard(doc) {
  let listeners;
  function preventZoom(event) {
    if (event.touches && event.touches.length < 2) return;
    if (!event.cancelable || doc.body.classList.contains('in-session') || doc.querySelector('dialog[open]')) return;
    event.preventDefault();
  }
  return (tab, busy) => {
    const enabled = !busy && !doc.body.classList.contains('in-session') &&
      (!doc.documentElement.dataset.tablet || tab === 'home');
    if (enabled === !!listeners) return;
    doc.body.classList.toggle('lock-home-zoom', enabled);
    if (!enabled) {
      listeners.abort();
      listeners = undefined;
      return;
    }
    listeners = new AbortController();
    for (const type of ['gesturestart', 'gesturechange', 'touchstart', 'touchmove']) {
      doc.addEventListener(type, preventZoom, { passive: false, capture: true, signal: listeners.signal });
    }
  };
}

// The iOS scroll origin can settle after the orientation event and after
// the first layout. Restore it only on home entry or a return to portrait.
// Any new interaction cancels the follow-up, including ordinary scrolling.
export function homeViewport(frame, onHome) {
  const portrait = frame.matchMedia('(orientation: portrait)');
  let tick, timer;
  function cancel() {
    frame.cancelAnimationFrame(tick);
    frame.clearTimeout(timer);
  }
  function visible() {
    const doc = frame.document;
    return onHome() && !doc.hidden && !doc.querySelector('dialog[open]') &&
      !doc.activeElement?.matches('input,textarea,[contenteditable]') &&
      (frame.visualViewport?.scale ?? 1) === 1;
  }
  function align() {
    if (visible()) frame.scrollTo(0, 0);
  }
  function restore() {
    cancel();
    if (!visible()) return;
    align();
    tick = frame.requestAnimationFrame(align);
    timer = frame.setTimeout(align, 350);
  }
  portrait.addEventListener('change', () => portrait.matches ? restore() : cancel());
  for (const event of ['pointerdown', 'wheel', 'keydown', 'pagehide']) {
    frame.addEventListener(event, cancel, { passive: true, capture: true });
  }
  return restore;
}

export function filterDevices(ids, aliases, query) {
  const normalize = value => value.normalize('NFKC').toLowerCase().replace(/\s/g, '');
  const needle = normalize(query);
  return ids.filter(id => id.includes(needle) || normalize(aliases.get(id) || '').includes(needle));
}

export function feedback() {
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) navigator.vibrate?.(8);
}

// A short tap stays a native click. A long press lifts the lens and previews
// fractional positions without navigating until the finger is released.
export function homeTabs(nav, select) {
  const frame = nav.ownerDocument.defaultView;
  const tabs = [...nav.querySelectorAll('[data-tab]')];
  let press;
  let skipClick = false;
  function reset() {
    frame.clearTimeout(press.timer);
    press = null;
    nav.classList.remove('holding');
    nav.style.removeProperty('--scrub');
  }
  function cancel() {
    if (!press) return;
    skipClick = true;
    reset();
  }
  for (const [index, tab] of tabs.entries()) {
    tab.addEventListener('click', e => {
      // Pointer capture can generate a click on the starting button after a drag.
      if (!skipClick || !e.detail) select(tab.dataset.tab);
    });
    tab.addEventListener('pointerdown', e => {
      if (!e.isPrimary || e.button !== 0 || press) return;
      skipClick = false;
      // tablet.css uses a flex row with ordinary buttons.
      if (nav.inert || frame.getComputedStyle(nav).display !== 'grid') return;
      tab.setPointerCapture(e.pointerId);
      press = { id: e.pointerId, x: e.clientX, y: e.clientY, index, width: tab.offsetWidth, held: false };
      press.timer = frame.setTimeout(() => {
        press.held = true;
        skipClick = true;
        nav.style.setProperty('--scrub', String(index));
        nav.classList.add('holding');
      }, 240);
    });
  }
  function position(x) {
    const offset = (x - press.x) / press.width;
    return Math.max(0, Math.min(tabs.length - 1, press.index + offset));
  }
  nav.addEventListener('pointermove', e => {
    if (press?.id !== e.pointerId) return;
    if (!press.held) {
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) cancel();
      return;
    }
    nav.style.setProperty('--scrub', String(position(e.clientX)));
  });
  nav.addEventListener('pointerup', e => {
    if (press?.id !== e.pointerId) return;
    const { held } = press;
    const target = tabs[Math.round(position(e.clientX))];
    reset();
    if (held && !target.hasAttribute('aria-current')) select(target.dataset.tab);
  });
  nav.addEventListener('contextmenu', e => { if (press) e.preventDefault(); });
  for (const type of ['pointercancel', 'lostpointercapture']) {
    nav.addEventListener(type, e => { if (press?.id === e.pointerId) cancel(); });
  }
  for (const type of ['blur', 'pagehide', 'resize']) frame.addEventListener(type, cancel);
  return cancel;
}

// Only horizontal swipes own the pointer. Native scrolling wins on vertical motion.
export function swipeRows(container) {
  let shown;
  let drag;
  let ignore;
  function reset() {
    if (shown) {
      shown.classList.remove('revealed');
      shown.lastElementChild.inert = true;
      shown = null;
    }
    if (drag) {
      drag.row.style.removeProperty('--reveal');
      drag.row.classList.remove('swiping');
      drag = null;
    }
  }
  document.addEventListener('pointerdown', e => {
    if (shown && !shown.contains(e.target)) reset();
    ignore = null;
  }, true);
  container.addEventListener('pointerdown', e => {
    const item = e.target.closest('.app-device');
    if (!item || !e.isPrimary || e.button !== 0) return;
    const row = item.parentElement;
    const width = row.lastElementChild.offsetWidth;
    drag = { row, item, width, x: e.clientX, y: e.clientY, id: e.pointerId, moved: false };
  });
  container.addEventListener('pointermove', e => {
    if (drag?.id !== e.pointerId) return;
    const { row, item, width } = drag;
    const dx = e.clientX - drag.x;
    if (!drag.moved) {
      if (Math.abs(dx) < 9) return;
      if (Math.abs(dx) < Math.abs(e.clientY - drag.y) || (dx > 0 && row !== shown)) {
        drag = null;
        return;
      }
      drag.moved = true;
      ignore = row;
      item.setPointerCapture(e.pointerId);
      row.classList.add('swiping');
    }
    drag.amount = Math.max(0, Math.min(width, (row === shown ? width : 0) - dx));
    row.style.setProperty('--reveal', drag.amount + 'px');
  });
  container.addEventListener('pointerup', e => {
    if (drag?.id !== e.pointerId) return;
    const { row, width, amount, moved } = drag;
    if (!moved) { drag = null; return; }
    reset();
    if (amount > width * .35) {
      shown = row;
      row.classList.add('revealed');
      row.lastElementChild.inert = false;
      feedback();
    }
  });
  container.addEventListener('pointercancel', reset);
  container.addEventListener('click', e => {
    if (ignore?.contains(e.target) || (shown && e.target.closest('.app-device'))) {
      e.preventDefault();
      e.stopPropagation();
      if (!ignore) reset();
      ignore = null;
    }
  }, true);
  return reset;
}

export function connectingView() {
  const view = document.createElement('dialog');
  view.className = 'app-progress';
  view.setAttribute('aria-labelledby', 'progress-heading');
  view.innerHTML = `<div><div class="app-pulse"><img width="54" height="54" alt="" src="./touch.png"></div>
    <h2 id="progress-heading"></h2><strong dir="ltr"></strong><p role="status"></p>
    <button class="btn btn-soft" type="button"></button></div>`;
  document.body.append(view);
  const cancel = () => document.getElementById('end').click();
  view.querySelector('button').onclick = cancel;
  view.oncancel = event => { event.preventDefault(); cancel(); };
  return (visible, lang, t, id) => {
    if (!visible) {
      if (view.open) view.close();
      return;
    }
    const status = document.getElementById('status').textContent;
    const waiting = status === t('statusWaiting');
    view.classList.toggle('approval', waiting);
    view.querySelector('h2').textContent = mobileWord(lang, waiting ? 'confirmation' : 'checking');
    view.querySelector('strong').textContent = id;
    view.querySelector('p').textContent = waiting ? mobileWord(lang, 'approveHint') : status;
    view.querySelector('button').textContent = t('cancelRequest');
    if (!view.open) view.showModal();
  };
}
