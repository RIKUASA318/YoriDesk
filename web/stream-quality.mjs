// Yori's Windows/macOS encoders take a ratio of base_bitrate(), not an
// absolute rate. Match the host's nearest pixel-count preset and its scaling.
const sizes = [
  [640, 480, 400], [800, 600, 500], [1024, 768, 800], [1280, 720, 1000],
  [1366, 768, 1100], [1440, 900, 1300], [1600, 900, 1500], [1920, 1080, 2073],
  [2048, 1080, 2200], [2560, 1440, 3000], [3440, 1440, 4000],
  [3840, 2160, 5000], [7680, 4320, 12000],
].map(([w, h, kbps]) => ({ pixels: w * h, kbps }));

export const tiers = [0, 3, 8, 15, 30];
export const caps = [30, 60, 90, 120];
export const vp9ColorCodec = 'vp09.01.51.08.03.01.01.01.00';

export function baseRate(width, height) {
  if (!(width > 0 && height > 0 && Number.isFinite(width * height))) return 0;
  const pixels = width * height;
  const nearest = sizes.reduce((a, b) =>
    Math.abs(b.pixels - pixels) < Math.abs(a.pixels - pixels) ? b : a);
  return Math.round(nearest.kbps * pixels / nearest.pixels);
}

// Mirror HwRamEncoder::calc_bitrate (also used for VRAM). VP9 uses the
// unmodified rate. Congestion control can still lower the requested target.
function encodedKbps(raw, codec) {
  const boost = codec === 'h264' ? 1 : codec === 'h265' ? 0.5 : 0;
  return raw * (1 + boost / (1 + Math.max(0, raw - 2000) / 1000));
}

export function streamTarget(mbps, { width, height, codec }) {
  const base = baseRate(width, height);
  if (!base || !Number.isFinite(mbps) || mbps < 1 || mbps > 30) return null;
  const kbps = value => encodedKbps(base * value / 50, codec);
  // The peer accepts integer steps (ratio = custom / 50).
  let low = 10, high = 2000;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (kbps(mid) < mbps * 1000) low = mid + 1;
    else high = mid;
  }
  if (low > 10 && kbps(low) + kbps(low - 1) > mbps * 2000) low--;
  return { custom: low, kbps: Math.round(kbps(low)) };
}

export function mbPerMinute(kbps) {
  return Math.round(kbps * 60 / 800) / 10;
}

// Do not assume a hardware decoder for VP9 profile 1. Check independently
// from the startup probe so an unsupported option never delays login.
export async function canTryColor(peer, decoder = globalThis.VideoDecoder) {
  if (!peer?.encoding?.i444?.vp9 || !decoder?.isConfigSupported) return false;
  try {
    const config = await decoder.isConfigSupported({ codec: vp9ColorCodec, optimizeForLatency: true });
    return config.supported === true;
  } catch { return false; }
}
