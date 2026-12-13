// Only provide a fallback for navigating to the launch page. No CacheStorage,
// login, gateway, clipboard, video or cross-origin request interception.
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.mode !== 'navigate' || req.method !== 'GET') return;
  const url = new URL(req.url);
  const root = self.registration.scope;
  if (url.origin + url.pathname !== root && url.origin + url.pathname !== root + 'index.html') return;
  event.respondWith(fetch(req).catch(() => {
    const language = (self.navigator.language || '').split('-')[0];
    const [title, message, retry] = ({
      zh: ['网络未连接', '连接网络后才能使用远程控制。', '重新加载'],
      ja: ['オフラインです', 'インターネットに接続してください。', '再読み込み'],
    })[language] || ['You’re offline', 'Connect to the internet to use remote control.', 'Reload'];
    return new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
      <title>YoriDesk</title><style>body{margin:0;display:grid;place-content:center;min-height:100dvh;background:#f5f6fb;color:#171625;font:16px system-ui;text-align:center}a{display:inline-block;background:#5b3fd1;padding:12px 24px;border-radius:14px;color:white;text-decoration:none}</style>
      <main>YoriDesk<h2>${title}</h2><p>${message}</p><a href="./">${retry}</a></main>`,
    { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
  }));
});
