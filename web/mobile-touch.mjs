// A portrait phone may need more than 6× to cover the screen with a 32:9 desktop.
function zoomScale(view, width, height, zoom) {
  const cover = Math.max(view.width / width, view.height / height);
  return zoom === 'fill' ? cover : Math.max(1, Math.min(Math.max(6, cover), zoom));
}

// The canvas is exactly the size of the fitted image. Ferry maps its transformed
// bounding box back to the remote display, including the display's x/y offset.
export function fitImage(view, image, zoom = 1, x = 0, y = 0) {
  const fit = Math.min(view.width / image.width, view.height / image.height);
  const width = image.width * fit;
  const height = image.height * fit;
  const scale = zoomScale(view, width, height, zoom);
  const bound = (value, overflow) => {
    if (overflow <= 0) return 0;
    const limit = overflow / 2;
    return Math.max(-limit, Math.min(limit, value));
  };
  return {
    width, height, scale,
    x: bound(x, width * scale - view.width),
    y: bound(y, height * scale - view.height),
  };
}

export function mountTouch(run, screen, signal, onZoom, onCursor = () => {}) {
  const { canvas, input } = run;
  let view, image;
  // Fill follows the viewport, even when its current ratio happens to match a preset.
  let filling = false;
  let single, pair, previousTap, frame, lift;
  function stopScroll() {
    if (frame !== undefined) window.cancelAnimationFrame(frame);
    frame = undefined;
  }
  // Ferry's wheel uses 100 CSS pixels per notch. Give a deliberate swipe a
  // shorter first step, then use distance, not event count, for 60–120 Hz.
  function scroll(gesture, dx, dy) {
    const horizontal = Math.abs(dx) > Math.abs(dy);
    const delta = horizontal ? dx : dy;
    if (!delta) return;
    const direction = Math.sign(delta);
    if (gesture.horizontal !== horizontal || gesture.direction !== direction) {
      gesture.horizontal = horizontal;
      gesture.direction = direction;
      gesture.remaining = 24;
    }
    gesture.remaining -= Math.abs(delta);
    if (gesture.remaining > 0) return;
    const steps = 1 + Math.floor(-gesture.remaining / 80);
    gesture.remaining += steps * 80;
    const pixels = direction * steps * 100;
    input.scroll(horizontal ? pixels : 0, horizontal ? 0 : pixels);
  }
  // A quick flick may add up to three notches. Stop on any new interaction.
  function glide(gesture, time) {
    if (gesture?.mode !== 'scroll' || time - gesture.time > 65 ||
        !window.requestAnimationFrame || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const speed = Math.hypot(gesture.vx, gesture.vy);
    if (!(speed > .52)) return;
    const distance = Math.min(240, speed * 100);
    let last = 0;
    const began = performance.now();
    function step(now) {
      frame = undefined;
      const elapsed = now - began;
      if (signal.aborted || document.hidden || elapsed > 420) return;
      const t = Math.max(0, Math.min(1, elapsed / 360));
      const amount = (1 - Math.pow(1 - t, 3)) * distance;
      if (amount > last) scroll(gesture, (amount - last) * gesture.vx / speed, (amount - last) * gesture.vy / speed);
      last = amount;
      if (t < 1) frame = window.requestAnimationFrame(step);
    }
    frame = window.requestAnimationFrame(step);
  }
  let pad = false;
  // Store the pointer in image coordinates. A keyboard resize, pan or rotation
  // cannot change the point a subsequent trackpad tap will click.
  let cursor = { x: 0, y: 0 };
  function pointer() {
    const x = view.width / 2 + image.x + cursor.x * image.width * image.scale;
    const y = view.height / 2 + image.y + cursor.y * image.height * image.scale;
    onCursor(pad, x, y);
    return { clientX: view.left + x, clientY: view.top + y };
  }
  function moveCursor(dx, dy, elapsed) {
    const w = image.width * image.scale;
    const h = image.height * image.scale;
    const clamp = value => Math.min(0.5, Math.max(-0.5, value));
    // Slow movement for precision, a longer swipe for crossing the desktop.
    // Velocity keeps the same feel on 60 Hz and 120 Hz touch panels.
    const speed = Math.hypot(dx, dy) / Math.max(5, elapsed);
    const gain = Math.min(2.4, 0.55 + 1.25 * speed);
    cursor.x = clamp(cursor.x + dx * gain / w);
    cursor.y = clamp(cursor.y + dy * gain / h);
    const x = cursor.x * w + image.x;
    const y = cursor.y * h + image.y;
    const edge = (v, size) => Math.sign(v) * Math.max(0, Math.abs(v) - Math.max(0, size / 2 - 18));
    if (image.scale > 1 && (edge(x, view.width) || edge(y, view.height))) {
      draw(image.scale, image.x - edge(x, view.width), image.y - edge(y, view.height));
    }
    return pointer();
  }
  function centerCursor() {
    cursor = { x: -image.x / (image.width * image.scale), y: -image.y / (image.height * image.scale) };
  }
  function draw(scale, x, y) {
    image = fitImage(view, run.geometry, scale, x, y);
    // Tablet CSS can fit the canvas during reflow, before ResizeObserver runs.
    canvas.style.width = `var(--fit-width, ${image.width}px)`;
    canvas.style.height = `var(--fit-height, ${image.height}px)`;
    canvas.style.transform = `translate(${image.x}px, ${image.y}px) scale(${image.scale})`;
    if (pad) pointer();
    onZoom(image.scale, (view.width - image.width * image.scale) / 2 - image.x, filling);
  }
  function cancel() {
    stopScroll();
    previousTap = lift = undefined;
    if (single?.drag) input.pointerButton(single.last, false);
    single = pair = null;
  }
  function scaleAroundFocus(fitted, zoom) {
    const scale = zoomScale(view, fitted.width, fitted.height, filling ? 'fill' : zoom);
    if (pad) {
      draw(scale, -cursor.x * fitted.width * scale, -cursor.y * fitted.height * scale);
    } else {
      const ratio = fitted.width * scale / (image.width * image.scale);
      draw(scale, image.x * ratio, image.y * ratio);
    }
  }
  function resize(preserve = false) {
    cancel();
    view = screen.getBoundingClientRect();
    if (!view.width || !view.height || !run.geometry.width || !run.geometry.height) {
      image = null;
      return;
    }
    // Keep the same point under the centre on rotation. Only switching the
    // remote display or resolution resets the zoom and cursor.
    if (preserve && image) {
      scaleAroundFocus(fitImage(view, run.geometry), image.scale);
    } else {
      filling = false;
      cursor = { x: 0, y: 0 };
      draw(1, 0, 0);
    }
  }
  const observer = new ResizeObserver(() => resize(true));
  observer.observe(screen);
  signal.addEventListener('abort', () => { observer.disconnect(); cancel(); });
  window.addEventListener('blur', cancel, { signal });
  document.addEventListener('visibilitychange', cancel, { signal });
  document.addEventListener('pointerdown', stopScroll, { signal, capture: true });
  resize();

  // Defer the press until a drag or release. A second finger starting a
  // pinch must never send a left click to the computer.
  const point = ({ clientX, clientY }) => ({ clientX, clientY });
  function fingers([a, b]) {
    return {
      x: (a.clientX + b.clientX) / 2 - view.left - view.width / 2,
      y: (a.clientY + b.clientY) / 2 - view.top - view.height / 2,
      span: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
    };
  }
  function start(e) {
    if (!image) return;
    e.preventDefault();
    const prior = previousTap;
    cancel();
    if (Array.from(e.touches).some(t => t.target && !screen.contains(t.target))) return;
    view = screen.getBoundingClientRect();
    if (e.touches.length === 1 && (pad || e.target === canvas)) {
      const at = point(e.touches[0]);
      // The image can reach the iPhone home indicator. Taps still reach
      // the taskbar, but an upward system swipe must not start a drag.
      const bottomEdge = run.handset && view.width > view.height &&
        view.top + view.height >= window.innerHeight - 1 && at.clientY >= window.innerHeight - 16;
      single = { at, last: at, finger: at, time: e.timeStamp, movedAt: e.timeStamp, prior, bottomEdge };
    } else if (e.touches.length === 2) {
      const origin = fingers(e.touches);
      pair = { origin, last: origin, initial: image, time: e.timeStamp };
    }
  }
  function move(e) {
    e.preventDefault();
    if (pair && e.touches.length === 2) {
      const { origin, initial, last } = pair;
      const next = fingers(e.touches);
      if (!pair.mode) {
        if ((!pad && initial.scale > 1) || Math.abs(next.span - origin.span) > 8) pair.mode = 'zoom';
        else if (Math.hypot(next.x - origin.x, next.y - origin.y) > 10) {
          if (!pad && (Math.abs(origin.x) > initial.width / 2 || Math.abs(origin.y) > initial.height / 2)) return;
          pair.mode = 'scroll';
          input.pointerMove(pad ? pointer() : { clientX: view.left + view.width / 2 + origin.x,
            clientY: view.top + view.height / 2 + origin.y });
        } else return;
      }
      if (pair.mode === 'scroll') {
        const dx = last.x - next.x;
        const dy = last.y - next.y;
        const elapsed = Math.max(6, e.timeStamp - pair.time);
        const fresh = pair.vx === undefined || elapsed > 65;
        pair.vx = fresh ? dx / elapsed : .6 * dx / elapsed + .4 * pair.vx;
        pair.vy = fresh ? dy / elapsed : .6 * dy / elapsed + .4 * pair.vy;
        pair.time = e.timeStamp;
        scroll(pair, dx, dy);
      } else {
        // Panning can change finger spacing slightly. Keep fill until an intentional pinch.
        if (Math.abs(next.span - origin.span) > 8) filling = false;
        const scale = filling ? initial.scale :
          zoomScale(view, initial.width, initial.height, initial.scale * next.span / origin.span);
        const ratio = scale / initial.scale;
        draw(scale, next.x + (initial.x - origin.x) * ratio, next.y + (initial.y - origin.y) * ratio);
      }
      pair.last = next;
    } else if (single && e.touches.length === 1) {
      const at = point(e.touches[0]);
      if (single.bottomEdge && !single.drag && !single.moved) {
        const rise = single.at.clientY - at.clientY;
        if (rise > 3 && rise > Math.abs(single.at.clientX - at.clientX)) return cancel();
      }
      if (pad) {
        if (!single.moved) {
          const threshold = e.timeStamp - single.time >= 350 ? 7 : 4;
          if (Math.hypot(at.clientX - single.at.clientX, at.clientY - single.at.clientY) < threshold) return;
          single.moved = true;
          if (e.timeStamp - single.time >= 350) {
            input.pointerButton(pointer(), true);
            single.drag = true;
          }
        }
        single.last = moveCursor(at.clientX - single.finger.clientX, at.clientY - single.finger.clientY, e.timeStamp - single.movedAt);
        single.movedAt = e.timeStamp;
        single.finger = at;
        input.pointerMove(single.last);
        return;
      }
      if (!single.drag) {
        if (Math.hypot(at.clientX - single.at.clientX, at.clientY - single.at.clientY) < 7) return;
        input.pointerButton(single.at, true);
        single.drag = true;
      }
      single.last = at;
      input.pointerMove(at);
    }
  }
  function end(e) {
    if (pad && pair?.mode === 'zoom') {
      centerCursor();
      pointer();
    }
    let tap;
    if (single && !single.drag && !single.moved && !e.touches.length) {
      const at = { ...(pad ? pointer() : single.at), button: e.timeStamp - single.time >= 500 ? 2 : 0 };
      // Preserve native double clicks despite a few pixels of finger jitter.
      // Each tap is sent immediately, never synthesise an extra click.
      const prior = single.prior;
      if (!at.button && !pad && prior && e.timeStamp - prior.time <= 320 &&
          Math.hypot(at.clientX - prior.clientX, at.clientY - prior.clientY) <= 8) {
        at.clientX = prior.clientX;
        at.clientY = prior.clientY;
      } else if (!at.button && !pad) tap = { ...at, time: e.timeStamp };
      input.pointerButton(at, true);
      input.pointerButton(at, false);
    }
    const swipe = pair || lift;
    cancel();
    previousTap = tap;
    // On a physical touchscreen the two fingers usually lift a few ms apart.
    if (e.touches.length === 1 && swipe?.mode === 'scroll') lift = swipe;
    if (!e.touches.length) glide(swipe, e.timeStamp);
  }
  for (const [type, fn] of Object.entries({ touchstart: start, touchmove: move, touchend: end, touchcancel: cancel })) {
    screen.addEventListener(type, fn, { passive: false, signal });
  }
  function setZoom(scale) {
    if (!image) return;
    cancel();
    filling = scale === 'fill';
    scaleAroundFocus(image, scale);
  }
  return {
    resize, setZoom, cancel,
    setTrackpad(value) {
      cancel();
      pad = value;
      if (!image) return;
      centerCursor();
      pointer();
    },
    wheel(dy) {
      stopScroll();
      if (!image) return;
      input.pointerMove(pad ? pointer() : { clientX: view.left + view.width / 2, clientY: view.top + view.height / 2 });
      input.scroll(0, dy);
    },
  };
}
