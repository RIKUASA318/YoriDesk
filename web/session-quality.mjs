import { caps, tiers, streamTarget, mbPerMinute, canTryColor } from './stream-quality.mjs';

const labels = {
  'zh-cn': {
    preset: '预设画质', custom: '自定义码率', tiers: ['自动', '流畅', '高清', '超清', '原画'],
    auto: '自适应', adaptive: '根据画面和网络自动调节码率', estimate: '预计流量', minute: '分钟',
    target: '目标', less: '降低码率', more: '提高码率', live: '实时 ', color: '色彩模式', standard: '标准', full: '真彩',
    unavailable: '真彩需要电脑和浏览器都支持 VP9 4:4:4', waiting: '切换中…',
    fallback: '未收到真彩画面，已请求恢复标准色彩', failed: '未能发送画质设置，请检查连接',
  },
  ja: {
    preset: 'プリセット', custom: 'ビットレート', tiers: ['自動', '軽量', '高画質', '超高画質', '最高'],
    auto: '最適化', adaptive: '映像と回線に合わせて自動調整', estimate: '推定通信量', minute: '分',
    target: '目標', less: 'ビットレートを下げる', more: 'ビットレートを上げる', live: '現在 ', color: 'カラーモード', standard: '標準', full: 'フルカラー',
    unavailable: 'PC とブラウザの両方で VP9 4:4:4 が必要です', waiting: '切替中…',
    fallback: 'フルカラーを確認できないため標準に戻します', failed: '画質設定を送信できませんでした',
  },
  en: {
    preset: 'Presets', custom: 'Custom bitrate', tiers: ['Auto', 'Low', 'HD', 'Ultra', 'Max'],
    auto: 'Adaptive', adaptive: 'Adapts to the picture and connection', estimate: 'Est.', minute: 'min',
    target: 'Target', less: 'Lower bitrate', more: 'Raise bitrate', live: 'Live ', color: 'Color mode', standard: 'Standard', full: 'True color',
    unavailable: 'True color requires VP9 4:4:4 on both the host and browser.', waiting: 'Switching…',
    fallback: 'True color unavailable. Requested standard color.', failed: 'Could not send the quality settings.',
  },
};

function pressed(button, selected) {
  button.setAttribute('aria-pressed', String(selected));
}

