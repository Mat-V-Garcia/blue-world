import test from 'node:test';
import assert from 'node:assert/strict';
import { axis, readPad, createPad, DEADZONE } from '../src/gamepad.js';

// A pretend controller: axes as a list, buttons as { index: true }.
function fake({ axes = [0, 0, 0, 0], buttons = {} } = {}) {
  const list = [];
  for (let i = 0; i < 17; i++) list.push({ pressed: !!buttons[i], value: buttons[i] ? 1 : 0 });
  return { connected: true, mapping: 'standard', axes, buttons: list };
}

test('the dead zone is 0.2', () => assert.equal(DEADZONE, 0.2));
test('drift inside the dead zone is zero', () => assert.equal(axis(0.19), 0));
test('full push is 1', () => assert.equal(axis(1), 1));
test('full push the other way is -1', () => assert.equal(axis(-1), -1));
test('just past the dead zone starts near zero', () => assert.ok(axis(0.21) > 0 && axis(0.21) < 0.05));
test('a value that is not a number is zero', () => assert.equal(axis(undefined), 0));
test('up on the stick is positive ly', () => assert.equal(readPad(fake({ axes: [0, -1, 0, 0] })).ly, 1));
test('a missing pad reads as everything released', () => {
  const s = readPad(null);
  assert.equal(s.connected, false); assert.equal(s.lx, 0); assert.equal(s.a, false);
});
test('a pad with no buttons or axes does not throw', () => {
  const s = readPad({ axes: [], buttons: [] });
  assert.equal(s.a, false); assert.equal(s.rx, 0); assert.equal(s.left, false);
});
test('stick past halfway counts as a direction', () => {
  assert.equal(readPad(fake({ axes: [0.7, 0, 0, 0] })).right, true);
  assert.equal(readPad(fake({ axes: [0, -0.7, 0, 0] })).up, true);
});
test('the D-pad counts as a direction', () => assert.equal(readPad(fake({ buttons: { 14: true } })).left, true));
test('buttons map to their Xbox names', () => {
  const s = readPad(fake({ buttons: { 0: true, 2: true, 8: true } }));
  assert.deepEqual([s.a, s.b, s.x, s.y, s.back, s.start], [true, false, true, false, true, false]);
});
test('first poll never reports a press', () => {
  const pad = createPad(() => [fake({ buttons: { 0: true } })]);
  assert.equal(pad.poll().pressed.a, false);
});
test('a press is reported once', () => {
  let down = false;
  const pad = createPad(() => [fake({ buttons: { 0: down } })]);
  pad.poll(); down = true;
  assert.equal(pad.poll().pressed.a, true);
  assert.equal(pad.poll().pressed.a, false);
});
test('a button held from before the pad appeared waits for a fresh press', () => {
  let down = true;
  const pad = createPad(() => [fake({ buttons: { 0: down } })]);
  pad.poll(); pad.poll(); down = false; pad.poll(); down = true;
  assert.equal(pad.poll().pressed.a, true);
});
test('unplugging releases everything', () => {
  let list = [fake({ axes: [1, 0, 0, 0] })];
  const pad = createPad(() => list);
  assert.equal(pad.poll().lx, 1);
  list = [null];
  const s = pad.poll();
  assert.equal(s.lx, 0); assert.equal(s.connected, false); assert.equal(s.pressed.a, false);
});
test('the first connected pad is used, skipping empty slots', () => {
  const pad = createPad(() => [null, fake({ axes: [1, 0, 0, 0] })]);
  assert.equal(pad.poll().lx, 1);
});
test('a browser with no gamepad support reads as released', () => {
  const pad = createPad(() => { throw new Error('nope'); });
  assert.equal(pad.poll().connected, false);
});
