// The host streams without a per-frame round trip. Keep the worker ordered,
// with at most one batch in flight and a small, bounded compressed backlog.
const MAX_FRAMES = 6;
const MAX_BYTES = 8 * 1024 * 1024;
const MAX_AGE_MS = 150;
const MAX_BATCH = 3;

export class LiveVideoSink {
  constructor(worker, refresh, now = () => performance.now()) {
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
      if (this.queue.length > MAX_FRAMES || age > MAX_AGE_MS ||
          this.queue.reduce((n, f) => n + f.chunk.data.byteLength, 0) > MAX_BYTES) {
        this.queue.length = 0;
        this.waitForKey = true;
        this.resets++;
      }
    }
    if (this.waitForKey) this.requestKey();
    this.pump();
  }

  async pump() {
    if (this.busy) return;
    this.busy = true;
    while (!this.closed && this.queue.length) {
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
  constructor(cap) {
    this.delays = [];
    this.cap = cap;
    this.fps = Math.min(cap, 30);
    this.slow = this.good = 0;
  }

  setCap(cap) {
    this.cap = cap;
    this.fps = Math.min(cap, this.fps);
    this.good = this.slow = 0;
  }

  // Called once per worker stats interval. Never count one delayed reply twice.
  sample({ peakMs, resets }, renderedFps, delay) {
    if (delay > 0 && Number.isFinite(delay)) {
      this.delays.push(delay);
      if (this.delays.length > 20) this.delays.shift();
    }
    const excess = this.delays.length ? this.delays.at(-1) - Math.min(...this.delays) : 0;
    const congested = peakMs >= 80 || (delay > 0 && excess >= 120);
    if (congested) this.slow++;
    else if (delay > 0 || excess < 120) this.slow = 0;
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
