import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { toon } from './materials.js';
import { hingeJaw } from './jaw.js';

// Baby alligator lizards for the blue hills. They face +Z and are about 1.6 long: about
// the hero's size, low to the ground, brown with dark bands on top and pale cream underneath.

// ---------- Built from shapes (used if the 3D model is missing) ----------
// update(dt, speed, state): state is the enemy manager's state string —
// 'scared' lifts the tail and hurries the legs, 'tail' dips the head to nibble.
export function createSimpleGator() {
  const brown = toon(0x9a6b42), dark = toon(0x5a3d26), cream = toon(0xe9dcc0);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xe8d36a });
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), brown);
  torso.scale.set(1, 0.72, 2); torso.position.set(0, 0.2, 0);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 8), cream);
  belly.scale.set(1.02, 0.6, 1.9); belly.position.set(0, 0.15, 0.02);
  body.add(torso, belly);

  const head = new THREE.Group(); head.position.set(0, 0.24, 0.42);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), brown);
  skull.scale.set(1, 0.8, 1.25);
  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), brown);
  snout.scale.set(1, 0.7, 1.3); snout.position.set(0, -0.02, 0.17);
  const throat = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), cream);
  throat.scale.set(1, 0.6, 1.2); throat.position.set(0, -0.08, 0.04);
  head.add(skull, snout, throat);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), eyeMat);
    eye.position.set(0.11 * s, 0.06, 0.08);
    head.add(eye);
  }
  body.add(head);

  // two rows of little keeled scales down the back
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
    const ridge = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.07, 4), dark);
    ridge.position.set(0.07 * s, 0.35 - Math.abs(i - 2.5) * 0.012, 0.28 - i * 0.11);
    body.add(ridge);
  }

  // sprawled legs, pivoting at the body
  const legs = [];
  for (const [sx, z, front] of [[1, 0.22, true], [-1, 0.22, true], [1, -0.24, false], [-1, -0.24, false]]) {
    const leg = new THREE.Group(); leg.position.set(0.15 * sx, 0.17, z);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.2, 6), brown);
    upper.rotation.z = sx * 1.1; upper.position.set(0.08 * sx, -0.04, 0);
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), dark);
    foot.scale.set(1.2, 0.5, 1.5); foot.position.set(0.17 * sx, -0.14, 0.03);
    leg.add(upper, foot);
    body.add(leg);
    legs.push({ leg, pair: (sx > 0) === front ? 0 : Math.PI });
  }

  // tail: a chain that tapers and wags
  const tailSegs = [];
  let parent = body, r = 0.1;
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Group();
    if (i === 0) seg.position.set(0, 0.2, -0.34); else seg.position.z = -0.13;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r, 0.15, 7), i % 2 ? dark : brown);
    m.rotation.x = -Math.PI / 2; m.position.z = -0.065;
    seg.add(m); parent.add(seg); tailSegs.push(seg);
    parent = seg; r *= 0.8;
  }

  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  let phase = Math.random() * 10, idle = Math.random() * 10, fright = 0, nibble = 0;
  return {
    root,
    update(dt, speed, state) {
      idle += dt;
      const g = Math.min(1, speed);
      phase += dt * (3 + speed * 7);
      fright = THREE.MathUtils.lerp(fright, state === 'scared' ? 1 : 0, Math.min(1, dt * 10));
      nibble = THREE.MathUtils.lerp(nibble, state === 'tail' && g < 0.1 ? 1 : 0, Math.min(1, dt * 8));
      for (const l of legs) l.leg.rotation.y = Math.sin(phase + l.pair) * 0.6 * g;
      body.rotation.y = Math.sin(phase) * 0.12 * g; // the waddle
      tailSegs.forEach((s, i) => {
        s.rotation.y = Math.sin(idle * 3 + phase - i * 0.7) * (0.12 + 0.1 * g);
        s.rotation.x = i === 0 ? fright * 0.5 : fright * 0.12;
      });
      head.rotation.x = nibble * (0.45 + Math.sin(idle * 12) * 0.15);
      head.rotation.y = g < 0.05 && !nibble ? Math.sin(idle * 0.7) * 0.35 : 0;
    },
  };
}

// ---------- Magnific 3D baby alligator lizard (Tripo P1, rigged) ----------
const LENGTH = 1.6; // nose to tail tip, in game units
// The model's open lower jaw is wider and longer than its snout. Shut, it is squeezed to
// fit under it: [across, up, along], as a share of its open size.
const SQUEEZE = [0.72, 1, 0.86];
const Y = new THREE.Vector3(0, 1, 0);

