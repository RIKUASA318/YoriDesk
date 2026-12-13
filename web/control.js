// YoriDesk Web Controller — public sign-in & full remote session controls.
// Protocol, input mapping, audio, clipboard and video decoding use the Ferry core (AGPL-3.0).
import {
  AudioPlayer,
  AudioStream,
  InputController,
  VideoStream,
  WorkerVideoSink,
  connectSession,
  connectWs,
  decodingMessage,
  probeDecoders,
  qualityMessage,
  readClipboardMessage,
  textClipboardMessage,
  videoLoginOption,
} from 'ferry-core';
import { beginLogin, queryLogin, endLogin, needsPublicLogin, loginRejected } from './account.mjs';
import { installedMobile, mobileLoginStore } from './mobile-login.mjs';
import { FrameRate, LiveVideoSink, closeStatus } from './latency.mjs';
import { desktopBar } from './session-bars.mjs';
import { connectionError } from './connection-errors.mjs';
import { retireDesktopWorker, setupMobileInstall } from './install.mjs';
import { isPhone, mountPhoneSession } from './mobile-session.mjs';
import { formatDeviceId, pastedDeviceId } from './device.mjs';

const PUBLIC_ID_SERVER = 'rs-ny.rustdesk.com';
const PUBLIC_SERVER_KEY = 'OeVuKk5nlHiXp+APNn0Y3pC1Iwpwn44JGqrQCsWqmBw=';
const LANG_KEY = 'yoridesk-lang';
const SITE_LANG_KEY = 'yoridesk_lang'; // Shared with the website in the hosted build.
const app = document.documentElement.dataset.app;
// Keep the original desktop preferences. Separate the phone's device list and gateway.
const storagePrefix = app === 'mobile' ? 'yoridesk-mobile-' : 'yoridesk-web-';
const RECENT_KEY = storagePrefix + 'recent';
const SERVER_KEY = storagePrefix + 'server';

const isPublicDemo = document.documentElement.hasAttribute('data-public-demo');
const get = id => document.getElementById(id);

