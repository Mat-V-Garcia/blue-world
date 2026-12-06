import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../world.js';
import { fbm, paint } from './desertProps.js';

// Real-looking shapes for the shopping center: cars, palms, clay roof tiles, awnings,
// street furniture, and the painted markings on the ground. Everything here is only for
// looks; the level's colliders stay in mall.js, and every shape here fits inside them.
// Each builder returns ONE geometry with its colours baked into the vertices.

const lin = (hex) => new THREE.Color(hex);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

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
const box = (w, h, d, x, y, z, color) => part(new THREE.BoxGeometry(w, h, d), at(x, y, z), color);

// Loose flat-shaded triangles, for shapes no ready-made geometry fits. Points are [x, y, z].
// (Drawn two-sided, so which way a triangle winds does not matter.)
function soup() {
  const pos = [], col = [];
  const tri = (a, b, c, ca, cb = ca, cc = ca) => {
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    col.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
  };
  const quad = (a, b, c, d, ca, cb = ca, cc = cb, cd = ca) => { tri(a, b, c, ca, cb, cc); tri(a, c, d, ca, cc, cd); };
  const build = () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
    g.computeVertexNormals();
    return g;
  };
  return { tri, quad, build };
}
// A shape turned on a lathe: profile is [[radius, y], ...] from the bottom up.
function lathe(profile, segs, color) {
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.0001), y)), segs);
  return part(g, null, color);
}

// ---------- Weathered walls ----------
// Colours for a plastered box (a building, a planter): grime splashed up from the ground,
// rain streaks down from the top, sun-bleached blotches all over. The box is centred on
// its own middle, H tall.
export function weatherWalls(geo, H, seed = 0, strength = 1) {
  return paint(geo, (x, y, z, out) => {
    const up = y + H / 2, down = H / 2 - y;
    const blotch = fbm(x * 0.35 + seed, z * 0.35 + y * 0.3 + seed * 1.3, 3);
    const streak = fbm((x + z) * 1.3 + seed, y * 0.08 + seed, 3);
    let v = 0.9 + 0.14 * blotch;
    v -= strength * 0.2 * Math.max(0, 1 - up / 1.6);                       // dirt at the foot
    v -= strength * 0.16 * Math.max(0, streak - 0.5) * 2 * Math.max(0, 1 - down / (H * 0.6)); // streaks from the top
    out.setRGB(v, v * 0.985, v * 0.96);
  });
}

// ---------- Clay tile roof edge ----------
// Rows of half-round clay tiles sloping down off the roof edge, on a timber fascia with
// rafter ends. Runs along x from x0 to x1; y = 0 is the roof, z = 0 the wall, +z outward.
export function tileEave(x0, x1, seed) {
  const s = soup(), parts = [];
  const clay = [lin(0xa5492c), lin(0xb5582f), lin(0xc26a3e), lin(0x9c4127), lin(0xc98a62)];
  const TW = 0.52, n = Math.max(1, Math.round((x1 - x0) / TW)), tw = (x1 - x0) / n;
  const ZS = [-0.5, -0.1, 0.3, 0.7], slope = (z) => -0.03 - (z + 0.5) * 0.42;
  const us = [0, 0.12, 0.3, 0.5, 0.7, 0.88, 1], bump = (u) => 0.12 * Math.sin(u * Math.PI) ** 0.7;
  const c0 = new THREE.Color(), c1 = new THREE.Color();
  for (let j = 0; j < 3; j++) {
    const zb = ZS[j], zf = ZS[j + 1], yb = slope(zb), yf = slope(zf) + 0.07; // each row laps over the next
    for (let i = 0; i < n; i++) {
      const base = clay[Math.floor(hash(i + seed * 7, j) * clay.length)], xa = x0 + i * tw;
      for (let k = 0; k < 6; k++) {
        const ua = us[k], ub = us[k + 1], ha = bump(ua), hb = bump(ub);
        c0.copy(base).multiplyScalar(0.62 + 0.38 * Math.sin(ua * Math.PI));
        c1.copy(base).multiplyScalar(0.62 + 0.38 * Math.sin(ub * Math.PI));
        const A = [xa + ua * tw, yb + ha, zb], B = [xa + ub * tw, yb + hb, zb], C = [xa + ub * tw, yf + hb, zf], D = [xa + ua * tw, yf + ha, zf];
        s.quad(A, B, C, D, c0.clone(), c1.clone(), c1.clone(), c0.clone());
        // the open end of the tile
        s.quad(D, C, [C[0], yf - 0.07, zf], [D[0], yf - 0.07, zf], c0.clone().multiplyScalar(0.55));
      }
    }
  }
  parts.push(s.build());
  const wood = lin(0x5d4332), L = x1 - x0;
  parts.push(box(L, 0.4, 0.42, (x0 + x1) / 2, -0.7, 0.21, wood));
  for (let i = 0, m = Math.max(2, Math.round(L / 2.4)); i < m; i++) { // rafter ends
    parts.push(box(0.28, 0.3, 0.62, x0 + (i + 0.5) * L / m, -0.62, 0.33, lin(0x4a3528)));
  }
  return mergeGeometries(parts);
}

