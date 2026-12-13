// Only share the published tutorial URL, never the visitor's query or fragment.
(() => {
  const button = document.getElementById('copy-link');
  const fallback = document.getElementById('share-link');
  const label = document.getElementById('copy-label');
  const confirmation = document.getElementById('copy-confirm');
  const url = document.querySelector('link[rel="canonical"]').href;
  let timer;
  function reset() {
    clearTimeout(timer);
    label.hidden = false;
    confirmation.hidden = true;
  }
  button.hidden = false;
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(url);
      fallback.hidden = true;
      label.hidden = true;
      confirmation.hidden = false;
      clearTimeout(timer);
      timer = setTimeout(reset, 2200);
    } catch {
      reset();
      fallback.value = url;
      fallback.hidden = false;
      fallback.focus();
      fallback.select();
    }
  });
})();
