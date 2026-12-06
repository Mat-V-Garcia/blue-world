import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../world.js';
import { fbm, paint } from './desertProps.js';

// Garden shapes for the back yard: leafy crowns, a branching trunk, ferns, sword-leaved
// snake plants, pots, lawn grass, clover, daisies, border flowers, chains. Everything here
// is only for looks; the level's colliders stay in yard.js. Each builder returns ONE
// geometry with its colours baked into the vertices, so a whole plant is a single mesh.

// ---------- Baking helpers ----------
const lin = (hex) => new THREE.Color(hex);
const clamp01 = (v) => Math.min(1, Math.max(0, v));

// One part of a merged prop: moved into place, painted, with the same attributes as the rest.
export function part(geo, matrix, color) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (matrix) g.applyMatrix4(matrix);
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  if (!g.attributes.normal) g.computeVertexNormals();
  if (color) paint(g, color);
  for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name);
  return g;
}
export const at = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(
  new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
export const merge = (parts) => mergeGeometries(parts);

// A strip of leaf: rows of { p: Vector3, c: Color } joined side to side and row to row.
function ribbon(rows) {
  const pos = [], col = [];
  const put = (v) => { pos.push(v.p.x, v.p.y, v.p.z); col.push(v.c.r, v.c.g, v.c.b); };
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < rows[j].length - 1; i++) {
    const a = rows[j][i], b = rows[j][i + 1], c = rows[j + 1][i], d = rows[j + 1][i + 1];
    put(a); put(b); put(c); put(b); put(d); put(c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  g.computeVertexNormals();
  return g;
}
// Lit as if it faced straight up, so thin blades don't flicker dark and light.
function faceUp(g) {
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return g;
}
// loose triangles -> geometry (for blades and petals)
function tris(pos, col) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  g.computeVertexNormals();
  return g;
}

// ---------- Foliage ----------
const blob = new THREE.IcosahedronGeometry(1, 1);
// a single leaf: a folded diamond, stalk at the origin, tip one unit up
const leafShape = (() => {
  const g = new THREE.BufferGeometry();
  const b = [0, 0, 0], l = [-0.3, 0.45, 0.1], r = [0.3, 0.45, 0.1], t = [0, 1, 0];
  g.setAttribute('position', new THREE.Float32BufferAttribute([...b, ...r, ...t, ...b, ...t, ...l], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0.5, 0.2, 0.7, 0.5, 0.5, 0.8, 0.5, 0.2, 0.5, 0.8, 0.3, 0.5], 2));
  g.computeVertexNormals();
  return g;
})();
export const LEAF_GREENS = [0x3f7a38, 0x4d8a3f, 0x35692f, 0x5b9648];

// A ball of leaves that fits inside a sphere of radius 1: clumps of different greens,
// shaded darker underneath, with single leaves standing out of the surface.
export function leafyBall(seed, { lumps = 16, sprigs = 40, tints = LEAF_GREENS } = {}) {
  const r = rng(seed), parts = [];
  const cols = tints.map(lin);
  const shade = (base, lift = 0) => (x, y, z, out) => out.copy(base).multiplyScalar(0.6 + lift + 0.5 * clamp01(y * 0.5 + 0.5));
  parts.push(part(blob, at(0, 0, 0, 0, 0, 0, 0.7), shade(cols[0])));
  const d = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();
  const dir = () => { // a random way out from the middle, a little more often upward
    const y = Math.min(1, r() * 2 - 0.85), a = r() * Math.PI * 2, h = Math.sqrt(1 - y * y);
    return d.set(Math.cos(a) * h, y, Math.sin(a) * h);
  };
  for (let i = 0; i < lumps; i++) {
    dir();
    const size = 0.28 + r() * 0.17, dist = 1 - size - r() * 0.04;
    parts.push(part(blob, at(d.x * dist, d.y * dist, d.z * dist, r() * 3, r() * 3, 0, size, size * (0.8 + r() * 0.2), size), shade(cols[Math.floor(r() * cols.length)])));
  }
  for (let i = 0; i < sprigs; i++) {
    dir();
    const len = 0.16 + r() * 0.1, px = d.x * 0.72, py = d.y * 0.72, pz = d.z * 0.72;
    d.x += (r() - 0.5) * 0.9; d.y += (r() - 0.3) * 0.9; d.z += (r() - 0.5) * 0.9; d.normalize();
    q.setFromUnitVectors(up, d);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(px, py, pz), q, new THREE.Vector3(len * 1.3, len, len * 1.3));
    parts.push(part(leafShape, m, shade(cols[Math.floor(r() * cols.length)], 0.18)));
  }
  return mergeGeometries(parts);
}

