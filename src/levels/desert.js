import * as THREE from 'three';
import { toon, loadTexture, tiled } from '../materials.js';
import { setGround, buildSky, rng, wobble, shapedRock, footprint, contains } from '../world.js';
import { fbm, muted, paint, weather, wornBlock, rockChunk, saguaro, barrelCactus, pricklyPear, sagebrush, tumbleweed, grassTuft } from './desertProps.js';

// Level 1 — The Desert: dunes, mesas, a dry riverbed, cacti, fences and an old wagon.

// ---------- Terrain ----------
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Dry riverbed runs diagonally across the south of the map.
export function riverZ(x) { return -45 + x * 0.38 + 6 * Math.sin(x * 0.07); }
function riverDepth(x, z) {
  const d = Math.abs(z - riverZ(x));
  return 1.7 * (1 - smooth(2.5, 6, d));
}

export function terrainHeight(x, z) {
  const r = Math.hypot(x, z);
  const dunes = 1.3 * Math.sin(x * 0.07) * Math.cos(z * 0.055)
    + 0.7 * Math.sin((x + z) * 0.13)
    + 0.35 * Math.sin(x * 0.21 - z * 0.17);
  const calm = smooth(0, 14, r); // flat-ish start area
  const rim = smooth(82, 115, r) * 16;
  return dunes * calm + rim - riverDepth(x, z);
}

function buildTerrain(sandTex) {
  const size = 260, seg = 220;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  // The ground is tinted patch by patch, the way real desert floor varies: pale blown
  // sand, ruddier gravel flats, grey cracked clay in the wash, bare rock up at the rim.
  const pale = new THREE.Color().setRGB(1.0, 0.9, 0.74), ruddy = new THREE.Color().setRGB(0.86, 0.68, 0.52);
  const clay = new THREE.Color().setRGB(0.6, 0.47, 0.38), bare = new THREE.Color().setRGB(0.78, 0.55, 0.43);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), r = Math.hypot(x, z);
    pos.setY(i, terrainHeight(x, z));
    const patch = fbm(x * 0.035 + 40, z * 0.035 + 11);            // big gravel flats
    const mottle = fbm(x * 0.3, z * 0.3, 3);                      // small blotches
    c.copy(pale).lerp(ruddy, smooth(0.42, 0.68, patch));
    const wash = Math.min(1, riverDepth(x, z) / 1.2);
    c.lerp(clay, wash * (0.75 + 0.25 * mottle));
    c.lerp(bare, smooth(86, 104, r + 14 * (patch - 0.5)));
    c.multiplyScalar(0.88 + 0.22 * mottle);
    // dried mud in the wash cracks into dark-edged plates
    if (wash > 0.5) c.multiplyScalar(0.9 + 0.1 * Math.sign(Math.sin(x * 2.1 + 3 * mottle) * Math.sin(z * 2.1 + 3 * patch)));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mat = muted(toon(sandTex ? 0xffffff : 0xf2c48d, { vertexColors: true, map: tiled(sandTex, 64, 64) }), 0.3);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

// ---------- Sky ----------

