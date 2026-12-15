import { desktopBar, fitDesktopMenu } from './session-bars.mjs';
import { sessionText, icon } from './session-ui.mjs';
import { mountSessionQuality } from './session-quality.mjs';
import { mountSessionActions } from './session-actions.mjs';
import { shortcutList } from './handset-keys.mjs';
import { canControl } from './handset-power.mjs';

const get = id => document.getElementById(id);

function element(tag, cls, label) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (label) node.textContent = label;
  return node;
}

function button(cls, label, glyph) {
  const node = element('button', cls, label);
  node.type = 'button';
  if (glyph) node.insertAdjacentHTML('afterbegin', icon(glyph));
  return node;
}

// Menus live outside the canvas. The browser handles their keyboard and
// pointer events. Remote input resumes when focus returns to the canvas.
export function mountDesktopSession(run, { lang, t, setDrawer, openFiles, toast, send, applyQuality, setColor }) {
  const stage = get('session-stage');
  const screen = get('screen');
  const drawerClose = get('drawer-close');
  const originalClose = drawerClose.textContent;
  drawerClose.innerHTML = icon('close');
  const bar = stage.querySelector('.session-bar');
  const peer = bar.querySelector('.session-left');
  const text = sessionText(lang);
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const on = (node, type, fn) => node.addEventListener(type, fn, { signal });
  const restore = [() => { drawerClose.textContent = originalClose; }];
  const panels = new Map();
  const focusScreen = () => run.canvas.focus({ preventScroll: true });
  stage.classList.add('desktop-session');

  // Keep the minimal menus available for touch clients without PWA styles.
  function prepare(kind) {
    const menu = get(kind + '-menu');
    const original = [...menu.childNodes];
    menu.replaceChildren();
    restore.push(() => menu.replaceChildren(...original));
    return menu;
  }
  function anchor(kind, trigger) {
    const wrapper = element('div', 'menu-anchor');
    const menu = element('div', 'tb-popover');
    menu.hidden = true;
    menu.id = kind + '-menu';
    trigger.before(wrapper);
    wrapper.append(trigger, menu);
    restore.push(() => wrapper.replaceWith(trigger));
    return menu;
  }
  const tools = button('tb-btn', text.dockNames.tools);
  tools.id = 'tools-btn';
  get('fs-btn').before(tools);
  restore.push(() => tools.remove());
  const sessionInfo = button('peer-info');
  sessionInfo.setAttribute('aria-label', text.network);
  sessionInfo.append(...peer.childNodes);
  peer.append(sessionInfo);
  restore.push(() => sessionInfo.replaceWith(...sessionInfo.childNodes));
  const qualityMenu = prepare('quality');
  const zoomMenu = anchor('fit', get('fit-btn'));
  const toolsMenu = anchor('tools', tools);
  const keysMenu = get('keys-menu');

  let active, previous, actions;
  const quality = mountSessionQuality({
    run, lang, t, icon, content: qualityMenu, on, signal, toast, apply: applyQuality,
    setColor, network: () => panel('network', 'quality'),
  });
  const grid = element('div', 'desktop-tiles');
  const modes = element('div', 'desktop-modes');
  const paste = button('tool-tile', text.paste, 'paste');
  const details = button('tool-tile', text.network, 'bars');
  toolsMenu.append(grid, modes);
  const title = element('strong');
  const back = button('menu-icon', '', 'back');
  back.setAttribute('aria-label', text.back);
  on(back, 'click', () => panel(previous));
  const titles = { tools: text.tools, network: text.network, power: text.power, security: text.security };
  for (const [kind, menu, label] of [
    ['quality', qualityMenu, t('tbQuality')], ['fit', zoomMenu, text.zoom],
    ['tools', toolsMenu, text.tools], ['keys', keysMenu, t('tbKeys')],
  ]) {
    const trigger = get(kind + '-btn');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-controls', menu.id);
    const head = element('div', 'desktop-head');
    const close = button('menu-icon', '', 'close');
    close.setAttribute('aria-label', text.close);
    on(close, 'click', () => dismiss());
    if (kind === 'tools') head.append(back, title);
    else head.append(element('strong', '', label));
    head.append(close);
    menu.prepend(head);
    menu.setAttribute('role', 'group');
    menu.setAttribute('aria-label', label);
    on(menu, 'click', e => e.stopPropagation());
    panels.set(kind, { trigger, menu });
    restore.push(() => {
      head.remove();
      trigger.removeAttribute('aria-controls');
      trigger.removeAttribute('aria-expanded');
    });
  }
  function closeMenus() {
    for (const { menu, trigger } of panels.values()) {
      menu.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
    }
    actions?.show(null);
    quality.show(false);
    active = null;
  }
  function dismiss() {
    closeMenus();
    setDrawer(null);
    focusScreen();
  }
  function panel(view, parent = 'tools') {
    closeMenus();
    if (view === 'clip') {
      if (get('clip-pane').hidden) setDrawer('clip');
      return;
    }
    setDrawer(null);
    active = panels.get(view) || panels.get('tools');
    previous = parent;
    const { trigger, menu } = active;
    menu.hidden = false;
    menu.scrollTop = 0;
    trigger.setAttribute('aria-expanded', 'true');
    if (view === 'quality') quality.show(true);
    if (menu === toolsMenu) {
      title.textContent = titles[view];
      menu.setAttribute('aria-label', title.textContent);
      back.hidden = view === 'tools';
      modes.hidden = grid.hidden = view !== 'tools';
      actions.show(view);
    }
    fitDesktopMenu(menu);
    menu.tabIndex = -1;
    menu.focus({ preventScroll: true });
  }
  function toggle(view) {
    if (active === panels.get(view)) dismiss();
    else panel(view);
  }
  on(tools, 'click', e => { e.stopPropagation(); toggle('tools'); });
  on(sessionInfo, 'click', e => {
    e.stopPropagation();
    if (active?.menu === toolsMenu && title.textContent === text.network) dismiss();
    else panel('network');
  });
  // The toolbar is stable across display changes. Zoom is relative to
  // the fitted picture, except for the explicit pixel-for-pixel option.
  function resize() {
    const { width, height } = run.geometry;
    if (width && height) screen.style.setProperty('--display-ratio', String(width / height));
  }
  resize();
  const fit = get('fit-btn');
  fit.textContent = text.zoom;
  const zoomChoices = [['fit', t('tbFit')], ['original', t('tbOriginal')], [1.5, '1.5×'], [2, '2×'], [3, '3×']];
  for (const [value, label] of zoomChoices) {
    const item = button('tb-menu-item', label);
    item.setAttribute('aria-pressed', String(value === 'fit'));
    on(item, 'click', () => {
      screen.classList.toggle('scale-original', value === 'original');
      screen.classList.toggle('desktop-zoom', typeof value === 'number');
      screen.style.setProperty('--magnification', String(value));
      fit.classList.toggle('active', value !== 'fit');
      fit.textContent = value === 'fit' ? text.zoom : value === 'original' ? '1:1' : label;
      for (const choice of zoomMenu.querySelectorAll('.tb-menu-item'))
        choice.setAttribute('aria-pressed', String(choice === item));
      screen.scrollLeft = (screen.scrollWidth - screen.clientWidth) / 2;
      screen.scrollTop = (screen.scrollHeight - screen.clientHeight) / 2;
      dismiss();
    });
    zoomMenu.append(item);
  }
  const shortcuts = element('div', 'desktop-shortcuts');
  const legacyKeys = keysMenu.querySelectorAll('[data-key-action]');
  for (const old of legacyKeys) old.hidden = true;
  keysMenu.querySelector('.tb-popover-title').after(shortcuts);
  for (const { label, chord, keys } of shortcutList(lang, run.mac, run.windows)) {
    const item = button('shortcut', label);
    if (chord) item.append(element('small', '', chord));
    on(item, 'click', () => {
      if (!canControl(run)) return;
      if (keys[0] === 'cad') run.input.sendCtrlAltDel();
      else run.input.sendKeys(keys);
      toast(t('toastKeySent'));
      dismiss();
    });
    shortcuts.append(item);
  }
  restore.push(() => {
    shortcuts.remove();
    for (const old of legacyKeys) old.hidden = false;
  });

  const desktop = {
    paste, modes,
    tile(name, fn) {
      const files = name === 'files';
      const node = button(files ? 'tb-btn' : 'tool-tile', text[name], files ? '' : name);
      node.id = name + '-btn';
      on(node, 'click', fn);
      if (files) {
        get('shot-btn').before(node);
        restore.push(() => node.remove());
      } else grid.append(node);
      return node;
    },
  };
  if (run.windows || run.mac) {
    desktop.task = desktop.tile('tasks', () => {
      if (!canControl(run)) return;
      run.input.sendKeys(run.mac ? ['ControlLeft', 'ArrowUp'] : ['MetaLeft', 'Tab']);
      dismiss();
    });
  }
  actions = mountSessionActions({
    run, desktop, text, t, content: toolsMenu, restore, on, panel, dismiss,
    openFiles, send, toast, signal, details, icon,
  });
  grid.prepend(paste, details);
  const view = get('view-btn');
  view.insertAdjacentHTML('afterbegin', icon('view'));
  const fs = get('fs-btn');
  fs.hidden = !document.fullscreenEnabled || !stage.requestFullscreen;
  const buttons = bar.querySelectorAll('.tb-btn');
  function syncButtons() {
    for (const trigger of buttons) {
      const key = trigger.id.split('-')[0];
      const glyph = key === 'audio' && run.muted ? 'mute' : key;
      trigger.style.setProperty('--glyph', 'url("data:image/svg+xml,' + encodeURIComponent(icon(glyph)) + '")');
      trigger.title = trigger.textContent.trim();
    }
  }
  syncButtons();
  const labels = new MutationObserver(syncButtons);
  for (const el of [get('audio-btn'), fit, fs]) labels.observe(el, { childList: true });
  const toastNode = get('session-toast');
  stage.append(toastNode);
  const disposeBar = desktopBar(stage);
  function permissions() {
    actions.permissions();
    if (active?.menu === keysMenu && !canControl(run)) dismiss();
    if (!actions.clipAllowed()) setDrawer(null);
    stage.classList.toggle('offline', !!run.offline);
  }
  return {
    closeMenus, toggle, resize, permissions, networkOffline: permissions,
    privacyResult: actions.privacyResult, clipAllowed: actions.clipAllowed,
    escape() {
      if (active) {
        const { trigger } = active;
        closeMenus();
        trigger.focus();
      } else if (!get('side-drawer').hidden) {
        setDrawer(null);
        get('clip-btn').focus();
      } else return false;
      return true;
    },
    status(rtt, video, _, metrics) {
      const route = run.offline ? t('statusOffline') : [t(run.route), rtt && rtt + ' ms'].filter(Boolean).join(' · ');
      get('session-stats').textContent = route;
      actions.updateInfo([route, video].filter(Boolean).join(' · '), metrics);
      quality.status();
    },
    dispose() {
      closeMenus();
      labels.disconnect();
      lifetime.abort();
      disposeBar();
      for (const undo of restore.reverse()) undo();
      for (const trigger of buttons) {
        trigger.style.removeProperty('--glyph');
        trigger.removeAttribute('title');
      }
      stage.after(toastNode);
      screen.classList.remove('scale-original', 'desktop-zoom');
      screen.style.removeProperty('--magnification');
      screen.style.removeProperty('--display-ratio');
      fit.classList.remove('active');
      fs.hidden = false;
      stage.classList.remove('desktop-session', 'watching', 'offline');
    },
  };
}
