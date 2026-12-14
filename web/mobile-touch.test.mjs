import test from 'node:test';
import assert from 'node:assert/strict';
import { fitImage, mountTouch } from './mobile-touch.mjs';

const geometry = { x: 0, y: 0, width: 1600, height: 900 };

test('fit and pan keep the desktop in view in both orientations', () => {
  const portrait = { width: 400, height: 800 };
  assert.deepEqual(fitImage(portrait, geometry, 0.5, 1000, 1000),
    { width: 400, height: 225, scale: 1, x: 0, y: 0 });
  assert.deepEqual(fitImage(portrait, geometry, 2, 300, -1000),
    { width: 400, height: 225, scale: 2, x: 200, y: 0 });
  assert.deepEqual(fitImage({ width: 800, height: 360 }, geometry, 9, -5000, 8000),
    { width: 640, height: 360, scale: 6, x: -1520, y: 900 });
});

function session(t, display = geometry, handset = false) {
  let resize;
  for (const key of ['window', 'document', 'ResizeObserver']) {
    t.after(() => { delete globalThis[key]; });
  }
  globalThis.window = new EventTarget();
  globalThis.document = new EventTarget();
  globalThis.ResizeObserver = class {
    constructor(fn) { resize = fn; }
    observe() {}
    disconnect() {}
  };
  const screen = new EventTarget();
  const view = { width: 400, height: 800, top: 0, left: 0 };
  screen.getBoundingClientRect = () => ({ ...view });
  const sent = [], clicks = [];
  const abort = new AbortController();
  let zoom, filling;
  const input = {
    pointerButton(at, down) {
      if (down) clicks.push([at.clientX, at.clientY]);
      sent.push([down ? 'down' : 'up', at.button || 0]);
    },
    pointerMove: at => sent.push(['move', at.clientX, at.clientY]),
    scroll: (x, y) => sent.push(['scroll', x, y]),
  };
  screen.style = {};
  const phone = mountTouch({ canvas: screen, input, geometry: display, handset }, screen, abort.signal, (scale, margin, fill) => {
    zoom = scale;
    filling = fill;
  });
  function emit(type, points, time = 0) {
    const event = new Event('touch' + type, { cancelable: true });
    event.touches = points.map(([clientX, clientY]) => ({ clientX, clientY }));
    Object.defineProperty(event, 'timeStamp', { value: time });
    screen.dispatchEvent(event);
  }
  return { emit, sent, clicks, abort, phone, view, resize, zoom: () => zoom, filling: () => filling };
}

test('pinching and lifting fingers separately does not click the peer', t => {
  const { emit, sent, zoom, resize, view } = session(t);
  emit('start', [[150, 400]]);
  emit('start', [[150, 400], [250, 400]]);
  emit('move', [[100, 400], [300, 400]]);
  emit('end', [[100, 400]]);
  emit('end', []);
  assert.deepEqual(sent, []);
  assert.equal(zoom(), 2);
  view.height = 520;
  resize();
  assert.equal(zoom(), 2);
  view.width = 800;
  resize();
  assert.equal(zoom(), 2);
});

test('tap, long press and cancelled drag release their buttons exactly once', t => {
  const { emit, sent, abort } = session(t);
  emit('start', [[210, 380]]);
  emit('end', [], 110);
  emit('start', [[210, 380]]);
  emit('end', [], 550);
  emit('start', [[210, 380]]);
  emit('move', [[240, 390]]);
  emit('cancel', []);
  abort.abort();
  emit('start', [[210, 380]]);
  emit('end', []);
  assert.deepEqual(sent, [
    ['down', 0], ['up', 0], ['down', 2], ['up', 2],
    ['down', 0], ['move', 240, 390], ['up', 0],
  ]);
});

test('two-finger swipes scroll only over the fitted image and pan when enlarged', t => {
  const { emit, sent, phone } = session(t);
  function swipe(y) {
    emit('start', [[150, y], [250, y]]);
    emit('move', [[150, y - 40], [250, y - 40]]);
    emit('end', []);
  }
  swipe(150);
  swipe(400);
  phone.setZoom(2);
  swipe(400);
  assert.deepEqual(sent, [['move', 200, 400], ['scroll', 0, 100]]);
});

test('two-finger scrolling starts at 24 px and follows distance at either refresh rate', t => {
  const { emit, sent } = session(t);
  for (const step of [4, 2]) {
    sent.length = 0;
    const fingers = dy => [[110, 490 - dy], [220, 490 - dy]];
    emit('start', fingers(0), 0);
    for (let dy = step; dy <= 184; dy += step) {
      emit('move', fingers(dy), dy * 1000 / 240);
      const count = sent.filter(([kind]) => kind === 'scroll').length;
      assert.equal(count, dy < 24 ? 0 : 1 + Math.floor((dy - 24) / 80));
    }
    emit('move', fingers(160), 820);
    assert.deepEqual(sent.at(-1), ['scroll', 0, -100]);
    emit('end', [], 910);
  }
});

test('horizontal scroll and short cancelled swipes cannot leave vertical wheel residue', t => {
  const { emit, sent } = session(t);
  const start = [[140, 400], [240, 400]];
  for (let i = 0; i < 3; i++) {
    emit('start', start);
    emit('move', [[140, 380], [240, 380]]);
    emit('cancel', []);
  }
  emit('start', start);
  emit('move', [[116, 400], [216, 400]]);
  assert.deepEqual(sent.filter(([kind]) => kind === 'scroll'), [['scroll', 100, 0]]);
});

