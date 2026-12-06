import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createPapaGator, PAPA } from '../src/papaGator.js';
import { setGround } from '../src/world.js';
import { terrainHeight, HOLLOW_R, RADIUS, STONES, BURROWS, BABY_HOMES, PEBBLES, SPAWN, PAPA_START, BABIES, BOSS } from '../src/levels/papaGator.js';
import { introFor } from '../src/bossIntro.js';

const WALK = 5.5; // the lizard's walking speed (src/player.js)
const model = () => ({ root: new THREE.Group(), update() {} });
// a family that does what it is told: `out` babies are after the lizard until the test sends them home
const fakeFamily = () => ({ sent: [], left: 0, send(n) { this.sent.push(n); this.left = n; return n; }, out() { return this.left; } });
const lizard = (x, z, y = 0) => ({ pos: new THREE.Vector3(x, y, z), velY: 0, onGround: true, climbing: false });
function setup(cfg = {}) {
  setGround({ height: () => 0, radius: 38 });
  const family = fakeFamily();
  const papa = createPapaGator(new THREE.Scene(), [], model, { x: 0, z: 0, family, ...cfg });
  return { papa, family };
}
// step the fight until `until()` is true (or `max` seconds pass); returns every event seen
function run(papa, player, until, max = 20, canHurt = true) {
  const seen = [];
  for (let t = 0; t < max && !until(); t += 1 / 60) seen.push(papa.update(1 / 60, player, canHurt));
  return seen;
}
const wake = (papa, player) => { papa.emerge(); run(papa, player, () => papa.state === 'stomp'); };
const jumpOn = (papa, player) => { player.pos.set(papa.pos.x, 1.2, papa.pos.z); player.velY = -3; player.onGround = false; return papa.update(1 / 60, player, true); };

// ---------- his rules ----------
test('asleep he does nothing, and wakes only once', () => {
  const { papa, family } = setup();
  const p = lizard(0, -20);
  assert.equal(papa.state, 'hidden');
  run(papa, p, () => false, 3);
  assert.equal(papa.state, 'hidden');
  assert.deepEqual(family.sent, []);
  assert.equal(papa.emerge(), true);
  assert.equal(papa.emerge(), false);
});

test('the sleeping giant is a lump to walk round, not through', () => {
  const { papa } = setup();
  const p = lizard(0.5, 0);
  papa.update(1 / 60, p, true);
  assert.ok(Math.hypot(p.pos.x, p.pos.z) >= PAPA.BODY_R - 1e-6);
});

test('awake, he bellows and calls ten babies for the first round', () => {
  const { papa, family } = setup();
  const p = lizard(0, -20);
  papa.emerge();
  const seen = run(papa, p, () => papa.state === 'stomp');
  assert.deepEqual(family.sent, [10]);
  assert.equal(seen.filter((e) => e.callNow).length, 1);
  assert.equal(seen.find((e) => e.callNow).callNow, 10);
});

test('he only lies down once every baby is home', () => {
  const { papa, family } = setup();
  const p = lizard(0, -25);
  wake(papa, p);
  run(papa, p, () => false, 4);
  assert.notEqual(papa.state, 'fluster'); // ten babies still out
  family.left = 1;
  run(papa, p, () => false, 2);
  assert.notEqual(papa.state, 'fluster');
  family.left = 0;
  const seen = run(papa, p, () => papa.state === 'fluster', 2);
  assert.equal(papa.state, 'fluster');
  assert.ok(seen.at(-1).stuckNow);
});

test('he cannot be landed on while he is on his feet: the lizard bounces off', () => {
  const { papa } = setup();
  const p = lizard(0, -25);
  wake(papa, p);
  p.pos.set(papa.pos.x, PAPA.BACK_UP, papa.pos.z); p.velY = -3; p.onGround = false;
  const ev = papa.update(1 / 60, p, true);
  assert.ok(ev.bounced && !ev.hit);
  assert.equal(papa.health, PAPA.HEALTH);
});