const I18N = {
  'zh-cn': {
    pageTitle: '网页控制 · YoriDesk',
    brand: 'Yori 远程',
    badge: '网页控制',
    title: '连接远程电脑',
    subtitle: '输入对方「开始协助」页面的完整设备码。',
    subtitleSelf: '在对方电脑的 YoriDesk 中打开「开始协助」，输入本机设备码即可发起端到端加密协助。',
    deviceLabel: '对方设备码',
    deviceHint: '9 位数字，兼容旧码',
    passwordLabel: '验证码（可选）',
    passwordHint: '留空将请求对方允许',
    passwordPlaceholder: '留空表示请求对方手动允许',
    connectBtn: '请求连接',
    connectingBtn: '连接中…',
    recentTitle: '最近连接',
    clearRecent: '清空记录',
    serverSummary: '连接线路与自建服务器',
    modePublic: '默认公共线路',
    modeCustom: '自建 WSS 服务器',
    pillPublic: '公共线路',
    pillCustom: '自建线路',
    publicNote: '公共线路由 RustDesk 提供，登录仅在当前页面有效。使用自建线路时，双方需接入同一服务器。',
    customGatewayLabel: 'WSS 网关地址',
    customKeyLabel: '服务器公钥（Ed25519 Key）',
    saveServer: '保存服务器配置',
    savedServer: '已保存自建服务器配置',
    invalidGateway: '请输入有效的 https:// 网关地址',
    invalidKey: '服务器公钥应为 44 位 Base64（以 = 结尾）',
    idlePublic: '请确认对方已打开 YoriDesk 并允许远程协助。',
    idleSelf: '被控电脑需先接入 YoriDesk 网页控制服务。',
    cancelRequest: '取消请求',
    disconnect: '断开连接',
    tbQuality: '画质',
    qualityTitle: '画面清晰度',
    qBest: '高清优先',
    qBalanced: '智能均衡',
    qLow: '流畅省流',
    fpsTitle: '帧率上限',
    tbFit: '适应窗口',
    tbOriginal: '原始比例',
    tbAudioOn: '声音已开',
    tbAudioOff: '已静音',
    tbKeys: '快捷键',
    keysSend: '发送组合键',
    keyModeTitle: '输入模式',
    keyModeMap: '键位映射',
    keyModeTranslate: '字符直传',
    tbClip: '剪贴板',
    tbShot: '截屏',
    tbFullscreen: '全屏',
    tbExitFullscreen: '退出全屏',
    clipRemoteLabel: '远端剪贴板内容',
    clipCopyLocal: '复制到本机',
    clipSendLabel: '发送文字到远端剪贴板',
    clipSendBtn: '发送到远端',
    footerHome: '返回官网',
    footerGuide: '使用步骤',
    footerSource: '网页端源码',
    footerLicense: '开源许可',
    capHttpsOk: 'HTTPS 安全上下文已就绪',
    capHttpsWarn: '非 HTTPS 环境（仅 localhost 可用）',
    capVideoOk: '浏览器支持 WebCodecs 视频解码',
    relay: '中继',
    requestedRate: '请求帧率',
    decodeQueue: '解码队列峰值',
    decodeTime: '平均解码耗时',
    roundTrip: '网络往返时间',
    capVideoWarn: '浏览器不支持 WebCodecs 视频解码',
    capEncryption: '端到端加密',
    errInvalidId: '请输入完整的数字设备码（6–16 位）。',
    errNoVideo: '请用最新版 Safari、Chrome 或 Edge 通过 HTTPS 打开此页。当前浏览器无法解码画面。',
    errTransport: '无法连接中继，请检查网络和连接线路后重试。',
    errIdentity: '身份验证未通过。请核对设备码和服务器公钥，确认无误后再连接。',
    errRateLimit: '尝试次数过多，请稍后再试。',
    errApproval: '请向对方索取有效验证码，或请对方在电脑上允许连接。',
    errScreen: '远端暂无可用画面，请对方检查显示器和屏幕访问权限。',
    errUnsupported: '对方暂不支持网页中继，请更新被控端或使用电脑客户端。',
    statusRequesting: '正在请求连接…',
    statusWaiting: '等待对方允许本次连接…',
    statusApproved: '对方已允许，正在接收画面…',
    statusConnected: '已连接',
    statusEnded: '连接已结束。',
    statusRemoteEnded: '对方已结束会话。',
    statusTimedOut: '长时间未收到对方响应，连接已超时。请检查双方网络后重新连接。',
    statusInterrupted: '网络连接中断。设备码已保留，请重新输入验证码或请求对方允许。',
    statusSessionError: '会话数据异常，连接已关闭。请核对设备后重新连接。',
    statusOffline: '网络已断开，正在等待恢复…',
    statusResuming: '网络已恢复，正在刷新画面…',
    rttP95: '近 30 秒往返延迟 P95',
    rttJitter: '延迟波动',
    targetRate: '目标码率',
    statusVideoFatal: '浏览器无法显示远程画面，连接已结束。',
    statusFailedPrefix: '连接未完成。',
    errOffline: '对方设备不在线或设备码不存在，请确认对方已打开 YoriDesk。',
    errRejected: '对方拒绝了本次连接请求，或验证码不正确。',
    errTimeout: '连接超时，请检查双方网络后重试。',
    errPublicAuth: '公共服务器要求重新登录。请在上方选择登录方式，授权后再连接。',
    signInFirst: '请先登录公共线路',
    accountTitle: 'RustDesk 公共线路',
    keepLogin: '在此设备上保持登录',
    accountPersonal: '请选择登录方式。共用设备请取消勾选。',
    accountRemembered: '已在此设备上保持登录。每次远控仍需验证。',
    accountTemporary: '此设备无法保存登录，仅本次有效。',
    accountReady: '连接前，请选择一种方式登录。登录仅在本页有效。',
    accountStarting: '正在获取授权链接…',
    accountWaiting: '请在新窗口完成授权，然后返回本页。',
    accountSuccess: '已登录，仍需对方允许或提供验证码。',
    accountFailed: '登录未完成。请重试或换一种登录方式。若账号需要额外验证，请使用 Windows 客户端。',
    accountExpired: '授权已超时，请重新登录。',
    authLink: '打开授权页',
    cancelLogin: '取消登录',
    signOut: '退出登录',
    errWrongCode: '验证码不正确，请核对后重试。',
    errTwoFactor: '这台电脑要求两步验证，请改用 Windows 客户端连接。',
    toastClipCopied: '已复制到本机剪贴板',
    toastClipSent: '已发送到远端剪贴板',
    toastClipEmpty: '请输入要发送的文字',
    toastShotSaved: '已保存远程画面截图',
    toastKeySent: '已发送快捷键',
    toastQualityUpdated: '画质参数已更新',
    monitorLabel: '屏幕',
  },
  ja: {
    pageTitle: 'Web 操作 · YoriDesk',
    brand: 'YoriDesk',
    badge: 'Web 操作',
    title: 'リモート PC に接続',
    subtitle: '相手のサポート画面に表示されるデバイス ID をすべて入力してください。',
    subtitleSelf: '相手 PC の YoriDesk で「サポートを開始」を開き、デバイス ID を入力してください。',
    deviceLabel: '相手のデバイス ID',
    deviceHint: '9 桁、従来の ID も有効',
    passwordLabel: '認証コード（任意）',
    passwordHint: '空欄の場合は相手側で「許可」を押します',
    passwordPlaceholder: '空欄で相手側の承認をリクエスト',
    connectBtn: '接続をリクエスト',
    connectingBtn: '接続中…',
    recentTitle: '最近の接続',
    clearRecent: '履歴をクリア',
    serverSummary: '接続回線と独自サーバー',
    modePublic: '標準の公開回線',
    modeCustom: '独自 WSS サーバー',
    pillPublic: '公開回線',
    pillCustom: '独自回線',
    publicNote: '公開サーバーは RustDesk が提供し、ログインはこのページでのみ有効です。独自サーバーの場合は両方の端末で同じサーバーを使ってください。',
    customGatewayLabel: 'WSS ゲートウェイ URL',
    customKeyLabel: 'サーバー公開鍵（Ed25519 Key）',
    saveServer: 'サーバー設定を保存',
    savedServer: '独自サーバー設定を保存しました',
    invalidGateway: '有効な https:// URL を入力してください',
    invalidKey: '公開鍵は 44 文字の Base64（末尾 =）で入力してください',
    idlePublic: '相手側で YoriDesk を開き、リモート操作を許可してください。',
    idleSelf: '接続先 PC は YoriDesk Web サービスに接続している必要があります。',
    cancelRequest: 'リクエストをキャンセル',
    disconnect: '切断',
    tbQuality: '画質',
    qualityTitle: '画質プリセット',
    qBest: '高画質',
    qBalanced: 'バランス',
    qLow: '低遅延・軽量',
    fpsTitle: '最大フレームレート',
    tbFit: '画面に合わせる',
    tbOriginal: '等倍 (1:1)',
    tbAudioOn: '音声オン',
    tbAudioOff: 'ミュート中',
    tbKeys: 'ショートカット',
    keysSend: '特殊キーを送信',
    keyModeTitle: '入力モード',
    keyModeMap: 'キーマップ',
    keyModeTranslate: '文字変換',
    tbClip: 'クリップボード',
    tbShot: 'スクショ',
    tbFullscreen: '全画面',
    tbExitFullscreen: '全画面終了',
    clipRemoteLabel: 'リモート側クリップボード',
    clipCopyLocal: '手元にコピー',
    clipSendLabel: 'リモート側へテキストを送信',
    clipSendBtn: 'リモートへ送信',
    footerHome: '公式サイト',
    footerGuide: '接続ガイド',
    footerSource: 'Web ソースコード',
    footerLicense: 'ライセンス',
    capHttpsOk: 'HTTPS セキュア環境 OK',
    capHttpsWarn: '非 HTTPS 環境（localhost のみ動作）',
    capVideoOk: 'WebCodecs 動画デコード対応',
    relay: 'リレー',
    requestedRate: '要求フレームレート',
    decodeQueue: 'デコード待ち時間の最大値',
    decodeTime: '平均デコード時間',
    roundTrip: 'ネットワーク往復時間',
    capVideoWarn: 'WebCodecs 非対応ブラウザ',
    capEncryption: 'エンドツーエンド暗号化',
    errInvalidId: '6〜16 桁の数字デバイス ID を入力してください。',
    errNoVideo: '最新の Safari、Chrome、Edge で HTTPS 経由で開いてください。映像をデコードできません。',
    errTransport: '中継に接続できません。ネットワークと接続先を確認してください。',
    errIdentity: '認証に失敗しました。デバイス ID とサーバーの公開鍵を確認してください。',
    errRateLimit: '試行回数が多すぎます。しばらく待ってから再試行してください。',
    errApproval: '有効な確認コードを取得するか、相手に接続の許可を依頼してください。',
    errScreen: '相手側の画面と画面共有権限を確認してください。',
    errUnsupported: '相手側を更新するか、PC 版をご利用ください。',
    statusRequesting: '接続をリクエストしています…',
    statusWaiting: '相手側で「許可」が押されるのを待っています…',
    statusApproved: '許可されました。映像を受信しています…',
    statusConnected: '接続済み',
    statusEnded: '接続を終了しました。',
    statusRemoteEnded: '相手がセッションを終了しました。',
    statusTimedOut: '相手からの応答がなく、タイムアウトしました。双方のネットワークを確認して再接続してください。',
    statusInterrupted: '通信が途切れました。デバイス ID は保持されています。確認コードを再入力するか、相手に許可を求めてください。',
    statusSessionError: 'セッションデータに異常があるため切断しました。接続先を確認して再接続してください。',
    statusOffline: 'ネットワークの復旧を待っています…',
    statusResuming: 'ネットワークが復旧しました。画面を更新しています…',
    rttP95: '直近30秒の往復時間 P95',
    rttJitter: '遅延の揺れ',
    targetRate: '目標ビットレート',
    statusVideoFatal: 'リモート映像を表示できないため接続を終了しました。',
    statusFailedPrefix: '接続できませんでした。',
    errOffline: '対象デバイスがオフラインか、ID が存在しません。',
    errRejected: '相手側で拒否されたか、パスワードが一致しません。',
    errTimeout: '接続がタイムアウトしました。ネットワークを確認して再試行してください。',
    errPublicAuth: '公開サーバーへの再ログインが必要です。上で認証してから再接続してください。',
    signInFirst: '先にログインしてください',
    accountTitle: 'RustDesk 公開サーバー',
    keepLogin: 'この端末でログイン状態を保持',
    accountPersonal: 'ログイン方法を選んでください。共用端末ではチェックを外してください。',
    accountRemembered: 'この端末でログイン状態を保持しています。接続には相手の承認または確認コードが必要です。',
    accountTemporary: 'この端末ではログイン状態を保存できません。今回のみ有効です。',
    accountReady: '接続前にログインしてください。このページでのみ有効です。',
    accountStarting: '認証リンクを取得中…',
    accountWaiting: '新しいウィンドウで認証し、このページに戻ってください。',
    accountSuccess: 'ログイン済み。接続には相手の承認または確認コードが必要です。',
    accountFailed: 'ログインできません。再試行するか、別の方法をお試しください。追加認証には Windows 版をご利用ください。',
    accountExpired: '認証がタイムアウトしました。もう一度ログインしてください。',
    authLink: '認証ページを開く',
    cancelLogin: 'キャンセル',
    signOut: 'ログアウト',
    errWrongCode: '確認コードが一致しません。',
    errTwoFactor: 'この PC は二段階認証が必要です。Windows 版を使ってください。',
    toastClipCopied: 'クリップボードにコピーしました',
    toastClipSent: 'リモート側へ送信しました',
    toastClipEmpty: '送信するテキストを入力してください',
    toastShotSaved: 'スクリーンショットを保存しました',
    toastKeySent: 'ショートカットを送信しました',
    toastQualityUpdated: '画質設定を更新しました',
    monitorLabel: 'モニター',
  },
  en: {
    pageTitle: 'Web Control · YoriDesk',
    brand: 'YoriDesk',
    badge: 'Web Control',
    title: 'Connect to Remote PC',
    subtitle: 'Enter the full device ID shown on the remote PC.',
    subtitleSelf: 'Open Start Assistance in YoriDesk on the remote PC and enter its Device ID below.',
    deviceLabel: 'Partner Device ID',
    deviceHint: '9 digits or legacy ID',
    passwordLabel: 'Verification code (optional)',
    passwordHint: 'Leave blank to request on-screen approval',
    passwordPlaceholder: 'Leave empty for host approval prompt',
    connectBtn: 'Request Connection',
    connectingBtn: 'Connecting…',
    recentTitle: 'Recent Devices',
    clearRecent: 'Clear',
    serverSummary: 'Connection Line & Custom Server',
    modePublic: 'Public Relay',
    modeCustom: 'Self-Hosted WSS',
    pillPublic: 'Public Line',
    pillCustom: 'Custom WSS',
    publicNote: 'RustDesk provides the public service. Sign-in lasts only for this page. For self-hosting, connect both devices to the same server.',
    customGatewayLabel: 'WSS Gateway Origin',
    customKeyLabel: 'Server Public Key (Ed25519)',
    saveServer: 'Save Server Settings',
    savedServer: 'Custom server saved',
    invalidGateway: 'Enter a valid https:// gateway URL',
    invalidKey: 'Public key must be 44-char Base64 ending with =',
    idlePublic: 'Make sure the host has opened YoriDesk and enabled remote assistance.',
    idleSelf: 'The host PC must be connected to your YoriDesk web service.',
    cancelRequest: 'Cancel Request',
    disconnect: 'Disconnect',
    tbQuality: 'Quality',
    qualityTitle: 'Image Quality',
    qBest: 'Best Quality',
    qBalanced: 'Balanced',
    qLow: 'Low Latency',
    fpsTitle: 'Max Frame Rate',
    tbFit: 'Fit Screen',
    tbOriginal: 'Original 1:1',
    tbAudioOn: 'Audio On',
    tbAudioOff: 'Muted',
    tbKeys: 'Shortcuts',
    keysSend: 'Send Key Combo',
    keyModeTitle: 'Keyboard Mode',
    keyModeMap: 'Map Mode',
    keyModeTranslate: 'Translate Mode',
    tbClip: 'Clipboard',
    tbShot: 'Screenshot',
    tbFullscreen: 'Fullscreen',
    tbExitFullscreen: 'Exit Fullscreen',
    clipRemoteLabel: 'Remote Clipboard',
    clipCopyLocal: 'Copy to Local',
    clipSendLabel: 'Send Text to Remote Clipboard',
    clipSendBtn: 'Send to Remote',
    footerHome: 'Home',
    footerGuide: 'Guide',
    footerSource: 'Web Source',
    footerLicense: 'License',
    capHttpsOk: 'HTTPS secure context ready',
    capHttpsWarn: 'Non-HTTPS context (localhost only)',
    capVideoOk: 'WebCodecs video decoding supported',
    relay: 'Relay',
    requestedRate: 'Requested rate',
    decodeQueue: 'Peak decode queue wait',
    decodeTime: 'Average decode time',
    roundTrip: 'Network round trip',
    capVideoWarn: 'WebCodecs VideoDecoder unsupported',
    capEncryption: 'End-to-end encryption',
    errInvalidId: 'Please enter a valid 6–16 digit Device ID.',
    errNoVideo: 'Video decoding is unavailable. Open this page over HTTPS in a recent Safari, Chrome or Edge browser.',
    errTransport: 'Cannot reach the relay. Check your network and connection route, then try again.',
    errIdentity: 'Identity verification failed. Verify the device ID and server public key before reconnecting.',
    errRateLimit: 'Too many attempts. Please wait before trying again.',
    errApproval: 'Ask for a valid code or ask the other person to approve the connection.',
    errScreen: 'No remote screen is available. Check the display and screen sharing permissions on the other PC.',
    errUnsupported: 'This device cannot use web relay. Update the remote app or use the desktop client.',
    statusRequesting: 'Requesting connection…',
    statusWaiting: 'Waiting for host approval…',
    statusApproved: 'Approved, receiving remote desktop…',
    statusConnected: 'Connected',
    statusEnded: 'Connection ended.',
    statusRemoteEnded: 'The other device ended the session.',
    statusTimedOut: 'The other device stopped responding. Check both networks and reconnect.',
    statusInterrupted: 'Connection interrupted. The device ID is still here. Re-enter the code or request approval.',
    statusSessionError: 'Invalid session data. The connection was closed. Check the device before reconnecting.',
    statusOffline: 'Offline. Waiting for the network…',
    statusResuming: 'Back online. Refreshing the screen…',
    rttP95: '30 s RTT P95',
    rttJitter: 'RTT variation',
    targetRate: 'Target bitrate',
    statusVideoFatal: 'Browser could not render remote video. Connection ended.',
    statusFailedPrefix: 'Connection failed. ',
    errOffline: 'Target device is offline or the ID does not exist.',
    errRejected: 'Connection was declined by the host or password was rejected.',
    errTimeout: 'Connection timed out. Check both networks and try again.',
    errPublicAuth: 'Sign in to the public service above and try connecting again.',
    signInFirst: 'Sign in to connect',
    accountTitle: 'RustDesk public service',
    keepLogin: 'Stay signed in on this device',
    accountPersonal: 'Choose how to sign in. Uncheck the box on a shared device.',
    accountRemembered: 'Signed in on this device. Connections still require approval or a code.',
    accountTemporary: 'This device cannot save your sign-in. It will last only for this session.',
    accountReady: 'Sign in before connecting. You stay signed in only on this page.',
    accountStarting: 'Requesting a sign-in link…',
    accountWaiting: 'Finish signing in in the new window, then return here.',
    accountSuccess: 'Signed in. The host must still approve or provide a code.',
    accountFailed: 'Could not sign in. Retry or choose another provider. For extra verification, use the Windows app.',
    accountExpired: 'Sign-in timed out. Please try again.',
    authLink: 'Open sign-in page',
    cancelLogin: 'Cancel sign-in',
    signOut: 'Sign out',
    errWrongCode: 'Incorrect verification code. Check the code and try again.',
    errTwoFactor: 'This PC requires two-factor authentication. Use the Windows app.',
    toastClipCopied: 'Copied to local clipboard',
    toastClipSent: 'Sent to remote clipboard',
    toastClipEmpty: 'Enter text to send first',
    toastShotSaved: 'Screenshot downloaded',
    toastKeySent: 'Shortcut sent',
    toastQualityUpdated: 'Quality settings updated',
    monitorLabel: 'Display',
  },
};

