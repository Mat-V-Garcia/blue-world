import * as THREE from 'three';
import { footprint, rng } from './world.js';
import { createLoveBugModel } from './loveBugModel.js';

// Love bugs: small bugs whose wings are hearts. They are how the lizard gets life back.
// Each one sits in its place (they never fly or walk anywhere); walking into one when
// the life bar is not full collects it. It comes back to the same place after a while,
// and every one comes back at once when the lizard runs out of life and starts again,
// so a level can never run dry.
//
// The rules are the plain functions at the top (tests/loveBugs.test.mjs); the part that
// draws them is createLoveBugs at the bottom.
export const LOVE = {
  HEAL: 2,          // life one love bug gives back (the bar holds ten; a hit costs one)
  COUNT: 5,         // how many in a pebble level
  BOSS_COUNT: 3,    // ...and in a boss arena, which is much smaller
  MIN: 2,           // never fewer than this, whatever the level and difficulty take away
  BACK: 45,         // seconds until a collected one is back
  REACH: 1.1,       // how close the lizard has to be to collect one (the same as a pebble)
  REACH_UP: 1.5,    // ...and how far above or below it
  // where they can sit: within NEAR of a pebble or the start (so they are somewhere the
  // lizard goes anyway), on the ground, and clear of everything by these distances
  NEAR: [5, 11],
  CLEAR: 1.2,       // from every collider
  PEBBLE_CLEAR: 3.5,
  START_CLEAR: 6,
  TRIES: 400,
};
const round = (n) => Math.round(n * 100) / 100;

// A level's love-bug numbers.
//   boss:     a boss level (fewer: the arena is small)
//   inverted: the inverted levels' numbers, LOVE_BUGS in ./levels/inverted.js (or nothing)
//   ease:     the difficulty's numbers, heartsAt() in ./levels/difficulty.js
export function loveRules({ boss = false, inverted = null, ease = {} } = {}) {
  const count = (boss ? LOVE.BOSS_COUNT : LOVE.COUNT) - (inverted?.fewer ?? 0) + (ease.moreBugs ?? 0);
  return {
    count: Math.max(LOVE.MIN, count),
    back: round(LOVE.BACK * (inverted?.back ?? 1) * (ease.bugBack ?? 1)),
    heal: LOVE.HEAL,
  };
}

// The life bar after a love bug: never more than full.
export function healed(hearts, max, heal = LOVE.HEAL) { return Math.min(max, Math.max(0, hearts) + heal); }

// Where a level's love bugs sit: `count` spots on the ground, picked the same way every
// time (seeded) from the level's own ground, colliders, pebbles and start.
//   height(x, z): the ground;  inside(x, z): is this point inside the level, off its edge
// Returns [{ x, y, z }]; fewer than `count` only if the level has no more room.
export function placeLoveBugs(count, { colliders = [], pebbleSpots = [], start = { x: 0, z: 0 }, height = () => 0, inside = () => true, seed = 7 } = {}) {
  const r = rng(seed * 7919 + 13), anchors = [...pebbleSpots, start];
  const far = (a, x, z) => Math.hypot(a.x - x, a.z - z);
  const ok = (x, z) => inside(x, z)
    && far(start, x, z) >= LOVE.START_CLEAR
    && pebbleSpots.every((p) => far(p, x, z) >= LOVE.PEBBLE_CLEAR)
    && colliders.every((c) => footprint(c, x, z).dist > LOVE.CLEAR);
  const found = [];
  for (let i = 0; i < LOVE.TRIES; i++) {
    const a = anchors[Math.floor(r() * anchors.length)], ang = r() * Math.PI * 2;
    const d = LOVE.NEAR[0] + r() * (LOVE.NEAR[1] - LOVE.NEAR[0]);
    const x = round(a.x + Math.cos(ang) * d), z = round(a.z + Math.sin(ang) * d);
    if (ok(x, z)) found.push({ x, z });
  }
  // the first is the one nearest the start; each one after is as far from the others as can be
  const picked = [];
  while (picked.length < count && found.length) {
    let best = 0, bestD = -1;
    for (const [i, f] of found.entries()) {
      const d = picked.length ? Math.min(...picked.map((p) => far(p, f.x, f.z))) : -far(start, f.x, f.z);
      if (i === 0 || d > bestD) { best = i; bestD = d; }
    }
    picked.push(found.splice(best, 1)[0]);
  }
  return picked.map((p) => ({ x: p.x, y: height(p.x, p.z), z: p.z }));
}

