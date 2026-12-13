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

export function mountTouch(run, screen, signal, onZoom) {
  const { canvas, input } = run;
  let view, image;
  let single, pair;
  function draw(scale, x, y) {
    image = fitImage(view, run.geometry, scale, x, y);
    canvas.style.width = image.width + 'px';
    canvas.style.height = image.height + 'px';
    canvas.style.transform = `translate(${image.x}px, ${image.y}px) scale(${image.scale})`;
    onZoom(image.scale, (view.height - image.height * image.scale) / 2 - image.y,
      (view.width - image.width * image.scale) / 2 - image.x);
  }
  function cancel() {
    if (single?.drag) input.pointerButton(single.last, false);
    single = pair = null;
  }
  function resize(preserve = false) {
    cancel();
    const previousWidth = view?.width;
    view = screen.getBoundingClientRect();
    if (!view.width || !view.height || !run.geometry.width || !run.geometry.height) {
      image = null;
      return;
    }
    // Keep the same focus point as the toolbar or keyboard moves. Refit on
    // rotation or when the peer switches monitors/resolutions.
    if (preserve && image && previousWidth === view.width) {
      const ratio = fitImage(view, run.geometry).width / image.width;
      draw(image.scale, image.x * ratio, image.y * ratio);
    } else draw(1, 0, 0);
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
    if (e.touches.length === 1 && e.target === canvas) {
      const at = point(e.touches[0]);
      single = { at, last: at, time: e.timeStamp };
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
        if (initial.scale > 1 || Math.abs(next.span - origin.span) > 8) pair.mode = 'zoom';
        else if (Math.hypot(next.x - origin.x, next.y - origin.y) > 10) {
          if (Math.abs(origin.x) > initial.width / 2 || Math.abs(origin.y) > initial.height / 2) return;
          pair.mode = 'scroll';
          input.pointerMove({ clientX: view.left + view.width / 2 + origin.x,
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
    if (single && !single.drag && !e.touches.length) {
      const at = { ...single.at, button: e.timeStamp - single.time >= 500 ? 2 : 0 };
      input.pointerButton(at, true);
      input.pointerButton(at, false);
    }
    cancel();
  }
  for (const [type, fn] of Object.entries({ touchstart: start, touchmove: move, touchend: end, touchcancel: cancel })) {
    screen.addEventListener(type, fn, { passive: false, signal });
  }
  function setZoom(scale) {
    if (image) draw(scale, image.x * scale / image.scale, image.y * scale / image.scale);
  }
  return {
    resize, setZoom,
    toggleZoom() { setZoom(image?.scale > 1 ? 1 : 2); },
  };
}
