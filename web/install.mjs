const strings = {
  'zh-cn': {
    mobile: '安装手机版', tablet: '添加到主屏幕', close: '知道了', dismiss: '关闭', install: '立即安装',
    ios: ['在 Safari 中打开本页，轻点「分享」。', '选择「添加到主屏幕」。', '如有「作为网页 App 打开」，保持开启，再轻点「添加」。'],
    android: ['在 Chrome 中打开本页，轻点右上角 ⋮。', '选择「添加到主屏幕」或「安装应用」，按提示确认。'],
  },
  ja: {
    mobile: 'スマホ版を追加', tablet: 'ホーム画面に追加', close: '閉じる', dismiss: '閉じる', install: 'インストール',
    ios: ['Safari でこのページを開き「共有」をタップします。', '「ホーム画面に追加」を選択します。', '「Web アプリとして開く」があればオンにし、「追加」をタップします。'],
    android: ['Chrome で右上の ⋮ をタップします。', '「ホーム画面に追加」または「アプリをインストール」を選びます。'],
  },
  en: {
    mobile: 'Install mobile app', tablet: 'Add to Home Screen', close: 'Got it', dismiss: 'Close', install: 'Install now',
    ios: ['Open this page in Safari and tap Share.', 'Choose Add to Home Screen.', 'Leave Open as Web App on if shown, then tap Add.'],
    android: ['Open this page in Chrome and tap ⋮.', 'Select Add to Home screen or Install app, then confirm.'],
  },
};

// The former desktop app only handled offline navigation. Retire its exact
// registration without touching the mobile worker or other apps on this origin.
export async function retireDesktopWorker() {
  try {
    const scope = new URL('./', location.href).href;
    const registration = await navigator.serviceWorker?.getRegistration(scope);
    if (registration?.scope === scope &&
        registration.active?.scriptURL === new URL('worker.js', scope).href) {
      await registration.unregister();
    }
  } catch { /* Worker access may be disabled in private browsing. */ }
}

export function setupMobileInstall() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./worker.js', { scope: './', updateViaCache: 'none' })
      .catch(() => {}); // Private browsing may disable workers. The controller works without one.
  }
  if (navigator.standalone || matchMedia('(display-mode: standalone)').matches) return;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const platform = ios ? 'ios' : 'android';
  const entry = document.createElement('button');
  entry.type = 'button';
  entry.className = 'install-entry';
  entry.setAttribute('aria-haspopup', 'dialog');
  entry.innerHTML = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4"/></svg><span></span>';
  document.querySelector('.connect-shell').prepend(entry);
  const dialog = document.createElement('dialog');
  dialog.className = 'install-dialog';
  dialog.setAttribute('aria-labelledby', 'install-title');
  document.body.append(dialog);
  const copy = () => strings[document.documentElement.lang.toLowerCase()] || strings.en;
  const title = document.documentElement.dataset.tablet ? 'tablet' : 'mobile';
  let prompt;
  entry.lastElementChild.textContent = copy()[title];
  new MutationObserver(() => {
    entry.lastElementChild.textContent = copy()[title];
    // The #install link may open before the controller applies its language.
    if (dialog.open) show();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  function show() {
    const text = copy();
    dialog.innerHTML = `<div class="install-heading"><img src="./touch.png" width="48" height="48" alt="">
      <div><small>YoriDesk Mobile</small>
      <h2 id="install-title">${text[title]}</h2></div></div>
      <ol>${text[platform].map(step => '<li>' + step + '</li>').join('')}</ol>
      <button class="btn btn-primary">${prompt ? text.install : text.close}</button>
      ${prompt ? '<button class="install-cancel" aria-label="' + text.dismiss + '">×</button>' : ''}`;
    const cancel = dialog.querySelector('.install-cancel');
    if (cancel) cancel.onclick = () => dialog.close();
    dialog.querySelector('button').onclick = async () => {
      dialog.close();
      if (!prompt) return;
      const native = prompt;
      prompt = null;
      try { await native.prompt(); } catch { show(); }
    };
    if (!dialog.open) dialog.showModal();
  }
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    prompt = event;
    if (dialog.open) show();
  });
  window.addEventListener('appinstalled', () => {
    prompt = null;
    entry.hidden = true;
    dialog.close();
  });
  dialog.onclick = e => {
    if (e.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) dialog.close();
  };
  entry.onclick = show;
  if (location.hash === '#install') {
    history.replaceState(null, '', location.pathname);
    show();
  }
}