// The bugs' own state, one for each spot: `away` is the seconds until it is back (0: it is there).
export function loveBugState(spots) { return spots.map((s) => ({ x: s.x, y: s.y, z: s.z, away: 0, told: false })); }

// One step. Returns { got, full }:
//   got:  the bug collected this step (the lizard walked into it and the life bar is not full)
//   full: the bug the lizard walked into with a full life bar. It stays where it is.
//         (Said once each time the lizard comes up to it, not every step it stands there.)
export function stepLoveBugs(bugs, dt, pos, hearts, max, back = LOVE.BACK) {
  const out = { got: null, full: null };
  for (const b of bugs) {
    if (b.away > 0) { b.away = Math.max(0, b.away - dt); continue; }
    const touching = pos && Math.hypot(b.x - pos.x, b.z - pos.z) < LOVE.REACH && Math.abs(b.y - pos.y) < LOVE.REACH_UP;
    if (!touching) { b.told = false; continue; }
    if (out.got) continue; // one at a time
    if (hearts < max) { b.away = back; b.told = false; out.got = b; }
    else if (!b.told) { b.told = true; out.full = b; }
  }
  return out;
}

// Every bug is back: the lizard ran out of life and starts again.
export function restock(bugs) { for (const b of bugs) { b.away = 0; b.told = false; } }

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
export function createLoveBugs(scene, spots, rules, mark = () => {}) {
  const bugs = loveBugState(spots), make = createLoveBugModel(), spark = heartTexture();
  const glowMat = new THREE.SpriteMaterial({ map: spark, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5 });
  const beamGeo = new THREE.CylinderGeometry(0.06, 0.2, 7, 8, 1, true);
  const views = bugs.map((b, i) => {
    const g = new THREE.Group();
    g.position.set(b.x, b.y, b.z);
    const v = make();
    v.root.rotation.y = i * 2.4;
    const glow = new THREE.Sprite(glowMat);
    glow.position.y = 0.4; glow.scale.setScalar(1.5);
    // a soft pink beam, only there when the lizard is hurt: this is where to go
    const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0xff7aa5, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    beam.position.y = 3.5;
    g.add(v.root, glow, beam);
    scene.add(g); mark(g);
    return { g, v, glow, beam, phase: i * 1.7, pop: 1 };
  });

  // a puff of little hearts when one is collected
  const bursts = [];
  function burst(b) {
    const n = 14, geo = new THREE.BufferGeometry(), p = new Float32Array(n * 3), vel = [];
    for (let i = 0; i < n; i++) {
      p.set([b.x, b.y + 0.4, b.z], i * 3);
      vel.push(new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 2.5 + 1.5, (Math.random() - 0.5) * 3));
    }
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: spark, size: 0.55, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    scene.add(pts); mark(pts);
    bursts.push({ pts, vel, life: 1.2 });
  }

  return {
    bugs, rules, views,
    restock() { restock(bugs); },
    // playing: bugs can only be collected while the game is being played
    update(dt, t, playerPos, hearts, max, playing) {
      const out = stepLoveBugs(bugs, dt, playing ? playerPos : null, hearts, max, rules.back);
      if (out.got) burst(out.got);
      for (const [i, b] of bugs.entries()) {
        const w = views[i], here = b.away <= 0;
        if (!here) { w.g.visible = false; w.pop = 0; continue; }
        w.g.visible = true;
        w.pop = Math.min(1, w.pop + dt * 2.5); // pops back in
        const dx = playerPos.x - b.x, dz = playerPos.z - b.z, d = Math.hypot(dx, dz);
        // it turns to look at the lizard when it is near, and sways a little otherwise
        const want = d < 14 ? Math.atan2(dx, dz) : w.v.root.rotation.y + Math.sin(t * 0.6 + w.phase) * 0.3;
        const turn = Math.atan2(Math.sin(want - w.v.root.rotation.y), Math.cos(want - w.v.root.rotation.y));
        w.v.root.rotation.y += turn * Math.min(1, dt * 3);
        w.v.root.position.y = Math.abs(Math.sin(t * 2.2 + w.phase)) * 0.05;
        w.v.root.scale.setScalar(w.pop * (1 + (hearts < max && d < 6 ? Math.sin(t * 8) * 0.04 : 0))); // an eager wiggle when it is needed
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
