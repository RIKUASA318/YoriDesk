// Fullscreen only. Leave the normal browser layout untouched.
export function desktopBar(stage) {
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const bar = stage.querySelector('.session-bar');
  let timer;
  function reveal() {
    clearTimeout(timer);
    stage.classList.remove('desktop-hidden');
    if (document.fullscreenElement !== stage) return;
    timer = setTimeout(() => {
      if (!bar.matches(':hover, :focus-within') && !bar.querySelector('.tb-popover:not([hidden])')) {
        stage.classList.add('desktop-hidden');
      }
    }, 2400);
  }
  document.addEventListener('fullscreenchange', reveal, { signal });
  stage.addEventListener('pointermove', event => {
    if (event.clientY <= 12 && stage.classList.contains('desktop-hidden')) reveal();
  }, { signal });
  for (const event of ['focusin', 'focusout', 'pointerleave']) bar.addEventListener(event, reveal, { signal });
  return () => {
    clearTimeout(timer);
    stage.classList.remove('desktop-hidden');
    lifetime.abort();
  };
}

// The handle is a local control, always outside the remote input surface.
export function phoneBar(stage, handle, signal) {
  const landscape = matchMedia('(orientation: landscape)');
  let timer, drag, moved = false, location;
  const on = (el, type, fn) => el.addEventListener(type, fn, { signal });
  function schedule() {
    clearTimeout(timer);
    if (!landscape.matches || stage.matches('.typing, .bar-hidden') || stage.querySelector('dialog[open]')) return;
    timer = setTimeout(() => {
      if (stage.querySelector('dialog[open], :active') || stage.matches('.typing')) return;
      stage.classList.add('bar-hidden');
    }, 4200);
  }
  function position(x, y) {
    const screen = stage.querySelector('#screen').getBoundingClientRect();
    const bounds = stage.getBoundingClientRect();
    const left = Math.max(screen.left, Math.min(x, screen.right - 44));
    const top = Math.max(screen.top, Math.min(y, screen.bottom - 44));
    handle.classList.add('moved');
    handle.style.left = left - bounds.left + 'px';
    handle.style.top = top - bounds.top + 'px';
    location = { x: (left - screen.left) / Math.max(1, screen.width - 44),
      y: (top - screen.top) / Math.max(1, screen.height - 44) };
  }
  const observer = new ResizeObserver(() => {
    if (!location || !stage.classList.contains('bar-hidden')) return;
    const rect = stage.querySelector('#screen').getBoundingClientRect();
    position(rect.left + location.x * (rect.width - 44), rect.top + location.y * (rect.height - 44));
  });
  observer.observe(stage.querySelector('#screen'));
  on(handle, 'pointerdown', e => {
    if (!e.isPrimary) return;
    moved = false;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    handle.setPointerCapture(e.pointerId);
  });
  on(handle, 'pointermove', e => {
    if (drag?.id !== e.pointerId) return;
    if (!moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 7) return;
    moved = true;
    position(e.clientX - 22, e.clientY - 22);
  });
  on(handle, 'lostpointercapture', () => { drag = null; });
  on(handle, 'click', event => {
    if (moved && event.detail) return;
    stage.classList.remove('bar-hidden');
    schedule();
  });
  on(landscape, 'change', () => {
    stage.classList.remove('bar-hidden');
    schedule();
  });
  on(stage, 'pointerdown', () => clearTimeout(timer));
  for (const type of ['pointerup', 'pointercancel', 'click']) on(stage, type, schedule);
  on(signal, 'abort', () => { clearTimeout(timer); observer.disconnect(); });
  schedule();
  return schedule;
}
