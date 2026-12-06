import * as THREE from 'three';
import { terrainHeight, footprint, clampToWorld } from './world.js';

// The final boss: Papa Gator, the baby alligator lizards' enormous dad. He is not the
// fight, his family is. He bellows and babies come out of their burrows, while he stomps
// slowly after the lizard and snaps at it up close. When every baby has been sent home he
// stops, looks about for them and lies down flat: that is the moment to land on his back.
// His attacks take turns: a snap of his jaws (back away, or get round his side), then a
// sweep of his long tail right round him (jump over it), each after an open-mouthed warning.
// A lizard his snap catches is not just bumped: he picks it up in his mouth and holds it,
// and it loses a heart every HOLD_EVERY seconds until it bites him (papa.struggle()): then
// he drops it and stands there a moment, surprised.
// Twelve landings (twice an ordinary boss's six) and he does push-ups back at the lizard, which is lizard for "well
// played". Nobody is hurt. Like the other bosses he is never a solid collider: main.js
// acts on the events update() reports.
export const PAPA = {
  HEALTH: 12,                        // twice as much as the other bosses (6): Mathew's call
  WAVES: [10],                       // babies called in each round (the last number repeats): ten every time, Mathew's call
  WALK: 2.6,                         // far slower than the lizard's walk (5.5)
  CROSS_BELOW: 0.5, CROSS_WALK: 3.1, CROSS_WINDUP: 0.6, // from half way: a little quicker
  SNAP_RANGE: 4.6, SNAP_REACH: 5.4, SNAP_ARC: 0.8,  // starts a snap this close; his jaws reach this far, this wide (radians each side)
  SNAP_WINDUP: 0.75, SNAP_TIME: 0.25, SNAP_REST: 1.1, SNAP_TURN: 2.5, // SNAP_TURN: how fast he can follow a lizard running round him
  // The tail sweep: he coils his tail, then spins right round once. His tail is a line from
  // TAIL_IN to TAIL_OUT from his middle; a lizard it passes is caught unless it is TAIL_HIGH
  // off the ground (a jump is 1.3 high and lasts 0.68 s) or beyond its tip.
  SWEEP_RANGE: 6.5, SWEEP_WINDUP: 0.9, CROSS_SWEEP_WINDUP: 0.75, SWEEP_TIME: 0.8, SWEEP_REST: 1.2,
  TAIL_IN: 2.3, TAIL_OUT: 8, TAIL_ARC: 0.22, TAIL_HIGH: 0.7,
  HOLD_EVERY: 1,                     // held in his mouth: a heart goes this often (the first after this long)
  HOLD_FWD: 3, HOLD_UP: 1.6,         // where his mouth is, from his middle (a model with mouth() says exactly)
  DROP_REST: 1.8,                    // bitten, he drops the lizard and stands still this long
  CALL: 1.1,                         // the bellow before the babies come out
  MIN_WAVE: 1.5,                     // he never flusters sooner than this after calling
  FLUSTER: 3.5, RECOVER: 1.5, EMERGE: 1.6,
  REACH_UP: 3,                       // a lizard perched this high is out of his reach
  WAIT_R: 6,                         // ...and he waits this far from its perch
  WATCH_R: 8.5,                      // beaten: the lizard ends up this far in front of him, to watch his push-ups
  // measured on the model at scale 11: 11 long, more than half of it tail. His body (nose
  // to hips) is 5 long and his back is 1.7 up (1.0 when he lies flat). He is placed by
  // the middle of his body, so his tail trails 7.5 behind and is never in the way.
  BODY_R: 2.3, BACK_UP: 1.7, BACK_FLAT: 1.0,
  // Landing on him while he is flat. Generous, like Mama Cat's: anywhere along his body.
  HIT_R: 3.4, HIT_LOW: 0.2, HIT_HIGH: 2.6,
};
const REST = 1.0; // stands still this long after catching the lizard