// ---------- Shop awning ----------
// A striped cloth awning: slopes out from the wall, with a scalloped flap along the front.
// Centred on x; top/bottom are heights; z = 0 is the wall, +z outward.
function awning(s, cx, w, top, bottom, depth, colA, colB) {
  const n = Math.max(3, Math.round(w / 0.85)), sw = w / n, yf = bottom + 0.32, x0 = cx - w / 2;
  const a = lin(colA), b = lin(colB);
  for (let i = 0; i < n; i++) {
    const c = i % 2 ? b : a, xa = x0 + i * sw, xb = xa + sw, xm = xa + sw / 2;
    const shade = c.clone().multiplyScalar(0.82);
    s.quad([xa, top, 0.04], [xb, top, 0.04], [xb, yf, depth], [xa, yf, depth], c, c, shade, shade);
    // flap: a strip, then a rounded tab
    s.quad([xa, yf, depth], [xb, yf, depth], [xb, yf - 0.16, depth], [xa, yf - 0.16, depth], shade);
    s.tri([xa, yf - 0.16, depth], [xb, yf - 0.16, depth], [xm, bottom, depth], shade);
  }
  for (const x of [x0, x0 + w]) s.tri([x, top, 0.04], [x, yf, 0.04], [x, yf, depth], a.clone().multiplyScalar(0.7)); // cheeks
}

// Everything that stands out from a shop front, as one mesh: the tile roof edge and an
// awning over each shop. W: width of the front; H: roof height; x runs along the front
// (left to right as you face it), z = 0 is the wall.
// awnings: [[left, right, top, bottom, colourA, colourB]] with left/right as 0..1 across the front.
export function shopFront(W, H, awnings, trimCut, seed) {
  const eave = tileEave(-(W + 0.6) / 2 + trimCut, (W + 0.6) / 2, seed).translate(0, H - 0.01, 0);
  const s = soup();
  for (const [u0, u1, top, bottom, colA, colB] of awnings) awning(s, ((u0 + u1) / 2 - 0.5) * W, (u1 - u0) * W, top, bottom, 1.5, colA, colB);
  return mergeGeometries([eave, s.build()]);
}

// ---------- Palm ----------
// A fan of feather fronds: young ones standing up in the middle, older ones arching out
// and down, and a few dead brown ones hanging against the trunk. Grows from y = 0.
export function palmCrown(seed) {
  const s = soup(), r = rng(seed);
  const frond = (yaw, elev, L, droop, deep, tip, stalk, W = 1.25) => {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), N = 13, P = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, d = L * t, rad = 0.4 + Math.cos(elev) * d, y = 0.35 + Math.sin(elev) * d - droop * L * t * t;
      P.push([cy * rad, y, sy * rad]);
    }
    const side = [-sy, 0, cy];
    for (let i = 0; i < N; i++) {
      const t = i / N, a = P[i], n = P[i + 1], hw = 0.05 * (1 - t) + 0.012;
      s.quad([a[0] - side[0] * hw, a[1], a[2] - side[2] * hw], [a[0] + side[0] * hw, a[1], a[2] + side[2] * hw],
        [n[0] + side[0] * hw, n[1], n[2] + side[2] * hw], [n[0] - side[0] * hw, n[1], n[2] - side[2] * hw], stalk);
      if (i === 0) continue;
      const f = [n[0] - a[0], n[1] - a[1], n[2] - a[2]], w = W * Math.sin(Math.PI * (0.1 + 0.86 * t)) ** 0.7;
      const b = [a[0] + f[0] * 0.6, a[1] + f[1] * 0.6, a[2] + f[2] * 0.6];
      for (const sgn of [-1, 1]) { // a leaflet either side, hanging a little
        const tipP = [a[0] + side[0] * w * sgn + f[0] * 0.9, a[1] - w * (0.4 + 0.2 * r()) + f[1] * 0.9, a[2] + side[2] * w * sgn + f[2] * 0.9];
        s.tri(a, b, tipP, deep, deep, tip);
      }
    }
    const e = P[N], p = P[N - 1];
    s.tri(p, [p[0] + side[0] * 0.1, p[1], p[2] + side[2] * 0.1], [e[0] + (e[0] - p[0]), e[1] + (e[1] - p[1]) - 0.1, e[2] + (e[2] - p[2])], deep, deep, tip);
  };
  const stalk = lin(0x9aa052);
  for (let i = 0; i < 6; i++) frond(i / 6 * 6.283 + r(), 0.95 + r() * 0.4, 3.8 + r() * 1.2, 0.22, lin(0x3f7a34), lin(0x86b04c), stalk, 1.0);
  for (let i = 0; i < 10; i++) frond(i / 10 * 6.283 + r() * 0.5, 0.3 + r() * 0.45, 5.4 + r() * 1.0, 0.42 + r() * 0.1, lin(0x2f6a30), lin(0x5f9a3e), stalk);
  for (let i = 0; i < 8; i++) frond(i / 8 * 6.283 + r() * 0.6, -0.15 + r() * 0.35, 5.2 + r() * 0.9, 0.45 + r() * 0.12, lin(0x35622e), lin(0x7e9a48), lin(0xa89a58));
  for (let i = 0; i < 5; i++) frond(i / 5 * 6.283 + r(), -1.0 - r() * 0.3, 2.4 + r() * 0.9, 0.08, lin(0x7a5d3a), lin(0xb0915c), lin(0x8a6c44), 0.7);
  return s.build();
}

// The ringed trunk: one scar for every frond it has ever dropped, wider at the foot.
// Never wider than the 0.6 collider.
export function palmTrunk(h, seed) {
  const rows = Math.round(h / 0.2);
  const g = new THREE.CylinderGeometry(1, 1, h, 10, rows, true).translate(0, h / 2, 0);
  const pos = g.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
  const pale = lin(0xa39078), dark = lin(0x6a5843), fresh = lin(0x7d6a44);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), row = Math.round(y / h * rows), ridge = row % 2;
    const rad = (0.33 + 0.22 * Math.exp(-y * 1.3) + 0.06 * smooth(h - 1.8, h, y)) * (ridge ? 1.06 : 0.95);
    pos.setXYZ(i, x * rad, y, z * rad);
    c.copy(ridge ? pale : dark).lerp(fresh, smooth(h - 3, h, y) * 0.7).multiplyScalar(0.85 + 0.3 * fbm(x * 3 + seed, y * 0.9 + z * 3, 2));
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

