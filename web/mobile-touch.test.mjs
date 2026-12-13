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

function session(t) {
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
  const sent = [];
  const abort = new AbortController();
  let zoom;
  const input = {
    pointerButton: (at, down) => sent.push([down ? 'down' : 'up', at.button || 0]),
    pointerMove: at => sent.push(['move', at.clientX, at.clientY]),
    scroll: (x, y) => sent.push(['scroll', x, y]),
  };
  screen.style = {};
  const phone = mountTouch({ canvas: screen, input, geometry }, screen, abort.signal, scale => { zoom = scale; });
  function emit(type, points, time = 0) {
    const event = new Event('touch' + type, { cancelable: true });
    event.touches = points.map(([clientX, clientY]) => ({ clientX, clientY }));
    Object.defineProperty(event, 'timeStamp', { value: time });
    screen.dispatchEvent(event);
  }
  return { emit, sent, abort, phone, view, resize, zoom: () => zoom };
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
  phone.toggleZoom();
  swipe(400);
  assert.deepEqual(sent, [['move', 200, 400], ['scroll', 0, 40]]);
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
  assert.deepEqual(sent.at(-1), ['scroll',0,120]);
  assert.equal(zoom(), 2);
  phone.resize();
  assert.equal(zoom(), 1);
});
