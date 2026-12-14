// Run with Playwright, Chromium, Noto Sans CJK SC and ffmpeg. No network needed.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { once } = require('node:events');
const films = require('./scenes.cjs');
const media = path.resolve(__dirname, '../../media');
const score = require('./score.cjs');

async function render({ width: w, height: h, title, scenes, promo, files }) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d', { alpha: false });
  const images = {};
  await Promise.all(
    Object.entries(files).map(async ([id, url]) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      images[id] = image;
    }),
  );
  const tall = h > w;
  const ease = (v) => 1 - Math.pow(1 - Math.min(1, Math.max(0, v)), 3);
  function box(x, y, width, height, radius, color) {
    c.beginPath();
    c.roundRect(x, y, width, height, radius);
    if (color) {
      c.fillStyle = color;
      c.fill();
    }
  }
  function text(label, x, y, size, color, weight = 500, max = 1150) {
    c.font = weight + ' ' + size + 'px "Noto Sans CJK SC", sans-serif';
    c.fillStyle = color;
    c.textAlign = tall ? 'center' : 'left';
    c.fillText(label, x, y, max);
  }
  const base = promo ? '#161528' : '#f6f6ff';
  const ink = promo ? '#ffffff' : '#1b1931';
  const purple = promo ? '#b7a6ff' : '#5b3fd1';
  const bg = c.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, base);
  bg.addColorStop(0.59, promo ? '#22203e' : '#eeebff');
  bg.addColorStop(1, promo ? '#10343e' : '#dcf5f5');
  window.frame = (t) => {
    const index = Math.min(4, Math.floor(t));
    const u = t - index;
    const [name, headline, detail, fx, fy, z, gesture = 'tap'] = scenes[index];
    const img = images[name];
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    const x0 = tall ? w / 2 : 66;
    c.drawImage(images.logo, tall ? w / 2 - 121 : 63, tall ? 80 : 44, 40, 40);
    text('YoriDesk', tall ? w / 2 : 115, tall ? 112 : 75, 26, ink, 700);
    if (!tall) text('  /  ' + title.replace('YoriDesk  ·  ', ''), 254, 75, 22, purple, 600);
    if (!tall) text('0' + (index + 1) + '    /    05', w - 195, 74, 20, purple, 700);
    const pan = ease((u - 0.13) / 0.73);
    c.save();
    c.globalAlpha = Math.min(ease(u * 8), ease((1 - u) * 12));
    c.translate(0, 22 * (1 - ease(u * 5)));
    const maxW = tall ? 644 : 720,
      maxH = tall ? 733 : 507;
    const fit = Math.min(maxW / img.width, maxH / img.height);
    const iw = img.width * fit,
      ih = img.height * fit;
    const left = (tall ? w / 2 : name === 'mobile' ? 878 : 850) - iw / 2;
    const top = (tall ? 703 : 386) - ih / 2;
    const radius = name === 'mobile' ? 29 : 16;
    c.save();
    c.shadowColor = 'rgba(25,20,69,.26)';
    c.shadowBlur = 35;
    c.shadowOffsetY = 16;
    box(left - 6, top - 6, iw + 12, ih + 12, radius + 6, '#222133');
    c.restore();
    c.save();
    box(left, top, iw, ih, radius);
    c.clip();
    const zoom = 1 + (z - 1) * (gesture === 'pinch' ? ease((u - 0.32) / 0.44) : pan);
    const ix = left - (zoom - 1) * iw * fx,
      iy = top - (zoom - 1) * ih * fy;
    c.drawImage(img, ix, iy, iw * zoom, ih * zoom);
    const x = left + fx * iw,
      y = top + fy * ih;
    function tip(px, py, r) {
      box(px - r, py - r, r * 2, r * 2, r, 'rgba(100,68,254,.50)');
      c.strokeStyle = '#fff';
      c.lineWidth = 3;
      c.stroke();
      box(px - 5, py - 5, 10, 10, 5, '#fff');
    }
    if (gesture !== 'none' && u > 0.18) {
      c.globalAlpha *= ease((u - 0.18) * 7);
      const progress = ease((u - 0.32) / 0.42);
      if (gesture === 'pinch' || gesture === 'scroll') {
        const spread = gesture === 'pinch' ? 22 + progress * 69 : 24;
        for (const dir of [-1, 1])
          tip(
            x + dir * spread,
            y + (gesture === 'pinch' ? dir * (progress * 52 + 12) : 60 - progress * 115),
            16,
          );
      } else {
        const pulse = (u * 2) % 1;
        tip(x, y, (gesture === 'hold' ? 19 : 15) + pulse * 5);
        c.strokeStyle = 'rgba(107,70,250,' + (1 - pulse) + ')';
        c.beginPath();
        c.arc(x, y, 20 + pulse * 24, 0, Math.PI * 2);
        c.stroke();
      }
    }
    c.restore();
    if (!tall) {
      text(promo ? 'YoriDesk' : '步骤  0' + (index + 1), x0, 292, 23, purple, 700);
      text(headline, x0, 365, 43, ink, 800, 384);
      const midpoint = Math.ceil(detail.length / 2);
      const pivot =
        ['，', '。', '、'].map((mark) => detail.indexOf(mark) + 1).find((n) => n >= 5 && n <= 14) ||
        midpoint;
      const lines =
        detail.startsWith('rikuasa') || detail.length <= 15
          ? [detail]
          : [detail.slice(0, pivot), detail.slice(pivot)];
      lines.forEach((line, i) =>
        text(line, x0, 421 + i * 37, 23, promo ? '#e3dffd' : '#524f6a', 500, 382),
      );
    } else {
      text(headline, x0, 218, 53, ink, 800, 646);
      text(detail, x0, 277, 29, '#ded9fa', 500, 650);
    }
    c.restore();
    if (!tall)
      text('演示设备  ·  仅连接已获授权的电脑', 65, h - 55, 17, promo ? '#a9a9ca' : '#696581');
    else text('仅连接已获授权的电脑', x0, h - 116, 23, '#b7bbd2');
    const gap = 10,
      seg = (w - 128 - gap * 4) / 5;
    for (let i = 0; i < 5; i++) {
      const l = 64 + i * (seg + gap);
      box(l, h - 26, seg, 5, 3, promo ? '#43455f' : '#d9d7ed');
      const fill = Math.min(1, Math.max(0, t - i));
      if (fill) box(l, h - 26, fill * seg, 5, 3, purple);
    }
    return canvas.toDataURL('image/jpeg', 0.95).split(',')[1];
  };
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
  });
  try {
    for (const [key, [title, scenes]] of Object.entries(films)) {
      if (process.argv.length > 2 && !process.argv.slice(2).includes(key)) continue;
      const files = {};
      for (const [id] of scenes) {
        const image = /^(live|tools)/.test(id)
          ? path.join(__dirname, 'demo', id + '.webp')
          : path.join(media, id + '-zh-cn.webp');
        files[id] = 'data:image/webp;base64,' + fs.readFileSync(image, 'base64');
      }
      files.logo =
        'data:image/png;base64,' +
        fs.readFileSync(path.resolve(media, '../../branding/ReachLink.png'), 'base64');
      const page = await browser.newPage();
      const promo = key === 'pocket' || key === 'overview';
      const size = key === 'pocket' ? [720, 1280] : [1280, 720];
      await page.evaluate(render, { width: size[0], height: size[1], title, scenes, promo, files });
      const dest = path.join(media, 'video', key);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      const frame = async (t) =>
        Buffer.from(await page.evaluate((t) => window.frame(t), t), 'base64');
      fs.writeFileSync(dest + '.jpg', await frame(0.21));
      const seconds = promo ? 15 : 20,
        fps = 24;
      const args = [
        '-loglevel',
        'error',
        '-y',
        '-f',
        'image2pipe',
        '-framerate',
        String(fps),
        '-vcodec',
        'mjpeg',
        '-i',
        'pipe:0',
        '-f',
        's16le',
        '-ar',
        '48000',
        '-ac',
        '2',
        '-i',
        'pipe:3',
        '-vf',
        'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
        '-c:v',
        'libx264',
        '-threads',
        '3',
        '-preset',
        'fast',
        '-crf',
        '19',
        '-movflags',
        '+faststart',
        '-af',
        'volume=' + (promo ? 0.66 : 0.28) + ',afade=t=out:st=' + (seconds - 1) + ':d=1',
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        '-t',
        String(seconds),
        dest + '.mp4',
      ];
      const ff = spawn('ffmpeg', args, { stdio: ['pipe', 'ignore', 'inherit', 'pipe'] });
      const exit = once(ff, 'exit');
      ff.stdio[3].end(score.subarray(0, seconds * 48000 * 4));
      for (let i = 0; i < fps * seconds; i++) {
        if (!ff.stdin.write(await frame((i * 5) / (fps * seconds)))) await once(ff.stdin, 'drain');
      }
      ff.stdin.end();
      if ((await exit)[0]) throw new Error('ffmpeg failed');
      console.log('Rendered', key);
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