// Colours for the knob the fronds grow from: brown fibre and old frond stubs below,
// fresh green on top.
export function paintPalmHeart(geo) {
  const brown = lin(0x6e5a3a), stub = lin(0x8f7a4c), green = lin(0x5d7f3a);
  return paint(geo, (x, y, z, out) => {
    const a = Math.atan2(z, x);
    out.copy(Math.sin(a * 9 + y * 5) > 0 ? brown : stub).lerp(green, smooth(0.1, 0.7, y));
  });
}

// ---------- Leafy things ----------
// A lumpy ball of leaves, radius 1 at most (so it fits wherever a plain ball stood).
// Dark in the hollows and underneath, sunlit on top. The very top is left smooth.
export function canopy(seed, light = 0x6a973a, dark = 0x2c5528) {
  let g = new THREE.IcosahedronGeometry(1, 3);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g, 1e-4);
  const pos = g.attributes.position, col = new Float32Array(pos.count * 3), p = new THREE.Vector3(), c = new THREE.Color();
  const L = lin(light), D = lin(dark);
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const n = fbm(p.x * 2.6 + seed, p.y * 2.6 + p.z * 2.1 + seed * 0.7, 3);
    const k = 1 - 0.3 * Math.max(0, 0.75 - n) * (1 - smooth(0.8, 0.97, p.y));
    c.copy(D).lerp(L, Math.min(1, Math.max(0, (k - 0.82) / 0.18 * 0.6 + p.y * 0.45 + 0.1)));
    col.set([c.r, c.g, c.b], i * 3);
    pos.setXYZ(i, p.x * k, p.y * k, p.z * k);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
  g.computeVertexNormals();
  return g;
}

// A clipped hedge: a box with its edges rounded off and its faces uneven. Stays inside
// the box it is given.
export function hedge(w, h, d, seed) {
  const g = new THREE.BoxGeometry(w, h, d, Math.round(w * 2), 5, 5);
  const pos = g.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
  const L = lin(0x5c8a3a), D = lin(0x2f5327);
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const u = y / (h / 2), v = z / (d / 2);
    const round = 1 / Math.max(1, (Math.max(0, u) ** 4 + v ** 4) ** 0.25); // round the top edges only
    const n = fbm(x * 1.4 + seed, y * 1.7 + z * 1.5 + seed, 3);
    const k = 0.86 + 0.14 * n;
    if (y > -h / 2 + 0.01) y = -h / 2 + (y + h / 2) * (u > 0 ? round : 1) * k;
    z *= round * k;
    pos.setXYZ(i, x, y, z);
    c.copy(D).lerp(L, Math.min(1, Math.max(0, (n - 0.3) * 1.4 + u * 0.25)));
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

// A fallen leaf: a small flat pointed shape lying on the ground.
export function leaf() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 0, 0, 0.42, 1, 0.04, 0, -1, 0, 0, 1, 0.04, 0, 0, 0, -0.42], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(6).fill([0, 1, 0]).flat(), 3));
  return g;
}

// ---------- Orange tree ----------
// The trunk forks into branches that reach up into the leaves. Fits the 0.5 collider low down.
export function orangeTrunk() {
  const bark = (x, y, z, out) => out.set(0x6a5038).multiplyScalar(0.8 + 0.35 * fbm(x * 4, y * 2 + z * 4, 2));
  const parts = [part(new THREE.CylinderGeometry(0.3, 0.48, 3.4, 9, 6), at(0, 1.7, 0), bark)];
  for (let i = 0; i < 4; i++) {
    const yaw = i * 1.7 + 0.4, lean = 0.6 + (i % 2) * 0.25;
    parts.push(part(new THREE.CylinderGeometry(0.1, 0.22, 2.6, 6).translate(0, 1.3, 0), at(0, 2.9, 0, lean, yaw, 0), bark));
  }
  return mergeGeometries(parts);
}

// ---------- Stone and plaster ----------
// Square planter: a plastered wall round a bed of soil. Outer size w x h x w, foot at y = 0.
export function planterBox(w, h, seed) {
  const t = 0.3, parts = [];
  const wall = (x, y, z, out) => {
    const v = 0.86 + 0.16 * fbm(x * 1.2 + seed, y * 1.5 + z * 1.2, 3) - 0.16 * Math.max(0, 1 - y / 0.5);
    out.set(y > h - 0.16 ? 0xc9aa86 : 0xe2c9a6).multiplyScalar(v); // darker capping course
  };
  for (const [bw, bd, x, z] of [[w, t, 0, w / 2 - t / 2], [w, t, 0, -w / 2 + t / 2], [t, w - 2 * t, w / 2 - t / 2, 0], [t, w - 2 * t, -w / 2 + t / 2, 0]]) {
    parts.push(part(new THREE.BoxGeometry(bw, h, bd, Math.max(1, Math.round(bw * 2)), 4, Math.max(1, Math.round(bd * 2))), at(x, h / 2, z), wall));
  }
  const soil = new THREE.PlaneGeometry(w - 2 * t, w - 2 * t, 6, 6).rotateX(-Math.PI / 2);
  parts.push(part(soil, at(0, h - 0.09, 0), (x, y, z, out) => out.set(0x5a4332).multiplyScalar(0.8 + 0.4 * fbm(x * 2 + seed, z * 2, 2))));
  return mergeGeometries(parts);
}

