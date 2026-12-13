// The two install targets have separate identities, launch URLs and workers.
// Keep the controller and decoder in one shared, versioned bundle.
import { mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';

const html = readFileSync('dist/index.html', 'utf8');
const router = readFileSync('pwa/route.js', 'utf8');
const route = '<script>' + router + '</script>';
copyFileSync('pwa/route.js', 'dist/route.js');
writeFileSync('dist/index.html', html.replace('<title>', route + '\n  <title>'));
for (const app of ['mobile', 'desktop']) {
  const name = 'YoriDesk ' + (app === 'mobile' ? 'Mobile' : 'Desktop');
  const dir = 'dist/' + app;
  mkdirSync(dir, { recursive: true });
  const head = `${route}
  <link rel="manifest" href="./app.webmanifest">
  <link rel="apple-touch-icon" href="./touch.png">
  <meta name="apple-mobile-web-app-title" content="${name}">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="theme-color" content="#f5f6fb">`;
  let page = html.replace('data-public-demo>', `data-public-demo data-app="${app}">`)
    .replace('<title>', head + '\n  <title>')
    .replaceAll('href="../index.html"', 'href="../../index.html"')
    .replace('href="../guide.html', 'href="../../guide.html')
    .replace('href="Ferry-LICENSE.txt"', 'href="../Ferry-LICENSE.txt"')
    .replaceAll('"reach.png"', '"../reach.png"')
    .replace('"style.css?', '"../style.css?').replace('"control.js?', '"../control.js?');
  if (app === 'mobile') {
    // Only phones fetch the app shell. Keep iOS safe areas even before a session starts.
    page = page.replace('initial-scale=1"', 'initial-scale=1, viewport-fit=cover"')
      .replace('data-app="mobile"', 'data-app="mobile" class="app-loading"')
      .replace('control.js?v=', 'control.js?v=mobile3-')
      .replace('</head>', `  <script>
    try {
      const look = localStorage.getItem('yoridesk-mobile-theme');
      const dark = look === 'dark' || (look !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
      document.documentElement.dataset.look = dark ? 'dark' : 'light';
    } catch {}
  </script>
  <link rel="stylesheet" data-theme href="./home.css?v=3">
  <link rel="modulepreload" data-home href="./home.mjs?v=3">
</head>`);
    for (const file of ['home.mjs', 'mobile-ui.mjs', 'home.css', 'devices.svg']) {
      copyFileSync('pwa/' + file, dir + '/' + file);
    }
  }
  writeFileSync(dir + '/index.html', page);
  writeFileSync(dir + '/app.webmanifest', JSON.stringify({
    id: '/YoriDesk/web-demo/' + app + '/',
    name, short_name: name,
    start_url: './', scope: './', display: 'standalone',
    background_color: '#f5f6fb', theme_color: '#f5f6fb',
    icons: [
      { src: './app-192.png', sizes: '192x192', type: 'image/png' },
      { src: '../reach.png', sizes: '512x512', type: 'image/png' },
      { src: './maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }, null, 2));
  for (const asset of ['worker.js', 'touch.png', 'maskable.png', 'app-192.png']) {
    copyFileSync('pwa/' + asset, dir + '/' + asset);
  }
}
