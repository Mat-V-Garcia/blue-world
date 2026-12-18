import test from 'node:test';
import assert from 'node:assert/strict';
import { createRumble, withRumble } from '../src/rumble.js';

function pad() {
  const calls = [];
  return { calls, connected: true, vibrationActuator: { playEffect: (kind, o) => { calls.push([kind, o.strongMagnitude, o.weakMagnitude, o.duration]); return Promise.resolve(); } } };
}

test('a buzz reaches the first controller that can shake', () => {
  const a = { connected: true }, b = pad(), c = pad();
  const r = createRumble(() => [null, a, b, c], () => 0);
  assert.equal(r.buzz(0.8, 0.5, 200), true);
  assert.deepEqual(b.calls, [['dual-rumble', 0.8, 0.5, 200]]);
  assert.deepEqual(c.calls, []);
});

test('numbers are kept in range, and nothing is sent for no buzz at all', () => {
  const p = pad(), r = createRumble(() => [p], () => 0);
  r.buzz(5, -1, 99999);
  assert.deepEqual(p.calls, [['dual-rumble', 1, 0, 2000]]);
  assert.equal(r.buzz(0, 0, 100), false);
  assert.equal(r.buzz(1, 1, 0), false);
  assert.equal(p.calls.length, 1);
});

test('a weaker buzz does not cut a stronger one short, but can follow it', () => {
  let t = 0;
  const p = pad(), r = createRumble(() => [p], () => t);
  r.buzz(0.9, 0.5, 300);
  t = 100; assert.equal(r.buzz(0.2, 0.3, 60), false);
  assert.equal(r.buzz(1, 0, 100), true); // a stronger one takes over
  t = 500; assert.equal(r.buzz(0.2, 0.3, 60), true);
  assert.equal(p.calls.length, 3);
});

test('no controller, one that cannot shake, or a browser that throws: nothing happens', () => {
  assert.equal(createRumble(() => [], () => 0).buzz(1, 1, 100), false);
  assert.equal(createRumble(() => [{ connected: true }], () => 0).buzz(1, 1, 100), false);
  assert.equal(createRumble(() => [{ ...pad(), connected: false }], () => 0).buzz(1, 1, 100), false);
  assert.equal(createRumble(() => { throw new Error('no'); }, () => 0).buzz(1, 1, 100), false);
  const sync = { connected: true, vibrationActuator: { playEffect: () => undefined } }; // some browsers return nothing
  assert.equal(createRumble(() => [sync], () => 0).buzz(1, 1, 100), true);
});

test('sounds keep working, and the ones in the table also buzz', () => {
  const played = [], buzzed = [];
  const sounds = { volume: 3, hurt(n) { played.push(['hurt', n, this === sounds]); return 'ok'; }, jump() { played.push(['jump']); } };
  const s = withRumble(sounds, { hurt: [0.9, 0.6, 220] }, { buzz: (...b) => buzzed.push(b) });
  assert.equal(s.hurt(2), 'ok');
  s.jump();
  assert.deepEqual(played, [['hurt', 2, true], ['jump']]);
  assert.deepEqual(buzzed, [[0.9, 0.6, 220]]);
  assert.equal(s.volume, 3);
});
