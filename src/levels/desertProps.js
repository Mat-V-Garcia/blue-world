import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../world.js';

// Natural-looking shapes for the desert: ribbed cacti, twiggy shrubs, broken rock, dry
// grass. Everything here is only for looks; the level's colliders stay in desert.js.
// Each builder returns ONE geometry with its colours baked into the vertices, so a whole
// plant is a single mesh.

// ---------- Noise ----------
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
export function noise2(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// 0..1, several sizes of blotch layered together
export function fbm(x, y, octaves = 4) {
  let sum = 0, amp = 0.5, norm = 0;
  for (let i = 0; i < octaves; i++) { sum += amp * noise2(x, y); norm += amp; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; amp *= 0.5; }
  return sum / norm;
}

// ---------- Materials ----------
// Takes some of the candy colour out of a painted texture (0 = as painted, 1 = grey), so
// the vertex colours can tint it like sun-bleached stone and sand.
export function muted(mat, amount, toward = null, even = 0) {
  // toward/even: also pull every colour part-way to one tone, which softens painted stripes
  const t = toward ? new THREE.Color(toward) : null;
  const evenOut = t ? `diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${t.r.toFixed(4)}, ${t.g.toFixed(4)}, ${t.b.toFixed(4)}), ${even.toFixed(3)});` : '';
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float mutedL = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(mutedL), ${amount.toFixed(3)});
      ${evenOut}`);
  };
  mat.customProgramCacheKey = () => `muted${amount}${toward}${even}`;
  return mat;
}

// ---------- Baking helpers ----------
const lin = (hex) => new THREE.Color(hex);
const mix = (a, b, t) => a.clone().lerp(b, t);

// Paint a geometry: color is a Color, or fn(x, y, z, out) that fills `out`.
export function paint(geo, color) {
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    if (typeof color === 'function') color(pos.getX(i), pos.getY(i), pos.getZ(i), c); else c.copy(color);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}
// One part of a merged prop: moved into place, painted, with the same attributes as the rest.
function part(geo, matrix, color) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (matrix) g.applyMatrix4(matrix);
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  if (!g.attributes.normal) g.computeVertexNormals();
  if (color) paint(g, color);
  for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name);
  return g;
}
const at = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(
  new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));

// ---------- Ribbed cactus stem ----------
// A pleated tube swept along a curve, closed by a dome at its far end.
// radius(u): how wide the stem is along its length (u = 0..1), as a multiple of R.
function ribbedStem(curve, R, { ribs = 12, depth = 0.16, rings = 14, radius = () => 1, valley, ridge }) {
  const len = curve.getLength(), dome = Math.min(0.45, R / len);
  const us = [];
  for (let i = 0; i < rings; i++) us.push((1 - dome) * i / (rings - 1));
  for (let i = 1; i <= 6; i++) us.push(1 - dome + dome * Math.sin(i / 6 * Math.PI / 2));
  const segs = ribs * 2, pos = [], col = [], uv = [], idx = [];
  const N = new THREE.Vector3(), B = new THREE.Vector3(), c = new THREE.Color();
  const T0 = curve.getTangentAt(0);
  N.set(1, 0, 0); if (Math.abs(T0.x) > 0.9) N.set(0, 0, 1);
  for (const [j, u] of us.entries()) {
    const P = curve.getPointAt(Math.min(1, u)), T = curve.getTangentAt(Math.min(1, u));
    N.addScaledVector(T, -N.dot(T)).normalize();
    B.crossVectors(N, T);
    const d = u <= 1 - dome ? 1 : Math.sqrt(Math.max(0.004, 1 - ((u - (1 - dome)) / dome) ** 2));
    const w = R * radius(u) * d;
    for (let s = 0; s <= segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const k = 1 - Math.abs(Math.sin(ribs * a / 2)); // 1 on a ridge, 0 down in a pleat
      const r = w * (1 - depth * (1 - k) * (0.4 + 0.6 * d)); // pleats fade out over the dome
      pos.push(P.x + (N.x * Math.cos(a) + B.x * Math.sin(a)) * r, P.y + (N.y * Math.cos(a) + B.y * Math.sin(a)) * r, P.z + (N.z * Math.cos(a) + B.z * Math.sin(a)) * r);
      c.copy(valley).lerp(ridge, k * k);
      col.push(c.r, c.g, c.b);
      uv.push(s / segs, u);
    }
    if (j > 0) for (let s = 0; s < segs; s++) {
      const p = (j - 1) * (segs + 1) + s, q = p + segs + 1;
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

const blob = new THREE.IcosahedronGeometry(1, 1);
const petal = new THREE.SphereGeometry(1, 8, 6);
// A saguaro bloom: a ring of waxy white petals round a yellow middle.
function bloom(parts, x, y, z, size) {
  parts.push(part(petal, at(x, y, z, 0, 0, 0, size, size * 0.35, size), lin(0xf6f1e2)));
  parts.push(part(petal, at(x, y + size * 0.25, z, 0, 0, 0, size * 0.5, size * 0.3, size * 0.5), lin(0xe8c34f)));
}

// Saguaro: a tall pleated trunk with arms that bend out and then up.
// arms: [{ side: 1 | -1, y, up }]  (same numbers the level always used)
export function saguaro(h, arms, seed) {
  const r = rng(seed);
  const valley = lin(0x3f5c38), ridge = lin(0x7c9a5c);
  const parts = [];
  const trunk = ribbedStem(new THREE.LineCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, h, 0)), 0.45, {
    ribs: 14, rings: 10, valley, ridge,
    radius: (u) => 0.86 + 0.14 * Math.sin(Math.min(1, u * 2.2) * Math.PI / 2) - 0.08 * u, // narrow foot, slight taper
  });
  parts.push(part(trunk));
  if (r() < 0.7) for (let i = 0, n = 2 + Math.floor(r() * 3); i < n; i++) {
    const a = r() * Math.PI * 2;
    bloom(parts, Math.cos(a) * 0.2, h - 0.04, Math.sin(a) * 0.2, 0.12 + r() * 0.04);
  }
  for (const arm of arms) {
    const s = arm.side, tilt = (r() - 0.5) * 0.5;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.1 * s, arm.y - 0.1, 0), new THREE.Vector3(0.7 * s, arm.y - 0.05, 0),
      new THREE.Vector3(1.15 * s, arm.y + 0.3, 0), new THREE.Vector3(1.2 * s + tilt * 0.3, arm.y + arm.up * 0.6, 0),
      new THREE.Vector3(1.2 * s + tilt * 0.5, arm.y + arm.up + 0.3, 0),
    ]);
    parts.push(part(ribbedStem(curve, 0.29, { ribs: 10, rings: 12, valley, ridge, radius: (u) => 0.8 + 0.2 * Math.min(1, u * 3) })));
    if (r() < 0.4) bloom(parts, 1.2 * s + tilt * 0.5, arm.y + arm.up + 0.28, 0, 0.11);
  }
  return mergeGeometries(parts);
}

// Barrel cactus: squat, deeply pleated, a crown of yellow flowers. Fits a 0.5 circle.
export function barrelCactus(seed) {
  const r = rng(seed), H = 0.7 + r() * 0.25;
  const parts = [part(ribbedStem(new THREE.LineCurve3(new THREE.Vector3(0, -0.05, 0), new THREE.Vector3(0, H, 0)), 0.42, {
    ribs: 16, depth: 0.22, rings: 8, valley: lin(0x40603f), ridge: lin(0xb7a565),
    radius: (u) => 0.78 + 0.22 * Math.sin(Math.min(1, u * 1.6) * Math.PI / 2),
  }))];
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2 + r();
    parts.push(part(petal, at(Math.cos(a) * 0.13, H - 0.02, Math.sin(a) * 0.13, 0, 0, 0, 0.07, 0.05, 0.07), lin(0xe9b93a)));
  }
  return mergeGeometries(parts);
}

// Prickly pear: flat pads growing out of each other, a few magenta fruit. Fits a 0.7 circle.
export function pricklyPear(seed) {
  const r = rng(seed), parts = [];
  const pad = new THREE.SphereGeometry(1, 12, 8);
  const greens = [lin(0x6f8f52), lin(0x7f9c5c), lin(0x5f8049)];
  const grow = (x, y, z, yaw, lean, size, depth) => {
    const m = at(x, y, z, 0, yaw, lean, size * 0.8, size, size * 0.2);
    const base = greens[Math.floor(r() * 3)];
    parts.push(part(pad, m, (px, py, pz, out) => out.copy(base).multiplyScalar(0.8 + 0.25 * Math.min(1, Math.max(0, (py - y) / size + 0.5)))));
    // the top of this pad, in the bush's space
    const top = new THREE.Vector3(0, 0.85, 0).applyMatrix4(m);
    if (depth > 0) for (let k = 0, n = 1 + Math.floor(r() * 2); k < n; k++) {
      grow(top.x, top.y + size * 0.55, top.z, yaw + (r() - 0.5) * 1.6, lean + (r() - 0.5) * 0.7, size * (0.7 + r() * 0.2), depth - 1);
    } else if (r() < 0.6) parts.push(part(petal, at(top.x, top.y + 0.05, top.z, 0, 0, 0, 0.055, 0.08, 0.055), lin(0xa63a63)));
  };
  for (let i = 0, n = 3; i < n; i++) {
    const a = i / n * Math.PI * 2 + r(), d = 0.12 + r() * 0.16;
    grow(Math.cos(a) * d, 0.2, Math.sin(a) * d, r() * Math.PI, (r() - 0.5) * 0.5, 0.24 + r() * 0.05, 1);
  }
  return mergeGeometries(parts);
}

// Sagebrush: grey woody stems fanning out of the sand, each ending in soft silvery-green
// tufts. Fits a 0.75 circle.
export function sagebrush(seed) {
  const r = rng(seed), parts = [];
  const bark = lin(0x6b5a4a);
  const leaves = [lin(0x8a9778), lin(0x9eaa8c), lin(0x76866a), lin(0xa9b196)];
  const stem = new THREE.CylinderGeometry(0.012, 0.03, 1, 5).translate(0, 0.5, 0);
  const tuft = (x, y, z, size) => {
    const base = leaves[Math.floor(r() * leaves.length)];
    parts.push(part(blob, at(x, y, z, r() * 3, r() * 3, 0, size, size * (0.7 + r() * 0.25), size),
      (px, py, pz, out) => out.copy(base).multiplyScalar(0.72 + 0.4 * Math.min(1, Math.max(0, (py - y) / size * 0.5 + 0.5)))));
  };
  const stems = 7 + Math.floor(r() * 3);
  for (let i = 0; i < stems; i++) {
    const yaw = i / stems * Math.PI * 2 + r() * 0.6, lean = 0.25 + r() * 0.65, len = 0.32 + r() * 0.26;
    parts.push(part(stem, at(0, 0, 0, lean, yaw, 0, 1, len, 1), bark));
    // end of this stem
    const ex = Math.sin(yaw) * Math.sin(lean) * len, ey = Math.cos(lean) * len, ez = Math.cos(yaw) * Math.sin(lean) * len;
    tuft(ex, ey + 0.04, ez, 0.15 + r() * 0.07);
    tuft(ex * 0.75 + (r() - 0.5) * 0.14, ey + 0.1 + r() * 0.08, ez * 0.75 + (r() - 0.5) * 0.14, 0.11 + r() * 0.06);
  }
  for (let i = 0; i < 4; i++) tuft((r() - 0.5) * 0.3, 0.3 + r() * 0.22, (r() - 0.5) * 0.3, 0.16 + r() * 0.08);
  return mergeGeometries(parts);
}

// Tumbleweed: a ball of thin dry twigs, each a bent arc.
export function tumbleweed(seed) {
  const r = rng(seed), parts = [];
  const straws = [lin(0xb39a6e), lin(0x9c8258), lin(0xc7b184)];
  for (let i = 0; i < 26; i++) {
    const twig = new THREE.TorusGeometry(0.42 + r() * 0.26, 0.011, 3, 12, Math.PI * (0.9 + r() * 1.1));
    parts.push(part(twig, at(0, 0, 0, r() * 6.3, r() * 6.3, r() * 6.3), straws[i % 3]));
  }
  return mergeGeometries(parts);
}

// A clump of dry grass: thin blades leaning out from one spot. Drawn two-sided.
export function grassTuft(seed) {
  const r = rng(seed), pos = [], col = [];
  const root = lin(0x8f7b4e), tip = lin(0xe0cf9a);
  for (let i = 0; i < 11; i++) {
    const a = r() * Math.PI * 2, lean = 0.1 + r() * 0.5, h = 0.22 + r() * 0.3, w = 0.014;
    const dx = Math.cos(a), dz = Math.sin(a), ox = dx * r() * 0.05, oz = dz * r() * 0.05;
    const tx = ox + dx * lean * h, tz = oz + dz * lean * h;
    // base is a little line across the blade's lean direction
    pos.push(ox - dz * w, 0, oz + dx * w, ox + dz * w, 0, oz - dx * w, tx, h, tz);
    col.push(root.r, root.g, root.b, root.r, root.g, root.b, tip.r, tip.g, tip.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  // blades are lit as if they faced up, so a clump doesn't flicker dark and light
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return g;
}

// ---------- Rock ----------
// A broken stone, about 1 unit in radius: a lumpy ball with a few flat faces sheared off.
export function rockChunk(seed, detail = 2) {
  const r = rng(seed);
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g, 1e-4);
  const cuts = [];
  for (let i = 0; i < 6; i++) {
    cuts.push({ n: new THREE.Vector3(r() - 0.5, (r() - 0.5) * 0.9, r() - 0.5).normalize(), d: 0.62 + r() * 0.3 });
  }
  const pos = g.attributes.position, p = new THREE.Vector3(), uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    p.multiplyScalar(0.88 + 0.24 * fbm(p.x * 1.6 + seed, p.y * 1.6 + p.z * 1.3 + seed * 0.7, 3));
    for (const c of cuts) { const over = p.dot(c.n) - c.d; if (over > 0) p.addScaledVector(c.n, -over); }
    pos.setXYZ(i, p.x, p.y, p.z);
    uv[i * 2] = Math.atan2(p.z, p.x) / (Math.PI * 2) + 0.5; uv[i * 2 + 1] = p.y * 0.5 + 0.5;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

// Weathering for a rock face: pale and dusty near the sand, dark streaks of desert
// varnish running down from the top, blotchy all over. (y is height above the rock's foot.)
export function weather(geo, height, seed = 0) {
  const dust = new THREE.Color().setRGB(1.0, 0.93, 0.8), stone = new THREE.Color().setRGB(0.95, 0.88, 0.8), varnish = new THREE.Color().setRGB(0.5, 0.4, 0.36);
  return paint(geo, (x, y, z, out) => {
    const t = Math.min(1, Math.max(0, y / height));
    const streak = fbm(x * 0.9 + seed, z * 0.9 + y * 0.05 + seed, 3); // tall thin streaks down the face
    const blotch = fbm(x * 0.5 + seed, z * 0.5 + y * 0.4, 3);
    out.copy(stone).lerp(varnish, Math.max(0, streak - 0.5) * 1.6 * (0.3 + 0.7 * t));
    out.lerp(dust, Math.max(0, 1 - t * 5) * 0.8);
    out.multiplyScalar(0.86 + 0.28 * blotch);
  });
}

// A block of stone for the arch: a box with its corners worn round and its faces roughened.
// Stays inside the box it is given, so the box colliders still fit.
export function wornBlock(w, h, d, seed) {
  const g = new THREE.BoxGeometry(w, h, d, Math.max(2, Math.round(w * 2)), Math.max(2, Math.round(h * 2)), Math.max(2, Math.round(d * 2)));
  const pos = g.attributes.position, hw = w / 2, hh = h / 2, hd = d / 2;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    // round the corners: squeeze the box towards a fat ellipse, along its two short sides
    const [u, v] = w >= h && w >= d ? [y / hh, z / hd] : h >= d ? [x / hw, z / hd] : [x / hw, y / hh];
    const s = 1 / Math.max(1, (u ** 4 + v ** 4) ** 0.25);
    const n = 0.9 + 0.1 * fbm(x * 0.9 + seed, y * 0.9 + z * 0.7 + seed, 3);
    if (w >= h && w >= d) { y *= s * n; z *= s * n; } else if (h >= d) { x *= s * n; z *= s * n; } else { x *= s * n; y *= s * n; }
    pos.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}
