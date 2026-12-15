import * as THREE from 'three';
import { toon } from '../materials.js';
import { setGround } from '../world.js';
import { LEVELS, levelLabel } from './index.js';
import { nameAt } from './difficulty.js';
import { ROOM, ROOMS, spotsIn, lockOf, bounds } from '../hubLayout.js';

// The map room: where a level is chosen. A blueprint: blue floor and back wall ruled with
// a white grid, on pale paper. Every level is a round pad on the floor (the places have a
// little model standing on it, the bosses their picture floating over it), and portals
// against the back wall lead to the inverted room and the Blue World room.
// Where everything is, and what is locked: ../hubLayout.js. All three rooms are built
// here, far apart; only the one the lizard is in is shown (see hub.show).

const PAPER = 0xf1eee6, GOLD = 0xffd34d, GREY = 0x8a8f98;
const WALL_H = 14;

// Blueprint paper: a square of it is 4 units, ruled every unit, bolder round the square.
function gridTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#2f9fdc';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#ffffff';
  for (let i = 0; i <= 4; i++) {
    g.globalAlpha = i % 4 === 0 ? 0.95 : 0.5;
    g.lineWidth = i % 4 === 0 ? 5 : 2;
    g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, 256); g.moveTo(0, i * 64); g.lineTo(256, i * 64); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
const ruled = (tex, rx, ry) => { const t = tex.clone(); t.repeat.set(rx, ry); t.needsUpdate = true; return t; };

// A picture that always faces the camera. It keeps its own colours in the flipped room
// (layer 1: see ../flip.js), so a padlock is still a padlock there.
function sprite(canvas, w, h) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, fog: false }));
  s.scale.set(w, h, 1);
  s.layers.enable(1);
  return s;
}
function emoji(ch, size = 1.5) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.font = '96px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(ch, 64, 70);
  return sprite(c, size, size);
}
// A name plate. set(text) writes something else on it.
function label(text) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 96;
  const s = sprite(c, 3.7, 0.69);
  s.set = (words) => {
    const g = c.getContext('2d');
    g.clearRect(0, 0, 512, 96);
    g.font = '600 44px Fredoka, system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const w = Math.min(496, g.measureText(words).width + 44);
    g.fillStyle = 'rgba(16, 52, 92, 0.82)';
    g.beginPath();
    if (g.roundRect) g.roundRect(256 - w / 2, 10, w, 76, 38); else g.rect(256 - w / 2, 10, w, 76); // (older tablets have no roundRect)
    g.fill();
    g.fillStyle = '#ffffff';
    g.fillText(words, 256, 50, 460);
    s.material.map.needsUpdate = true;
  };
  s.set(text);
  return s;
}

