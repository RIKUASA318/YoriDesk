// Desktop and mobile share the controller and decoder. Only mobile is a PWA.
import { mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';

const html = readFileSync('dist/index.html', 'utf8');
const router = readFileSync('pwa/route.js', 'utf8');
const route = '<script>' + router + '</script>';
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
const desktop = nested.replace('data-public-demo>', 'data-public-demo data-app="desktop">')
  .replace('<div class="topbar-right">', `<div class="topbar-right">
      <a class="client-download" href="https://github.com/RIKUASA318/YoriDesk/releases/latest/download/YoriDesk-Setup.exe">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 5.5 10.8 4.4v7.1H3V5.5zm0 13 7.8 1.1v-7.1H3v6zm8.8 1.2L21 21v-8.5h-9.2v7.2zm0-15.4v7.2H21V3l-9.2 1.3z"/></svg>
        <span data-i18n="downloadWindows">下载 Windows 客户端</span>
      </a>`);
writeFileSync('dist/desktop/index.html', desktop);

const dir = 'dist/mobile';
const name = 'YoriDesk Mobile';
mkdirSync(dir, { recursive: true });
const mobile = nested
  .replace('data-public-demo>', 'data-public-demo data-app="mobile" class="app-loading">')
  .replace('initial-scale=1"', 'initial-scale=1, viewport-fit=cover"')
  .replace('control.js?v=', 'control.js?v=mobile3-')
  .replace('</head>', `  <link rel="manifest" href="./app.webmanifest">
  <link rel="apple-touch-icon" href="./touch.png">
  <meta name="apple-mobile-web-app-title" content="${name}">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="theme-color" content="#f5f6fb">
  <script>
    try {
      const look = localStorage.getItem('yoridesk-mobile-theme');
      const dark = look === 'dark' || (look !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
      document.documentElement.dataset.look = dark ? 'dark' : 'light';
    } catch {}
  </script>
  <link rel="stylesheet" data-theme href="./home.css?v=3">
  <link rel="modulepreload" data-home href="./home.mjs?v=3">
</head>`);
writeFileSync(dir + '/index.html', mobile);
writeFileSync(dir + '/app.webmanifest', JSON.stringify({
  id: '/YoriDesk/web-demo/mobile/',
  name, short_name: name,
  start_url: './', scope: './', display: 'standalone',
  background_color: '#f5f6fb', theme_color: '#f5f6fb',
  icons: [
    { src: './app-192.png', sizes: '192x192', type: 'image/png' },
    { src: '../reach.png', sizes: '512x512', type: 'image/png' },
    { src: './maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
}, null, 2));
for (const file of ['home.mjs', 'mobile-ui.mjs', 'home.css', 'devices.svg', 'worker.js', 'touch.png', 'maskable.png', 'app-192.png']) {
  copyFileSync('pwa/' + file, dir + '/' + file);
}
