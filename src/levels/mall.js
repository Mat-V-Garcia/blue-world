import * as THREE from 'three';
import { toon, loadTexture, tiled } from '../materials.js';
import { setGround, buildSky, rng, footprint } from '../world.js';
import { fbm, muted } from './desertProps.js';
import {
  weatherWalls, shopFront, tileEave, palmCrown, palmTrunk, paintPalmHeart, canopy, hedge, leaf, orangeTrunk,
  planterBox, planterRound, fountainBasin, fountainColumn, lampPost, bin, bench as benchGeo, cafeSet, umbrella,
  carBody, carTrim, groundMarkings, groundSheet, tileBand, archWindow, farWall, agave, flowerClump,
} from './shopsProps.js';

// Level 2 — Fullerton Shops: a sunny Southern California outdoor shopping center
// (inspired by Fullerton, CA; all shop names are made up). Scale: the lizard is ~1.6
// long, so everything human-sized feels big — the "little lizard, big world" idea.

const RADIUS = 66;          // how far the lizard can roam
const CURB = 0.3;           // sidewalks are raised this much (an easy step up)

// Sidewalk / plaza areas [x0, x1, z0, z1]; everything else is parking-lot asphalt.
const SIDEWALKS = [
  [-48, 12, 0, 46],         // main plaza in front of the north shops
  [-62, -40, -32, 46],      // walk in front of the west shops
];
const onSidewalk = (x, z) => SIDEWALKS.some(([x0, x1, z0, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);
export function groundHeight(x, z) { return onSidewalk(x, z) ? CURB : 0; }

// A drawn clock face for the tower: cream dial in a stone surround, with roman-style
// hour marks and black hands.
function clockTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#d8c9ae'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(90,70,50,0.35)'; g.lineWidth = 2;
  for (const y of [64, 128, 192]) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); } // stone courses
  g.fillStyle = '#b8a688'; g.beginPath(); g.arc(128, 128, 112, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#f3ecd9'; g.beginPath(); g.arc(128, 128, 100, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#2a2420'; g.lineWidth = 5; g.stroke();
  g.lineWidth = 2; g.beginPath(); g.arc(128, 128, 70, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#2a2420';
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2, big = i % 5 === 0;
    g.save(); g.translate(128 + Math.sin(a) * 85, 128 - Math.cos(a) * 85); g.rotate(a);
    g.fillRect(big ? -4 : -1, big ? -11 : -3, big ? 8 : 2, big ? 22 : 6); g.restore();
  }
  g.lineCap = 'round';
  g.lineWidth = 8; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 - 40, 128 - 27); g.stroke(); // 10
  g.lineWidth = 5; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + 50, 128 - 41); g.stroke(); // :10
  g.beginPath(); g.arc(128, 128, 7, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// Wire basket look for shopping carts (transparent grid)
function wireTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.strokeStyle = '#d8dde4'; g.lineWidth = 4;
  for (let i = 0; i <= 64; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 64); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(64, i); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 3); return t;
}

