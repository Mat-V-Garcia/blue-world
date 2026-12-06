import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toon, loadTexture, tiled } from '../materials.js';
import { setGround, buildSky, rng, contains } from '../world.js';
import { fbm, muted, paint } from './desertProps.js';
import {
  part, at as place, merge, leafyBall, treeWood, lemon, fern, snakePlant, pot as clayPot, hedge,
  lawnTuft, clover, daisy, fallenLeaf, flowerStalk, flowerHead, chain,
} from './yardProps.js';

// Level 3 — The Back Yard: the family's own back yard on a tidy, sunny day.
// Same scale as the shops: the lizard is ~1.6 long, so a chair is a climb and the
// swing set is a tower. +z is the far end (the green house and its porch), -x is the
// white house, +x is the fence. Kittens live here: they can't be beaten, only scared
// (push-ups) or fooled (drop the tail).

const X0 = -24, X1 = 24, Z0 = -46.6, Z1 = 46;   // where the lizard can go
const PORCH_Z = 40, PORCH_H = 0.4;              // the porch deck is one step up
export function groundHeight(x, z) { return z >= PORCH_Z ? PORCH_H : 0; }

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Small drawn textures, so the yard doesn't need image files yet.
function canvasTex(w, h, draw, rx = 1, ry = 1) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 8;
  return t;
}
// clean painted boards: horizontal (clapboard) or vertical (fence)
const boards = (base, line, vertical) => (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  g.strokeStyle = line; g.lineWidth = 3;
  for (let i = 0; i <= 4; i++) {
    const p = (i / 4) * (vertical ? w : h);
    g.beginPath();
    if (vertical) { g.moveTo(p, 0); g.lineTo(p, h); } else { g.moveTo(0, p); g.lineTo(w, p); }
    g.stroke();
  }
};
const speckle = (base, dots, n) => (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  const r = rng(7);
  for (let i = 0; i < n; i++) {
    g.fillStyle = dots[i % dots.length];
    g.fillRect(r() * w, r() * h, 2 + r() * 3, 2 + r() * 3);
  }
};
// soft blotches of one colour (stains, moss, damp)
const blotches = (g, w, h, r, n, color, size) => {
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, s = size * (0.4 + r());
    const grad = g.createRadialGradient(x, y, 0, x, y, s);
    grad.addColorStop(0, color); grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad; g.fillRect(x - s, y - s, s * 2, s * 2);
  }
};

// ---------- Drawn surfaces (grey, so a material's colour tints them) ----------
// wood grain running along the texture's width
const grainDraw = (g, w, h) => {
  g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, w, h);
  const r = rng(31);
  for (let i = 0; i < 70; i++) {
    const y = r() * h, c = 185 + Math.floor(r() * 60);
    g.strokeStyle = `rgb(${c},${c},${c})`; g.lineWidth = 0.8 + r() * 2.4;
    g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x * 0.025 + i) * 2.5);
    g.stroke();
  }
  for (let k = 0; k < 2; k++) { // knots
    const x = 40 + r() * (w - 80), y = 20 + r() * (h - 40);
    for (let j = 5; j > 0; j--) { g.strokeStyle = `rgba(110,110,110,${0.12 + 0.06 * j})`; g.lineWidth = 1.4; g.beginPath(); g.ellipse(x, y, j * 4, j * 1.5, 0, 0, Math.PI * 2); g.stroke(); }
  }
};
// porch deck: boards along the width with gaps, staggered butt joints and nail heads
const deckDraw = (g, w, h) => {
  grainDraw(g, w, h);
  const r = rng(5), rows = 11, bh = h / rows;
  for (let i = 0; i < rows; i++) {
    const y = i * bh, shade = 0.85 + r() * 0.25;
    g.fillStyle = `rgba(${shade > 1 ? 255 : 0},${shade > 1 ? 255 : 0},${shade > 1 ? 255 : 0},${Math.abs(1 - shade) * 0.6})`; g.fillRect(0, y, w, bh);
    g.fillStyle = 'rgba(40,30,25,0.75)'; g.fillRect(0, y, w, 3); // gap between boards
    const joint = r() * w;
    g.fillRect(joint, y, 2, bh);
    g.fillStyle = 'rgba(60,60,60,0.6)';
    for (const x of [joint - 6, joint + 7, (joint + w / 2) % w]) { g.fillRect(x, y + bh * 0.25, 2, 2); g.fillRect(x, y + bh * 0.7, 2, 2); }
  }
};
// basket weave (wicker stand, hammock pod)
const weaveDraw = (g, w, h) => {
  g.fillStyle = '#d8d2c4'; g.fillRect(0, 0, w, h);
  const s = w / 8;
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
    const x = i * s, y = j * s, across = (i + j) % 2;
    const grad = across ? g.createLinearGradient(x, y, x, y + s) : g.createLinearGradient(x, y, x + s, y);
    grad.addColorStop(0, '#9d9484'); grad.addColorStop(0.5, '#f2eee4'); grad.addColorStop(1, '#9d9484');
    g.fillStyle = grad; g.fillRect(x + 1, y + 1, s - 2, s - 2);
  }
};
// roof shingles: staggered rows with dark gaps
const shingleDraw = (g, w, h) => {
  g.fillStyle = '#d0d0d0'; g.fillRect(0, 0, w, h);
  const r = rng(9), rows = 8, rh = h / rows;
  for (let i = 0; i < rows; i++) {
    let x = (i % 2) * -16;
    while (x < w) {
      const sw = 22 + r() * 18, c = 160 + Math.floor(r() * 80);
      g.fillStyle = `rgb(${c},${c},${c})`; g.fillRect(x + 1, i * rh, sw - 2, rh - 2);
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x + 1, i * rh + rh - 5, sw - 2, 3);
      x += sw;
    }
  }
};
// a pane of glass: the sky reflected at the top, the dark room behind, a sheen, a curtain
const glassDraw = (g, w, h) => {
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#d5e4ec'); grad.addColorStop(0.4, '#93adbd'); grad.addColorStop(0.55, '#55697a'); grad.addColorStop(1, '#3b4853');
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,0.2)';
  g.beginPath(); g.moveTo(w * 0.2, 0); g.lineTo(w * 0.55, 0); g.lineTo(w * 0.1, h * 0.75); g.lineTo(0, h * 0.75); g.lineTo(0, h * 0.4); g.fill();
  g.fillStyle = 'rgba(236,230,216,0.55)'; g.fillRect(w * 0.84, 0, w * 0.16, h);
};
// leaves packed tight (the clipped hedge)
const leavesDraw = (g, w, h) => {
  g.fillStyle = '#7a7a7a'; g.fillRect(0, 0, w, h);
  const r = rng(13);
  for (let i = 0; i < 900; i++) {
    const c = 90 + Math.floor(r() * 150);
    g.fillStyle = `rgb(${c},${c},${c})`;
    g.beginPath(); g.ellipse(r() * w, r() * h, 3 + r() * 4, 1.5 + r() * 2, r() * Math.PI, 0, Math.PI * 2); g.fill();
  }
};

