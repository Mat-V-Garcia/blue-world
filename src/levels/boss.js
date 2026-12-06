import * as THREE from 'three';
import { toon, loadTexture, tiled } from '../materials.js';
import { setGround, buildSky, rng, wobble, shapedRock } from '../world.js';
import { fbm, muted, paint, weather, rockChunk, saguaro, sagebrush, grassTuft } from './desertProps.js';

// Boss level — the giant tarantula's arena: a round, nearly flat patch of the same desert
// as Level 1, walled in by tall rock, with a few boulders to hide behind.

export const ARENA_R = 40;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Gentle ripples only (lunges and dodges need fair footing); the sand banks up under the wall.
export function terrainHeight(x, z) {
  const ripples = 0.12 * Math.sin(x * 0.21) * Math.cos(z * 0.17) + 0.08 * Math.sin((x + z) * 0.33);
  return ripples + smooth(38, 60, Math.hypot(x, z)) * 10;
}

// Low cover: blocks webs and stops a lunge. h is the height of the top above the sand.
export const BOULDERS = [
  { x: 14, z: -8, r: 2.2, h: 2.3 }, { x: -16, z: -6, r: 2.4, h: 2.5 }, { x: -12, z: 16, r: 2.0, h: 2.1 },
  { x: 10, z: 20, r: 2.3, h: 2.4 }, { x: 24, z: 6, r: 1.9, h: 2.0 },
];

// The ten golden pebbles. Only when the last one is picked up does the tarantula come out.
// up: how far above the sand it sits (the ones on boulders match the boulder heights).
export const PEBBLES = [
  { x: 0, z: -22, up: 0, hint: 'An easy one!' },
  { x: 14, z: -8, up: 2.3, hint: 'On a boulder' },
  { x: -16, z: -6, up: 2.5, hint: 'Tallest boulder' },
  { x: -28, z: -18, up: 0, hint: 'By the wall' },
  { x: -30, z: 10, up: 0, hint: 'Out west' },
  { x: -12, z: 16, up: 2.1, hint: 'Boulder hop' },
  { x: 10, z: 20, up: 2.4, hint: 'Up top' },
  { x: 0, z: 32, up: 0, hint: 'The far side' },
  { x: 30, z: -14, up: 0, hint: 'Near the cactus' },
  { x: 24, z: 6, up: 2.0, hint: 'Smallest boulder' },
];

function buildTerrain(sandTex) {
  const size = 200, seg = 120;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  // Tinted patch by patch like Level 1's floor: pale blown sand, ruddier gravel flats,
  // bare rock where the ground banks up under the wall.
  const pale = new THREE.Color().setRGB(1.0, 0.9, 0.74), ruddy = new THREE.Color().setRGB(0.86, 0.68, 0.52);
  const bare = new THREE.Color().setRGB(0.78, 0.55, 0.43);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), r = Math.hypot(x, z);
    pos.setY(i, terrainHeight(x, z));
    const patch = gravelFlats(x, z), mottle = fbm(x * 0.3, z * 0.3, 3);
    c.copy(pale).lerp(ruddy, smooth(0.42, 0.68, patch));
    c.lerp(bare, 0.8 * smooth(37, 46, r + 6 * (patch - 0.5)));
    c.multiplyScalar(0.88 + 0.22 * mottle);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, muted(toon(sandTex ? 0xffffff : 0xf2c48d, { vertexColors: true, map: tiled(sandTex, 48, 48) }), 0.3));
  mesh.receiveShadow = true;
  return mesh;
}
// Where the big ruddy gravel flats are (0..1); the gravel litter follows them too.
const gravelFlats = (x, z) => fbm(x * 0.05 + 40, z * 0.05 + 11);