function detectLang() {
  try {
    if (isPublicDemo) {
      const selected = localStorage.getItem(SITE_LANG_KEY);
      if (Object.hasOwn(I18N, selected)) return selected;
    }
    // Keep the previous controller preference for bookmarks and self-hosted pages.
    const saved = localStorage.getItem(LANG_KEY);
    if (Object.hasOwn(I18N, saved)) return saved;
  } catch { /* ignore */ }
  const nav = (navigator.language || '').toLowerCase();
  if (nav.startsWith('ja')) return 'ja';
  if (nav.startsWith('zh')) return 'zh-cn';
  if (nav.startsWith('en')) return 'en';
  return 'zh-cn';
}

let lang = detectLang();
const t = key => (I18N[lang] && I18N[lang][key]) || I18N['zh-cn'][key] || key;

let current;
let phoneHome;
let qualitySetting = { quality: 'balanced', fps: 60 };
let keyboardMode = 'map';
let scaleOriginal = false;
let activeDrawer = null; // 'clip' | null
let toastTimer;

const form = get('connect-form');
const deviceInput = get('device');
const passwordInput = get('password');
const statusEl = get('status');
const controlsEl = get('controls');
const endBtn = get('end');
const screenEl = get('screen');

function showToast(msg) {
  const el = get('session-toast');
  if (!el) return;
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2200);
}

