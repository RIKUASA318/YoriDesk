// Use real fragment links so bookmarks, browser history and no-script pages work.
(() => {
  const channels = [...document.querySelectorAll('[data-channel]')];
  if (!channels.length) return;
  function selectChannel() {
    let hash = location.hash.slice(1);
    try {
      hash = decodeURIComponent(hash);
    } catch {
      return;
    }
    const target = document.getElementById(hash);
    const group = target?.closest('.release-group');
    const current = group?.id || channels[0].dataset.channel;
    channels.forEach((link) => {
      const id = link.dataset.channel;
      const active = id === current;
      if (active) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
      document.getElementById(id).hidden = !active;
      document.querySelector('[data-list="' + id + '"]').hidden = !active;
    });
    if (group && target !== group) target.scrollIntoView({ block: 'start' });
  }
  window.addEventListener('hashchange', selectChannel);
  selectChannel();
})();
