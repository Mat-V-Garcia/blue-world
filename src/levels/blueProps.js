import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../world.js';
import { fbm, paint } from './desertProps.js';

// Natural-looking shapes for the blue hills: trees with real trunks and branches, leafy
// bushes, meadow grass and wildflowers, lichen on the stones, burrows dug into the earth.
// Everything here is only for looks; the colliders stay in the level files. Like
// desertProps.js, each builder returns ONE geometry with its colours baked into the
// vertices, so a whole tree or bush is a single mesh.

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lin = (hex) => new THREE.Color(hex);
const at = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(
  new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));

// One part of a merged prop: moved into place and painted, keeping only position, normal and colour.
function part(geo, matrix, color) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (matrix) g.applyMatrix4(matrix);
  if (!g.attributes.normal) g.computeVertexNormals();
  if (color) paint(g, color);
  for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(name)) g.deleteAttribute(name);
  return g;
}

// ---------- The ground ----------
// What kind of ground a spot is, from the shape of the land round it (each 0..1):
// lush down in the hollows, thin and windswept on the crests, bare earth where it is steep.
export function groundKind(height, x, z) {
  const y = height(x, z);
  const sx = height(x + 1, z) - height(x - 1, z), sz = height(x, z + 1) - height(x, z - 1);
  const slope = Math.hypot(sx, sz) / 2;
  const around = (height(x + 5, z) + height(x - 5, z) + height(x, z + 5) + height(x, z - 5)) / 4;
  const bend = around - y; // > 0 in a hollow, < 0 on a crest
  const patch = fbm(x * 0.05 + 3, z * 0.05 + 21, 3);
  return {
    y, slope,
    lush: smooth(0.05, 0.6, bend + (patch - 0.5) * 0.6),
    crest: smooth(0.1, 0.7, -bend + (patch - 0.5) * 0.5),
    // bare only in patches: a steep bank of grass, torn open here and there
    bare: smooth(0.3, 0.5, slope) * smooth(0.5, 0.62, fbm(x * 0.09 + 7, z * 0.09 + 2, 3)),
    patch,
  };
}

