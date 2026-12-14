// Only phones use the compact sheet. Reparent the original controls so the
// session remains the single owner of permissions, state and command handlers.
const words = {
  'zh-cn': {
    zoom: '屏幕', kit: '实用工具', power: '系统操作', more: '更多设置',
    utilities: '文件 · 截屏 · 小窗', system: '任务管理 · 电源', macSystem: '强制退出 · 电源',
    safety: '锁屏 · 防窥', preferences: '网络 · 操作偏好',
    mini: '小窗模式', resume: '返回远控', drag: '拖动小窗，轻点返回远控',
  },
  ja: {
    zoom: '画面', kit: 'ツール', power: 'システム', more: 'その他',
    utilities: 'ファイル・小窓', system: 'タスク・電源', macSystem: '強制終了・電源',
    safety: 'ロック・保護', preferences: '通信・操作設定',
    mini: 'アプリ内小窓', resume: '操作に戻る', drag: 'ドラッグで移動、タップで操作に戻る',
  },
  en: {
    zoom: 'Screen', kit: 'Utilities', power: 'System', more: 'More',
    utilities: 'Files · Mini view', system: 'Tasks · Power', macSystem: 'Force quit · Power',
    safety: 'Lock · Privacy', preferences: 'Network · Input',
    mini: 'Mini view', resume: 'Return to session', drag: 'Drag to move. Tap to return to the session.',
  },
};

const glyphs = {
  display: 'M8 3H3v5M21 8V3h-5M3 16v5h5M16 21h5v-5M7 8h10v8H7z',
  kit: 'M3 7h18v12q0 2-2 2H5q-2 0-2-2zM8 7V5q0-2 2-2h4q2 0 2 2v2M3 12h18M8 11v3M16 11v3',
  more: 'M3 12a9 9 0 1 1 18 0 9 9 0 1 1-18 0M8 12h.1m4 0h.1m4 0h.1',
  touch: 'M8 12V5a2 2 0 0 1 4 0v7-4a1.8 1.8 0 0 1 3.6 0v4-2a1.7 1.7 0 0 1 3.4 .1V13a1.5 1.5 0 0 1 3 0v2c0 5-3 7-6 7h-4q-2 0-3.5-2L3 13q-1.2-1.7.2-2.7 1.1-.8 2.3.3L8 13Z',
  pad: 'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2zM3 14h18m-9 0v5',
  pip: 'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2zM12 11h7v5h-7z',
};

function phoneIcon(name) {
  return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${glyphs[name]}"/></svg>`;
}

function button(id, label) {
  const b = document.createElement('button');
  b.type = 'button';
  b.id = id;
  b.textContent = label;
  return b;
}

export function mountPhoneTools({
  run, lang, text, peer, icon, dialog, content, menu, details, move, on, panel, dismiss, permissions,
}) {
  const get = id => document.getElementById(id);
  const labels = words[lang] || words.en;
  const header = dialog.querySelector('.phone-head');
  dialog.classList.add('compact-tools');
  header.insertBefore(details, get('phone-dismiss'));
  get('fit-btn').textContent = labels.zoom;
  get('fit-btn').style.setProperty('--phone-icon', `url("data:image/svg+xml,${encodeURIComponent(phoneIcon('display'))}")`);
  dialog.querySelector('[data-pad="false"]').insertAdjacentHTML('afterbegin', phoneIcon('touch'));
  dialog.querySelector('[data-pad="true"]').insertAdjacentHTML('afterbegin', phoneIcon('pad'));
  get('view-btn').insertAdjacentHTML('afterbegin', icon('view'));
  const groups = document.createElement('div');
  groups.className = 'tool-groups';
  menu.after(groups);
  function group(node, glyph, label, hint) {
    node.className = 'tool-group';
    node.innerHTML = glyph + '<span></span>' + icon('next');
    const name = node.querySelector('span');
    name.textContent = label;
    const small = document.createElement('small');
    small.textContent = hint;
    name.append(small);
    groups.append(node);
  }
  const kitButton = button('kit-btn', labels.kit);
  const moreButton = button('more-btn', labels.more);
  on(kitButton, 'click', () => panel('kit'));
  on(moreButton, 'click', () => panel('more'));
  group(kitButton, phoneIcon('kit'), labels.kit, labels.utilities);
  group(get('power-btn'), icon('power'), labels.power, run.mac ? labels.macSystem : run.windows ? labels.system : text.power);
  group(get('security-btn'), icon('security'), text.security, labels.safety);
  group(moreButton, phoneIcon('more'), labels.more, labels.preferences);

  function rows(name) {
    const box = document.createElement('div');
    box.className = 'phone-options tool-rows';
    box.hidden = true;
    box.dataset.rows = name;
    content.insertBefore(box, content.querySelector('.phone-options:not(.tool-rows)'));
    return box;
  }
  const kit = rows('kit');
  const miniButton = button('mini-btn', labels.mini);
  miniButton.insertAdjacentHTML('afterbegin', phoneIcon('pip'));
  move(get('files-btn'), kit);
  move(get('shot-btn'), kit);
  kit.append(miniButton);
  move(get('clip-btn'), kit);
  const manager = get('manager-btn') || get('forceQuit-btn');
  const system = rows('power');
  if (manager) move(manager, system);
  const display = rows('zoom');
  const resolution = document.createElement('p');
  display.append(resolution);
  move(get('display-select'), display);
  move(get('fs-btn'), display);
  const mini = miniView({ run, peer, text, labels, icon, on, permissions, dismiss, miniButton });
  return {
    labels,
    show(view) {
      details.hidden = view !== 'tools';
      kit.hidden = view !== 'kit';
      system.hidden = view !== 'power' || !manager;
      display.hidden = view !== 'zoom';
      if (view === 'zoom') {
        const { width, height } = run.geometry;
        resolution.textContent = width && height ? text.zoom + ' · ' + width + ' × ' + height : text.zoom;
      }
    },
    status(rtt, route, video) {
      details.textContent = rtt ? rtt + ' ms' : route;
      mini.status(route, video);
    },
    exitMini: mini.exit,
  };
}