test('trackpad moves without pressing and supports tap, hold, drag and zoomed scrolling', t => {
  const { emit, sent, phone, zoom } = session(t);
  phone.setTrackpad(true);
  emit('start', [[10, 700]]);
  emit('move', [[45, 710]], 40);
  emit('end', [], 70);
  assert.equal(sent.length, 1);
  assert.ok(sent[0][0] === 'move' && sent[0][1] > 200);
  emit('start', [[300, 300]]);
  emit('end', [], 50);
  emit('start', [[300, 300]]);
  emit('end', [], 550);
  emit('start', [[300, 300]]);
  emit('move', [[350, 280]], 450);
  emit('end', [], 500);
  assert.deepEqual(sent.slice(1).map(x => x[0]), ['down','up','down','up','down','move','up']);
  assert.deepEqual(sent[3], ['down', 2]);
  phone.setZoom(2);
  emit('start', [[100,300],[120,300]]);
  emit('move', [[100,180],[120,180]], 70);
  emit('end', [], 80);
  assert.deepEqual(sent.at(-1), ['scroll',0,200]);
  assert.equal(zoom(), 2);
  phone.resize();
  assert.equal(zoom(), 1);
});

test('double tap tolerates jitter without delaying or adding clicks', t => {
  const { emit, clicks } = session(t);
  function tap(x, when) {
    emit('start', [[x, 380]], when);
    emit('end', [], when + 45);
  }
  tap(118, 0);
  assert.deepEqual(clicks, [[118, 380]]);
  tap(123, 160);
  tap(155, 260);
  tap(159, 680);
  assert.deepEqual(clicks, [[118, 380], [118, 380], [155, 380], [159, 380]]);
});

test('a two-finger flick coasts only after both fingers lift and stops on new input', t => {
  const { emit, sent, abort } = session(t);
  let frame;
  window.matchMedia = () => ({ matches: false });
  window.requestAnimationFrame = fn => { frame = fn; return 1; };
  window.cancelAnimationFrame = () => { frame = undefined; };
  function flick() {
    emit('start', [[170,410],[230,410]], 0);
    emit('move', [[170,320],[230,320]], 45);
    emit('end', [[230,320]], 50);
    assert.equal(frame, undefined);
    emit('end', [], 63);
  }
  flick();
  frame(performance.now() + 50);
  assert.equal(sent.at(-1)[0], 'scroll');
  assert.ok(sent.at(-1)[2] > 0 && sent.at(-1)[2] < 300);
  emit('start', [[170,350]], 140);
  assert.equal(frame, undefined);
  emit('cancel', []);
  window.matchMedia = () => ({ matches: true });
  flick();
  assert.equal(frame, undefined);
  window.matchMedia = () => ({ matches: false });
  flick();
  abort.abort();
  assert.equal(frame, undefined);
});

test('fill zoom covers a portrait viewport and can be reset without remote input', t => {
  const { phone, zoom, sent } = session(t);
  phone.setZoom('fill');
  assert.equal(zoom(), 800 / 225);
  phone.setZoom(1);
  assert.equal(zoom(), 1);
  assert.deepEqual(sent, []);
});

test('fill follows rotation and the keyboard, even through a perfect fit', t => {
  const { phone, zoom, filling, view, resize, sent } = session(t);
  phone.setZoom('fill');
  view.width = 800;
  view.height = 450;
  resize();
  assert.equal(zoom(), 1);
  assert.ok(filling());
  view.height = 360;
  resize();
  assert.equal(zoom(), 1.25);
  view.width = 400;
  view.height = 800;
  resize();
  assert.equal(zoom(), 800 / 225);
  phone.resize();
  assert.equal(zoom(), 1);
  assert.ok(!filling());
  assert.deepEqual(sent, []);
});

test('fill covers a portrait phone even with a 32:9 remote desktop', t => {
  const { phone, zoom, view, resize } = session(t, { width: 3840, height: 1080 });
  phone.setZoom('fill');
  assert.equal(zoom(), 800 / 112.5);
  [view.width, view.height] = [800, 400];
  resize();
  assert.equal(zoom(), 400 / 225);
});

test('two-finger pan preserves fill, a pinch switches back to manual zoom', t => {
  const { phone, emit, zoom, filling, view, resize, sent } = session(t);
  phone.setZoom('fill');
  emit('start', [[150, 400], [250, 400]]);
  emit('move', [[175, 400], [276, 400]]);
  assert.ok(filling());
  assert.equal(zoom(), 800 / 225);
  emit('move', [[200, 400], [250, 400]]);
  emit('end', []);
  assert.ok(!filling());
  view.width = 800;
  view.height = 360;
  resize();
  assert.equal(zoom(), 400 / 225);
  assert.deepEqual(sent, []);
});

test('fixed presets replace fill and retain their ratios when rotating a trackpad session', t => {
  const { phone, zoom, filling, view, resize, sent } = session(t);
  phone.setTrackpad(true);
  for (const scale of [1.5, 2, 3, 1]) {
    phone.setZoom('fill');
    phone.setZoom(scale);
    [view.width, view.height] = [view.height, view.width];
    resize();
    assert.equal(zoom(), scale);
    assert.ok(!filling());
  }
  assert.deepEqual(sent, []);
});

test('full-height phone keeps taskbar taps but discards home swipes before a remote drag', t => {
  const { view, resize, emit, sent } = session(t, geometry, true);
  window.innerHeight = 440;
  Object.assign(view, { width: 810, height: 440 });
  resize();
  emit('start', [[401, 436]]);
  emit('move', [[402, 428]]);
  emit('move', [[403, 396]]);
  emit('end', []);
  assert.deepEqual(sent, []);
  emit('start', [[401, 436]]);
  emit('end', [], 100);
  assert.deepEqual(sent, [['down', 0], ['up', 0]]);
});