function setStatus(message, tone = 'idle') {
  statusEl.textContent = message;
  phoneHome?.status(message === t('idlePublic') || message === t('idleSelf'));
  controlsEl.classList.toggle('is-waiting', tone === 'waiting');
  controlsEl.classList.toggle('is-error', tone === 'error');
}

/* Server settings (public-demo mode supports switching between public relay & custom WSS) */
function loadServerPrefs() {
  try {
    const raw = localStorage.getItem(SERVER_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && (parsed.mode === 'public' || parsed.mode === 'custom')) return parsed;
    }
  } catch { /* ignore */ }
  return { mode: 'public', gatewayOrigin: '', publicKey: '' };
}

let serverPrefs = loadServerPrefs();

// Only the installed phone app can remember a public login. A browser tab
// always owns a separate, memory-only login, including on the same phone.
const phoneApp = installedMobile(app, isPublicDemo);
const loginStore = phoneApp ? mobileLoginStore() : null;
let keepLogin;
let validation;
let lastCheck = 0;
let account;
let pendingLogin;
let accountMessage = 'accountReady';
const onPublicRoute = () => isPublicDemo && serverPrefs.mode === 'public';

function renderAccount() {
  if (!isPublicDemo) return;
  const visible = onPublicRoute();
  get('account').hidden = !visible;
  if (keepLogin) keepLogin.parentElement.hidden = !!(account || pendingLogin);
  const message = accountMessage === 'accountReady' && phoneApp
    ? (keepLogin ? 'accountPersonal' : 'accountTemporary') : accountMessage;
  get('account-status').textContent = t(message);
  get('account-status').className = account ? 'success' :
    ['accountFailed', 'accountExpired', 'errPublicAuth'].includes(accountMessage) ? 'error' : '';
  get('providers').hidden = !!(account || pendingLogin);
  get('cancel-login').hidden = !pendingLogin;
  get('sign-out').hidden = !account;
  const link = get('authorize');
  link.hidden = !pendingLogin?.url;
  if (pendingLogin?.url) link.href = pendingLogin.url;
  else link.removeAttribute('href');
  if (!current) {
    get('start').disabled = !!pendingLogin && !phoneHome;
    get('start').formNoValidate = visible && !account;
    get('start').textContent = t(visible && !account ? 'signInFirst' : 'connectBtn');
  }
  phoneHome?.account({
    custom: !visible, signedIn: !!account, pending: !!pendingLogin,
    busy: !!current, expired: accountMessage === 'errPublicAuth',
  });
}

function resetAccount(message = 'accountReady') {
  validation?.abort();
  if (account?.saveId) loginStore.forget(account.saveId);
  pendingLogin?.controller.abort();
  pendingLogin = undefined;
  if (account && (!account.saveId || message !== 'errPublicAuth')) endLogin(account).catch(() => {});
  account = undefined;
  accountMessage = message;
  passwordInput.value = '';
  passwordInput.type = 'password';
  renderAccount();
}

// Restoring a login never initiates a remote connection. Only check the
// official account endpoint, and ignore stale replies after logout or a switch.
function checkSavedLogin(force = false) {
  if (!account?.saveId || current || !onPublicRoute()) return;
  if (!loginStore.valid(account)) {
    resetAccount('errPublicAuth');
    return;
  }
  if (!navigator.onLine || document.hidden || (!force && Date.now() - lastCheck < 5 * 60 * 1000)) return;
  lastCheck = Date.now();
  validation?.abort();
  validation = new AbortController();
  const { signal } = validation;
  const identity = account;
  loginRejected(identity, signal).then(rejected => {
    if (rejected && !signal.aborted && account === identity && !current) resetAccount('errPublicAuth');
  });
}

async function signIn(provider) {
  if (!onPublicRoute() || pendingLogin || current || account) return;
  const attempt = { controller: new AbortController(), remember: keepLogin?.checked };
  const { signal } = attempt.controller;
  pendingLogin = attempt;
  accountMessage = 'accountStarting';
  setStatus(t('idlePublic'));
  renderAccount();
  // Open synchronously for browsers that block popups after an await.
  // A regular link remains available even when popups are blocked.
  let popup;
  try {
    popup = window.open('about:blank', '_blank');
    if (popup) popup.opener = null;
  } catch { popup = null; }
  const timeout = setTimeout(() => {
    if (pendingLogin === attempt) resetAccount('accountExpired');
  }, 180000);
  try {
    const challenge = await beginLogin(provider, signal);
    signal.throwIfAborted();
    attempt.url = challenge.url;
    accountMessage = 'accountWaiting';
    renderAccount();
    try { popup?.location.replace(challenge.url); } catch { /* use the link */ }
    while (!signal.aborted) {
      await new Promise(resolve => setTimeout(resolve, 2000));
      signal.throwIfAborted();
      const identity = await queryLogin(challenge, signal);
      signal.throwIfAborted();
      if (!identity) continue;
      const saved = attempt.remember && await loginStore.save(identity, signal);
      if (signal.aborted) {
        if (saved) loginStore.forget(identity.saveId);
        endLogin(identity).catch(() => {});
        return;
      }
      account = identity;
      lastCheck = Date.now();
      pendingLogin = undefined;
      accountMessage = saved ? 'accountRemembered' : attempt.remember ? 'accountTemporary' : 'accountSuccess';
      if (attempt.remember && !saved) showToast(t('accountTemporary'));
      renderAccount();
      if (phoneHome) phoneHome.afterLogin();
      else (deviceInput.value ? passwordInput : deviceInput).focus();
      return;
    }
  } catch {
    if (pendingLogin === attempt) resetAccount('accountFailed');
  } finally {
    clearTimeout(timeout);
    if (!attempt.url) popup?.close();
  }
}

if (isPublicDemo) {
  if (loginStore) {
    const label = document.createElement('label');
    label.className = 'keep-login';
    label.innerHTML = '<input type="checkbox" id="keep-login"><span data-i18n="keepLogin"></span>';
    keepLogin = label.firstElementChild;
    keepLogin.checked = loginStore.enabled;
    keepLogin.onchange = () => { loginStore.enabled = keepLogin.checked; };
    const signOut = get('sign-out');
    signOut.className = 'btn btn-soft';
    get('account').append(label, signOut);
    window.addEventListener('storage', event => {
      if (event.key === loginStore.referenceKey || event.key === null) checkSavedLogin();
    });
    window.addEventListener('pageshow', event => { if (event.persisted) checkSavedLogin(true); });
    window.addEventListener('online', () => checkSavedLogin(true));
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) checkSavedLogin();
    });
  }
  for (const button of document.querySelectorAll('[data-provider]')) {
    button.onclick = () => signIn(button.dataset.provider);
  }
  get('cancel-login').onclick = () => resetAccount();
  get('sign-out').onclick = () => resetAccount();
}

function saveServerPrefs(next) {
  if (current) return;
  if (next.mode !== serverPrefs.mode) {
    resetAccount();
    setStatus(t(next.mode === 'public' ? 'idlePublic' : 'idleSelf'));
  }
  serverPrefs = next;
  try { localStorage.setItem(SERVER_KEY, JSON.stringify(serverPrefs)); } catch { /* ignore */ }
  renderServerPanel();
}

function renderServerPanel() {
  if (!isPublicDemo || !get('server-panel')) return;
  renderAccount();
  const custom = serverPrefs.mode === 'custom';
  get('mode-public').classList.toggle('active', !custom);
  get('mode-custom').classList.toggle('active', custom);
  get('server-public-note').hidden = custom;
  get('server-custom-fields').hidden = !custom;
  get('server-current-pill').textContent = custom ? t('pillCustom') : t('pillPublic');
  if (get('custom-gateway') && !get('custom-gateway').value && serverPrefs.gatewayOrigin) {
    get('custom-gateway').value = serverPrefs.gatewayOrigin;
  }
  if (get('custom-key') && !get('custom-key').value && serverPrefs.publicKey) {
    get('custom-key').value = serverPrefs.publicKey;
  }
}

