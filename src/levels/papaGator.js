import * as THREE from 'three';
import { toon, loadTexture } from '../materials.js';
import { setGround, buildSky, rng, wobble, shapedRock } from '../world.js';
import { greyed, buildTerrain } from './blueHills.js';
import { fbm, rockChunk } from './desertProps.js';
import { groundKind, bladeTuft, wildflower, blueTree, TREE_H, facets, lichenStone, burrow, upright } from './blueProps.js';

// The final boss — Papa Gator, the baby alligator lizards' dad. The fight happens in the
// Hollow: a round, flat, blue-grass dip in the blue hills with a ring of tall standing
// stones. He is asleep in the middle from the start; the tenth pebble wakes him. His
// babies live in five burrows at the edge and come out when he calls. His rules are in
// ../papaGator.js, the babies' in ../enemies.js (the `waves` option).

// ---------- Terrain ----------
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const HOLLOW_R = 34;  // the flat floor where everything happens
export const RADIUS = 38;    // how far the lizard can go

export function terrainHeight(x, z) {
  const d = Math.hypot(x, z), a = Math.atan2(z, x);
  const ripples = 0.12 * Math.sin(x * 0.2) * Math.cos(z * 0.17);
  // the hills round the hollow: a lumpy blue rim, higher in some places than others
  const rim = smooth(HOLLOW_R + 1, 75, d) * (15 + 5 * Math.sin(a * 5) + 3 * Math.sin(a * 3 + 1));
  return ripples * smooth(4, 12, d) + rim;
}

// ---------- Where things are (plain data, so the tests can check it) ----------
// Eight tall standing stones in a ring: climbable, and too tall for anyone to reach the top.
export const STONES = Array.from({ length: 8 }, (_, i) => {
  const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
  return { x: Math.cos(a) * 24, z: Math.sin(a) * 24, r: 1.05, h: 4.4 + (i % 3) * 0.5 };
});
// The babies' burrows, out past the stones.
export const BURROWS = [[21.9, 21.9], [-21.9, 21.9], [-21.9, -21.9], [21.9, -21.9], [0, 31]];
// Two babies live in each burrow: ten in all, and he calls every one of them every round.
export const BABY_HOMES = BURROWS.flatMap(([x, z]) => {
  const d = Math.hypot(x, z), sx = -z / d, sz = x / d; // side by side in the doorway
  return [[x + sx * 0.8, z + sz * 0.8], [x - sx * 0.8, z - sz * 0.8]];
});
// The lizard starts at the south edge, looking at the sleeping giant in the middle.
export const SPAWN = { x: 0, z: -29, yaw: 0 };
export const PAPA_START = { x: 0, z: 0 };

export const PEBBLES = [
  { x: 0, z: -21, hint: 'An easy one!' },
  { x: 10, z: -13, hint: 'On the blue grass' },
  { x: 17, z: -3, hint: 'Tiptoe past him…' },
  { x: 14, z: 10, hint: 'Shh! He is snoring' },
  { x: 5, z: 18, hint: 'Behind the sleeping giant' },
  { x: -6, z: 16, hint: 'Do not wake him yet' },
  { x: -15, z: 8, hint: 'Near a burrow' },
  { x: -18, z: -4, hint: 'By the standing stones' },
  { x: -9, z: -12, hint: 'Nearly all of them' },
  { x: 0, z: -9, hint: 'Right under his nose!' },
];

// His babies: the same baby alligator lizards as on the blue hills (a little slower than
// there, since they come in groups), but they wait in their burrows until he calls.
export const BABIES = {
  kind: 'gator', count: 10, waves: true, homes: BABY_HOMES,
  chaseSpeed: 3.4, wanderSpeed: 1.2, notice: 200, giveUp: 200, // once out they follow the lizard anywhere in the hollow
  radius: 0.5, height: 0.4, defeatable: true, scareable: true,
};

export const BOSS = {
  kind: 'papa', ...PAPA_START, yaw: Math.PI, // asleep facing the lizard's way in
  health: 20,            // twice the other bosses' ten
  scale: 11,             // nose to tail tip, in lizard-world units (the lizard is 1.6)
  lightning: false,      // no storm: the sky only warms as the rounds go by, and clears at the end
  party: true,           // beaten = push-ups all round, then the ending
  text: {
    name: 'Papa Gator',
    wake: 'Uh oh. The sleeping giant is stirring…',
    call: 'He is calling his babies!',
    sweep: 'Tail sweep! Jump over it!',
    grabbed: 'He has got you! Bite to get free!',
    freed: 'He let go! Run!',
    stuck: 'His babies have gone home! Jump on his back!',
    wait: 'Send his babies home first!',
    winTitle: 'The End',
    winMsg: 'Papa Gator does a push-up back: that is lizard for "well played". The pebbles are home, the babies are safe, and you made a very big friend. Blue World is blue again. Thank you for playing!',
  },
};

