// Desktop and mobile share the controller and decoder. Only mobile is a PWA.
import { mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';

const html = readFileSync('dist/index.html', 'utf8');
const router = readFileSync('pwa/route.js', 'utf8');
const route = '<script data-boot>' + router + '</script>';
copyFileSync('pwa/route.js', 'dist/route.js');
const entry = html.replace('<title>', route + '\n  <title>');
writeFileSync('dist/index.html', entry);

const nested = entry
  .replaceAll('href="../index.html"', 'href="../../index.html"')
  .replace('href="../guide.html', 'href="../../guide.html')
  .replace('href="Ferry-LICENSE.txt"', 'href="../Ferry-LICENSE.txt"')
  .replaceAll('"reach.png"', '"../reach.png"')
  .replace('"style.css?', '"../style.css?').replace('"control.js?', '"../control.js?');

// Keep the desktop URL for existing bookmarks and shortcuts.
mkdirSync('dist/desktop', { recursive: true });
const desktop = nested.replace('data-public-demo>', 'data-public-demo data-app="desktop">');
writeFileSync('dist/desktop/index.html', desktop);

const dir = 'dist/mobile';
const name = 'YoriDesk Mobile';
mkdirSync(dir, { recursive: true });
const mobile = nested
  .replace('data-public-demo>', 'data-public-demo data-app="mobile" class="app-loading">')
  .replace('initial-scale=1"', 'initial-scale=1, viewport-fit=cover"')
  .replace('control.js?v=', 'control.js?v=mobile17-')
  // Declare the phone resources before the shared controller.
  .replace('<script type="module"', `<link rel="manifest" href="./app.webmanifest">
  <link rel="apple-touch-icon" href="./touch.png">
  <meta name="apple-mobile-web-app-title" content="${name}">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="default">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="theme-color" content="#f0efff">
  <script data-boot>
    try {
      const look = localStorage.getItem('yoridesk-mobile-theme');
      const dark = look === 'dark' || (look !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
      document.documentElement.dataset.look = dark ? 'dark' : 'light';
      if (dark) {
        document.querySelector('meta[name=theme-color]').content = '#161527';
        if (!document.documentElement.dataset.tablet) {
          document.querySelector('meta[name=apple-mobile-web-app-status-bar-style]').content = 'black-translucent';
        }
      }
    } catch {}
  </script>
  <link rel="stylesheet" data-theme href="./home.css?v=16">
  <link rel="stylesheet" data-handset href="./handset.css?v=6">
  <link rel="stylesheet" media="(min-width: 600px) and (min-height: 561px)" href="./tablet.css?v=2">
  <link rel="modulepreload" data-home href="./home.mjs?v=14">
  <script type="module"`);
writeFileSync(dir + '/index.html', mobile);
writeFileSync(dir + '/app.webmanifest', JSON.stringify({
  id: '/YoriDesk/web-demo/mobile/',
  name, short_name: name,
  start_url: './', scope: './', display: 'standalone',
  background_color: '#f5f6fb', theme_color: '#f0efff',
  icons: [
    { src: './app-192.png', sizes: '192x192', type: 'image/png' },
    { src: '../reach.png', sizes: '512x512', type: 'image/png' },
    { src: './maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
}, null, 2));
for (const file of ['home.mjs', 'mobile-ui.mjs', 'home.css', 'handset.css', 'tablet.css', 'devices.svg', 'worker.js', 'touch.png', 'maskable.png', 'app-192.png']) {
  copyFileSync('pwa/' + file, dir + '/' + file);
}