export function mountSessionQuality({ run, lang, t, icon, content, on, signal, toast, network, apply, setColor }) {
  const l = labels[lang] || labels.en;
  const root = document.createElement('div');
  root.id = 'stream-quality';
  root.className = 'qpanel';
  root.hidden = true;
  // Only bundled labels, icons and numeric constants go into the template.
  root.innerHTML = `
    <div class="qfps" role="group" aria-label="${t('fpsTitle')}">
      <div class="segments">${caps.map(n => `<button type="button" data-cap="${n}">${n}<span>FPS</span></button>`).join('')}</div>
    </div>
    <div class="qtabs">
      <button type="button" data-custom="0">${icon('picture')}${l.preset}</button>
      <button type="button" data-custom="1">${icon('quality')}${l.custom}</button>
    </div>
    <div class="qbody">
      <div class="qlevels">${tiers.map((rate, i) => `<button type="button" data-tier="${i}">${l.tiers[i]}<small>${rate ? rate + ' Mbps' : l.auto}</small></button>`).join('')}</div>
      <div class="qslider" hidden>
        <button type="button" data-step="-1" aria-label="${l.less}">${icon('minus')}</button>
        <input id="qrange" aria-label="${l.custom}" type="range" min="1" max="30" step="1" value="8">
        <button type="button" data-step="1" aria-label="${l.more}">${icon('plus')}</button>
        <output for="qrange" id="qnum"></output>
      </div>
    </div>
    <div class="qest">${icon('traffic')}<span></span></div>
    <div class="qcolor" role="group" aria-label="${l.color}">
      <div class="segments">
        <button type="button" data-color="0">${l.standard}</button>
        <button type="button" data-color="1">${l.full}</button>
      </div>
    </div>
    <button type="button" class="qstats" aria-label="${t('tbQuality')} · ${t('roundTrip')}">
      ${icon('bars')}<span></span><i></i><span></span><i></i><span></span><i></i><span></span>${icon('next')}
    </button>`;
  content.append(root);
  const compactEstimate = document.createElement('span');
  compactEstimate.className = 'qcompact';
  content.closest('.phone-card')?.querySelector('#phone-dismiss')?.before(compactEstimate);
  const find = selector => root.querySelector(selector);
  const range = find('input');
  const full = find('[data-color="1"]');
  const info = find('.qstats');
  const fields = info.querySelectorAll('span');
  let state = { custom: false, tier: 0, mbps: 8 };
  let wireQuality = 0;
  let available = false;
  let color = 'standard';
  let timeout;
  let startFrame;
  let restoreOnResume = false;
  const target = (choice, rate = choice.custom ? choice.mbps : tiers[choice.tier]) =>
    rate ? streamTarget(rate, { ...run.geometry, codec: run.videoStats?.codec }) : null;

  function estimate() {
    const rate = state.custom ? range.valueAsNumber : tiers[state.tier];
    const result = target(state, rate);
    // On Auto, only show a traffic estimate while the host reports a fresh target.
    const kbps = result?.kbps || (!rate && run.live.network.targetKbps);
    const shownRate = +(kbps / 1000).toFixed(1);
    const usage = l.estimate + ' ' + mbPerMinute(shownRate * 1000) + ' MB/' + l.minute;
    compactEstimate.textContent = kbps ? usage : l.auto;
    find('.qest span').textContent = kbps ? l.target + ' ' + shownRate + ' Mbps · ' + usage : l.adaptive;
  }
  function slider() {
    const v = range.valueAsNumber;
    range.style.setProperty('--pos', (v - 1) * 100 / 29 + '%');
    range.setAttribute('aria-valuetext', v + ' Mbps');
    find('output').textContent = v + ' Mbps';
    find('[data-step="-1"]').disabled = v === 1;
    find('[data-step="1"]').disabled = v === 30;
    estimate();
  }
  function paintColor() {
    pressed(find('[data-color="0"]'), color === 'standard');
    pressed(full, color === 'full');
    full.setAttribute('aria-disabled', String(!available || color === 'pending'));
    full.textContent = color === 'pending' ? l.waiting : l.full;
    full.title = available ? '' : l.unavailable;
  }
  function paint() {
    for (const b of root.querySelectorAll('[data-cap]')) pressed(b, Number(b.dataset.cap) === run.rate.cap);
    for (const b of root.querySelectorAll('[data-tier]')) pressed(b, Number(b.dataset.tier) === state.tier);
    for (const b of root.querySelectorAll('[data-custom]')) pressed(b, Boolean(Number(b.dataset.custom)) === state.custom);
    find('.qlevels').hidden = state.custom;
    find('.qslider').hidden = !state.custom;
    range.value = state.mbps;
    slider();
    paintColor();
  }

  // Preserve network backoff. Only resend custom quality after a change of
  // target, dimensions or codec, never on every reported frame or RTT.
  function commit(next, silent = false) {
    const result = target(next);
    if (!result && (next.custom || next.tier)) return false;
    const requested = result?.custom ?? 0;
    if (requested !== wireQuality) {
      if (!apply({ quality: requested ? { custom: requested } : 'balanced' })) return false;
      wireQuality = requested;
    }
    state = next;
    if (!silent) paint();
    return true;
  }
  function choose(next) {
    if (!commit(next)) {
      paint();
      toast(l.failed);
    }
  }
  function changeColor(enable, fallback = false) {
    if (enable && !available) return toast(l.unavailable);
    if (enable === (color !== 'standard')) return;
    if (fallback && run.offline) {
      restoreOnResume = true;
      return;
    }
    if (!setColor(enable)) return toast(l.failed);
    restoreOnResume = false;
    clearTimeout(timeout);
    color = enable ? 'pending' : 'standard';
    if (enable) {
      startFrame = run.videoStats?.rendered ?? 0;
      timeout = setTimeout(() => changeColor(false, true), 8000);
    }
    paintColor();
    if (fallback) toast(l.fallback);
  }
  signal.addEventListener('abort', () => clearTimeout(timeout), { once: true });
  canTryColor(run.session.peerInfo).then(supported => {
    if (signal.aborted) return;
    available = supported;
    paintColor();
  });

  on(range, 'input', slider);
  on(range, 'change', () => choose({ ...state, mbps: range.valueAsNumber }));
  on(range, 'pointercancel', () => { range.value = state.mbps; slider(); });
  on(root, 'click', event => {
    const b = event.target.closest('button');
    if (!b || b.disabled) return;
    const { cap, tier, custom, step, color } = b.dataset;
    if (cap) {
      if (!apply({ fps: Number(cap) })) return toast(l.failed);
      paint();
      toast(t('fpsTitle') + ' · ' + cap + ' FPS');
    } else if (tier) {
      choose({ ...state, tier: Number(tier) });
    } else if (custom) {
      choose({ ...state, custom: custom === '1' });
    } else if (step) {
      choose({ ...state, mbps: Math.min(30, Math.max(1, state.mbps + Number(step))) });
    } else if (color) {
      changeColor(color === '1');
    } else if (b === info) network();
  });

  function status() {
    const v = run.videoStats;
    if (restoreOnResume && !run.offline) changeColor(false, true);
    if (color !== 'standard' && !run.offline && v?.rendered > startFrame) {
      if (v.vp9I444 && color === 'pending') {
        clearTimeout(timeout);
        color = 'full';
        paintColor();
      } else if (color === 'full' && !v.vp9I444) changeColor(false, true);
    }
    if (wireQuality && !run.offline) commit(state, true);
    if (root.hidden) return;
    const delay = run.live.network.current;
    const data = [
      v?.width && v.height ? v.width + '×' + v.height : '—',
      Number.isFinite(v?.fps) ? l.live + Math.round(v.fps) + ' FPS' : '— FPS',
      v?.codec?.toUpperCase() || '—', delay ? delay + ' ms' : '— ms',
    ];
    data.forEach((value, i) => { fields[i].textContent = value; });
    info.setAttribute('aria-label', data.join(' · '));
    estimate();
  }
  return {
    status,
    show(open) {
      root.hidden = !open;
      if (open) { paint(); status(); }
    },
  };
}
