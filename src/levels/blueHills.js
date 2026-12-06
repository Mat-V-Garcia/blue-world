import * as THREE from 'three';
import { toon, loadTexture } from '../materials.js';
import { setGround, buildSky, rng, wobble, shapedRock, contains } from '../world.js';

// Level 7 — Blue World: the rolling blue grass hills the game is named for. The last
// pebble level, in its right colours again, with baby alligator lizards roaming about.

// ---------- Terrain ----------
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const RADIUS = 92;

// The named hills: round humps, each `h` tall and about `r` wide. Steeper and far taller
// than the desert's dunes, so getting to a hilltop is a proper climb.
export const HILLS = [
  { x: -38, z: -30, h: 13, r: 20 }, // the tallest
  { x: 40, z: -28, h: 10, r: 18 },
  { x: 30, z: 40, h: 9, r: 17 },    // the stone ring stands on this one
  { x: -36, z: 38, h: 11, r: 19 },
  { x: 62, z: 8, h: 7, r: 13 },
  { x: -66, z: 2, h: 6, r: 12 },
  { x: 0, z: -62, h: 7, r: 14 },
  { x: -2, z: 66, h: 6, r: 13 },
];

export function terrainHeight(x, z) {
  const d = Math.hypot(x, z);
  let hills = 0;
  for (const k of HILLS) hills += k.h * Math.exp(-(((x - k.x) ** 2 + (z - k.z) ** 2) / (k.r * k.r)));
  const ripples = 0.5 * Math.sin(x * 0.09) * Math.cos(z * 0.075) + 0.3 * Math.sin((x - z) * 0.15);
  const calm = smooth(0, 12, d);         // flat-ish where the lizard starts
  const rim = smooth(80, 115, d) * 20;   // far blue hills close the edge of the world
  return (hills + ripples) * calm + rim;
}

// ---------- Where things are (plain data, so the tests can check it) ----------
// Boulders to climb. `on: 'hill'` ones sit on a hilltop.
export const BOULDERS = [
  { x: 16, z: -13, r: 2.2, h: 2.6 }, { x: 40, z: -28, r: 2.6, h: 3.2 }, { x: 62, z: 8, r: 2.4, h: 3 },
  { x: -16, z: 10, r: 1.8, h: 2.2 }, { x: -52, z: -52, r: 3, h: 3.6 }, { x: 14, z: 58, r: 2.2, h: 2.6 },
  { x: -20, z: -52, r: 2, h: 2.4 }, { x: 58, z: -46, r: 2.6, h: 3 },
];
// The stone ring on the third hill: seven standing stones, one of them tall.
export const RING = { x: 30, z: 40, r: 6.5, stones: 7, tall: 2 }; // `tall`: which stone
export const ringStone = (i) => {
  const a = (i / RING.stones) * Math.PI * 2 + 0.3;
  return { x: RING.x + Math.cos(a) * RING.r, z: RING.z + Math.sin(a) * RING.r, h: i === RING.tall ? 6.5 : 2.6 + (i % 3) * 0.45, r: i === RING.tall ? 1.15 : 0.9 };
};
// A little wood in the dip between two hills, with a pebble in the middle of it.
export const GROVE = { x: -4, z: 36 };

// The ten pebbles. `on`: 'ground' sits on the grass, 'top' on whatever stands there.
const TALL = ringStone(RING.tall);
export const SPOTS = [
  { x: 5, z: -5, on: 'ground', hint: 'An easy one!' },
  { x: 16, z: -13, on: 'top', hint: 'On a boulder' },
  { x: -38, z: -30, on: 'ground', hint: 'Top of the tallest hill!' },
  { x: 40, z: -28, on: 'top', hint: 'The boulder on the east hill' },
  { x: RING.x, z: RING.z, on: 'ground', hint: 'Inside the stone ring' },
  { x: TALL.x, z: TALL.z, on: 'top', hint: 'Top of the tall stone!' },
  { x: -36, z: 38, on: 'ground', hint: 'A windy hilltop' },
  { x: -57, z: -12, on: 'ground', hint: 'Down in the hollow' },
  { x: GROVE.x, z: GROVE.z, on: 'ground', hint: 'Hidden among the trees' },
  { x: 62, z: 8, on: 'top', hint: 'Boulder far out east' },
];

// Baby alligator lizards: they chase and nip, but both tricks work on them. Jump on one or
// bite it and it is gone in a puff for a while; push-ups scare them home. Slower than the
// lizard's walk (5.5), like every enemy that can be beaten.
export const GATORS = {
  kind: 'gator', count: 7, chaseSpeed: 3.6, wanderSpeed: 1.2, notice: 8,
  radius: 0.5, height: 0.4, defeatable: true, scareable: true,
  homes: [[22, -2], [-18, 22], [-28, -8], [20, 22], [50, -8], [-52, 20], [-12, -40], [52, 30], [-22, 58], [26, -50]],
};

