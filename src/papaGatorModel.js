import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { extendChain, rehome, untangle } from './jaw.js';

// Papa Gator: a grown-up alligator lizard (long and slim, with a wedge-shaped head,
// a banded brown back and a very long tail). Magnific 3D model, Tripo P1, rigged.
// The model was made with its mouth open, so it has a real mouth inside (and a tongue):
// the game holds his jaw shut and lets it drop when he gapes or chomps.
// The maker returns { root, rears, update(dt, speed, state, { look, rear }) }: 1 unit long, facing +Z,
// feet on y = 0, so the boss rules (../papaGator.js) can scale him to any size.

// Which bones are which in papagator.glb (three.js drops the "::" from Tripo's names).
// Front legs tripo0_*; the hind legs are tripo1_Left_Limb_0 and (the right one) bone_56.
// His front legs hang off tripoHead_1, so the head is turned from tripoHead_2 on, and
// tripoHead_4 is his lower jaw. Tripo's tail bones stop a third of the way down his tail,
// so `tailMore` bones are added to the end of it when the model loads (./jaw.js).
export const PAPA_RIG = {
  legs: [
    ['tripo0_Left_Limb_0', 0], ['tripo0_Right_Limb_0', Math.PI],   // [bone, gait offset]: diagonal pairs step together
    ['tripo1_Left_Limb_0', Math.PI], ['bone_56', 0],
  ],
  tail: ['bone_81', 'bone_82', 'tripoTail_0', 'tripoTail_1', 'tripoTail_2', 'tripoTail_3'],
  tailMore: 8,
  head: ['tripoHead_2', 'tripoHead_3'],
  chest: ['tripoSpine_2', 'tripoSpine_3'], // bending these lowers his chest and head to the ground
  jaw: 'tripoHead_4',
  tongue: 'tripoHead_9', // near its tip
  strayClaw: ['tripoTail_3', 'bone_56'], // Tripo hung a claw of his right hind foot on a tail bone: it belongs to that leg
};

const Y = new THREE.Vector3(0, 1, 0);
const LIE = 0.5; // how far his chest bends down when he lies flat (radians)
const SHUT = 0.5; // how far his jaw is lifted to shut his mouth: the model's own pose is wide open (radians)
const COIL = 0.11, TRAIL = 0.02; // per tail bone: curled up before a sweep, trailing behind during it

