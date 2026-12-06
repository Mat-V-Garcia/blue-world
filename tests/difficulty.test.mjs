import test from 'node:test';
import assert from 'node:assert/strict';
import { DIFFICULTIES, DEFAULT, difficulty, setDifficulty, withDifficulty, enemiesAt, bossAt, heartsAt, invertedAt, nameAt } from '../src/levels/difficulty.js';
import { harder, harderEnemies, harderBoss } from '../src/levels/inverted.js';
import { BOSS } from '../src/boss.js';
import { FALCON } from '../src/falcon.js';
import { CAT } from '../src/mamaCat.js';
import { PAPA } from '../src/papaGator.js';
import { BOSS as CAT_BOSS } from '../src/levels/cat.js';
import { BOSS as PAPA_BOSS, BABIES } from '../src/levels/papaGator.js';

const store = (v) => { const m = new Map(v ? [['blueworld.difficulty', v]] : []); return { getItem: (k) => m.get(k) ?? null, setItem: (k, x) => m.set(k, x) }; };
const PIGEONS = { kind: 'pigeon', count: 6, chaseSpeed: 3.4, notice: 8, radius: 0.6 };
const KITTENS = { kind: 'kitten', count: 5, chaseSpeed: 6, notice: 9, defeatable: false };

test('there are three difficulties, all of them playable: Beginner, Normal (the default) and Hard', () => {
  assert.deepEqual(Object.keys(DIFFICULTIES), ['beginner', 'normal', 'hard']);
  assert.equal(DEFAULT, 'normal');
  for (const d of Object.values(DIFFICULTIES)) assert.ok(!d.soon && d.label && d.note);
});

test('the choice is remembered; nothing chosen or nonsense means Normal', () => {
  assert.equal(difficulty(store()), 'normal');
  assert.equal(difficulty(store('beginner')), 'beginner');
  assert.equal(difficulty(store('hard')), 'hard');
  assert.equal(difficulty(store('toString')), 'normal');
  assert.equal(difficulty({ getItem() { throw new Error('private mode'); } }), 'normal');
  const s = store();
  assert.equal(setDifficulty('beginner', s), true);
  assert.equal(difficulty(s), 'beginner');
  assert.equal(setDifficulty('hard', s), true);
  assert.equal(difficulty(s), 'hard');
  assert.equal(setDifficulty('harder', s), false); // no such thing
  assert.equal(difficulty(s), 'hard');
  assert.equal(setDifficulty('normal', s), true);
  assert.equal(difficulty(s), 'normal');
});

test('Normal changes nothing at all: the same world, the same numbers', () => {
  const world = { colliders: [1], enemies: PIGEONS, boss: CAT_BOSS };
  assert.equal(withDifficulty(world, 'normal'), world);
  assert.equal(withDifficulty(world), world);
  assert.equal(enemiesAt(PIGEONS, 'normal'), PIGEONS);
  assert.equal(enemiesAt(undefined, 'normal').kind, 'tarantula');
  assert.equal(bossAt(CAT_BOSS, 'normal'), CAT_BOSS);
  assert.deepEqual(heartsAt('normal'), { lives: 10, safe: 1, bugLife: 1, bugStay: 5 });
  // an inverted level on Normal is exactly what harder() makes it
  const inv = harder(world);
  assert.equal(withDifficulty(inv, 'normal'), inv);
  // today's standard numbers, which Normal plays with
  assert.deepEqual([BOSS.HEALTH, BOSS.WALK, BOSS.WINDUP, BOSS.STUCK_MIN, BOSS.STUCK_MAX], [10, 3.5, 0.8, 1.6, 2.2]);
  assert.deepEqual([FALCON.HEALTH, FALCON.DIVE_SPEED, FALCON.WINDUP, FALCON.STUCK_MIN, FALCON.STUCK_MAX], [10, 28, 0.9, 1.7, 2.4]);
  assert.deepEqual([CAT.HEALTH, CAT.STALK, CAT.CROUCH, CAT.FLOP, CAT.PLAY], [10, 3.2, 0.9, 2.0, 3.0]);
  assert.deepEqual([PAPA.HEALTH, PAPA.WALK, PAPA.SNAP_WINDUP, PAPA.FLUSTER, PAPA.WAVES], [20, 2.6, 0.75, 3.5, [10]]);
});