/* Recent devices */
function loadRecent() {
  try {
    const arr = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    if (Array.isArray(arr)) return arr.filter(x => typeof x === 'string' && /^\d{6,16}$/.test(x)).slice(0, 6);
  } catch { /* ignore */ }
  return [];
}

function saveRecent(peerId) {
  const list = [peerId, ...loadRecent().filter(x => x !== peerId)].slice(0, 6);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(list)); } catch { /* ignore */ }
  renderRecent();
}

function renderRecent() {
  if (phoneHome) return phoneHome.devices();
  const wrap = get('recent-wrap');
  const listEl = get('recent-list');
  if (!wrap || !listEl) return;
  const list = loadRecent();
  wrap.hidden = list.length === 0;
  listEl.replaceChildren();
  for (const id of list) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'recent-chip';
    chip.textContent = formatDeviceId(id);
    chip.onclick = () => {
      deviceInput.value = formatDeviceId(id);
      updateClearButton();
      deviceInput.focus();
    };
    listEl.appendChild(chip);
  }
}

/* Capability badges */
function renderCapabilities() {
  const strip = get('cap-strip');
  if (!strip) return;
  const items = [
    { ok: window.isSecureContext, text: window.isSecureContext ? t('capHttpsOk') : t('capHttpsWarn') },
    { ok: typeof window.VideoDecoder === 'function', text: typeof window.VideoDecoder === 'function' ? t('capVideoOk') : t('capVideoWarn') },
    { ok: true, text: t('capEncryption') },
  ];
  strip.replaceChildren();
  for (const item of items) {
    const span = document.createElement('span');
    span.className = 'cap-item' + (item.ok ? '' : ' warn');
    const dot = document.createElement('span');
    dot.className = 'cap-dot';
    span.append(dot, document.createTextNode(item.text));
    strip.appendChild(span);
  }
}

/* Language switching */
function applyLanguage(next, persist = false) {
  lang = Object.hasOwn(I18N, next) ? next : 'zh-cn';
  document.documentElement.lang = lang === 'zh-cn' ? 'zh-CN' : lang;
  document.title = t('pageTitle');
  phoneHome?.language(lang);
  if (persist) {
    try { localStorage.setItem(isPublicDemo ? SITE_LANG_KEY : LANG_KEY, lang); } catch { /* ignore */ }
  }
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    if (key && I18N[lang][key]) el.textContent = I18N[lang][key];
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    const key = el.getAttribute('data-i18n-placeholder');
    if (key && I18N[lang][key]) el.setAttribute('placeholder', I18N[lang][key]);
  });
  document.querySelectorAll('.lang-btn').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-set-lang') === lang);
  });
  if (!current) {
    setStatus(onPublicRoute() ? t('idlePublic') : t('idleSelf'), 'idle');
    endBtn.textContent = t('cancelRequest');
  } else if (current.session) {
    endBtn.textContent = t('disconnect');
  }
  updateFitButton();
  updateAudioButton();
  updateFullscreenButton();
  renderServerPanel();
  renderCapabilities();
}

function updateClearButton() {
  const clearBtn = get('clear-device');
  if (clearBtn) clearBtn.hidden = !deviceInput.value;
}

/* Connection endpoint builders */
function buildCustomConnection(gatewayOrigin, publicKey) {
  let gateway;
  try {
    gateway = new URL(gatewayOrigin.trim());
  } catch {
    throw Error(t('invalidGateway'));
  }
  if (gateway.origin !== gatewayOrigin.trim().replace(/\/+$/, '') ||
      (gateway.protocol !== 'https:' && gateway.origin !== location.origin)) {
    throw Error(t('invalidGateway'));
  }
  const cleanKey = publicKey.trim();
  if (!/^[a-zA-Z0-9+/]{43}=$/.test(cleanKey)) {
    throw Error(t('invalidKey'));
  }
  return {
    idServer: gateway.hostname,
    serverKey: cleanKey,
    endpoint(url) {
      const port = new URL(url).port;
      if (!['21118', '21119'].includes(port)) throw Error('Invalid service port');
      const target = new URL(port === '21118' ? '/ws/id' : '/ws/relay', gateway.origin);
      target.protocol = gateway.protocol === 'https:' ? 'wss:' : 'ws:';
      return target.href;
    },
  };
}

function buildPublicConnection() {
  return {
    idServer: PUBLIC_ID_SERVER,
    myId: account.id,
    token: account.token,
    serverKey: PUBLIC_SERVER_KEY,
    endpoint(url) {
      const addr = new URL(url);
      if (addr.port === '21118' && addr.hostname === PUBLIC_ID_SERVER) {
        return 'wss://' + PUBLIC_ID_SERVER + '/ws/id';
      }
      if (addr.port === '21119' && addr.hostname.endsWith('.rustdesk.com')) {
        return 'wss://' + addr.hostname + '/ws/relay';
      }
      throw Error('Unsupported relay host: ' + addr.hostname);
    },
  };
}

async function resolveConnection() {
  if (isPublicDemo) {
    if (serverPrefs.mode === 'custom') {
      return buildCustomConnection(serverPrefs.gatewayOrigin, serverPrefs.publicKey);
    }
    return buildPublicConnection();
  }
  const response = await fetch('./config.json', { cache: 'no-store' });
  if (!response.ok) throw Error('连接服务未配置');
  const { publicKey, gatewayOrigin = location.origin } = await response.json();
  return buildCustomConnection(gatewayOrigin, publicKey);
}

function formatErrorMessage(error) {
  if ([t('invalidKey'), t('invalidGateway')].includes(error?.message)) return error.message;
  return t(connectionError(error));
}

/* Session toolbar & drawer helpers */
function closePopovers() {
  const qm = get('quality-menu');
  const km = get('keys-menu');
  if (qm) qm.hidden = true;
  if (km) km.hidden = true;
}

function setDrawer(kind) {
  const drawer = get('side-drawer');
  const clipPane = get('clip-pane');
  if (!drawer) return;
  if (activeDrawer === kind) kind = null;
  activeDrawer = kind;
  drawer.hidden = !kind;
  clipPane.hidden = kind !== 'clip';
  get('clip-btn')?.classList.toggle('active', kind === 'clip');
  if (kind === 'clip') {
    get('drawer-title').textContent = t('tbClip');
    get('clip-dot').hidden = true;
  }
}

function updateFitButton() {
  const btn = get('fit-btn');
  if (!btn) return;
  btn.textContent = scaleOriginal ? t('tbOriginal') : t('tbFit');
  btn.classList.toggle('active', scaleOriginal);
  screenEl.classList.toggle('scale-original', scaleOriginal);
}

function updateAudioButton() {
  const btn = get('audio-btn');
  if (!btn) return;
  btn.disabled = Boolean(current?.audioUnavailable);
  const muted = Boolean(current?.muted);
  btn.textContent = muted ? t('tbAudioOff') : t('tbAudioOn');
  btn.classList.toggle('active', !muted && Boolean(current?.session));
}

function updateFullscreenButton() {
  const btn = get('fs-btn');
  if (!btn) return;
  btn.textContent = document.fullscreenElement ? t('tbExitFullscreen') : t('tbFullscreen');
}

function updateStatsText(run) {
  const el = get('session-stats');
  if (!el || current !== run) return;
  const parts = [t('relay')];
  const details = [`${t('requestedRate')}  ${run.rate.fps} fps`];
  if (run.videoStats) {
    details.push(`${t('decodeQueue')}  ${Math.round(run.queuePeakMs)} ms`);
    details.push(`${t('decodeTime')}  ${Math.round(run.videoStats.decodeMs)} ms`);
    if (run.videoStats.width && run.videoStats.height) {
      parts.push(`${run.videoStats.width}×${run.videoStats.height}`);
    }
    if (typeof run.videoStats.fps === 'number') {
      parts.push(`${Math.round(run.videoStats.fps)} fps`);
    }
    if (run.videoStats.codec) {
      parts.push(String(run.videoStats.codec).toUpperCase());
    }
  }
  const rtt = run.live.network.current;
  run.phone?.status(rtt);
  if (rtt) {
    parts.push(`RTT ${rtt} ms`);
    details.push(`${t('roundTrip')}  ${rtt} ms`);
    const target = run.live.network.targetKbps;
    if (target) details.push(`${t('targetRate')}  ${target} kbps`);
    const stats = run.live.network.stats;
    if (stats) {
      details.push(`${t('rttP95')}  ${stats.p95} ms`, `${t('rttJitter')}  ${stats.jitter} ms`);
    }
  }
  el.textContent = parts.join(' · ');
  el.title = details.join('\n');
}

