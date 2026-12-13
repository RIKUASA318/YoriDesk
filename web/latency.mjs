// The host streams without a per-frame round trip. Keep the worker ordered,
// with at most one batch in flight and a small, bounded compressed backlog.
const MAX_FRAMES = 6;
const MAX_BYTES = 8 * 1024 * 1024;
const MAX_AGE_MS = 150;
const MAX_BATCH = 3;

const STALE_MS = 6000;
const validRtt = ms => Number.isInteger(ms) && ms > 0 && ms <= 60000;

// Peer-reported round trips, not packet counters. Keep this window consistent
// with the native monitor and never reuse a stale report to pace video.
export class NetworkHealth {
  constructor(now = () => performance.now()) {
    this.now = now;
    this.reset();
  }

  reset() {
    this.samples = [];
    this.pending = undefined;
  }

  add(ms, targetKbps) {
    if (!validRtt(ms)) return;
    const at = this.now();
    const last = this.samples.at(-1);
    if (last && at - last.at >= STALE_MS) this.reset();
    if (this.samples.length === 60) this.samples.shift();
    this.samples.push({ at, ms, targetKbps });
    this.pending = ms;
  }

  get current() {
    const last = this.samples.at(-1);
    if (last && this.now() - last.at < STALE_MS) return last.ms;
  }

  get targetKbps() {
    const value = this.samples.at(-1)?.targetKbps;
    if (this.current && Number.isInteger(value) && value > 0) return value;
  }

  takeDelay() {
    const ms = this.pending;
    this.pending = undefined;
    return this.current === undefined ? undefined : ms;
  }

  get stats() {
    if (!this.current) return;
    const now = this.now();
    const values = this.samples.filter(s => now - s.at < 30000).map(s => s.ms);
    const count = values.length;
    if (count < 5) return;
    let variation = 0;
    for (let i = 1; i < count; i++) variation += Math.abs(values[i] - values[i - 1]);
    values.sort((a, b) => a - b);
    return { p95: values[Math.ceil(count * 0.95) - 1], jitter: Math.round(variation / (count - 1)), count };
  }
}

export function closeStatus(kind) {
  switch (kind) {
    case 'local': return ['statusEnded', 'idle'];
    case 'peer': return ['statusRemoteEnded', 'idle'];
    case 'timeout': return ['statusTimedOut', 'error'];
    case 'transport': return ['statusInterrupted', 'error'];
    default: return ['statusSessionError', 'error'];
  }
}

export class LiveVideoSink {
  constructor(worker, refresh, now = () => performance.now()) {
    this.network = new NetworkHealth(now);
    this.worker = worker;
    this.refresh = refresh;
    this.now = now;
    this.queue = [];
    this.closed = this.busy = this.waitForKey = false;
    this.lastRefresh = -Infinity;
    this.retry = 0;
    this.generation = 0;
    this.peakMs = this.resets = 0;
  }

  async submit(chunks) {
    if (this.closed || !chunks.length) return;
    const time = this.now();
    for (const chunk of chunks) {
      // A new key starts an independent chain. Never skip a reference frame
      // and then pass the following deltas into the decoder.
      if (chunk.key) {
        this.queue.length = 0;
        this.waitForKey = false;
        this.cancelRefresh();
      }
      if (this.waitForKey) continue;
      this.queue.push({ chunk, time });
      const age = time - this.queue[0].time;
      this.peakMs = Math.max(this.peakMs, age);
      // On a long path a new key costs another RTT. Let one extra batch
      // through for a tight burst only. Never extend the age or byte budget.
      const burst = age <= 50 && this.network.current >= 300;
      const limit = burst ? MAX_FRAMES + MAX_BATCH : MAX_FRAMES;
      if (this.queue.length > limit || age > MAX_AGE_MS ||
          this.queue.reduce((n, f) => n + f.chunk.data.byteLength, 0) > MAX_BYTES) {
        this.queue.length = 0;
        this.waitForKey = true;
        this.resets++;
      }
    }
    // Deltas can keep coming after the last timed retry. Permit another
    // request only at long intervals while the sender is still active.
    if (this.waitForKey && (this.retry < 3 || time - this.lastRefresh >= 12000)) {
      this.requestKey();
    }
    this.pump();
  }