export async function build(scene) {
  setGround({ height: terrainHeight, radius: RADIUS });
  const [grassTex, rockTex] = await Promise.all([loadTexture('grass.jpg'), loadTexture('rock.jpg')]);
  const sky = {};
  const horizonColor = await buildSky(scene, null, sky); // plain blue dome: the far hills are the horizon
  scene.add(buildTerrain(greyed(grassTex, 44, 0.4), terrainHeight));

  const colliders = [], solids = [];
  const rockGrey = greyed(rockTex, 1, 0.35); // soft: the picture's sandstone bands would look like stripes
  const rockMat = (color, map = rockGrey) => toon(color, { map, vertexColors: true });
  const rand = rng(14);
  const detail = rng(114); // looks only: the layout below keeps using `rand`, so nothing moves

  // The standing stones: tall split stones, a little narrower at the top, flat enough to
  // stand on, rain-grooved and lichen-spotted. Split faces and grooves only take stone
  // away, so none is wider than it was.
  const stoneMat = rockMat(0x6280c4, upright(rockGrey));
  for (const [i, s] of STONES.entries()) {
    const base = terrainHeight(s.x, s.z) - 0.5, H = s.h + 0.5;
    const wob = wobble(50 + i * 1.7, 0.1), cut = facets(150 + i, 5, 0.07); // shallow: Papa Gator slides round these
    const rAt = (y, a) => {
      const t = Math.min(1, Math.max(0, y / H));
      return s.r * (1 - 0.25 * t) * wob(a) * cut(a) * (1 - 0.1 * smooth(0.9, 1, t)) * (0.97 + 0.03 * Math.sin(11 * a + i * 2));
    };
    const n = Math.round(H * 3), rings = Array.from({ length: n }, (_, k) => k / (n - 1));
    const mesh = new THREE.Mesh(lichenStone(shapedRock(rAt, 0, H, rings, 40, true), H, 60 + i * 3), stoneMat);
    mesh.position.set(s.x, base, s.z);
    mesh.castShadow = true; mesh.receiveShadow = true;
    scene.add(mesh); solids.push(mesh);
    colliders.push({ type: 'circle', x: s.x, z: s.z, r: s.r * 1.1, rAt: (y, a) => rAt(y - base, a), bottom: -100, top: base + H, climbable: true });
  }

  // The burrows, only for looks (the babies pop out here): dug into the earth, a bank of
  // turf behind the dark mouth and the dug-out soil thrown in a fan in front of it
  const earthMat = toon(0xffffff, { vertexColors: true }), mouthMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const burrowGeo = [1, 2, 3].map((k) => burrow(k * 19));
  for (const [i, [x, z]] of BURROWS.entries()) {
    const g = new THREE.Group();
    g.position.set(x, terrainHeight(x, z), z);
    g.rotation.y = Math.atan2(-x, -z); // the doorway faces the middle of the hollow
    const { earth, mouth } = burrowGeo[i % burrowGeo.length];
    const bank = new THREE.Mesh(earth, earthMat);
    bank.castShadow = bank.receiveShadow = true;
    g.add(bank, new THREE.Mesh(mouth, mouthMat));
    scene.add(g);
  }

  // Blue-leaved trees up on the rim, out of reach: only for looks
  const plantMat = toon(0xffffff, { vertexColors: true });
  const treeGeo = [1, 2, 3, 4].map((k) => blueTree(k * 29));
  for (let i = 0; i < 26; i++) {
    const a = rand() * Math.PI * 2, d = 43 + rand() * 22, h = 5 + rand() * 4;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    const tree = new THREE.Mesh(treeGeo[i % treeGeo.length], plantMat);
    tree.position.set(x, terrainHeight(x, z) - 0.2, z);
    tree.rotation.y = detail() * Math.PI * 2;
    tree.scale.setScalar(h / TREE_H);
    for (let k = 0; k < 6; k++) rand(); // (the old three-ball crown drew 6 numbers here; keeps the clouds in their places)
    scene.add(tree);
  }
  // (the old dotted flowers drew 880 numbers here; keeps the clouds below in their places)
  for (let k = 0; k < 880; k++) rand();

  // ---------- The meadow (looks only: nothing here can be bumped into) ----------
  // Blue grass tufts all over the hollow floor and up the banks, wildflowers in drifts,
  // loose stones round the foot of each standing stone. Kept off the burrows' spoil, and
  // the long grass is kept back from where Papa Gator lies.
  {
    const free = (x, z) => STONES.every((s) => Math.hypot(s.x - x, s.z - z) > s.r * 1.05)
      && BURROWS.every(([bx, bz]) => Math.hypot(bx - x, bz - z) > 2.6);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
    const batch = (geo, mat, spots) => {
      if (!spots.length) return;
      const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
      for (const [i, p] of spots.entries()) {
        q.setFromEuler(e.set(p.tilt ?? 0, detail() * Math.PI * 2, 0));
        m.compose(v.set(p.x, terrainHeight(p.x, p.z) + (p.lift ?? -0.02), p.z), q, sc.set(p.s, p.s * (p.flat ?? 1), p.s));
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, col.setRGB(p.c[0], p.c[1], p.c[2]));
      }
      mesh.receiveShadow = true;
      scene.add(mesh);
    };
    const spot = (d0, d1) => { const a = detail() * Math.PI * 2, d = d0 + Math.sqrt(detail()) * (d1 - d0); return [Math.cos(a) * d, Math.sin(a) * d]; };
    const grassMat = toon(0xffffff, { vertexColors: true, side: THREE.DoubleSide });
    const short = [], tall = [];
    for (let tries = 0; short.length + tall.length < 3000 && tries < 15000; tries++) {
      const [x, z] = spot(1, 52);
      if (!free(x, z)) continue;
      const g = groundKind(terrainHeight, x, z);
      if (g.bare > 0.5 && detail() < 0.8) continue;
      const k = 0.92 + detail() * 0.16, c = [k, k, k];
      // long grass in the lush patches and along the foot of the banks
      const d = Math.hypot(x, z);
      if (d > 10 && (g.lush > 0.3 || d > 30) && detail() < 0.4 && tall.length < 600) tall.push({ x, z, s: 0.9 + detail() * 0.6, c });
      else short.push({ x, z, s: 0.8 + detail() * 0.7, c });
    }
    batch(bladeTuft(5, { blades: 8, tall: 0.4, simple: true }), grassMat, short);
    batch(bladeTuft(9, { blades: 11, tall: 0.75 }), grassMat, tall);
    for (const [n, kind, count] of [[0, 'daisy', 260], [1, 'buttercup', 200], [2, 'clover', 180], [3, 'violet', 120]]) {
      const spots = [];
      for (let tries = 0; spots.length < count && tries < count * 12; tries++) {
        const [x, z] = spot(2, 46);
        if (!free(x, z) || fbm(x * 0.06 + n * 31, z * 0.06 + n * 17, 3) < 0.5 + detail() * 0.12) continue;
        const k = 0.9 + detail() * 0.15;
        spots.push({ x, z, s: 1 + detail() * 0.8, c: [k, k, k] });
      }
      batch(wildflower(kind, 3 + n), grassMat, spots);
    }
    const stones = [];
    for (const s of STONES) for (let i = 0; i < 24; i++) {
      const a = detail() * Math.PI * 2, d = s.r * (1.0 + detail() ** 2 * 0.8);
      stones.push({ x: s.x + Math.cos(a) * d, z: s.z + Math.sin(a) * d, s: 0.06 + detail() ** 2 * 0.16, flat: 0.7, lift: 0, tilt: detail(), c: [0.75, 0.8, 0.92] });
    }
    batch(lichenStone(rockChunk(41, 1).translate(0, 1, 0), 2, 41).translate(0, -1, 0), rockMat(0x6c86c4), stones);
  }

  // Slow white clouds
  const clouds = [];
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
  for (let i = 0; i < 8; i++) {
    const g = new THREE.Group();
    for (let k = 0; k < 5; k++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(7 + rand() * 6, 10, 8), cloudMat);
      puff.position.set((k - 2) * 8 + rand() * 4, rand() * 3, (rand() - 0.5) * 8);
      puff.scale.y = 0.55;
      g.add(puff);
    }
    g.position.set((rand() - 0.5) * 480, 70 + rand() * 40, (rand() - 0.5) * 480);
    g.userData.speed = 1 + rand() * 1.5;
    scene.add(g);
    clouds.push(g);
  }

  return {
    colliders,
    solids,
    horizonColor,
    sky, // the storm code warms it as the rounds go by
    spawn: SPAWN,
    pebbleSpots: PEBBLES.map((p) => ({ x: p.x, z: p.z, y: terrainHeight(p.x, p.z) + 0.6, hint: p.hint })),
    enemies: BABIES,
    boss: BOSS,
    update(dt) {
      for (const c of clouds) {
        c.position.x += c.userData.speed * dt;
        if (c.position.x > 260) c.position.x = -260;
      }
    },
  };
}
