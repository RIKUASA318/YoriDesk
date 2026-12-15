import { actionsText } from './handset-labels.mjs';

export function sessionText(lang) {
  return { ...(labels[lang] || labels.en), ...(actionsText[lang] || actionsText.en) };
}

const labels = {
  'zh-cn': {
    dock: '工具栏归位', fill: '铺满',
    direct: '触摸', pad: '触控板', live: '实时输入', scroll: '上下滑动滚屏', confirm: '断开远程连接？', stay: '继续控制',
    tools: '控制工具', keyboard: '键盘', hide: '收起工具栏', show: '展开工具栏', end: '断开',
    back: '返回', close: '关闭', type: '输入要发送的文字', send: '发送', zoom: '画面缩放', fit: '适应', mode: '操控方式',
  },
  ja: {
    dock: 'ツールバーを元の位置に戻す', fill: '画面いっぱい',
    direct: 'タッチ', pad: 'トラックパッド', live: '即時入力', scroll: '上下にスクロール', confirm: '接続を終了しますか？', stay: '続ける',
    tools: '操作ツール', keyboard: 'キーボード', hide: 'ツールバーを隠す', show: 'ツールバーを表示', end: '切断',
    back: '戻る', close: '閉じる', type: '送信するテキスト', send: '送信', zoom: '画面のズーム', fit: '全体表示', mode: '操作方法',
  },
  en: {
    dock: 'Dock toolbar', fill: 'Fill',
    direct: 'Touch', pad: 'Trackpad', live: 'Live typing', scroll: 'Slide to scroll', confirm: 'End this session?', stay: 'Keep connected',
    tools: 'Controls', keyboard: 'Keyboard', hide: 'Hide toolbar', show: 'Show toolbar', end: 'End',
    back: 'Back', close: 'Close', type: 'Text to send', send: 'Send', zoom: 'Zoom', fit: 'Fit', mode: 'Input mode',
  },
};

const paths = {
  picture: 'M3 4h18v16H3zM3 17l6-6 4 4 2-2 6 6M16 9h.1',
  traffic: 'M7 20V4m-4 4 4-4 4 4m6-4v16m-4-4 4 4 4-4',
  minus: 'M5 12h14', plus: 'M5 12h14M12 5v14',
  bars: 'M4 20v-3m5 3v-8m5 8V8m5 12V4',
  next: 'm9 5 7 7-7 7',
  security: 'M12 2 4 5v6c0 5.4 3.3 8.4 8 11 4.7-2.6 8-5.6 8-11V5zM8.6 11.6 11 14l4.6-5',
  manager: 'M8 20h8m-4-3v3M4 4h16q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V6q0-2 2-2zM6 11h3l2-4 2 7 2-4h3',
  forceQuit: 'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2zM9 9l6 6m0-6-6 6',
  lock: 'M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2ZM7 10V7a5 5 0 1 1 10 0v3',
  restart: 'M4 11a8 8 0 1 1 2 6M4 5v6h6',
  mute: 'M3 9h4l5-4v14l-5-4H3zm13 0 6 6m0-6-6 6',
  paste: 'M8 5H6q-2 0-2 2v12q0 2 2 2h6M8 3h8v4H8zM16 5h2q2 0 2 2v2M10 14h11m-4-4 4 4-4 4',

  desktop: 'M4 4h16q2 0 2 2v10H2V6q0-2 2-2ZM8 20h8m-4-4v4',
  tasks: 'M3 4h13v11H3zM8 18v2h13V9h-2',
  folder: 'M3 7q0-2 2-2h5l2 2h7q2 0 2 2v8q0 2-2 2H5q-2 0-2-2zM3 10h18',
  document: 'M6 3h8l5 5v13H5V3h1zm8 0v6h5M9 13h6m-6 4h4',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  parent: 'M6 10l6-6 6 6M12 4v16',
  files: 'M3 6h7l2 2h9v12H3ZM7 13h10m-3-3 3 3-3 3',
  view: 'M2 12q10-16 20 0-10 16-20 0ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  power: 'M12 2v10M6 5a9 9 0 1 0 12 0',
  end: 'M9 4H4v16h5M9 12h12m-5-5 5 5-5 5',
  dock: 'M8 3h8m-7 0v6l-4 5h14l-4-5V3m-3 11v7',
  keyboard: 'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2z M6 9h.2M10 9h.2M14 9h.2M18 9h.2M6 12h.2M10 12h.2M14 12h.2M18 12h.2M8 15.5h8',
  tools: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  hide: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  show: 'm6 9 6 6 6-6',
  close: 'M6 6l12 12M18 6 6 18',
  back: 'm15 5-7 7 7 7',
  quality: 'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  fit: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6M7 10h6m-3-3v6',
  audio: 'M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6M19 6q5 6 0 12',
  keys: 'M9 9H6a3 3 0 1 1 3-3v12a3 3 0 1 1-3-3h12a3 3 0 1 1-3 3V6a3 3 0 1 1 3 3z',
  clip: 'M8 5H5v16h14V5h-3M8 3h8v4H8zM9 12h6M9 16h4',
  shot: 'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  fs: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M4 4l6 6m4 4 6 6',
};

export function icon(name) {
  return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
}