test('landing on his back while he is flustered wins the round, and he calls the family out again', () => {
  const { papa, family } = setup();
  const p = lizard(0, -25);
  wake(papa, p);
  family.left = 0;
  run(papa, p, () => papa.state === 'fluster', 5);
  papa.update(1 / 60, p, true); // (not on the very frame he lies down)
  const ev = jumpOn(papa, p);
  assert.ok(ev.hit && !ev.defeated);
  assert.equal(papa.health, PAPA.HEALTH - 1);
  assert.equal(papa.state, 'recover');
  p.pos.set(0, 0, -25); p.velY = 0; p.onGround = true;
  run(papa, p, () => papa.state === 'stomp', 6);
  assert.deepEqual(family.sent, [10, 10]);
});

test('if nobody lands on him he gets up and calls the same family again', () => {
  const { papa, family } = setup();
  const p = lizard(0, -25);
  wake(papa, p);
  family.left = 0;
  run(papa, p, () => papa.state === 'fluster', 5);
  run(papa, p, () => papa.state === 'stomp', PAPA.FLUSTER + PAPA.CALL + 2);
  assert.equal(papa.health, PAPA.HEALTH);
  assert.deepEqual(family.sent, [10, 10]);
});

test('twenty landings beat him (twice an ordinary boss), ten babies every round', () => {
  const { papa, family } = setup();
  const p = lizard(0, -25);
  wake(papa, p);
  let last;
  for (let i = 0; i < PAPA.HEALTH; i++) {
    family.left = 0;
    p.pos.set(0, 0, -25); p.velY = 0; p.onGround = true;
    run(papa, p, () => papa.state === 'fluster', 12, false);
    papa.update(1 / 60, p, false);
    last = jumpOn(papa, p);
    assert.ok(last.hit, `round ${i + 1}`);
    p.pos.set(0, 0, -25); p.velY = 0; p.onGround = true;
    if (!last.defeated) run(papa, p, () => papa.state === 'stomp', 6, false);
  }
  assert.ok(last.defeated);
  assert.equal(papa.state, 'defeated');
  assert.equal(PAPA.HEALTH, 20);
  assert.deepEqual(family.sent, Array(20).fill(10));
  // beaten, he is harmless
  p.pos.set(papa.pos.x + 1, 0, papa.pos.z);
  assert.equal(run(papa, p, () => false, 3).some((e) => e.caught), false);
});

test('his snap is warned of, catches a lizard that stays in front, and misses one that backs away', () => {
  for (const escape of [false, true]) {
    const { papa } = setup();
    const p = lizard(0, -25);
    wake(papa, p);
    p.pos.set(papa.pos.x, 0, papa.pos.z - 4); // right in front of him (he faces the lizard)
    run(papa, p, () => papa.state === 'stomp' && false, 0.1, false);
    const wind = run(papa, p, () => papa.state === 'snapWind', 4, false);
    assert.equal(papa.state, 'snapWind');
    assert.equal(wind.at(-1).windupNow, 'snap');
    assert.ok(PAPA.SNAP_WINDUP >= 0.6 && PAPA.CROSS_WINDUP >= 0.5); // long enough to see on a phone
    if (escape) p.pos.z -= WALK * PAPA.SNAP_WINDUP; // walk straight back for the length of the warning
    const seen = run(papa, p, () => papa.state === 'stomp' || papa.state === 'hold', 3);
    assert.equal(seen.some((e) => e.grabbed), !escape); // caught: he picks the lizard up in his mouth
    assert.equal(papa.state, escape ? 'stomp' : 'hold');
  }
});

// a lizard his snap has just caught
function grabbed() {
  const { papa } = setup();
  const p = lizard(0, -25);
  wake(papa, p);
  p.pos.set(papa.pos.x, 0, papa.pos.z - 4);
  run(papa, p, () => papa.state === 'snapWind', 4, false);
  run(papa, p, () => papa.state === 'hold', 3);
  assert.equal(papa.state, 'hold');
  return { papa, p };
}

