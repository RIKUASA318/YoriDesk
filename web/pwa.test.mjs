import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { runInNewContext } from 'node:vm';

const route = readFileSync(new URL('pwa/route.js', import.meta.url), 'utf8');
const base = 'https://rikuasa318.github.io/YoriDesk/web-demo/';

test('phone and desktop launch pages have disjoint app identities and worker directories', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'yoridesk-pwa-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  cpSync(new URL('pwa/', import.meta.url), join(cwd, 'pwa'), { recursive: true });
  const dist = join(cwd, 'dist');
  mkdirSync(dist);
  copyFileSync(new URL('public-demo.html', import.meta.url), join(dist, 'index.html'));
  execFileSync(process.execPath, ['pwa/build.mjs'], { cwd });
  for (const app of ['mobile', 'desktop']) {
    const dir = join(dist, app);
    const page = readFileSync(join(dir, 'index.html'), 'utf8');
    const manifest = JSON.parse(readFileSync(join(dir, 'app.webmanifest'), 'utf8'));
    const url = base + app + '/';
    for (const path of [manifest.id, manifest.start_url, manifest.scope]) {
      assert.equal(new URL(path, url).href, url);
    }
    if (app === 'mobile') {
      assert.match(page, /viewport-fit=cover/);
      assert.match(page, /data-home href="\.\/home\.mjs\?/);
      assert.match(page, /data-theme href="\.\/home\.css\?/);
      for (const file of ['home.mjs', 'mobile-ui.mjs', 'home.css', 'devices.svg']) {
        assert.deepEqual(readFileSync(join(dir, file)), readFileSync(new URL('pwa/' + file, import.meta.url)));
      }
    } else {
      assert.doesNotMatch(page, /home\.mjs|home\.css|app-loading|viewport-fit=cover/);
    }
    assert.equal(manifest.display, 'standalone');
    assert.match(page, new RegExp('data-app="' + app + '"'));
    assert.match(page, /href="\.\/app\.webmanifest"/);
    assert.match(page, /src="\.\.\/control\.js\?/);
    assert.doesNotMatch(page, /Setup\.exe/i);
    assert.match(readFileSync(join(dir, 'worker.js'), 'utf8'), /registration\.scope/);
    for (const name of ['touch.png', 'app-192.png', 'maskable.png']) {
      const icon = readFileSync(join(dir, name));
      assert.equal(icon.readUInt32BE(16), icon.readUInt32BE(20));
    }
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
    });
    return target;
  }
  assert.equal(redirect(undefined, 'iPhone'), base + 'mobile/#install');
  assert.equal(redirect('desktop', 'Macintosh', 'MacIntel', 5), base + 'mobile/#install');
  assert.equal(redirect('desktop', 'Android'), base + 'mobile/#install');
  assert.equal(redirect('mobile', 'Windows'), base + 'desktop/#install');
  assert.equal(redirect('desktop', 'Windows'), undefined);
  assert.equal(redirect('mobile', 'Windows', '', 0, true), undefined);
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
