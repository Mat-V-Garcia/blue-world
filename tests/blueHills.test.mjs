import test from 'node:test';
import assert from 'node:assert/strict';
import { terrainHeight, HILLS, RADIUS, SPOTS, BOULDERS, RING, ringStone, GROVE, GATORS } from '../src/levels/blueHills.js';
import { harderEnemies } from '../src/levels/inverted.js';

const WALK = 5.5; // the lizard's walking speed (src/player.js)

test('the ground is flat where the lizard starts', () => {
  for (let x = -4; x <= 4; x += 2) for (let z = -4; z <= 4; z += 2) assert.ok(Math.abs(terrainHeight(x, z)) < 0.3, `${x},${z}`);
});

test('the hills are real hills: every one stands well above the valleys, the tallest over 12 high', () => {
  const tops = HILLS.map((k) => terrainHeight(k.x, k.z));
  for (const [i, k] of HILLS.entries()) assert.ok(tops[i] > k.h * 0.9 && tops[i] > 5, `hill ${i}`);
  assert.ok(Math.max(...tops) > 12);
  assert.ok(HILLS.every((k) => Math.hypot(k.x, k.z) + 6 < RADIUS)); // every top can be reached
});

test('no slope is a wall: the hills can be walked up from any side', () => {
  let steepest = 0;
  for (let x = -78; x <= 78; x += 1) for (let z = -78; z <= 78; z += 1) {
    if (Math.hypot(x, z) > 78) continue;
    steepest = Math.max(steepest, Math.abs(terrainHeight(x + 0.5, z) - terrainHeight(x - 0.5, z)), Math.abs(terrainHeight(x, z + 0.5) - terrainHeight(x, z - 0.5)));
  }
  assert.ok(steepest < 0.8, `steepest rise over one step: ${steepest}`); // under about 40 degrees
});

test('the far hills close the edge of the world', () => {
  for (let a = 0; a < 6.28; a += 0.3) assert.ok(terrainHeight(Math.cos(a) * 112, Math.sin(a) * 112) > 12);
});

test('ten pebbles, all inside the world, spread out, one of them easy', () => {
  assert.equal(SPOTS.length, 10);
  for (const s of SPOTS) assert.ok(Math.hypot(s.x, s.z) < RADIUS - 10, s.hint);
  for (const [i, a] of SPOTS.entries()) for (const b of SPOTS.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 6, `${a.hint} / ${b.hint}`);
  assert.ok(SPOTS.some((s) => Math.hypot(s.x, s.z) < 10 && s.on === 'ground'));
  assert.equal(new Set(SPOTS.map((s) => s.hint)).size, 10);
});

test('every pebble that sits on top of something has that thing under it', () => {
  const stones = Array.from({ length: RING.stones }, (_, i) => ringStone(i));
  for (const s of SPOTS.filter((p) => p.on === 'top')) {
    assert.ok([...BOULDERS, ...stones].some((b) => Math.hypot(b.x - s.x, b.z - s.z) < 0.01), s.hint);
  }
  // ...and the pebbles on the grass are not buried inside a boulder or a standing stone
  for (const s of SPOTS.filter((p) => p.on === 'ground')) {
    assert.ok([...BOULDERS, ...stones].every((b) => Math.hypot(b.x - s.x, b.z - s.z) > b.r + 1.5), s.hint);
  }
});

test('the stone ring has one tall stone and room to walk between the stones', () => {
  const stones = Array.from({ length: RING.stones }, (_, i) => ringStone(i));
  assert.equal(stones.filter((s) => s.h > 5).length, 1);
  for (const [i, a] of stones.entries()) {
    const b = stones[(i + 1) % stones.length];
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) - a.r - b.r > 1.5); // the lizard is 0.6 wide
  }
  assert.ok(Math.hypot(GROVE.x, GROVE.z) < RADIUS - 15);
});

test('baby alligator lizards: slower than a walking lizard, and both tricks work on them', () => {
  assert.equal(GATORS.kind, 'gator');
  assert.ok(GATORS.chaseSpeed < WALK);
  assert.ok(GATORS.defeatable && GATORS.scareable);
  assert.ok(GATORS.homes.length >= GATORS.count);
  for (const [x, z] of GATORS.homes) {
    assert.ok(Math.hypot(x, z) > 15, 'not on top of the start');
    assert.ok(Math.hypot(x, z) < RADIUS - 10);
  }
  // most homes are clear of the pebbles (the game drops any that are within 4 of one)
  const clear = GATORS.homes.filter(([x, z]) => SPOTS.every((s) => Math.hypot(s.x - x, s.z - z) > 4));
  assert.ok(clear.length >= GATORS.count);
  // if this level ever gets an inverted copy, they would still be outrun at a walk
  assert.ok(harderEnemies(GATORS).chaseSpeed < WALK);
});
