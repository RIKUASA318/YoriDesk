// Draft by default. In live mode only committed characters go to the peer.
// Keep a sentinel so iOS sends beforeinput when deleting past an empty field.
export function attachKeyboard(form, input, text, signal) {
  const field = form.querySelector('input');
  const toggle = form.querySelector('[data-live]');
  const send = form.querySelector('[type=submit]');
  const sentinel = '\u200b';
  let live = false;
  let composing = false;
  const on = (el, event, fn) => el.addEventListener(event, fn, { signal });
  const focus = () => field.focus({ preventScroll: true });
  function reset() {
    composing = live = false;
    field.value = '';
    toggle.disabled = false;
    toggle.setAttribute('aria-pressed', 'false');
    field.placeholder = text.type;
    send.textContent = text.send;
  }
  function commit() {
    if (!live || composing) return;
    const value = field.value.replace(sentinel, '');
    field.value = sentinel;
    if (value) input.sendText(value);
  }
  on(toggle, 'click', () => {
    if (live) reset();
    else {
      live = true;
      toggle.setAttribute('aria-pressed', 'true');
      field.placeholder = text.live;
      field.value = sentinel;
      send.textContent = 'Enter';
    }
    focus();
  });
  on(field, 'compositionstart', () => { composing = true; });
  on(field, 'compositionend', () => {
    composing = false;
    // Safari and Chromium finish composition in a different event order.
    setTimeout(() => { if (!signal.aborted) commit(); }, 0);
  });
  on(field, 'beforeinput', e => {
    if (!live || e.isComposing || composing) return;
    if (e.inputType === 'deleteContentBackward' && e.cancelable) {
      e.preventDefault();
      input.sendKeys(['Backspace']);
    }
  });
  on(field, 'input', e => {
    if (!live) {
      toggle.disabled = field.value.length > 0;
      return;
    }
    if (composing || e.isComposing) return;
    if (e.inputType === 'deleteContentBackward') input.sendKeys(['Backspace']);
    commit();
  });
  on(form, 'submit', event => {
    event.preventDefault();
    if (composing) return;
    if (live) input.sendKeys(['Enter']);
    else {
      input.sendText(field.value);
      reset();
    }
    focus();
  });
  on(form, 'click', event => {
    const key = event.target.closest('button')?.dataset.code;
    if (!key || composing) return;
    input.sendKeys(key.split('+'));
    focus();
  });
  signal.addEventListener('abort', reset);
  return reset;
}