test('caught, the lizard is held in his mouth and loses a heart every second, safe moment or not', () => {
  const { papa, p } = grabbed();
  const seen = run(papa, p, () => false, PAPA.HOLD_EVERY * 5 + 0.5, false); // (not "can be hurt": he has it already)
  assert.equal(papa.state, 'hold');                                  // he never lets go by himself
  assert.equal(seen.filter((e) => e.chomped).length, 5);            // five hearts: all of them
  assert.equal(seen.some((e) => e.caught), false);                  // held, not knocked away
  // it is in his mouth: up off the ground, in front of his middle, and it stays there
  assert.ok(papa.held);
  assert.ok(p.pos.y > 1 && Math.hypot(p.pos.x - papa.pos.x, p.pos.z - papa.pos.z) > 2);
  p.pos.set(20, 0, 20);                                              // it cannot run off
  papa.update(1 / 60, p, true);
  assert.ok(Math.hypot(p.pos.x - papa.pos.x, p.pos.z - papa.pos.z) < 4);
});

test('biting him is the way out: he drops the lizard and stands there long enough to get away', () => {
  const { papa, p } = grabbed();
  run(papa, p, () => false, 0.4);
  assert.equal(papa.struggle(), true);
  const ev = papa.update(1 / 60, p, true);
  assert.equal(ev.freed, true);
  assert.equal(ev.chomped, false);
  assert.equal(papa.state, 'stomp');
  assert.equal(papa.held, null);
  // he stands still: the lizard walks out of reach before he does anything else
  p.pos.set(papa.pos.x, 0, papa.pos.z - 4);
  const at = papa.pos.clone();
  const after = run(papa, p, () => false, PAPA.DROP_REST - 0.1);
  assert.equal(after.some((e) => e.windupNow || e.caught || e.grabbed), false);
  assert.ok(papa.pos.distanceTo(at) < 0.01);
  assert.ok(WALK * PAPA.DROP_REST > PAPA.TAIL_OUT - 4);             // time enough to walk clear of his tail
  // biting him at any other time does nothing
  assert.equal(papa.struggle(), false);
});

test('reset lets go of the lizard', () => {
  const { papa } = grabbed();
  papa.reset();
  assert.equal(papa.held, null);
  assert.equal(papa.state, 'hidden');
  assert.equal(papa.struggle(), false);
});

test('after a snap his next attack is a tail sweep: warned of, right round him, and a jump clears it', () => {
  // the lizard stands beside him, out of his jaws' way; `jump`: it is in the air as the tail comes round
  for (const jump of [false, true]) {
    const { papa } = setup();
    const p = lizard(0, -25);
    wake(papa, p);
    p.pos.set(papa.pos.x, 0, papa.pos.z - 4);
    run(papa, p, () => papa.state === 'snapWind', 4, false);
    run(papa, p, () => papa.state === 'stomp', 3, false);        // the snap, not counted here
    p.pos.set(papa.pos.x + 5, 0, papa.pos.z);                    // beside him, inside his tail's reach
    const wind = run(papa, p, () => papa.state === 'sweepWind', 4, false);
    assert.equal(wind.at(-1).windupNow, 'sweep');
    assert.ok(PAPA.SWEEP_WINDUP >= 0.7 && PAPA.CROSS_SWEEP_WINDUP >= 0.6); // long enough to see on a phone
    run(papa, p, () => papa.state === 'sweep', 2, false);
    const yaw = papa.yaw;
    if (jump) p.pos.y = PAPA.TAIL_HIGH + 0.2;
    const seen = run(papa, p, () => papa.state === 'stomp', 3);
    assert.equal(seen.some((e) => e.caught), !jump);
    assert.ok(Math.abs(Math.abs(papa.yaw - yaw) - Math.PI * 2) < 0.01); // once right round, facing the same way again
    // ...and the attack after that is a snap again
    p.pos.set(papa.pos.x + Math.sin(papa.yaw) * 4, 0, papa.pos.z + Math.cos(papa.yaw) * 4);
    const next = run(papa, p, () => papa.state === 'snapWind' || papa.state === 'sweepWind', 5, false);
    assert.equal(next.at(-1).windupNow, 'snap');
  }
});

