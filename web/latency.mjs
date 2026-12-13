// WebCodecs consumes frames in order. Allow one worker post ahead so the
// decoder can start the next picture while its previous reply is in transit.
const BASE_FRAMES = 6;
const MAX_BYTES = 8 * 1024 * 1024;
const MAX_AGE_MS = 150;
const MAX_BATCH = 3;
const MAX_IN_FLIGHT = 4;

// Probe only local WebCodecs capabilities while the user enters a device.
// Share in-flight work with Connect. No gateway, account or peer data is cached.
export function decoderProbe(probe, now = () => performance.now()) {
  let pending, choices, expires = 0;
  return function prepare() {
    if (pending) return pending;
    if (choices && now() < expires) return Promise.resolve(choices);
    // Some WebKit/GPU combinations leave isConfigSupported pending. A
    // timeout must neither stall Connect nor cache a late, stale result.
    let timer;
    const fallback = new Promise(resolve => { timer = setTimeout(() => resolve({}), 1500); });
    pending = Promise.race([Promise.resolve().then(probe), fallback]).then(result => {
      if (Object.keys(result).length) {
        choices = result;
        expires = now() + 60000;
      }
      return result;
    }).catch(() => ({})).finally(() => {
      clearTimeout(timer);
      pending = undefined;
    });
    return pending;
  };
}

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
  constructor(worker, refresh, { now = () => performance.now(), rate } = {}) {
    this.network = new NetworkHealth(now);
    this.rate = rate;
    this.worker = worker;
    this.refresh = refresh;
    this.now = now;
    this.queue = [];
    this.queuedBytes = 0;
    this.closed = this.waitForKey = false;
    this.batches = this.inFlight = 0;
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
        this.generation++;
        this.clearQueue();
        this.waitForKey = false;
        this.cancelRefresh();
      }
      if (this.waitForKey) continue;
      this.queue.push({ chunk, time });
      this.queuedBytes += chunk.data.byteLength;
      const age = time - this.queue[0].time;
      this.peakMs = Math.max(this.peakMs, age);
      // Six pictures cover 100 ms at 60 FPS but just 50 ms at 120. Preserve
      // short bursts at high rates without extending the age or byte limits.
      const frames = Math.max(BASE_FRAMES, Math.ceil((this.rate?.cap ?? 60) / 10));
      // On a long path a new key costs another RTT.
      const burst = age <= 50 && this.network.current >= 300;
      const limit = Math.min(12, burst ? frames + MAX_BATCH : frames);
      if (this.queue.length > limit || age > MAX_AGE_MS ||
          this.queuedBytes > MAX_BYTES) {
        this.clearQueue();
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

  clearQueue() {
    this.queue.length = this.queuedBytes = 0;
  }

  dequeue() {
    const entry = this.queue.shift();
    // Account before postMessage transfers ownership of the buffer.
    this.queuedBytes -= entry.chunk.data.byteLength;
    return entry;
  }

  pump() {
    // Keep the second slot usable while draining a burst, but count
    // pictures as well as messages to bound work already in the decoder.
    while (!this.closed && this.queue.length && this.batches < 2 && this.inFlight < MAX_IN_FLIGHT) {
      // Check again when a blocked decoder wakes up. There may be no new
      // packet to trigger the age check in submit(). Keep a usable key or the
      // last single update on an otherwise idle desktop.
      if (this.queue.length > 1 && !this.queue[0].chunk.key &&
          this.now() - this.queue[0].time > MAX_AGE_MS * 2) {
        this.clearQueue();
        this.waitForKey = true;
        this.resets++;
        this.requestKey();
        break;
      }
      const { chunk, time } = this.dequeue();
      // Never delay a lone frame to fill a batch. For a burst, the decoder
      // needs the references, but not a worker round trip for every delta.
      const batch = [chunk];
      const available = Math.min(MAX_BATCH, MAX_IN_FLIGHT - this.inFlight);
      while (batch.length < available && this.queue.length &&
          this.queue[0].chunk.codec === chunk.codec) {
        batch.push(this.dequeue().chunk);
      }
      this.peakMs = Math.max(this.peakMs, this.now() - time);
      void this.decode(batch, this.generation);
    }
  }

  async decode(batch, generation) {
    this.batches++;
    this.inFlight += batch.length;
    try {
      await this.worker.submit(batch);
    } catch {
      // A replacement key may already be decoding. Old errors cannot
      // invalidate its deltas, or trigger two refreshes for the same failure.
      if (generation !== this.generation || this.closed || this.waitForKey) return;
      this.clearQueue();
      this.resets++;
      this.waitForKey = true;
      this.requestKey();
    } finally {
      this.batches--;
      this.inFlight -= batch.length;
      this.pump();
    }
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
    this.clearQueue();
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
    // The host already ramps up from a low starting rate. A second 30 fps
    // startup ceiling here ends that probe early, even on a healthy LAN.
    this.fps = cap;
  }

  resetPath() {
    this.delays = [];
    this.lastReport = undefined;
    this.resetProbe();
    this.slow = this.good = 0;
  }

  resetProbe() {
    this.probeAfter = 0;
    this.lastRaise = -Infinity;
    this.displayLimit = undefined;
    this.clean = 0;
  }

  setCap(cap) {
    const limited = this.fps < this.cap || this.slow > 0;
    this.cap = cap;
    this.fps = limited ? Math.min(cap, this.fps) : cap;
    this.resetProbe();
    this.good = this.slow = 0;
  }

  // Called once per worker stats interval. Never count one delayed reply twice.
  sample({ peakMs, resets }, renderedFps, delay, decoder = {}) {
    const { decoded = 0, dropped = 0, decodeMs = 0, timeouts = 0 } = decoder;
    const now = this.now();
    if (this.lastReport !== undefined && now - this.lastReport >= STALE_MS) this.resetPath();
    const fresh = validRtt(delay);
    if (fresh) {
      this.lastReport = now;
      this.delays.push(delay);
      if (this.delays.length > 20) this.delays.shift();
    }
    // One unusually short probe must not make a stable distant route
    // appear congested for the next 20 reports. Keep real repeated lows.
    const sorted = this.delays.slice().sort((a, b) => a - b);
    const baseline = sorted[sorted.length >= 5 ? 1 : 0];
    const excess = sorted.length ? Math.max(0, this.delays.at(-1) - baseline) : 0;
    // At 120 FPS an 80 ms wait is nearly ten pictures. Detect persistent
    // pressure in frame periods, including work discarded before rendering.
    // An idle desktop or a slower source alone is not decoder overload.
    const period = 1000 / this.fps;
    const queueBudget = Math.min(80, 3 * period);
    // At high rates even 15% discarded pictures can cost an entire extra
    // frame's worth of work every few paints. Ignore tiny idle samples.
    const displayLimited = decoded >= 8 && dropped >= Math.max(3, decoded * (this.fps > 60 ? 0.15 : 0.25));
    const decoderBusy = decoded >= 8 && decodeMs >= period * 1.5 && peakMs >= period;
    const congested = timeouts > 0 || displayLimited || decoderBusy ||
      peakMs >= queueBudget || (fresh && excess >= 120);
    if (congested) this.slow++;
    else if (fresh || excess < 120) this.slow = 0;
    const before = this.fps;
    if (resets || this.slow >= 2) {
      // If an increase immediately failed, give the link time to drain.
      if (now - this.lastRaise < 4000) this.probeAfter = Math.max(this.probeAfter, now + 8000);
      let target = Math.floor(before * (resets ? 0.6 : 0.75));
      // A high-refresh panel may still run browser animation frames at 60 Hz.
      // Give rendering time to settle before probing higher rates again.
      if (displayLimited && renderedFps >= 24) {
        const painted = Math.round(renderedFps / 5) * 5;
        const onlyDisplay = !resets && !timeouts && !decoderBusy && peakMs < queueBudget / 2 &&
          excess < 60 && decodeMs < period && painted < before;
        // A failed 60 -> 75 probe on a 60 Hz browser should return to 60,
        // not undershoot to 56 and keep oscillating. Never undo a network cut.
        target = onlyDisplay ? painted : Math.min(target, painted);
        const repeat = onlyDisplay && this.displayLimit === painted && now - this.lastRaise < 4000;
        this.probeAfter = now + (repeat ? 60000 : 15000);
        this.displayLimit = onlyDisplay ? painted : undefined;
      }
      this.fps = Math.min(this.cap, Math.max(10, target));
      this.slow = this.good = this.clean = 0;
    } else if (before < this.cap && !congested && now >= this.probeAfter && peakMs < queueBudget / 2 && excess < 60 &&
        renderedFps >= this.fps * 0.8 && dropped <= decoded * 0.1) {
      // Recover sooner only with fresh network *and* renderer evidence.
      // Slower sources and missing RTT reports keep the conservative ramp.
      const clear = fresh && excess < 30 && peakMs < period && renderedFps >= before * 0.9 &&
        decoded >= 8 && dropped <= decoded * 0.02 && decodeMs < period;
      this.clean = clear ? this.clean + 1 : 0;
      if (++this.good >= 4 || this.clean >= 2) {
        this.lastRaise = now;
        this.fps = Math.min(this.cap, before + Math.max(3, Math.round(before / 4)));
        this.good = this.clean = 0;
      }
    } else {
      this.good = this.clean = 0;
    }
    return this.fps === before ? undefined : this.fps;
  }
}
