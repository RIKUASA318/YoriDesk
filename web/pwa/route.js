// Select once at page load. Resizing an active window must not move a session.
(() => {
  const root = document.documentElement;
  const app = root.dataset.app;
  const portable = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ||
    navigator.userAgentData?.platform === 'Android' ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ||
    (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) <= 600);
  // Only the installation copy depends on device size. Window layout is live CSS.
  const tablet = portable && Math.min(screen.width, screen.height) >= 600;
  const target = portable ? 'mobile' : 'desktop';
  if (root.hasAttribute('data-public-demo')) {
    const launched = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
    if (app === 'mobile' && tablet) root.dataset.tablet = 'true';
    if (app !== target && !(app && launched)) {
      const dest = new URL((app ? '../' : './') + target + '/', location.href);
      if (portable && location.hash === '#install') dest.hash = 'install';
      location.replace(dest);
    } else if (app === 'desktop' && location.hash === '#install') {
      // Old bookmarks should open Web Control without starting a download.
      history.replaceState(history.state, '', location.pathname + location.search);
    }
    return;
  }
  // This script is also used on the official home page.
  for (const link of document.querySelectorAll('a[href="web-demo/"]')) {
    link.href = 'web-demo/' + target + '/';
  }
  if (!portable) return;
  for (const label of document.querySelectorAll('[data-i18n="hero.download"]')) {
    const link = label.closest('a');
    link.href = 'web-demo/mobile/#install';
    label.dataset.i18n = tablet ? 'hero.tablet' : 'hero.mobile';
    label.textContent = tablet ? '添加到主屏幕' : '安装手机版';
    const icon = link.querySelector('svg');
    if (icon) {
      icon.setAttribute('fill', 'none');
      icon.setAttribute('stroke', 'currentColor');
      icon.setAttribute('stroke-width', '2');
      icon.innerHTML = '<rect x="6" y="1.5" width="12" height="21" rx="3"/><path d="M10 19h4"/>';
    }
  }
  document.querySelector('.hero-note').dataset.i18n = tablet ? 'hero.tabletNote' : 'hero.mobileNote';
})();