// ---------- Trunk and branches ----------
// A round limb swept along a curve through `points`; radius(t) gives its width along the way.
export function limb(points, radius, seed = 0, radial = 7) {
  const curve = new THREE.CatmullRomCurve3(points), N = points.length * 4;
  const fr = curve.computeFrenetFrames(N, false);
  const pos = [], col = [], uv = [], idx = [];
  const dark = lin(0x5a4533), pale = lin(0x8f7a62), c = new THREE.Color();
  for (let i = 0; i <= N; i++) {
    const t = i / N, P = curve.getPointAt(t), rad = radius(t), n = fr.normals[i], b = fr.binormals[i];
    for (let s = 0; s <= radial; s++) {
      const a = (s / radial) * Math.PI * 2, cs = Math.cos(a), sn = Math.sin(a);
      pos.push(P.x + (n.x * cs + b.x * sn) * rad, P.y + (n.y * cs + b.y * sn) * rad, P.z + (n.z * cs + b.z * sn) * rad);
      // bark: long pale and dark streaks running up the limb
      c.copy(dark).lerp(pale, fbm(a * 2.2 + seed, P.y * 0.5 + seed, 3));
      col.push(c.r, c.g, c.b);
      uv.push(s / radial, t);
    }
    if (i > 0) for (let s = 0; s < radial; s++) {
      const p = (i - 1) * (radial + 1) + s, q = p + radial + 1;
      idx.push(p, q, p + 1, q, q + 1, p + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// The lemon tree's wood: a trunk with a flared foot (never wider than `maxR`), forking
// into boughs that reach up into the leaves. crownY: middle of the crown; reach: how far out.
export function treeWood(crownY, reach, maxR, seed) {
  const r = rng(seed), V = (x, y, z) => new THREE.Vector3(x, y, z);
  const fork = crownY - reach * 0.8; // where the boughs leave the trunk, just inside the leaves
  const parts = [part(limb([V(0, -0.1, 0), V(0.03, fork * 0.35, 0.02), V(-0.03, fork * 0.75, -0.02), V(0.02, fork + 0.6, 0.02), V(0, crownY + reach * 0.3, 0)],
    (t) => (maxR - 0.11) * (1 - 0.6 * t) + 0.09 * Math.exp(-t * 16), seed, 9))];
  const boughs = 6;
  for (let i = 0; i < boughs; i++) {
    const a = (i / boughs) * Math.PI * 2 + r() * 0.7, y0 = fork + r() * 1.1, out = reach * (0.5 + r() * 0.2);
    const cx = Math.cos(a), cz = Math.sin(a);
    parts.push(part(limb([V(0, y0, 0), V(cx * out * 0.35, y0 + 0.5, cz * out * 0.35), V(cx * out * 0.75, y0 + 1.3, cz * out * 0.75), V(cx * out, crownY + r() * reach * 0.3, cz * out)],
      (t) => 0.2 * (1 - 0.75 * t), seed + i + 1, 6)));
  }
  return mergeGeometries(parts);
}

// A lemon, about 1 unit long hanging down from the origin: pointed at both ends, on a short
// stalk with one leaf.
export function lemon() {
  const g = new THREE.SphereGeometry(1, 12, 8), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), k = 1 - 0.25 * y * y * y * y; // pinch the ends into nipples
    p.setXYZ(i, p.getX(i) * 0.4 * k, y * 0.5 + Math.sign(y) * 0.07 * y ** 6 - 0.62, p.getZ(i) * 0.4 * k);
  }
  g.computeVertexNormals();
  const ripe = lin(0xf2d23c), green = lin(0xc9cf45);
  return mergeGeometries([
    part(g, null, (x, y, z, out) => out.copy(ripe).lerp(green, clamp01((y + 0.25) * 4))),
    part(new THREE.CylinderGeometry(0.03, 0.03, 0.14, 4), at(0, -0.05, 0), lin(0x5a4533)),
    part(leafShape, at(0, 0, 0, 1.9, 0.6, 0, 0.5), lin(0x4d8a3f)),
  ]);
}

// ---------- Potted plants ----------
// Fern: fronds arching out of one crown, each a toothed strip. Fits a circle of radius R.
export function fern(R, H, seed) {
  const r = rng(seed), parts = [];
  const deep = lin(0x2f6a34), fresh = lin(0x69a84f);
  const n = 16;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.5, reach = R * (0.55 + r() * 0.4), rise = H * (0.55 + r() * 0.45), droop = 0.25 + r() * 0.5;
    const dx = Math.cos(a), dz = Math.sin(a), rows = [];
    for (let j = 0; j <= 8; j++) {
      const t = j / 8, out = reach * Math.sin(t * Math.PI / 2);
      const y = rise * (Math.sin(t * Math.PI * 0.6) - droop * t * t);
      // the leaflets: wide and narrow by turns, tapering to the tip
      const w = R * 0.16 * (1 - t) * (0.3 + 0.7 * Math.sin(Math.min(1, t * 4) * Math.PI / 2)) * (j % 2 ? 1 : 0.55);
      const c = deep.clone().lerp(fresh, t * 0.8 + r() * 0.2);
      const P = (s) => ({ p: new THREE.Vector3(dx * out - dz * w * s, y - Math.abs(s) * w * 0.25, dz * out + dx * w * s), c: s ? c : c.clone().multiplyScalar(0.8) });
      rows.push([P(-1), P(0), P(1)]);
    }
    parts.push(ribbon(rows));
  }
  return mergeGeometries(parts);
}

// Snake plant: stiff upright sword leaves, banded dark green with yellow edges.
// heights: one per blade. Stands on y = 0 (the soil) and fits a circle of radius 0.58.
export function snakePlant(heights, seed) {
  const r = rng(seed), parts = [];
  const edge = lin(0xd3c765), dark = lin(0x2c5a36), light = lin(0x5f9658);
  for (const [i, h] of heights.entries()) {
    const a = (i / heights.length) * Math.PI * 2, lean = 0.08 + r() * 0.2, twist = (r() - 0.5) * 1.4, phase = r() * 6;
    const rows = [];
    for (let j = 0; j <= 8; j++) {
      const t = j / 8, y = t * h, out = 0.12 + lean * t * t;
      const w = 0.12 * (0.7 + 0.3 * Math.sin(Math.min(1, t * 1.6) * Math.PI / 2)) * Math.min(1, (1 - t) / 0.3);
      const ta = a + Math.PI / 2 + twist * t; // which way the blade's flat faces
      const row = [];
      for (const s of [-1, -0.75, 0, 0.75, 1]) {
        const band = 0.5 + 0.5 * Math.sin(y * 7 + phase + s * 1.5) * (0.6 + 0.4 * fbm(y * 3 + i, s + seed, 2));
        const c = Math.abs(s) === 1 ? edge.clone() : dark.clone().lerp(light, band * 0.8);
        row.push({ p: new THREE.Vector3(Math.cos(a) * (out - Math.abs(s) * w * 0.3) + Math.cos(ta) * s * w, y, -Math.sin(a) * (out - Math.abs(s) * w * 0.3) - Math.sin(ta) * s * w), c });
      }
      rows.push(row);
    }
    parts.push(ribbon(rows));
  }
  return mergeGeometries(parts);
}

// A clay pot: tapered sides, a thick rim (radius r, never wider) and dark soil inside.
export function pot(r, h, clay = 0xb9603f) {
  const pts = [[0, 0], [0.72 * r, 0], [0.9 * r, h * 0.78], [r, h * 0.78], [r, h], [0.86 * r, h], [0.84 * r, h * 0.92], [0, h * 0.92]].map(([x, y]) => new THREE.Vector2(x, y));
  const base = lin(clay), soil = lin(0x3d2c20), chalk = lin(0xd9b9a4);
  return paint(new THREE.LatheGeometry(pts, 16), (x, y, z, out) => {
    const rad = Math.hypot(x, z);
    if (y > h * 0.9 && rad < 0.85 * r) return out.copy(soil).multiplyScalar(0.8 + 0.4 * fbm(x * 9, z * 9, 2));
    // water marks: chalky bloom low on the pot, blotchy all over
    out.copy(base).lerp(chalk, 0.45 * clamp01(1 - y / (h * 0.5)) * fbm(Math.atan2(z, x) * 3, y * 4, 3));
    out.multiplyScalar(0.85 + 0.3 * fbm(Math.atan2(z, x) * 2 + 9, y * 3, 2));
  });
}

// ---------- Hedge ----------
// A clipped hedge filling (never leaving) a w x h x d box that stands on y = 0: lumpy
// sides, rounded shoulders, sun-bleached on top and dark down in the stems.
export function hedge(w, h, d, seed) {
  const g = new THREE.BoxGeometry(w, h, d, Math.round(w * 1.5), 6, 3).translate(0, h / 2, 0);
  const p = g.attributes.position, hd = d / 2;
  const sun = lin(0x5d9647), shadeC = lin(0x2c5a2c), dry = lin(0x7c8f45), c = new THREE.Color();
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = fbm(x * 0.8 + seed, y * 1.1 + z * 0.9 + seed, 3), fine = fbm(x * 3.1, y * 3.1 + z * 2.3, 2);
    const t = y / h, edge = Math.abs(z) / hd;
    z *= 1 - 0.2 * n * edge - 0.12 * clamp01((t - 0.75) * 4) * edge; // dents, and shoulders rounded in
    if (t > 0.5) y -= h * 0.07 * (n + 0.5 * fine) * (0.4 + 0.6 * edge);
    p.setXYZ(i, x, y, z);
    c.copy(shadeC).lerp(sun, clamp01(t * 0.9 + 0.35 * n)).lerp(dry, 0.5 * clamp01(fbm(x * 0.25 + 3, seed, 2) * 2 - 0.9));
    c.multiplyScalar(0.8 + 0.4 * fine);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

// ---------- Lawn litter (all drawn two-sided, as batches of copies) ----------
// A tuft of lawn grass: short blades leaning out from one spot.
export function lawnTuft(seed, blades = 14) {
  const r = rng(seed), pos = [], col = [];
  const root = lin(0x2f5a25), tips = [lin(0x6f9e42), lin(0x86ad4c), lin(0x5f9038)];
  for (let i = 0; i < blades; i++) {
    const a = r() * Math.PI * 2, lean = 0.1 + r() * 0.45, h = 0.1 + r() * 0.14, w = 0.016;
    const dx = Math.cos(a), dz = Math.sin(a), ox = dx * r() * 0.09, oz = dz * r() * 0.09, tip = tips[i % 3];
    pos.push(ox - dz * w, 0, oz + dx * w, ox + dz * w, 0, oz - dx * w, ox + dx * lean * h, h, oz + dz * lean * h);
    col.push(root.r, root.g, root.b, root.r, root.g, root.b, tip.r, tip.g, tip.b);
  }
  return faceUp(tris(pos, col));
}

// A patch of clover: three-lobed leaves held just off the ground, each with its pale crescent.
export function clover(seed) {
  const r = rng(seed), pos = [], col = [];
  const green = lin(0x3a7330), pale = lin(0x6a9a55);
  for (let i = 0; i < 9; i++) {
    const cx = (r() - 0.5) * 0.5, cz = (r() - 0.5) * 0.5, y = 0.04 + r() * 0.05, turn = r() * 6, size = 0.035 + r() * 0.02;
    for (let k = 0; k < 3; k++) {
      const a = turn + k * Math.PI * 2 / 3, lx = cx + Math.cos(a) * size, lz = cz + Math.sin(a) * size;
      for (let s = 0; s < 8; s++) { // each lobe: a little fan
        const a0 = a + (s / 8) * Math.PI * 2, a1 = a + ((s + 1) / 8) * Math.PI * 2;
        pos.push(lx, y + 0.01, lz, lx + Math.cos(a1) * size, y, lz + Math.sin(a1) * size, lx + Math.cos(a0) * size, y, lz + Math.sin(a0) * size);
        col.push(pale.r, pale.g, pale.b, green.r, green.g, green.b, green.r, green.g, green.b);
      }
    }
  }
  return faceUp(tris(pos, col));
}

// A lawn daisy: white petals round a yellow middle, on a short stalk.
export function daisy(seed) {
  const r = rng(seed), pos = [], col = [];
  const white = lin(0xf7f4ea), blush = lin(0xe9d9d9), gold = lin(0xe8b930), stem = lin(0x5a8a3c);
  const h = 0.2, n = 10, R = 0.1;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 0.8) / n) * Math.PI * 2, am = (a0 + a1) / 2, lift = 0.015 + r() * 0.02;
    pos.push(Math.cos(a0) * 0.03, h, Math.sin(a0) * 0.03, Math.cos(a1) * 0.03, h, Math.sin(a1) * 0.03, Math.cos(am) * R, h + lift, Math.sin(am) * R);
    col.push(blush.r, blush.g, blush.b, blush.r, blush.g, blush.b, white.r, white.g, white.b);
  }
  for (let i = 0; i < 5; i++) { // the middle
    const a0 = (i / 5) * Math.PI * 2, a1 = ((i + 1) / 5) * Math.PI * 2;
    pos.push(0, h + 0.03, 0, Math.cos(a1) * 0.035, h + 0.005, Math.sin(a1) * 0.035, Math.cos(a0) * 0.035, h + 0.005, Math.sin(a0) * 0.035);
    for (let k = 0; k < 3; k++) col.push(gold.r, gold.g, gold.b);
  }
  pos.push(-0.008, 0, 0, 0.008, 0, 0, 0, h, 0, 0, 0, -0.008, 0, 0, 0.008, 0, h, 0); // stalk
  for (let k = 0; k < 6; k++) col.push(stem.r, stem.g, stem.b);
  return faceUp(tris(pos, col));
}

