import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSpot, validSpot, readSpot, writeSpot, clearSpot } from '../src/spot.js';

const here = { level: 2, difficulty: 'normal', pebbles: 10, maxHearts: 10 };
const good = () => makeSpot({ level: 2, difficulty: 'normal', pos: { x: 1.234, y: 0.5, z: -7.891 }, yaw: 0.777, hearts: 6, taken: [true, false, true, false, false, false, false, false, false, false] });
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('a save keeps the spot, the life and which pebbles are found', () => {
  const s = good();
  assert.deepEqual([s.x, s.y, s.z, s.yaw, s.hearts], [1.23, 0.5, -7.89, 0.78, 6]);
  assert.deepEqual(s.taken, [0, 2]);
  assert.equal(s.bossHealth, null);
  assert.ok(validSpot(s, here));
});

test('a save is only for its own level and difficulty', () => {
  assert.equal(validSpot(good(), { ...here, level: 3 }), false);
  assert.equal(validSpot(good(), { ...here, difficulty: 'hard' }), false);
});

test('a save that makes no sense is refused', () => {
  const g = good();
  for (const bad of [null, 'x', {}, { ...g, v: 2 }, { ...g, x: 'a' }, { ...g, z: 1e9 }, { ...g, hearts: 0 }, { ...g, hearts: 11 }, { ...g, hearts: 2.5 },
    { ...g, taken: 'no' }, { ...g, taken: [10] }, { ...g, taken: [1, 1] }, { ...g, taken: [-1] }, { ...g, bossHealth: 0 }, { ...g, bossHealth: 'x' }]) {
    assert.equal(validSpot(bad, here), false, JSON.stringify(bad));
  }
  assert.ok(validSpot({ ...g, bossHealth: 3 }, here));
});

test('written, read back, and cleared', () => {
  const store = memory();
  assert.equal(readSpot(store), null);
  assert.ok(writeSpot(good(), store));
  assert.deepEqual(readSpot(store), good());
  clearSpot(store);
  assert.equal(validSpot(readSpot(store), here), false);
});

test('a store that throws saves nothing and breaks nothing', () => {
  const broken = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } };
  assert.equal(readSpot(broken), null);
  assert.equal(writeSpot(good(), broken), false);
  clearSpot(broken);
});