function populateDisplays(run) {
  const sel = get('display-select');
  if (!sel || !run.session) return;
  const displays = run.session.peerInfo.displays || [];
  sel.replaceChildren();
  if (displays.length <= 1) {
    sel.hidden = true;
    return;
  }
  displays.forEach((d, idx) => {
    const opt = document.createElement('option');
    opt.value = String(idx);
    opt.textContent = `${t('monitorLabel')} ${idx + 1} (${d.width}×${d.height})`;
    sel.appendChild(opt);
  });
  sel.value = String(run.session.peerInfo.currentDisplay ?? 0);
  sel.hidden = false;
}

/* Dock #end cleanly between pre-session controls bar and active session toolbar */
function dockEndButton(inSession) {
  if (inSession) {
    endBtn.className = 'tb-btn tb-btn-danger';
    endBtn.textContent = t('disconnect');
    endBtn.hidden = false;
    get('session-right')?.appendChild(endBtn);
  } else {
    endBtn.className = 'btn btn-soft';
    endBtn.textContent = t('cancelRequest');
    endBtn.hidden = true;
    controlsEl.appendChild(endBtn);
  }
}

function finish(run, message, tone = 'idle') {
  if (current !== run) return;
  clearTimeout(run.pathTimer);
  run.phone?.dispose();
  run.disposeBar?.();
  current = undefined;
  clearTimeout(toastTimer);
  get('session-toast').hidden = true;
  closePopovers();
  setDrawer(null);
  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  }
  run.input?.detach();
  run.session?.close();
  run.audio?.close();
  run.video?.close();
  for (const socket of run.sockets) {
    try { socket.close(); } catch { /* ignore */ }
  }
  screenEl.replaceChildren();
  document.body.classList.remove('in-session');
  get('connect').hidden = false;
  get('connect-shell').hidden = false;
  deviceInput.disabled = false;
  if (passwordInput) passwordInput.disabled = false;
  get('start').disabled = false;
  get('start').textContent = t('connectBtn');
  if (isPublicDemo) {
    get('server-panel').inert = false;
    get('account').inert = false;
    if (account?.saveId && !loginStore.valid(account)) resetAccount('errPublicAuth');
    else renderAccount();
  }
  dockEndButton(false);
  setStatus(message, tone);
  // Neither clipboard pane belongs to the next computer.
  for (const id of ['clip-remote', 'clip-send-text']) {
    const field = get(id);
    if (field) field.value = '';
  }
  get('clip-dot').hidden = true;
  get('display-select').hidden = true;
}

/* Wire static UI events */
endBtn.onclick = () => {
  if (current?.phone) current.phone.confirmEnd();
  else if (current) finish(current, t('statusEnded'), 'idle');
};
window.addEventListener('offline', () => {
  const run = current;
  if (!run?.session || run.offline) return;
  run.offline = true;
  if (phoneHome) {
    clearTimeout(run.pathTimer);
    run.phone?.networkOffline(true);
    run.input?.setEnabled(false);
  }
  run.live.network.reset();
  updateStatsText(run);
  if (!phoneHome) showToast(t('statusOffline'));
});

function refreshPath(run) {
  if (current !== run || run.offline || !run.session) return;
  if (phoneHome) {
    clearTimeout(run.pathTimer);
    if (document.hidden) {
      run.needsRefresh = true;
      return;
    }
    run.needsRefresh = false;
  }
  run.rate.resetPath();
  run.live.resume();
  updateStatsText(run);
}
window.addEventListener('online', () => {
  const run = current;
  if (!run?.session || !run.offline) return;
  run.offline = false;
  if (phoneHome) {
    run.phone?.networkOffline(false);
    run.input?.setEnabled(true);
  }
  refreshPath(run);
  if (!run.needsRefresh) showToast(t('statusResuming'));
});
// Some mobile browsers switch between Wi-Fi and cellular without going offline.
// Ignore bandwidth fluctuations, and combine rapid path changes into one refresh.
if (app === 'mobile' && navigator.connection) {
  const connection = navigator.connection;
  let route = connection.type || connection.effectiveType;
  connection.addEventListener?.('change', () => {
    const next = connection.type || connection.effectiveType;
    if (route === next) return;
    route = next;
    const run = current;
    if (!run?.phone || run.offline || !next || next === 'none') return;
    clearTimeout(run.pathTimer);
    run.pathTimer = setTimeout(() => refreshPath(run), 400);
  });
}
// Restore only the existing authenticated session. A dead socket still goes
// through finish() and a new connection requires explicit user action.
document.addEventListener('visibilitychange', () => {
  const run = current;
  if (!run?.session) return;
  if (document.hidden) {
    run.hiddenAt = performance.now();
    if (run.phone && !run.muted) run.audio?.setMuted(true);
  } else if (run.hiddenAt !== undefined) {
    const elapsed = performance.now() - run.hiddenAt;
    run.hiddenAt = undefined;
    if (!run.muted) {
      if (run.phone) run.audio?.setMuted(false);
      run.audioPlayer?.resume();
    }
    if (elapsed >= 1000 || run.needsRefresh) refreshPath(run);
  }
});

window.addEventListener('pagehide', () => {
  if (current) finish(current, t('statusEnded'), 'idle');
  validation?.abort();
  if (!account?.saveId) return resetAccount();
  // Do not revoke a remembered login on close, even when iOS caches this page.
  passwordInput.value = '';
  passwordInput.type = 'password';
});

document.querySelectorAll('.lang-btn').forEach(btn => {
  btn.onclick = () => applyLanguage(btn.getAttribute('data-set-lang'), true);
});

deviceInput.addEventListener('input', () => {
  const formatted = formatDeviceId(deviceInput.value);
  if (deviceInput.value !== formatted) {
    deviceInput.value = formatted;
  }
  updateClearButton();
});

deviceInput.addEventListener('paste', event => {
  const text = event.clipboardData?.getData('text');
  if (!text) return;
  event.preventDefault();
  deviceInput.value = pastedDeviceId(text);
  if (!deviceInput.value) setStatus(t('errInvalidId'), 'error');
  updateClearButton();
});

get('clear-device')?.addEventListener('click', () => {
  deviceInput.value = '';
  updateClearButton();
  deviceInput.focus();
});

get('toggle-password')?.addEventListener('click', () => {
  if (!passwordInput) return;
  passwordInput.type = passwordInput.type === 'password' ? 'text' : 'password';
});

get('clear-recent')?.addEventListener('click', () => {
  try { localStorage.removeItem(RECENT_KEY); } catch { /* ignore */ }
  renderRecent();
});

if (isPublicDemo) {
  get('mode-public')?.addEventListener('click', () => {
    if (phoneHome) return phoneHome.mode(false);
    saveServerPrefs({ ...serverPrefs, mode: 'public' });
    get('server-saved-msg').textContent = '';
  });
  get('mode-custom')?.addEventListener('click', () => {
    if (phoneHome) return phoneHome.mode(true);
    saveServerPrefs({ ...serverPrefs, mode: 'custom' });
    get('server-saved-msg').textContent = '';
  });
  get('save-server')?.addEventListener('click', () => {
    const gw = get('custom-gateway').value.trim().replace(/\/+$/, '');
    const key = get('custom-key').value.trim();
    const msgEl = get('server-saved-msg');
    try {
      buildCustomConnection(gw, key);
      saveServerPrefs({ mode: 'custom', gatewayOrigin: gw, publicKey: key });
      msgEl.style.color = '#067d6c';
      msgEl.textContent = t('savedServer');
      phoneHome?.dismiss();
    } catch (e) {
      msgEl.style.color = '#b42333';
      msgEl.textContent = e.message;
    }
  });
}

