import { LEVELS, INVERTED_FROM, FINALE_FROM } from './levels/index.js';

// The map room: where everything in it is, and what is locked. No three.js here, so it
// can be tested on its own; ./levels/hub.js draws the rooms from this.
//
// There are three rooms, all built in one scene and set far apart: the blueprint room
// (the six regular levels), the inverted room (their colour-flipped twins) and the Blue
// World room (the finale). Each level is a round pad on the floor; the rooms are joined
// by portals standing against the back wall.
//
// A room's floor runs from -HALF_X to HALF_X and -HALF_Z to HALF_Z around its centre.
// The back wall is at -HALF_Z; the lizard comes in at the other end, facing the wall.
export const ROOM = { HALF_X: 14, HALF_Z: 17, PAD_R: 2.2, PORTAL_R: 1.6, GAP: 600 };
export const ROOMS = [1, 2, 3].map((id) => ({ id, x: (id - 1) * ROOM.GAP, z: 0, flipped: id === 2 }));

const ENTRANCE_Z = 13;         // where the lizard comes in
const FACING_WALL = Math.PI;   // (the lizard faces along sin(yaw), cos(yaw))
const BESIDE = 3;              // coming back from a level: this far from its pad
const OUT_OF_PORTAL = 3.5;     // stepping out of a portal: this far in front of it
const PORTAL_Z = -15.5;

// Places and their bosses, front to back as they are played (rooms 1 and 2).
const SIX = [[-7, 9], [-2, 6], [7, 2], [3, -2], [-7, -5], [-2, -9]];
const TWO = [[-5, 2], [5, -4]]; // Blue World and Papa Gator (room 3)
const SIGN = [9, 11];           // the difficulty signpost (room 1)
const PURPLE = 0x9b3fe0, BLUE = 0x2a63e0, HOME = 0x5fc4f0;

// Which room a level (an entry of LEVELS) is in.
export function roomOf(level) { return level.finale ? 3 : level.inverted ? 2 : 1; }

// Everything that can be walked onto in a room, in world coordinates.
export function spotsIn(roomId) {
  const room = ROOMS[roomId - 1];
  if (!room) return [];
  const at = ([x, z]) => ({ x: room.x + x, z: room.z + z });
  const levels = LEVELS.filter((l) => roomOf(l) === roomId);
  const spots = levels.map((l, i) => ({ kind: 'level', levelId: l.id, ...at((roomId === 3 ? TWO : SIX)[i]) }));
  if (roomId === 1) {
    spots.push({ kind: 'sign', ...at(SIGN) });
    spots.push({ kind: 'portal', to: 2, color: PURPLE, ...at([-7, PORTAL_Z]) });
    spots.push({ kind: 'portal', to: 3, color: BLUE, ...at([7, PORTAL_Z]) });
  } else {
    spots.push({ kind: 'portal', to: 1, color: HOME, ...at([0, PORTAL_Z]) });
  }
  return spots;
}

// The spot a point is on, or null. (A portal's circle is smaller than a pad's.)
export function spotAt(roomId, x, z) {
  for (const s of spotsIn(roomId)) {
    if (Math.hypot(s.x - x, s.z - z) <= (s.kind === 'portal' ? ROOM.PORTAL_R : ROOM.PAD_R)) return s;
  }
  return null;
}

// null when the spot is open; otherwise the sentence saying what opens it.
// open: the highest level unlocked (unlockedLevel() in ./levels/index.js).
export function lockOf(spot, open) {
  if (spot.kind === 'portal') {
    if (spot.to === 2 && open < INVERTED_FROM) return 'Beat Mama Cat to open it';
    if (spot.to === 3 && open < FINALE_FROM) return 'Beat the Inverted Mama Cat to open it';
    return null;
  }
  if (spot.kind !== 'level' || spot.levelId <= open) return null;
  const before = LEVELS[spot.levelId - 2];
  return before.boss ? `Beat ${before.name} to open it` : `Find the ten pebbles in ${before.name} to open it`;
}

// Where the lizard starts. at: the level just played (it stands beside that pad);
// room: the room asked for. Anything locked, missing or made up is room 1's entrance.
export function arrival({ room, at } = {}, open = 1) {
  const level = Number.isInteger(at) ? LEVELS[at - 1] : null;
  if (level && level.id <= open) {
    const id = roomOf(level), pad = spotsIn(id).find((s) => s.levelId === level.id);
    return { room: id, x: pad.x, z: pad.z + BESIDE, yaw: FACING_WALL };
  }
  const way = spotsIn(1).find((s) => s.kind === 'portal' && s.to === room);
  const r = ROOMS[way && !lockOf(way, open) ? room - 1 : 0];
  return { room: r.id, x: r.x, z: r.z + ENTRANCE_Z, yaw: FACING_WALL };
}

// Walking into `portal` in room `fromRoomId`: where the lizard steps out. It comes out of
// the portal that leads back, a few steps in front of it and facing away from the wall.
export function through(fromRoomId, portal) {
  const out = spotsIn(portal.to).find((s) => s.kind === 'portal' && s.to === fromRoomId);
  return { room: portal.to, x: out.x, z: out.z + OUT_OF_PORTAL, yaw: 0 };
}

// A room's floor, for setGround() in ./world.js.
export function bounds(roomId) {
  const r = ROOMS[roomId - 1];
  return { x0: r.x - ROOM.HALF_X, x1: r.x + ROOM.HALF_X, z0: r.z - ROOM.HALF_Z, z1: r.z + ROOM.HALF_Z };
}