// inverted: the colour-flipped second visit, with the pebbles in new places
export async function build(scene, { inverted = false } = {}) {
  setGround({ height: groundHeight, radius: RADIUS });
  const [asphaltTex, sidewalkTex, stuccoTex, shops1, shops2, skyTex, concreteTex] = await Promise.all([
    loadTexture('asphalt.jpg'), loadTexture('sidewalk.jpg'), loadTexture('stucco.jpg'),
    loadTexture('shops1.jpg'), loadTexture('shops2.jpg'), loadTexture('sky.jpg'), loadTexture('concrete.jpg'),
  ]);
  const sky = {}; // handles for the falcon boss's storm (this level ignores them)
  const horizonColor = await buildSky(scene, skyTex, sky);
  const rand = rng(11);
  const detail = rng(57); // looks only: `rand` keeps drawing the same numbers, so nothing moves
  const colliders = [], solids = [];
  const add = (m, solid = true) => { m.traverse?.((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); scene.add(m); if (solid) solids.push(m); return m; };
  // Box collider helper (axis-aligned unless angle given)
  const boxCol = (x, z, hx, hz, bottom, top, climbable, angle = 0) => colliders.push({ type: 'box', x, z, hx, hz, angle, bottom, top, climbable });
  // rAt (optional): radius by height, for things that bulge (fountain bowls, lamp globes)
  const circCol = (x, z, r, bottom, top, climbable, rAt) => colliders.push({ type: 'circle', x, z, r, bottom, top, climbable, ...(rAt && { rAt }) });

  // ---------- Ground: asphalt lot + raised sidewalks with curbs ----------
  // Sun-bleached asphalt, greyer in some patches and darker where it is newer.
  const lotGeo = new THREE.PlaneGeometry(240, 240, 96, 96).rotateX(-Math.PI / 2);
  {
    const pos = lotGeo.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
    const pale = new THREE.Color(0xf0ece6), dark = new THREE.Color(0xa8a6a6);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      c.copy(dark).lerp(pale, fbm(x * 0.04 + 3, z * 0.04 + 8)).multiplyScalar(0.92 + 0.12 * fbm(x * 0.3, z * 0.3, 2));
      col.set([c.r, c.g, c.b], i * 3);
    }
    lotGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  const lot = new THREE.Mesh(lotGeo, muted(toon(asphaltTex ? 0xffffff : 0x7b7d82, { map: tiled(asphaltTex, 30, 30), vertexColors: true }), 0.35));
  lot.receiveShadow = true;
  scene.add(lot);
  // kerb faces: plain concrete; paving: the painted tiles toned down to sandy stone
  const curbMat = muted(toon(concreteTex ? 0xe4ded2 : 0xd9d2c4, { map: tiled(concreteTex, 8, 0.2) }), 0.3);
  for (const [x0, x1, z0, z1] of SIDEWALKS) {
    const w = x1 - x0, d = z1 - z0;
    const walk = new THREE.Mesh(new THREE.BoxGeometry(w, CURB, d), [curbMat, curbMat,
      muted(toon(sidewalkTex ? 0xf2ece2 : 0xe8dcc4, { map: tiled(sidewalkTex, w / 7, d / 7) }), 0.55, 0xd6c9b2, 0.3), curbMat, curbMat, curbMat]);
    walk.position.set(x0 + w / 2, CURB / 2, z0 + d / 2);
    walk.receiveShadow = true;
    scene.add(walk);
  }
  // Painted parking bays, oil stains, cracks, kerb stones: all painted onto one sheet that
  // lies just over the ground (it follows the step up onto the sidewalks).
  const bays = [];
  const rows = [{ z: -14, xs: [8, 60] }, { z: -38, xs: [8, 60] }, { z: -26, xs: [-38, -4] }, { z: 22, xs: [16, 60] }];
  for (const r of rows) for (let x = r.xs[0]; x <= r.xs[1]; x += 8) bays.push([x, r.z, 15]);
  const MARK = 144;
  const marks = new THREE.Mesh(groundSheet(MARK, groundHeight, 0.02), toon(0xffffff, {
    map: groundMarkings(MARK, bays, onSidewalk, 5), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
  marks.receiveShadow = true;
  scene.add(marks);

  // ---------- Shops (Magnific storefronts on the front faces) ----------
  // Plaster with grime at the foot and rain streaks from the roof (baked into the box's
  // vertices), the painted fronts a little less bright, and in front of them real clay
  // roof tiles and cloth awnings over the painted ones.
  const stucco = (rx, ry) => muted(toon(stuccoTex ? 0xfaf3ea : 0xf1e2c8, { map: tiled(stuccoTex, rx, ry), vertexColors: true }), 0.25);
  const stuccoBox = (w, h, d, seed) => weatherWalls(new THREE.BoxGeometry(w, h, d, Math.ceil(w / 1.5), Math.ceil(h / 1.2), Math.ceil(d / 1.5)), h, seed);
  const roofMat = muted(toon(concreteTex ? 0xa9a196 : 0xc7b9a3, { map: tiled(concreteTex, 3, 3) }), 0.4); // tar and gravel
  const shopFrontMat = (tex, fallback) => (tex ? muted(new THREE.MeshBasicMaterial({ map: tex, color: 0xeae5dc }), 0.18) : toon(fallback));
  const frontMat = toon(0xffffff, { vertexColors: true, side: THREE.DoubleSide });
  // The awnings over each painted shop: [left, right, top, bottom] as parts of the front
  // (measured off the paintings), and their stripes.
  const AWNINGS = {
    shops1: [[0.015, 0.265, 8.5, 6.35, 0x356f3c, 0xece2c8], [0.27, 0.5, 8.5, 6.35, 0xd8722e, 0xe9b240],
      [0.508, 0.74, 8.5, 6.35, 0xd892a4, 0x7cc2ac], [0.745, 0.99, 8.5, 6.35, 0x3b74b0, 0xe8c64c]],
    shops2: [[0.028, 0.258, 6.3, 4.85, 0x2f8f8a, 0xe0803a], [0.278, 0.497, 6.3, 4.85, 0xde7a3a, 0xde7a3a],
      [0.52, 0.735, 6.3, 4.85, 0x2f8f8a, 0x2f8f8a], [0.755, 0.982, 6.3, 4.75, 0xe8a03a, 0xe8a03a]],
  };
  // BoxGeometry face order: +x, -x, +y, -y, +z, -z
  const shop = (cx, cz, w, d, front, tex, trimCut = 0) => {
    const H = 14;
    const mats = [stucco(d / 6, H / 6), stucco(d / 6, H / 6), roofMat, roofMat, stucco(w / 6, H / 6), stucco(w / 6, H / 6)];
    mats[front] = shopFrontMat(tex, 0xf4c9a0);
    const m = add(new THREE.Mesh(stuccoBox(w, H, d, cx * 0.1 + cz * 0.07), mats));
    m.position.set(cx, H / 2, cz);
    boxCol(cx, cz, w / 2, d / 2, -100, H, false); // glass + stucco: too smooth to climb
    // tiled roof trim: clay tiles hung along the front edge, their tops no higher than the
    // roof so the lizard walks over them instead of wading through them. trimCut stops it
    // short at the +x end (leaves room to climb the drainpipe).
    const W = front === 5 ? w : d;
    const fr = add(new THREE.Mesh(shopFront(W, H - 0.12, AWNINGS[tex === shops1 ? 'shops1' : 'shops2'], trimCut, cx + cz), frontMat), false);
    if (front === 5) { fr.rotation.y = Math.PI; fr.position.set(cx, 0, cz - d / 2); } else { fr.rotation.y = Math.PI / 2; fr.position.set(cx + w / 2, 0, cz); }
    return H;
  };
  // North row, facing the plaza (front = -z)
  const SH = shop(-34.5, 53, 25, 14, 5, shops1);
  shop(-9.5, 53, 25, 14, 5, shops2, 2.0); // trim ends before the drainpipe at x 2.4
  // West row, facing east (front = +x)
  shop(-69, 21.5, 14, 25, 0, shops2);
  shop(-69, -3.5, 14, 25, 0, shops1);
  // Plain stucco corner block, with arched windows and its own tile eave
  const corner = add(new THREE.Mesh(stuccoBox(14, 12, 14, 4), [stucco(2, 2), stucco(2, 2), roofMat, roofMat, stucco(2, 2), stucco(2, 2)]));
  corner.position.set(-69, 6, 53);
  boxCol(-69, 53, 7, 7, -100, 12, false);
  const winMatArch = toon(0xffffff, { map: archWindow(), transparent: true, polygonOffset: true, polygonOffsetFactor: -1 });
  const winGeo = new THREE.PlaneGeometry(1.8, 3.6);
  for (const x of [-73, -69, -65]) { const wdw = new THREE.Mesh(winGeo, winMatArch); wdw.position.set(x, 7.6, 46); wdw.rotation.y = Math.PI; scene.add(wdw); }
  for (const z of [49, 53, 57]) { const wdw = new THREE.Mesh(winGeo, winMatArch); wdw.position.set(-62, 7.6, z); wdw.rotation.y = Math.PI / 2; scene.add(wdw); }
  const cornerEave = new THREE.Mesh(tileEave(-7.3, 7.0, 31).translate(0, 11.87, 0), frontMat);
  cornerEave.rotation.y = Math.PI; cornerEave.position.set(-69, 0, 46); add(cornerEave, false);
  // Drainpipe up to the north roof (climbable!): a round pipe held to the wall by brackets
  const pipeGeo = new THREE.CylinderGeometry(0.2, 0.2, SH, 8, 1).translate(0, SH / 2, 0);
  const pipe = add(new THREE.Mesh(pipeGeo, toon(0x8c949c)));
  pipe.position.set(2.4, 0, 45.75); // on the front wall, inside the roof edge (roof spans x -22..3)
  for (let y = 1.5; y < SH; y += 3) {
    const br = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.5), toon(0x6c737a));
    br.position.set(2.4, y, 45.75); add(br, false);
  }
  boxCol(2.4, 45.7, 0.3, 0.3, -100, SH, true);

  // ---------- Clock tower (the big climb) ----------
  const TX = -50, TZ = 38;
  const shaft = add(new THREE.Mesh(stuccoBox(6, 24, 6, 13), stucco(1, 4)));
  shaft.position.set(TX, 12, TZ);
  boxCol(TX, TZ, 3, 3, -100, 24, true);
  const clockMat = new THREE.MeshBasicMaterial({ map: clockTexture() });
  const lantern = add(new THREE.Mesh(new THREE.BoxGeometry(4, 4, 4), [clockMat, clockMat, roofMat, roofMat, clockMat, clockMat]));
  lantern.position.set(TX, 26, TZ);
  boxCol(TX, TZ, 2, 2, 24, 28, false); // clock faces: the ledge below is as high as you go
  // the spire: courses of clay tiles, each a slightly different red
  const spireGeo = new THREE.ConeGeometry(3.3, 4, 4, 10);
  {
    const pos = spireGeo.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i), row = Math.floor((y + 2) * 2.5);
      c.set(0xb5532f).multiplyScalar(0.78 + 0.28 * ((row * 0.618) % 1) - 0.12 * ((y + 2) * 2.5 % 1));
      col.set([c.r, c.g, c.b], i * 3);
    }
    spireGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  const spire = add(new THREE.Mesh(spireGeo, toon(0xffffff, { vertexColors: true, flatShading: true })));
  spire.position.set(TX, 30, TZ); spire.rotation.y = Math.PI / 4;
  circCol(TX, TZ, 2.3, 28, 32, false);
  // dressing on the shaft (flat, on its faces): a band of painted tiles under the clock,
  // and a tall arched window on each side
  const bandMat = toon(0xffffff, { map: tileBand(), polygonOffset: true, polygonOffsetFactor: -1 });
  bandMat.map.repeat.set(8, 1);
  const bandGeo = new THREE.PlaneGeometry(6, 0.75), towerWin = new THREE.PlaneGeometry(1.5, 3.4);
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2, nx = Math.sin(a), nz = Math.cos(a);
    const band = new THREE.Mesh(bandGeo, bandMat); band.position.set(TX + nx * 3, 22.9, TZ + nz * 3); band.rotation.y = a; scene.add(band);
    const wdw = new THREE.Mesh(towerWin, winMatArch); wdw.position.set(TX + nx * 3, 15, TZ + nz * 3); wdw.rotation.y = a; scene.add(wdw);
  }

  // ---------- Fountain ----------
  const FX = -22, FZ = 14;
  const fountainMat = toon(0xffffff, { vertexColors: true });
  const basin = add(new THREE.Mesh(fountainBasin(), fountainMat));
  basin.position.set(FX, CURB, FZ);
  const water = new THREE.Mesh(new THREE.CircleGeometry(4.25, 40), new THREE.MeshStandardMaterial({ color: 0x5fa9c4, roughness: 0.1, metalness: 0.15, transparent: true, opacity: 0.72 }));
  water.rotation.x = -Math.PI / 2; water.position.set(FX, CURB + 0.97, FZ);
  scene.add(water);
  circCol(FX, FZ, 4.7, -100, CURB + 1.0, true);
  // the column's collider bulges round the two bowls and the cap, so the lizard climbs
  // over them (not through them) and stands on top of the cap
  const BOWLS = [[1.4, 2.6], [0.9, 4.2]];
  const FTOP = CURB + 5.5;
  circCol(FX, FZ, 0.9, -100, FTOP, true, (y) => {
    if (y > FTOP - 0.3) return 0.9; // cap
    let r = 0.75;
    for (const [br, by] of BOWLS) {
      const f = (y - (CURB + by - 0.2)) / 0.4; // 0 at the bowl's narrow foot, 1 at its rim
      if (f >= -0.5 && f <= 1) r = Math.max(r, br * (0.4 + 0.6 * Math.max(0, f)));
    }
    return r;
  });
  // column, bowls and cap turned as one stone piece, inside the collider above
  const column = add(new THREE.Mesh(fountainColumn(BOWLS, FTOP - CURB), fountainMat));
  column.position.set(FX, CURB, FZ);
  // water jets
  const jets = [];
  for (let i = 0; i < 6; i++) {
    const j = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 4), new THREE.MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.8 }));
    scene.add(j); jets.push({ m: j, a: (i / 6) * Math.PI * 2, t: i / 6 });
  }

  // ---------- Palms in planters ----------
  // Ringed trunks, a crown of feather fronds with dead ones hanging below, and agaves and
  // flowering ground cover in the planter.
  const vcMat = toon(0xffffff, { vertexColors: true });
  const crownMat = toon(0xffffff, { vertexColors: true, side: THREE.DoubleSide });
  const crowns = [palmCrown(3), palmCrown(8)];
  const heartGeo = paintPalmHeart(new THREE.SphereGeometry(1.0, 12, 8));
  const planterGeo = planterBox(3.2, 1.3, 2);
  const bedPlants = []; // [x, y, z, which] for the little plants, placed together below
  const palm = (x, z, h) => {
    const base = groundHeight(x, z);
    const pl = add(new THREE.Mesh(planterGeo, vcMat));
    pl.position.set(x, base, z);
    boxCol(x, z, 1.6, 1.6, -100, base + 1.3, true);
    const trunk = add(new THREE.Mesh(palmTrunk(h, x + z), vcMat));
    trunk.position.set(x, base, z);
    // the fronds all sprout from the trunk top, so cap it with a knob the lizard stands on
    // (it used to stand at the trunk top, buried in the frond bases)
    const KNOB = 0.95;
    circCol(x, z, 0.6, -100, base + h + KNOB, true);
    const knob = add(new THREE.Mesh(heartGeo, vcMat));
    knob.scale.y = KNOB; knob.position.set(x, base + h, z);
    const crown = new THREE.Mesh(crowns[Math.floor(detail() * 2)], crownMat);
    crown.position.set(x, base + h - 0.2, z); crown.rotation.y = detail() * Math.PI * 2;
    add(crown, false);
    for (const [dx, dz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9], [0, -0.95], [0.95, 0]]) {
      bedPlants.push([x + dx + (detail() - 0.5) * 0.2, base + 1.21, z + dz + (detail() - 0.5) * 0.2, detail()]);
    }
    return base + h + 0.95;
  };
  const palmTop = palm(-40, 30, 18);
  palm(-4, 30, 16); const palmTop2 = palm(8, 6, 17); palm(-54, -20, 15); palm(-54, 6, 18);

  // ---------- Orange tree (Fullerton's citrus history) ----------
  const OX = -32, OZ = 4;
  const ob = groundHeight(OX, OZ);
  const op = add(new THREE.Mesh(planterRound(2.6, 1.3), vcMat));
  op.position.set(OX, ob, OZ);
  circCol(OX, OZ, 2.6, -100, ob + 1.3, true);
  const ot = add(new THREE.Mesh(orangeTrunk(), vcMat));
  ot.position.set(OX, ob + 1.1, OZ);
  const OTOP = ob + 8.0; // top of the leaves
  circCol(OX, OZ, 0.5, -100, OTOP, true); // climb the trunk right up through the leaves
  const leaves = add(new THREE.Mesh(canopy(4, 0x5f8f36, 0x22472a), vcMat));
  leaves.scale.set(3.2, 2.4, 3.2); leaves.position.set(OX, ob + 5.6, OZ);
  // ...and step out onto the top of the canopy: three shallow steps that follow the dome
  // (one flat disc left the lizard sunk into the leaves in the middle)
  for (const [r, drop] of [[1.0, 0], [1.9, 0.2], [2.5, 0.5]]) circCol(OX, OZ, r, OTOP - drop - 0.1, OTOP - drop, true);
  const oranges = new THREE.InstancedMesh(new THREE.SphereGeometry(0.28, 8, 6), toon(0xffffff), 26);
  for (let i = 0; i < 26; i++) {
    const a = rand() * Math.PI * 2, e = rand() * 1.2 - 0.3;
    const s = 0.85 + detail() * 0.3;
    oranges.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(OX + Math.cos(a) * 3.1 * Math.cos(e), ob + 5.6 + Math.sin(e) * 2.3, OZ + Math.sin(a) * 3.1 * Math.cos(e)),
      new THREE.Quaternion(), new THREE.Vector3(s, s, s)));
    oranges.setColorAt(i, new THREE.Color(detail() < 0.2 ? 0xd7a23a : 0xec7f1c)); // a few still ripening
  }
  add(oranges, false);

  // ---------- Café tables with umbrellas ----------
  const cafeGeo = cafeSet();
  const cafe = (x, z, color) => {
    const b = groundHeight(x, z);
    const set = add(new THREE.Mesh(cafeGeo, vcMat));
    set.position.set(x, b, z);
    boxCol(x, z, 1.1, 1.1, b + 2.15, b + 2.55, true); // walk underneath, climb on top
    // leg + pole are one column from the ground right up through the umbrella: climb it
    // and step out onto the top (or hop off onto the tabletop on the way)
    circCol(x, z, 0.3, -100, b + 7.2, true);
    const shade = add(new THREE.Mesh(umbrella(color), toon(0xffffff, { vertexColors: true, side: THREE.DoubleSide })));
    shade.position.set(x, b + 6.3, z);
    // thin walkable top surface only, stepped down to follow the slope of the shade
    for (const [r, drop] of [[0.8, 0], [1.9, 0.25], [3.0, 0.6]]) circCol(x, z, r, b + 7.1 - drop, b + 7.2 - drop, true);
    for (const s of [-1, 1]) boxCol(x + s * 2.4, z, 0.55, 0.55, -100, b + 1.6, false); // chairs (solid, not climbable — skinny metal)
    return b + 7.2;
  };
  const umbrellaTop = cafe(-12, 38, 0xc8693a);
  cafe(-24, 38, 0x3a86a8);

  // ---------- Benches (crawl underneath or hop up) ----------
  const benchGeos = [benchGeo(1), benchGeo(2)];
  const bench = (x, z, rot) => {
    const b = groundHeight(x, z);
    const g = new THREE.Mesh(benchGeos[Math.floor(detail() * 2)], vcMat); g.position.set(x, b, z); g.rotation.y = rot;
    add(g);
    const cs = Math.cos(rot), sn = Math.sin(rot);
    boxCol(x, z, 2.5, 0.8, b + 1.15, b + 1.5, true, rot);
    boxCol(x - 0.75 * sn, z - 0.75 * cs, 2.5, 0.15, b + 1.5, b + 2.9, true, rot); // backrest (local z = -0.75)
    for (const s of [-1, 1]) boxCol(x + s * 2.2 * cs, z - s * 2.2 * sn, 0.125, 0.7, -100, b + 1.2, false, rot); // legs: go round
    return b + 1.5;
  };
  const benchTop = bench(-30, 26, 0);
  bench(-4, 22, 0); bench(-44, -8, Math.PI / 2); bench(-44, 16, Math.PI / 2);

  // ---------- Lamp posts ----------
  const lampGeo = lampPost(), globeGeo = new THREE.SphereGeometry(0.6, 16, 12);
  const globeMat = new THREE.MeshStandardMaterial({ color: 0xf6efdc, emissive: 0x3a3428, roughness: 0.25, transparent: true, opacity: 0.92 });
  for (const [x, z] of [[-16, 2], [6, 30], [-46, 0], [20, -26], [40, -26], [-20, -26]]) {
    const b = groundHeight(x, z);
    const post = add(new THREE.Mesh(lampGeo, vcMat));
    post.position.set(x, b, z);
    // the collider widens round the globe so the lizard climbs over it and sits on top
    circCol(x, z, 0.6, -100, b + 10.9, true, (y) => (y > b + 9.7 ? 0.6 : 0.3));
    const lamp = add(new THREE.Mesh(globeGeo, globeMat));
    lamp.position.set(x, b + 10.3, z);
  }

  // ---------- Cars (run underneath, or climb up the bumper) ----------
  // Everyday paint (a few bright ones, mostly white, silver and dark), real wheels, glass,
  // bumpers and lights. Every car is the same two shapes, in its own paint.
  const carColors = [0xa8362d, 0x5b7c8a, 0xe8e6e0, 0xbca77a, 0x2c4468, 0x8d9297, 0x2a2b2e];
  const bodyGeo = carBody(), trimGeo = carTrim();
  const trimMat = toon(0xffffff, { vertexColors: true, side: THREE.DoubleSide });
  const paintMats = {};
  const cars = [];
  const car = (x, z, color) => {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    paintMats[color] ??= toon(color, { vertexColors: true, side: THREE.DoubleSide });
    g.add(new THREE.Mesh(bodyGeo, paintMats[color]), new THREE.Mesh(trimGeo, trimMat));
    add(g);
    boxCol(x, z, 2.7, 6, 0.8, 3.0, true);            // body: clearance 0.8 to scurry under
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) boxCol(x + sx * 2.5, z + sz * 3.8, 0.4, 1.0, -100, 1.9, true); // tyres: a way up
    boxCol(x, z - 0.6, 2.4, 3.25, 3.0, 5.0, true);   // cabin
    cars.push({ x, z });
  };
  const carSpots = [[12, -14], [28, -14], [36, -14], [52, -14], [20, -38], [36, -38], [44, -38], [-34, -26], [-18, -26], [-10, -26], [24, 22], [48, 22]];
  carSpots.forEach(([x, z], i) => car(x, z, carColors[i % carColors.length]));

  // ---------- Shopping carts (stand on the basket, or hide underneath) ----------
  const wire = new THREE.MeshBasicMaterial({ map: wireTexture(), transparent: true, side: THREE.DoubleSide, alphaTest: 0.3 });
  const cartTops = [];
  const cart = (x, z, rot) => {
    const b = groundHeight(x, z);
    const g = new THREE.Group(); g.position.set(x, b, z); g.rotation.y = rot;
    const basket = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.8, 3.2), wire); basket.position.y = 2.1;
    const handle = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.25, 0.25), toon(0xd64a3b)); handle.position.set(0, 3.3, -1.75);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.15, 3.0), toon(0xc9ced6)); frame.position.y = 0.6;
    g.add(basket, handle, frame);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const w = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), toon(0x333333)); w.position.set(sx * 0.8, 0.22, sz * 1.3); g.add(w); }
    add(g);
    boxCol(x, z, 1.1, 1.6, b + 1.2, b + 3.0, true, rot);
    boxCol(x, z, 0.9, 1.5, b + 0.5, b + 0.68, false, rot); // bottom frame: scurry under it, not through it
    // corner posts from the wheels up to the basket: a way to climb in
    const cs = Math.cos(rot), sn = Math.sin(rot);
    for (const [lx, lz] of [[-0.9, -1.4], [0.9, -1.4], [-0.9, 1.4], [0.9, 1.4]]) {
      boxCol(x + lx * cs + lz * sn, z - lx * sn + lz * cs, 0.12, 0.12, -100, b + 1.2, true, rot);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.2, 6), toon(0xc9ced6));
      post.position.set(lx, 0.6, lz); g.add(post);
    }
    cartTops.push(b + 3.0);
  };
  cart(4, -6, 0.3); cart(-10, -8, -0.6); cart(-27, 31, 1.2); cart(30, -26, 1.5); cart(-14, 33, 0.2);

  // ---------- Trash cans (smooth metal: walk around) ----------
  const binGeo = bin();
  for (const [x, z] of [[-6, 4], [-36, 34], [-45, -24], [14, 30]]) {
    const b = groundHeight(x, z);
    const can = add(new THREE.Mesh(binGeo, vcMat));
    can.position.set(x, b, z);
    circCol(x, z, 0.9, -100, b + 2.6, false);
  }

  // ---------- Edge of the world: hedges and far-off buildings ----------
  const hedgeGeo = hedge(9, 2.6, 2.4, 6), hedgeMat = vcMat;
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2, x = Math.cos(a) * (RADIUS + 2), z = Math.sin(a) * (RADIUS + 2);
    if (x < -58 && z > -36) continue; // shops already close off the west/north corner
    const h = new THREE.Mesh(hedgeGeo, hedgeMat);
    h.position.set(x, 1.3, z); h.rotation.y = -a + Math.PI / 2;
    add(h, false);
  }
  const farTex = farWall(), farRoof = toon(0xb9ab98), treeGeo = canopy(9, 0x5c8a3a, 0x2a4d2a);
  const farTints = [0xf2ebe0, 0xe8d7bf, 0xf0dcc8, 0xdcd8cc];
  for (let i = 0; i < 22; i++) {
    const a = rand() * Math.PI * 2, d = 95 + rand() * 30;
    const w = 14 + rand() * 18, H = 10 + rand() * 18;
    const t1 = farTex.clone(); t1.repeat.set(Math.round(w / 9), Math.round(H / 5)); t1.needsUpdate = true;
    const t2 = farTex.clone(); t2.repeat.set(Math.round(w * 0.7 / 9), Math.round(H / 5)); t2.needsUpdate = true;
    const wall1 = toon(farTints[Math.floor(detail() * 4)], { map: t1 }), wall2 = toon(wall1.color, { map: t2 });
    const bld = new THREE.Mesh(new THREE.BoxGeometry(w, H, w * 0.7), [wall2, wall2, farRoof, farRoof, wall1, wall1]);
    bld.position.set(Math.cos(a) * d, H / 2, Math.sin(a) * d); bld.rotation.y = rand() * 3;
    scene.add(bld);
    const tree = new THREE.Mesh(treeGeo, vcMat);
    tree.scale.setScalar(4 + rand() * 3);
    tree.position.set(Math.cos(a + 0.12) * (d - 12), 4, Math.sin(a + 0.12) * (d - 12));
    scene.add(tree);
  }

  // ---------- Planting and litter (looks only: nothing here can be bumped into) ----------
  // Agaves and flowering ground cover in the palm planters, gravel mulch round them, and
  // dry palm and orange leaves blown into the corners of the plaza and the gutters.
  {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
    const batch = (geo, mat, spots, shadow) => {
      const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
      for (const [i, p] of spots.entries()) {
        q.setFromEuler(e.set(p.tilt ?? 0, detail() * Math.PI * 2, 0));
        mesh.setMatrixAt(i, m.compose(v.set(p.x, p.y, p.z), q, sc.set(p.s, p.s * (p.flat ?? 1), p.s)));
        mesh.setColorAt(i, col.set(p.c).multiplyScalar(0.85 + detail() * 0.3));
      }
      mesh.receiveShadow = true; mesh.castShadow = shadow;
      scene.add(mesh);
    };
    const agaves = [], blooms = { 0xc9487a: [], 0xe8a33a: [], 0x8d5cc0: [] };
    for (const [x, y, z, k] of bedPlants) {
      if (k < 0.4) agaves.push({ x, y, z, s: 0.9 + detail() * 0.4, c: 0xffffff });
      else blooms[Object.keys(blooms)[Math.floor(detail() * 3)]].push({ x, y, z, s: 0.9 + detail() * 0.5, c: 0xffffff });
    }
    batch(agave(5), crownMat, agaves, true);
    for (const [hex, spots] of Object.entries(blooms)) if (spots.length) batch(flowerClump(+hex % 97, +hex), vcMat, spots, false);
    // gravel mulch on the soil of every planter
    const gravel = [], gravelTints = [0xa89884, 0x8f8070, 0xc2b4a0, 0x6f655c];
    const beds = [[-40, 30, 1.3], [-4, 30, 1.3], [8, 6, 1.3], [-54, -20, 1.3], [-54, 6, 1.3]];
    for (const [bx, bz, hw] of beds) for (let i = 0; i < 90; i++) {
      const x = bx + (detail() - 0.5) * hw * 2, z = bz + (detail() - 0.5) * hw * 2;
      if (Math.hypot(x - bx, z - bz) < 0.6) continue;
      gravel.push({ x, y: groundHeight(bx, bz) + 1.22, z, s: 0.05 + detail() * 0.06, flat: 0.6, c: gravelTints[Math.floor(detail() * 4)] });
    }
    for (let i = 0; i < 160; i++) {
      const a = detail() * Math.PI * 2, d = Math.sqrt(detail()) * 2.2, x = OX + Math.cos(a) * d, z = OZ + Math.sin(a) * d;
      gravel.push({ x, y: ob + 1.22, z, s: 0.05 + detail() * 0.06, flat: 0.6, c: gravelTints[Math.floor(detail() * 4)] });
    }
    batch(new THREE.IcosahedronGeometry(1, 0), toon(0xffffff), gravel, false);
    // fallen leaves: under the trees, along the shop fronts, in the gutters
    const leafy = [], leafTints = [0xb08a4a, 0x8a6a3a, 0xc9a25a, 0x6f7a3a, 0xa0703a];
    const drop = (x, z) => leafy.push({ x, y: groundHeight(x, z) + 0.03, z, s: 0.07 + detail() * 0.07, c: leafTints[Math.floor(detail() * 5)] });
    for (const [tx, tz, r] of [[OX, OZ, 5.5], [-40, 30, 5], [-4, 30, 5], [8, 6, 5], [-54, -20, 5], [-54, 6, 5]]) for (let i = 0; i < 40; i++) {
      const a = detail() * Math.PI * 2, d = 1.8 + detail() * r;
      drop(tx + Math.cos(a) * d, tz + Math.sin(a) * d);
    }
    for (let i = 0; i < 90; i++) drop(-47 + detail() * 58, 44.6 + detail() * 1.2); // against the north shop fronts
    for (let i = 0; i < 70; i++) drop(-61.6 + detail() * 1.4, -31 + detail() * 76); // and the west ones
    for (let i = 0; i < 120; i++) { // in the gutter along the kerbs
      const t = detail();
      if (t < 0.5) drop(-48 + detail() * 60, -0.4 - detail() * 0.5); else drop(12.4 + detail() * 0.5, detail() * 46);
    }
    const clear = (p) => colliders.every((c) => footprint(c, p.x, p.z).dist > 0.15 || c.bottom > p.y + 0.5 || c.top < p.y - 0.1);
    batch(leaf(), toon(0xffffff, { side: THREE.DoubleSide }), leafy.filter(clear), false);
  }

  // ---------- Pebbles ----------
  const top = (x, z) => {
    let t = groundHeight(x, z);
    for (const c of colliders) if (footprint(c, x, z).dist <= 0 && c.top > t && c.top < 40) t = c.top;
    return t;
  };
  const car0 = cars[2], car1 = cars[8];
  const regularSpots = [
    { x: -30, z: 26, y: groundHeight(-30, 26) + 0.55, hint: 'Under the bench!' },
    { x: FX, z: FZ, y: FTOP + 0.6, hint: 'Top of the fountain' },
    { x: -27, z: 31, y: cartTops[2] + 0.6, hint: 'In a shopping cart' },
    { x: car0.x, z: car0.z - 0.6, y: 5.0 + 0.6, hint: 'Car roof!' },
    { x: car1.x, z: car1.z, y: 0.5, hint: 'Hiding under a car' },
    { x: -12, z: 38, y: umbrellaTop + 0.6, hint: 'On the café umbrella' },
    { x: TX + 2.5, z: TZ, y: 24 + 0.6, hint: 'Clock tower ledge!' },
    { x: OX, z: OZ, y: OTOP + 0.6, hint: 'Up the orange tree' },
    { x: -40, z: 30, y: palmTop + 0.6, hint: 'Top of a palm tree!' },
    { x: -20, z: 50, y: SH + 0.6, hint: 'On the shop roof' },
  ];
  // The inverted level: ten different places, reached the same ways as the ones above.
  const car2 = cars[11], car3 = cars[4];
  const invertedSpots = [
    { x: 4, z: -6, y: cartTops[0] + 0.6, hint: 'In a shopping cart' },
    { x: -4, z: 22, y: benchTop + 0.6, hint: 'On the bench' },
    { x: -16, z: 2, y: groundHeight(-16, 2) + 10.9 + 0.6, hint: 'Top of a lamp post!' },
    { x: car2.x, z: car2.z - 0.6, y: 5.0 + 0.6, hint: 'Car roof!' },
    { x: car3.x, z: car3.z, y: 0.5, hint: 'Hiding under a car' },
    { x: -24, z: 38, y: umbrellaTop + 0.6, hint: 'On the blue umbrella' },
    { x: 8, z: 6, y: palmTop2 + 0.6, hint: 'Top of a palm tree!' },
    { x: 0, z: 56, y: SH + 0.6, hint: 'Far end of the shop roof' },
    { x: -52, z: -8, y: groundHeight(-52, -8) + 0.6, hint: 'Along the west walk' },
    { x: -12.7, z: 38, y: groundHeight(-12.7, 38) + 2.55 + 0.6, hint: 'On a café table' },
  ];
  const pebbleSpots = inverted ? invertedSpots : regularSpots;
  void top;

  return {
    colliders,
    solids,
    horizonColor,
    sky,
    pebbleSpots,
    spawn: { x: 2, z: -2, yaw: Math.PI * 0.85 }, // looking into the plaza
    enemies: {
      kind: 'pigeon',
      homes: [[-26, 22], [-8, 12], [14, -28], [22, -26], [-26, -12], [32, 6], [-50, 24], [44, -30]],
      count: 6, chaseSpeed: 3.4, wanderSpeed: 1.2, notice: 8, radius: 0.6, height: 1.25,
    },
    update(dt, t) {
      for (const j of jets) {
        j.t = (j.t + dt * 0.6) % 1;
        const r = 0.6 + j.t * 3.2;
        j.m.position.set(FX + Math.cos(j.a) * r, CURB + 5.2 + Math.sin(j.t * Math.PI) * 1.4 - j.t * 4.2, FZ + Math.sin(j.a) * r);
        j.m.visible = j.m.position.y > CURB + 1.0;
      }
    },
  };
}