/* Session toolbar interactions */
get('display-select')?.addEventListener('change', event => {
  if (!current?.session || !current.video) return;
  const idx = Number(event.target.value);
  const d = current.session.peerInfo.displays[idx];
  if (!d) return;
  current.live.switchDisplay();
  current.video.switchDisplay(idx);
  current.input?.setGeometry({ x: d.x, y: d.y, width: d.width, height: d.height });
  current.canvas?.focus();
});

get('quality-btn')?.addEventListener('click', event => {
  event.stopPropagation();
  if (current?.phone) return current.phone.panel('quality');
  const menu = get('quality-menu');
  const next = menu.hidden;
  closePopovers();
  menu.hidden = !next;
});

get('quality-menu')?.addEventListener('click', event => {
  const btn = event.target.closest('button');
  if (!btn) return;
  const q = btn.getAttribute('data-quality');
  const fps = btn.getAttribute('data-fps');
  if (q) {
    qualitySetting.quality = q;
    get('quality-menu').querySelectorAll('[data-quality]').forEach(el => {
      el.classList.toggle('selected', el.getAttribute('data-quality') === q);
    });
  }
  if (fps) {
    qualitySetting.fps = Number(fps);
    get('quality-menu').querySelectorAll('[data-fps]').forEach(el => {
      el.classList.toggle('selected', el.getAttribute('data-fps') === fps);
    });
  }
  if (current?.session) {
    try {
      if (fps) current.rate.setCap(qualitySetting.fps);
      current.session.send(qualityMessage({ quality: qualitySetting.quality, fps: current.rate.fps }));
      showToast(t('toastQualityUpdated'));
    } catch { /* ignore */ }
  }
  closePopovers();
  current?.canvas?.focus();
});

get('fit-btn')?.addEventListener('click', () => {
  if (current?.phone) return current.phone.toggleZoom();
  scaleOriginal = !scaleOriginal;
  updateFitButton();
  current?.canvas?.focus();
});

get('audio-btn')?.addEventListener('click', () => {
  if (!current?.audio) return;
  current.muted = !current.muted;
  current.audio.setMuted(current.muted);
  if (!current.muted) current.audioPlayer?.resume();
  updateAudioButton();
  current.canvas?.focus();
});

get('keys-btn')?.addEventListener('click', event => {
  event.stopPropagation();
  if (current?.phone) return current.phone.panel('keys');
  const menu = get('keys-menu');
  const next = menu.hidden;
  closePopovers();
  menu.hidden = !next;
});

get('keys-menu')?.addEventListener('click', event => {
  const btn = event.target.closest('button');
  if (!btn) return;
  const action = btn.getAttribute('data-key-action');
  const mode = btn.getAttribute('data-key-mode');
  if (action && current?.input) {
    if (action === 'cad') current.input.sendCtrlAltDel();
    else if (action === 'win') current.input.sendKeys(['MetaLeft']);
    else if (action === 'alttab') current.input.sendKeys(['AltLeft', 'Tab']);
    else if (action === 'taskmgr') current.input.sendKeys(['ControlLeft', 'ShiftLeft', 'Escape']);
    else if (action === 'lock') current.input.sendKeys(['MetaLeft', 'KeyL']);
    else if (['KeyA', 'KeyC', 'KeyV', 'KeyZ'].includes(action)) current.input.sendKeys(['ControlLeft', action]);
    showToast(t('toastKeySent'));
  }
  if (mode) {
    keyboardMode = mode;
    get('keys-menu').querySelectorAll('[data-key-mode]').forEach(el => {
      el.classList.toggle('selected', el.getAttribute('data-key-mode') === mode);
    });
    current?.input?.setKeyboardMode(mode);
  }
  closePopovers();
  current?.canvas?.focus();
});

get('clip-btn')?.addEventListener('click', () => {
  if (current?.phone) return current.phone.panel('clip');
  closePopovers();
  setDrawer('clip');
});

get('drawer-close')?.addEventListener('click', () => {
  setDrawer(null);
  current?.canvas?.focus();
});

get('clip-copy-local')?.addEventListener('click', async () => {
  const text = get('clip-remote')?.value || '';
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    showToast(t('toastClipCopied'));
  } catch {
    get('clip-remote').select();
    document.execCommand('copy');
    showToast(t('toastClipCopied'));
  }
});

get('clip-paste-send')?.addEventListener('click', () => {
  const input = get('clip-send-text');
  const text = input?.value || '';
  if (!text) {
    showToast(t('toastClipEmpty'));
    return;
  }
  if (current?.session) {
    current.session.send(textClipboardMessage(text));
    showToast(t('toastClipSent'));
  }
});

get('shot-btn')?.addEventListener('click', () => {
  if (!current?.canvas) return;
  try {
    const link = document.createElement('a');
    link.download = `YoriDesk-${current.peerId}-${Date.now()}.png`;
    link.href = current.canvas.toDataURL('image/png');
    link.click();
    showToast(t('toastShotSaved'));
  } catch { /* ignore */ }
  current.canvas.focus();
});

get('fs-btn')?.addEventListener('click', async () => {
  const stage = get('session-stage');
  if (!stage) return;
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await stage.requestFullscreen();
  } catch { /* ignore */ }
  current?.canvas?.focus();
});

document.addEventListener('fullscreenchange', updateFullscreenButton);
document.addEventListener('click', closePopovers);

