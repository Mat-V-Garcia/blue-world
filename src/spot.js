// A save point: the exact spot the player chose to keep ("Do you want to save?" → Yes).
// It holds the level, where the lizard stands, its life, which pebbles are already found and,
// in a boss fight, the boss's health. One per player (see ./saves.js); a new save replaces it.
import { saves } from './saves.js';

const KEY = 'blueworld.spot';
const num = (n) => typeof n === 'number' && Number.isFinite(n);
const round = (n) => Math.round(n * 100) / 100;

export function makeSpot({ level, difficulty, pos, yaw, hearts, taken, bossHealth = null }) {
  return {
    v: 1, level, difficulty, x: round(pos.x), y: round(pos.y), z: round(pos.z), yaw: round(yaw),
    hearts, taken: taken.map((on, i) => (on ? i : -1)).filter((i) => i >= 0), bossHealth,
  };
}

// Can this save be used here? `here`: { level, difficulty, pebbles (how many there are), maxHearts }.
export function validSpot(s, here) {
  if (!s || typeof s !== 'object' || s.v !== 1) return false;
  if (s.level !== here.level || s.difficulty !== here.difficulty) return false;
  if (![s.x, s.y, s.z, s.yaw].every(num) || Math.abs(s.x) > 1000 || Math.abs(s.z) > 1000 || Math.abs(s.y) > 1000) return false;
  if (!Number.isInteger(s.hearts) || s.hearts < 1 || s.hearts > here.maxHearts) return false;
  if (!Array.isArray(s.taken) || new Set(s.taken).size !== s.taken.length) return false;
  if (!s.taken.every((i) => Number.isInteger(i) && i >= 0 && i < here.pebbles)) return false;
  return s.bossHealth === null || (num(s.bossHealth) && s.bossHealth > 0);
}

export function readSpot(store = saves.store) {
  try { return JSON.parse(store.getItem(KEY)); } catch { return null; }
}
export function writeSpot(spot, store = saves.store) {
  try { store.setItem(KEY, JSON.stringify(spot)); return true; } catch { return false; }
}
// (the stores have no "remove": an empty save reads back as none)
export function clearSpot(store = saves.store) {
  try { store.setItem(KEY, ''); } catch { /* private mode */ }
}
