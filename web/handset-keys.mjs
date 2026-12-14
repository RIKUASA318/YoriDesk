// All layouts emit physical key codes through the existing session input controller.
// Only named actions and key combinations are saved, never text typed into the IME.
const words = {
  'zh-cn': {
    type: '输入法',
    shortcuts: '快捷键',
    pc: '电脑键盘',
    edit: '编辑',
    done: '完成',
    editLabel: '编辑快捷键',
    letters: '字母与数字',
    functions: '功能与方向键',
    lock: '锁定组合键',
    copy: '复制',
    paste: '粘贴',
    selectAll: '全选',
    undo: '撤销',
    cut: '剪切',
    save: '保存',
    find: '查找',
    reload: '刷新',
    desktop: '显示桌面',
    switcher: '切换窗口',
    taskView: '任务视图',
    screenLock: '锁屏',
    start: '开始菜单',
    taskManager: '任务管理器',
    newTab: '新建标签',
    closeTab: '关闭标签',
    redo: '重做',
    forceQuit: '强制退出',
    missionControl: '调度中心',
    add: '添加组合键',
    reset: '恢复默认',
    pin: '移到最前',
    remove: '移除',
    shortcut: '快捷键',
    space: '空格',
  },
  ja: {
    type: '文字入力',
    shortcuts: 'ショートカット',
    pc: 'PC キーボード',
    edit: '編集',
    done: '完了',
    editLabel: '編集する',
    letters: '英数字',
    functions: 'ファンクションキー',
    lock: '修飾キーを固定',
    copy: 'コピー',
    paste: '貼り付け',
    selectAll: 'すべて選択',
    undo: '取り消し',
    cut: '切り取り',
    save: '保存',
    find: '検索',
    reload: '更新',
    desktop: 'デスクトップ',
    switcher: 'ウィンドウ切替',
    taskView: 'タスクビュー',
    screenLock: 'ロック',
    start: 'スタート',
    taskManager: 'タスクマネージャー',
    newTab: '新しいタブ',
    closeTab: 'タブを閉じる',
    redo: 'やり直し',
    forceQuit: '強制終了',
    missionControl: 'Mission Control',
    add: 'キーを追加',
    reset: '初期設定',
    pin: '先頭に移動',
    remove: '削除',
    shortcut: 'キーの組み合わせ',
    space: 'スペース',
  },
  en: {
    type: 'Type',
    shortcuts: 'Shortcuts',
    pc: 'PC keys',
    edit: 'Edit',
    done: 'Done',
    editLabel: 'Edit shortcuts',
    letters: 'Letters and numbers',
    functions: 'Function and arrow keys',
    lock: 'Lock modifiers',
    copy: 'Copy',
    paste: 'Paste',
    selectAll: 'Select all',
    undo: 'Undo',
    cut: 'Cut',
    save: 'Save',
    find: 'Find',
    reload: 'Refresh',
    desktop: 'Desktop',
    switcher: 'Switch apps',
    taskView: 'Task view',
    screenLock: 'Lock',
    start: 'Start',
    taskManager: 'Task manager',
    newTab: 'New tab',
    closeTab: 'Close tab',
    redo: 'Redo',
    forceQuit: 'Force quit',
    missionControl: 'Mission Control',
    add: 'Add shortcut',
    reset: 'Reset',
    pin: 'Move to top',
    remove: 'Remove',
    shortcut: 'Key combination',
    space: 'Space',
  },
};
const modifiers = ['ControlLeft', 'ShiftLeft', 'AltLeft', 'MetaLeft'];
const codes = {
  Escape: 'Esc',
  Tab: 'Tab',
  Backspace: '⌫',
  Enter: '↵',
  Space: 'Space',
  Delete: 'Del',
  Insert: 'Ins',
  ArrowLeft: '←',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowRight: '→',
  PageUp: 'PgUp',
  PageDown: 'PgDn',
  Home: 'Home',
  End: 'End',
  CapsLock: 'Caps',
  PrintScreen: 'PrtSc',
  ScrollLock: 'ScrLk',
  Pause: 'Pause',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backquote: '`',
};
const letters = (s) => Array.from(s, (ch) => (/\d/.test(ch) ? 'Digit' : 'Key') + ch);
const rows = [
  [
    letters('1234567890'),
    letters('QWERTYUIOP'),
    [...letters('ASDFGHJKL'), 'Backspace'],
    [...letters('ZXCVBNM'), 'Comma', 'Period', 'Enter'],
    ['symbols', 'Tab', 'Space', 'ArrowLeft', 'ArrowRight'],
  ],
  [
    ['Escape', 'Tab', 'Backquote', 'PrintScreen', 'ScrollLock', 'Pause'],
    ['F1', 'F2', 'F3', 'Insert', 'Home', 'PageUp'],
    ['F4', 'F5', 'F6', 'Delete', 'End', 'PageDown'],
    ['F7', 'F8', 'F9', 'CapsLock', 'ArrowUp', 'Backspace'],
    ['F10', 'F11', 'F12', 'ArrowLeft', 'ArrowDown', 'ArrowRight'],
  ],
];
const symbols = [
  'Minus',
  'Equal',
  'BracketLeft',
  'BracketRight',
  'Backslash',
  'Semicolon',
  'Quote',
  'Comma',
  'Period',
  'Slash',
];
const available = new Set([...rows.flat(2), ...symbols].filter((k) => k !== 'symbols'));
const repeating = new Set(['ArrowUp', 'ArrowLeft', 'ArrowRight', 'ArrowDown', 'Backspace', 'Delete', 'Space']);
export function keyCatalog(mac, windows) {
  const meta = mac ? 'MetaLeft' : 'ControlLeft';
  const common = {
    copy: 'C',
    paste: 'V',
    selectAll: 'A',
    undo: 'Z',
    cut: 'X',
    save: 'S',
    find: 'F',
    reload: 'R',
  };
  const entries = Object.entries(common).map(([name, k]) => [name, meta, 'Key' + k]);
  entries.push(
    ['switcher', mac ? 'MetaLeft' : 'AltLeft', 'Tab'],
    ['newTab', meta, 'KeyT'],
    ['closeTab', meta, 'KeyW'],
    ['redo', meta, 'ShiftLeft', 'KeyZ'],
  );
  if (mac)
    entries.push(
      ['missionControl', 'ControlLeft', 'ArrowUp'],
      ['forceQuit', 'MetaLeft', 'AltLeft', 'Escape'],
      ['screenLock', 'ControlLeft', 'MetaLeft', 'KeyQ'],
    );
  if (windows)
    entries.push(
      ['desktop', 'MetaLeft', 'KeyD'],
      ['taskView', 'MetaLeft', 'Tab'],
      ['start', 'MetaLeft'],
      ['screenLock', 'MetaLeft', 'KeyL'],
      ['taskManager', 'ControlLeft', 'ShiftLeft', 'Escape'],
      ['Ctrl + Alt + Del', 'cad'],
    );
  return entries;
}
export function validChord(list) {
  return (
    Array.isArray(list) &&
    list.length >= 2 &&
    list.length <= 5 &&
    available.has(list.at(-1)) &&
    new Set(list).size === list.length &&
    list.slice(0, -1).every((code) => modifiers.includes(code))
  );
}
function make(tag, cls, label = '') {
  const el = document.createElement(tag);
  el.className = cls;
  el.textContent = label;
  if (tag === 'button') el.type = 'button';
  return el;
}
function keyFormatter(mac, win) {
  const names = {
    ...codes,
    ControlLeft: 'Ctrl',
    ShiftLeft: 'Shift',
    AltLeft: mac ? 'Opt' : 'Alt',
    MetaLeft: mac ? '⌘' : win ? 'Win' : 'Super',
  };
  return (k) => names[k] || k.replace(/^(Key|Digit)/, '');
}

