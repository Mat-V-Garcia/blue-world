import test from 'node:test';
import assert from 'node:assert/strict';
import { LOVE, loveRules, healed, placeLoveBugs, loveBugState, stepLoveBugs, restock } from '../src/loveBugs.js';
import { LOVE_BUGS } from '../src/levels/inverted.js';
import { heartsAt } from '../src/levels/difficulty.js';
import { footprint } from '../src/world.js';
import { BOULDERS, PEBBLES, ARENA_R } from '../src/levels/boss.js';

// a made-up level: rocks, a long wall, ten pebbles in a ring, the start in the south
const COLLIDERS = [
  { type: 'circle', x: 10, z: 0, r: 3, bottom: -99, top: 4 },
  { type: 'circle', x: -14, z: 12, r: 5, bottom: -99, top: 6 },
  { type: 'box', x: 0, z: 18, hx: 12, hz: 0.5, angle: 0.3, bottom: -99, top: 2 },
  { type: 'box', x: -20, z: -15, hx: 2, hz: 6, angle: 1.1, bottom: 0.5, top: 0.7 }, // something to scurry under: still kept clear
];
const SPOTS = Array.from({ length: 10 }, (_, i) => ({ x: Math.cos(i * 0.63) * 24, z: Math.sin(i * 0.63) * 24, y: 0.6 }));
const START = { x: 0, z: -32 };
const R = 40;
const LEVEL = { colliders: COLLIDERS, pebbleSpots: SPOTS, start: START, height: (x, z) => 0.01 * x + 0.02 * z, inside: (x, z) => Math.hypot(x, z) <= R - 3 };
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test('one love bug gives two of the ten lives back, and never more than a full bar', () => {
  assert.equal(LOVE.HEAL, 2);
  assert.equal(healed(3, 10), 5);
  assert.equal(healed(8, 10), 10);
  assert.equal(healed(9, 10), 10);
  assert.equal(healed(10, 10), 10);
  assert.equal(healed(1, 10, 3), 4);
});

test('placement: on the ground, inside the level, never in a collider, on a pebble or at the start', () => {
  for (let seed = 1; seed <= 14; seed++) {
    const bugs = placeLoveBugs(7, { ...LEVEL, seed });
    assert.equal(bugs.length, 7, `seed ${seed}`);
    for (const [i, b] of bugs.entries()) {
      assert.ok(LEVEL.inside(b.x, b.z));
      assert.equal(b.y, LEVEL.height(b.x, b.z));
      for (const c of COLLIDERS) assert.ok(footprint(c, b.x, b.z).dist > LOVE.CLEAR, `seed ${seed} bug ${i} in a collider`);
      for (const p of SPOTS) assert.ok(far(p, b) >= LOVE.PEBBLE_CLEAR, `seed ${seed} bug ${i} on a pebble`);
      assert.ok(far(START, b) >= LOVE.START_CLEAR);
      // somewhere the lizard goes anyway: not far from a pebble or the start
      assert.ok(Math.min(...[...SPOTS, START].map((a) => far(a, b))) <= LOVE.NEAR[1] + 0.01);
      for (const q of bugs.slice(i + 1)) assert.ok(far(b, q) >= 5, `seed ${seed}: two bugs together`);
    }
  }
});

test('placement is the same every time, and differs from level to level', () => {
  assert.deepEqual(placeLoveBugs(5, { ...LEVEL, seed: 3 }), placeLoveBugs(5, { ...LEVEL, seed: 3 }));
  assert.notDeepEqual(placeLoveBugs(5, { ...LEVEL, seed: 3 }), placeLoveBugs(5, { ...LEVEL, seed: 4 }));
});

test('placement in the real boss arena keeps clear of its boulders and pebbles', () => {
  const colliders = BOULDERS.map((b) => ({ type: 'circle', x: b.x, z: b.z, r: b.r, bottom: -99, top: b.h }));
  const bugs = placeLoveBugs(5, { colliders, pebbleSpots: PEBBLES, start: { x: 0, z: -32 }, inside: (x, z) => Math.hypot(x, z) <= ARENA_R - 3, seed: 2 });
  assert.equal(bugs.length, 5);
  for (const b of bugs) {
    for (const c of colliders) assert.ok(far(c, b) > c.r + LOVE.CLEAR);
    for (const p of PEBBLES) assert.ok(far(p, b) >= LOVE.PEBBLE_CLEAR);
  }
});

test('a level with no room gives fewer bugs instead of a bad spot', () => {
  const wall = [{ type: 'circle', x: 0, z: 0, r: 500, bottom: -99, top: 5 }];
  assert.deepEqual(placeLoveBugs(5, { ...LEVEL, colliders: wall }), []);
  assert.deepEqual(placeLoveBugs(5, { ...LEVEL, inside: () => false }), []);
});