// inverted: the colour-flipped second visit, with the pebbles in new places
export async function build(scene, { inverted = false } = {}) {
  setGround({ height: terrainHeight, radius: 92 });
  const [sandTex, rockTex, skyTex, boardTex] = await Promise.all([
    loadTexture('sand.jpg'), loadTexture('rock.jpg'), loadTexture('sky.jpg'), loadTexture('clapboard.jpg'),
  ]);
  const horizonColor = await buildSky(scene, skyTex);
  scene.add(buildTerrain(sandTex));

  const colliders = [];
  const solids = []; // meshes the camera must not pass through
  // Sandstone: the painted bands, toned down, under each rock's own weathering colours.
  const rockMat = (rx = 1, ry = 1) => muted(toon(rockTex ? 0xffffff : 0xc8653a, { map: tiled(rockTex, rx, ry), vertexColors: true }), 0.3, 0xb5714f, 0.4);
  const detail = rng(99); // looks only: the layout below keeps using `rand`, so nothing moves
  const add = (m) => { m.castShadow = true; m.receiveShadow = true; scene.add(m); return m; };
  const rand = rng(7);

  // Mesas: big flat-topped climbs
  const mesas = [
    { x: 55, z: -50, r: 14, h: 16 }, { x: -55, z: 15, r: 16, h: 20 },
    { x: 15, z: 62, r: 10, h: 11 }, { x: -60, z: -40, r: 9, h: 9 },
  ];
  // Every rock below is built from the SAME radius function its collider uses, so what
  // you see is exactly what you bump into and climb (no walking inside rock, no gaps).
  for (const [i, m] of mesas.entries()) {
    const base = terrainHeight(m.x, m.z) - 1;
    const H = m.h + 1;
    const wob = wobble(i * 1.7, 0.05);
    // Cliffs step back in ledges as they rise, with gullies down the face. (Only ever
    // narrower than the old straight-sided mesa, so it still fits where it stood.)
    const ledges = (t) => 0.035 * smooth(0.28, 0.33, t) + 0.035 * smooth(0.55, 0.6, t) + 0.03 * smooth(0.8, 0.84, t) + 0.03 * t;
    const rAt = (y, a) => m.r * wob(a) * (1 - ledges(Math.min(1, Math.max(0, y / H))))
      * (0.975 + 0.015 * Math.sin(17 * a + i * 3) + 0.01 * Math.sin(31 * a + i));
    const rings = Array.from({ length: 26 }, (_, k) => k / 25);
    const mesh = add(new THREE.Mesh(weather(shapedRock(rAt, 0, H, rings, 96, false), H, i * 5), rockMat(4, 2)));
    mesh.position.set(m.x, base, m.z);
    solids.push(mesh);
    colliders.push({ type: 'circle', x: m.x, z: m.z, r: m.r * 1.08, rAt: (y, a) => rAt(y - base, a), bottom: -100, top: base + H, climbable: true });
    // sandy cap on top, same outline
    const cap = new THREE.Mesh(shapedRock((_y, a) => rAt(H, a) * 0.995, 0, 0.12, [0, 1], 96, true), toon(0xcfae8a));
    cap.position.set(m.x, base + H - 0.06, m.z);
    cap.receiveShadow = true;
    scene.add(cap);
  }

  // Boulders
  const boulders = [
    { x: 12, z: 8, r: 2, h: 2.5 }, { x: -14, z: -10, r: 3, h: 3.5 }, { x: 25, z: 18, r: 1.5, h: 1.8 },
    { x: -8, z: 30, r: 2.5, h: 3 }, { x: 30, z: -12, r: 2, h: 2 }, { x: -30, z: 60, r: 3, h: 4 },
    { x: 60, z: 10, r: 2.5, h: 3 }, { x: 40, z: 55, r: 2, h: 2.4 },
  ];
  for (const [i, b] of boulders.entries()) {
    const base = terrainHeight(b.x, b.z) - 0.3; // sit a little into the sand
    const H = b.h + 0.3;
    const wob = wobble(10 + i * 2.3, 0.08);
    // rounded boulder: straight-ish sides, then curving in to a flat-ish top (half width)
    const prof = (t) => (t < 0.35 ? 1 : Math.sqrt(Math.max(0, 1 - ((t - 0.35) / 0.75) ** 2)));
    // lumps that twist a little as they go up, so no two sides look alike
    const rAt = (y, a) => b.r * prof(Math.min(1, Math.max(0, y / H))) * wob(a)
      * (0.94 + 0.04 * Math.sin(3 * a + y * 1.1 + i) + 0.02 * Math.sin(7 * a - y * 2 + i * 2));
    const mesh = add(new THREE.Mesh(weather(shapedRock(rAt, 0, H, [0, 0.1, 0.2, 0.28, 0.35, 0.43, 0.5, 0.56, 0.62, 0.68, 0.74, 0.79, 0.84, 0.88, 0.92, 0.96, 1], 44, true), H * 1.5, 20 + i * 3), rockMat(2, 1)));
    mesh.position.set(b.x, base, b.z);
    solids.push(mesh);
    colliders.push({ type: 'circle', x: b.x, z: b.z, r: b.r * 1.1, rAt: (y, a) => rAt(y - base, a), bottom: -100, top: base + H, climbable: true });
  }

  // Hoodoo: tall stacked rock pillar
  {
    const hx = -22, hz = -28, base = terrainHeight(hx, hz) - 0.5;
    const parts = [[1.7, 2.0, 3.5], [1.2, 1.6, 3], [1.5, 1.1, 1.2], [2.0, 1.8, 1.3]];
    // radius at height y (relative to base): linear within each stacked section
    const rAtLocal = (yy) => {
      let y0 = 0;
      for (const [rt, rb, h] of parts) {
        if (yy <= y0 + h) return rb + (rt - rb) * Math.max(0, (yy - y0) / h);
        y0 += h;
      }
      return parts[parts.length - 1][0];
    };
    const total = parts.reduce((sum, p) => sum + p[2], 0), y = base + total;
    // one weathered column instead of stacked drums: same widths, eaten into unevenly
    const rAt = (yy, a) => rAtLocal(yy) * (0.93 + 0.05 * Math.sin(3 * a + yy * 0.6) + 0.02 * Math.sin(8 * a - yy));
    const rings = Array.from({ length: 46 }, (_, k) => k / 45);
    const mesh = add(new THREE.Mesh(weather(shapedRock(rAt, 0, total, rings, 40, true), total, 3), rockMat(2, 2)));
    mesh.position.set(hx, base, hz);
    solids.push(mesh);
    colliders.push({ type: 'circle', x: hx, z: hz, r: 2.0, rAt: (yy, a) => rAt(yy - base, a), bottom: -100, top: y, climbable: true });
  }

  // Rock arch
  const arch = { x: -25, z: 45, a: 0.4 };
  {
    const g = new THREE.Group();
    g.position.set(arch.x, terrainHeight(arch.x, arch.z) - 0.5, arch.z);
    g.rotation.y = arch.a;
    scene.add(g);
    solids.push(g);
    const base = g.position.y;
    for (const s of [-1, 1]) {
      const pillar = new THREE.Mesh(weather(wornBlock(2.6, 8, 2.6, 4 + s).translate(0, 4, 0), 10, 7 + s), rockMat(1, 1.5));
      pillar.position.set(4.5 * s, 0, 0);
      pillar.castShadow = pillar.receiveShadow = true;
      g.add(pillar);
      const off = new THREE.Vector3(4.5 * s, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), arch.a);
      colliders.push({ type: 'box', x: arch.x + off.x, z: arch.z + off.z, hx: 1.3, hz: 1.3, angle: arch.a, bottom: -100, top: base + 10, climbable: true });
    }
    const span = new THREE.Mesh(weather(wornBlock(12.2, 2, 2.8, 9).translate(0, 9, 0), 10, 12), rockMat(4, 1));
    span.castShadow = span.receiveShadow = true;
    g.add(span);
    colliders.push({ type: 'box', x: arch.x, z: arch.z, hx: 6.1, hz: 1.4, angle: arch.a, bottom: base + 8, top: base + 10, climbable: true });
    arch.top = base + 10;
  }

  // Old wagon (you can hide underneath!)
  const wagon = { x: 32, z: 30, a: 0.7 };
  {
    const g = new THREE.Group();
    const base = terrainHeight(wagon.x, wagon.z);
    g.position.set(wagon.x, base, wagon.z);
    g.rotation.y = wagon.a;
    scene.add(g);
    solids.push(g);
    // sun-greyed timber; the bed is planked (the clapboard painting, stained and faded)
    const woodGrey = toon(0x86705c);
    const wood = muted(toon(boardTex ? 0xa58a6c : 0x86694f, { map: tiled(boardTex, 1, 2) }), 0.5), dark = toon(0x54443a);
    const bed = new THREE.Mesh(new THREE.BoxGeometry(3, 1.2, 5.5), wood);
    bed.position.y = 1.5;
    bed.castShadow = bed.receiveShadow = true;
    g.add(bed);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.09, 8, 28), dark);
      wheel.position.set(1.65 * sx, 0.85, 1.8 * sz);
      wheel.rotation.y = Math.PI / 2;
      wheel.rotation.z = sz * 0.2 + (sx > 0 && sz > 0 ? 0.5 : 0);
      wheel.castShadow = true;
      // hub and spokes
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.3, 10).rotateX(Math.PI / 2), dark);
      wheel.add(hub);
      for (let k = 0; k < 5; k++) {
        const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.66, 5), woodGrey);
        spoke.rotation.z = k / 5 * Math.PI;
        spoke.castShadow = true;
        wheel.add(spoke);
      }
      g.add(wheel);
    }
    // bonnet hoops (canvas long gone)
    for (const sz of [-1.8, 0, 1.8]) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.05, 6, 24, Math.PI), dark);
      hoop.position.set(0, 2.1, sz);
      hoop.rotation.y = Math.PI / 2;
      hoop.castShadow = true;
      g.add(hoop);
    }
    colliders.push({ type: 'box', x: wagon.x, z: wagon.z, hx: 1.5, hz: 2.75, angle: wagon.a, bottom: base + 0.9, top: base + 2.1, climbable: true });
    wagon.base = base;
  }

  // Fences — perfect for a fence lizard
  const fencePosts = [];
  // split-rail fence, weathered silver-brown: rough round posts, no two quite the same
  const woodMat = [toon(0x8f7a66), toon(0x7f6a57), toon(0x9c8a76)], woodDark = toon(0x6e5c4d);
  const postGeo = new THREE.CylinderGeometry(0.11, 0.15, 2, 7), railGeo = new THREE.CylinderGeometry(0.06, 0.07, 1, 6).rotateX(Math.PI / 2);
  const fence = (ax, az, bx, bz) => {
    const len = Math.hypot(bx - ax, bz - az), n = Math.round(len / 3.2);
    const ang = Math.atan2(bx - ax, bz - az);
    let prev = null;
    for (let i = 0; i <= n; i++) {
      const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n;
      const base = terrainHeight(x, z) - 0.2;
      const post = add(new THREE.Mesh(postGeo, woodMat[Math.floor(detail() * 3)]));
      solids.push(post);
      post.position.set(x, base + 1, z);
      post.rotation.y = ang + (rand() - 0.5) * 0.2;
      post.rotation.z = (rand() - 0.5) * 0.08;
      colliders.push({ type: 'box', x, z, hx: 0.16, hz: 0.16, angle: ang, bottom: -100, top: base + 2, climbable: true });
      fencePosts.push({ x, z, top: base + 2 });
      if (prev) {
        for (const h of [0.8, 1.55]) {
          const mx = (x + prev.x) / 2, mz = (z + prev.z) / 2, mb = (base + prev.base) / 2;
          const seg = Math.hypot(x - prev.x, z - prev.z);
          const rail = add(new THREE.Mesh(railGeo, woodDark));
          rail.position.set(mx, mb + h, mz);
          rail.rotation.y = ang;
          rail.scale.z = seg + 0.2; // pokes a little past each post
          colliders.push({ type: 'box', x: mx, z: mz, hx: 0.1, hz: seg / 2, angle: ang, bottom: mb + h - 0.07, top: mb + h + 0.07, climbable: true });
        }
      }
      prev = { x, z, base };
    }
  };
  fence(-10, -20, 20, -28);
  fence(-42, -2, -32, 14);
  fence(35, 8, 48, 20);

  // Saguaro cacti (spiky: not climbable)
  const plantMat = toon(0xffffff, { vertexColors: true });
  const cactus = (x, z, h) => {
    const base = terrainHeight(x, z) - 0.2;
    const g = new THREE.Group();
    g.position.set(x, base, z);
    g.rotation.y = rand() * Math.PI * 2;
    const arms = [], n = 1 + Math.floor(rand() * 2);
    for (let i = 0; i < n; i++) arms.push({ side: i === 0 ? 1 : -1, y: h * (0.4 + rand() * 0.2), up: 1.2 + rand() * 1.2 });
    const body = new THREE.Mesh(saguaro(h, arms, 1 + Math.floor(detail() * 1e6)), plantMat);
    body.castShadow = body.receiveShadow = true;
    g.add(body);
    scene.add(g);
    solids.push(g);
    colliders.push({ type: 'circle', x, z, r: 0.55, bottom: -100, top: base + h, climbable: false });
  };
  const blocked = (x, z) => colliders.some((c) => Math.hypot(c.x - x, c.z - z) < (c.r || Math.max(c.hx, c.hz) + 1) + 3)
    || Math.hypot(x, z) < 8 || Math.abs(z - riverZ(x)) < 6;
  let placed = 0;
  while (placed < 26) {
    const a = rand() * Math.PI * 2, d = 15 + rand() * 68;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (blocked(x, z)) continue;
    cactus(x, z, 3.5 + rand() * 3.5);
    placed++;
  }
  // Cactus cluster hiding a pebble
  cactus(-34, -13, 5.5); cactus(-38, -14, 4.2); cactus(-35, -19, 6); cactus(-39, -19.5, 3.8);

  // Tumbleweeds rolling with the wind
  const tumbleweeds = [];
  const twGeo = [tumbleweed(5), tumbleweed(6)];
  for (let i = 0; i < 6; i++) {
    const t = new THREE.Mesh(twGeo[i % 2], plantMat);
    t.castShadow = true;
    t.position.set((rand() - 0.5) * 150, 0, (rand() - 0.5) * 150);
    t.userData.speed = 2 + rand() * 2.5;
    scene.add(t);
    tumbleweeds.push(t);
  }

  // ---------- Pebble spots ----------
  const surfaceTop = (x, z) => {
    let top = terrainHeight(x, z);
    for (const c of colliders) if (contains(c, x, z, 0) && c.top > top && c.bottom < -50) top = c.top;
    return top;
  };
  const midPost = fencePosts[Math.floor(fencePosts.length / 6)];
  const wagonInside = { x: wagon.x, z: wagon.z };
  const regularSpots = [
    { x: 6, z: -4, y: terrainHeight(6, -4) + 0.6, hint: 'An easy one!' },
    { x: -14, z: -10, y: surfaceTop(-14, -10) + 0.6, hint: 'On a boulder' },
    { x: midPost.x, z: midPost.z, y: midPost.top + 0.55, hint: 'Fence post!' },
    { x: wagonInside.x, z: wagonInside.z, y: wagon.base + 0.45, hint: 'Under the wagon' },
    { x: arch.x, z: arch.z, y: arch.top + 0.6, hint: 'Top of the arch!' },
    { x: 10, z: riverZ(10), y: terrainHeight(10, riverZ(10)) + 0.6, hint: 'In the dry riverbed' },
    { x: 15, z: 62, y: surfaceTop(15, 62) + 0.8, hint: 'Mesa summit' },
    { x: -55, z: 15, y: surfaceTop(-55, 15) + 0.8, hint: 'Tallest mesa!' },
    { x: -36.5, z: -16.5, y: terrainHeight(-36.5, -16.5) + 0.6, hint: 'Hidden in the cacti' },
    { x: -22, z: -28, y: surfaceTop(-22, -28) + 0.6, hint: 'Top of the hoodoo' },
  ];
  // The inverted level: ten different places, reached the same ways as the ones above.
  const farPost = fencePosts[fencePosts.length - 4]; // middle of the east fence
  const riverX = -40;
  const invertedSpots = [
    { x: -4, z: 5, y: terrainHeight(-4, 5) + 0.6, hint: 'An easy one!' },
    { x: 12, z: 8, y: surfaceTop(12, 8) + 0.6, hint: 'On a boulder' },
    { x: -8, z: 30, y: surfaceTop(-8, 30) + 0.6, hint: 'Big boulder' },
    { x: farPost.x, z: farPost.z, y: farPost.top + 0.55, hint: 'East fence post!' },
    { x: -30, z: 60, y: surfaceTop(-30, 60) + 0.6, hint: 'The lonely boulder' },
    { x: arch.x, z: arch.z, y: terrainHeight(arch.x, arch.z) + 0.6, hint: 'Under the arch' },
    { x: riverX, z: riverZ(riverX), y: terrainHeight(riverX, riverZ(riverX)) + 0.6, hint: 'Far down the riverbed' },
    { x: 55, z: -50, y: surfaceTop(55, -50) + 0.8, hint: 'The far mesa!' },
    { x: -60, z: -40, y: surfaceTop(-60, -40) + 0.8, hint: 'The little mesa' },
    { x: 60, z: 10, y: surfaceTop(60, 10) + 0.6, hint: 'Boulder out east' },
  ];
  const pebbleSpots = inverted ? invertedSpots : regularSpots;


  // Sagebrush clumps + small rocks: solid obstacles you walk (or jump) around, not climb.
  // Placed after the pebbles so none of them blocks a pebble, the start or another prop.
  // A few shapes of each, shared between the many copies and turned to face different ways.
  const sageGeo = [1, 2, 3, 4].map((k) => sagebrush(k * 11)), barrelGeo = [1, 2].map((k) => barrelCactus(k * 7)), pearGeo = [1, 2].map((k) => pricklyPear(k * 13));
  const stoneGeo = [1, 2, 3, 4].map((k) => paint(rockChunk(k * 3), new THREE.Color(1, 1, 1)));
  const stoneMat = [0xd8c2ae, 0xc4a995, 0xe2d2c2].map((tint) => muted(toon(rockTex ? tint : 0xb9774f, { map: tiled(rockTex, 1, 1) }), 0.4, 0xb5714f, 0.5));
  const topOf = (geo) => { geo.computeBoundingBox(); return geo.boundingBox.max.y; };
  const clear = (x, z, r) => Math.hypot(x, z) > 7
    && pebbleSpots.every((pb) => Math.hypot(pb.x - x, pb.z - z) > r + 2.5)
    && colliders.every((c) => Math.hypot(c.x - x, c.z - z) > (c.r ?? Math.max(c.hx, c.hz)) + r + 1.2);
  let decor = 0;
  for (let tries = 0; decor < 90 && tries < 2000; tries++) {
    const a = rand() * Math.PI * 2, d = 7 + rand() * 80;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    const y = terrainHeight(x, z);
    const isBush = rand() < 0.6;
    if (isBush) {
      const R = 0.75;
      if (!clear(x, z, R)) continue;
      for (let k = 0; k < 16; k++) rand(); // (the old bush drew 16 numbers here; keeps every later prop in its place)
      // mostly sagebrush, now and then a barrel cactus or a prickly pear
      const kind = detail(), pick = Math.floor(detail() * 4);
      const geo = kind < 0.72 ? sageGeo[pick] : kind < 0.86 ? barrelGeo[pick % 2] : pearGeo[pick % 2];
      const bush = new THREE.Mesh(geo, plantMat);
      bush.castShadow = bush.receiveShadow = true;
      bush.rotation.y = detail() * Math.PI * 2;
      const top = topOf(geo);
      bush.position.set(x, y, z);
      scene.add(bush);
      solids.push(bush);
      colliders.push({ type: 'circle', x, z, r: R, bottom: -100, top: y + top, climbable: false });
    } else {
      const r = 0.38 + rand() * 0.3; // tall enough (> step height) that you can't just step over
      if (!clear(x, z, r)) continue;
      const s = new THREE.Mesh(stoneGeo[Math.floor(detail() * 4)], stoneMat[Math.floor(detail() * 3)]);
      s.position.set(x, y + r * 0.15, z); // sunk in the sand
      s.scale.set(r, r * 0.8, r);
      s.rotation.y = rand() * 3 + rand() * 3;
      s.castShadow = s.receiveShadow = true;
      scene.add(s);
      solids.push(s);
      colliders.push({ type: 'circle', x, z, r: r * 0.95, bottom: -100, top: y + 0.05 + r * 0.9, climbable: false });
    }
    decor++;
  }

  // ---------- Ground litter (looks only: nothing here can be bumped into) ----------
  // Real desert floor is never bare: gravel, river cobbles, fallen rock under the cliffs,
  // clumps of dry grass. Each kind is drawn as one batch of copies.
  {
    const big = colliders.filter((c) => c.rAt); // mesas, boulders, the hoodoo
    const free = (x, z) => big.every((c) => Math.hypot(c.x - x, c.z - z) > c.r);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
    const batch = (geo, mat, spots, shadow) => {
      const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
      for (const [i, p] of spots.entries()) {
        q.setFromEuler(e.set(p.tilt ?? 0, detail() * Math.PI * 2, 0));
        m.compose(v.set(p.x, terrainHeight(p.x, p.z) + (p.lift ?? 0), p.z), q, sc.set(p.s, p.s * (p.flat ?? 1), p.s));
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, col.setRGB(p.c[0], p.c[1], p.c[2]).multiplyScalar(0.85 + detail() * 0.3));
      }
      mesh.receiveShadow = true;
      mesh.castShadow = shadow;
      scene.add(mesh);
    };
    const gravelTints = [[0.5, 0.37, 0.29], [0.4, 0.28, 0.22], [0.5, 0.44, 0.38], [0.33, 0.29, 0.27]];
    const stones = [];
    // gravel everywhere, thicker on the ruddy flats
    for (let tries = 0; stones.length < 1500 && tries < 8000; tries++) {
      const a = detail() * Math.PI * 2, d = 2 + Math.sqrt(detail()) * 96, x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (!free(x, z) || fbm(x * 0.035 + 40, z * 0.035 + 11) < 0.3 + detail() * 0.35) continue;
      stones.push({ x, z, s: 0.04 + detail() ** 2 * 0.14, flat: 0.6, c: gravelTints[Math.floor(detail() * 4)] });
    }
    // rounded cobbles along the dry riverbed
    for (let i = 0; i < 500; i++) {
      const x = -100 + detail() * 200, z = riverZ(x) + (detail() - 0.5) * 9;
      if (Math.hypot(x, z) > 98) continue;
      stones.push({ x, z, s: 0.05 + detail() ** 2 * 0.16, flat: 0.45, lift: -0.01, c: gravelTints[2 + Math.floor(detail() * 2)] });
    }
    // rock fallen from the cliffs, lying round the foot of each mesa
    for (const mesa of mesas) for (let i = 0; i < 70; i++) {
      const a = detail() * Math.PI * 2, d = mesa.r * (1.0 + detail() ** 2 * 0.45), x = mesa.x + Math.cos(a) * d, z = mesa.z + Math.sin(a) * d;
      stones.push({ x, z, s: 0.08 + detail() ** 2 * 0.2, flat: 0.75, lift: 0.02, tilt: detail(), c: gravelTints[Math.floor(detail() * 2)] });
    }
    batch(paint(rockChunk(41, 1), new THREE.Color(1, 1, 1)), toon(0xffffff), stones, false);

    const tufts = [];
    for (let tries = 0; tufts.length < 650 && tries < 6000; tries++) {
      const a = detail() * Math.PI * 2, d = 3 + Math.sqrt(detail()) * 92, x = Math.cos(a) * d, z = Math.sin(a) * d;
      // grass grows in drifts, and not in the wash
      if (!free(x, z) || riverDepth(x, z) > 0.3 || fbm(x * 0.06 + 5, z * 0.06 + 70) < 0.42 + detail() * 0.2) continue;
      tufts.push({ x, z, s: 0.7 + detail() * 0.9, lift: -0.02, c: [1, 0.97, 0.9] });
    }
    batch(grassTuft(8), toon(0xffffff, { vertexColors: true, side: THREE.DoubleSide }), tufts, false);
  }

  return {
    colliders,
    solids,
    horizonColor,
    pebbleSpots,
    update(dt, t) {
      for (const tw of tumbleweeds) {
        tw.position.x += tw.userData.speed * dt;
        tw.position.z += Math.sin(t * 0.3 + tw.userData.speed) * dt;
        if (tw.position.x > 90) tw.position.x = -90;
        tw.rotation.z -= tw.userData.speed * dt / 0.7;
        tw.position.y = terrainHeight(tw.position.x, tw.position.z) + 0.7 + Math.abs(Math.sin(t * 3 + tw.userData.speed)) * 0.4;
      }
    },
  };
}
