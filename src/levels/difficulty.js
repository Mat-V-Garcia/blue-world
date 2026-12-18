import { COUNT, CHASE_SPEED, NOTICE_RANGE } from '../enemies.js';
import { BOSS } from '../boss.js';
import { FALCON } from '../falcon.js';
import { CAT } from '../mamaCat.js';
import { PAPA } from '../papaGator.js';
import { LOVE } from '../loveBugs.js';
import { saves } from '../saves.js';

// The difficulty levels, chosen on the title screen and used for every level.
// Everything a difficulty changes is in this one file. main.js runs a level's world
// through withDifficulty() (after harder(), when the level is inverted), so the two stack:
// an inverted level on Beginner is harder than the regular one on Beginner and easier
// than the inverted one on Normal.
//
// Normal has no numbers: it is the game as it has always been, and nothing is touched.
// Hard keeps Normal's enemies and bosses. What it changes is the lizard's own rules (a
// shorter life bar, love bugs that are gone sooner) and the last boss: `inverts` names the
// levels that are played as their inverted selves (colour-flipped and made harder by
// ./inverted.js), so on Hard Papa Gator is the Inverted Papa Gator.
// (A difficulty marked `soon` shows on the picker but cannot be picked.)
//
//   small:  small enemies (tarantulas, pigeons, kittens, baby alligator lizards). Their
//           speed and how far off they notice the lizard are multiplied; `fewer` is how
//           many less there are (never less than two; Papa Gator's babies are counted
//           by his WAVES instead).
//   health: a boss's landings to beat it, multiplied (ten becomes six).
//   boss:   each boss's own numbers, multiplied. Below 1 is slower; above 1 is a longer
//           wait: more warning before an attack, more time to jump on its back afterwards.
//   hearts: the lizard's own rules. `lives`: how many hits the life bar lasts.
//           `safe`: how long it is safe after a hit, multiplied.
//           `bugLife`: how much life one love bug gives back (hitting an enemy brings
//           one out: see ../loveBugs.js). `bugStay`: seconds it stays out before it disappears.
export const DIFFICULTIES = {
  beginner: {
    label: 'Beginner', note: 'Slower enemies, gentler bosses',
    small: { speed: 0.8, notice: 0.75, fewer: 2 },
    health: 0.6,
    boss: {
      tarantula: {
        WALK: 0.85, LUNGE_SPEED: 0.85, WEB_SPEED: 0.85,
        WINDUP: 1.3, WEB_WINDUP: 1.3, WEB_COOLDOWN: 1.4, WEB_TIME: 0.7,
        STUCK_MAX: 1.4, STUCK_MIN: 1.4,
      },
      falcon: {
        DIVE_SPEED: 0.85,
        WINDUP: 1.3,
        STUCK_MAX: 1.4, STUCK_MIN: 1.4,
      },
      cat: {
        STALK: 0.85, TROT: 0.85,
        SWIPE_WINDUP: 1.3, CROUCH: 1.3, POUNCE_CD: 1.3,
        FLOP: 1.4, PLAY: 1.4,
      },
      papa: {
        WALK: 0.85, CROSS_WALK: 0.85,
        SNAP_WINDUP: 1.3, CROSS_WINDUP: 1.3, SWEEP_WINDUP: 1.3, CROSS_SWEEP_WINDUP: 1.3,
        FLUSTER: 1.4, HOLD_EVERY: 1.5,
        WAVES: 0.6, // six babies a round instead of ten
      },
    },
    hearts: { safe: 1.5, bugLife: 2, bugStay: 10 },
  },
  normal: { label: 'Normal', note: 'The game as it was made' },
  hard: {
    label: 'Hard', note: 'Six lives, quick love bugs, and the Inverted Papa Gator',
    hearts: { lives: 6, bugStay: 3 },
    inverts: ['Papa Gator'],
  },
};
export const DEFAULT = 'normal';

const BASE = { tarantula: BOSS, falcon: FALCON, cat: CAT, papa: PAPA };
const round = (n) => Math.round(n * 100) / 100;
const playable = (id) => Object.hasOwn(DIFFICULTIES, id ?? '') && !DIFFICULTIES[id].soon;

// The choice is kept in this browser only, like the unlocked levels.
const KEY = 'blueworld.difficulty';
export function difficulty(store) {
  try {
    const id = (store ?? saves.store).getItem(KEY);
    return playable(id) ? id : DEFAULT;
  } catch { return DEFAULT; }
}
export function setDifficulty(id, store) {
  if (!playable(id)) return false;
  try { (store ?? saves.store).setItem(KEY, id); } catch { /* private mode etc. */ }
  return true;
}

// A level's `enemies` settings at this difficulty. A level that has none (count 0) still has none.
export function enemiesAt(e = { kind: 'tarantula' }, id = DEFAULT) {
  const s = DIFFICULTIES[id]?.small;
  if (!s) return e;
  const count = e.count ?? COUNT;
  return {
    ...e,
    count: count === 0 || e.waves ? count : Math.max(Math.min(count, 2), count - s.fewer),
    chaseSpeed: round((e.chaseSpeed ?? CHASE_SPEED) * s.speed),
    notice: round((e.notice ?? NOTICE_RANGE) * s.notice),
  };
}

// A level's `boss` config at this difficulty. The factors apply to the numbers the boss
// would have had: its standard ones with the level's own `tune` on top (so the inverted
// bosses' harder numbers are eased too, and stay harder than the regular ones).
export function bossAt(boss, id = DEFAULT) {
  const d = DIFFICULTIES[id];
  if (!d?.boss) return boss;
  const kind = boss.kind ?? 'tarantula', base = { ...BASE[kind], ...boss.tune };
  const tune = { ...boss.tune };
  for (const [k, f] of Object.entries(d.boss[kind] ?? {})) {
    tune[k] = Array.isArray(base[k]) ? base[k].map((n) => Math.max(1, Math.round(n * f))) : round(base[k] * f);
  }
  return { ...boss, health: Math.max(1, Math.round((boss.health ?? base.HEALTH) * (d.health ?? 1))), tune };
}

// The lizard's own rules at this difficulty (see MAX_HEARTS in main.js and loveRules() in ../loveBugs.js).
export function heartsAt(id = DEFAULT) {
  return { lives: 10, safe: 1, bugLife: LOVE.LIFE, bugStay: LOVE.STAY, ...DIFFICULTIES[id]?.hearts };
}

// Is this level (an entry of LEVELS) played inverted at this difficulty? The inverted
// levels always are; a difficulty can turn others (see `inverts`).
export function invertedAt(level, id = DEFAULT) {
  return !!level.inverted || !!DIFFICULTIES[id]?.inverts?.includes(level.name);
}
// ...and what it is called then.
export function nameAt(level, id = DEFAULT) {
  return !level.inverted && invertedAt(level, id) ? `Inverted ${level.name}` : level.name;
}

// What a level's build() returned, with its enemies and its boss set for this difficulty.
// On Normal the world comes back exactly as it went in.
export function withDifficulty(world, id = DEFAULT) {
  const d = DIFFICULTIES[id];
  if (!d?.small && !d?.boss) return world;
  return { ...world, enemies: enemiesAt(world.enemies, id), ...(world.boss && { boss: bossAt(world.boss, id) }) };
}
