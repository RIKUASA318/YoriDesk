import { canControl, canPower, privacyChoices, shutdownWindows } from './handset-power.mjs';

const get = id => document.getElementById(id);

function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
}

function button(label, click) {
  const node = el('button', label);
  node.type = 'button';
  node.onclick = click;
  return node;
}

export function mountSessionActions({
  run, text, menu, content, restore, on, panel, dismiss, openFiles, send, toast,
  showKeyboard, touch, signal, getMode, details, icon, t, desktop,
}) {
  const stage = get('session-stage');
  const paste = desktop?.paste || get('phone-paste');
  const modes = desktop?.modes || content.querySelector('.phone-modes');
  const shortcuts = get('keys-btn');
  shortcuts.hidden = !desktop;
  const tile = (name, fn, before = get('fs-btn')) => {
    if (desktop) return desktop.tile(name, fn);
    const node = button(text[name], fn);
    node.id = name + '-btn';
    node.className = 'tb-btn';
    menu.insertBefore(node, before);
    restore.push(() => node.remove());
    return node;
  };
  const keys = codes => {
    if (canControl(run)) run.input.sendKeys(codes);
  };
  if (get('phone-desktop')) on(get('phone-desktop'), 'click', () => keys(['MetaLeft', 'KeyD']));
  if (get('phone-tasks')) on(get('phone-tasks'), 'click', () => keys(run.mac ? ['ControlLeft', 'ArrowUp'] : ['MetaLeft', 'Tab']));
  const files = tile('files', () => {
    if (!canControl(run) || run.fileDenied) return;
    dismiss();
    openFiles();
  }, get('shot-btn'));
  const manager = (run.windows || run.mac) && tile(run.mac ? 'forceQuit' : 'manager', () => {
    dismiss();
    keys(run.mac ? ['MetaLeft', 'AltLeft', 'Escape'] : ['ControlLeft', 'ShiftLeft', 'Escape']);
  });
  tile('security', () => panel('security'));
  const power = tile('power', () => panel('power'));
  const view = button(text.view, () => {
    if (run.keyboardDenied) return;
    run.viewOnly = !run.viewOnly;
    permissions();
    dismiss();
  });
  view.id = 'view-btn';
  modes.append(view);
  const badge = el('span', text.view, 'watch-label');
  stage.append(badge);

  const options = el('div', '', 'phone-options');
  options.hidden = true;
  content.append(options);
  let page;
  function row(id, glyph, fn, hint, value) {
    const b = button('', fn);
    b.dataset.action = id;
    b.innerHTML = icon(glyph);
    const label = el('span', text[id]);
    if (hint) label.append(el('small', hint));
    b.append(label);
    if (typeof value === 'boolean') {
      b.setAttribute('role', 'switch');
      b.setAttribute('aria-checked', String(value));
      b.append(el('i'));
    } else if (value) b.append(el('small', value));
    options.append(b);
    return b;
  }
  function note(message) {
    options.append(el('p', message));
  }
  // Three independent states: host permission, local opt-out, view-only.
  // Revocation invalidates a pending OS clipboard read, even if re-enabled.
  const clipAllowed = () => !signal.aborted && canControl(run) && !run.clipboardDenied && !run.clipboardOff;
  let reading;
  function clearClipboard() {
    reading = null;
    get('clip-remote').value = get('clip-send-text').value = '';
    get('clip-dot').hidden = true;
  }
  function type(value) {
    if (!clipAllowed()) return;
    if (!value) return toast(t('toastClipEmpty'));
    // One Unicode text event. Do not send Enter or paste an old clipboard
    // while waiting for a second network message to reach the host.
    run.input.sendText(value);
    toast(text.pasteDone);
  }
  on(paste, 'click', async () => {
    if (!clipAllowed() || reading) return;
    const request = reading = {};
    try {
      const value = await navigator.clipboard.readText();
      if (reading === request && !document.hidden && clipAllowed()) {
        if (desktop && value) dismiss();
        type(value);
      }
    } catch {
      if (reading !== request || !clipAllowed() || document.hidden) return;
      panel('clip');
      get('clip-send-text').focus({ preventScroll: true });
      toast(text.manualPaste);
    } finally {
      if (reading === request) reading = null;
    }
  });
  const typeButton = button(text.typeText, () => {
    if (!clipAllowed()) return;
    const field = get('clip-send-text');
    if (!field.value) return toast(t('toastClipEmpty'));
    const value = field.value;
    field.value = '';
    dismiss();
    type(value);
  });
  typeButton.className = 'btn btn-soft';
  get('clip-paste-send').after(typeButton);

  let shutdown, cooldown;
  function cancelShortcut() {
    reading = null;
    shutdown?.abort();
  }
  on(document, 'visibilitychange', () => { if (document.hidden) cancelShortcut(); });
  on(document, 'pointerdown', cancelShortcut);
  on(document, 'keydown', cancelShortcut);
  signal.addEventListener('abort', () => {
    cancelShortcut();
    clearTimeout(cooldown);
    clearTimeout(timeout);
  }, { once: true });
  async function powerAction(reboot) {
    if (!canPower(run) || shutdown || document.hidden) return;
    dismiss();
    try {
      if (reboot) {
        send('restartRemoteDevice', true);
        run.restartSent = true;
        toast(text.requested);
      } else {
        shutdown = new AbortController();
        const sent = await shutdownWindows(run, shutdown.signal);
        shutdown = null;
        if (signal.aborted) return;
        run.shutdownSent = sent;
        toast(sent ? text.shutdownRequested : text.cancelled);
      }
      // Keep accidental repeat taps out while Windows is processing the
      // request. An OS or application can still decline to shut down.
      if (run.restartSent || run.shutdownSent) {
        cooldown = setTimeout(() => {
          run.restartSent = run.shutdownSent = false;
          render();
        }, 12000);
      }
    } catch {
      shutdown = null;
      if (!signal.aborted) toast(text.error);
    } finally {
      if (!signal.aborted) render();
    }
  }
  function renderPower() {
    if (run.windows || run.mac) {
      row('lock', 'lock', () => {
        keys(run.mac ? ['ControlLeft', 'MetaLeft', 'KeyQ'] : ['MetaLeft', 'KeyL']);
        dismiss();
      }).disabled = !canControl(run);
    }
    const disabled = !canPower(run) || !!shutdown;
    row('restart', 'restart', () => powerAction(true)).disabled = disabled;
    if (run.windows) {
      const off = row('shutdown', 'power', () => powerAction(false), text.shutdownHint);
      off.className = 'danger';
      off.disabled = disabled;
    }
    note(run.restartDenied ? text.denied : text.powerHint);
  }

  const choices = privacyChoices(run.session.peerInfo);
  let active = '', pending, timeout, feedback;
  function togglePrivacy(key) {
    if (pending || !canControl(run) || (key && run.privacyDenied)) return;
    if (key && !choices.some(([id]) => id === key)) return;
    const implKey = key || active;
    feedback = '';
    pending = { key, implKey };
    try {
      send('togglePrivacyMode', { implKey, on: !!key });
      timeout = setTimeout(() => {
        // Never claim that a display is protected without an acknowledgement.
        // Retain the implementation so the user can still request deactivation.
        active = pending.implKey;
        pending = null;
        feedback = text.privacyUnknown;
        render();
      }, 12000);
    } catch {
      pending = null;
      feedback = text.error;
    }
    render();
  }
  function privacyResult(result, implKey) {
    if (signal.aborted) return;
    clearTimeout(timeout);
    if (result === 'PrvOnSucceeded') {
      active = implKey || pending?.implKey || active;
      feedback = text.privacyActive;
    } else if (result === 'PrvOffByPeer' || result === 'PrvOffSucceeded') {
      active = '';
      feedback = text.privacyLost;
    } else {
      feedback = text.privacyFailed;
    }
    pending = null;
    render();
    if (!page) toast(feedback);
  }
  function renderSecurity() {
    const blocked = !canControl(run);
    if (run.mac || run.windows) {
      row('lockEnd', 'lock', () => {
        if (!canControl(run)) return;
        send('option', { lockAfterSessionEnd: !run.lockEnd });
        run.lockEnd = !run.lockEnd;
        render();
      }, '', !!run.lockEnd).disabled = blocked;
      row('mute', 'mute', () => {
        keys(['AudioVolumeMute']);
        dismiss();
      }, text.muteHint).disabled = blocked;
    }
    row('clipboard', 'clip', () => {
      if (!canControl(run) || run.clipboardDenied) return;
      send('option', { disableClipboard: !run.clipboardOff });
      run.clipboardOff = !run.clipboardOff;
      permissions();
    }, run.clipboardDenied ? text.denied : '', clipAllowed()).disabled = blocked || run.clipboardDenied;
    options.append(el('strong', text.privacy));
    if (pending || feedback) note(pending ? text.pending : feedback);
    if (active) {
      row('stopPrivacy', 'security', () => togglePrivacy(''), '', text[choices.find(([key]) => key === active)?.[1]])
        .disabled = blocked || !!pending;
    } else if (run.privacyDenied || !choices.length) {
      note(run.privacyDenied ? text.denied : text.unsupported);
    } else {
      for (const [key, label] of choices) {
        row(label, 'desktop', () => togglePrivacy(key)).disabled = blocked || !!pending;
      }
    }
  }

  const info = el('p');
  const metrics = el('div', '', 'network-metrics');
  let latest = [];
  function updateInfo(line, details) {
    latest = details;
    if (info.textContent !== line) info.textContent = line;
    if (page !== 'network') return;
    for (const [i, [label, value]] of details.entries()) {
      let item = metrics.children[i];
      if (!item) {
        item = el('div');
        item.append(el('span'), el('b'));
        metrics.append(item);
      }
      if (item.firstChild.textContent !== label) item.firstChild.textContent = label;
      if (item.lastChild.textContent !== value) item.lastChild.textContent = value;
    }
    while (metrics.childElementCount > details.length) metrics.lastChild.remove();
  }
  function render() {
    if (!page) return;
    const focus = options.contains(document.activeElement) && document.activeElement.dataset.action;
    options.replaceChildren();
    if (page === 'power') renderPower();
    if (page === 'security') renderSecurity();
    if (focus) options.querySelector('[data-action="' + focus + '"]')?.focus({ preventScroll: true });
    if (page === 'network') {
      options.append(el('strong', text.device + ' · ' + get('session-peer-id').textContent), info);
      options.append(metrics);
      updateInfo(info.textContent, latest);
      if (desktop) return;
      row('autoHide', 'hide', () => {
        stage.classList.toggle('keep-rail');
        render();
      }, '', !stage.classList.contains('keep-rail'));
      row('hide', 'hide', () => {
        dismiss();
        stage.classList.add('bar-hidden');
      });
      options.append(el('strong', text.guide));
      note(text.gestures);
    }
  }
  on(details, 'click', () => panel('network'));
  function show(view) {
    page = ['network', 'security', 'power'].includes(view) ? view : null;
    options.hidden = !page;
    render();
  }
  function permissions() {
    const watching = Boolean(run.viewOnly || run.keyboardDenied);
    if (!canControl(run)) {
      touch?.cancel();
      run.inputFlow.discard();
      showKeyboard?.(false);
    }
    run.input.setEnabled(canControl(run));
    if (desktop?.task) desktop.task.disabled = !canControl(run);
    if (desktop) shortcuts.disabled = !canControl(run);
    stage.classList.toggle('watching', watching);
    badge.hidden = !watching;
    view.setAttribute('aria-pressed', String(watching));
    view.disabled = Boolean(run.keyboardDenied);
    for (const mode of modes.querySelectorAll('[data-pad]')) {
      mode.disabled = Boolean(run.keyboardDenied);
      mode.setAttribute('aria-pressed', String(!watching && mode.dataset.pad === String(getMode())));
    }
    for (const b of [get('phone-desktop'), get('phone-tasks'), get('phone-keyboard'), manager, power]) {
      if (b) b.disabled = !canControl(run);
    }
    get('clip-btn').disabled = typeButton.disabled = paste.disabled = get('clip-paste-send').disabled = !clipAllowed();
    if (!clipAllowed()) {
      clearClipboard();
      if (!get('clip-pane').hidden) {
        if (desktop) dismiss();
        else panel('tools');
      }
    }
    if (!canPower(run)) shutdown?.abort();
    files.disabled = !canControl(run) || !!run.fileDenied;
    if (files.disabled) run.closeFiles?.();
    if (page === 'power' && !canControl(run)) panel('tools');
    else render();
  }
  restore.push(() => {
    shortcuts.disabled = shortcuts.hidden = get('clip-paste-send').disabled = get('clip-btn').disabled = false;
    typeButton.remove();
    badge.remove();
  });
  permissions();
  return { permissions, show, privacyResult, updateInfo, clipAllowed };
}