// ---------- The little models that stand on the places' pads ----------
const mesh = (geo, color, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, toon(color)); m.position.set(x, y, z); return m; };
const MODELS = {
  desert() { // a mesa, a cactus and the sun
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(0.55, 0.85, 1.0, 9), 0xd9773f, -0.1, 0.5, -0.1));
    g.add(mesh(new THREE.CylinderGeometry(0.6, 0.56, 0.16, 9), 0xf0a860, -0.1, 1.06, -0.1));
    g.add(mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.9, 8), 0x4f9a4a, 0.78, 0.45, 0.35));
    g.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.36, 6), 0x4f9a4a, 0.95, 0.62, 0.35));
    g.add(mesh(new THREE.SphereGeometry(0.3, 14, 10), 0xffd34d, -0.7, 1.75, -0.4));
    return g;
  },
  shops() { // a row of shops with an awning, and the clock tower
    const g = new THREE.Group();
    g.add(mesh(new THREE.BoxGeometry(1.5, 0.8, 0.9), 0xf1e3c8, -0.15, 0.4, 0));
    g.add(mesh(new THREE.BoxGeometry(1.56, 0.12, 0.34), 0xd8463c, -0.15, 0.62, 0.55));
    g.add(mesh(new THREE.BoxGeometry(1.3, 0.3, 0.04), 0x7fb6e6, -0.15, 0.3, 0.46));
    g.add(mesh(new THREE.BoxGeometry(0.5, 1.5, 0.6), 0xb8c3cf, 0.75, 0.75, -0.1));
    g.add(mesh(new THREE.ConeGeometry(0.42, 0.35, 4).rotateY(Math.PI / 4), 0xd8463c, 0.75, 1.67, -0.1));
    return g;
  },
  yard() { // a house and its tree
    const g = new THREE.Group();
    g.add(mesh(new THREE.BoxGeometry(1.15, 0.8, 1.0), 0xf5e2b8, 0.25, 0.4, 0));
    g.add(mesh(new THREE.ConeGeometry(0.95, 0.6, 4).rotateY(Math.PI / 4), 0xc94f3d, 0.25, 1.1, 0));
    g.add(mesh(new THREE.BoxGeometry(0.26, 0.48, 0.04), 0x7a4a2c, 0.1, 0.24, 0.51));
    g.add(mesh(new THREE.BoxGeometry(0.3, 0.26, 0.04), 0x7fb6e6, 0.55, 0.45, 0.51));
    g.add(mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.8, 7), 0x7a4a2c, -0.75, 0.4, -0.25));
    g.add(mesh(new THREE.SphereGeometry(0.55, 12, 9), 0x4f9a4a, -0.75, 1.1, -0.25));
    return g;
  },
  hills() { // the blue hills
    const g = new THREE.Group();
    const hill = (r, x, z, color) => { const m = mesh(new THREE.SphereGeometry(r, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), color, x, 0, z); m.scale.y = 1.25; return m; };
    g.add(hill(0.8, -0.25, -0.2, 0x3f7fd0), hill(0.6, 0.55, 0.15, 0x5b9be6), hill(0.42, -0.5, 0.55, 0x2f63b8));
    return g;
  },
};
const MODEL_SCALE = 1.4, MODEL_R = 1.4, MODEL_TOP = 1.5; // every model is bumped into (and climbed) as a low round block
// which model a level gets: the place it is (the inverted places are the same places)
const modelFor = (level) => level.finale ? 'hills' : ['desert', 'shops', 'yard'][Math.floor(((level.id - 1) % 6) / 2)];

