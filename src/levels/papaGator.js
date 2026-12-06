import * as THREE from 'three';
import { toon, loadTexture } from '../materials.js';
import { setGround, buildSky, rng, wobble, shapedRock } from '../world.js';
import { greyed, buildTerrain } from './blueHills.js';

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
  health: 10,            // ten landings, like every boss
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
  const rockGrey = greyed(rockTex, 1);
  const rand = rng(14);

  // The standing stones: tall, a little narrower at the top, flat enough to stand on
  for (const [i, s] of STONES.entries()) {
    const base = terrainHeight(s.x, s.z) - 0.5, H = s.h + 0.5;
    const wob = wobble(50 + i * 1.7, 0.1);
    const rAt = (y, a) => s.r * (1 - 0.25 * Math.min(1, Math.max(0, y / H))) * wob(a);
    const mesh = new THREE.Mesh(shapedRock(rAt, 0, H, [0, 0.3, 0.6, 0.85, 1], 14, true), toon(0xa9bde6, { map: rockGrey }));
    mesh.position.set(s.x, base, s.z);
    mesh.castShadow = true; mesh.receiveShadow = true;
    scene.add(mesh); solids.push(mesh);
    colliders.push({ type: 'circle', x: s.x, z: s.z, r: s.r * 1.1, rAt: (y, a) => rAt(y - base, a), bottom: -100, top: base + H, climbable: true });
  }

  // The burrows: a dark doorway under a little stone arch, only for looks (the babies pop out here)
  const holeMat = new THREE.MeshBasicMaterial({ color: 0x0c1a33 }), archMat = toon(0x8fa8d6, { map: rockGrey });
  for (const [x, z] of BURROWS) {
    const g = new THREE.Group();
    g.position.set(x, terrainHeight(x, z), z);
    g.rotation.y = Math.atan2(-x, -z); // the doorway faces the middle of the hollow
    const hole = new THREE.Mesh(new THREE.CircleGeometry(1.1, 18).rotateX(-Math.PI / 2), holeMat);
    hole.position.y = 0.04; hole.scale.z = 0.8;
    const arch = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.32, 8, 14, Math.PI), archMat);
    arch.position.z = -0.75; arch.scale.y = 0.75; arch.castShadow = true;
    g.add(hole, arch);
    scene.add(g);
  }

  // Blue-leaved trees up on the rim, out of reach: only for looks
  const trunkMat = toon(0xe9e2d6), leafMats = [toon(0x2f6fd0), toon(0x3d86e0), toon(0x5aa2ee)];
  for (let i = 0; i < 26; i++) {
    const a = rand() * Math.PI * 2, d = 43 + rand() * 22, h = 5 + rand() * 4;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    const g = new THREE.Group();
    g.position.set(x, terrainHeight(x, z) - 0.2, z);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, h * 0.55, 8), trunkMat);
    trunk.position.y = h * 0.275;
    g.add(trunk);
    for (let k = 0; k < 3; k++) {
      const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(h * (0.3 - k * 0.05), 1), leafMats[(k + i) % 3]);
      leaf.position.set((rand() - 0.5) * 0.5, h * (0.55 + k * 0.17), (rand() - 0.5) * 0.5);
      leaf.scale.y = 0.85;
      g.add(leaf);
    }
    scene.add(g);
  }

  // Little flowers, only for looks
  const flowers = (color, count) => {
    const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.06, 0), toon(color), count);
    const m = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2, d = 4 + rand() * 40;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      m.makeTranslation(x, terrainHeight(x, z) + 0.05, z);
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
    scene.add(mesh);
  };
  flowers(0xffffff, 260);
  flowers(0xffe27a, 180);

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
