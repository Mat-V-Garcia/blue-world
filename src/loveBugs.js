import * as THREE from 'three';
import { footprint } from './world.js';
import { createLoveBugModel } from './loveBugModel.js';

// Love bugs: small bugs whose wings are hearts. They are how the lizard gets life back.
// They are not lying about the level: one comes out when the lizard hits an enemy (lands
// on it, bites it, or lands on a boss's back). It pops out next to the lizard and sits
// there (they never fly or walk anywhere), but not for long: after a few seconds it is
// gone, and so is the life it would have given. With a full life bar it cannot be collected.
//
// The rules are the plain functions at the top (tests/loveBugs.test.mjs); the part that
// draws them is createLoveBugs at the bottom.
export const LOVE = {
  LIFE: 1,          // life one love bug gives back (the bar holds ten; a hit costs one)
  EVERY: 1,         // a bug comes out on every hit (2: every second hit)
  STAY: 5,          // seconds it stays out before it disappears (it blinks for the last BLINK of them)
  BLINK: 1.5,
  MAX_OUT: 3,       // how many can be out at once; one more and the oldest goes
  OUT: 1.6,         // how far from the lizard it comes out, ahead of it where it can be seen
  CLEAR: 0.6,       // ...and how far it keeps from walls, rocks and the rest
  WAIT: 0.5,        // seconds before it can be collected, so it is seen first
  REACH: 1.1,       // how close the lizard has to be to collect one (the same as a pebble)
  REACH_UP: 1.5,    // ...and how far above or below it
};

// A level's love-bug numbers.
//   inverted: the inverted levels' numbers, LOVE_BUGS in ./levels/inverted.js (or nothing)
//   ease:     the difficulty's numbers, heartsAt() in ./levels/difficulty.js
export function loveRules({ inverted = null, ease = {} } = {}) {
  return { life: ease.bugLife ?? LOVE.LIFE, stay: ease.bugStay ?? LOVE.STAY, every: inverted?.every ?? LOVE.EVERY, max: LOVE.MAX_OUT };
}

// The life bar after a love bug: never more than full.
export function healed(hearts, max, life = LOVE.LIFE) { return Math.min(max, Math.max(0, hearts) + life); }

// Where a love bug comes out: `out` away from `from`, towards (dx, dz) if there is room
// there, else the nearest way round that has room, else right where `from` is.
//   height(x, z): the ground;  inside(x, z): is this point inside the level
// Returns { x, y, z }, on the ground and never inside a collider.
export function loveSpot(from, dx, dz, { colliders = [], height = () => 0, inside = () => true, out = LOVE.OUT } = {}) {
  const a0 = Math.hypot(dx, dz) > 1e-6 ? Math.atan2(dz, dx) : 0;
  for (const turn of [0, 1, -1, 2, -2, 3]) {
    const a = a0 + turn * Math.PI / 3;
    const x = from.x + Math.cos(a) * out, z = from.z + Math.sin(a) * out, y = height(x, z);
    // anything that stands on this bit of ground is in the way; a roof or a branch high over it is not
    const clear = colliders.every((c) => c.top <= y + 0.02 || c.bottom >= y + 0.6 || footprint(c, x, z).dist > LOVE.CLEAR);
    if (inside(x, z) && clear) return { x, y, z };
  }
  return { x: from.x, y: from.y ?? height(from.x, from.z), z: from.z };
}

// The bugs' own state: `max` places, each empty (`on` false) or holding a bug.
// `hits` counts the lizard's hits, for levels where only every second one brings a bug out.
export function loveBugState(max = LOVE.MAX_OUT) {
  const bugs = Array.from({ length: max }, () => ({ on: false, x: 0, y: 0, z: 0, age: 0, told: false }));
  bugs.hits = 0;
  return bugs;
}

// The lizard hit an enemy. Returns the bug that came out at `spot`, or null when this hit
// does not bring one (see `every`). With every place taken, the oldest bug makes way.
export function hitForLove(bugs, spot, every = LOVE.EVERY) {
  bugs.hits++;
  if (bugs.hits % every !== 0) return null;
  const b = bugs.find((x) => !x.on) ?? bugs.reduce((old, x) => (x.age > old.age ? x : old));
  Object.assign(b, { on: true, x: spot.x, y: spot.y, z: spot.z, age: 0, told: false });
  return b;
}

// One step. Returns { got, full }:
//   got:  the bug collected this step (the lizard walked into it and the life bar is not full)
//   full: the bug the lizard walked into with a full life bar. It is not collected.
//         (Said once each time the lizard comes up to it, not every step it stands there.)
// A bug that has been out for `stay` seconds disappears, collected or not.
export function stepLoveBugs(bugs, dt, pos, hearts, max, stay = LOVE.STAY) {
  const out = { got: null, full: null };
  for (const b of bugs) {
    if (!b.on) continue;
    b.age += dt;
    if (b.age >= stay) { b.on = false; continue; }
    const touching = pos && Math.hypot(b.x - pos.x, b.z - pos.z) < LOVE.REACH && Math.abs(b.y - pos.y) < LOVE.REACH_UP;
    if (!touching) { b.told = false; continue; }
    if (out.got || b.age < LOVE.WAIT) continue; // one at a time, and not before it has been seen
    if (hearts < max) { b.on = false; out.got = b; }
    else if (!b.told) { b.told = true; out.full = b; }
  }
  return out;
}

// Every bug is gone and the count starts again: the lizard ran out of life, or the level starts over.
export function clearLoveBugs(bugs) { for (const b of bugs) b.on = false; bugs.hits = 0; }