// open: the highest level unlocked. difficulty: on Hard, Papa Gator has another name.
export async function build(scene, { open = 1, difficulty } = {}) {
  const grid = gridTexture();
  const paper = new THREE.Color(PAPER);
  const colliders = [], solids = [], rooms = {}, spinning = [], bobbing = [], pads = [], portals = [];
  const flat = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
  const padGeo = new THREE.CircleGeometry(ROOM.PAD_R - 0.18, 40).rotateX(-Math.PI / 2);
  const rimGeo = new THREE.RingGeometry(ROOM.PAD_R - 0.18, ROOM.PAD_R, 48).rotateX(-Math.PI / 2);
  const dotGeo = new THREE.CircleGeometry(0.13, 10).rotateX(-Math.PI / 2);
  const dotMat = flat(0xffffff);

  for (const room of ROOMS) {
    const g = new THREE.Group(); // (things are placed in world coordinates: the group only shows and hides them)
    rooms[room.id] = g;
    scene.add(g);
    const add = (m, shadow = false) => { if (shadow) m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); g.add(m); return m; };

    // the paper all round (a shell, not scene.background: three.js wipes the picture to draw
    // that, which would undo the colour flip in the inverted room)
    const shell = new THREE.Mesh(new THREE.SphereGeometry(450, 16, 8), new THREE.MeshBasicMaterial({ color: PAPER, side: THREE.BackSide, fog: false, depthWrite: false }));
    shell.position.set(room.x, 0, room.z);
    add(shell);
    // floor and back wall
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.HALF_X * 2, ROOM.HALF_Z * 2).rotateX(-Math.PI / 2),
      toon(0xffffff, { map: ruled(grid, ROOM.HALF_X / 2, ROOM.HALF_Z / 2) }));
    floor.position.set(room.x, 0, room.z);
    floor.receiveShadow = true;
    add(floor);
    // (the wall faces away from the sun, so it is drawn unlit or it would be nearly black)
    const wall = new THREE.Mesh(new THREE.BoxGeometry(ROOM.HALF_X * 2, WALL_H, 1),
      new THREE.MeshBasicMaterial({ color: 0xe4eef5, map: ruled(grid, ROOM.HALF_X / 2, WALL_H / 4) }));
    wall.position.set(room.x, WALL_H / 2, room.z - ROOM.HALF_Z - 0.5);
    add(wall);
    solids.push(wall);
    colliders.push({ type: 'box', x: wall.position.x, z: wall.position.z, hx: ROOM.HALF_X, hz: 0.5, angle: 0, bottom: -100, top: WALL_H, climbable: false });

    const spots = spotsIn(room.id);
    // a dotted line from pad to pad, in the order the levels are played
    const way = spots.filter((s) => s.kind === 'level');
    for (let i = 1; i < way.length; i++) {
      const a = way[i - 1], b = way[i], d = Math.hypot(b.x - a.x, b.z - a.z);
      for (let k = ROOM.PAD_R + 0.5; k <= d - ROOM.PAD_R - 0.4; k += 0.7) {
        const dot = new THREE.Mesh(dotGeo, dotMat);
        dot.position.set(a.x + (b.x - a.x) * k / d, 0.03, a.z + (b.z - a.z) * k / d);
        add(dot);
      }
    }

    for (const spot of spots) {
      if (spot.kind === 'portal') {
        // a ring standing on the floor against the wall, with a swirl turning inside it
        const ring = add(new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.22, 12, 40), flat(spot.color)));
        ring.position.set(spot.x, 1.75, spot.z);
        const disc = add(new THREE.Mesh(new THREE.CircleGeometry(1.55, 40), new THREE.MeshBasicMaterial({ map: swirl(spot.color) })));
        disc.position.set(spot.x, 1.75, spot.z);
        const name = add(label(spot.to === 2 ? 'Inverted World' : spot.to === 3 ? 'Blue World' : 'Back'));
        name.position.set(spot.x, 4.3, spot.z);
        const lock = add(emoji('🔒', 1.3));
        lock.position.set(spot.x, 1.75, spot.z + 0.4);
        for (const side of [-1, 1]) colliders.push({ type: 'circle', x: spot.x + side * 1.7, z: spot.z, r: 0.25, bottom: -100, top: 3.7, climbable: false });
        portals.push({ spot, ring, disc, lock });
        spinning.push(disc);
        continue;
      }
      const fill = add(new THREE.Mesh(padGeo, flat(0xffffff, 0.28)));
      fill.position.set(spot.x, 0.02, spot.z);
      const rim = add(new THREE.Mesh(rimGeo, flat(0xffffff)));
      rim.position.set(spot.x, 0.025, spot.z);
      if (spot.kind === 'sign') {
        // the difficulty signpost
        const post = add(mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.5, 8), 0x7a4a2c, spot.x, 0.75, spot.z), true);
        add(mesh(new THREE.BoxGeometry(1.5, 0.7, 0.1), 0xfff6e8, spot.x, 1.55, spot.z), true);
        solids.push(post);
        colliders.push({ type: 'circle', x: spot.x, z: spot.z, r: 0.25, bottom: -100, top: 1.9, climbable: false });
        const name = add(label('Difficulty'));
        name.position.set(spot.x, 2.6, spot.z);
        continue;
      }
      const level = LEVELS[spot.levelId - 1];
      let top = 2.0;
      if (level.boss) {
        const face = add(emoji(level.icon, 1.7));
        face.position.set(spot.x, 1.25, spot.z);
        bobbing.push({ o: face, y: 1.25, amp: 0.12, phase: spot.levelId });
      } else {
        const model = add(MODELS[modelFor(level)](), true);
        model.position.set(spot.x, 0, spot.z);
        model.scale.setScalar(MODEL_SCALE);
        solids.push(model);
        colliders.push({ type: 'circle', x: spot.x, z: spot.z, r: MODEL_R, bottom: -100, top: MODEL_TOP, climbable: true });
        top = 3.1;
      }
      const name = add(label(''));
      name.position.set(spot.x, top + 0.55, spot.z);
      const lock = add(emoji('🔒', 1.1));
      lock.position.set(spot.x + 1.2, 0.9, spot.z + 1.2);
      const arrow = add(emoji('⬇️', 1.0)); // bounces over the next level to play
      arrow.position.set(spot.x, top + 1.55, spot.z);
      bobbing.push({ o: arrow, y: top + 1.55, amp: 0.22, phase: 0, fast: true });
      pads.push({ spot, level, fill, rim, name, lock, arrow });
    }
  }

  // Light each pad and portal for what is open now.
  function refresh(nowOpen, nowDifficulty = difficulty) {
    open = nowOpen; difficulty = nowDifficulty;
    for (const p of pads) {
      const locked = !!lockOf(p.spot, open), next = p.level.id === Math.min(open, LEVELS.length);
      p.rim.material.color.set(locked ? GREY : next ? GOLD : 0xffffff);
      p.fill.material.color.set(locked ? 0x3b4652 : next ? GOLD : 0xffffff);
      p.fill.material.opacity = locked ? 0.4 : 0.28;
      p.lock.visible = locked;
      p.arrow.visible = next;
      p.name.set(`${p.level.boss ? '' : `${levelLabel(p.level).slice(6)} · `}${nameAt(p.level, difficulty)}`);
    }
    for (const p of portals) {
      const locked = !!lockOf(p.spot, open);
      p.open = !locked;
      p.ring.material.color.set(locked ? GREY : p.spot.color);
      p.disc.material.color.set(locked ? 0x59606b : 0xffffff);
      p.lock.visible = locked;
    }
  }
  refresh(open);

  // Show one room (the others are hidden) and keep the lizard on its floor.
  let shown = 0;
  function show(roomId) {
    shown = roomId;
    for (const r of ROOMS) rooms[r.id].visible = r.id === roomId;
    setGround({ height: () => 0, radius: ROOM.GAP, bounds: bounds(roomId) });
  }
  show(1);

  return {
    colliders,
    solids,
    horizonColor: paper,
    pebbleSpots: [],
    enemies: { kind: 'tarantula', count: 0 },
    hub: { show, refresh, get room() { return shown; } },
    update(dt, t) {
      for (const p of portals) if (p.open) p.disc.rotation.z -= dt * 0.9;
      for (const b of bobbing) b.o.position.y = b.y + Math.sin(t * (b.fast ? 5 : 2) + b.phase) * b.amp;
    },
  };
}

// What turns inside a portal: arms of its colour winding in to a bright middle.
function swirl(color) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d'), col = new THREE.Color(color), css = (k) => `#${col.clone().multiplyScalar(k).getHexString()}`;
  g.fillStyle = css(0.45);
  g.fillRect(0, 0, 256, 256);
  g.lineCap = 'round';
  for (let arm = 0; arm < 5; arm++) {
    g.strokeStyle = arm % 2 ? css(1) : '#ffffff';
    g.globalAlpha = arm % 2 ? 0.9 : 0.55;
    g.lineWidth = 13;
    g.beginPath();
    for (let i = 0; i <= 60; i++) {
      const r = 6 + i * 2.1, a = arm * (Math.PI * 2 / 5) + i * 0.085;
      g[i ? 'lineTo' : 'moveTo'](128 + Math.cos(a) * r, 128 + Math.sin(a) * r);
    }
    g.stroke();
  }
  g.globalAlpha = 1;
  const glow = g.createRadialGradient(128, 128, 0, 128, 128, 60);
  glow.addColorStop(0, 'rgba(255,255,255,0.95)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