/* Main connection handler */
form.onsubmit = async event => {
  event.preventDefault();
  if (current) return;
  if (account?.saveId && !loginStore.valid(account)) resetAccount('errPublicAuth');
  if (onPublicRoute() && !account) {
    if (phoneHome) return phoneHome.open('account');
    if (pendingLogin) return;
    get('account-status').className = 'error';
    get('account').scrollIntoView({ block: 'center' });
    get('providers').querySelector('button').focus();
    return;
  }
  if (phoneHome && !navigator.onLine) {
    setStatus(t('errTransport'), 'error');
    return;
  }
  const peerId = deviceInput.value.replace(/\s+/g, '');
  const password = passwordInput ? passwordInput.value.trim() : '';
  if (!/^\d{6,16}$/.test(peerId)) {
    setStatus(t('errInvalidId'), 'error');
    return;
  }
  if (!window.isSecureContext || typeof window.VideoDecoder !== 'function') {
    setStatus(t('errNoVideo'), 'error');
    return;
  }

  const run = {
    publicRoute: onPublicRoute(),
    peerId,
    sockets: new Set(),
    muted: false,
    videoStats: null,
  };
  current = run;
  if (isPublicDemo) {
    get('server-panel').inert = true;
    get('account').inert = true;
  }
  deviceInput.disabled = true;
  if (passwordInput) {
    passwordInput.disabled = true;
    passwordInput.value = '';
    passwordInput.type = 'password';
  }
  get('start').disabled = true;
  get('start').textContent = t('connectingBtn');
  endBtn.textContent = t('cancelRequest');
  endBtn.hidden = false;
  setStatus(t('statusRequesting'), 'waiting');

  // Create AudioPlayer inside the click gesture so browsers allow playback.
  let audioPlayer;
  try {
    audioPlayer = new AudioPlayer({
      // Avoid carrying seconds of stale audio after a background pause.
      maxTargetMs: 500,
      onUnavailable() {
        if (current !== run) return;
        run.muted = run.audioUnavailable = true;
        updateAudioButton();
      },
    });
  } catch {
    run.muted = run.audioUnavailable = true;
  }

  try {
    const config = await resolveConnection();
    if (current !== run) {
      audioPlayer?.close?.();
      return;
    }

    const decoders = await probeDecoders().catch(() => ({}));
    if (current !== run) {
      audioPlayer?.close?.();
      return;
    }
    const able = { h264: Boolean(decoders.h264), h265: Boolean(decoders.h265) };
    let decodeStrikes = 0;
    let lastSeen = { decodeErrors: 0, rendered: 0 };

    const canvas = document.createElement('canvas');
    canvas.tabIndex = 0;
    canvas.setAttribute('aria-label', 'Remote desktop');
    run.canvas = canvas;

    run.rate = new FrameRate(qualitySetting.fps);
    const worker = new WorkerVideoSink(new Worker(new URL('./video-worker.js', import.meta.url), { type: 'module' }), canvas, {
      decoders,
      onStats(stats) {
        if (current !== run || !run.session) return;
        run.videoStats = stats;
        const pressure = run.live.takePressure();
        run.queuePeakMs = pressure.peakMs;
        const fps = run.rate.sample(pressure, stats.fps, run.live.network.takeDelay());
        if (fps !== undefined) {
          try { run.session.send(qualityMessage({ fps })); } catch { /* session ended */ }
        }
        if (stats.rendered > 0) {
          canvas.dataset.rendered = 'true';
          statusEl.textContent = `${t('statusConnected')} · ${formatDeviceId(peerId)}`;
        }
        // Auto-fallback to VP9 if hardware H.264/H.265 fails repeatedly.
        const failing = stats.decodeErrors > lastSeen.decodeErrors && stats.rendered === lastSeen.rendered;
        if (stats.rendered > lastSeen.rendered) decodeStrikes = 0;
        lastSeen = { decodeErrors: stats.decodeErrors, rendered: stats.rendered };
        if (failing && (stats.codec === 'h264' || stats.codec === 'h265') && able[stats.codec] && ++decodeStrikes >= 3) {
          decodeStrikes = 0;
          able[stats.codec] = false;
          try { run.session.send(decodingMessage(able)); } catch { /* ignore */ }
        }
        updateStatsText(run);
      },
      onResize(width, height) {
        if (current !== run || !run.geometry) return;
        run.geometry = { ...run.geometry, width, height };
        run.input?.setGeometry(run.geometry);
        run.phone?.resize();
      },
      onFatal() {
        finish(run, t('statusVideoFatal'), 'error');
      },
    });

    run.live = new LiveVideoSink(worker, () => run.video.refresh());
    run.video = new VideoStream({
      sink: run.live,
      ackPolicy: 'streaming',
      onSwitchDisplay(d) {
        if (current !== run) return;
        run.live.switchDisplay();
        run.geometry = { x: d.x, y: d.y, width: d.width, height: d.height };
        run.input?.setGeometry(run.geometry);
        run.phone?.resize();
        const sel = get('display-select');
        if (sel && !sel.hidden) sel.value = String(d.display);
      },
    });

    if (audioPlayer) {
      run.audioPlayer = audioPlayer;
      run.audio = new AudioStream(audioPlayer);
    }

    const onEvent = evt => {
      if (current !== run) return;
      run.video.onEvent(evt);
      run.audio?.onEvent(evt);
      if (evt.type !== 'message') return;
      const msg = evt.message;
      if (msg.union.case === 'testDelay' && !msg.union.value.fromClient) {
        run.live.network.add(msg.union.value.lastDelay, msg.union.value.targetBitrate);
        updateStatsText(run);
      }
      const clipText = readClipboardMessage(msg);
      if (typeof clipText === 'string' && clipText.length > 0) {
        const remoteClip = get('clip-remote');
        if (remoteClip) remoteClip.value = clipText;
        if (activeDrawer !== 'clip') get('clip-dot').hidden = false;
      }
    };

    const result = await connectSession({
      idServer: config.idServer,
      serverKey: config.serverKey,
      peerId,
      password,
      timeouts: password ? undefined : { loginMs: 180000 },
      myId: config.myId ?? crypto.randomUUID(),
      token: config.token,
      myName: 'YoriDesk Web',
      myPlatform: 'Web',
      version: CLIENT_VERSION,
      pageIsHttps: location.protocol === 'https:',
      requireDisplay: true,
      autoAckVideo: false,
      videoAckRequired: false,
      option: videoLoginOption({
        quality: qualitySetting.quality,
        fps: run.rate.fps,
        ...able,
      }),
      connect: async (url, options) => {
        if (current !== run) throw Error('请求已取消');
        const socket = await connectWs(config.endpoint(url), options);
        if (current !== run) {
          socket.close();
          throw Error('请求已取消');
        }
        run.sockets.add(socket);
        return socket;
      },
      onWaitingForApproval() {
        if (current === run) setStatus(t('statusWaiting'), 'waiting');
      },
      onEvent,
    });

    const { session } = result;
    if (current !== run) {
      await session.close();
      return;
    }

    run.session = session;
    if (run.publicRoute && account?.saveId) loginStore.touch(account);
    run.video.attach(session);
    run.audio?.attach(session);

    const display = session.peerInfo.displays[session.peerInfo.currentDisplay] ?? session.peerInfo.displays[0];
    run.geometry = {
      x: display?.x ?? 0,
      y: display?.y ?? 0,
      width: display?.width ?? 0,
      height: display?.height ?? 0,
    };

    saveRecent(peerId);
    get('session-peer-id').textContent = formatDeviceId(peerId);
    populateDisplays(run);

    get('connect').hidden = true;
    get('connect-shell').hidden = true;
    document.body.classList.add('in-session');
    dockEndButton(true);
    screenEl.replaceChildren(canvas);

    const phone = app ? app === 'mobile' : isPhone();
    run.input = new InputController({
      touch: phone ? 'app' : 'mouse',
      element: canvas,
      geometry: run.geometry,
      peerPlatform: session.peerInfo.platform,
      keyboardMode,
      send: msg => session.send(msg),
    });

    updateFitButton();
    updateAudioButton();
    if (phone) {
      run.phone = mountPhoneSession(run, { lang, t, setDrawer, closePopovers,
        startPad: phoneHome?.trackpad(), attachGrip: phoneHome?.attachGrip,
        disconnect: () => finish(run, t('statusEnded'), 'idle') });
    } else run.disposeBar = desktopBar(get('session-stage'));
    updateStatsText(run);
    canvas.focus();
    setStatus(t('statusApproved'), 'waiting');

    session.closed.then(({ kind }) => {
      const [key, tone] = closeStatus(kind);
      finish(run, t(key), tone);
    });
  } catch (error) {
    audioPlayer?.close?.();
    if (current !== run) return;
    if (run.publicRoute && needsPublicLogin(error)) {
      resetAccount('errPublicAuth');
      finish(run, phoneHome ? t('signInFirst') : t('errPublicAuth'), 'error');
      if (phoneHome) phoneHome.open('account');
      else get('providers').querySelector('button').focus();
    } else {
      finish(run, t('statusFailedPrefix') + formatErrorMessage(error), 'error');
    }
  }
};

/* Initial hydration */
if (app === 'mobile') {
  setupMobileInstall();
  if (loginStore) {
    if (onPublicRoute()) {
      const saved = await loginStore.restore();
      if (saved && onPublicRoute() && !pendingLogin && !account && !current) {
        account = saved;
        accountMessage = 'accountRemembered';
        checkSavedLogin(true);
      }
    } else loginStore.clear();
  }
  const entry = document.querySelector('link[data-home]');
  if (entry && document.querySelector('link[data-theme]')?.sheet) {
    const module = await import(entry.href).catch(() => null);
    if (module) {
      phoneHome = module.mountHome({
        t, lang, formatDeviceId, pastedDeviceId, loadRecent, setStatus,
        removeRecent(id) {
          try {
            if (!id) localStorage.removeItem(RECENT_KEY);
            else localStorage.setItem(RECENT_KEY, JSON.stringify(loadRecent().filter(value => value !== id)));
            return true;
          } catch { return false; }
        },
        prefs: () => serverPrefs,
        usePublic: () => saveServerPrefs({ ...serverPrefs, mode: 'public' }),
      });
    }
  }
  document.documentElement.classList.remove('app-loading');
}
renderRecent();
applyLanguage(lang);
updateClearButton();
if (app === 'desktop') void retireDesktopWorker();
