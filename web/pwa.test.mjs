import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { runInNewContext } from 'node:vm';
import { cutoutOnRight, sessionViewport } from './mobile-session.mjs';

const route = readFileSync(new URL('pwa/route.js', import.meta.url), 'utf8');
const base = 'https://rikuasa318.github.io/YoriDesk/web-demo/';

test('desktop Web Control has no installer and only mobile ships a PWA', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'yoridesk-pwa-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  cpSync(new URL('pwa/', import.meta.url), join(cwd, 'pwa'), { recursive: true });
  const dist = join(cwd, 'dist');
  mkdirSync(dist);
  copyFileSync(new URL('public-demo.html', import.meta.url), join(dist, 'index.html'));
  execFileSync(process.execPath, ['pwa/build.mjs'], { cwd });
  const desktop = join(dist, 'desktop');
  assert.deepEqual(readdirSync(desktop), ['index.html']);
  const web = readFileSync(join(desktop, 'index.html'), 'utf8');
  assert.match(web, /data-app="desktop"/);
  assert.match(web, /src="\.\.\/control\.js\?/);
  assert.doesNotMatch(web, /Setup\.exe|client-download|install-entry/i);
  assert.match(web, /class="brand-link" href="\.\.\/\.\.\/index\.html"/);
  assert.match(web, /class="lang-switcher"/);
  assert.doesNotMatch(web, /rel="manifest"|apple-touch-icon|mobile-web-app|home\.mjs|home\.css|handset\.css|tablet\.css|app-loading|viewport-fit=cover/);

  const dir = join(dist, 'mobile');
  const page = readFileSync(join(dir, 'index.html'), 'utf8');
  const manifest = JSON.parse(readFileSync(join(dir, 'app.webmanifest'), 'utf8'));
  const url = base + 'mobile/';
  for (const path of [manifest.id, manifest.start_url, manifest.scope]) {
    assert.equal(new URL(path, url).href, url);
  }
  assert.match(page, /viewport-fit=cover/);
  assert.match(page, /name="apple-mobile-web-app-status-bar-style" content="default"/);
  const boot = Array.from(page.matchAll(/<script data-boot>([\s\S]*?)<\/script>/g), m => m[1])
    .find(script => script.includes('yoridesk-mobile-theme'));
  for (const [look, tablet, expected] of [
    ['dark', false, 'black-translucent'], ['light', false, 'default'], ['dark', true, 'default'],
  ]) {
    const iosBar = { content: 'default' };
    runInNewContext(boot, {
      document: {
        documentElement: { dataset: tablet ? { tablet: 'true' } : {} },
        querySelector: selector => selector.includes('status-bar-style') ? iosBar : {},
      },
      localStorage: { getItem: () => look },
    });
    assert.equal(iosBar.content, expected);
  }
  assert.match(page, /data-home href="\.\/home\.mjs\?/);
  assert.match(page, /href="\.\/handset\.css\?/);
  assert.match(page, /data-theme href="\.\/home\.css\?/);
  assert.match(page, /media="\(min-width: 600px\) and \(min-height: 561px\)" href="\.\/tablet\.css\?/);
  assert.ok(page.indexOf('data-theme href=') < page.indexOf('src="../control.js?'),
    'declare the mobile theme before the controller');
  for (const file of ['home.mjs', 'mobile-ui.mjs', 'home.css', 'handset.css', 'tablet.css', 'devices.svg']) {
    assert.deepEqual(readFileSync(join(dir, file)), readFileSync(new URL('pwa/' + file, import.meta.url)));
  }
  assert.equal(manifest.display, 'standalone');
  assert.match(page, /data-app="mobile"/);
  assert.match(page, /href="\.\/app\.webmanifest"/);
  assert.match(page, /src="\.\.\/control\.js\?/);
  assert.doesNotMatch(page, /Setup\.exe/i);
  assert.match(readFileSync(join(dir, 'worker.js'), 'utf8'), /registration\.scope/);
  for (const name of ['touch.png', 'app-192.png', 'maskable.png']) {
    const icon = readFileSync(join(dir, name));
    assert.equal(icon.readUInt32BE(16), icon.readUInt32BE(20));
  }
});

test('device routing handles an iPhone in landscape, iPad, Android and a narrow desktop browser', () => {
  function redirect(app, userAgent, platform, maxTouchPoints, standalone = false) {
    let target;
    const root = { dataset: { app }, hasAttribute: () => true };
    runInNewContext(route, {
      document: { documentElement: root }, navigator: { platform, maxTouchPoints, userAgent, standalone },
      screen: { width: 956, height: 440 }, matchMedia: () => ({ matches: false }),
      URL, location: { href: base + (app ? app + '/' : ''), hash: '#install', replace: dest => { target = dest.href; } },
      history: { replaceState() {} },
    });
    return target;
  }
  assert.equal(redirect(undefined, 'iPhone'), base + 'mobile/#install');
  assert.equal(redirect('desktop', 'Macintosh', 'MacIntel', 5), base + 'mobile/#install');
  assert.equal(redirect('desktop', 'Android'), base + 'mobile/#install');
  assert.equal(redirect('mobile', 'Windows'), base + 'desktop/');
  assert.equal(redirect('desktop', 'Windows'), undefined);
  assert.equal(redirect('mobile', 'Windows', '', 0, true), undefined);
});

test('tablet install copy uses the mobile app even with a desktop browser identity', () => {
  for (const [platform, hint, width, expected] of [
    ['MacIntel', undefined, 834, 'tablet'],
    ['Linux armv8l', 'Android', 800, 'tablet'],
    ['iPhone', undefined, 440, 'mobile'],
    ['Win32', 'Windows', 1024, 'desktop'],
  ]) {
    const label = { dataset: {}, closest: () => link };
    const link = { querySelector: () => null };
    const note = { dataset: {} };
    const root = { dataset: {}, hasAttribute: () => false };
    const context = {
      document: { documentElement: root, querySelector: () => note,
        querySelectorAll: selector => selector.startsWith('a[') ? [link] : [label] },
      navigator: { platform, userAgent: platform === 'iPhone' ? 'iPhone' : 'Desktop',
        maxTouchPoints: 5, userAgentData: { platform: hint } },
      screen: { width, height: 1194 }, matchMedia: () => ({ matches: false }),
      URL, location: { href: base + 'mobile/' },
    };
    runInNewContext(route, context);
    if (expected === 'desktop') {
      assert.equal(link.href, 'web-demo/desktop/');
      assert.equal(label.dataset.i18n, undefined);
      continue;
    }
    assert.equal(link.href, 'web-demo/mobile/#install');
    assert.equal(label.dataset.i18n, 'hero.' + expected);
    assert.equal(note.dataset.i18n, 'hero.' + expected + 'Note');
    root.dataset.app = 'mobile';
    root.hasAttribute = () => true;
    runInNewContext(route, context);
    assert.equal(!!root.dataset.tablet, expected === 'tablet');
  }
});

test('legacy desktop install links drop the install fragment without navigating or downloading', () => {
  const location = new URL('desktop/?lang=ja#install', base);
  let result;
  runInNewContext(route, {
    document: { documentElement: { dataset: { app: 'desktop' }, hasAttribute: () => true } },
    navigator: { userAgent: 'Windows' }, matchMedia: () => ({ matches: false }), location,
    history: { replaceState(_, __, path) { result = path; } },
  });
  assert.equal(result, '/YoriDesk/web-demo/desktop/?lang=ja');
});

test('phone search accepts grouped IDs, mixed case and full-width digits', async () => {
  const { filterDevices } = await import('./pwa/mobile-ui.mjs');
  const ids = ['123456789', '1234567890', '888111888'];
  const aliases = new Map([[ids[0], 'My Mac'], [ids[2], '办公室']]);
  assert.deepEqual(filterDevices(ids, aliases, '１２３ ４５６ ７８９０'), [ids[1]]);
  assert.deepEqual(filterDevices(ids, aliases, 'mymAC'), [ids[0]]);
  assert.deepEqual(filterDevices(ids, aliases, '办公室'), [ids[2]]);
  assert.deepEqual(filterDevices(ids, aliases, '77'), []);
  assert.deepEqual(filterDevices(ids, aliases, ''), ids);
});

test('home tabs lift only after a hold, preview continuously and commit only on release', async () => {
  const { homeTabs } = await import('./pwa/mobile-ui.mjs');
  let lift, position;
  const frame = Object.assign(new EventTarget(), {
    getComputedStyle: () => ({ display: 'grid' }),
    setTimeout: fn => { lift = fn; },
    clearTimeout: () => { lift = undefined; },
  });
  const tabs = ['home', 'devices', 'prefs'].map(tab => Object.assign(new EventTarget(), {
    dataset: { tab }, offsetWidth: 92, setPointerCapture() {}, hasAttribute: () => tab === 'home',
  }));
  const nav = Object.assign(new EventTarget(), {
    ownerDocument: { defaultView: frame },
    querySelectorAll: () => tabs,
    classList: { add() {}, remove() {} },
    style: { setProperty: (_, value) => { position = Number(value); }, removeProperty: () => { position = undefined; } },
  });
  const selected = [];
  homeTabs(nav, tab => selected.push(tab));
  function send(el, type, clientX = 0, detail = 1) {
    el.dispatchEvent(Object.assign(new Event(type), { button: 0, isPrimary: true, pointerId: 1, clientX, clientY: 0, detail }));
  }
  send(tabs[0], 'pointerdown');
  send(nav, 'pointerup');
  assert.equal(lift, undefined);
  send(tabs[0], 'click');
  assert.deepEqual(selected, ['home']);
  send(tabs[0], 'pointerdown');
  assert.equal(position, undefined);
  lift();
  for (const [x, expected] of [[-30, 0], [23, .25], [138, 1.5], [270, 2], [78, 78 / 92]]) {
    send(nav, 'pointermove', x);
    assert.equal(position, expected);
  }
  assert.deepEqual(selected, ['home']);
  send(nav, 'pointerup', 78);
  send(tabs[0], 'click');
  assert.equal(position, undefined);
  assert.deepEqual(selected, ['home', 'devices']);
  for (const type of ['pointercancel', 'lostpointercapture', 'resize']) {
    send(tabs[2], 'pointerdown');
    lift();
    send(type === 'resize' ? frame : nav, type);
    send(nav, 'pointerup');
    send(tabs[2], 'click');
    assert.equal(position, undefined);
  }
  send(tabs[2], 'pointerdown');
  send(nav, 'pointermove', 30);
  assert.equal(lift, undefined);
  send(tabs[2], 'click');
  assert.deepEqual(selected, ['home', 'devices']);
  send(tabs[2], 'click', 0, 0); // keyboard activation after a cancelled gesture
  assert.deepEqual(selected, ['home', 'devices', 'prefs']);
});

test('installed phone tabs block pinch while preserving scrolling, dialogs, sessions and tablet behavior', async () => {
  const { homePinchGuard } = await import('./pwa/mobile-ui.mjs');
  const doc = new EventTarget();
  doc.documentElement = { dataset: {} };
  const classes = new Set();
  doc.body = { classList: {
    toggle: (name, on) => on ? classes.add(name) : classes.delete(name),
    contains: name => classes.has(name),
  } };
  let dialog = false;
  doc.querySelector = () => dialog;
  const lock = homePinchGuard(doc);
  function blocked(type, count) {
    const event = new Event(type, { cancelable: true });
    if (count !== undefined) event.touches = Array(count);
    doc.dispatchEvent(event);
    return event.defaultPrevented;
  }
  for (const tab of ['home', 'devices', 'prefs', 'devices']) {
    lock(tab, false);
    assert.ok(classes.has('lock-home-zoom'));
    for (const type of ['touchstart', 'touchmove']) {
      assert.ok(!blocked(type, 1));
      assert.ok(blocked(type, 2));
    }
    assert.ok(blocked('gesturestart'));
    assert.ok(blocked('gesturechange'));
  }
  dialog = true;
  assert.ok(!blocked('touchmove', 2));
  dialog = false;
  classes.add('in-session');
  assert.ok(!blocked('gesturestart'));
  classes.delete('in-session');
  lock('devices', true);
  assert.ok(!classes.has('lock-home-zoom'));
  assert.ok(!blocked('touchmove', 2));
  assert.ok(!blocked('gesturechange'));
  lock('prefs', false);
  assert.ok(blocked('gesturestart'));
  classes.add('in-session');
  lock('prefs', false);
  assert.ok(!classes.has('lock-home-zoom'));
  classes.delete('in-session');
  doc.documentElement.dataset.tablet = 'true';
  lock('home', false);
  assert.ok(blocked('gesturestart'));
  lock('devices', false);
  assert.ok(!blocked('touchmove', 2));
  lock('prefs', false);
  assert.ok(!blocked('gesturechange'));
});

test('landscape rail avoids the right cutout with both screen and legacy iOS rotation events', () => {
  const rotated = angle => ({ screen: { orientation: { angle } } });
  assert.equal(cutoutOnRight(rotated(90)), false);
  assert.equal(cutoutOnRight(rotated(270)), true);
  assert.equal(cutoutOnRight({ orientation: -90 }), true);
  assert.equal(cutoutOnRight({ orientation: 90 }), false);
  assert.equal(cutoutOnRight({}), false);
});

test('a rotated PWA never stacks a stale viewport offset on top of its safe area', () => {
  const portrait = { innerWidth: 440, innerHeight: 956 };
  const stale = { width: 440, height: 894, offsetTop: 62, offsetLeft: 0, scale: 1 };
  const fixed = { width: '100vw', height: '100dvh', top: '0px', left: '0px' };
  assert.deepEqual(sessionViewport(true, false, stale, portrait), fixed);
  const wide = { width: 832, height: 440, offsetTop: 0, offsetLeft: 62, scale: 1 };
  assert.deepEqual(sessionViewport(true, false, wide, { innerWidth: 956, innerHeight: 440 }), fixed);
  const keyboard = { ...stale, height: 526, offsetTop: 38 };
  assert.deepEqual(sessionViewport(true, true, keyboard, portrait),
    { width: '440px', height: '526px', top: '38px', left: '0px' });
  assert.deepEqual(sessionViewport(true, false, keyboard, portrait), fixed);
  assert.equal(sessionViewport(false, false, stale, portrait).top, '62px');
  assert.equal(sessionViewport(true, false, { ...wide, scale: 2 }, portrait).left, '62px');
});

test('portrait home recovers from delayed scroll without fighting the user, keyboard or session', async () => {
  const { homeViewport } = await import('./pwa/mobile-ui.mjs');
  const frame = new EventTarget();
  const portrait = new EventTarget();
  let onHome = true, dialog = false, typing = false;
  let animation, settled, y = 41;
  Object.assign(frame, {
    document: { querySelector: () => dialog, activeElement: { matches: () => typing } },
    visualViewport: { scale: 1 },
    matchMedia: () => portrait,
    requestAnimationFrame: fn => { animation = fn; return 1; },
    cancelAnimationFrame: () => { animation = undefined; },
    setTimeout: fn => { settled = fn; return 2; },
    clearTimeout: () => { settled = undefined; },
    scrollTo(left, top) { assert.equal(left, 0); y = top; },
  });
  const restore = homeViewport(frame, () => onHome);
  const rotate = value => {
    portrait.matches = value;
    portrait.dispatchEvent(new Event('change'));
  };
  restore();
  assert.equal(y, 0);
  y = 61;
  rotate(true);
  assert.equal(y, 0);
  y = 52;
  animation();
  assert.equal(y, 0);
  y = 52;
  settled();
  assert.equal(y, 0);
  for (const event of ['pointerdown', 'wheel', 'keydown', 'pagehide']) {
    restore();
    frame.dispatchEvent(new Event(event));
    assert.equal(animation, undefined);
    assert.equal(settled, undefined);
  }
  y = 40;
  rotate(false);
  assert.equal(y, 40);
  onHome = false;
  rotate(true);
  assert.equal(y, 40);
  onHome = true;
  dialog = true;
  restore();
  assert.equal(y, 40);
  dialog = false;
  typing = true;
  restore();
  assert.equal(y, 40);
  typing = false;
  frame.visualViewport.scale = 2;
  restore();
  assert.equal(y, 40);
});