export async function loadPapaGatorModel(url = '/assets/papagator.glb') {
  const gltf = await new GLTFLoader().loadAsync(url);
  const source = gltf.scene;
  source.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.frustumCulled = false; // skinned bounds don't follow the bones
      if (o.material) { o.material.metalness = 0; o.material.roughness = 0.85; }
    }
  });
  // Which way he faces is measured from the skeleton itself: from the tail to the head.
  source.updateMatrixWorld(true);
  const at = (name) => { const b = source.getObjectByName(name); return b ? b.getWorldPosition(new THREE.Vector3()) : null; };
  const headAt = at(PAPA_RIG.head[0]), tailAt = at(PAPA_RIG.tail[1]);
  const F = headAt && tailAt ? headAt.clone().sub(tailAt).setY(0).normalize() : new THREE.Vector3(0, 0, 1); // forward, in the model's own space
  const S = new THREE.Vector3().crossVectors(Y, F);                                                       // across him: turning a bone about this by a positive angle tips it nose-down (checked in the game)
  const facing = Math.atan2(F.x, F.z);
  rehome(source, { from: PAPA_RIG.strayClaw[0], under: PAPA_RIG.strayClaw[1] }); // a claw that would stay behind when he steps
  untangle(source, PAPA_RIG.legs.map((l) => [l[0]]));                           // toes hung partly on another leg's bones
  const tailNames = [...PAPA_RIG.tail, ...extendChain(source, { F, from: PAPA_RIG.tail[PAPA_RIG.tail.length - 1], count: PAPA_RIG.tailMore })]; // a tail that bends all the way down
  // size: measured with the model turned to face +Z
  const probe = new THREE.Group();
  probe.rotation.y = -facing; probe.add(source); probe.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(probe), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
  probe.remove(source);
  const scale = 1 / size.z;
  // Half of him is tail, so "where he is" is the middle of his body (between his four
  // legs), not the middle of his whole length: the boss rules measure everything from there.
  const hips = PAPA_RIG.legs.map(([n]) => at(n)).filter(Boolean);
  const bodyZ = hips.length ? hips.reduce((t, p) => t + p.dot(F), 0) / hips.length : mid.z;

  return function makePapa() {
    const model = cloneSkinned(source);
    const root = new THREE.Group(), turn = new THREE.Group();
    turn.rotation.y = -facing;
    turn.scale.setScalar(scale);
    turn.position.set(-mid.x * scale, -box.min.y * scale, -bodyZ * scale); // middle of his body over the origin, feet on the ground
    root.add(turn); turn.add(model);
    model.updateMatrixWorld(true);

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
    // pose(bone, [[axis, angle], ...]): turn a bone about axes given in the model's own space
    const pose = (b, rots) => {
      const r = rig.get(b);
      if (!r) return;
      acc.identity();
      for (const [axis, ang] of rots) { ta.copy(axis).applyQuaternion(r.parentInv); tq.setFromAxisAngle(ta, ang); acc.premultiply(tq); }
      b.quaternion.copy(acc).multiply(r.rest);
    };
    const wp = new THREE.Vector3(), origin = model.getWorldPosition(new THREE.Vector3());
    const legs = PAPA_RIG.legs.map(([name, pair]) => {
      const b = bones[name];
      if (!b) return null;
      // which side of him the leg is on (a forward swing turns the other way on each side)
      const side = -Math.sign(b.getWorldPosition(wp).sub(origin).applyQuaternion(turn.quaternion.clone().invert()).dot(S)) || 1; // +1 on his right
      return { b, pair, side };
    }).filter(Boolean);
    const tail = tailNames.map((n) => bones[n]).filter(Boolean);
    const head = PAPA_RIG.head.map((n) => bones[n]).filter(Boolean);
    const chest = PAPA_RIG.chest.map((n) => bones[n]).filter(Boolean);
    const jaw = bones[PAPA_RIG.jaw];
    [...legs.map((l) => l.b), ...tail, ...head, ...chest, jaw].forEach(prep);

    let phase = 0, idle = Math.random() * 10, nod = 0, yawTo = 0, lie = 0, open = 0, coil = 0, chomp = 0, was = '';
    const tongue = bones[PAPA_RIG.tongue];
    return {
      root,
      // where his mouth is in the world (the front of his tongue): the lizard he is holding goes there
      mouth: (v) => (tongue ? tongue.getWorldPosition(v) : root.getWorldPosition(v)),
      rears: true, // opts.rear (radians, nose up) lifts his chest and head; the boss rules need not tip him
      update(dt, speed, state, opts = {}) {
        idle += dt;
        const g = Math.min(1, speed);
        phase += dt * (2 + speed * 4); // a slow, heavy walk
        // legs swing forwards and back, diagonal pairs together, each foot lifting as it comes forward
        for (const l of legs) {
          const p = phase + l.pair;
          pose(l.b, [[Y, Math.sin(p) * 0.4 * g * l.side], [F, -Math.max(0, Math.cos(p)) * 0.22 * g * l.side]]);
        }
        // the tail sways, slower when he is lying down
        const lazy = state === 'hidden' ? 0.25 : 1;
        // ...curls round to one side before a tail sweep, and trails a little behind during it
        const dir = opts.sweepDir ?? 1;
        const wantCoil = state === 'sweepWind' ? COIL * dir : state === 'sweep' ? -TRAIL * dir : 0;
        coil += (wantCoil - coil) * Math.min(1, dt * (state === 'sweep' ? 18 : 5));
        tail.forEach((b, i) => pose(b, [[Y, coil + Math.sin(idle * 2 * lazy + phase - i * 0.55) * (0.05 + 0.05 * g) * lazy]]));
        // his head: up to bellow or to rear back for a snap, down asleep, swinging about
        // when he can't find his babies; otherwise it watches the lizard
        const wantNod = state === 'hold' ? -0.2 : state === 'call' || state === 'emerge' ? -0.3 : state === 'snapWind' ? -0.35 : state === 'snap' ? 0.25 : state === 'hidden' ? 0.2 : state === 'sweepWind' ? -0.15 : 0;
        const wantYaw = state === 'fluster' ? Math.sin(idle * 3.2) * 0.7
          : state === 'hold' ? Math.sin(idle * 9) * 0.12 // a little shake of his head
          : state === 'hidden' || state === 'snap' ? 0 : Math.max(-0.7, Math.min(0.7, opts.look ?? 0));
        const k = Math.min(1, dt * (state === 'snap' ? 20 : 6));
        nod += (wantNod - nod) * k; yawTo += (wantYaw - yawTo) * k;
        head.forEach((b) => pose(b, [[Y, yawTo / head.length], [S, nod / head.length]]));
        // his mouth: wide open to bellow, to threaten (the gape of an alligator lizard, before
        // a snap or a tail sweep), snapped shut in the bite, then a chomp or two afterwards
        if (was === 'snap' && state !== 'snap') chomp = 0.7;
        was = state;
        chomp = Math.max(0, chomp - dt);
        const wantOpen = state === 'hold' ? 0.5 + Math.sin(idle * 9) * 0.08 // the lizard is in it
          : state === 'snapWind' ? 1 : state === 'call' || state === 'emerge' ? 0.75 : state === 'sweepWind' ? 0.85 : state === 'sweep' ? 0.4
          : state === 'snap' ? 0 : Math.max(0, Math.sin(chomp * Math.PI * 2 / 0.35)) * 0.55;
        open += (wantOpen - open) * Math.min(1, dt * (state === 'snap' || chomp > 0 ? 30 : 8));
        pose(jaw, [[S, -(1 - open) * SHUT]]);
        // lying down (asleep, or flat out looking for his babies): his chest sinks to the grass
        lie += ((state === 'hidden' ? 1 : state === 'fluster' ? 0.8 : 0) - lie) * Math.min(1, dt * 5);
        // ...and rearing up (bellowing, winding up a snap, his push-ups) lifts it instead
        chest.forEach((b) => pose(b, [[S, (lie * LIE - (opts.rear ?? 0) * 0.6) / chest.length]]));
      },
    };
  };
}

// If his model fails to load: a baby alligator lizard, grown to the same size.
// makeBaby(): { root, update(dt, speed, state) }, `length` units long.
export function bigBaby(makeBaby, length = 1.6) {
  return () => {
    const baby = makeBaby();
    const root = new THREE.Group();
    baby.root.scale.setScalar(1 / length);
    root.add(baby.root);
    return { root, update: (dt, speed, state) => baby.update(dt, speed, state === 'fluster' ? 'tail' : state) };
  };
}