// Round planter, the same idea. Radius r, foot at y = 0.
export function planterRound(r, h) {
  return lathe([[r, 0], [r, h - 0.16], [r, h], [r - 0.32, h], [r - 0.32, h - 0.09], [0, h - 0.09]], 28, (x, y, z, out) => {
    const d = Math.hypot(x, z);
    if (d < r - 0.3) out.set(0x5a4332).multiplyScalar(0.8 + 0.4 * fbm(x * 2, z * 2, 2));
    else out.set(y > h - 0.17 ? 0xc9aa86 : 0xe2c9a6).multiplyScalar(0.86 + 0.16 * fbm(x * 1.2, y * 1.5 + z * 1.2, 3) - 0.16 * Math.max(0, 1 - y / 0.5));
  });
}

const stone = (seed) => (x, y, z, out) => out.set(0xc9b392).multiplyScalar(0.82 + 0.24 * fbm(x * 1.3 + seed, y * 2 + z * 1.3, 3));
// Fountain basin: a moulded stone wall round the pool. Fits the 4.7 collider, 1.0 tall.
export function fountainBasin() {
  return lathe([[4.7, 0], [4.7, 0.14], [4.56, 0.22], [4.56, 0.76], [4.7, 0.86], [4.7, 1.0], [4.25, 1.0], [4.25, 0.9], [0, 0.9]], 40, (x, y, z, out) => {
    stone(3)(x, y, z, out);
    if (Math.hypot(x, z) < 4.3 && y < 0.95) out.set(0x3f8fb0); // the pool floor, seen through the water
    else out.multiplyScalar(1 - 0.18 * Math.max(0, 1 - y / 0.3));
  });
}
// Fountain column with its two bowls and cap, turned as one piece. bowls: [[radius, y]];
// y = 0 is the plaza, the column stands from 1.0 up to `top`.
export function fountainColumn(bowls, top) {
  const colR = (y) => 0.75 - 0.15 * (y - 1.0) / 4.2;
  const prof = [[0.75, 0.9]];
  for (const [r, by] of bowls) {
    const y0 = by - 0.2, y1 = by + 0.2;
    prof.push([colR(y0), y0], [r * 0.62, y0 + 0.1], [r * 0.93, y1 - 0.12], [r, y1 - 0.03], [r, y1], [r * 0.86, y1], [colR(y1) + 0.05, y1 - 0.1]);
  }
  prof.push([0.6, top - 0.32], [0.7, top - 0.3], [0.9, top - 0.08], [0.9, top], [0, top]);
  return lathe(prof, 20, (x, y, z, out) => {
    stone(9)(x, y, z, out);
    // water marks: darker and a little green under each bowl's rim
    for (const [, by] of bowls) if (y < by + 0.1 && y > by - 1.2) out.lerp(lin(0x8f9a78), 0.35 * (1 - (by + 0.1 - y) / 1.3));
  });
}

// ---------- Street furniture ----------
// Lamp post: a cast-iron column on a fluted foot, with a holder for the globe on top.
// 9.75 tall, never wider than the 0.3 collider. (The globe is its own mesh.)
export function lampPost() {
  const iron = (x, y, z, out) => out.set(0x2f3d3a).multiplyScalar(0.85 + 0.3 * fbm(x * 9, y * 0.8 + z * 9, 2));
  const parts = [lathe([[0.3, 0], [0.3, 0.35], [0.24, 0.45], [0.27, 0.6], [0.27, 1.0], [0.19, 1.2], [0.2, 1.35], [0.16, 1.5],
    [0.11, 9.2], [0.2, 9.3], [0.2, 9.4], [0.13, 9.45], [0.28, 9.72], [0.28, 9.76], [0, 9.76]], 10, iron)];
  return mergeGeometries(parts);
}

// Bin: a pebble-dash concrete tub with a dark metal hood. Fits the 0.9 collider, 2.6 tall.
export function bin() {
  return lathe([[0.78, 0], [0.8, 0.08], [0.88, 2.05], [0.9, 2.1], [0.9, 2.28], [0.82, 2.32], [0.6, 2.56], [0.42, 2.6], [0.38, 2.5], [0, 2.5]], 16, (x, y, z, out) => {
    if (y > 2.07) out.set(Math.hypot(x, z) < 0.45 ? 0x16201c : 0x2f4a3c);
    else out.set(0xb9ad98).multiplyScalar(0.8 + 0.35 * fbm(x * 7, y * 5 + z * 7, 2) - 0.2 * Math.max(0, 1 - y / 0.4));
  });
}

// Bench: timber slats on two iron frames. Same outline as the plain one it replaces
// (seat 5 x 1.6 at 1.2 to 1.5, back up to 2.9 at z = -0.75, frames at x = +-2.2).
export function bench(seed) {
  const r = rng(seed), parts = [];
  const slat = (w, h, d, x, y, z) => {
    const tone = 0.82 + r() * 0.3, k = r() * 9;
    parts.push(part(new THREE.BoxGeometry(w, h, d, 10, 1, 1), at(x, y, z), (px, py, pz, out) => out.set(0x94673f).multiplyScalar(tone * (0.85 + 0.25 * fbm(px * 2.5 + k, pz * 6 + py * 6, 2)))));
  };
  for (const z of [-0.6, -0.2, 0.2, 0.6]) slat(5, 0.13, 0.34, 0, 1.435, z);
  for (const y of [1.78, 2.25, 2.71]) slat(5, 0.36, 0.1, 0, y, -0.75);
  const iron = lin(0x2b2f2e);
  for (const sx of [-1, 1]) {
    const x = sx * 2.2;
    parts.push(box(0.2, 1.2, 0.2, x, 0.6, 0.55, iron), box(0.2, 1.2, 0.2, x, 0.6, -0.55, iron), box(0.2, 0.16, 1.4, x, 1.29, 0, iron));
    parts.push(box(0.2, 1.7, 0.14, x, 2.05, -0.71, iron), box(0.24, 0.08, 1.4, x, 0.04, 0, iron));
  }
  return mergeGeometries(parts);
}

