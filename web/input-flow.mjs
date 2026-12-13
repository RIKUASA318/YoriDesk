// A regular hover is an absolute position, so a newer one supersedes it.
// Only pace bursts on a backed-up socket. Keep the leading move immediate,
// and send the latest position before a click, key, wheel or relative move.
const BACKLOG_BYTES = 16 * 1024;
const BURST_MS = 16;

export class InputFlow {
  constructor(session, sockets, now = () => performance.now()) {
    this.session = session;
    this.sockets = sockets;
    this.now = now;
    this.last = -Infinity;
    this.held = 0;
    this.closed = false;
  }

  backedUp() {
    for (const socket of this.sockets) {
      if (socket.bufferedAmount >= BACKLOG_BYTES) return true;
    }
    return false;
  }

  send(message) {
    // On transport loss, detach() still releases held keys and buttons.
    // Writing to an ended session would interrupt cleanup of the whole UI.
    if (this.closed || this.session.isClosed) return;
    const { union } = message;
    const mouse = union.case === 'mouseEvent' && union.value;
    if (mouse && mouse.mask === 0 && !mouse.modifiers.length && !this.held) {
      const now = this.now();
      const remaining = this.last + BURST_MS - now;
      if (remaining > 0 && this.backedUp()) {
        this.pending = message;
        if (this.timer === undefined) {
          this.timer = setTimeout(() => {
            try { this.flush(); } catch { /* transport closed before the timer */ }
          }, remaining);
        }
        return;
      }
      if (this.pending) this.discard();
      this.last = now;
    } else {
      if (this.pending) this.flush();
      // RustDesk mouse masks use the low three bits for the action.
      if (mouse && (mouse.mask & 7) === 1) this.held |= mouse.mask >>> 3;
      if (mouse && (mouse.mask & 7) === 2) this.held &= ~(mouse.mask >>> 3);
    }
    this.session.send(message);
  }

  flush() {
    const latest = this.pending;
    this.discard();
    if (!latest || this.closed || this.session.isClosed) return;
    this.last = this.now();
    this.session.send(latest);
  }

  discard() {
    clearTimeout(this.timer);
    this.timer = this.pending = undefined;
    this.last = -Infinity;
  }

  close() {
    this.discard();
    this.closed = true;
  }
}