// ---------- Building it ----------
// A grey, evenly bright copy of a picture, so the level can paint it any blue it likes.
export function greyed(tex, repeat, soft = 1) {
  if (!tex?.image) return null;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 512;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(tex.image, 0, 0, 512, 512);
  const img = ctx.getImageData(0, 0, 512, 512), d = img.data;
  // brightness of every dot, then the average of each row and each column: evening those
  // out removes the picture's light and dark bands, which would show as stripes when tiled
  const N = 512, lum = new Float32Array(N * N), row = new Float32Array(N), col = new Float32Array(N);
  let sum = 0;
  for (let i = 0; i < N * N; i++) {
    lum[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
    sum += lum[i]; row[(i / N) | 0] += lum[i] / N; col[i % N] += lum[i] / N;
  }
  const mean = sum / (N * N);
  for (let i = 0; i < N * N; i++) {
    const even = lum[i] * mean * mean / (row[(i / N) | 0] * col[i % N] || 1);
    // light grey on average (215), with the contrast turned down by `soft`
    const v = Math.max(0, Math.min(255, 215 + (even - mean) * (215 / mean) * soft));
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  return t;
}

const DEEP = 0x2a5fc0, MID = 0x4f8fe0, PALE = 0x9fd0ff; // valley, slope, hilltop

export function buildTerrain(grass, height = terrainHeight) {
  const size = 260, seg = 220;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const deep = new THREE.Color(DEEP), mid = new THREE.Color(MID), pale = new THREE.Color(PALE), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = height(x, z);
    pos.setY(i, y);
    // deep blue in the dips, brighter up the slopes, pale and airy on the tops
    const t = Math.min(1, Math.max(0, (y + 0.8) / 11));
    if (t < 0.45) c.copy(deep).lerp(mid, t / 0.45); else c.copy(mid).lerp(pale, (t - 0.45) / 0.55);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, toon(0xffffff, { vertexColors: true, map: grass }));
  mesh.receiveShadow = true;
  return mesh;
}

export async function build(scene) {
  setGround({ height: terrainHeight, radius: RADIUS });
  const [grassTex, rockTex] = await Promise.all([loadTexture('grass.jpg'), loadTexture('rock.jpg')]);
  const horizonColor = await buildSky(scene, null); // plain blue dome: the far hills are the horizon
  scene.add(buildTerrain(greyed(grassTex, 44, 0.4)));

  const colliders = [];
  const solids = []; // meshes the camera must not pass through
  const rockGrey = greyed(rockTex, 1);
  const rockMat = (color = 0x8fa8d6) => toon(color, { map: rockGrey });
  const add = (m) => { m.castShadow = true; m.receiveShadow = true; scene.add(m); return m; };
  const rand = rng(13);

  // Boulders: built from the same radius function their collider uses (see desert.js)
  for (const [i, b] of BOULDERS.entries()) {
    const base = terrainHeight(b.x, b.z) - 0.4;
    const H = b.h + 0.4;
    const wob = wobble(4 + i * 2.3, 0.08);
    const prof = (t) => (t < 0.35 ? 1 : Math.sqrt(Math.max(0, 1 - ((t - 0.35) / 0.75) ** 2)));
    const rAt = (y, a) => b.r * prof(Math.min(1, Math.max(0, y / H))) * wob(a);
    const mesh = add(new THREE.Mesh(shapedRock(rAt, 0, H, [0, 0.2, 0.35, 0.5, 0.62, 0.74, 0.84, 0.92, 1], 28, true), rockMat()));
    mesh.position.set(b.x, base, b.z);
    solids.push(mesh);
    colliders.push({ type: 'circle', x: b.x, z: b.z, r: b.r * 1.1, rAt: (y, a) => rAt(y - base, a), bottom: -100, top: base + H, climbable: true });
  }

  // The stone ring: tall thin stones, a little narrower at the top, flat enough to stand on
  for (let i = 0; i < RING.stones; i++) {
    const s = ringStone(i);
    const base = terrainHeight(s.x, s.z) - 0.5;
    const H = s.h + 0.5;
    const wob = wobble(30 + i * 1.9, 0.1);
    const rAt = (y, a) => s.r * (1 - 0.28 * Math.min(1, Math.max(0, y / H))) * wob(a);
    const mesh = add(new THREE.Mesh(shapedRock(rAt, 0, H, [0, 0.3, 0.6, 0.85, 1], 14, true), rockMat(0xa9bde6)));
    mesh.position.set(s.x, base, s.z);
    solids.push(mesh);
    colliders.push({ type: 'circle', x: s.x, z: s.z, r: s.r * 1.1, rAt: (y, a) => rAt(y - base, a), bottom: -100, top: base + H, climbable: true });
  }

  // ---------- Pebble spots ----------
  const surfaceTop = (x, z) => {
    let top = terrainHeight(x, z);
    for (const c of colliders) if (contains(c, x, z, 0) && c.top > top) top = c.top;
    return top;
  };
  const pebbleSpots = SPOTS.map((s) => ({ x: s.x, z: s.z, hint: s.hint, y: (s.on === 'top' ? surfaceTop(s.x, s.z) : terrainHeight(s.x, s.z)) + 0.6 }));

  // Blue-leaved trees: solid, not climbable. A little wood round one pebble, the rest dotted about.
  const trunkMat = toon(0xe9e2d6), leafMats = [toon(0x2f6fd0), toon(0x3d86e0), toon(0x5aa2ee)];
  const tree = (x, z, h) => {
    const base = terrainHeight(x, z) - 0.2;
    const g = new THREE.Group();
    g.position.set(x, base, z);
    g.rotation.y = rand() * Math.PI * 2;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, h * 0.55, 8), trunkMat);
    trunk.position.y = h * 0.275;
    trunk.castShadow = true;
    g.add(trunk);
    for (let k = 0; k < 3; k++) {
      const r = h * (0.3 - k * 0.05);
      const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), leafMats[(k + Math.floor(rand() * 3)) % 3]);
      leaf.position.set((rand() - 0.5) * 0.5, h * (0.55 + k * 0.17), (rand() - 0.5) * 0.5);
      leaf.scale.y = 0.85;
      leaf.castShadow = true;
      g.add(leaf);
    }
    scene.add(g);
    solids.push(g);
    colliders.push({ type: 'circle', x, z, r: 0.45, bottom: -100, top: base + h, climbable: false });
  };
  const clear = (x, z, r) => Math.hypot(x, z) > 8
    && pebbleSpots.every((pb) => Math.hypot(pb.x - x, pb.z - z) > r + 2.5)
    && colliders.every((c) => Math.hypot(c.x - x, c.z - z) > (c.r ?? Math.max(c.hx, c.hz)) + r + 1.2);
  for (let i = 0; i < 7; i++) { // the wood: a ring of trees round the pebble, with a gap to walk in
    const a = 0.5 + (i / 8) * Math.PI * 2;
    tree(GROVE.x + Math.cos(a) * (4 + (i % 2)), GROVE.z + Math.sin(a) * (4 + (i % 2)), 4.5 + rand() * 2);
  }
  for (let n = 0, tries = 0; n < 24 && tries < 1000; tries++) {
    const a = rand() * Math.PI * 2, d = 12 + rand() * 68;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (!clear(x, z, 1.5) || Math.hypot(x - RING.x, z - RING.z) < RING.r + 3) continue;
    tree(x, z, 4 + rand() * 3);
    n++;
  }

  // Round blue bushes and small rocks: solid things to walk (or jump) around, not climb
  const bushMats = [toon(0x3a78d8), toon(0x6fb0f0)], smallRock = toon(0x9fb2d8);
  for (let decor = 0, tries = 0; decor < 70 && tries < 2000; tries++) {
    const a = rand() * Math.PI * 2, d = 8 + rand() * 76;
    const x = Math.cos(a) * d, z = Math.sin(a) * d, y = terrainHeight(x, z);
    if (Math.hypot(x - RING.x, z - RING.z) < RING.r + 1.5) continue;
    if (rand() < 0.6) {
      const R = 0.75;
      if (!clear(x, z, R)) continue;
      const bush = new THREE.Group();
      const mat = bushMats[decor % 2];
      let top = 0;
      for (let k = 0; k < 4; k++) {
        const r = 0.32 + rand() * 0.25;
        const s = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), mat);
        const ang = rand() * Math.PI * 2, off = rand() * (R - r); // every lump inside the collision circle
        s.position.set(Math.cos(ang) * off, 0.25 + rand() * 0.2, Math.sin(ang) * off);
        s.castShadow = true;
        bush.add(s);
        top = Math.max(top, s.position.y + r);
      }
      bush.position.set(x, y, z);
      scene.add(bush);
      solids.push(bush);
      colliders.push({ type: 'circle', x, z, r: R, bottom: -100, top: y + top, climbable: false });
    } else {
      const r = 0.38 + rand() * 0.3; // taller than a step, so it can't just be walked over
      if (!clear(x, z, r)) continue;
      const s = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), smallRock);
      s.position.set(x, y + 0.05, z);
      s.rotation.set(rand() * 3, rand() * 3, 0);
      s.castShadow = true;
      scene.add(s);
      solids.push(s);
      colliders.push({ type: 'circle', x, z, r: r * 0.95, bottom: -100, top: y + 0.05 + r * 0.9, climbable: false });
    }
    decor++;
  }

  // Little flowers, only for looks: white and yellow dots all over the grass
  const flowers = (color, count) => {
    const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.06, 0), toon(color), count);
    const m = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2, d = 3 + rand() * 82;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      m.makeTranslation(x, terrainHeight(x, z) + 0.05, z);
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
    scene.add(mesh);
  };
  flowers(0xffffff, 450);
  flowers(0xffe27a, 300);

  // Slow white clouds
  const clouds = [];
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
  for (let i = 0; i < 9; i++) {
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
    pebbleSpots,
    enemies: GATORS,
    update(dt) {
      for (const c of clouds) {
        c.position.x += c.userData.speed * dt;
        if (c.position.x > 260) c.position.x = -260;
      }
    },
  };
}