// Keep the same decoder and canvas. A modal makes the original input surface
// inert, and viewOnly also gates hardware input and queued remote commands.
function miniView({ run, peer, text, labels, icon, on, permissions, dismiss, miniButton }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'phone-mini';
  dialog.setAttribute('aria-label', labels.mini);
  dialog.innerHTML = '<div class="mini-info"><small></small><h2></h2><p></p><div></div></div><div class="mini-bounds"></div>';
  const info = dialog.querySelector('.mini-info');
  info.querySelector('small').textContent = labels.mini + ' · ' + text.view;
  info.querySelector('h2').textContent = peer;
  const hint = document.createElement('p');
  hint.textContent = labels.drag;
  info.append(hint);
  const stats = info.querySelector('p');
  const resume = button('mini-resume', labels.resume);
  const end = button('mini-end', text.end);
  info.querySelector('div').append(resume, end);
  const bounds = dialog.querySelector('.mini-bounds');
  const tile = button('mini-window', '');
  tile.setAttribute('aria-label', labels.drag);
  tile.innerHTML = icon('fs') + '<span></span>';
  tile.querySelector('span').textContent = text.view;
  bounds.append(tile);
  miniButton.closest('.phone-controls').append(dialog);

  const { canvas } = run;
  let start, moved, previous;
  function exit(dispose = false) {
    if (!dialog.open) return;
    start = null;
    document.getElementById('screen').append(canvas);
    canvas.inert = false;
    dialog.close();
    run.viewOnly = previous;
    if (!dispose) {
      permissions();
      canvas.focus({ preventScroll: true });
    }
  }
  on(miniButton, 'click', () => {
    if (run.offline || run.session.isClosed) return;
    dismiss(false);
    previous = run.viewOnly;
    run.viewOnly = true;
    permissions();
    canvas.inert = true;
    tile.prepend(canvas);
    tile.removeAttribute('style');
    dialog.showModal();
  });
  on(resume, 'click', () => exit());
  on(end, 'click', () => { exit(); document.getElementById('end').click(); });
  on(dialog, 'cancel', event => { event.preventDefault(); exit(); });
  on(tile, 'pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    moved = false;
    start = { id: e.pointerId, x: e.clientX, y: e.clientY, left: tile.offsetLeft, top: tile.offsetTop };
    tile.setPointerCapture(e.pointerId);
  });
  on(tile, 'pointermove', e => {
    if (start?.id !== e.pointerId) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (!moved && Math.hypot(dx, dy) < 6) return;
    moved = true;
    tile.style.right = tile.style.bottom = 'auto';
    tile.style.left = Math.max(0, Math.min(bounds.clientWidth - tile.offsetWidth, start.left + dx)) + 'px';
    tile.style.top = Math.max(0, Math.min(bounds.clientHeight - tile.offsetHeight, start.top + dy)) + 'px';
  });
  on(tile, 'lostpointercapture', e => { if (start?.id === e.pointerId) start = null; });
  on(tile, 'click', e => { if (!moved || !e.detail) exit(); });
  on(window, 'resize', () => {
    if (!dialog.open) return;
    start = null;
    tile.removeAttribute('style');
  });
  return { exit, status(route, video) { stats.textContent = [route, video].filter(Boolean).join(' · '); } };
}
