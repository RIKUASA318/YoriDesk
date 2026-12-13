// The canvas is exactly the size of the fitted image. Ferry maps its transformed
// bounding box back to the remote display, including the display's x/y offset.
export function fitImage(view, image, zoom = 1, x = 0, y = 0) {
  const fit = Math.min(view.width / image.width, view.height / image.height);
  const width = image.width * fit;
  const height = image.height * fit;
  const scale = Math.max(1, Math.min(6, zoom));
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
  let single, pair;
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
  function moveCursor(dx, dy) {
    const w = image.width * image.scale;
    const h = image.height * image.scale;
    const clamp = value => Math.min(0.5, Math.max(-0.5, value));
    // Slow movement for precision, a longer swipe for crossing the desktop.
    const gain = Math.min(2.4, 0.72 + Math.hypot(dx, dy) / 10);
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
    canvas.style.width = image.width + 'px';
    canvas.style.height = image.height + 'px';
    canvas.style.transform = `translate(${image.x}px, ${image.y}px) scale(${image.scale})`;
    if (pad) pointer();
    onZoom(image.scale, (view.height - image.height * image.scale) / 2 - image.y,
      (view.width - image.width * image.scale) / 2 - image.x);
  }
  function cancel() {
    if (single?.drag) input.pointerButton(single.last, false);
    single = pair = null;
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
      const ratio = fitImage(view, run.geometry).width / image.width;
      draw(image.scale, image.x * ratio, image.y * ratio);
    } else {
      cursor = { x: 0, y: 0 };
      draw(1, 0, 0);
    }
  }
  const observer = new ResizeObserver(() => resize(true));
  observer.observe(screen);
  signal.addEventListener('abort', () => { observer.disconnect(); cancel(); });
  window.addEventListener('blur', cancel, { signal });
  document.addEventListener('visibilitychange', cancel, { signal });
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
    cancel();
    if (Array.from(e.touches).some(t => t.target && !screen.contains(t.target))) return;
    view = screen.getBoundingClientRect();
    if (e.touches.length === 1 && (pad || e.target === canvas)) {
      const at = point(e.touches[0]);
      single = { at, last: at, finger: at, time: e.timeStamp };
    } else if (e.touches.length === 2) {
      const origin = fingers(e.touches);
      pair = { origin, last: origin, initial: image };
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
        input.scroll(last.x - next.x, last.y - next.y);
      } else {
        const scale = Math.min(6, Math.max(1, initial.scale * next.span / origin.span));
        const ratio = scale / initial.scale;
        draw(scale, next.x + (initial.x - origin.x) * ratio, next.y + (initial.y - origin.y) * ratio);
      }
      pair.last = next;
    } else if (single && e.touches.length === 1) {
      const at = point(e.touches[0]);
      if (pad) {
        if (!single.moved) {
          if (Math.hypot(at.clientX - single.at.clientX, at.clientY - single.at.clientY) < 4) return;
          single.moved = true;
          if (e.timeStamp - single.time >= 350) {
            input.pointerButton(pointer(), true);
            single.drag = true;
          }
        }
        single.last = moveCursor(at.clientX - single.finger.clientX, at.clientY - single.finger.clientY);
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
    if (single && !single.drag && !single.moved && !e.touches.length) {
      const at = { ...(pad ? pointer() : single.at), button: e.timeStamp - single.time >= 500 ? 2 : 0 };
      input.pointerButton(at, true);
      input.pointerButton(at, false);
    }
    cancel();
  }
  for (const [type, fn] of Object.entries({ touchstart: start, touchmove: move, touchend: end, touchcancel: cancel })) {
    screen.addEventListener(type, fn, { passive: false, signal });
  }
  function setZoom(scale) {
    if (!image) return;
    if (pad) draw(scale, -cursor.x * image.width * scale, -cursor.y * image.height * scale);
    else draw(scale, image.x * scale / image.scale, image.y * scale / image.scale);
  }
  return {
    resize, setZoom,
    setTrackpad(value) {
      cancel();
      pad = value;
      if (!image) return;
      centerCursor();
      pointer();
    },
    wheel(dy) {
      if (!image) return;
      input.pointerMove(pad ? pointer() : { clientX: view.left + view.width / 2, clientY: view.top + view.height / 2 });
      input.scroll(0, dy);
    },
    toggleZoom() { setZoom(image?.scale > 1 ? 1 : 2); },
  };
}
