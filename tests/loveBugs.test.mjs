import test from 'node:test';
import assert from 'node:assert/strict';
import { LOVE, loveRules, healed, loveSpot, loveBugState, hitForLove, stepLoveBugs, clearLoveBugs } from '../src/loveBugs.js';
import { LOVE_BUGS } from '../src/levels/inverted.js';
import { heartsAt } from '../src/levels/difficulty.js';
import { footprint } from '../src/world.js';

const ROCK = { type: 'circle', x: 0, z: 3, r: 2, bottom: -99, top: 4 };
const WALL = { type: 'box', x: 6, z: 0, hx: 0.5, hz: 8, angle: 0, bottom: -99, top: 3 };
const ROOF = { type: 'box', x: -10, z: 0, hx: 3, hz: 3, angle: 0, bottom: 2.5, top: 2.8 }; // high overhead: not in the way
const COLLIDERS = [ROCK, WALL, ROOF];
const on = (bugs) => bugs.filter((b) => b.on);

test('one love bug gives one of the ten lives back, and never more than a full bar', () => {
  assert.equal(LOVE.LIFE, 1);
  assert.equal(healed(3, 10), 4);
  assert.equal(healed(9, 10), 10);
  assert.equal(healed(10, 10), 10);
  assert.equal(healed(9, 10, 2), 10);
  assert.equal(healed(1, 10, 2), 3);
});

test('no love bugs lie about the level: there are none until the lizard hits an enemy', () => {
  const bugs = loveBugState();
  assert.equal(bugs.length, LOVE.MAX_OUT);
  assert.equal(on(bugs).length, 0);
  assert.deepEqual(stepLoveBugs(bugs, 1, { x: 0, y: 0, z: 0 }, 3, 10), { got: null, full: null });
  const b = hitForLove(bugs, { x: 4, y: 0.2, z: -1 });
  assert.deepEqual([b.on, b.x, b.y, b.z], [true, 4, 0.2, -1]);
  assert.equal(on(bugs).length, 1);
});

test('a bug comes out ahead of the lizard when there is room', () => {
  const s = loveSpot({ x: 0, y: 0, z: -10 }, 0, 1, { colliders: COLLIDERS, height: (x) => 0.1 * x });
  assert.ok(Math.abs(s.x) < 1e-9 && Math.abs(s.z - (-10 + LOVE.OUT)) < 1e-9);
  assert.ok(Math.abs(s.y - 0.1 * s.x) < 1e-9); // on the ground
  // under a high roof is fine
  const r = loveSpot({ x: -10, y: 0, z: -1 }, 0, 1, { colliders: COLLIDERS });
  assert.ok(Math.abs(r.z - (-1 + LOVE.OUT)) < 1e-9);
});

test('a bug never comes out inside a collider or off the level: it goes round, or stays with the lizard', () => {
  const inside = (x, z) => Math.hypot(x, z) <= 20;
  for (let a = 0; a < 6.3; a += 0.1) for (const from of [{ x: 0, y: 0, z: 0.2 }, { x: 4.6, y: 0, z: 2 }, { x: 19.5, y: 0, z: 0 }, { x: 2.5, y: 0, z: 3 }]) {
    const s = loveSpot(from, Math.cos(a), Math.sin(a), { colliders: COLLIDERS, inside });
    assert.ok(inside(s.x, s.z));
    for (const c of [ROCK, WALL]) assert.ok(footprint(c, s.x, s.z).dist > LOVE.CLEAR, `${a} from ${from.x},${from.z}`);
    assert.ok(Math.hypot(s.x - from.x, s.z - from.z) <= LOVE.OUT + 1e-9);
  }
  // nowhere to go at all: right where the lizard is, at its own height (it may be up on something)
  const boxed = [{ type: 'circle', x: 0, z: 0, r: 30, bottom: -99, top: 5 }];
  assert.deepEqual(loveSpot({ x: 1, y: 5, z: 1 }, 1, 0, { colliders: boxed }), { x: 1, y: 5, z: 1 });
  // a boss: the bug comes out beside it, not under it
  const b = loveSpot({ x: 0, y: 0, z: -10 }, 1, 0, { out: 4.2 });
  assert.ok(Math.abs(b.x - 4.2) < 1e-9);
});

test('walking into a love bug collects it only when the life bar is not full', () => {
  const bugs = loveBugState();
  const b = hitForLove(bugs, { x: 0, y: 0, z: 0 });
  // it has only just come out: it is seen first
  assert.equal(stepLoveBugs(bugs, 0.1, { x: 0.3, y: 0, z: 0 }, 5, 10).got, null);
  stepLoveBugs(bugs, LOVE.WAIT, { x: 9, y: 0, z: 0 }, 5, 10);
  // far away: nothing
  assert.deepEqual(stepLoveBugs(bugs, 0.016, { x: 5, y: 0, z: 0 }, 4, 10), { got: null, full: null });
  // full life: it stays, and says so once for each time the lizard comes up to it
  assert.equal(stepLoveBugs(bugs, 0.016, { x: 0.5, y: 0, z: 0 }, 10, 10).full, b);
  assert.deepEqual(stepLoveBugs(bugs, 0.016, { x: 0.5, y: 0, z: 0 }, 10, 10), { got: null, full: null });
  assert.ok(b.on);
  stepLoveBugs(bugs, 0.016, { x: 5, y: 0, z: 0 }, 10, 10);
  assert.equal(stepLoveBugs(bugs, 0.016, { x: 0.5, y: 0, z: 0 }, 10, 10).full, b);
  // it does not go anywhere while it is out
  stepLoveBugs(bugs, 1, { x: 50, y: 0, z: 0 }, 10, 10);
  assert.deepEqual([b.on, b.x, b.z], [true, 0, 0]);
  // not from high above it, and not while nobody is playing
  assert.equal(stepLoveBugs(bugs, 0.016, { x: 0, y: 3, z: 0 }, 5, 10).got, null);
  assert.equal(stepLoveBugs(bugs, 0.016, null, 5, 10).got, null);
  // hurt: collected, and gone for good
  assert.equal(stepLoveBugs(bugs, 0.016, { x: 0.5, y: 0.3, z: 0 }, 9, 10).got, b);
  assert.equal(on(bugs).length, 0);
  assert.deepEqual(stepLoveBugs(bugs, 100, { x: 0.5, y: 0, z: 0 }, 5, 10), { got: null, full: null });
});