test('the tail sweep can be dodged: a jump lasts longer than the tail takes to pass, and its tip can be outrun', () => {
  const JUMP = 7.5, GRAVITY = 22; // the lizard's jump (src/player.js)
  const t = (h) => Math.sqrt(JUMP * JUMP - 2 * GRAVITY * h) / GRAVITY * 2; // seconds spent above height h
  assert.ok(JUMP * JUMP / (2 * GRAVITY) > PAPA.TAIL_HIGH + 0.4);            // the jump clears it easily
  const pass = (2 * PAPA.TAIL_ARC) / (Math.PI * 2 / PAPA.SWEEP_TIME);       // how long the tail takes to cross the lizard
  assert.ok(t(PAPA.TAIL_HIGH) > pass + 0.3);                                // a third of a second to spare on the timing
  assert.ok(PAPA.TAIL_OUT > PAPA.SWEEP_RANGE && PAPA.TAIL_IN >= PAPA.BODY_R); // it reaches where it starts; his body is not his tail
  // out of reach of the tip: never caught
  const { papa } = setup();
  const p = lizard(0, -25);
  wake(papa, p);
  p.pos.set(papa.pos.x, 0, papa.pos.z - 4);
  run(papa, p, () => papa.state === 'stomp' && false, 0.1, false);
  run(papa, p, () => papa.state === 'snapWind', 4, false);
  run(papa, p, () => papa.state === 'stomp', 3, false);
  p.pos.set(papa.pos.x + 5, 0, papa.pos.z);
  run(papa, p, () => papa.state === 'sweep', 6, false);
  p.pos.set(papa.pos.x + PAPA.TAIL_OUT + 0.5, 0, papa.pos.z);
  assert.equal(run(papa, p, () => papa.state === 'stomp', 3).some((e) => e.caught), false);
});

test('walking into him costs a heart; up on a standing stone he cannot reach', () => {
  const { papa } = setup();
  const p = lizard(0, -25);
  wake(papa, p);
  p.pos.set(papa.pos.x + 1, 0, papa.pos.z);
  assert.ok(run(papa, p, () => false, 0.5).some((e) => e.caught));
  const high = lizard(papa.pos.x, -8, 4.4); high.pos.y = 4.4;
  const { papa: b } = setup();
  wake(b, lizard(0, -25));
  high.pos.set(0, 4.4, -8);
  const seen = run(b, high, () => false, 8);
  assert.equal(seen.some((e) => e.caught), false);
  assert.ok(Math.hypot(b.pos.x - high.pos.x, b.pos.z - high.pos.z) >= PAPA.WAIT_R - 0.5); // he waits below
});

test('he is far slower than the lizard, never falls for the tail, and gets a little quicker from half way', () => {
  assert.ok(PAPA.WALK < WALK * 0.6 && PAPA.CROSS_WALK < WALK * 0.6);
  assert.ok(PAPA.CROSS_WALK > PAPA.WALK && PAPA.CROSS_WINDUP < PAPA.SNAP_WINDUP);
  assert.ok(PAPA.FLUSTER >= 3); // time to run over and jump
  const { papa } = setup();
  assert.equal(papa.baitWith(new THREE.Vector3(1, 0, 1)), false);
});

test('reset puts him back to sleep with all his rounds', () => {
  const { papa, family } = setup();
  const p = lizard(0, -25);
  wake(papa, p);
  family.left = 0;
  run(papa, p, () => papa.state === 'fluster', 5);
  papa.update(1 / 60, p, true);
  jumpOn(papa, p);
  papa.reset();
  assert.equal(papa.state, 'hidden');
  assert.equal(papa.health, PAPA.HEALTH);
  assert.equal(papa.pos.x, 0);
});

// ---------- the Hollow ----------
test('the hollow floor is flat and the hills close it in', () => {
  for (let x = -HOLLOW_R; x <= HOLLOW_R; x += 2) for (let z = -HOLLOW_R; z <= HOLLOW_R; z += 2) {
    if (Math.hypot(x, z) <= HOLLOW_R) assert.ok(Math.abs(terrainHeight(x, z)) <= 0.2, `${x},${z}`);
  }
  for (let a = 0; a < 6.28; a += 0.3) assert.ok(terrainHeight(Math.cos(a) * 70, Math.sin(a) * 70) > 5);
  assert.ok(RADIUS > HOLLOW_R && RADIUS <= HOLLOW_R + 6);
});