// ---------- Drawing them ----------
// A soft pink glow with a heart in it: the sparkle round a love bug and its burst.
function heartTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,210,225,0.9)');
  grd.addColorStop(0.35, 'rgba(255,120,160,0.45)');
  grd.addColorStop(1, 'rgba(255,90,140,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = 'rgba(255,240,245,0.95)';
  g.beginPath();
  g.moveTo(32, 46);
  g.bezierCurveTo(14, 34, 18, 20, 26, 20); g.bezierCurveTo(30, 20, 32, 24, 32, 26);
  g.bezierCurveTo(32, 24, 34, 20, 38, 20); g.bezierCurveTo(46, 20, 50, 34, 32, 46);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// rules: loveRules() for this level.  mark(object): called for everything put in the
// scene, so main.js can keep it in its own colours on the inverted levels.
export function createLoveBugs(scene, rules, mark = () => {}) {
  const bugs = loveBugState(rules.max), make = createLoveBugModel(), spark = heartTexture();
  const glowMat = new THREE.SpriteMaterial({ map: spark, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5 });
  const beamGeo = new THREE.CylinderGeometry(0.06, 0.2, 7, 8, 1, true);
  const views = bugs.map((b, i) => {
    const g = new THREE.Group();
    g.visible = false;
    const v = make();
    const glow = new THREE.Sprite(glowMat);
    glow.position.y = 0.4; glow.scale.setScalar(1.5);
    // a soft pink beam, only there when the lizard is hurt: this is where to go
    const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0xff7aa5, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    beam.position.y = 3.5;
    g.add(v.root, glow, beam);
    scene.add(g); mark(g);
    return { g, v, glow, beam, phase: i * 1.7 };
  });

  // a puff of little hearts when one comes out (small) or is collected
  const bursts = [];
  function burst(b, n = 14, speed = 1) {
    const geo = new THREE.BufferGeometry(), p = new Float32Array(n * 3), vel = [];
    for (let i = 0; i < n; i++) {
      p.set([b.x, b.y + 0.4, b.z], i * 3);
      vel.push(new THREE.Vector3((Math.random() - 0.5) * 3 * speed, (Math.random() * 2.5 + 1.5) * speed, (Math.random() - 0.5) * 3 * speed));
    }
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: spark, size: 0.55, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    scene.add(pts); mark(pts);
    bursts.push({ pts, vel, life: 1.2 });
  }

  return {
    bugs, rules, views,
    // The lizard hit an enemy: a bug comes out at `spot` (see loveSpot). Returns it, or null.
    hit(spot, face = 0) {
      const b = hitForLove(bugs, spot, rules.every);
      if (b) { views[bugs.indexOf(b)].v.root.rotation.y = face; burst(b, 6, 0.6); }
      return b;
    },
    clear() { clearLoveBugs(bugs); },
    // playing: bugs can only be collected while the game is being played
    update(dt, t, playerPos, hearts, max, playing) {
      const out = stepLoveBugs(bugs, dt, playing ? playerPos : null, hearts, max, rules.stay);
      if (out.got) burst(out.got);
      for (const [i, b] of bugs.entries()) {
        const w = views[i];
        const left = rules.stay - b.age;
        // about to go: it blinks, faster and faster
        w.g.visible = b.on && (left > LOVE.BLINK || Math.floor(b.age * (left > LOVE.BLINK / 2 ? 6 : 12)) % 2 === 0);
        if (!b.on) continue;
        w.g.position.set(b.x, b.y, b.z);
        const pop = Math.min(1, b.age * 3); // it pops out with a little hop
        const dx = playerPos.x - b.x, dz = playerPos.z - b.z, d = Math.hypot(dx, dz);
        // it turns to look at the lizard
        const turn = Math.atan2(Math.sin(Math.atan2(dx, dz) - w.v.root.rotation.y), Math.cos(Math.atan2(dx, dz) - w.v.root.rotation.y));
        w.v.root.rotation.y += turn * Math.min(1, dt * 3);
        w.v.root.position.y = Math.sin(Math.min(1, b.age * 2) * Math.PI) * 0.45 + Math.abs(Math.sin(t * 2.2 + w.phase)) * 0.05;
        w.v.root.scale.setScalar(pop * (1 + (hearts < max && d < 6 ? Math.sin(t * 8) * 0.04 : 0))); // an eager wiggle when it is needed
        w.v.flap(0.5 + 0.5 * Math.sin(t * 1.8 + w.phase));
        w.beam.material.opacity = hearts < max ? THREE.MathUtils.clamp((d - 4) / 20, 0, 1) * 0.3 : 0;
      }
      glowMat.opacity = 0.4 + Math.sin(t * 4) * 0.15;
      for (let i = bursts.length - 1; i >= 0; i--) {
        const s = bursts[i];
        s.life -= dt;
        const a = s.pts.geometry.attributes.position;
        s.vel.forEach((v, k) => {
          v.y -= 3 * dt; // they float more than they fall
          a.setXYZ(k, a.getX(k) + v.x * dt, a.getY(k) + v.y * dt, a.getZ(k) + v.z * dt);
        });
        a.needsUpdate = true;
        s.pts.material.opacity = Math.max(0, Math.min(1, s.life));
        if (s.life <= 0) { scene.remove(s.pts); s.pts.geometry.dispose(); s.pts.material.dispose(); bursts.splice(i, 1); }
      }
      return out;
    },
  };
}