test('a love bug is gone after five seconds, and no life comes from it', () => {
  assert.equal(LOVE.STAY, 5);
  const bugs = loveBugState();
  const b = hitForLove(bugs, { x: 0, y: 0, z: 0 });
  for (let i = 0; i < 49; i++) stepLoveBugs(bugs, 0.1, { x: 9, y: 0, z: 0 }, 5, 10);
  assert.ok(b.on); // 4.9 seconds: still there
  assert.deepEqual(stepLoveBugs(bugs, 0.2, { x: 0, y: 0, z: 0 }, 5, 10), { got: null, full: null }); // too late, even standing on it
  assert.ok(!b.on);
  // a full life bar does not keep it either
  const c = hitForLove(bugs, { x: 0, y: 0, z: 0 });
  stepLoveBugs(bugs, 5.1, { x: 0, y: 0, z: 0 }, 10, 10);
  assert.ok(!c.on);
  // Beginner's stay for ten seconds
  const d = hitForLove(bugs, { x: 0, y: 0, z: 0 });
  stepLoveBugs(bugs, 9.5, { x: 9, y: 0, z: 0 }, 5, 10, 10);
  assert.ok(d.on);
  assert.equal(stepLoveBugs(bugs, 0.1, { x: 0, y: 0, z: 0 }, 5, 10, 10).got, d);
});

test('only one love bug is collected at a time', () => {
  const bugs = loveBugState();
  hitForLove(bugs, { x: 0, y: 0, z: 0 }); hitForLove(bugs, { x: 0.4, y: 0, z: 0 });
  stepLoveBugs(bugs, 1, null, 3, 10);
  assert.ok(stepLoveBugs(bugs, 0.016, { x: 0.2, y: 0, z: 0 }, 3, 10).got);
  assert.equal(on(bugs).length, 1);
});

test('three can be out at once; a fourth takes the place of the oldest', () => {
  const bugs = loveBugState();
  for (const x of [10, 20, 30]) { hitForLove(bugs, { x, y: 0, z: 0 }); stepLoveBugs(bugs, 0.5, null, 10, 10); }
  assert.deepEqual(on(bugs).map((b) => b.x).sort(), [10, 20, 30]);
  hitForLove(bugs, { x: 40, y: 0, z: 0 });
  assert.deepEqual(on(bugs).map((b) => b.x).sort(), [20, 30, 40]);
});

test('running out of life clears the bugs that are out and starts the count again', () => {
  const bugs = loveBugState();
  hitForLove(bugs, { x: 1, y: 0, z: 0 }, 2); hitForLove(bugs, { x: 2, y: 0, z: 0 }, 2); hitForLove(bugs, { x: 3, y: 0, z: 0 }, 2);
  assert.equal(on(bugs).length, 1);
  clearLoveBugs(bugs);
  assert.equal(on(bugs).length, 0);
  assert.equal(hitForLove(bugs, { x: 1, y: 0, z: 0 }, 2), null);
  assert.ok(hitForLove(bugs, { x: 1, y: 0, z: 0 }, 2));
});

test('how often and how much: Normal is the baseline, Beginner bugs give more, inverted needs two hits', () => {
  const normal = heartsAt('normal'), beginner = heartsAt('beginner');
  assert.deepEqual(loveRules(), { life: 1, stay: 5, every: 1, max: 3 });
  assert.deepEqual(loveRules({ ease: normal }), { life: 1, stay: 5, every: 1, max: 3 });
  assert.deepEqual(loveRules({ ease: beginner }), { life: 2, stay: 10, every: 1, max: 3 });
  assert.deepEqual(LOVE_BUGS, { every: 2 });
  assert.deepEqual(loveRules({ inverted: LOVE_BUGS, ease: normal }), { life: 1, stay: 5, every: 2, max: 3 });
  // inverted on Beginner sits in between
  assert.deepEqual(loveRules({ inverted: LOVE_BUGS, ease: beginner }), { life: 2, stay: 10, every: 2, max: 3 });
  // every hit on a regular level brings a bug; on an inverted one, every second hit
  const a = loveBugState(), b = loveBugState();
  assert.deepEqual([1, 2, 3, 4].map(() => !!hitForLove(a, { x: 0, y: 0, z: 0 }, 1)), [true, true, true, true]);
  assert.deepEqual([1, 2, 3, 4].map(() => !!hitForLove(b, { x: 0, y: 0, z: 0 }, LOVE_BUGS.every)), [false, true, false, true]);
});