// Café table, its two chairs and the umbrella pole, as one piece. Table top at 2.275 to
// 2.525; a chair either side at x = +-2.4, each inside its 1.1 x 1.6 x 1.1 box.
export function cafeSet() {
  const steel = lin(0x4c4a47), parts = [];
  const top = (x, y, z, out) => out.set(Math.hypot(x, z) > 1.2 ? 0x8f9295 : 0xeeebe2).multiplyScalar(0.92 + 0.12 * fbm(x * 3, z * 3, 2));
  parts.push(part(new THREE.CylinderGeometry(1.3, 1.3, 0.12, 24, 1), at(0, 2.465, 0), top));
  parts.push(part(new THREE.CylinderGeometry(1.26, 1.26, 0.13, 24, 1), at(0, 2.34, 0), lin(0x8f9295)));
  parts.push(lathe([[0.3, 0], [0.3, 0.06], [0.12, 0.2], [0.09, 2.2], [0.2, 2.28]], 8, steel));
  parts.push(part(new THREE.CylinderGeometry(0.07, 0.07, 4.9, 8), at(0, 4.85, 0), lin(0xcfccc4)));
  for (const s of [-1, 1]) {
    const cx = s * 2.4;
    parts.push(part(new THREE.CylinderGeometry(0.5, 0.5, 0.07, 14), at(cx, 0.88, 0), lin(0x6f6c68)));
    for (const [lx, lz] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) {
      parts.push(part(new THREE.CylinderGeometry(0.035, 0.035, 0.88, 5), at(cx + lx, 0.44, lz), steel));
    }
    // the back: a hoop on the side away from the table
    const bx = cx + s * 0.46;
    parts.push(part(new THREE.TorusGeometry(0.4, 0.035, 5, 10, Math.PI), at(bx, 1.17, 0, 0, Math.PI / 2, 0), steel));
    for (const z of [-0.4, 0, 0.4]) parts.push(part(new THREE.CylinderGeometry(0.03, 0.03, z ? 0.3 : 0.66, 5), at(bx, z ? 1.03 : 1.21, z), steel));
  }
  return mergeGeometries(parts);
}

// Umbrella: eight cloth panels, every other one a shade darker, with a pale flap round the
// rim. Same cone as before: rim radius 3.2 at y = 0, point at y = 1.
export function umbrella(color) {
  const s = soup(), a = lin(color), b = lin(color).multiplyScalar(0.8), flap = lin(0xf1e9d6), N = 8;
  const rim = (i, y) => [Math.cos(i / N * Math.PI * 2) * 3.2, y, Math.sin(i / N * Math.PI * 2) * 3.2];
  for (let i = 0; i < N; i++) {
    const c = i % 2 ? a : b;
    s.tri([0, 1, 0], rim(i, 0), rim(i + 1, 0), c, c.clone().multiplyScalar(0.9));
    s.quad(rim(i, 0), rim(i + 1, 0), rim(i + 1, -0.3), rim(i, -0.3), flap);
  }
  return s.build();
}