test('Beginner: small enemies are slower, notice from less far and there are two fewer', () => {
  const p = enemiesAt(PIGEONS, 'beginner');
  assert.deepEqual([p.count, p.chaseSpeed, p.notice], [4, 2.72, 6]);
  assert.equal(p.kind, 'pigeon');
  assert.equal(p.radius, 0.6);    // everything else is left alone
  assert.equal(PIGEONS.count, 6); // the level's own settings are not changed
  const t = enemiesAt(undefined, 'beginner'); // the desert says nothing: six tarantulas
  assert.deepEqual([t.kind, t.count, t.chaseSpeed, t.notice], ['tarantula', 4, 3.04, 6.38]);
  const k = enemiesAt(KITTENS, 'beginner');
  assert.deepEqual([k.count, k.chaseSpeed, k.notice], [3, 4.8, 6.75]);
  assert.ok(k.chaseSpeed < 5.5);  // the kittens are now slower than a walking lizard
  assert.equal(k.defeatable, false);
});

test('Beginner: a level with no small enemies keeps none, and there are never fewer than two', () => {
  assert.equal(enemiesAt({ kind: 'falcon', count: 0 }, 'beginner').count, 0);
  assert.equal(enemiesAt({ count: 3 }, 'beginner').count, 2);
  assert.equal(enemiesAt({ count: 2 }, 'beginner').count, 2);
  assert.equal(enemiesAt({ count: 1 }, 'beginner').count, 1);
});

test('Beginner: every boss takes fewer landings, warns for longer and stays down for longer', () => {
  const t = bossAt({ x: 0, z: 0, health: 10 }, 'beginner');
  assert.equal(t.health, 6);
  assert.deepEqual(t.tune, {
    WALK: 2.98, LUNGE_SPEED: 17, WEB_SPEED: 13.6,
    WINDUP: 1.04, WEB_WINDUP: 0.78, WEB_COOLDOWN: 3.5, WEB_TIME: 1.75,
    STUCK_MAX: 3.08, STUCK_MIN: 2.24,
  });

  const f = bossAt({ kind: 'falcon', health: 10 }, 'beginner');
  assert.equal(f.health, 6);
  assert.deepEqual(f.tune, { DIVE_SPEED: 23.8, WINDUP: 1.17, STUCK_MAX: 3.36, STUCK_MIN: 2.38 });

  // Mama Cat's level already eases her a little: Beginner eases those numbers further
  const c = bossAt(CAT_BOSS, 'beginner');
  assert.equal(c.health, 6);
  assert.deepEqual(c.tune, { STALK: 2.47, TROT: 4.59, SWIPE_WINDUP: 0.91, CROUCH: 1.3, POUNCE_CD: 3.64, FLOP: 3.22, PLAY: 4.62 });
  assert.equal(c.text, CAT_BOSS.text);
  assert.equal(CAT_BOSS.tune.FLOP, 2.3); // her level's own settings are not changed

  // Papa Gator: twelve landings instead of twenty, six babies a round instead of ten
  const p = bossAt(PAPA_BOSS, 'beginner');
  assert.equal(p.health, 12);
  assert.deepEqual(p.tune, {
    WALK: 2.21, CROSS_WALK: 2.64,
    SNAP_WINDUP: 0.98, CROSS_WINDUP: 0.78, SWEEP_WINDUP: 1.17, CROSS_SWEEP_WINDUP: 0.98,
    FLUSTER: 4.9, HOLD_EVERY: 1.5, WAVES: [6],
  });
  // his babies are slower too, but all ten burrows stay (he calls six at a time)
  const b = enemiesAt(BABIES, 'beginner');
  assert.deepEqual([b.count, b.chaseSpeed, b.waves], [10, 2.72, true]);
});

test('Beginner: the lizard is safe for longer after a hit and its love bugs give more life and stay longer', () => {
  assert.deepEqual(heartsAt('beginner'), { lives: 10, safe: 1.5, bugLife: 2, bugStay: 10 });
});

test('inverted on Beginner sits in between: harder than regular Beginner, easier than inverted Normal', () => {
  for (const e of [undefined, PIGEONS, KITTENS]) {
    const reg = enemiesAt(e, 'beginner'), inv = harderEnemies(e), mid = enemiesAt(inv, 'beginner');
    for (const k of ['count', 'chaseSpeed', 'notice']) assert.ok(reg[k] < mid[k] && mid[k] < inv[k], k);
  }
  const more = { tarantula: ['WALK', 'LUNGE_SPEED'], falcon: ['DIVE_SPEED'], cat: ['STALK', 'TROT'] };
  const less = { tarantula: ['WINDUP', 'STUCK_MIN', 'STUCK_MAX'], falcon: ['WINDUP', 'STUCK_MIN', 'STUCK_MAX'], cat: ['SWIPE_WINDUP', 'CROUCH', 'FLOP', 'PLAY'] };
  for (const boss of [{ health: 10 }, { kind: 'falcon', health: 10 }, CAT_BOSS]) {
    const kind = boss.kind ?? 'tarantula';
    const reg = bossAt(boss, 'beginner'), inv = harderBoss(boss), mid = bossAt(inv, 'beginner');
    assert.equal(mid.health, 6);
    for (const k of more[kind]) assert.ok(reg.tune[k] < mid.tune[k] && mid.tune[k] < inv.tune[k], `${kind} ${k}`);
    for (const k of less[kind]) assert.ok(reg.tune[k] > mid.tune[k] && mid.tune[k] > inv.tune[k], `${kind} ${k}`);
  }
  // what makes the inverted bosses different is still there on Beginner
  assert.equal(bossAt(harderBoss({ kind: 'falcon' }), 'beginner').tune.RINGS, 3);
  const cat = bossAt(harderBoss(CAT_BOSS), 'beginner');
  assert.equal(cat.tune.DOUBLE, true);
  assert.equal(cat.dark, true);
});

