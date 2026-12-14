import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/levels/index.js';
import { ROOM, ROOMS, roomOf, spotsIn, spotAt, lockOf, arrival, through, bounds } from '../src/hubLayout.js';

const kinds = (room, kind) => spotsIn(room).filter((s) => s.kind === kind);
const portal = (room, to) => spotsIn(room).find((s) => s.kind === 'portal' && s.to === to);
const pad = (id) => spotsIn(roomOf(LEVELS[id - 1])).find((s) => s.levelId === id);

test('every level has one pad, in its own room', () => {
  const seen = [];
  for (const r of ROOMS) for (const s of kinds(r.id, 'level')) {
    assert.equal(roomOf(LEVELS[s.levelId - 1]), r.id);
    seen.push(s.levelId);
  }
  assert.deepEqual(seen.sort((a, b) => a - b), LEVELS.map((l) => l.id));
});

test('what each room holds', () => {
  assert.deepEqual([kinds(1, 'level').length, kinds(1, 'sign').length, kinds(1, 'portal').length], [6, 1, 2]);
  assert.deepEqual([kinds(2, 'level').length, kinds(2, 'sign').length, kinds(2, 'portal').length], [6, 0, 1]);
  assert.deepEqual([kinds(3, 'level').length, kinds(3, 'sign').length, kinds(3, 'portal').length], [2, 0, 1]);
  assert.equal(ROOMS[1].flipped, true);
  assert.equal(ROOMS[0].flipped || ROOMS[2].flipped, false);
});

test('spots do not overlap and are well inside the floor', () => {
  for (const r of ROOMS) {
    const spots = spotsIn(r.id), b = bounds(r.id);
    for (const [i, a] of spots.entries()) {
      assert.ok(a.x >= b.x0 + 1.5 && a.x <= b.x1 - 1.5 && a.z >= b.z0 + 1.5 && a.z <= b.z1 - 1.5);
      for (const c of spots.slice(i + 1)) assert.ok(Math.hypot(a.x - c.x, a.z - c.z) >= 2 * ROOM.PAD_R);
    }
  }
});

test('spotAt: what the lizard is standing on', () => {
  assert.equal(spotAt(1, -7, 9).levelId, 1);
  assert.equal(spotAt(1, 0, 0), null);
  assert.equal(spotAt(2, ROOM.GAP - 7, 9).levelId, 7);
  assert.equal(spotAt(1, 9, 11).kind, 'sign');
  assert.equal(spotAt(1, -7, -15.5).to, 2);
  assert.equal(spotAt(1, -7, -15.5 + ROOM.PORTAL_R + 0.1), null); // a portal's circle is smaller than a pad's
});

test('locked levels say what opens them', () => {
  assert.equal(lockOf(pad(2), 1), 'Find the ten pebbles in The Desert to open it');
  assert.equal(lockOf(pad(3), 2), 'Beat The Giant Tarantula to open it');
  assert.equal(lockOf(pad(3), 3), null);
  assert.equal(lockOf(pad(1), 1), null);
  assert.equal(lockOf(spotAt(1, 9, 11), 1), null); // the sign
});

test('portals open after Mama Cat and after her inverted twin', () => {
  assert.equal(lockOf(portal(1, 2), 6), 'Beat Mama Cat to open it');
  assert.equal(lockOf(portal(1, 2), 7), null);
  assert.equal(lockOf(portal(1, 3), 12), 'Beat the Inverted Mama Cat to open it');
  assert.equal(lockOf(portal(1, 3), 13), null);
  assert.equal(lockOf(portal(2, 1), 1), null);
  assert.equal(lockOf(portal(3, 1), 1), null);
});

const entrance = { room: 1, x: 0, z: 13, yaw: Math.PI };
test('arrival: a room that is not open yet becomes room 1', () => {
  assert.deepEqual(arrival({ room: 2 }, 1), entrance);
  assert.deepEqual(arrival({ room: 3 }, 12), entrance);
  assert.deepEqual(arrival({}, 14), entrance);
  assert.deepEqual(arrival({ room: 7 }, 14), entrance);
  assert.equal(arrival({ room: 2 }, 7).room, 2);
  assert.equal(arrival({ room: 2 }, 7).x, ROOM.GAP);
  assert.equal(arrival({ room: 3 }, 13).room, 3);
});

test('arrival: beside the level just played, if it is open', () => {
  const a = arrival({ at: 9 }, 14), p = pad(9);
  assert.deepEqual(a, { room: 2, x: p.x, z: p.z + 3, yaw: Math.PI });
  assert.equal(spotAt(2, a.x, a.z), null); // beside it, not on it
  assert.deepEqual(arrival({ at: 9 }, 3), entrance);
  assert.deepEqual(arrival({ at: 99 }, 14), entrance);
  assert.deepEqual(arrival({ at: NaN }, 14), entrance);
  assert.deepEqual(arrival({ at: 0 }, 14), entrance);
  assert.deepEqual(arrival({ at: 2.5 }, 14), entrance);
});

test('through a portal: out of the matching one, clear of its circle', () => {
  const there = through(1, portal(1, 2));
  assert.equal(there.room, 2);
  assert.equal(there.yaw, 0);
  assert.equal(spotAt(2, there.x, there.z), null);
  const back = through(2, portal(2, 1)), purple = portal(1, 2);
  assert.deepEqual(back, { room: 1, x: purple.x, z: purple.z + 3.5, yaw: 0 });
  assert.equal(spotAt(1, back.x, back.z), null);
  const blue = portal(1, 3), home = through(3, portal(3, 1));
  assert.deepEqual(home, { room: 1, x: blue.x, z: blue.z + 3.5, yaw: 0 });
});