// ---------- Cars ----------
// A hatchback, nose towards +z, in two pieces so one shape can be painted any colour.
// It fits the colliders exactly: body 5.4 x 12 from 0.8 to 3.0, cabin to 5.0, wheels at
// (+-2.5, +-3.8). carBody is the paintwork (white, dusty along the sills).
export function carBody() {
  const s = soup(), W = new THREE.Color(1, 1, 1), D = new THREE.Color(0.7, 0.68, 0.64);
  // along the car: [z, half width, underside, top]
  const st = [[-5.8, 2.3, 1.2, 2.82], [-5.4, 2.62, 0.92, 2.97], [-3.85, 2.7, 0.8, 3.0], [2.65, 2.7, 0.8, 3.0], [5.1, 2.62, 0.9, 2.8], [5.8, 2.3, 1.2, 2.6]];
  const ring = ([z, w, yb, yt]) => [[-0.9 * w, yb, z], [-w, 1.9, z], [-0.92 * w, yt, z], [0.92 * w, yt, z], [w, 1.9, z], [0.9 * w, yb, z]];
  const tone = [D, W, W, W, W, D];
  for (let i = 0; i < st.length - 1; i++) {
    const A = ring(st[i]), B = ring(st[i + 1]);
    for (let k = 0; k < 6; k++) { const k2 = (k + 1) % 6; s.quad(A[k], B[k], B[k2], A[k2], tone[k], tone[k], tone[k2], tone[k2]); }
  }
  for (const end of [ring(st[0]), ring(st[st.length - 1])]) for (let k = 1; k < 5; k++) s.tri(end[0], end[k], end[k + 1], tone[0], tone[k], tone[k + 1]);
  // cabin: pillars and roof (the glass is part of the trim)
  const b = [[-2.36, 3, -3.8], [2.36, 3, -3.8], [2.36, 3, 2.6], [-2.36, 3, 2.6]], t = [[-2.08, 4.97, -3.45], [2.08, 4.97, -3.45], [2.08, 4.97, 1.85], [-2.08, 4.97, 1.85]];
  for (let k = 0; k < 4; k++) s.quad(b[k], b[(k + 1) % 4], t[(k + 1) % 4], t[k], W);
  s.quad(t[0], t[1], t[2], t[3], W);
  return s.build();
}
// Everything on a car that is not paintwork: glass, tyres, bumpers, lights.
export function carTrim() {
  const s = soup(), parts = [];
  const glassLow = lin(0x1d2e3d), glassHigh = lin(0x6f93ab);
  // a window set into a cabin face (corners: bottom-left, bottom-right, top-right, top-left)
  const pane = (bl, br, tr, tl, u0, u1, v0, v1, nrm) => {
    const pt = (u, v) => [0, 1, 2].map((k) => (bl[k] * (1 - u) + br[k] * u) * (1 - v) + (tl[k] * (1 - u) + tr[k] * u) * v + nrm[k] * 0.03);
    s.quad(pt(u0, v0), pt(u1, v0), pt(u1, v1), pt(u0, v1), glassLow, glassLow, glassHigh, glassHigh);
  };
  pane([-2.36, 3, 2.6], [2.36, 3, 2.6], [2.08, 4.97, 1.85], [-2.08, 4.97, 1.85], 0.06, 0.94, 0.1, 0.9, [0, 0.35, 0.94]);   // windscreen
  pane([2.36, 3, -3.8], [-2.36, 3, -3.8], [-2.08, 4.97, -3.45], [2.08, 4.97, -3.45], 0.08, 0.92, 0.2, 0.88, [0, 0.17, -0.98]); // rear
  for (const sx of [-1, 1]) for (const [u0, u1] of [[0.05, 0.45], [0.5, 0.93]]) {
    pane([sx * 2.36, 3, 2.6], [sx * 2.36, 3, -3.8], [sx * 2.08, 4.97, -3.45], [sx * 2.08, 4.97, 1.85], u0, u1, 0.14, 0.88, [sx * 0.99, 0.14, 0]);
  }
  parts.push(s.build());
  const rubber = lin(0x1d1d1f), alloy = lin(0xb4b8bc), dark = lin(0x2c2e31), side = Math.PI / 2;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    parts.push(part(new THREE.CylinderGeometry(1, 1, 0.78, 18), at(sx * 2.5, 1, sz * 3.8, 0, 0, side), rubber));
    parts.push(part(new THREE.CylinderGeometry(0.6, 0.6, 0.8, 12), at(sx * 2.5, 1, sz * 3.8, 0, 0, side), alloy));
    parts.push(part(new THREE.CylinderGeometry(0.2, 0.2, 0.82, 8), at(sx * 2.5, 1, sz * 3.8, 0, 0, side), dark));
    parts.push(part(new THREE.TorusGeometry(1.13, 0.1, 4, 10, Math.PI), at(sx * 2.56, 1, sz * 3.8, 0, side, 0), dark)); // wheel arch
  }
  for (const e of [-1, 1]) { // bumper and number plate (blank), each end
    parts.push(box(4.7, 0.5, 0.3, 0, 1.32, e * 5.8, dark), box(1.0, 0.36, 0.05, 0, 1.34, e * 5.97, lin(0xe6e2d2)));
  }
  parts.push(box(1.9, 0.4, 0.1, 0, 2.28, 5.8, lin(0x17181a)), box(3.0, 0.22, 0.1, 0, 1.76, 5.8, lin(0x17181a))); // grille
  for (const sx of [-1, 1]) {
    parts.push(box(1.0, 0.42, 0.14, sx * 1.55, 2.28, 5.8, lin(0xf3efd8)));   // headlight
    parts.push(box(0.8, 0.5, 0.14, sx * 1.7, 2.4, -5.8, lin(0xb3241f)));     // tail light
    parts.push(box(0.3, 0.22, 0.2, sx * 2.55, 2.88, 2.2, dark));              // mirror
    for (const z of [0.9, -2.2]) parts.push(box(0.08, 0.1, 0.5, sx * 2.6, 2.45, z, alloy)); // door handles
  }
  parts.push(box(1.6, 0.1, 0.1, 0, 2.5, -5.8, alloy));
  return mergeGeometries(parts);
}

// ---------- Painted pictures (drawn once, when the level is built) ----------
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const texture = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