export async function build(scene) {
  setGround({ height: terrainHeight, radius: ARENA_R });
  const [sandTex, rockTex, skyTex] = await Promise.all([
    loadTexture('sand.jpg'), loadTexture('rock.jpg'), loadTexture('sky.jpg'),
  ]);
  const sky = {};
  const horizonColor = await buildSky(scene, skyTex, sky);
  scene.add(buildTerrain(sandTex));

  const colliders = [], solids = [];
  // Sandstone as in Level 1: the painted bands, toned down, under each rock's weathering.
  const rockMat = (rx = 1, ry = 1) => muted(toon(rockTex ? 0xffffff : 0xc8653a, { map: tiled(rockTex, rx, ry), vertexColors: true }), 0.3, 0xb5714f, 0.4);
  const add = (m) => { m.castShadow = true; m.receiveShadow = true; scene.add(m); return m; };
  const rand = rng(41);
  const detail = rng(141); // looks only: the layout keeps using `rand`, so nothing moves

  // The wall: a ring of tall mesas shoulder to shoulder just outside the arena. Each is
  // built from the same radius function its collider uses.
  const N = 18, RING = 49;
  const wall = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + 0.1;
    const x = Math.sin(a) * RING, z = Math.cos(a) * RING;
    const r = 9.2 + rand() * 1.6, h = 6 + rand() * 4; // low enough to leave plenty of sky for the storm
    const base = terrainHeight(x, z) - 2, H = h + 2, top = base + H;
    const wob = wobble(i * 1.9, 0.06);
    // Cliffs step back in ledges as they rise, with gullies down the face. Only ever
    // narrower than the old straight-sided wall. y is the height above the arena floor.
    const ledges = (t) => 0.035 * smooth(0.3, 0.35, t) + 0.035 * smooth(0.56, 0.61, t) + 0.03 * smooth(0.8, 0.84, t) + 0.03 * t;
    const rAt = (y, ang) => r * wob(ang) * (1 - ledges(Math.min(1, Math.max(0, y / top))))
      * (0.985 + 0.01 * Math.sin(17 * ang + i * 3) + 0.005 * Math.sin(31 * ang + i));
    // the rock goes down into the sand (it used to stop short of the arena floor)
    const rings = [-1.5, 0, 0.1, 0.2, 0.3, 0.325, 0.35, 0.46, 0.56, 0.585, 0.61, 0.71, 0.8, 0.82, 0.84, 0.92, 1].map((t) => (t * top + 1.5) / (top + 1.5));
    const mesh = add(new THREE.Mesh(weather(shapedRock(rAt, -1.5, top, rings, 72, true), top, i * 5), rockMat(4, 2)));
    mesh.position.set(x, 0, z);
    solids.push(mesh);
    colliders.push({ type: 'circle', x, z, r: r * 1.06, rAt, bottom: -100, top, climbable: false });
    wall.push({ x, z, r });
  }

  // Boulders (same rounded shape as Level 1's)
  for (const [i, b] of BOULDERS.entries()) {
    const base = terrainHeight(b.x, b.z) - 0.3, H = b.h + 0.3;
    const wob = wobble(20 + i * 2.3, 0.08);
    const prof = (t) => (t < 0.35 ? 1 : Math.sqrt(Math.max(0, 1 - ((t - 0.35) / 0.75) ** 2)));
    // lumps that twist a little as they go up, so no two sides look alike
    const rAt = (y, a) => b.r * prof(Math.min(1, Math.max(0, y / H))) * wob(a)
      * (0.94 + 0.04 * Math.sin(3 * a + y * 1.1 + i) + 0.02 * Math.sin(7 * a - y * 2 + i * 2));
    const mesh = add(new THREE.Mesh(weather(shapedRock(rAt, 0, H, [0, 0.1, 0.2, 0.28, 0.35, 0.43, 0.5, 0.56, 0.62, 0.68, 0.74, 0.79, 0.84, 0.88, 0.92, 0.96, 1], 44, true), H * 1.5, 20 + i * 3), rockMat(2, 1)));
    mesh.position.set(b.x, base, b.z);
    solids.push(mesh);
    colliders.push({ type: 'circle', x: b.x, z: b.z, r: b.r * 1.1, rAt: (y, a) => rAt(y - base, a), bottom: -100, top: base + H, climbable: true });
  }

  // A few saguaros and sagebrush right at the foot of the wall, for looks
  const plantMat = toon(0xffffff, { vertexColors: true });
  const sageGeo = [1, 2].map((k) => sagebrush(k * 11));
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.5 + rand() * 0.3, d = 38.6 + rand() * 0.8;
    const x = Math.sin(a) * d, z = Math.cos(a) * d, y = terrainHeight(x, z);
    if (i % 3 === 2) {
      const bush = add(new THREE.Mesh(sageGeo[Math.floor(detail() * 2)], plantMat));
      bush.position.set(x, y, z); bush.rotation.y = detail() * Math.PI * 2;
      bush.scale.setScalar(0.87); // keeps it inside its old circle
      solids.push(bush);
      colliders.push({ type: 'circle', x, z, r: 0.65, bottom: -100, top: y + 0.95, climbable: false });
      continue;
    }
    const h = 3 + rand() * 2.5;
    const arms = [], n = 1 + Math.floor(detail() * 2);
    for (let k = 0; k < n; k++) arms.push({ side: k === 0 ? 1 : -1, y: h * (0.4 + detail() * 0.2), up: 1.0 + detail() * 1.0 });
    const trunk = add(new THREE.Mesh(saguaro(h, arms, 1 + Math.floor(detail() * 1e6)), plantMat));
    trunk.position.set(x, y, z);
    trunk.rotation.y = a + (detail() - 0.5) * 0.5; // arms reach along the wall, not into it
    solids.push(trunk);
    colliders.push({ type: 'circle', x, z, r: 0.5, bottom: -100, top: y + h, climbable: false });
  }

  // ---------- Ground litter (looks only: nothing here can be bumped into) ----------
  // Gravel, rock fallen from the wall and off the boulders, clumps of dry grass. Each
  // kind is drawn as one batch of copies.
  {
    const inRock = (x, z) => wall.some((w) => Math.hypot(w.x - x, w.z - z) < w.r * 0.97)
      || BOULDERS.some((b) => Math.hypot(b.x - x, b.z - z) < b.r);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
    const batch = (geo, mat, spots) => {
      const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
      for (const [i, p] of spots.entries()) {
        q.setFromEuler(e.set(p.tilt ?? 0, detail() * Math.PI * 2, 0));
        m.compose(v.set(p.x, terrainHeight(p.x, p.z) + (p.lift ?? 0), p.z), q, sc.set(p.s, p.s * (p.flat ?? 1), p.s));
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, col.setRGB(p.c[0], p.c[1], p.c[2]).multiplyScalar(0.85 + detail() * 0.3));
      }
      mesh.receiveShadow = true;
      scene.add(mesh);
    };
    const gravelTints = [[0.5, 0.37, 0.29], [0.4, 0.28, 0.22], [0.5, 0.44, 0.38], [0.33, 0.29, 0.27]];
    const stones = [];
    // gravel everywhere, thicker on the ruddy flats
    for (let tries = 0; stones.length < 600 && tries < 4000; tries++) {
      const a = detail() * Math.PI * 2, d = 2 + Math.sqrt(detail()) * 40, x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (inRock(x, z) || gravelFlats(x, z) < 0.3 + detail() * 0.35) continue;
      stones.push({ x, z, s: 0.04 + detail() ** 2 * 0.14, flat: 0.6, c: gravelTints[Math.floor(detail() * 4)] });
    }
    // rock fallen from the cliffs, lying along the foot of the wall
    for (const w of wall) for (let i = 0; i < 45; i++) {
      const a = Math.atan2(-w.z, -w.x) + (detail() - 0.5) * 2.2, d = w.r * (0.98 + detail() ** 2 * 0.35);
      const x = w.x + Math.cos(a) * d, z = w.z + Math.sin(a) * d;
      if (inRock(x, z)) continue;
      stones.push({ x, z, s: 0.08 + detail() ** 2 * 0.2, flat: 0.75, lift: 0.02, tilt: detail(), c: gravelTints[Math.floor(detail() * 2)] });
    }
    // and a few chips round each boulder
    for (const b of BOULDERS) for (let i = 0; i < 14; i++) {
      const a = detail() * Math.PI * 2, d = b.r * (1.02 + detail() ** 2 * 0.5);
      stones.push({ x: b.x + Math.cos(a) * d, z: b.z + Math.sin(a) * d, s: 0.06 + detail() ** 2 * 0.14, flat: 0.75, lift: 0.01, tilt: detail(), c: gravelTints[Math.floor(detail() * 2)] });
    }
    batch(paint(rockChunk(41, 1), new THREE.Color(1, 1, 1)), toon(0xffffff), stones);

    // dry grass grows in drifts, thickest out by the wall
    const tufts = [];
    for (let tries = 0; tufts.length < 260 && tries < 4000; tries++) {
      const a = detail() * Math.PI * 2, d = 4 + Math.sqrt(detail()) * 36, x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (inRock(x, z) || fbm(x * 0.06 + 5, z * 0.06 + 70) < 0.5 - 0.12 * smooth(20, 38, d) + detail() * 0.2) continue;
      tufts.push({ x, z, s: 0.7 + detail() * 0.9, lift: -0.02, c: [1, 0.97, 0.9] });
    }
    batch(grassTuft(8), toon(0xffffff, { vertexColors: true, side: THREE.DoubleSide }), tufts);
  }

  return {
    colliders,
    solids,
    horizonColor,
    sky,                                     // handles the storm recolours
    // collecting all ten wakes the boss; the level is won by beating it
    pebbleSpots: PEBBLES.map((p) => ({ x: p.x, z: p.z, y: terrainHeight(p.x, p.z) + p.up + 0.6, hint: p.hint })),
    spawn: { x: 0, z: -32, yaw: 0 },
    enemies: { kind: 'tarantula', count: 0 }, // no small ones (a level that says nothing gets six)
    boss: { // under the sand until the tenth pebble
      x: 0, z: 0, health: 10, scale: 5, hidden: true,
      text: {
        name: 'Giant Tarantula',
        wake: 'The ground is shaking…',
        stuck: 'Its fangs are stuck! Jump on its back!',
        wait: 'Wait until its fangs are stuck!',
        winTitle: 'You beat the Giant Tarantula!',
        winMsg: 'The desert is safe again.',
      },
    },
    update() {},
  };
}