// makeModel(): { root, update(dt, speed, state, { look, rear, sweepDir }), rears?, mouth?(v) }, 1 unit long,
// facing +Z, standing over the middle of his body. mouth(v) sets v to where his mouth is in the world.
// cfg: { x, z, health?, scale?, tune? (overrides for PAPA),
//        family?: { send(n) -> how many came, out() -> how many are still after the lizard } }
export function createPapaGator(scene, colliders, makeModel, cfg = {}) {
  const P = { ...PAPA, ...cfg.tune }, SCALE = cfg.scale ?? 11;
  const family = cfg.family ?? { send: () => 0, out: () => 0 };
  const v = makeModel();
  const rig = new THREE.Group(), tilt = new THREE.Group();
  v.root.scale.setScalar(SCALE);
  tilt.add(v.root); rig.add(tilt); scene.add(rig);

  // "z z z" drifting up from his nose while he sleeps (drawn only in the browser)
  const zs = [];
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const ctx = cv.getContext('2d');
    ctx.font = 'bold 54px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 8; ctx.strokeStyle = '#173a6b'; ctx.strokeText('z', 32, 30);
    ctx.fillStyle = '#ffffff'; ctx.fillText('z', 32, 30);
    const map = new THREE.CanvasTexture(cv);
    for (let i = 0; i < 3; i++) {
      const z = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false }));
      rig.add(z); zs.push(z);
    }
  }

  const sx = cfg.x ?? 0, sz = cfg.z ?? 0;
  const papa = {
    pos: new THREE.Vector3(), yaw: 0, health: 0, maxHealth: cfg.health ?? P.HEALTH,
    state: 'hidden', bodyR: P.BODY_R, rig, wave: 0, // wave: babies called this round
    held: null, // while he has the lizard in his mouth: where it is
  };
  const mouth = new THREE.Vector3();
  let holdT = 0, bitten = false;
  let timer = 0, rest = 0, speed = 0, waveT = 0, grace = 0, aim = 0, slide = 1, clock = 0;
  let sweepNext = false, sweepDir = 1, spun = 0; // his attacks take turns: snap, sweep, snap...
  let pose = { sy: 1, pitch: 0, fwd: 0 };

  const cross = () => papa.health / papa.maxHealth <= P.CROSS_BELOW;
  const round = () => papa.maxHealth - papa.health; // rounds won so far
  const heightOver = (p) => p.pos.y - terrainHeight(p.pos.x, p.pos.z);
  const turn = (to, dt, rate = 5) => {
    const d = Math.atan2(Math.sin(to - papa.yaw), Math.cos(to - papa.yaw));
    papa.yaw += d * Math.min(1, dt * rate);
  };
  // one step towards (ux, uz), sliding round the standing stones
  function step(ux, uz, pace, dt) {
    const len = pace * dt;
    let nx = papa.pos.x + ux * len, nz = papa.pos.z + uz * len;
    const g = terrainHeight(nx, nz);
    for (const c of colliders) {
      if (c.top <= g + 0.5) continue;
      const f = footprint(c, nx, nz, g + 0.3);
      if (f.dist < P.BODY_R) {
        nx += f.nx * (P.BODY_R - f.dist) - f.nz * len * 0.6 * slide;
        nz += f.nz * (P.BODY_R - f.dist) + f.nx * len * 0.6 * slide;
      }
    }
    [nx, nz] = clampToWorld(nx, nz, P.BODY_R);
    speed = Math.hypot(nx - papa.pos.x, nz - papa.pos.z) / Math.max(dt, 1e-4);
    papa.pos.x = nx; papa.pos.z = nz;
  }
  const stomp = (pause = 0) => { papa.state = 'stomp'; rest = pause; };
  const call = () => { papa.state = 'call'; timer = P.CALL; };
  // getting up with the lizard still on or under him: it is tipped off, not hurt
  const tipOff = (ev, player) => {
    if (Math.hypot(player.pos.x - papa.pos.x, player.pos.z - papa.pos.z) < P.BODY_R) ev.bounced = true;
    grace = 1;
  };

  function reset() {
    papa.pos.set(sx, terrainHeight(sx, sz), sz);
    papa.yaw = cfg.yaw ?? 0; papa.health = papa.maxHealth; papa.state = 'hidden'; papa.wave = 0;
    timer = 0; rest = 0; speed = 0; waveT = 0; grace = 0; slide = 1; sweepNext = false; sweepDir = 1; spun = 0;
    papa.held = null; holdT = 0; bitten = false;
    pose = { sy: 0.72, pitch: 0, fwd: 0 };
    rig.visible = true; // asleep in the middle of the hollow, in plain sight
  }
  reset();
  papa.reset = reset;

  // He wakes up. Returns false if he is already awake.
  papa.emerge = () => {
    if (papa.state !== 'hidden') return false;
    papa.state = 'emerge'; timer = P.EMERGE;
    return true;
  };
  // He is too old to fall for the tail trick (his babies are not).
  papa.baitWith = () => false;
  // The lizard bites. In his mouth that is the way out: true if he was holding it.
  papa.struggle = () => {
    if (papa.state !== 'hold') return false;
    bitten = true;
    return true;
  };

  papa.update = (dt, player, canHurt) => {
    const ev = { caught: null, hit: false, bounced: false, defeated: false, stuckNow: false, windupNow: null, callNow: 0, grabbed: false, chomped: false, freed: false };
    const px = player.pos.x, pz = player.pos.z;
    const dx = px - papa.pos.x, dz = pz - papa.pos.z, d = Math.hypot(dx, dz) || 1e-6;
    const high = heightOver(player), facing = Math.atan2(dx, dz);
    const up = player.pos.y - papa.pos.y;
    speed = 0; grace -= dt; clock += dt;

    if (papa.state === 'hidden') {
      // asleep: he is only a big warm lump to walk round
      if (d < P.BODY_R && up < P.BACK_UP) {
        player.pos.x = papa.pos.x + (dx / d) * P.BODY_R; player.pos.z = papa.pos.z + (dz / d) * P.BODY_R;
      }
    } else if (papa.state === 'emerge') {
      turn(facing, dt, 3);
      timer -= dt;
      if (timer <= 0) call();
    } else if (papa.state === 'call') {
      turn(facing, dt, 3);
      timer -= dt;
      if (timer <= 0) {
        const want = P.WAVES[Math.min(round(), P.WAVES.length - 1)];
        papa.wave = family.send(want);
        ev.callNow = papa.wave || want;
        waveT = 0; stomp(0.4);
      }
    } else if (papa.state === 'stomp') {
      waveT += dt;
      if (waveT >= P.MIN_WAVE && family.out() === 0) {
        // every baby is home: where did they go?
        papa.state = 'fluster'; timer = P.FLUSTER; ev.stuckNow = true;
      } else if (rest > 0) { rest -= dt; turn(facing, dt, 3); }
      else if (high >= P.REACH_UP) {
        // out of reach: he waits below
        if (d > P.WAIT_R) step(dx / d, dz / d, P.WALK, dt);
        turn(facing, dt);
      } else if (sweepNext && d <= P.SWEEP_RANGE) {
        papa.state = 'sweepWind'; timer = cross() ? P.CROSS_SWEEP_WINDUP : P.SWEEP_WINDUP;
        sweepNext = false; sweepDir = -sweepDir;
        ev.windupNow = 'sweep';
      } else if (d <= P.SNAP_RANGE) {
        papa.state = 'snapWind'; timer = cross() ? P.CROSS_WINDUP : P.SNAP_WINDUP; aim = facing;
        sweepNext = true;
        ev.windupNow = 'snap';
      } else {
        const before = d;
        step(dx / d, dz / d, cross() ? P.CROSS_WALK : P.WALK, dt);
        // caught on a stone and getting no nearer: try sliding round it the other way
        if (speed < 0.3 * P.WALK && Math.hypot(px - papa.pos.x, pz - papa.pos.z) > before - 0.001) slide = -slide;
        turn(facing, dt);
      }
    } else if (papa.state === 'snapWind') {
      // his head follows the lizard, but slowly: running round his side beats the snap
      aim = facing; turn(aim, dt, P.SNAP_TURN);
      timer -= dt;
      if (timer <= 0) { papa.state = 'snap'; timer = P.SNAP_TIME; }
    } else if (papa.state === 'snap') {
      let a = facing - papa.yaw;
      a = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
      if (canHurt && d <= P.SNAP_REACH && a <= P.SNAP_ARC && high < P.REACH_UP) {
        // got it: he picks the lizard up in his mouth
        papa.state = 'hold'; holdT = 0; bitten = false; ev.grabbed = true;
      } else {
        timer -= dt;
        if (timer <= 0) stomp(P.SNAP_REST);
      }
    } else if (papa.state === 'hold') {
      if (bitten) {
        // ouch! He lets go: the lizard drops in front of him, and he stands there surprised
        bitten = false; ev.freed = true; grace = 1;
        stomp(P.DROP_REST);
      } else {
        holdT += dt;
        if (holdT >= P.HOLD_EVERY) { holdT -= P.HOLD_EVERY; ev.chomped = true; }
      }
    } else if (papa.state === 'sweepWind') {
      // mouth open, tail coiled to one side: time to get ready to jump (or to run out of reach)
      timer -= dt;
      if (timer <= 0) { papa.state = 'sweep'; spun = 0; }
    } else if (papa.state === 'sweep') {
      // he spins right round once, and his tail with him
      const turnBy = Math.min(Math.PI * 2 - spun, (Math.PI * 2 * dt) / P.SWEEP_TIME);
      spun += turnBy; papa.yaw += sweepDir * turnBy;
      // where the lizard is, measured from his tail in the direction it is moving: the tail
      // has just swept from -turnBy to 0
      const tail = papa.yaw + Math.PI;
      const ahead = Math.atan2(Math.sin(facing - tail), Math.cos(facing - tail)) * sweepDir;
      if (canHurt && ahead <= P.TAIL_ARC && ahead >= -turnBy - P.TAIL_ARC && d >= P.TAIL_IN && d <= P.TAIL_OUT && high < P.TAIL_HIGH) {
        // knocked along the way the tail is going, not away from his middle
        ev.caught = new THREE.Vector3(px - sweepDir * Math.cos(tail), papa.pos.y, pz + sweepDir * Math.sin(tail));
      }
      if (spun >= Math.PI * 2 - 1e-6) stomp(P.SWEEP_REST);
    } else if (papa.state === 'fluster') {
      timer -= dt;
      if (timer <= 0) { tipOff(ev, player); call(); } // nobody landed on him: the same family comes out again
    } else if (papa.state === 'recover') {
      timer -= dt;
      if (timer <= 0) { tipOff(ev, player); call(); }
    } else if (papa.state === 'defeated') {
      turn(facing, dt, 2); // he faces the lizard to do his push-ups
      if (d < P.WATCH_R) { // ...and the lizard hops clear of him, far enough back to watch
        const to = Math.min(P.WATCH_R, d + 12 * dt);
        player.pos.x = papa.pos.x + (dx / d) * to; player.pos.z = papa.pos.z + (dz / d) * to;
      }
    }
    papa.pos.y = terrainHeight(papa.pos.x, papa.pos.z);

    // --- the lizard touching him or landing on him ---
    const s = papa.state;
    const holding = s === 'hold' || ev.freed;
    const onFeet = !holding && (s === 'stomp' || s === 'snapWind' || s === 'snap' || s === 'call' || s === 'sweepWind' || s === 'sweep');
    const airborne = player.velY < 0 || (player.onGround === false && player.velY > 0);
    if (!ev.caught && !ev.bounced) {
      if (s === 'fluster' && d < P.HIT_R) {
        if (airborne && up >= P.HIT_LOW && up <= P.HIT_HIGH && !ev.stuckNow) {
          ev.hit = true; papa.health -= 1;
          if (papa.health <= 0) { papa.health = 0; papa.state = 'defeated'; ev.defeated = true; }
          else { papa.state = 'recover'; timer = P.RECOVER; }
        }
      } else if (onFeet && d < P.BODY_R) {
        if (player.velY < 0 && Math.abs(up - P.BACK_UP) <= 0.6) ev.bounced = true;
        else if (up < P.BACK_UP - 0.6 && canHurt && grace <= 0) { ev.caught = papa.pos.clone(); stomp(REST); }
      }
    }

    // --- where and how he is drawn ---
    const now = papa.state;
    // sy: how tall he stands (flat when asleep or flustered). pitch: nose up (bellowing,
    // rearing back to snap). fwd: his body thrown forward in the snap.
    const want = now === 'hidden' ? { sy: 0.72, pitch: 0, fwd: 0 }
      : now === 'fluster' ? { sy: 0.6, pitch: 0, fwd: 0 }
        : now === 'call' || now === 'emerge' ? { sy: 1, pitch: 0.28, fwd: 0 }
          : now === 'snapWind' ? { sy: 1, pitch: 0.2, fwd: -0.7 }
            : now === 'sweepWind' ? { sy: 0.85, pitch: 0.1, fwd: 0 }
            : now === 'hold' ? { sy: 1, pitch: 0.22, fwd: 0 }
            : now === 'snap' ? { sy: 0.9, pitch: -0.05, fwd: 1.3 }
              : { sy: 1, pitch: 0, fwd: 0 };
    const k = Math.min(1, dt * (now === 'snap' ? 22 : 7));
    pose.sy += (want.sy - pose.sy) * k; pose.pitch += (want.pitch - pose.pitch) * k; pose.fwd += (want.fwd - pose.fwd) * k;
    rig.position.copy(papa.pos);
    rig.rotation.y = papa.yaw;
    // his push-ups at the end: chest up, chest down
    const pushUp = now === 'defeated' ? Math.abs(Math.sin(clock * 4.5)) : 0;
    // Nose up: his model lifts its own chest and head (`rears`), so his long tail stays on
    // the grass. A stand-in model without that is tipped up whole.
    const rear = pose.pitch + pushUp * 0.2;
    tilt.scale.y = pose.sy; tilt.rotation.x = v.rears ? 0 : -rear; tilt.position.z = pose.fwd;
    tilt.position.y = now === 'hidden' ? Math.sin(clock * 1.2) * 0.04 : pushUp * 0.12; // (slow breathing while he sleeps)
    zs.forEach((z, i) => {
      const k = (clock * 0.45 + i / zs.length) % 1; // each "z" rises, grows and fades in turn
      z.visible = now === 'hidden';
      z.position.set(0.6 + k * 1.2, 1.6 + k * 2.6, SCALE * 0.3);
      z.scale.setScalar(0.5 + k * 0.9);
      z.material.opacity = Math.sin(Math.PI * k);
    });
    const look = Math.atan2(Math.sin(facing - papa.yaw), Math.cos(facing - papa.yaw));
    v.update(dt, speed / 2.5, now, { look, pace: speed, rear, sweepDir });
    // the lizard in his mouth goes where his mouth goes
    if (now === 'hold' || ev.freed) {
      if (v.mouth) { rig.updateMatrixWorld(true); v.mouth(mouth); }
      else mouth.set(papa.pos.x + Math.sin(papa.yaw) * P.HOLD_FWD, papa.pos.y + P.HOLD_UP, papa.pos.z + Math.cos(papa.yaw) * P.HOLD_FWD);
      player.pos.copy(mouth); player.velY = 0;
      if (now === 'hold' && 'yaw' in player) player.yaw = papa.yaw + Math.PI / 2; // it lies across his jaws
      papa.held = now === 'hold' ? mouth : null;
    } else papa.held = null;
    return ev;
  };
  return papa;
}