// Everything painted or worn onto the ground, as one see-through picture laid over the
// whole lot (size x size, centred): parking bays, arrows, oil stains, cracks and tar,
// patched asphalt, the kerb stones and gutter round the sidewalks, grime on the paving.
// bays: [[x, z, length]]; onWalk(x, z): is this spot raised sidewalk?
export function groundMarkings(size, bays, onWalk, seed) {
  const N = 2048, k = N / size, [c, g] = canvas(N, N), r = rng(seed);
  const X = (x) => (x + size / 2) * k, Z = (z) => (z + size / 2) * k;
  const blot = (x, z, rad, color, alpha) => {
    const gr = g.createRadialGradient(X(x), Z(z), 0, X(x), Z(z), rad * k);
    gr.addColorStop(0, `rgba(${color},${alpha})`); gr.addColorStop(0.6, `rgba(${color},${alpha * 0.5})`); gr.addColorStop(1, `rgba(${color},0)`);
    g.fillStyle = gr; g.fillRect(X(x - rad), Z(z - rad), rad * 2 * k, rad * 2 * k);
  };
  const lot = () => { for (;;) { const x = (r() - 0.5) * size * 0.85, z = (r() - 0.5) * size * 0.85; if (!onWalk(x, z)) return [x, z]; } };
  // squares of newer, darker asphalt where the lot has been dug up and patched
  for (let i = 0; i < 7; i++) {
    const [x, z] = lot(), w = 4 + r() * 9, d = 3 + r() * 6;
    g.fillStyle = `rgba(38,38,42,${0.22 + r() * 0.16})`; g.fillRect(X(x), Z(z), w * k, d * k);
    g.strokeStyle = 'rgba(20,20,22,0.5)'; g.lineWidth = 1.5; g.strokeRect(X(x), Z(z), w * k, d * k);
  }
  // pale, worn lanes where the cars drive
  for (let i = 0; i < 60; i++) blot(-10 + r() * 70, -26 + (r() - 0.5) * 5, 3 + r() * 3, '205,200,190', 0.1);
  // cracks: wandering lines, some of them sealed with a stripe of black tar
  g.lineCap = g.lineJoin = 'round';
  for (let i = 0; i < 46; i++) {
    let [x, z] = lot(), a = r() * 6.283;
    const tar = r() < 0.35;
    g.strokeStyle = tar ? 'rgba(22,22,24,0.42)' : 'rgba(34,32,32,0.3)'; g.lineWidth = tar ? 2.2 : 0.9;
    g.beginPath(); g.moveTo(X(x), Z(z));
    for (let j = 0, n = 6 + r() * 14; j < n; j++) {
      a += (r() - 0.5) * 1.1; x += Math.cos(a) * (0.6 + r()); z += Math.sin(a) * (0.6 + r());
      if (onWalk(x, z)) break;
      g.lineTo(X(x), Z(z));
    }
    g.stroke();
  }
  // parking bays: white paint, scuffed thin where tyres cross it
  for (const [x, z, len] of bays) {
    g.fillStyle = 'rgba(244,241,230,1)'; g.fillRect(X(x - 0.2), Z(z - len / 2), 0.4 * k, len * k);
    g.globalCompositeOperation = 'destination-out';
    for (let j = 0; j < 9; j++) blot(x + (r() - 0.5) * 0.4, z + (r() - 0.5) * len, 0.15 + r() * 0.35, '0,0,0', 0.3 + r() * 0.3);
    g.globalCompositeOperation = 'source-over';
    // oil dripped where engines stand, and the dark of tyres turning in
    for (let j = 0, n = Math.floor(r() * 3); j < n; j++) blot(x + 4 + (r() - 0.5) * 1.5, z + 2.5 + (r() - 0.5) * 3, 0.4 + r() * 0.9, '16,14,14', 0.45 + r() * 0.3);
    blot(x + 4, z - 5.5 + r() * 11, 1.2 + r(), '30,30,32', 0.14);
  }
  // arrows painted in the driving lane
  const arrow = (x, z, dir) => {
    g.fillStyle = 'rgba(236,232,220,0.8)';
    g.beginPath();
    for (const [dx, dz] of [[-2.2, -0.3], [0.6, -0.3], [0.6, -0.95], [2.4, 0], [0.6, 0.95], [0.6, 0.3], [-2.2, 0.3]]) g.lineTo(X(x + dx * dir), Z(z + dz));
    g.fill();
    g.globalCompositeOperation = 'destination-out';
    for (let j = 0; j < 14; j++) blot(x + (r() - 0.5) * 4.5, z + (r() - 0.5) * 1.6, 0.2 + r() * 0.5, '0,0,0', 0.6);
    g.globalCompositeOperation = 'source-over';
  };
  arrow(50, -26, -1); arrow(10, -26, -1); arrow(34, 6, 1);
  // kerb stones along every sidewalk edge that meets the asphalt, and a gutter below them
  for (let x = -size / 2 + 0.25; x < size / 2; x += 0.5) for (let z = -size / 2 + 0.25; z < size / 2; z += 0.5) {
    const here = onWalk(x, z);
    const edge = [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].some(([dx, dz]) => onWalk(x + dx, z + dz) !== here);
    if (!edge) continue;
    const joint = (Math.round((x + z) * 2) % 8) === 0;
    g.fillStyle = here ? (joint ? 'rgba(150,144,132,1)' : `rgba(${205 + r() * 14 | 0},${198 + r() * 12 | 0},${184 + r() * 12 | 0},1)`) : 'rgba(150,148,142,0.55)';
    g.fillRect(X(x - 0.25) - 0.5, Z(z - 0.25) - 0.5, 0.5 * k + 1, 0.5 * k + 1);
    if (!here && r() < 0.5) blot(x + (r() - 0.5), z + (r() - 0.5), 0.5 + r() * 0.8, '60,52,40', 0.25); // dirt washed into the gutter
  }
  // the paving: grey grime in drifts, dark spots of old gum
  for (let i = 0; i < 260; i++) {
    const x = -62 + r() * 74, z = -32 + r() * 78;
    if (!onWalk(x, z)) continue;
    blot(x, z, 1.5 + r() * 4, '70,62,54', 0.05 + r() * 0.09);
    if (r() < 0.6) { g.fillStyle = 'rgba(40,36,34,0.5)'; g.beginPath(); g.arc(X(x + r() * 3), Z(z + r() * 3), 0.06 * k + r() * 1.2, 0, 6.3); g.fill(); }
  }
  return texture(c);
}

