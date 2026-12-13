import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { runInNewContext } from 'node:vm';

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
  assert.doesNotMatch(web, /rel="manifest"|apple-touch-icon|mobile-web-app|home\.mjs|home\.css|app-loading|viewport-fit=cover/);

  const dir = join(dist, 'mobile');
  const page = readFileSync(join(dir, 'index.html'), 'utf8');
  const manifest = JSON.parse(readFileSync(join(dir, 'app.webmanifest'), 'utf8'));
  const url = base + 'mobile/';
  for (const path of [manifest.id, manifest.start_url, manifest.scope]) {
    assert.equal(new URL(path, url).href, url);
  }
  assert.match(page, /viewport-fit=cover/);
  assert.match(page, /data-home href="\.\/home\.mjs\?/);
  assert.match(page, /data-theme href="\.\/home\.css\?/);
  for (const file of ['home.mjs', 'mobile-ui.mjs', 'home.css', 'devices.svg']) {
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