// A fallen leaf lying on the ground: a curled lens shape. (White, to be tinted per copy.)
export function fallenLeaf() {
  const pos = [], col = [], n = 5, L = 0.3, W = 0.1;
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n, w0 = Math.sin(t0 * Math.PI) * W, w1 = Math.sin(t1 * Math.PI) * W;
    const y0 = 0.01 + 0.05 * (t0 - 0.5) ** 2, y1 = 0.01 + 0.05 * (t1 - 0.5) ** 2; // ends curl up a touch
    const x0 = (t0 - 0.5) * L, x1 = (t1 - 0.5) * L;
    for (const s of [-1, 1]) pos.push(x0, y0, 0, x1, y1, 0, x1, y1 + 0.015, s * w1, x0, y0, 0, x1, y1 + 0.015, s * w1, x0, y0 + 0.015, s * w0);
    for (let k = 0; k < 12; k++) { const m = k % 3 === 0 || k === 1 || k === 4 ? 0.75 : 1; col.push(m, m, m); } // darker along the rib
  }
  return faceUp(tris(pos, col));
}

// Border flowers come in two meshes, so the bloom can be tinted and the greenery not.
// The plant: a stalk about 1 unit tall with a few leaves.
export function flowerStalk(seed) {
  const r = rng(seed);
  const parts = [part(new THREE.CylinderGeometry(0.012, 0.02, 1, 4).translate(0, 0.5, 0), null, lin(0x4f8440))];
  for (let i = 0; i < 4; i++) {
    const k = 0.26 + r() * 0.1;
    parts.push(part(leafShape, at(0, 0.08 + i * 0.16, 0, 0.9 + r() * 0.5, i * 2.4 + r(), 0, k * 0.45, k, k), lin(i % 2 ? 0x4d8a3f : 0x3f7a38)));
  }
  return faceUp(mergeGeometries(parts));
}
// The bloom that sits on top of it (at y = 1): a cup of white petals round a golden eye.
export function flowerHead() {
  const parts = [part(new THREE.IcosahedronGeometry(0.045, 0), at(0, 1.02, 0, 0, 0, 0, 1, 0.6, 1), lin(0xd9a520))];
  // two rings of narrow petals, the inner ring more upright; paler towards the tips
  for (let i = 0; i < 16; i++) {
    const inner = i % 2, len = inner ? 0.14 : 0.18;
    parts.push(part(leafShape, at(0, 1, 0, inner ? 0.75 : 1.2, (i / 16) * Math.PI * 2 + inner * 0.2, 0, len * 0.38, len, len),
      (x, y, z, out) => out.setRGB(1, 1, 1).multiplyScalar(0.8 + 0.2 * Math.min(1, Math.hypot(x, z) / len))));
  }
  return faceUp(mergeGeometries(parts));
}

// ---------- Hardware ----------
// A hanging chain: oval links, every other one turned side on. Runs from y = 0 up to y = len.
export function chain(len) {
  const link = new THREE.TorusGeometry(0.07, 0.02, 4, 6), n = Math.max(1, Math.round(len / 0.2)), step = len / n;
  const steel = lin(0x8d939a), parts = [];
  for (let i = 0; i < n; i++) parts.push(part(link, at(0, (i + 0.5) * step, 0, 0, i % 2 ? Math.PI / 2 : 0, 0, 1, step / 0.1, 1), steel));
  return mergeGeometries(parts);
}