test('ten pebbles round the sleeping giant: spread out, on the floor, none on top of him', () => {
  assert.equal(PEBBLES.length, 10);
  for (const [i, p] of PEBBLES.entries()) {
    const d = Math.hypot(p.x - PAPA_START.x, p.z - PAPA_START.z);
    assert.ok(d >= 8 && d <= 22, `pebble ${i} at ${d}`);
    assert.ok(p.hint);
    for (const q of PEBBLES.slice(i + 1)) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) >= 6);
    for (const s of STONES) assert.ok(Math.hypot(p.x - s.x, p.z - s.z) > s.r + 2);
  }
});

test('eight standing stones too tall for him to reach, with room for him to walk between them', () => {
  assert.equal(STONES.length, 8);
  for (const [i, s] of STONES.entries()) {
    assert.ok(s.h > PAPA.REACH_UP + 1);
    assert.ok(Math.hypot(s.x, s.z) + s.r < HOLLOW_R);
    const n = STONES[(i + 1) % STONES.length];
    assert.ok(Math.hypot(s.x - n.x, s.z - n.z) - s.r - n.r > PAPA.BODY_R * 2 + 2);
  }
});

test('five burrows at the edge, two babies in each, clear of the stones, the pebbles and the start', () => {
  assert.equal(BURROWS.length, 5);
  assert.equal(BABY_HOMES.length, 10);
  for (const [x, z] of BABY_HOMES) {
    for (const s of STONES) assert.ok(Math.hypot(x - s.x, z - s.z) > s.r + 1.5);
    for (const p of PEBBLES) assert.ok(Math.hypot(x - p.x, z - p.z) > 4.5); // or the baby manager would drop that home
    assert.ok(Math.hypot(x, z) < RADIUS - 2.5);
  }
  assert.ok(BABIES.count >= Math.max(...PAPA.WAVES)); // enough babies for his biggest family
  assert.deepEqual(BABIES.homes, BABY_HOMES);
  assert.equal(BABIES.count, 10);
  for (const [x, z] of BURROWS) {
    assert.ok(Math.hypot(x, z) < RADIUS - 3 && Math.hypot(x, z) > 26);
    for (const s of STONES) assert.ok(Math.hypot(x - s.x, z - s.z) > s.r + 3);
    for (const p of PEBBLES) assert.ok(Math.hypot(x - p.x, z - p.z) > 4);
    assert.ok(Math.hypot(x - SPAWN.x, z - SPAWN.z) > 15); // nothing pops out next to the lizard at the start
  }
});

test('his babies wait to be called, can be beaten and scared, and are slower than the lizard', () => {
  assert.equal(BABIES.kind, 'gator');
  assert.ok(BABIES.waves && BABIES.defeatable && BABIES.scareable);
  assert.ok(BABIES.chaseSpeed < WALK * 0.7);
});

test('the level: Papa Gator, twenty rounds, an ending, and his own intro', () => {
  assert.equal(BOSS.kind, 'papa');
  assert.equal(BOSS.health, 20);
  assert.equal(BOSS.text.name, 'Papa Gator');
  assert.equal(BOSS.text.winTitle, 'The End');
  assert.match(BOSS.text.winMsg, /Thank you for playing/);
  assert.ok(BOSS.party && BOSS.lightning === false);
  for (const k of ['wake', 'call', 'stuck', 'wait']) assert.ok(BOSS.text[k]);
  assert.ok(!JSON.stringify(BOSS.text).match(/croc/i)); // a western alligator lizard, not a crocodile lizard
  assert.equal(introFor('papa').line, 'He only wants his babies safe');
  assert.ok(Math.hypot(SPAWN.x - PAPA_START.x, SPAWN.z - PAPA_START.z) > 20);
});