export async function loadGatorModel(url = '/assets/gatorlizard.glb') {
  const gltf = await new GLTFLoader().loadAsync(url);
  const source = gltf.scene;
  source.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.frustumCulled = false; // skinned bounds don't follow the bones
      if (o.material) { o.material.metalness = 0; o.material.roughness = 0.85; }
    }
  });
  // size and facing are measured from the model itself: longest side = nose to tail
  const box = new THREE.Box3().setFromObject(source), size = box.getSize(new THREE.Vector3());
  const alongX = size.x >= size.z;
  const scale = LENGTH / Math.max(size.x, size.z);
  // the model's own forward (nose) and right-hand directions: bones are turned about these
  const F = alongX ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
  const S = new THREE.Vector3().crossVectors(F, Y);
  const hinge = hingeJaw(source, { F, bones: GATOR_RIG.jaw, parent: GATOR_RIG.skull }); // a jaw that hinges at the back, and how far it turns to shut

  return function makeGator() {
    const model = cloneSkinned(source);
    const root = new THREE.Group();
    const turn = new THREE.Group();
    turn.rotation.y = alongX ? -Math.PI / 2 : 0; // the model's nose -> game +Z
    turn.scale.setScalar(scale);
    turn.position.y = -box.min.y * scale;
    root.add(turn);
    turn.add(model);
    model.updateMatrixWorld(true);
    const baseY = turn.position.y;

    const bones = {};
    model.traverse((o) => { if (o.isBone) bones[o.name] = o; });
    const modelInv = new THREE.Matrix4().copy(model.matrixWorld).invert();
    const rig = new Map();
    const prep = (b) => {
      if (!b) return;
      const pm = new THREE.Matrix4().multiplyMatrices(modelInv, b.parent.matrixWorld);
      const pq = new THREE.Quaternion();
      pm.decompose(new THREE.Vector3(), pq, new THREE.Vector3());
      rig.set(b, { rest: b.quaternion.clone(), parentInv: pq.invert() });
    };
    const tq = new THREE.Quaternion(), ta = new THREE.Vector3(), acc = new THREE.Quaternion();
    // pose(bone, [[axis, angle], ...]) — combined rotation in model space
    const pose = (b, rots) => {
      if (!b) return;
      const r = rig.get(b);
      acc.identity();
      for (const [axis, ang] of rots) { ta.copy(axis).applyQuaternion(r.parentInv); tq.setFromAxisAngle(ta, ang); acc.premultiply(tq); }
      b.quaternion.copy(acc).multiply(r.rest);
    };
    const RIG = GATOR_RIG;
    const legs = RIG.legs.map(([name, side, pair]) => ({ b: bones[name], side, pair })).filter((l) => l.b);
    const tail = RIG.tail.map((n) => bones[n]).filter(Boolean);
    const head = bones[RIG.head];
    const jaw = hinge ? bones[hinge.name] : null;
    [...legs.map((l) => l.b), ...tail, head, jaw].forEach(prep);

    let phase = Math.random() * 10, idle = Math.random() * 10, fright = 0, nibble = 0, open = 0, nip = 0;
    return {
      root,
      update(dt, speed, state) {
        idle += dt;
        const g = Math.min(1, speed);
        phase += dt * (3 + speed * 7);
        fright = THREE.MathUtils.lerp(fright, state === 'scared' ? 1 : 0, Math.min(1, dt * 10));
        nibble = THREE.MathUtils.lerp(nibble, state === 'tail' && g < 0.1 ? 1 : 0, Math.min(1, dt * 8));
        // legs swing forwards and back about the upright axis, diagonal pairs together
        // and each foot lifts a little as it comes forward
        for (const l of legs) {
          const p = phase + l.pair;
          pose(l.b, [[Y, Math.sin(p) * 0.5 * g * l.side], [F, -Math.max(0, Math.cos(p)) * 0.3 * g * l.side]]);
        }
        // tail wags from side to side, more when running; lifts when scared
        tail.forEach((b, i) => pose(b, [[Y, Math.sin(idle * 3 + phase - i * 0.7) * (0.1 + 0.1 * g)], [S, i === 0 ? -fright * 0.4 : 0]]));
        // head looks about when idle, dips to nibble a dropped tail
        pose(head, [[Y, g < 0.05 && !nibble ? Math.sin(idle * 0.7) * 0.3 : 0], [S, -nibble * (0.35 + Math.sin(idle * 12) * 0.12)]]);
        // the mouth: wide open when frightened (an alligator lizard's threat), a quick
        // chomp or two when it nips, little bites at a dropped tail
        nip = state === 'nip' ? nip + dt : 0;
        const wantOpen = state === 'scared' ? 0.9 : state === 'nip' ? Math.max(0, Math.sin(nip * Math.PI * 2 / 0.3)) * 0.8
          : nibble > 0.5 ? Math.max(0, Math.sin(idle * 12)) * 0.5 : 0;
        open += (wantOpen - open) * Math.min(1, dt * (state === 'nip' ? 30 : 10));
        if (jaw) {
          const shut = 1 - open, q = SQUEEZE;
          pose(jaw, [[S, shut * hinge.shut]]);
          jaw.scale.set(1 - shut * (1 - q[0]), 1 - shut * (1 - q[1]), 1 - shut * (1 - q[2]));
        }
        // the waddle: a little sway and bob
        turn.rotation.y = (alongX ? -Math.PI / 2 : 0) + Math.sin(phase) * 0.1 * g;
        turn.position.y = baseY + Math.abs(Math.sin(phase)) * 0.02 * g;
      },
    };
  };
}

// Which bones are which in gatorlizard.glb (three.js drops the "::" from Tripo's names).
// The model faces +Z with Y up, 1 unit long, and was made with its mouth open. Tripo's
// names for this one are muddled: the front legs are bone_12 (left) and bone_18 (right),
// the hind legs tripo0_Left_Limb_0 and tripo1_Right_Limb_0, and the tail starts with
// three bones called tripo1_Left_Limb_*. The front legs hang off tripoHead_1, so the head
// is turned from tripoHead_2 on. tripoHead_4 and _5 carry the lower jaw, off tripoHead_3.
// legs: [bone, side (+1 is his right: mirrors the swing), gait offset]
export const GATOR_RIG = {
  legs: [
    ['bone_12', -1, 0], ['bone_18', 1, Math.PI],
    ['tripo0_Left_Limb_0', -1, Math.PI], ['tripo1_Right_Limb_0', 1, 0],
  ],
  tail: ['tripo1_Left_Limb_0', 'tripo1_Left_Limb_1', 'tripo1_Left_Limb_2', 'tripoTail_0', 'tripoTail_1', 'tripoTail_2', 'tripoTail_3', 'tripoTail_4', 'tripoTail_5'],
  head: 'tripoHead_2',
  skull: 'tripoHead_3',
  jaw: ['tripoHead_4', 'tripoHead_5'],
};