test('withDifficulty() changes only the enemies and the boss', () => {
  const update = () => {}, world = { colliders: [1], pebbleSpots: [2], update, enemies: KITTENS };
  const w = withDifficulty(world, 'beginner');
  assert.equal(w.colliders, world.colliders);
  assert.equal(w.pebbleSpots, world.pebbleSpots);
  assert.equal(w.update, update);
  assert.equal(w.enemies.count, 3);
  assert.equal('boss' in w, false);
  assert.equal(withDifficulty({ ...world, boss: { kind: 'cat', health: 10 } }, 'beginner').boss.health, 6);
  // Hard has no numbers for enemies or bosses: it leaves the world alone
  assert.equal(withDifficulty(world, 'hard'), world);
});

import { LEVELS } from '../src/levels/index.js';
import { loveRules } from '../src/loveBugs.js';
import { LOVE_BUGS, FACTORS } from '../src/levels/inverted.js';

test('Hard: six lives, and a love bug is gone in three seconds', () => {
  assert.deepEqual(heartsAt('hard'), { lives: 6, safe: 1, bugLife: 1, bugStay: 3 });
  assert.deepEqual(loveRules({ ease: heartsAt('hard') }), { life: 1, stay: 3, every: 1, max: 3 });
  // the enemies and the bosses are Normal's
  assert.equal(enemiesAt(PIGEONS, 'hard'), PIGEONS);
  assert.equal(bossAt(CAT_BOSS, 'hard'), CAT_BOSS);
});

test('Hard: Papa Gator is the Inverted Papa Gator, and no other level changes', () => {
  const papa = LEVELS.at(-1);
  assert.equal(papa.name, 'Papa Gator');
  for (const l of LEVELS) {
    assert.equal(invertedAt(l, 'normal'), !!l.inverted);
    assert.equal(invertedAt(l, 'beginner'), !!l.inverted);
    assert.equal(invertedAt(l, 'hard'), !!l.inverted || l === papa);
    assert.equal(nameAt(l, 'normal'), l.name);
    assert.equal(nameAt(l, 'hard'), l === papa ? 'Inverted Papa Gator' : l.name);
  }
  assert.equal(invertedAt(papa), false);
});

test('the Inverted Papa Gator: 25 landings, quicker, less warning, less time on his back; his ten babies are quicker too', () => {
  const p = harderBoss(PAPA_BOSS);
  assert.equal(PAPA_BOSS.health, 20);
  assert.equal(p.health, 25);
  assert.equal(bossAt(p, 'hard').health, 25);
  assert.deepEqual(Object.keys(p.tune).sort(), Object.keys(FACTORS.papa).sort());
  assert.deepEqual([p.tune.WALK, p.tune.SNAP_WINDUP, p.tune.SWEEP_WINDUP, p.tune.FLUSTER], [3.12, 0.64, 0.77, 2.63]);
  assert.ok(p.tune.WALK < 5.5 && p.tune.CROSS_WALK < 5.5); // still slower than the lizard walks
  assert.ok(p.tune.FLUSTER >= 2.5);                         // still time to jump on his back
  assert.equal(p.text, PAPA_BOSS.text);
  assert.equal('dark' in p, false);
  const b = harderEnemies(BABIES);
  assert.deepEqual([b.count, b.chaseSpeed, b.waves], [10, 4.25, true]);
  // on Hard nothing eases him: he is exactly what harder() makes him
  const world = { enemies: BABIES, boss: PAPA_BOSS }, inv = harder(world);
  assert.equal(withDifficulty(inv, 'hard'), inv);
  // only every second hit brings a love bug out, as on the other inverted levels
  assert.equal(loveRules({ inverted: LOVE_BUGS, ease: heartsAt('hard') }).every, 2);
});