export function shortcutList(lang, mac, windows) {
  const labels = words[lang] || words.en;
  const keyName = keyFormatter(mac, windows);
  return keyCatalog(mac, windows).map(([name, ...keys]) => ({
    label: labels[name] || name,
    chord: keys[0] === 'cad' ? '' : keys.map(keyName).join(' + '),
    keys,
  }));
}

export function keyboardDeck(form, run, lang, signal, onLayout) {
  const w = words[lang] || words.en;
  const mac = run.mac,
    win = run.windows;
  const storageKey = 'yoridesk-mobile-chords-v1-' + (mac ? 'mac' : win ? 'win' : 'other');
  const catalog = keyCatalog(mac, win);
  const defaults = catalog.map(([, ...keys]) => keys);
  const saved = new Map(catalog.map(([name, ...keys]) => [keys.join('+'), name]));
  let items = defaults.slice();
  try {
    const data = JSON.parse(localStorage.getItem(storageKey));
    if (
      Array.isArray(data) &&
      data.length <= 32 &&
      data.every(
        (keys) =>
          validChord(keys) ||
          defaults.some((d) => d.length === 1 && Array.isArray(keys) && keys.length === 1 && keys[0] === d[0]),
      )
    )
      items = data;
  } catch {}
  const keyName = keyFormatter(mac, win);
  const on = (el, event, fn) => el.addEventListener(event, fn, { signal });
  const button = (label, fn, cls = '') => {
    const btn = make('button', cls, label);
    btn.onclick = fn;
    return btn;
  };
  const top = make('div', 'deck-top');
  const close = form.querySelector('#phone-close');
  const field = form.querySelector('input');
  const tabs = [w.type, w.shortcuts, w.pc].map((name, i) => button(name, () => select(i)));
  top.append(...tabs, close);
  form.prepend(top);
  const panel = make('div', 'deck-panel');
  form.append(panel);
  const held = new Set();
  let repeated;
  let locked = false,
    alternate = false,
    page = 0,
    tab = 0,
    editing = false,
    recording = false,
    repeat,
    swipe;
  function store() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(items));
    } catch {}
  }
  function stop() {
    clearTimeout(repeat);
  }
  function clear() {
    stop();
    repeated = null;
    held.clear();
    locked = false;
    swipe = null;
    for (const b of form.querySelectorAll('.deck-mods [aria-pressed]')) b.setAttribute('aria-pressed', 'false');
    if (recording) for (const key of panel.querySelectorAll('[data-key]')) key.disabled = true;
  }
  function emit(keys) {
    if (run.offline || run.viewOnly || run.keyboardDenied || signal.aborted || document.hidden) return;
    if (keys[0] === 'cad') run.input.sendCtrlAltDel();
    else run.input.sendKeys(keys);
  }
  function select(index) {
    clear();
    tab = index;
    editing = recording = alternate = false;
    form.dataset.tab = String(index);
    tabs.forEach((btn, i) => btn.setAttribute('aria-pressed', String(i === index)));
    panel.replaceChildren();
    panel.hidden = !index;
    if (index === 0) field.focus({ preventScroll: true });
    else {
      field.blur();
      if (index === 1) shortcuts();
      else layout();
    }
    onLayout();
  }
  function shortcuts() {
    const list = make('div', 'deck-list');
    const strip = make('div', 'deck-strip');
    const edit = button(editing ? w.done : w.edit, () => {
      editing = !editing;
      shortcuts();
    });
    edit.setAttribute('aria-label', editing ? w.done : w.editLabel);
    if (editing) {
      const add = button('+ ' + w.add, () => {
        select(2);
        recording = true;
        layout();
      });
      add.disabled = items.length >= 32;
      strip.append(
        add,
        button(w.reset, () => {
          items = defaults.slice();
          store();
          shortcuts();
        }),
      );
    }
    if (!editing) strip.append(make('small', '', mac ? 'macOS' : win ? 'Windows' : w.shortcut));
    strip.append(edit);
    items.forEach((keys, i) => {
      const label = saved.get(keys.join('+'));
      const shortcut = keys[0] === 'cad' ? label : keys.map(keyName).join(' + ');
      const tile = button(
        '',
        () => {
          if (!editing) return emit(keys);
          items.unshift(...items.splice(i, 1));
          store();
          shortcuts();
        },
        'deck-tile',
      );
      tile.append(make('strong', '', w[label] || shortcut));
      if (w[label]) tile.append(make('small', '', shortcut));
      if (editing) {
        const wrap = make('div', 'deck-edit');
        tile.setAttribute('aria-label', w.pin + ' ' + shortcut);
        tile.prepend(make('span', '', '↑'));
        const remove = button('−', () => {
          items.splice(i, 1);
          if (!items.length) editing = true;
          store();
          shortcuts();
        });
        remove.setAttribute('aria-label', w.remove + ' ' + shortcut);
        wrap.append(tile, remove);
        list.append(wrap);
      } else list.append(tile);
    });
    panel.replaceChildren(strip, list);
  }
  function press(key) {
    const keys = [...held, key];
    if (recording) {
      if (!validChord(keys)) return;
      items = [keys, ...items.filter((k) => k.join('+') !== keys.join('+'))];
      store();
      select(1);
      return;
    }
    emit(keys);
    if (!locked) clear();
  }
  function layout() {
    stop();
    const header = make('div', 'deck-mods');
    const change = button(page ? 'ABC' : 'F1–12', () => {
      page = 1 - page;
      layout();
    });
    change.setAttribute('aria-label', page ? w.letters : w.functions);
    header.append(change);
    for (const code of modifiers) {
      const key = button(keyName(code), () => {
        if (held.has(code)) held.delete(code);
        else held.add(code);
        key.setAttribute('aria-pressed', String(held.has(code)));
        for (const b of panel.querySelectorAll('[data-key]')) {
          if (recording) b.disabled = !held.size;
        }
      });
      key.setAttribute('aria-pressed', String(held.has(code)));
      header.append(key);
    }
    if (recording) header.append(button('×', () => select(1)));
    else {
      const lock = button('', () => {
        locked = !locked;
        lock.setAttribute('aria-pressed', String(locked));
      });
      lock.innerHTML =
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/></svg>';
      lock.setAttribute('aria-label', w.lock);
      lock.title = w.lock;
      lock.setAttribute('aria-pressed', String(locked));
      header.append(lock);
    }
    panel.replaceChildren(header);
    if (recording) panel.prepend(make('div', 'deck-record', w.add + ' · Ctrl + …'));
    rows[page].forEach((row, r) => {
      const line = make('div', 'deck-line');
      for (const code of alternate && !page && !r ? symbols : row) {
        if (code === 'symbols') {
          line.append(
            button(alternate ? '123' : '#+=', () => {
              alternate = !alternate;
              layout();
            }),
          );
          continue;
        }
        const key = button(code === 'Space' ? w.space : keyName(code), (event) => {
          if (event.detail && repeated === code) {
            repeated = null;
            return;
          }
          press(code);
        });
        key.dataset.key = code;
        key.disabled = recording && !held.size;
        line.append(key);
      }
      panel.append(line);
    });
  }
  on(panel, 'pointerdown', (e) => {
    stop();
    repeated = null;
    if (tab !== 2 || !e.isPrimary) return;
    swipe = { x: e.clientX, y: e.clientY };
    const key = e.target.closest('[data-key]')?.dataset.key;
    if (recording || held.size || !repeating.has(key)) return;
    function tick() {
      if (!swipe || signal.aborted) return;
      repeated = key;
      emit([key]);
      repeat = setTimeout(tick, 85);
    }
    repeat = setTimeout(tick, 420);
  });
  on(panel, 'pointermove', (e) => {
    if (swipe && Math.hypot(e.clientX - swipe.x, e.clientY - swipe.y) > 10) stop();
  });
  on(panel, 'pointerup', (e) => {
    stop();
    if (!swipe) return;
    const dx = e.clientX - swipe.x,
      dy = e.clientY - swipe.y;
    swipe = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      page = dx < 0 ? 1 : 0;
      layout();
    }
  });
  on(panel, 'pointercancel', () => {
    swipe = null;
    stop();
  });
  on(window, 'pointerup', stop);
  on(window, 'pointercancel', clear);
  on(window, 'blur', clear);
  on(document, 'visibilitychange', clear);
  on(signal, 'abort', clear);
  return {
    open: () => select(0),
    close() {
      clear();
      panel.replaceChildren();
    },
    select,
  };
}
