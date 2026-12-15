// Measure against the actual toolbar row. The button can wrap after a resize,
// a language change or a longer latency reading.
export function fitDesktopMenu(menu, viewport = window) {
  const anchor = menu.parentElement.getBoundingClientRect();
  const gap = 8;
  const bar = menu.closest('.session-bar').getBoundingClientRect();
  // Clear all rows when possible. Reserve room for the heading and one control.
  const minPanel = 104;
  const top = Math.min(bar.bottom + gap, Math.max(anchor.bottom, viewport.innerHeight - gap - minPanel));
  const shift = Math.min(0, viewport.innerWidth - gap - anchor.left - menu.offsetWidth);
  menu.style.setProperty('--menu-left', Math.max(gap - anchor.left, shift) + 'px');
  menu.style.setProperty('--menu-gap', top - anchor.bottom + 'px');
  menu.style.setProperty('--menu-height', Math.max(0, viewport.innerHeight - top - gap) + 'px');
}

export function desktopBar(stage) {
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const bar = stage.querySelector('.session-bar');
  const fitMenu = () => {
    const open = bar.querySelector('.tb-popover:not([hidden])');
    if (open) fitDesktopMenu(open);
  };
  const observer = new ResizeObserver(fitMenu);
  observer.observe(bar);
  observer.observe(bar.querySelector('.session-left'));
  window.addEventListener('resize', fitMenu, { signal });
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
    observer.disconnect();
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
    if (!landscape.matches || stage.matches('.typing, .bar-hidden, .keep-rail') || stage.querySelector('dialog[open]')) return;
    timer = setTimeout(() => {
      if (stage.querySelector('dialog[open], :active, .phone-offline:not([hidden])') || stage.matches('.typing, .keep-rail')) return;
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
  // Use the dock itself, never the canvas or the OS gesture inset, to hide it.
  if (stage.classList.contains('handset')) {
    const actions = stage.querySelector('.phone-actions');
    let start, swiped;
    on(actions, 'pointerdown', event => {
      swiped = false;
      start = event.isPrimary && !landscape.matches ? event : null;
    });
    on(actions, 'pointercancel', () => { start = null; });
    on(actions, 'pointerup', event => {
      if (start?.pointerId !== event.pointerId) return;
      const dy = event.clientY - start.clientY;
      const dx = event.clientX - start.clientX;
      start = null;
      if (!landscape.matches && dy > 20 && dy > Math.abs(dx)) {
        swiped = true;
        stage.classList.add('bar-hidden');
      }
    });
    actions.addEventListener('click', event => {
      if (swiped && event.detail) {
        event.preventDefault();
        event.stopPropagation();
      }
    }, { capture: true, signal });
  }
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
    // The phone toolbar docks on different edges in portrait and landscape.
    if (location && stage.closest('.app-rail')) {
      location = drag = null;
      handle.classList.remove('moved');
      handle.style.removeProperty('left');
      handle.style.removeProperty('top');
    }
    schedule();
  });
  on(stage, 'pointerdown', () => clearTimeout(timer));
  for (const type of ['pointerup', 'pointercancel', 'click']) on(stage, type, schedule);
  signal.addEventListener('abort', () => { clearTimeout(timer); observer.disconnect(); }, { once: true });
  schedule();
  return schedule;
}

// A detached toolbar is always constrained to the safe area. The peer label
// doubles as a drag handle so none of the remote canvas has to intercept drags.
export function movableBar(stage, bar, dock, signal) {
  const grip = bar.querySelector('.session-left');
  let point, drag;
  function place(x, y) {
    const box = stage.getBoundingClientRect();
    const area = getComputedStyle(stage);
    const px = name => parseFloat(area[name]) || 0;
    const minX = box.left + px('paddingLeft') + 4;
    const minY = box.top + px('paddingTop') + 4;
    const maxX = Math.max(minX, box.right - px('paddingRight') - bar.offsetWidth - 4);
    const maxY = Math.max(minY, box.bottom - px('paddingBottom') - bar.offsetHeight - 4);
    const left = Math.max(minX, Math.min(maxX, x ?? minX + point.x * (maxX - minX)));
    const top = Math.max(minY, Math.min(maxY, y ?? minY + point.y * (maxY - minY)));
    bar.style.left = left - box.left + 'px';
    bar.style.top = top - box.top + 'px';
    point = { x: (left - minX) / Math.max(1, maxX - minX), y: (top - minY) / Math.max(1, maxY - minY) };
  }
  function reset() {
    drag = point = null;
    bar.classList.remove('floating');
    bar.style.removeProperty('left');
    bar.style.removeProperty('top');
  }
  const observer = new ResizeObserver(() => {
    if (point && bar.offsetWidth && !drag) place();
  });
  observer.observe(stage);
  observer.observe(bar);
  signal.addEventListener('abort', () => { observer.disconnect(); reset(); });
  dock.addEventListener('click', reset, { signal });
  grip.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    const bounds = bar.getBoundingClientRect();
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: e.clientX - bounds.left, dy: e.clientY - bounds.top };
    grip.setPointerCapture(e.pointerId);
  }, { signal });
  grip.addEventListener('pointermove', e => {
    if (e.pointerId !== drag?.id) return;
    if (!point && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8) return;
    bar.classList.add('floating');
    place(e.clientX - Math.min(drag.dx, grip.offsetWidth), e.clientY - drag.dy);
  }, { signal });
  grip.addEventListener('lostpointercapture', () => { drag = null; }, { signal });
  return reset;
}
