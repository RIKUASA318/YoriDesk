import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InputFlow } from './input-flow.mjs';

const mouse = (x, mask = 0, modifiers = []) => ({
  union: { case: 'mouseEvent', value: { mask, x, y: 0, modifiers } },
});
const key = { union: { case: 'keyEvent', value: {} } };

function fixture(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let now = 0;
  const events = [];
  const socket = { bufferedAmount: 32768 };
  const flow = new InputFlow({ send: msg => events.push(msg) }, new Set([{ bufferedAmount: 0 }, socket]), () => now);
  const tick = ms => {
    now += ms;
    t.mock.timers.tick(ms);
  };
  return { flow, events, socket, tick };
}

test('normal input is synchronous; a backed-up socket keeps the leading and final hover', t => {
  const { flow, events, socket, tick } = fixture(t);
  socket.bufferedAmount = 0;
  for (let x = 0; x < 3; x++) flow.send(mouse(x));
  assert.deepEqual(events, [mouse(0), mouse(1), mouse(2)]);
  tick(20);
  socket.bufferedAmount = 32768;
  flow.send(mouse(3));
  for (let i = 4; i <= 18; i++) {
    tick(1);
    flow.send(mouse(i));
  }
  assert.deepEqual(events.slice(3), [mouse(3)]);
  tick(1);
  assert.deepEqual(events.slice(3), [mouse(3), mouse(18)]);
  flow.send(mouse(19));
  socket.bufferedAmount = 0;
  flow.send(mouse(20));
  tick(40);
  assert.deepEqual(events.slice(5), [mouse(20)]);
});

test('clicks, multi-button drags, modifiers, relative movement, scrolling and typing preserve order', t => {
  const { flow, events, tick } = fixture(t);
  const batch = [
    mouse(0), mouse(1), mouse(2), mouse(2, 9), mouse(3), mouse(4),
    mouse(4, 17), mouse(5), mouse(5, 10), mouse(6), mouse(7), mouse(7, 18),
    mouse(8), mouse(9), key, mouse(10), mouse(11, 5), mouse(12), mouse(13, 3),
    mouse(14), mouse(15, 0, [1]), mouse(16), mouse(17, 4),
  ];
  for (const message of batch) flow.send(message);
  tick(50);
  assert.deepEqual(events, batch.filter((_, i) => i !== 1 && i !== 12));
});

test('queued positions do not cross a display change, offline event or session close', t => {
  const { flow, events, tick } = fixture(t);
  for (const x of [0, 2, 4]) {
    flow.send(mouse(x));
    flow.send(mouse(x + 1));
    flow.discard();
  }
  flow.send(mouse(6));
  flow.send(mouse(7));
  flow.close();
  flow.send(key);
  tick(5000);
  assert.deepEqual(events, [mouse(0), mouse(2), mouse(4), mouse(6)]);
});
