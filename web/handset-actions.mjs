// Only the phone controller has these actions. The tablet and desktop keep their own toolbars.
export const actionsText = {
  'zh-cn': {
    desktop: '显示桌面',
    tasks: '任务视图',
    view: '仅观看',
    files: '文件传输',
    power: '电源管理',
    lock: '锁定电脑',
    system: '打开 Windows 系统菜单',
    restart: '重启电脑',
    restartNow: '确认重启',
    requested: '已发送重启请求',
    reconnect: '电脑重新上线后，可用上方设备码重新连接并验证。',
    hint: '选择「关机或注销」即可关机。关机后无法远程开机。',
    warning: '将立即断开连接，未保存的内容可能丢失。电脑重新上线后需再次连接并验证。',
    denied: '对方未授权此操作',
    cancel: '取消',
    error: '操作发送失败',
  },
  ja: {
    desktop: 'デスクトップ',
    tasks: 'タスクビュー',
    view: '閲覧のみ',
    files: 'ファイル転送',
    power: '電源',
    lock: 'ロック',
    system: 'Windows メニューを開く',
    restart: '再起動',
    restartNow: '再起動する',
    requested: '再起動をリクエストしました',
    reconnect: 'PC がオンラインになったら、上の ID で再接続して認証してください。',
    hint: '画面上で「シャットダウンまたはサインアウト」を選びます。電源オフ後は接続できません。',
    warning: '接続が切断され、未保存のデータが失われる場合があります。再接続には認証が必要です。',
    denied: '許可されていません',
    cancel: 'キャンセル',
    error: '送信に失敗しました',
  },
  en: {
    desktop: 'Show desktop',
    tasks: 'Task view',
    view: 'View only',
    files: 'Files',
    power: 'Power',
    lock: 'Lock computer',
    system: 'Open Windows system menu',
    restart: 'Restart computer',
    restartNow: 'Restart now',
    requested: 'Restart requested',
    reconnect: 'When the computer is online, reconnect with the device ID above and authenticate again.',
    hint: 'Choose “Shut down or sign out” on the desktop. You cannot turn it back on through this connection.',
    warning:
      'This will disconnect you and may discard unsaved work. Connect and authenticate again when the computer is online.',
    denied: 'Permission denied by the host',
    cancel: 'Cancel',
    error: 'Could not send request',
  },
};

export function mountHandsetActions({
  run,
  text,
  menu,
  content,
  restore,
  on,
  panel,
  dismiss,
  openFiles,
  restart,
  toast,
  showKeyboard,
  touch,
}) {
  const get = (id) => document.getElementById(id);
  const keyboard = get('phone-keyboard');
  const desktop = get('phone-desktop');
  const tasks = get('phone-tasks');
  const paste = get('clip-paste-send');
  const shortcuts = get('keys-btn');
  shortcuts.hidden = true;
  const tile = (id, before) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.id = id + '-btn';
    b.className = 'tb-btn';
    b.textContent = text[id];
    menu.insertBefore(b, before);
    restore.push(() => b.remove());
    return b;
  };
  const files = tile('files', get('shot-btn'));
  const view = tile('view', get('end'));
  const power = tile('power', get('end'));
  restore.push(() => {
    shortcuts.hidden = paste.disabled = false;
  });
  const badge = document.createElement('span');
  badge.className = 'watch-label';
  badge.textContent = text.view;
  get('session-stage').querySelector('.session-left').prepend(badge);
  restore.push(() => badge.remove());
  const options = document.createElement('div');
  options.className = 'device-power';
  options.hidden = true;
  content.append(options);
  const command = (key, fn) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = text[key];
    button.onclick = fn;
    options.append(button);
    return button;
  };
  function note(message) {
    const paragraph = document.createElement('p');
    paragraph.textContent = message;
    options.append(paragraph);
  }
  const blocked = () => run.viewOnly || run.keyboardDenied || run.offline;
  const keys = (codes) => {
    if (blocked()) return;
    run.input.sendKeys(codes);
  };
  if (desktop) on(desktop, 'click', () => keys(['MetaLeft', 'KeyD']));
  if (tasks) on(tasks, 'click', () => keys(run.mac ? ['ControlLeft', 'ArrowUp'] : ['MetaLeft', 'Tab']));
  const restartBlocked = () => blocked() || run.restartDenied || run.restartSent;
  function powerMenu() {
    options.replaceChildren();
    if (run.windows || run.mac)
      command('lock', () => {
        keys(run.mac ? ['ControlLeft', 'MetaLeft', 'KeyQ'] : ['MetaLeft', 'KeyL']);
        dismiss();
      });
    if (run.windows) {
      command('system', () => {
        keys(['MetaLeft', 'KeyX']);
        dismiss();
      });
      note(text.hint);
    }
    const reboot = command('restart', () => {
      if (restartBlocked()) return;
      options.replaceChildren();
      const label = document.createElement('strong');
      label.textContent = text.restart + ' · ' + get('session-peer-id').textContent;
      options.append(label);
      note(text.warning);
      command('cancel', powerMenu).focus();
      command('restartNow', () => {
        if (restartBlocked()) return;
        dismiss();
        try {
          restart();
          run.restartSent = true;
          toast(text.requested);
        } catch {
          toast(text.error);
        }
      }).className = 'danger';
    });
    reboot.disabled = Boolean(restartBlocked());
    if (run.restartDenied) note(text.denied);
  }
  on(power, 'click', () => {
    if (blocked()) return;
    powerMenu();
    panel('power');
  });
  on(files, 'click', () => {
    if (blocked() || run.fileDenied) return;
    dismiss();
    openFiles();
  });
  on(view, 'click', () => {
    if (run.keyboardDenied) return;
    run.viewOnly = !run.viewOnly;
    permissions();
    dismiss();
  });
  function permissions() {
    const watching = Boolean(run.viewOnly || run.keyboardDenied);
    if (watching || run.offline) {
      touch.cancel();
      run.inputFlow.discard();
      showKeyboard(false);
    }
    run.input.setEnabled(!blocked());
    get('session-stage').classList.toggle('watching', watching);
    badge.hidden = !watching;
    view.setAttribute('aria-pressed', String(watching));
    view.disabled = Boolean(run.keyboardDenied);
    for (const b of [desktop, tasks, keyboard, power]) if (b) b.disabled = Boolean(blocked());
    paste.disabled = Boolean(blocked() || run.clipboardDenied);
    files.disabled = Boolean(blocked() || run.fileDenied);
    if (files.disabled) run.closeFiles?.();
    if (!options.hidden) {
      if (blocked()) panel('tools');
      else powerMenu();
    }
  }
  permissions();
  return { permissions, options };
}