// The ground the markings lie on, as one sheet that steps up onto the sidewalks: a grid
// of 2-unit squares, each at its own ground height. Kerb lines fall on even numbers.
export function groundSheet(size, heightAt, lift) {
  const pos = [], uv = [], idx = [], step = 2;
  for (let x = -size / 2; x < size / 2; x += step) for (let z = -size / 2; z < size / 2; z += step) {
    const y = heightAt(x + step / 2, z + step / 2) + lift, i = pos.length / 3;
    for (const [dx, dz] of [[0, 0], [0, step], [step, step], [step, 0]]) {
      pos.push(x + dx, y, z + dz);
      uv.push((x + dx) / size + 0.5, 0.5 - (z + dz) / size);
    }
    idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(idx);
  return g;
}

// A band of painted Spanish tiles (made-up pattern), to wrap round the fountain and tower.
export function tileBand() {
  const [c, g] = canvas(128, 128);
  g.fillStyle = '#efe6d2'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#2f6f9a'; g.beginPath(); g.moveTo(64, 8); g.lineTo(120, 64); g.lineTo(64, 120); g.lineTo(8, 64); g.fill();
  g.fillStyle = '#e2b24a'; g.beginPath(); g.arc(64, 64, 26, 0, 6.3); g.fill();
  g.fillStyle = '#b5532f'; g.beginPath(); g.arc(64, 64, 11, 0, 6.3); g.fill();
  g.fillStyle = '#3f8a6a'; for (const [x, y] of [[0, 0], [128, 0], [0, 128], [128, 128]]) { g.beginPath(); g.arc(x, y, 22, 0, 6.3); g.fill(); }
  g.strokeStyle = '#8a7f6c'; g.lineWidth = 4; g.strokeRect(0, 0, 128, 128);
  const t = texture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

// An arched window with a dark timber frame and a sill, on a see-through background.
export function archWindow() {
  const [c, g] = canvas(128, 256);
  const arch = (inset) => { g.beginPath(); g.moveTo(inset, 232); g.lineTo(inset, 64); g.arc(64, 64, 64 - inset, Math.PI, 0); g.lineTo(128 - inset, 232); g.closePath(); };
  g.fillStyle = '#4a3426'; arch(4); g.fill();
  const gr = g.createLinearGradient(0, 0, 0, 232); gr.addColorStop(0, '#7fa3b8'); gr.addColorStop(1, '#22384a');
  g.fillStyle = gr; arch(14); g.fill();
  g.strokeStyle = '#4a3426'; g.lineWidth = 6;
  g.beginPath(); g.moveTo(64, 6); g.lineTo(64, 232); g.moveTo(14, 110); g.lineTo(114, 110); g.moveTo(14, 170); g.lineTo(114, 170); g.stroke();
  g.fillStyle = '#6a4a34'; g.fillRect(0, 232, 128, 16);
  g.fillStyle = 'rgba(60,45,30,0.25)'; g.fillRect(8, 248, 112, 8); // shadow under the sill
  return texture(c);
}

// A plastered wall with rows of plain windows, for the buildings far off beyond the hedge.
export function farWall() {
  const [c, g] = canvas(128, 128);
  g.fillStyle = '#e9dcc6'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = 'rgba(120,100,80,0.18)'; g.fillRect(0, 118, 128, 10);
  for (const x of [14, 56, 98]) { g.fillStyle = '#5b4636'; g.fillRect(x - 3, 37, 26, 50); g.fillStyle = '#34495c'; g.fillRect(x, 40, 20, 44); g.fillStyle = '#6f8fa3'; g.fillRect(x, 40, 20, 14); }
  const t = texture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

// ---------- Low planting (walk-through, like the desert's grass) ----------
// Agave: a rosette of thick blue-grey leaves, each a folded blade. Fits a 0.5 circle, 0.45 tall.
export function agave(seed) {
  const s = soup(), r = rng(seed), base = lin(0x5f8a7f), edge = lin(0x9fb7a2), tip = lin(0x8a6a3a);
  for (let i = 0; i < 16; i++) {
    const yaw = i * 2.4 + r() * 0.3, up = i < 5 ? 1.1 : i < 10 ? 0.75 : 0.4, L = 0.42 - (i < 5 ? 0.1 : 0) + r() * 0.08, w = 0.07;
    const dx = Math.cos(yaw), dz = Math.sin(yaw), sx = -dz, sz = dx;
    const out = Math.cos(up) * L, h = Math.sin(up) * L;
    const T = [dx * out, h, dz * out], M = [dx * out * 0.4, h * 0.45 + 0.03, dz * out * 0.4];
    s.tri([sx * w, 0, sz * w], M, [-sx * w, 0, -sz * w], base, edge, base);
    s.tri([sx * w, 0, sz * w], [M[0] + sx * w, M[1] - 0.02, M[2] + sz * w], T, base, edge, tip);
    s.tri([-sx * w, 0, -sz * w], [M[0] - sx * w, M[1] - 0.02, M[2] - sz * w], T, base, edge, tip);
  }
  return s.build();
}
// A clump of flowering ground cover (lantana, ice plant): low leaves with small bright
// flowers on top. Fits a 0.5 circle, 0.35 tall.
export function flowerClump(seed, flower) {
  const r = rng(seed), parts = [], leafG = new THREE.IcosahedronGeometry(1, 0), fl = lin(flower);
  for (let i = 0; i < 9; i++) {
    const a = r() * 6.283, d = r() * 0.3, sz = 0.11 + r() * 0.07;
    parts.push(part(leafG, at(Math.cos(a) * d, sz * 0.6, Math.sin(a) * d, r(), r(), 0, sz, sz * 0.7, sz), lin(0x3d6a2f).multiplyScalar(0.8 + r() * 0.4)));
  }
  for (let i = 0; i < 14; i++) {
    const a = r() * 6.283, d = r() * 0.34;
    parts.push(part(leafG, at(Math.cos(a) * d, 0.16 + r() * 0.12, Math.sin(a) * d, r(), r(), 0, 0.045), fl.clone().multiplyScalar(0.85 + r() * 0.3)));
  }
  return mergeGeometries(parts);
}