// inverted: the colour-flipped second visit, with the pebbles in new places
export async function build(scene, { inverted = false } = {}) {
  setGround({ height: groundHeight, radius: 60, bounds: { x0: X0, x1: X1, z0: Z0, z1: Z1 } });
  const [yardSky, grassTex, concreteTex, clapTex] = await Promise.all([
    loadTexture('sky-yard.jpg'), loadTexture('grass.jpg'), loadTexture('concrete.jpg'), loadTexture('clapboard.jpg'),
  ]);
  const skyTex = yardSky || await loadTexture('sky.jpg');
  // painted boards (Magnific clapboard), tinted by `color` and toned down; `upright` turns
  // them into vertical fence/shed boards. Falls back to drawn boards if the image is missing.
  const boarded = (color, rx, ry, upright, drawn, weathered = false) => {
    const map = tiled(clapTex, rx, ry);
    if (!map) return toon(0xffffff, { map: drawn, vertexColors: weathered });
    if (upright) { map.center.set(0.5, 0.5); map.rotation = Math.PI / 2; }
    return muted(toon(color, { map, vertexColors: weathered }), 0.3);
  };
  const sky = {}; // handles for the cat boss's sunset (this level ignores them)
  const horizonColor = await buildSky(scene, skyTex, sky);
  const rand = rng(23);
  const WHITE = new THREE.Color(1, 1, 1); // plain parts get white vertex colours, so any material can be used on them
  const detail = rng(77); // looks only: the layout keeps using `rand`, so nothing moves
  const colliders = [], solids = [];
  const add = (m, solid = true) => { m.traverse?.((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); scene.add(m); if (solid) solids.push(m); return m; };
  const boxCol = (x, z, hx, hz, bottom, top, climbable, angle = 0) => colliders.push({ type: 'box', x, z, hx, hz, angle, bottom, top, climbable });
  const circCol = (x, z, r, bottom, top, climbable, rAt) => colliders.push({ type: 'circle', x, z, r, bottom, top, climbable, ...(rAt && { rAt }) });
  // box mesh sitting on y0..y1
  const box = (w, h, d, mat, x, y0, z, solid = true) => {
    const m = new THREE.Mesh(paint(new THREE.BoxGeometry(w, h, d), WHITE), mat);
    m.position.set(x, y0 + h / 2, z);
    return add(m, solid);
  };
  const cyl = (rt, rb, h, mat, x, y0, z, solid = true, seg = 14) => {
    const m = new THREE.Mesh(paint(new THREE.CylinderGeometry(rt, rb, h, seg), WHITE), mat);
    m.position.set(x, y0 + h / 2, z);
    return add(m, solid);
  };
  // a merged, vertex-coloured mesh placed at (x, y, z)
  const mesh = (geo, mat, x = 0, y = 0, z = 0, solid = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    return add(m, solid);
  };
  // local (lx, lz) of something turned by rot about (x, z) -> world
  const at = (x, z, rot, lx, lz) => [x + lx * Math.cos(rot) + lz * Math.sin(rot), z - lx * Math.sin(rot) + lz * Math.cos(rot)];
  // one box of a merged prop: w x h x d centred on (x, y, z), turned ry, painted `tint`
  const slab = (w, h, d, x, y, z, tint = 1, ry = 0, segs = [1, 1, 1]) => part(new THREE.BoxGeometry(w, h, d, ...segs), place(x, y, z, 0, ry), new THREE.Color().setRGB(tint, tint, tint));
  const vary = (k = 0.18) => 1 - k / 2 + detail() * k;

  const grain = canvasTex(256, 256, grainDraw);
  const white = muted(toon(0xf1efe8), 0.2), cream = toon(0xeee4cf);
  const wood = muted(toon(0xa97a52, { map: grain, vertexColors: true }), 0.25), darkWood = muted(toon(0x7a5639, { map: grain, vertexColors: true }), 0.25);
  const iron = toon(0xe6e4de), metal = toon(0x4d4540), terracotta = toon(0xb86a48), leaf = toon(0x3f8a3c);
  const painted = muted(toon(0xf3f1ea, { map: grain, vertexColors: true }), 0.6); // white-painted wood
  const leafMat = toon(0xffffff, { vertexColors: true, side: THREE.DoubleSide });
  const plantMat = toon(0xffffff, { vertexColors: true });
  const dirt = new THREE.Color().setRGB(0.5, 0.42, 0.33);
  // Weathering for a painted wall (local coords, y centred): grime splashed up from the
  // ground, faint rain streaks down from the top, blotchy all over.
  const wallWear = (h, along, seed, grimeH = 1.2) => (x, y, z, out) => {
    const yy = y + h / 2, s = along(x, z);
    const blot = fbm(s * 0.35 + seed, yy * 0.35 + seed, 3), streak = fbm(s * 1.9 + seed, yy * 0.05 + seed, 3);
    out.setRGB(1, 1, 1).multiplyScalar(0.93 + 0.1 * blot);
    out.multiplyScalar(1 - 0.5 * Math.max(0, streak - 0.55) * Math.min(1, yy / h + 0.4));
    out.lerp(dirt, 0.55 * (1 - smooth(0.05, grimeH, yy + 0.5 * (blot - 0.5))));
  };

  // ---------- Ground: brick-banded patio, concrete path, lawn ----------
  // A ground patch with its own colour at every vertex (fn gets world x, z).
  const ground = (x0, x1, z0, z1, segX, segZ, mat, colorFn, y = 0) => {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, segX, segZ).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2);
    if (colorFn) paint(g, (x, _y, z, out) => colorFn(x, z, out));
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true; scene.add(m);
    return m;
  };
  // patio: pale concrete with curved terracotta-brick bands sweeping across it, worn and stained
  const patioTex = canvasTex(512, 1024, (g, w, h) => {
    if (concreteTex) { for (let y = 0; y < h; y += 256) for (let x = 0; x < w; x += 256) g.drawImage(concreteTex.image, x, y, 256, 256); }
    else speckle('#e9e4da', ['#dfd9cd', '#f1ede5'], 900)(g, w, h);
    const r = rng(17);
    blotches(g, w, h, r, 40, 'rgba(90,80,65,0.12)', 40);        // old stains
    g.strokeStyle = '#b97a60'; g.lineWidth = 26;
    for (let rad = 240; rad < 1400; rad += 235) { g.beginPath(); g.arc(-60, h + 80, rad, 0, Math.PI * 2); g.stroke(); }
    for (let rad = 240; rad < 1400; rad += 235) for (let a = -1.6; a < 0.1; a += 34 / rad) {
      // each brick a slightly different red, joints dark and a little mossy
      const cx = -60 + Math.cos(a + 17 / rad) * rad, cy = h + 80 + Math.sin(a + 17 / rad) * rad, c = r();
      g.fillStyle = c < 0.3 ? 'rgba(150,80,60,0.45)' : c < 0.6 ? 'rgba(205,150,120,0.3)' : 'rgba(120,70,55,0.25)';
      g.beginPath(); g.arc(cx, cy, 11, 0, Math.PI * 2); g.fill();
      g.strokeStyle = r() < 0.25 ? '#6f7448' : '#8a5444'; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(-60 + Math.cos(a) * (rad - 13), h + 80 + Math.sin(a) * (rad - 13)); g.lineTo(-60 + Math.cos(a) * (rad + 13), h + 80 + Math.sin(a) * (rad + 13)); g.stroke();
    }
    g.strokeStyle = 'rgba(70,60,50,0.55)'; g.lineWidth = 2; // saw-cut joints between the bands
    for (let y = 128; y < h; y += 256) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    blotches(g, w, h, r, 60, 'rgba(95,110,60,0.18)', 10);       // moss along the edges
  });
  const patioCol = (x, z, out) => {
    const n = fbm(x * 0.12 + 4, z * 0.12, 3);
    out.setRGB(1, 1, 1).multiplyScalar(0.9 + 0.14 * n);
    out.lerp(dirt, 0.4 * (1 - smooth(0, 1.6, x + 24 - 0.6 * n)) + 0.18 * smooth(0.6, 0.8, n)); // damp by the house wall
  };
  ground(X0, -5, -48, PORCH_Z, 19, 88, muted(toon(0xffffff, { map: patioTex, vertexColors: true }), 0.25), patioCol);
  // path: poured slabs with joints every four units, weeds and moss in the joints
  const pathTex = canvasTex(256, 256, (g, w, h) => {
    if (concreteTex) g.drawImage(concreteTex.image, 0, 0, w, h); else speckle('#dcd8cf', ['#d2cec4', '#e6e2da'], 260)(g, w, h);
    const r = rng(29);
    blotches(g, w, h, r, 6, 'rgba(90,80,65,0.14)', 50);
    g.fillStyle = 'rgba(60,55,48,0.75)'; g.fillRect(0, 0, w, 3);
    blotches(g, w, 6, r, 18, 'rgba(85,105,55,0.35)', 6);
    g.strokeStyle = 'rgba(70,64,56,0.5)'; g.lineWidth = 1.2; // a hairline crack
    g.beginPath(); let cx = r() * w, cy = 4; g.moveTo(cx, cy);
    while (cy < h * 0.6) { cx += (r() - 0.5) * 24; cy += 10 + r() * 14; g.lineTo(cx, cy); }
    g.stroke();
  }, 1, 22);
  const pathCol = (x, z, out) => {
    const n = fbm(x * 0.4 + 9, z * 0.15, 3), edge = Math.min(x + 5, -x);
    out.setRGB(1, 1, 1).multiplyScalar(0.9 + 0.12 * n);
    out.lerp(dirt, 0.35 * (1 - smooth(0, 0.5, edge)) + 0.1 * smooth(0.6, 0.85, n));
  };
  ground(-5, 0, -48, PORCH_Z, 10, 88, muted(toon(concreteTex ? 0xf2efe9 : 0xffffff, { map: pathTex, vertexColors: true }), 0.25), pathCol);
  // lawn: the painted grass gives the blades, the vertex colours give the colour: patchy,
  // dry in places, lush in the shade, worn to bare earth where feet and kittens scuff
  const WORN = [
    { x: 14, z: -4, rx: 2.4, rz: 0.9 }, { x: 14, z: -0.8, rx: 2.4, rz: 0.9 }, { x: 14, z: 3.8, rx: 1.4, rz: 1.8 }, // under the swings and glider
    { x: 12, z: 18.6, rx: 1.3, rz: 0.8 }, { x: 21.2, z: 22, rx: 1.2, rz: 1.1 },                                  // ladder foot, end of the slide
    { x: 4.5, z: 9, rx: 1.6, rz: 2.0 }, { x: 0.9, z: -36, rx: 0.8, rz: 3 },                                       // where the ride-on lives, a short cut off the path
  ];
  const lush = new THREE.Color().setRGB(0.42, 1.05, 0.24), dry = new THREE.Color().setRGB(0.9, 1.0, 0.32), shady = new THREE.Color().setRGB(0.3, 0.85, 0.24);
  const earth = new THREE.Color().setRGB(1.3, 0.78, 0.45);
  const wear = (x, z, m) => {
    let w = 0;
    for (const s of WORN) w = Math.max(w, 1 - smooth(0.45, 1, Math.hypot((x - s.x) / s.rx, (z - s.z) / s.rz) + 0.4 * (m - 0.5)));
    return w;
  };
  const lawnCol = (x, z, out) => {
    const patch = fbm(x * 0.07 + 3, z * 0.07 + 7), mottle = fbm(x * 0.45, z * 0.45, 3);
    out.copy(lush).lerp(dry, smooth(0.5, 0.75, patch));
    out.lerp(shady, 0.7 * (1 - smooth(0, 3.5, 23 - x)) + 0.5 * (1 - smooth(1.5, 5, Math.hypot(x - 9, z - 33)))); // by the fence, under the lemon tree
    out.multiplyScalar(0.86 + 0.26 * mottle);
    out.lerp(earth, wear(x, z, mottle));
  };
  ground(0, X1, -48, PORCH_Z, 72, 264, muted(toon(0xffffff, { map: tiled(grassTex, 6, 22) || canvasTex(128, 128, speckle('#6fb04f', ['#63a546', '#7aba58', '#69aa4a'], 500), 8, 28), vertexColors: true }), 0.85), lawnCol);
  // the neighbours' lawns, seen from the fence top: one big plain sheet under everything
  ground(-160, 160, -160, 160, 1, 1, muted(toon(0x7fa060, { map: tiled(grassTex, 80, 80) }), 0.6), null, -0.05);
  // little paved pad under the bench: square pavers, mossy joints
  const paverTex = canvasTex(256, 256, (g, w, h) => {
    const r = rng(37);
    g.fillStyle = '#4a4a40'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const c = 205 + Math.floor(r() * 35);
      g.fillStyle = `rgb(${c},${c - 4},${c - 12})`; g.fillRect(i * 128 + 4, j * 128 + 4, 120, 120);
    }
    blotches(g, w, h, r, 10, 'rgba(90,85,70,0.18)', 30);
    blotches(g, w, h, r, 30, 'rgba(80,105,50,0.4)', 5);
  }, 4, 4.5);
  ground(12, 20, -34.5, -25.5, 1, 1, muted(toon(0xe4dfd4, { map: paverTex }), 0.2), null, 0.02);
  // bare earth: a soft-edged brown decal over the lawn's worn spots, so the grass pattern stops there
  const earthTex = canvasTex(128, 128, (g, w, h) => {
    const r = rng(43);
    const grad = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    grad.addColorStop(0, 'rgba(126,98,72,0.95)'); grad.addColorStop(0.55, 'rgba(126,98,72,0.7)'); grad.addColorStop(1, 'rgba(126,98,72,0)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) { const c = 70 + Math.floor(r() * 80); g.fillStyle = `rgba(${c},${c - 10},${c - 25},0.6)`; g.fillRect(r() * w, r() * h, 2, 2); }
  });
  const earthMat = toon(0xffffff, { map: earthTex, transparent: true, depthWrite: false });
  for (const s of WORN) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(s.rx * 1.7, s.rz * 1.7), earthMat);
    m.rotation.x = -Math.PI / 2; m.position.set(s.x, 0.008, s.z); m.receiveShadow = true; scene.add(m);
  }

  // ---------- The white house (left) ----------
  const wallMesh = (w, h, d, segs, wearFn) => paint(new THREE.BoxGeometry(w, h, d, ...segs), wearFn);
  mesh(wallMesh(3, 14, 96, [1, 28, 96], wallWear(14, (x, z) => z, 3)),
    boarded(0xf0ece2, 12, 1.75, false, canvasTex(64, 64, boards('#fbfaf6', '#e3e0d8', false), 1, 14), true), -25.5, 7, 0);
  boxCol(-25.5, 0, 1.5, 48, -100, 14, false);
  box(4, 0.5, 96, toon(0xe2ded5), -25, 14, 0, false); // eave
  // gutter along the eave, and a downspout down to the brick edging
  const gutterShape = new THREE.Shape([[0, 0], [0.42, 0], [0.46, 0.38], [0.4, 0.38], [0.36, 0.06], [0.06, 0.06], [0.02, 0.38], [-0.04, 0.38]].map(([x, y]) => new THREE.Vector2(x, y)));
  const gutter = mesh(new THREE.ExtrudeGeometry(gutterShape, { depth: 96, bevelEnabled: false }), toon(0xdcd8ce), -23.5, 13.75, -48, false);
  gutter.castShadow = false;
  box(0.26, 13.6, 0.26, toon(0xdcd8ce), -23.85, 0.3, -45.6, false);
  box(0.3, 0.26, 0.6, toon(0xdcd8ce), -23.8, 0.3, -45.4, false); // the shoe at its foot
  // windows and a back door: trim, sills, glazing bars, glass with the sky in it
  const glass = toon(0xffffff, { map: canvasTex(128, 256, glassDraw) });
  const trimMat = muted(toon(0xf6f4ee, { vertexColors: true }), 0.2);
  // built facing +z in its own frame (wall face at z = 0), then turned to face `yaw`
  const opening = (x, y0, z, yaw, W, H, { cols = 2, rows = 2, split = false, door = null } = {}) => {
    const trim = [], leafParts = door ? [] : trim, g = new THREE.Group();
    const c = 0.32;                         // casing width
    trim.push(slab(W + c * 2, c * 1.3, 0.07, 0, y0 + H + c * 0.65, 0.035));       // head
    for (const s of [-1, 1]) trim.push(slab(c, H, 0.07, s * (W / 2 + c / 2), y0 + H / 2, 0.035));
    if (!door) trim.push(slab(W + c * 2 + 0.3, 0.16, 0.12, 0, y0 - 0.08, 0.06));  // sill
    const leaves = split ? [[-W / 4, W / 2], [W / 4, W / 2]] : [[0, W]];
    for (const [lx, lw] of leaves) {
      const panelH = door ? H * 0.38 : 0, gy0 = y0 + panelH, gh = H - panelH;
      const sash = 0.18;
      leafParts.push(slab(lw, sash, 0.06, lx, y0 + H - sash / 2, 0.03), slab(lw, sash, 0.06, lx, gy0 + sash / 2, 0.03));
      for (const s of [-1, 1]) leafParts.push(slab(sash, gh, 0.06, lx + s * (lw / 2 - sash / 2), gy0 + gh / 2, 0.03));
      for (let i = 1; i < cols; i++) leafParts.push(slab(0.07, gh, 0.05, lx - lw / 2 + (lw * i) / cols, gy0 + gh / 2, 0.035));
      for (let j = 1; j < rows; j++) leafParts.push(slab(lw, 0.07, 0.05, lx, gy0 + (gh * j) / rows, 0.035));
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(lw - sash * 2, gh - sash * 2), glass);
      pane.position.set(lx, gy0 + gh / 2, 0.02); g.add(pane);
      if (door) { // raised panels below the glass
        leafParts.push(slab(lw, panelH, 0.04, lx, y0 + panelH / 2, 0.02, 0.97));
        for (const s of [-1, 1]) leafParts.push(slab(lw * 0.36, panelH * 0.7, 0.06, lx + s * lw * 0.22, y0 + panelH / 2, 0.035, 0.93));
      }
    }
    const blotchy = (px, py, pz, out) => out.setRGB(1, 1, 1).multiplyScalar(0.94 + 0.08 * fbm(px * 2, py * 2, 2));
    for (const [list, mat] of door ? [[trim, trimMat], [leafParts, door]] : [[trim, trimMat]]) {
      const t = new THREE.Mesh(paint(merge(list), blotchy), mat);
      t.castShadow = true; g.add(t);
    }
    if (door) { // brass knob
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), toon(0xc9a24e));
      knob.position.set(W / 2 - 0.4, y0 + H * 0.45, 0.14); g.add(knob);
    }
    g.position.set(x, 0, z); g.rotation.y = yaw;
    scene.add(g);
    return g;
  };
  for (const wz of [-22, 12]) opening(-24, 3.2, wz, Math.PI / 2, 6.8, 5.8, { cols: 2, rows: 2, split: true });
  opening(-24, 0, -29.5, Math.PI / 2, 3.0, 6.9, { cols: 2, rows: 3, door: muted(toon(0x5b7186, { vertexColors: true }), 0.25) });
  // a doormat, a lantern by the door, and a hose coiled under its tap
  ground(-23.95, -22.6, -30.8, -28.2, 1, 1, toon(0x7a6450, { map: canvasTex(64, 64, weaveDraw, 4, 6) }), null, 0.015);
  box(0.22, 0.9, 0.5, metal, -23.89, 7.6, -27.4, false);
  const lamp = mesh(new THREE.BoxGeometry(0.36, 0.55, 0.36), toon(0xf3e6c4, { emissive: 0x5a4a28 }), -23.75, 7.75, -27.4, false);
  lamp.castShadow = false;
  box(0.16, 0.16, 0.3, toon(0x9a8f7d), -23.92, 1.8, -25.4, false); // tap
  const hoseParts = [];
  for (let i = 0; i < 4; i++) hoseParts.push(part(new THREE.TorusGeometry(0.62 - i * 0.04, 0.07, 6, 20), place(0, 0.07 + i * 0.1, 0, Math.PI / 2 + (detail() - 0.5) * 0.12, 0, (detail() - 0.5) * 0.12)));
  const run = new THREE.CatmullRomCurve3([[0.55, 0.38, 0.1], [0.6, 0.7, 0.35], [0.1, 1.5, 0.3], [-0.55, 1.85, 0.05], [-0.72, 1.88, 0]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  hoseParts.push(part(new THREE.TubeGeometry(run, 16, 0.07, 6))); // up to the tap
  mesh(merge(hoseParts), toon(0x3f8a4e), -23.1, 0, -25.4, false);

  // ---------- The fence (right): white boards, wide enough to walk along the top ----------
  // Boards with little gaps between them on two rails, a kickboard along the foot and a
  // cap board on top, all inside the fence's collider. Weathered: each board its own
  // shade, grey-green algae creeping up from the grass.
  const FENCE_H = 6;
  {
    const fence = [];
    const algae = new THREE.Color().setRGB(0.62, 0.68, 0.5);
    const BW = 0.55, GAP = 0.05;
    for (let z = -48 + BW / 2; z < 48; z += BW + GAP) {
      const g = new THREE.BoxGeometry(0.12, FENCE_H - 0.15, BW, 1, 8, 1);
      // grain runs up the board: turn its texture round, each board a different piece
      const uv = g.attributes.uv, pos = g.attributes.position, ou = detail(), ov = detail();
      for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getY(i) * 0.35 + ou, pos.getZ(i) * 0.5 + ov);
      const tint = vary(0.14), seed = detail() * 50;
      fence.push(part(g, place(23.1, (FENCE_H - 0.15) / 2, z), (x, y, _z, out) => {
        const yy = y;
        out.setRGB(tint, tint, tint).lerp(algae, 0.6 * (1 - smooth(0, 1.3, yy - 0.5 * fbm(seed, yy, 2))));
        out.multiplyScalar(1 - 0.15 * Math.max(0, fbm(seed + 3, yy * 0.3, 3) - 0.5));
      }));
    }
    for (const y of [1.2, 4.6]) fence.push(slab(0.25, 0.4, 96, 23.3, y, 0, 0.8));              // rails, seen through the gaps
    fence.push(slab(0.07, 0.45, 96, 23.03, 0.225, 0, 0.82, 0, [1, 1, 48]));                       // kickboard
    fence.push(slab(1, 0.15, 96, 23.5, FENCE_H - 0.075, 0, 0.98, 0, [1, 1, 48]));                 // cap
    mesh(merge(fence), muted(toon(0xe9e5da, { map: grain, vertexColors: true }), 0.35));
    mesh(new THREE.BoxGeometry(0.5, FENCE_H - 0.15, 96), toon(0x55604d), 23.74, (FENCE_H - 0.15) / 2, 0, false); // the neighbour's side
  }
  boxCol(23.5, 0, 0.5, 48, -100, FENCE_H, true);

  // ---------- Near end: brick edging and a clipped hedge ----------
  {
    const bricks = [];
    for (let x = -24 + 0.27; x < 24; x += 0.54) bricks.push(slab(0.5, 0.3, 0.58, x, 0.15, -46.3, vary(0.3)));
    mesh(merge(bricks), muted(toon(0xb5684a, { vertexColors: true }), 0.2));
  }
  boxCol(0, -46.3, 24, 0.3, -100, 0.3, false);
  mesh(hedge(48, 2.8, 1.4, 5), toon(0xffffff, { map: canvasTex(128, 64, leavesDraw, 30, 3), vertexColors: true }), 0, 0, -47.3);
  boxCol(0, -47.3, 24, 0.7, -100, 2.8, false);

  // ---------- Far end: the green house and its porch ----------
  const green = muted(toon(0xaacb8e), 0.25), orange = muted(toon(0xd88a4c), 0.2);
  box(48, PORCH_H, 8, muted(toon(0xb48d66, { map: canvasTex(512, 512, deckDraw, 6, 1) }), 0.2), 0, 0, 44); // porch deck (ground height does the step)
  mesh(wallMesh(52, 12, 2, [52, 24, 1], wallWear(12, (x) => x, 8, 1.6)),
    boarded(0xb2d496, 6.5, 1.5, false, canvasTex(64, 64, boards('#b9e290', '#a3cf7a', false), 1, 12), true), 0, 6, 47);
  boxCol(0, 47, 26, 1, -100, 12, false);
  box(52.4, 0.6, 2.4, orange, 0, 12, 47, false);            // trim band under the gable
  const gable = new THREE.Shape([new THREE.Vector2(-26.5, 0), new THREE.Vector2(26.5, 0), new THREE.Vector2(0, 9)]);
  const gableMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(gable, { depth: 2, bevelEnabled: false }), green);
  gableMesh.position.set(0, 12.6, 46); add(gableMesh, false);
  for (const s of [-1, 1]) { // orange barge boards along the roof edges
    const edge = new THREE.Mesh(new THREE.BoxGeometry(28.3, 0.7, 2.6), orange);
    edge.position.set(s * 13.25, 17.3, 47); edge.rotation.z = -s * Math.atan2(9, 26.5);
    add(edge, false);
  }
  // French doors and two windows on the house front
  opening(0, PORCH_H, 46, Math.PI, 7.6, 7.1, { cols: 3, rows: 4, split: true, door: trimMat });
  for (const wx of [-14, 14]) opening(wx, 3.4, 46, Math.PI, 5.4, 4.2, { cols: 2, rows: 2, split: true });
  // porch roof on four painted posts, with lattice under the front edge
  box(31, 0.4, 6.4, muted(toon(0xb06a43, { map: canvasTex(256, 128, shingleDraw, 8, 2) }), 0.2), 0, 8.6, 43.2);
  boxCol(0, 43.2, 15.5, 3.2, 8.6, 9.0, false);
  for (const px of [-14.5, -5, 5, 14.5]) {
    box(0.6, 8.6 - PORCH_H, 0.6, orange, px, PORCH_H, 40.5);
    boxCol(px, 40.5, 0.3, 0.3, -100, 8.6, false); // smooth painted posts
  }
  const lattice = canvasTex(64, 64, (g) => {
    g.clearRect(0, 0, 64, 64); g.strokeStyle = '#cf9e70'; g.lineWidth = 7;
    for (let i = -64; i <= 64; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.stroke(); g.beginPath(); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke(); }
  }, 22, 1);
  const lat = new THREE.Mesh(new THREE.PlaneGeometry(29, 1.3), new THREE.MeshBasicMaterial({ map: lattice, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide }));
  lat.position.set(0, 7.95, 40.5); scene.add(lat);
  // potted box balls on the porch: clay pots, clipped leafy balls
  const boxBall = leafyBall(21, { lumps: 20, sprigs: 60 });
  const pot = (x, z, r, h, plantR, base = groundHeight(x, z)) => {
    mesh(clayPot(r, h), plantMat, x, base, z);
    mesh(boxBall, leafMat, x, base + h + plantR * 0.7, z).scale.setScalar(plantR);
    circCol(x, z, Math.max(r, plantR), -100, base + h + plantR * 1.7, false);
  };
  pot(-9, 43.6, 0.75, 1.2, 0.95); pot(9, 43.6, 0.75, 1.2, 0.95); pot(19, 44, 0.9, 1.4, 1.1);

  // ---------- Gazebo on the patio (cream canopy) ----------
  const GX = -14, GZ = 0, GH = 6, EAVE = 8.4, RISE = 2.5;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    box(0.5, EAVE, 0.5, metal, GX + sx * GH, 0, GZ + sz * GH);
    boxCol(GX + sx * GH, GZ + sz * GH, 0.25, 0.25, -100, EAVE, true);
  }
  for (const s of [-1, 1]) {
    box(GH * 2 + 0.5, 0.4, 0.4, metal, GX, EAVE - 0.4, GZ + s * GH, false);
    box(0.4, 0.4, GH * 2 + 0.5, metal, GX + s * GH, EAVE - 0.4, GZ, false);
  }
  const HALF = GH + 0.5;
  {
    // a square fabric roof: sun-faded towards the peak, dusty seams down the four ridges
    const g = new THREE.ConeGeometry(HALF * Math.SQRT2, RISE, 32, 6, true);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), q = ((a % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2);
      const k = Math.cos(Math.PI / 4) / Math.cos(q - Math.PI / 4); // round -> square
      p.setX(i, x * k); p.setZ(i, z * k);
    }
    g.computeVertexNormals();
    paint(g, (x, y, z, out) => {
      const a = Math.atan2(z, x), q = ((a % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2), seam = Math.min(q, Math.PI / 2 - q);
      out.setRGB(1, 1, 1).multiplyScalar(0.92 + 0.1 * (y / RISE + 0.5));
      out.multiplyScalar(1 - 0.16 * (1 - smooth(0, 0.08, seam)) - 0.1 * Math.max(0, fbm(a * 4, y * 2, 3) - 0.5));
    });
    const canopy = mesh(g, toon(0xeee4cd, { side: THREE.DoubleSide, vertexColors: true }), GX, EAVE + RISE / 2, GZ);
    canopy.rotation.y = Math.PI / 4;
    // scalloped valance hanging round the edge
    const valTex = canvasTex(128, 32, (gg, w, h) => {
      gg.clearRect(0, 0, w, h); gg.fillStyle = '#ffffff'; gg.fillRect(0, 0, w, h * 0.45);
      for (let i = 0; i < 4; i++) { gg.beginPath(); gg.arc(i * 32 + 16, h * 0.45, 16, 0, Math.PI); gg.fill(); }
      gg.fillStyle = 'rgba(160,140,110,0.5)'; gg.fillRect(0, h * 0.4, w, 2);
    }, 6, 1);
    const valMat = toon(0xe9dfc8, { map: valTex, alphaTest: 0.5, side: THREE.DoubleSide });
    for (let i = 0; i < 4; i++) {
      const v = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, 0.7), valMat);
      const a = (i * Math.PI) / 2;
      v.position.set(GX + Math.sin(a) * HALF, EAVE - 0.35, GZ + Math.cos(a) * HALF); v.rotation.y = a;
      v.castShadow = true; scene.add(v);
    }
  }
  // walkable roof: square steps that follow the slope of the canopy up to the peak
  const TIERS = 14;
  let gazeboTop = EAVE;
  for (let i = 0; i < TIERS; i++) {
    gazeboTop = EAVE + RISE * (i + 0.5) / TIERS;
    const h = HALF * (1 - i / TIERS);
    boxCol(GX, GZ, h, h, gazeboTop - 0.1, gazeboTop, true);
  }

  // ---------- Patio furniture ----------
  // low table under the gazebo: the lizard fits underneath, a kitten doesn't
  const TX = -14, TZ = 0, TTOP = 1.25;
  {
    // slatted top on an apron, square legs: one mesh
    const t = [];
    for (let i = 0; i < 6; i++) t.push(slab(3.2, 0.12, 0.31, 0, 1.19, -0.9 + i * 0.36, vary()));
    for (const s of [-1, 1]) { t.push(slab(3.2, 0.13, 0.08, 0, 1.065, s * 1.06, 0.85), slab(0.08, 0.13, 2.2, s * 1.56, 1.065, 0, 0.85)); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) t.push(slab(0.2, 1.0, 0.2, sx * 1.4, 0.5, sz * 0.9, 0.9));
    mesh(merge(t), darkWood, TX, 0, TZ);
  }
  boxCol(TX, TZ, 1.6, 1.1, 1.0, TTOP, true);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    boxCol(TX + sx * 1.4, TZ + sz * 0.9, 0.1, 0.1, -100, 1.0, false);
  }
  cyl(0.5, 0.42, 0.06, toon(0xe4e8cf), TX + 0.5, TTOP, TZ - 0.2, false, 18);        // plate
  cyl(0.24, 0.2, 0.5, toon(0xc8483d), TX + 0.95, TTOP, TZ + 0.45, true, 12);       // red cup
  circCol(TX + 0.95, TZ + 0.45, 0.24, TTOP, TTOP + 0.5, false);

  // slatted garden chair: seat slats, a back of rails between two posts, four legs
  const chairGeo = (() => {
    const c = [];
    for (let i = 0; i < 5; i++) c.push(slab(2, 0.12, 0.35, 0, 1.19, -0.8 + i * 0.4, vary()));
    for (const s of [-1, 1]) c.push(slab(0.1, 0.13, 2, s * 0.95, 1.065, 0, 0.85), slab(2, 0.13, 0.1, 0, 1.065, s * 0.95, 0.85));
    for (const s of [-1, 1]) c.push(slab(0.22, 2.2, 0.25, s * 0.89, 2.35, -0.875, 0.9));
    for (let i = 0; i < 4; i++) c.push(slab(1.56, 0.3, 0.12, 0, 1.75 + i * 0.42, -0.875, vary()));
    c.push(slab(2, 0.22, 0.25, 0, 3.34, -0.875, 0.95));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) c.push(slab(0.2, 1.0, 0.2, sx * 0.85, 0.5, sz * 0.85, 0.9));
    return merge(c);
  })();
  const chair = (x, z, rot) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot;
    g.add(new THREE.Mesh(chairGeo, wood));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      boxCol(...at(x, z, rot, sx * 0.85, sz * 0.85), 0.1, 0.1, -100, 1.0, false, rot);
    }
    add(g);
    boxCol(x, z, 1, 1, 1.0, 1.25, true, rot);
    boxCol(...at(x, z, rot, 0, -0.875), 1, 0.125, 1.25, 3.45, true, rot);
  };
  chair(-20, -38, Math.PI * 0.25); chair(-16.5, -40, -Math.PI * 0.2);

  // big grey exercise ball: round, smooth, walk around it
  const BR = 1.8, BX = -19.5, BZ = -32.5;
  const ball = add(new THREE.Mesh(paint(new THREE.SphereGeometry(BR, 24, 16), (x, y, z, out) => out.setRGB(1, 1, 1).multiplyScalar(0.86 + 0.14 * smooth(-BR, BR, y) - 0.12 * (1 - smooth(0, 0.06, Math.abs(z))))), toon(0x8b9099, { vertexColors: true })));
  ball.position.set(BX, BR, BZ);
  circCol(BX, BZ, BR, -100, BR * 2, false, (y) => Math.sqrt(Math.max(0.04, BR * BR - (y - BR) * (y - BR))));

  // stone planter urn with a clipped shrub
  {
    const prof = [[0, 0], [0.75, 0], [0.75, 0.25], [0.45, 0.35], [0.36, 0.7], [0.48, 0.86], [0.74, 1.1], [0.9, 1.5], [0.97, 1.95], [1.0, 2.0], [1.0, 2.2], [0.88, 2.2], [0.86, 2.1], [0, 2.1]];
    const urn = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 20);
    paint(urn, (x, y, z, out) => out.setRGB(1, 1, 1).multiplyScalar(0.92 + 0.1 * fbm(Math.atan2(z, x) * 3, y * 2, 3)).lerp(dirt, 0.4 * (1 - smooth(0, 0.8, y))));
    mesh(urn, muted(toon(0xe6e1d6, { vertexColors: true }), 0.2), -22, 0, -43);
  }
  mesh(leafyBall(22, { lumps: 20, sprigs: 60 }), leafMat, -22, 3.0, -43).scale.setScalar(1.1);
  circCol(-22, -43, 1.1, -100, 4.1, false);

  // wicker plant stand by the path, with a fern
  cyl(0.9, 0.8, 1.8, muted(toon(0xc9b994, { map: canvasTex(64, 64, weaveDraw, 8, 3) }), 0.2), -6.6, 0, -30, true, 16);
  mesh(fern(1.0, 1.25, 4), leafMat, -6.6, 1.78, -30, false);
  circCol(-6.6, -30, 1.0, -100, 3.1, false);

  // hanging hammock chair on its stand, against the white house
  const HX = -21, HZ = 18;
  box(0.4, 0.2, 3.4, metal, HX, 0, HZ);                      // foot bar (low enough to step over)
  boxCol(HX, HZ, 0.2, 1.7, -100, 0.2, false);
  box(0.36, 7.4, 0.36, metal, HX - 1.6, 0, HZ);              // upright
  boxCol(HX - 1.6, HZ, 0.18, 0.18, -100, 7.4, false);
  box(2.6, 0.3, 0.3, metal, HX - 0.5, 7.1, HZ, false);       // arm
  cyl(0.03, 0.03, 2.9, cream, HX + 0.5, 4.2, HZ, false, 5); // rope
  const pod = add(new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), muted(toon(0xe7dcc6, { map: canvasTex(64, 64, weaveDraw, 10, 6) }), 0.2)));
  pod.scale.set(1.3, 1.5, 1.2); pod.position.set(HX + 0.5, 2.7, HZ);
  boxCol(HX + 0.5, HZ, 1.3, 1.2, 1.2, 4.2, false);

  // ---------- Lemon tree ----------
  const LX = 9, LZ = 33, LCY = 8, LTOP = LCY + 3.4;
  mesh(treeWood(LCY, 2.9, 0.55, 3), plantMat, LX, 0, LZ);
  circCol(LX, LZ, 0.55, -100, LTOP, true); // climb the trunk right up through the leaves
  {
    // the crown: a big ball of leaves with smaller ones round it, all inside the old dome
    const crown = leafyBall(11, { lumps: 26, sprigs: 90, tints: [0x2f6a2c, 0x3d7c35, 0x2a5e2a, 0x4a8a3c] });
    const cluster = (x, y, z, s) => { const m = mesh(crown, leafMat, LX + x, LCY + y, LZ + z, false); m.scale.set(s, s * 0.9, s); m.rotation.y = detail() * 6; };
    cluster(0, 0.3, 0, 3.0);
    cluster(0.3, 1.6, -0.2, 1.9);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + detail() * 0.5;
      cluster(Math.cos(a) * 2.3, -0.6 + (detail() - 0.5) * 1.4, Math.sin(a) * 2.3, 1.5 + detail() * 0.2);
    }
  }
  // ...and out onto the top: shallow steps that follow the dome of leaves
  for (const [r, drop] of [[1.2, 0], [2.0, 0.25], [2.7, 0.55], [3.2, 0.9]]) circCol(LX, LZ, r, LTOP - drop - 0.1, LTOP - drop, true);
  const lemonGeo = lemon(), lemonMat = toon(0xffffff, { vertexColors: true });
  {
    const hanging = new THREE.InstancedMesh(lemonGeo, lemonMat, 22), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let i = 0; i < 22; i++) {
      const a = rand() * Math.PI * 2, e2 = rand() * 1.0 - 0.45;
      q.setFromEuler(e.set((detail() - 0.5) * 0.4, detail() * 6, (detail() - 0.5) * 0.4));
      m.compose(new THREE.Vector3(LX + Math.cos(a) * 3.85 * Math.cos(e2), LCY + Math.sin(e2) * 3.3 + 0.25, LZ + Math.sin(a) * 3.85 * Math.cos(e2)), q, new THREE.Vector3(0.62, 0.62, 0.62));
      hanging.setMatrixAt(i, m);
    }
    hanging.castShadow = true; scene.add(hanging);
  }

  // ---------- Closed patio umbrella on its base ----------
  cyl(1.0, 1.1, 0.35, muted(toon(0xd9d4ca), 0.2), 3.5, 0, 27, true, 16);
  circCol(3.5, 27, 1.05, -100, 0.35, false);
  cyl(0.12, 0.12, 9.4, metal, 3.5, 0.35, 27, false, 8);
  {
    // furled canopy: eight soft folds gathered round the pole, a strap round its middle
    const g = new THREE.CylinderGeometry(0.2, 0.55, 5.2, 32, 6), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i)), k = 0.82 + 0.18 * Math.abs(Math.cos(4 * a + p.getY(i) * 0.25));
      p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
    }
    g.computeVertexNormals();
    paint(g, (x, y, z, out) => out.setRGB(1, 1, 1).multiplyScalar(0.8 + 0.25 * Math.abs(Math.cos(4 * Math.atan2(z, x) + y * 0.25))));
    mesh(merge([part(g), part(new THREE.TorusGeometry(0.4, 0.05, 4, 16), place(0, -0.4, 0, Math.PI / 2), new THREE.Color().setRGB(0.55, 0.5, 0.45))]),
      muted(toon(0x8a6b56, { vertexColors: true }), 0.2), 3.5, 4.2 + 2.6, 27);
  }
  circCol(3.5, 27, 0.55, -100, 9.75, false);

  // ---------- Playhouse on legs, with a ladder and a slide ----------
  const PX = 12, PZ = 22, DECK = 4.0, PROOF = 7.9;
  box(6, 0.25, 6, painted, PX, DECK - 0.25, PZ);
  boxCol(PX, PZ, 3, 3, DECK - 0.25, DECK, true);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    box(0.5, DECK - 0.25, 0.5, painted, PX + sx * 2.75, 0, PZ + sz * 2.75);
    boxCol(PX + sx * 2.75, PZ + sz * 2.75, 0.25, 0.25, -100, DECK - 0.25, false);
  }
  // low shelf between the legs: a crawl space only a lizard fits under
  box(5, 0.2, 5, muted(toon(0xe2dccf, { map: grain }), 0.4), PX, 0.8, PZ);
  boxCol(PX, PZ, 2.5, 2.5, 0.8, 1.0, true);
  // little house on the deck: three walls and a roof, open toward the ladder
  const wallMat = boarded(0xf7f4ec, 1, 0.5, false, canvasTex(64, 64, boards('#fdfcf8', '#e3e0d8', false), 1, 4));
  box(6, PROOF - 0.4 - DECK, 0.3, wallMat, PX, DECK, PZ + 2.85);
  boxCol(PX, PZ + 2.85, 3, 0.15, DECK, PROOF, false);
  for (const s of [-1, 1]) {
    // the fence-side wall is short, leaving a doorway onto the slide
    const len = s > 0 ? 2.0 : 5.2, wz = PZ + 3 - len / 2;
    box(0.3, PROOF - 0.4 - DECK, len, wallMat, PX + s * 2.85, DECK, wz);
    boxCol(PX + s * 2.85, wz, 0.15, len / 2, DECK, PROOF, false);
  }
  box(6.6, 0.4, 6.2, muted(toon(0x5c9a72, { map: canvasTex(256, 128, shingleDraw, 3, 3) }), 0.2), PX, PROOF - 0.4, PZ + 0.2);
  boxCol(PX, PZ + 0.2, 3.3, 3.1, PROOF - 0.4, PROOF, false);
  // ladder up the open side
  for (const s of [-1, 1]) box(0.2, DECK, 0.3, painted, PX + s * 0.9, 0, PZ - 3.2);
  for (let y = 0.7; y < DECK; y += 0.8) box(1.8, 0.16, 0.24, painted, PX, y, PZ - 3.2, false);
  boxCol(PX, PZ - 3.2, 1.0, 0.15, -100, DECK, true);
  // slide down the fence side: a chunky green wedge. A way down only: it is too steep and
  // slippery to walk up (the ladder is the way up).
  const SL = 6.5, SW = 1.6, SX0 = PX + 3;
  const wedge = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(SL, 0), new THREE.Vector2(0, DECK)]);
  const slideGeo = paint(new THREE.ExtrudeGeometry(wedge, { depth: SW, bevelEnabled: false }), (x, y, z, out) => out.setRGB(1, 1, 1).multiplyScalar(0.85 + 0.2 * y / DECK)); // faded where the sun hits
  const slide = add(new THREE.Mesh(slideGeo, toon(0x4f9b65, { vertexColors: true })));
  slide.position.set(SX0, 0, PZ - SW / 2);
  const STEPS = 16; // small steps that follow the slope (each well under the lizard's step height)
  for (let i = 0; i < STEPS; i++) {
    const w = SL / STEPS;
    boxCol(SX0 + (i + 0.5) * w, PZ, w / 2, SW / 2, -100, DECK * (1 - (i + 0.5) / STEPS), false);
  }

  // ---------- Swing set: white A-frame, two swings and the green glider ----------
  const WX = 14, WZ = 0, BEAM = 9, SPREAD = 3.2, WHALF = 7;
  const tube = muted(toon(0xeeebe4), 0.2);
  const beam = add(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, WHALF * 2 + 0.6, 12), tube), false);
  beam.rotation.x = Math.PI / 2; beam.position.set(WX, BEAM - 0.2, WZ);
  const legLen = Math.hypot(SPREAD, BEAM), lean = Math.atan2(SPREAD, BEAM);
  for (const sz of [-1, 1]) for (const sx of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, legLen, 12), tube);
    leg.position.set(WX + sx * SPREAD / 2, BEAM / 2, WZ + sz * WHALF); leg.rotation.z = sx * lean;
    add(leg);
    // the leg leans, so its collider is a short stack that steps inward as it rises
    for (let k = 0; k < 4; k++) {
      const y0 = k * 1.5, mid = (y0 + 0.75) / BEAM;
      boxCol(WX + sx * SPREAD * (1 - mid), WZ + sz * WHALF, 0.32, 0.25, k ? y0 : -100, y0 + 1.5, false);
    }
  }
  const steel = toon(0x9aa0a8);
  const SEAT = 1.35;
  // a belt seat that sags a little in the middle
  const seatGeo = (() => {
    const g = new RoundedBoxGeometry(1.6, 0.13, 0.6, 2, 0.05), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const t = p.getX(i) / 0.8; p.setY(i, p.getY(i) - 0.05 * (1 - t * t)); }
    g.computeVertexNormals();
    return g;
  })();
  const chainGeo = chain(BEAM - 0.4 - SEAT);
  const swing = (z) => {
    mesh(seatGeo, toon(0x2f2d2c), WX, SEAT - 0.07, z);
    boxCol(WX, z, 0.8, 0.3, SEAT - 0.15, SEAT, true);
    for (const s of [-1, 1]) mesh(chainGeo, steel, WX + s * 0.7, SEAT - 0.02, z, false);
  };
  swing(WZ - 4); swing(WZ - 0.8);
  // glider: two little seats facing each other
  const GLZ = WZ + 3.8, glider = muted(toon(0x3a8a66), 0.15);
  box(1.3, 0.25, 2.8, glider, WX, 1.0, GLZ);
  for (const s of [-1, 1]) box(1.3, 1.1, 0.25, glider, WX, 1.25, GLZ + s * 1.27);
  boxCol(WX, GLZ, 0.65, 1.4, 1.0, 2.35, false);
  const gliderChain = chain(BEAM - 0.4 - 2.35);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) mesh(gliderChain, steel, WX + sx * 0.55, 2.35, GLZ + sz * 1.27, false);

  // ---------- Green ride-on toy on the lawn ----------
  const RX = 4.5, RZ = 9, toyGreen = muted(toon(0x58b060), 0.15), rubber = toon(0x2f3336);
  box(1.5, 0.9, 2.4, toyGreen, RX, 0.4, RZ);
  box(1.1, 0.5, 0.9, toyGreen, RX, 1.3, RZ - 0.6);
  box(1.3, 0.2, 0.2, rubber, RX, 1.9, RZ + 0.8, false);
  box(0.16, 0.7, 0.16, rubber, RX, 1.3, RZ + 0.8, false);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const w = add(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 12), rubber), false);
    w.rotation.z = Math.PI / 2; w.position.set(RX + sx * 0.8, 0.42, RZ + sz * 0.8);
  }
  boxCol(RX, RZ, 0.95, 1.2, -100, 1.3, false);
  boxCol(RX, RZ - 0.6, 0.55, 0.45, 1.3, 1.8, false);

  // ---------- Wagon wheel leaning on the fence, and a sunburst ornament ----------
  const KX = 22.75, KZ = 4, KR = 2.4, KTOP = KR * 2 + 0.2;
  const oldWood = muted(toon(0x9a8068, { map: grain }), 0.35);
  const rim = add(new THREE.Mesh(new THREE.TorusGeometry(KR, 0.2, 8, 32), oldWood));
  rim.rotation.y = Math.PI / 2; rim.position.set(KX, KR + 0.2, KZ);
  const tyre = add(new THREE.Mesh(new THREE.TorusGeometry(KR + 0.12, 0.09, 6, 32), toon(0x4a4440)), false); // iron tyre
  tyre.rotation.y = Math.PI / 2; tyre.position.set(KX, KR + 0.2, KZ);
  for (let i = 0; i < 6; i++) {
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, KR * 2, 6), oldWood);
    sp.position.set(KX, KR + 0.2, KZ); sp.rotation.x = (i / 6) * Math.PI; add(sp, false);
  }
  const hub = add(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.3, 12), oldWood), false);
  hub.rotation.z = Math.PI / 2; hub.position.set(KX, KR + 0.2, KZ);
  boxCol(KX, KZ, 0.25, 1.3, -100, KTOP, true);
  // the rim curves down either side of the top: lower steps cover the rest of the wheel
  for (const s of [-1, 1]) {
    boxCol(KX, KZ + s * 1.65, 0.25, 0.35, -100, KTOP - 0.75, true);
    boxCol(KX, KZ + s * 2.3, 0.25, 0.3, -100, KTOP - 1.7, true);
  }
  {
    // metal sunburst: a disc with rays, a bit of rust
    const parts = [part(new THREE.CylinderGeometry(0.55, 0.55, 0.08, 16))];
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; parts.push(part(new THREE.BoxGeometry(0.07, 0.05, 0.6), place(Math.sin(a) * 0.8, 0, Math.cos(a) * 0.8, 0, a, 0))); }
    const sun = mesh(paint(merge(parts), (x, y, z, out) => out.setRGB(1, 1, 1).lerp(new THREE.Color().setRGB(0.9, 0.55, 0.3), 0.5 * Math.max(0, fbm(y * 3, z * 3, 2) - 0.45))), toon(0x6d7b85, { vertexColors: true }), 22.96, 4.2, -9, false);
    sun.rotation.z = Math.PI / 2;
  }

  // ---------- Shed, mailbox, snake plants, bench, bike (near right corner) ----------
  const SHX = 18, SHZ = -41, SHTOP = 6.9;
  mesh(wallMesh(8, SHTOP - 0.4, 7, [8, 13, 7], wallWear(SHTOP - 0.4, (x, z) => x + z, 11, 0.9)),
    boarded(0xbfd2bb, 1, 0.8, true, canvasTex(64, 64, boards('#cfe6cf', '#b9d6ba', true), 8, 1), true), SHX, (SHTOP - 0.4) / 2, SHZ);
  box(8.3, 0.4, 7.3, muted(toon(0x6f7270, { map: canvasTex(256, 128, shingleDraw, 3, 3) }), 0.2), SHX, SHTOP - 0.4, SHZ);
  boxCol(SHX, SHZ, 4, 3.5, -100, SHTOP, true);
  {
    // ledged-and-braced door with a strap hinge
    const d = [slab(0.08, 5, 2.6, 0, 2.5, 0, 0.95)];
    for (const y of [0.8, 4.2]) d.push(slab(0.06, 0.4, 2.4, -0.06, y, 0, 0.88));
    const brace = Math.atan2(3.4, 2.2);
    d.push(part(new THREE.BoxGeometry(0.06, 0.35, Math.hypot(3.4, 2.2)), place(-0.06, 2.5, 0, brace, 0, 0), new THREE.Color().setRGB(0.88, 0.88, 0.88)));
    mesh(merge(d), muted(toon(0xf4f1e8, { map: grain, vertexColors: true }), 0.5), SHX - 4.03, 0, SHZ, false);
  }
  box(0.12, 0.3, 0.3, toon(0x6d7b85), SHX - 4.1, 2.4, SHZ + 0.9, false); // handle
  // mailbox on a post
  const MX = 12.2, MZ = -36.2;
  box(0.36, 3.2, 0.36, painted, MX, 0, MZ);
  box(0.9, 0.9, 1.7, white, MX, 3.2, MZ);
  boxCol(MX, MZ, 0.45, 0.85, -100, 4.1, false);
  box(0.06, 0.5, 0.4, toon(0xc8483d), MX + 0.48, 3.8, MZ + 0.4, false); // little red flag
  // snake plants in clay pots on stools, lined up along the fence
  const snakePot = clayPot(0.6, 1.0);
  const snakePlantAt = (x, z, stool) => {
    let y = 0;
    if (stool) { box(1.3, stool, 1.3, darkWood, x, 0, z); y = stool; }
    mesh(snakePot, plantMat, x, y, z);
    const heights = [];
    for (let i = 0; i < 7; i++) heights.push(2.2 + rand() * 1.2);
    mesh(snakePlant(heights, Math.round(x * 10 + z)), leafMat, x, y + 0.95, z, false);
    const half = stool ? 0.65 : 0.6;
    boxCol(x, z, half, half, -100, y + 4.4, false);
  };
  snakePlantAt(21.6, -27, 1.0); snakePlantAt(21.6, -23.5, 0); snakePlantAt(21.6, -14.5, 1.4); snakePlantAt(21.6, -11, 0);
  // white wrought-iron bench with blue cushions, facing the path
  const bench = (x, z, rot) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot;
    const blue = muted(toon(0x86aec6), 0.2);
    const seat = new THREE.Mesh(new RoundedBoxGeometry(5.2, 0.6, 2, 3, 0.18), blue); seat.position.y = 1.2;
    const back = new THREE.Mesh(new RoundedBoxGeometry(5.2, 1.9, 0.5, 3, 0.2), blue); back.position.set(0, 2.45, -0.75);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.12, 2.2), iron); frame.position.y = 0.86;
    g.add(seat, back, frame);
    for (const sx of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.9, 2.1), iron); arm.position.set(sx * 2.7, 1.95, 0); g.add(arm);
      boxCol(...at(x, z, rot, sx * 2.7, 0), 0.125, 1.05, 1.5, 2.4, true, rot);
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.8, 0.2), iron); leg.position.set(sx * 2.6, 0.4, sz * 0.9); g.add(leg);
        boxCol(...at(x, z, rot, sx * 2.6, sz * 0.9), 0.1, 0.1, -100, 0.8, false, rot);
      }
    }
    add(g);
    boxCol(x, z, 2.8, 1.1, 0.8, 1.5, true, rot);
    boxCol(...at(x, z, rot, 0, -0.75), 2.6, 0.25, 1.5, 3.4, true, rot);
  };
  bench(16, -30, -Math.PI / 2);
  // child's bike parked by the hedge
  const bike = new THREE.Group(); bike.position.set(8, 0, -44.6); bike.rotation.y = Math.PI / 2;
  for (const s of [-1, 1]) {
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.12, 8, 24), rubber); wheel.rotation.y = Math.PI / 2; wheel.position.set(0, 1.12, s * 1.5);
    const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.04, 4, 24), toon(0xd8dadc)); wheelRim.rotation.y = Math.PI / 2; wheelRim.position.copy(wheel.position);
    const spokes = new THREE.Mesh(merge([0, 1, 2, 3, 4, 5].map((i) => part(new THREE.CylinderGeometry(0.012, 0.012, 1.68, 3), place(0, 0, 0, (i / 6) * Math.PI)))), toon(0xc8cacc));
    spokes.position.copy(wheel.position);
    bike.add(wheel, wheelRim, spokes);
  }
  const purple = muted(toon(0xa384c8), 0.15);
  const bar = (w, h, d, x, y, z, rx = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), purple); m.position.set(x, y, z); m.rotation.x = rx; bike.add(m); };
  bar(0.16, 0.16, 3.0, 0, 1.6, 0); bar(0.16, 1.6, 0.16, 0, 2.2, 1.4); bar(0.16, 1.3, 0.16, 0, 2.0, -0.6);
  bar(1.3, 0.14, 0.14, 0, 3.0, 1.4); bar(0.5, 0.2, 0.9, 0, 2.7, -0.6);
  add(bike);
  boxCol(8, -44.6, 2.6, 0.3, -100, 3.0, false);

  // ---------- Beyond the yard: neighbours' roofs and trees ----------
  const farLeaves = leafyBall(31, { lumps: 14, sprigs: 0, tints: [0x3f7a3a, 0x4b8642, 0x356b33, 0x58904a] });
  const farLeafMat = muted(toon(0xffffff, { vertexColors: true }), 0.15), farBark = toon(0x5a4636);
  for (let i = 0; i < 26; i++) {
    const side = i % 3; // 0: past the fence, 1: past the hedge, 2: behind the houses
    const along = -70 + rand() * 140, out = 12 + rand() * 40;
    const [x, z] = side === 0 ? [X1 + out, along] : side === 1 ? [along, -48 - out] : [along, 52 + out];
    if (i % 2) {
      const w = 14 + rand() * 10, h = 9 + rand() * 6;
      const hs = new THREE.Mesh(new THREE.BoxGeometry(w, h, w * 0.8), muted(toon([0xf3e6cf, 0xe8d9d0, 0xdbe6ee, 0xf1e0b8][i % 4]), 0.25));
      hs.position.set(x, h / 2, z); scene.add(hs);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(w * 0.8, 4.5, 4), muted(toon(0x9a5c48), 0.2));
      roof.rotation.y = Math.PI / 4; roof.position.set(x, h + 2.25, z); scene.add(roof);
    } else {
      const r = 5 + rand() * 4, y = 6 + rand() * 5;
      const t = new THREE.Mesh(farLeaves, farLeafMat);
      t.scale.set(r, r * 0.92, r); t.rotation.y = detail() * 6; t.position.set(x, y, z); scene.add(t);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.8, y, 6), farBark);
      trunk.position.set(x, y / 2, z); scene.add(trunk);
    }
  }

  // ---------- Ground litter (looks only: nothing here can be bumped into) ----------
  // Lawn grass, clover and daisies, flower beds along the fence and the porch, fallen
  // leaves and lemons under the tree, weeds in the path joints. Each kind is one batch.
  {
    const low = colliders.filter((c) => c.bottom <= 0.5);
    const free = (x, z, pad = 0.15) => low.every((c) => !contains(c, x, z, pad));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
    const batch = (geo, mat, spots, shadow = false) => {
      if (!spots.length) return null;
      const im = new THREE.InstancedMesh(geo, mat, spots.length);
      for (const [i, p] of spots.entries()) {
        q.setFromEuler(e.set(p.tilt ?? 0, p.yaw ?? detail() * Math.PI * 2, p.roll ?? 0));
        im.setMatrixAt(i, m.compose(v.set(p.x, (p.y ?? groundHeight(p.x, p.z)) + (p.lift ?? 0), p.z), q, sc.set(p.s, p.s * (p.flat ?? 1), p.s)));
        im.setColorAt(i, col.setRGB(p.c[0], p.c[1], p.c[2]).multiplyScalar(p.k ?? (0.85 + detail() * 0.3)));
      }
      im.receiveShadow = true; im.castShadow = shadow;
      scene.add(im);
      return im;
    };
    const LOW_PEBBLES = [[21.4, -19], [16, -30], [-21, 30], [-22.5, -37], [-2.5, -36], [PX, PZ]]; // pebbles at ground level: no flowers over them
    const onLawn = (x, z) => x > 0.15 && x < 22.9 && z > -45.9 && z < 39.7;
    const bare = (x, z) => wear(x, z, 0.5) > 0.5;
    const tufts = [], clovers = [], daisies = [];
    for (let tries = 0; tufts.length < 3600 && tries < 24000; tries++) {
      const x = detail() * 24, z = -46 + detail() * 86;
      // grass grows in thicker drifts where the mower missed
      if (!onLawn(x, z) || bare(x, z) || !free(x, z) || fbm(x * 0.15 + 2, z * 0.15 + 5) < 0.42 + detail() * 0.25) continue;
      tufts.push({ x, z, s: 0.7 + detail() * 0.7, c: [0.9 + detail() * 0.2, 1, 0.85 + detail() * 0.3] });
    }
    for (let z = -45.8; z < 39.8; z += 0.22) { // the lawn's ragged edge, leaning over the path
      const x = 0.05 + detail() * 0.35;
      if (free(x, z)) tufts.push({ x, z, s: 0.8 + detail() * 0.8, c: [1, 1, 1] });
    }
    for (let z = -44; z < 40; z += 4) for (let k = 0; k < 2; k++) tufts.push({ x: -4.7 + detail() * 4.4, z: z + (detail() - 0.5) * 0.15, s: 0.5 + detail() * 0.4, c: [0.9, 0.95, 0.8] }); // weeds in the path joints
    for (let tries = 0; clovers.length < 260 && tries < 6000; tries++) {
      const x = detail() * 24, z = -46 + detail() * 86;
      if (!onLawn(x, z) || bare(x, z) || !free(x, z) || fbm(x * 0.2 + 30, z * 0.2) < 0.55) continue;
      clovers.push({ x, z, s: 0.7 + detail() * 0.4, lift: 0.005, c: [0.85, 0.9, 0.85] });
    }
    for (let tries = 0; daisies.length < 240 && tries < 6000; tries++) {
      const x = detail() * 24, z = -46 + detail() * 86;
      if (!onLawn(x, z) || bare(x, z) || !free(x, z) || fbm(x * 0.18 + 50, z * 0.18 + 20) < 0.56) continue;
      daisies.push({ x, z, s: 1 + detail() * 0.7, c: [1, 1, 1] });
    }
    batch(lawnTuft(3), leafMat, tufts);
    batch(clover(5), leafMat, clovers);
    batch(daisy(7), leafMat, daisies);

    // flower beds: dark mulch, then flowers in drifts of one colour
    const mulchTex = canvasTex(256, 64, (g, w, h) => {
      const r = rng(53);
      g.clearRect(0, 0, w, h);
      for (let i = 0; i < 1800; i++) {
        const y = r() * h, edge = Math.min(y, h - y) / (h * 0.5);
        if (r() > edge * 3) continue; // ragged edges
        const c = 50 + Math.floor(r() * 50);
        g.fillStyle = `rgb(${c + 15},${c},${c - 10})`; g.fillRect(r() * w, y, 3 + r() * 4, 2 + r() * 2);
      }
    });
    const beds = [
      { x0: 21.3, x1: 22.95, z0: -36.6, z1: 39.6 },   // along the fence (the shed hides its far end)
      { x0: 0.4, x1: 22.9, z0: 38.3, z1: 39.95 },     // along the front of the porch
    ];
    const stalks = [], heads = [], shrubs = [];
    const petals = [[0.96, 0.94, 0.9], [0.92, 0.45, 0.55], [0.62, 0.45, 0.82], [0.98, 0.78, 0.25], [0.95, 0.55, 0.28], [0.9, 0.7, 0.8]];
    for (const b of beds) {
      const long = b.z1 - b.z0 > b.x1 - b.x0;
      const tex = mulchTex.clone(); tex.needsUpdate = true;
      tex.repeat.set((long ? b.z1 - b.z0 : b.x1 - b.x0) / 4, 1);
      if (long) { tex.center.set(0.5, 0.5); tex.rotation = Math.PI / 2; }
      ground(b.x0, b.x1, b.z0, b.z1, 1, 1, toon(0xffffff, { map: tex, transparent: true, depthWrite: false }), null, 0.012);
      const n = Math.round(((b.z1 - b.z0) * (b.x1 - b.x0)) * 4.2);
      for (let i = 0; i < n; i++) {
        const x = b.x0 + 0.15 + detail() * (b.x1 - b.x0 - 0.3), z = b.z0 + 0.15 + detail() * (b.z1 - b.z0 - 0.3);
        if (!free(x, z, 0.25) || LOW_PEBBLES.some(([px, pz]) => Math.hypot(px - x, pz - z) < 1.3)) continue;
        const along = long ? z : x, drift = Math.floor(fbm(along * 0.25 + 7, 3) * 12) % petals.length;
        if (detail() < 0.12) { shrubs.push({ x, z, s: 0.3 + detail() * 0.15, lift: 0.22, c: [1, 1, 1] }); continue; }
        const s = 0.45 + detail() * 0.3, tilt = (detail() - 0.5) * 0.3, yaw = detail() * 6;
        stalks.push({ x, z, s, tilt, yaw, c: [1, 1, 1] });
        heads.push({ x, z, s, tilt, yaw, c: petals[drift], k: 0.9 + detail() * 0.15 });
      }
    }
    batch(flowerStalk(9), leafMat, stalks);
    batch(flowerHead(), leafMat, heads);
    batch(leafyBall(41, { lumps: 10, sprigs: 20 }), leafMat, shrubs, true);

    // under the lemon tree: dropped leaves and a few windfall lemons
    const leaves = [], windfalls = [];
    for (let i = 0; i < 170; i++) {
      const a = detail() * Math.PI * 2, d = 0.8 + Math.sqrt(detail()) * 4.6, x = LX + Math.cos(a) * d, z = LZ + Math.sin(a) * d;
      if (!free(x, z, 0.05) || x < 0.2) continue;
      const yellow = detail() < 0.35;
      leaves.push({ x, z, s: 1.0 + detail() * 0.4, tilt: (detail() - 0.5) * 0.3, c: yellow ? [0.85, 0.75, 0.35] : [0.38, 0.55, 0.3], lift: 0.004 });
    }
    for (let i = 0; i < 70; i++) { // and blown leaves on the patio and the path
      const x = -23.5 + detail() * 23, z = -45 + detail() * 84;
      if (!free(x, z, 0.05)) continue;
      leaves.push({ x, z, s: 0.9 + detail() * 0.4, tilt: (detail() - 0.5) * 0.3, c: [[0.75, 0.6, 0.35], [0.6, 0.45, 0.3], [0.5, 0.58, 0.32]][Math.floor(detail() * 3)], lift: 0.004 });
    }
    batch(fallenLeaf(), leafMat, leaves);
    for (let i = 0; i < 7; i++) {
      const a = detail() * Math.PI * 2, d = 1.2 + detail() * 3.2, x = LX + Math.cos(a) * d, z = LZ + Math.sin(a) * d;
      if (!free(x, z, 0.2)) continue;
      windfalls.push({ x, z, s: 0.62, tilt: Math.PI / 2, roll: (detail() - 0.5) * 0.4, lift: 0.27, c: [0.95, 0.92, 0.85] });
    }
    batch(lemonGeo, lemonMat, windfalls, true);
  }

  // ---------- Pebbles ----------
  const regularSpots = [
    { x: GX, z: GZ, y: gazeboTop + 0.6, hint: 'On the gazebo roof' },
    { x: PX, z: PZ + 1, y: DECK + 0.6, hint: 'Up in the playhouse' },
    { x: WX, z: WZ - 4, y: SEAT + 0.6, hint: 'On the swing' },
    { x: LX, z: LZ, y: LTOP + 0.6, hint: 'Top of the lemon tree' },
    { x: 21.4, z: -19, y: 0.55, hint: 'Among the snake plants' },
    { x: KX, z: KZ, y: KTOP + 0.6, hint: 'On the wagon wheel' },
    { x: 16, z: -30, y: 0.45, hint: 'Under the bench' },
    { x: SHX, z: SHZ, y: SHTOP + 0.6, hint: 'On the shed roof' },
    { x: TX - 0.9, z: TZ + 0.2, y: TTOP + 0.6, hint: 'On the patio table' },
    { x: 23.5, z: 14, y: FENCE_H + 0.6, hint: 'Along the fence top' },
  ];
  // The inverted level: ten different places, reached the same ways as the ones above.
  const invertedSpots = [
    { x: -2.5, z: -36, y: 0.6, hint: 'An easy one!' },
    { x: TX, z: TZ, y: 0.5, hint: 'Under the patio table' },
    { x: WX, z: WZ - 0.8, y: SEAT + 0.6, hint: 'On the other swing' },
    { x: PX, z: PZ, y: 0.4, hint: 'Under the playhouse' },
    { x: 16, z: -30, y: 1.5 + 0.6, hint: 'On the bench' },
    { x: 23.5, z: -30, y: FENCE_H + 0.6, hint: 'Fence top, by the shed' },
    { x: GX + 5, z: GZ + 5, y: EAVE + RISE * 3.5 / TIERS + 0.6, hint: 'Edge of the gazebo roof' },
    { x: 0, z: 43.5, y: PORCH_H + 0.6, hint: 'On the porch' },
    { x: -21, z: 30, y: 0.6, hint: 'By the white house' },
    { x: -22.5, z: -37, y: 0.6, hint: 'Behind the big ball' },
  ];
  const pebbleSpots = inverted ? invertedSpots : regularSpots;

  return {
    colliders,
    solids,
    horizonColor,
    sky,
    pebbleSpots,
    spawn: { x: -2.5, z: -42, yaw: 0 }, // on the path, looking up the yard to the porch
    enemies: {
      kind: 'kitten', defeatable: false, scareable: true,
      homes: [[-2.5, -10], [-15, -18], [-11, 24], [6, -12], [7, 14], [-2.5, 31], [19.5, -8], [-18, 34]],
      edgeMargin: 0.7, // walls all round: kittens must be able to reach the edges
      count: 5, chaseSpeed: 6, wanderSpeed: 1.6, notice: 9, radius: 0.7, height: 1.7,
    },
    update() {},
  };
}