// A clump of meadow grass: tapered blades, curving out from one spot. Deep blue at the
// root, pale at the tip. Drawn two-sided.
// simple: each blade one straight sliver (cheap, for the short grass that is everywhere).
export function bladeTuft(seed, { blades = 12, tall = 0.5, simple = false } = {}) {
  const r = rng(seed), pos = [], col = [];
  const root = lin(0x173c96), mid = lin(0x2c6cd0), tip = lin(0x6aaef2);
  for (let i = 0; i < blades; i++) {
    const a = r() * Math.PI * 2, lean = 0.15 + r() * 0.55, h = tall * (0.45 + r() * 0.65), w = 0.018 + r() * 0.01;
    const dx = Math.cos(a), dz = Math.sin(a), ox = dx * r() * 0.07, oz = dz * r() * 0.07;
    // a blade bends more the higher it goes: base, middle, tip
    const mx = ox + dx * lean * h * 0.3, mz = oz + dz * lean * h * 0.3, my = h * 0.55;
    const tx = ox + dx * lean * h, tz = oz + dz * lean * h, ty = h * (1 - lean * 0.25);
    const bl = [ox - dz * w, 0, oz + dx * w], br = [ox + dz * w, 0, oz - dx * w];
    const ml = [mx - dz * w * 0.6, my, mz + dx * w * 0.6], mr = [mx + dz * w * 0.6, my, mz - dx * w * 0.6];
    if (simple) pos.push(...bl, ...br, tx, ty, tz); else pos.push(...bl, ...br, ...mr, ...bl, ...mr, ...ml, ...ml, ...mr, tx, ty, tz);
    const c = simple ? [root, root, tip] : [root, root, mid, root, mid, mid, mid, mid, tip];
    for (const k of c) col.push(k.r, k.g, k.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  // blades are lit as if they faced up, so a clump doesn't flicker dark and light
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return g;
}

// A wildflower: a thin stalk with a flat head of petals. kind: 'daisy' (white, yellow eye),
// 'buttercup', 'clover' (pink) or 'violet'. Drawn two-sided, lit from above.
export function wildflower(kind, seed) {
  const r = rng(seed), pos = [], col = [];
  const stalk = lin(0x2f66b8);
  const looks = {
    daisy: { petals: 9, size: 0.075, inner: 0.35, petal: lin(0xffffff), eye: lin(0xf2c53d), h: 0.34 },
    buttercup: { petals: 5, size: 0.05, inner: 0.6, petal: lin(0xffd83a), eye: lin(0xf0a81e), h: 0.28 },
    clover: { petals: 10, size: 0.045, inner: 0.75, petal: lin(0xf2a6cc), eye: lin(0xd77aa8), h: 0.16 },
    violet: { petals: 5, size: 0.05, inner: 0.5, petal: lin(0xb07cf0), eye: lin(0xf6e7a0), h: 0.2 },
  }[kind];
  const tri = (a, b, c, ca, cb, cc) => { pos.push(...a, ...b, ...c); col.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b); };
  const heads = kind === 'clover' ? 1 : 1 + Math.floor(r() * 2);
  for (let k = 0; k < heads; k++) {
    const h = looks.h * (0.75 + r() * 0.5), ox = (r() - 0.5) * 0.12, oz = (r() - 0.5) * 0.12, w = 0.008;
    // stalk: a thin bent sliver
    tri([-w, 0, 0], [w, 0, 0], [ox, h, oz], stalk, stalk, stalk);
    tri([0, 0, -w], [0, 0, w], [ox, h, oz], stalk, stalk, stalk);
    // head: a star of petals, tipped a little to face the sun
    const tiltX = (r() - 0.5) * 0.5, tiltZ = (r() - 0.5) * 0.5, n = looks.petals, s = looks.size;
    const p = (a, rad) => [ox + Math.cos(a) * rad, h + Math.cos(a) * rad * tiltX + Math.sin(a) * rad * tiltZ, oz + Math.sin(a) * rad];
    const c = [ox, h + 0.006, oz];
    for (let i = 0; i < n * 2; i++) {
      const a0 = (i / (n * 2)) * Math.PI * 2, a1 = ((i + 1) / (n * 2)) * Math.PI * 2;
      const r0 = i % 2 ? s * looks.inner : s, r1 = i % 2 ? s : s * looks.inner;
      tri(c, p(a1, r1), p(a0, r0), looks.eye, looks.petal, looks.petal);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return g;
}

// ---------- Trees ----------
// A tapered tube along a curve (trunks and branches). flare: how much wider the foot is.
function taperedTube(curve, r0, r1, { radial = 8, rings = 8, flare = 0, seed = 0 } = {}) {
  const pos = [], idx = [];
  const N = new THREE.Vector3(), B = new THREE.Vector3();
  const T0 = curve.getTangentAt(0);
  N.set(1, 0, 0); if (Math.abs(T0.x) > 0.9) N.set(0, 0, 1);
  for (let j = 0; j < rings; j++) {
    const u = j / (rings - 1), P = curve.getPointAt(u), T = curve.getTangentAt(u);
    N.addScaledVector(T, -N.dot(T)).normalize();
    B.crossVectors(N, T);
    const w = (r0 + (r1 - r0) * u) * (1 + flare * Math.max(0, 1 - u / 0.18) ** 2);
    for (let s = 0; s <= radial; s++) {
      const a = (s / radial) * Math.PI * 2;
      const rr = w * (1 + 0.07 * Math.sin(3 * a + seed + j * 0.7)); // bark is never perfectly round
      pos.push(P.x + (N.x * Math.cos(a) + B.x * Math.sin(a)) * rr, P.y + (N.y * Math.cos(a) + B.y * Math.sin(a)) * rr, P.z + (N.z * Math.cos(a) + B.z * Math.sin(a)) * rr);
    }
    if (j > 0) for (let s = 0; s < radial; s++) {
      const p = (j - 1) * (radial + 1) + s, q = p + radial + 1;
      idx.push(p, q, p + 1, q, q + 1, p + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// A lumpy ball of leaves, about 1 unit across (shared corners, so it shades smooth).
const leafBall = (() => { const g = new THREE.IcosahedronGeometry(1, 1); g.deleteAttribute('normal'); g.deleteAttribute('uv'); return mergeVertices(g, 1e-4); })();
function leafClump(seed) {
  const g = leafBall.clone(), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.multiplyScalar(0.8 + 0.4 * fbm(v.x * 1.7 + seed, v.y * 1.7 + v.z * 1.3 + seed * 0.3, 2));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

// A broadleaf tree, H tall (the level scales it to each tree's own height). The trunk
// rises with a slight lean and a flared foot, splits into branches, and every branch ends
// in a clump of blue leaves; the crown is darker underneath and pale where the sun hits.
// The trunk stays inside a 0.34 circle, well within the 0.45 the tree collider uses.
export const TREE_H = 5.5;
export function blueTree(seed) {
  const r = rng(seed), H = TREE_H, parts = [];
  const barkDark = lin(0x4b5268), barkPale = lin(0xd3d8e4), barkMark = lin(0x3a3f52);
  const bark = (x, y, z, out) => {
    // silvery bark, darker and mossy-blue near the ground, with dark lenticel marks
    out.copy(barkDark).lerp(barkPale, smooth(0, 1.4, y));
    const mark = fbm(x * 5 + seed, y * 9 + z * 5, 2);
    if (mark > 0.68 && y > 0.5) out.lerp(barkMark, 0.7);
    out.multiplyScalar(0.9 + 0.15 * fbm(x * 3, y * 2 + z * 3 + seed, 2));
  };
  const lean = (r() - 0.5) * 0.24, leanZ = (r() - 0.5) * 0.24, top = H * 0.66;
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.3, 0), new THREE.Vector3(lean * 0.2, top * 0.35, leanZ * 0.2),
    new THREE.Vector3(lean * 0.6, top * 0.7, leanZ * 0.6), new THREE.Vector3(lean, top, leanZ),
  ]);
  parts.push(part(taperedTube(trunkCurve, 0.22, 0.09, { radial: 9, rings: 9, flare: 0.4, seed }), null, bark));

  const leaves = [lin(0x1d4aa6), lin(0x3a7cdc), lin(0x7fb9f6)];
  const tint = [lin(0xffffff), lin(0xd8f0ff), lin(0xe6e0ff)][Math.floor(r() * 3)]; // some trees a touch tealer or more violet
  const crownLo = H * 0.42, crownHi = H * 1.02;
  const clump = (x, y, z, size) => {
    const base = 0.85 + r() * 0.3;
    parts.push(part(leafClump(r() * 100), at(x, y, z, r() * 3, r() * 3, 0, size, size * 0.8, size), (px, py, pz, out) => {
      const t = smooth(crownLo, crownHi, py + (fbm(px * 1.3 + seed, pz * 1.3, 2) - 0.5) * 0.8);
      if (t < 0.5) out.copy(leaves[0]).lerp(leaves[1], t / 0.5); else out.copy(leaves[1]).lerp(leaves[2], (t - 0.5) / 0.5);
      out.multiply(tint).multiplyScalar(base);
    }));
  };
  // branches: out and up from the upper trunk, each ending in leaves
  const n = 5 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const u = 0.55 + r() * 0.4, P = trunkCurve.getPointAt(u);
    const yaw = (i / n) * Math.PI * 2 + r() * 0.8, up = 0.6 + r() * 0.5, len = 1.0 + r() * 0.9;
    const d = new THREE.Vector3(Math.cos(yaw) * Math.cos(up), Math.sin(up), Math.sin(yaw) * Math.cos(up));
    const mid = P.clone().addScaledVector(d, len * 0.5).add(new THREE.Vector3(0, -0.12, 0));
    const end = P.clone().addScaledVector(d, len);
    const curve = new THREE.CatmullRomCurve3([P, mid, end]);
    parts.push(part(taperedTube(curve, 0.08, 0.03, { radial: 5, rings: 4, seed: i }), null, bark));
    clump(end.x, end.y + 0.15, end.z, 0.75 + r() * 0.35);
    // a smaller clump part way along, so the crown fills in
    clump(mid.x + d.x * 0.2, mid.y + 0.35, mid.z + d.z * 0.2, 0.55 + r() * 0.25);
  }
  // the top of the crown, and a few clumps filling the middle
  clump(lean, top + 0.75, leanZ, 1.05);
  for (let i = 0; i < 5; i++) {
    const a = r() * Math.PI * 2, d = 0.4 + r() * 0.8;
    clump(lean + Math.cos(a) * d, top + 0.1 + r() * 0.7, leanZ + Math.sin(a) * d, 0.7 + r() * 0.3);
  }
  return mergeGeometries(parts);
}

// ---------- Bushes ----------
// A low leafy shrub: a few woody stems under a mound of leaf clumps, sometimes in flower.
// Built to fit a 0.7 circle and to stand exactly 1 tall (the level stretches it to fit).
export function blueBush(seed) {
  const r = rng(seed), parts = [];
  const stem = new THREE.CylinderGeometry(0.015, 0.035, 1, 5).translate(0, 0.5, 0);
  const wood = lin(0x4a4f66);
  for (let i = 0; i < 5; i++) parts.push(part(stem, at(0, 0, 0, 0.3 + r() * 0.5, r() * 6.3, 0, 1, 0.45, 1), wood));
  const leaves = [lin(0x173f96), lin(0x2f6bcc), lin(0x5f9ee8)];
  const flowering = r() < 0.5, bloom = [lin(0xffffff), lin(0xf4b3d4), lin(0xc9a6ff)][Math.floor(r() * 3)];
  const blobs = 7 + Math.floor(r() * 3);
  for (let i = 0; i < blobs; i++) {
    const s = 0.24 + r() * 0.14, a = r() * Math.PI * 2, d = r() * (0.66 - s);
    const x = Math.cos(a) * d, z = Math.sin(a) * d, y = s * 0.6 + r() * 0.2 + (0.66 - d) * 0.3; // the outer clumps rest on the ground
    const base = 0.85 + r() * 0.3;
    parts.push(part(leafClump(seed * 7 + i), at(x, y, z, r() * 3, r() * 3, 0, s, s * 0.85, s), (px, py, pz, out) => {
      const t = smooth(0.1, 0.85, py);
      if (t < 0.5) out.copy(leaves[0]).lerp(leaves[1], t / 0.5); else out.copy(leaves[1]).lerp(leaves[2], (t - 0.5) / 0.5);
      out.multiplyScalar(base);
      if (flowering && py > y + s * 0.5 && fbm(px * 9 + seed, pz * 9 + py * 4, 2) > 0.7) out.copy(bloom);
    }));
  }
  const g = mergeGeometries(parts);
  // keep inside the circle, and make it exactly 1 tall
  g.computeBoundingBox();
  const p = g.attributes.position, h = g.boundingBox.max.y;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), z = p.getZ(i);
    const d = Math.hypot(x, z);
    if (d > 0.7) { x *= 0.7 / d; z *= 0.7 / d; }
    p.setXYZ(i, x, Math.max(0, p.getY(i)) / h, z);
  }
  g.computeVertexNormals();
  return g;
}

// ---------- Stone ----------
// Flat faces split off a standing stone or a boulder: a radius multiplier by angle that is
// never more than 1, so a rock with it is never wider than without it.
export function facets(seed, count, depth) {
  const r = rng(seed), cuts = [];
  for (let i = 0; i < count; i++) cuts.push({ a: (i / count) * Math.PI * 2 + (r() - 0.5) * 0.9, d: 1 - depth * (0.4 + r() * 0.6) });
  return (a) => {
    let m = 1;
    for (const c of cuts) { const k = Math.cos(a - c.a); if (k > 0.05) m = Math.min(m, c.d / k); }
    return m;
  };
}

// The rock picture turned on its side, so its bands run up and down a standing stone like
// the grooves rain wears into it, instead of round it like stripes.
export function upright(tex) {
  if (!tex) return null;
  const t = tex.clone();
  t.center.set(0.5, 0.5);
  t.rotation = Math.PI / 2;
  t.repeat.set(1, 3);
  t.needsUpdate = true;
  return t;
}

// Weathering for blue stone: darker where rain runs down and at the foot, a fringe of
// moss where it meets the grass, and crusty lichen spots, pale grey-green and a few
// golden ones, mostly up where the light falls. (y is height above the rock's foot.)
export function lichenStone(geo, height, seed = 0) {
  const stone = new THREE.Color().setRGB(0.93, 0.95, 1.0), stain = new THREE.Color().setRGB(0.5, 0.55, 0.68);
  const moss = new THREE.Color().setRGB(0.32, 0.5, 0.82), pale = new THREE.Color().setRGB(0.96, 1.0, 0.86), gold = new THREE.Color().setRGB(1.0, 0.78, 0.42);
  return paint(geo, (x, y, z, out) => {
    const t = Math.min(1, Math.max(0, y / height));
    const streak = fbm(x * 1.1 + seed, z * 1.1 + y * 0.08 + seed, 3);
    const blotch = fbm(x * 0.6 + seed, z * 0.6 + y * 0.5, 3);
    out.copy(stone).lerp(stain, Math.max(0, streak - 0.48) * 1.5 * (1.1 - t * 0.6));
    out.lerp(moss, smooth(0.35, 0, y + (blotch - 0.5) * 0.5) * 0.85);
    const spots = fbm(x * 3.2 + seed * 3, y * 3.2 + z * 3.2, 2);
    if (spots > 0.62 - t * 0.08) out.lerp(pale, 0.8);
    else if (fbm(x * 4.5 + 31 + seed, y * 4.5 + z * 4.5 + 9, 2) > 0.73) out.lerp(gold, 0.85);
    out.multiplyScalar(0.84 + 0.3 * blotch);
  });
}

// ---------- Burrows ----------
// A burrow dug into the ground, its mouth facing +z: a low bank of earth behind the hole,
// a dark mouth going down into it, and a fan of fresh spoil thrown out in front, with a
// few clods. Returns { earth, mouth }: the earth lit like the ground, the mouth unlit so
// it stays dark.
export function burrow(seed) {
  const r = rng(seed), parts = [];
  const earth = lin(0x383b5c), fresh = lin(0x4c5078), grass = lin(0x2656b4);
  const lump = (x, y, z, sx, sy, sz, color) => parts.push(part(leafClump(r() * 50), at(x, y, z, 0, r() * 6.3, 0, sx, sy, sz), color));
  // the bank behind the hole, grassed over on top and bare where it was dug
  lump(0, -0.25, -1.2, 1.7, 0.95, 1.1, (x, y, z, out) => {
    out.copy(earth).lerp(grass, smooth(0.2, 0.5, y - (z + 0.6) * 0.6));
    out.multiplyScalar(0.85 + 0.25 * fbm(x * 3 + seed, z * 3, 2));
  });
  // spoil: flattened heaps of loose earth fanning out from the mouth
  for (let i = 0; i < 6; i++) {
    const a = (r() - 0.5) * 1.8, d = 0.9 + r() * 1.2;
    const s = 0.45 + r() * 0.35;
    lump(Math.sin(a) * d, -s * 0.15, 0.35 + Math.cos(a) * d * 0.8, s, s * 0.42, s * 0.9,
      (x, y, z, out) => out.copy(fresh).lerp(earth, 0.4 * fbm(x * 4 + i, z * 4, 2)).multiplyScalar(0.9 + 0.2 * fbm(x * 6, z * 6 + seed, 2)));
  }
  // the lip round the mouth
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (0.15 + (i / 6) * 0.7), s = 0.28 + r() * 0.12;
    lump(Math.cos(a) * 0.75, 0.02, -Math.sin(a) * 0.35 + 0.05, s, s * 0.6, s, (x, y, z, out) => out.copy(earth).multiplyScalar(0.8 + 0.3 * fbm(x * 5, z * 5 + seed, 2)));
  }
  // clods kicked out further
  for (let i = 0; i < 10; i++) {
    const a = (r() - 0.5) * 2.4, d = 1.4 + r() * 1.6, s = 0.08 + r() * 0.1;
    lump(Math.sin(a) * d, 0, 0.3 + Math.cos(a) * d, s, s * 0.7, s, (x, y, z, out) => out.copy(fresh).multiplyScalar(0.8 + r() * 0.3));
  }
  // the mouth: a dark oval leaning back into the front of the bank, black in the middle,
  // and the worn, shadowed floor of the tunnel running out of it
  const black = lin(0x04060c), rim = lin(0x2c2e44);
  const oval = (x, y, z, tilt, w, h) => {
    const m = at(x, y, z, -tilt, 0, 0, w, h, 1), centre = new THREE.Vector3(x, y, z);
    return part(new THREE.CircleGeometry(1, 24), m, (px, py, pz, out) => {
      const d = Math.min(1, centre.distanceTo(new THREE.Vector3(px, py, pz)) / Math.min(w, h));
      out.copy(black).lerp(rim, smooth(0.5, 1.0, d));
    });
  };
  const mouth = mergeGeometries([oval(0, 0.28, -0.2, 0.8, 0.5, 0.45), oval(0, 0.02, 0.25, Math.PI / 2 - 0.05, 0.45, 0.4)]);
  return { earth: mergeGeometries(parts), mouth };
}