  async pump() {
    if (this.busy) return;
    this.busy = true;
    while (!this.closed && this.queue.length) {
      // Check again when a blocked decoder wakes up. There may be no new
      // packet to trigger the age check in submit(). Keep a usable key or the
      // last single update on an otherwise idle desktop.
      if (this.queue.length > 1 && !this.queue[0].chunk.key &&
          this.now() - this.queue[0].time > MAX_AGE_MS * 2) {
        this.queue.length = 0;
        this.waitForKey = true;
        this.resets++;
        this.requestKey();
        break;
      }
      const generation = this.generation;
      const { chunk, time } = this.queue.shift();
      // Never delay a lone frame to fill a batch. For a burst, the decoder
      // needs the references, but not a worker round trip for every delta.
      const batch = [chunk];
      while (batch.length < MAX_BATCH && this.queue.length &&
          this.queue[0].chunk.codec === chunk.codec) {
        batch.push(this.queue.shift().chunk);
      }
      this.peakMs = Math.max(this.peakMs, this.now() - time);
      try {
        await this.worker.submit(batch);
      } catch {
        // If a replacement key is already queued it can recover on its own.
        if (generation !== this.generation || this.closed || this.queue[0]?.chunk.key) continue;
        this.queue.length = 0;
        this.resets++;
        this.waitForKey = true;
        this.requestKey();
      }
    }
    this.busy = false;
  }

  requestKey() {
    if (this.timer !== undefined || this.closed) return;
    const delay = this.lastRefresh + 1000 - this.now();
    if (delay > 0) {
      this.scheduleRefresh(delay);
      return;
    }
    this.lastRefresh = this.now();
    this.refresh();
    // An idle desktop may not send another delta after a lost refresh.
    // Back off and stop retrying rather than saturating a slow relay.
    if (!this.closed && this.waitForKey && this.retry < 3) {
      this.scheduleRefresh(1500 * 2 ** this.retry++);
    }
  }

  scheduleRefresh(delay) {
    this.timer = setTimeout(() => {
      this.timer = undefined;
      if (this.waitForKey) this.requestKey();
    }, delay);
  }

  cancelRefresh() {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.retry = 0;
  }

  resume() {
    if (this.closed) return;
    this.network.reset();
    // The same authenticated socket survived a network change. Do not discard
    // usable deltas or open a second session just to refresh an idle screen.
    if (this.waitForKey) this.cancelRefresh();
    if (this.waitForKey || this.now() - this.lastRefresh >= 1000) this.requestKey();
  }

  switchDisplay() {
    this.generation++;
    this.queue.length = 0;
    this.waitForKey = true;
    this.cancelRefresh();
    if (!this.closed) this.scheduleRefresh(1500);
    this.peakMs = this.resets = 0;
  }

  takePressure() {
    const sample = { peakMs: this.peakMs, resets: this.resets };
    this.peakMs = this.resets = 0;
    return sample;
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this.switchDisplay();
    this.worker.close();
  }
}

// FPS in the menu is a ceiling. Respond to rising latency relative to this
// path's own recent baseline, not a distant server's steady propagation delay.
export class FrameRate {
  constructor(cap, now = () => performance.now()) {
    this.now = now;
    this.resetPath();
    this.cap = cap;
    this.fps = Math.min(cap, 30);
  }

  resetPath() {
    this.delays = [];
    this.lastReport = undefined;
    this.slow = this.good = 0;
  }

  setCap(cap) {
    this.cap = cap;
    this.fps = Math.min(cap, this.fps);
    this.good = this.slow = 0;
  }

  // Called once per worker stats interval. Never count one delayed reply twice.
  sample({ peakMs, resets }, renderedFps, delay) {
    const now = this.now();
    if (this.lastReport !== undefined && now - this.lastReport >= STALE_MS) this.resetPath();
    const fresh = validRtt(delay);
    if (fresh) {
      this.lastReport = now;
      this.delays.push(delay);
      if (this.delays.length > 20) this.delays.shift();
    }
    const excess = this.delays.length ? this.delays.at(-1) - Math.min(...this.delays) : 0;
    const congested = peakMs >= 80 || (fresh && excess >= 120);
    if (congested) this.slow++;
    else if (fresh || excess < 120) this.slow = 0;
    const before = this.fps;
    if (resets || this.slow >= 2) {
      this.fps = Math.min(this.cap, Math.max(10, Math.floor(before * (resets ? 0.6 : 0.75))));
      this.slow = this.good = 0;
    } else if (peakMs < 40 && excess < 60 && renderedFps >= this.fps * 0.65) {
      if (++this.good >= 4) {
        this.fps = Math.min(this.cap, before + Math.max(3, Math.round(before / 4)));
        this.good = 0;
      }
    } else {
      this.good = 0;
    }
    return this.fps === before ? undefined : this.fps;
  }
}