test('walking into a love bug collects it only when the life bar is not full', () => {
  const bugs = loveBugState([{ x: 0, y: 0, z: 0 }, { x: 20, y: 0, z: 0 }]);
  // far away: nothing
  assert.deepEqual(stepLoveBugs(bugs, 0.016, { x: 5, y: 0, z: 0 }, 4, 10), { got: null, full: null });
  // full life: it stays, and says so once for each time the lizard comes up to it
  assert.equal(stepLoveBugs(bugs, 0.016, { x: 0.5, y: 0, z: 0 }, 10, 10).full, bugs[0]);
  assert.deepEqual(stepLoveBugs(bugs, 0.016, { x: 0.5, y: 0, z: 0 }, 10, 10), { got: null, full: null });
  assert.equal(bugs[0].away, 0);
  stepLoveBugs(bugs, 0.016, { x: 5, y: 0, z: 0 }, 10, 10);
  assert.equal(stepLoveBugs(bugs, 0.016, { x: 0.5, y: 0, z: 0 }, 10, 10).full, bugs[0]);
  // hurt: collected, and gone
  assert.equal(stepLoveBugs(bugs, 0.016, { x: 0.5, y: 0, z: 0 }, 9, 10).got, bugs[0]);
  assert.ok(bugs[0].away > 0);
  assert.deepEqual(stepLoveBugs(bugs, 0.016, { x: 0.5, y: 0, z: 0 }, 5, 10), { got: null, full: null });
  // not from high above it (on a rock over it), and not while nobody is playing
  assert.equal(stepLoveBugs(bugs, 0.016, { x: 20, y: 3, z: 0 }, 5, 10).got, null);
  assert.equal(stepLoveBugs(bugs, 0.016, null, 5, 10).got, null);
  assert.equal(stepLoveBugs(bugs, 0.016, { x: 20, y: 0.4, z: 0.3 }, 5, 10).got, bugs[1]);
});

test('only one love bug is collected at a time', () => {
  const bugs = loveBugState([{ x: 0, y: 0, z: 0 }, { x: 0.4, y: 0, z: 0 }]);
  assert.equal(stepLoveBugs(bugs, 0.016, { x: 0.2, y: 0, z: 0 }, 3, 10).got, bugs[0]);
  assert.equal(bugs[1].away, 0);
});

test('a collected love bug comes back after a while, and all of them when the lizard starts again', () => {
  assert.equal(LOVE.BACK, 45);
  const bugs = loveBugState([{ x: 0, y: 0, z: 0 }, { x: 9, y: 0, z: 0 }]);
  stepLoveBugs(bugs, 0.016, { x: 0, y: 0, z: 0 }, 5, 10, 45);
  for (let i = 0; i < 44; i++) stepLoveBugs(bugs, 1, { x: 30, y: 0, z: 0 }, 5, 10, 45);
  assert.ok(bugs[0].away > 0);
  stepLoveBugs(bugs, 1.1, { x: 30, y: 0, z: 0 }, 5, 10, 45);
  assert.equal(bugs[0].away, 0);
  assert.equal(stepLoveBugs(bugs, 0.016, { x: 0, y: 0, z: 0 }, 5, 10, 45).got, bugs[0]);
  // out of life: every one is back at once
  stepLoveBugs(bugs, 0.016, { x: 9, y: 0, z: 0 }, 5, 10, 45);
  assert.ok(bugs[0].away > 0 && bugs[1].away > 0);
  restock(bugs);
  assert.deepEqual(bugs.map((b) => b.away), [0, 0]);
});

test('how many and how soon: Normal is the baseline, Beginner has more and sooner, inverted fewer and later', () => {
  const normal = heartsAt('normal'), beginner = heartsAt('beginner');
  assert.deepEqual(loveRules(), { count: 5, back: 45, heal: 2 });
  assert.deepEqual(loveRules({ ease: normal }), { count: 5, back: 45, heal: 2 });
  assert.deepEqual(loveRules({ boss: true, ease: normal }), { count: 3, back: 45, heal: 2 });
  assert.deepEqual(loveRules({ ease: beginner }), { count: 7, back: 22.5, heal: 2 });
  assert.deepEqual(loveRules({ boss: true, ease: beginner }), { count: 5, back: 22.5, heal: 2 });
  assert.deepEqual(LOVE_BUGS, { fewer: 1, back: 1.5 });
  assert.deepEqual(loveRules({ inverted: LOVE_BUGS, ease: normal }), { count: 4, back: 67.5, heal: 2 });
  assert.deepEqual(loveRules({ boss: true, inverted: LOVE_BUGS, ease: normal }), { count: 2, back: 67.5, heal: 2 });
  // inverted on Beginner sits in between
  assert.deepEqual(loveRules({ inverted: LOVE_BUGS, ease: beginner }), { count: 6, back: 33.75, heal: 2 });
  assert.deepEqual(loveRules({ boss: true, inverted: LOVE_BUGS, ease: beginner }), { count: 4, back: 33.75, heal: 2 });
  // never fewer than two, whatever is taken away
  assert.equal(loveRules({ boss: true, inverted: { fewer: 9 } }).count, LOVE.MIN);
});
