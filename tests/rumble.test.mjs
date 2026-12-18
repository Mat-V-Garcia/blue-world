import test from 'node:test';
import assert from 'node:assert/strict';
import { createRumble, withRumble, chosenLevel, validLevel, DEFAULT_LEVEL } from '../src/rumble.js';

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

test('the level makes every buzz weaker or stronger, and 0 is off', () => {
  const p = pad(), r = createRumble(() => [p], () => 0);
  assert.equal(r.level, 3);
  r.setLevel(1); r.buzz(1, 0.4, 100, true);
  r.setLevel(5); r.buzz(0.4, 0.2, 100, true);
  assert.deepEqual(p.calls.map((c) => [Math.round(c[1] * 100), Math.round(c[2] * 100)]), [[35, 14], [80, 40]]);
  r.setLevel(5); r.buzz(0.9, 0.9, 100, true);
  assert.deepEqual(p.calls[2].slice(1, 3), [1, 1]); // never past full
  r.setLevel(0);
  assert.equal(r.buzz(1, 1, 500, true), false);
  assert.equal(p.calls.length, 3);
  r.setLevel('lots'); assert.equal(r.level, DEFAULT_LEVEL);
});

test('"always" lets a buzz through while a stronger one is playing', () => {
  const p = pad(), r = createRumble(() => [p], () => 0);
  r.buzz(1, 1, 500);
  assert.equal(r.buzz(0.3, 0.3, 100), false);
  assert.equal(r.buzz(0.3, 0.3, 100, true), true);
});

test('the level in the address wins and is remembered; otherwise the one from last time', () => {
  const m = new Map(), store = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  assert.equal(chosenLevel('', store, 'g.rumble'), DEFAULT_LEVEL);
  assert.equal(chosenLevel('?p=abc&r=5', store, 'g.rumble'), 5);
  assert.equal(chosenLevel('?level=2', store, 'g.rumble'), 5);
  assert.equal(chosenLevel('?r=0', store, 'g.rumble'), 0);
  assert.equal(chosenLevel('', store, 'g.rumble'), 0);
  for (const bad of ['?r=9', '?r=-1', '?r=2.5', '?r=abc', '?r=']) assert.equal(chosenLevel(bad, store, 'g.rumble'), 0, bad);
  const broken = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } };
  assert.equal(chosenLevel('?r=4', broken, 'g.rumble'), DEFAULT_LEVEL);
  assert.equal(validLevel(null), false); assert.equal(validLevel(true), false); assert.equal(validLevel('3'), true);
});

test('an older browser that can only "pulse" still shakes', () => {
  const calls = [];
  const old = { connected: true, hapticActuators: [{ pulse: (v, ms) => { calls.push([v, ms]); return Promise.resolve(); } }] };
  const r = createRumble(() => [old], () => 0);
  assert.equal(r.buzz(0.4, 0.8, 150), true);
  assert.deepEqual(calls, [[0.8, 150]]);
});

test('it can say whether a controller here can shake', () => {
  assert.equal(createRumble(() => [pad()], () => 0).can(), 'yes');
  assert.equal(createRumble(() => [null, { connected: true }], () => 0).can(), 'no');
  assert.equal(createRumble(() => [null, null], () => 0).can(), 'none');
  assert.equal(createRumble(() => { throw new Error('no'); }, () => 0).can(), 'none');
});
