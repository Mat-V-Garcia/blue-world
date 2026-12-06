import * as THREE from 'three';

// Fixes for the rigged alligator lizard models, done once to a loaded model before it is
// cloned. The models were made with their mouths open (so each has a real mouth inside,
// with a tongue); the game holds the jaw shut and lets it drop to gape or chomp.
//
//  - hingeJaw(): the rig's own jaw bone can sit in the middle of the jaw, so turning it
//    seesaws the chin. This gives the skeleton a new "jaw" bone at the back of the jaw
//    and hands it everything the old jaw bones carried.
//  - extendChain(): a tail whose bones stop part of the way along is stiff from there on.
//    This adds more bones to the end of it.
//  - untangle(): skin on one leg partly carried by a bone of another leg goes to its own leg.
//  - rehome(): a few stray bits of skin can be hung on the wrong bone (a claw on a tail
//    bone, so it stays behind when the foot steps). This hands them to the nearest bone
//    of the limb they belong to.
//
// F is the way the model faces, in its own space (unit vector).

const UP = new THREE.Vector3(0, 1, 0);

function skinOf(source) {
  source.updateMatrixWorld(true);
  let mesh = null;
  source.traverse((o) => { if (o.isSkinnedMesh && !mesh) mesh = o; });
  return mesh;
}

// A new bone under `parent` at the world point `at`, resting as its parent rests.
// With `square`, its own axes are the model's (so scaling it squeezes it across, up or along).
function addBone(mesh, name, parent, at, square = false) {
  const bones = mesh.skeleton.bones, parentAt = bones.indexOf(parent);
  const bone = new THREE.Bone();
  bone.name = name;
  bone.position.copy(parent.worldToLocal(at.clone()));
  if (square) bone.quaternion.copy(parent.getWorldQuaternion(new THREE.Quaternion()).invert());
  parent.add(bone);
  bone.updateMatrix();
  bone.updateMatrixWorld(true);
  // its rest pose follows from its parent's, so it agrees with the rest of the skeleton
  const inverse = new THREE.Matrix4().copy(bone.matrix).invert().multiply(mesh.skeleton.boneInverses[parentAt]);
  bones.push(bone);
  mesh.skeleton.boneInverses.push(inverse);
  return bones.length - 1;
}

// hingeJaw(source, { F, bones, parent })
//   bones:  names of the rig's jaw bones (the lower jaw and tongue)
//   parent: name of the bone the skull is on
// The hinge goes at the back of the jaw, at the height from which the tip of the chin
// swings up to meet the tip of the snout. Returns { name, shut }: the new bone's name and
// how far to turn it (radians, chin up) to shut the mouth; or null if there is no such jaw.
export function hingeJaw(source, { F, bones: names, parent: parentName }) {
  const mesh = skinOf(source);
  if (!mesh) return null;
  const geo = mesh.geometry, pos = geo.attributes.position;
  const skinIndex = geo.attributes.skinIndex, skinWeight = geo.attributes.skinWeight;
  const bones = mesh.skeleton.bones;
  const isJaw = bones.map((b) => names.includes(b.name));
  const parent = bones.find((b) => b.name === parentName);
  const parentAt = bones.indexOf(parent);
  if (!parent || !isJaw.some(Boolean)) return null;

  // the jaw and the skull as they are: every vertex those bones mostly carry, as [forward, height]
  const across = new THREE.Vector3().crossVectors(F, UP);
  const p = new THREE.Vector3(), jaw = [], skull = [];
  let mid = 0;
  for (let i = 0; i < pos.count; i++) {
    let wj = 0, ws = 0;
    for (let k = 0; k < 4; k++) {
      const at = skinIndex.getComponent(i, k), w = skinWeight.getComponent(i, k);
      if (isJaw[at]) wj += w; else if (at === parentAt) ws += w;
    }
    if (wj <= 0.5 && ws <= 0.5) continue;
    p.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    if (wj > 0.5) { jaw.push([p.dot(F), p.y]); mid += p.dot(across); } else skull.push([p.dot(F), p.y]);
  }
  if (!jaw.length || !skull.length) return null;
  mid /= jaw.length;
  const ends = (pts) => pts.reduce(([lo, hi], [f]) => [Math.min(lo, f), Math.max(hi, f)], [Infinity, -Infinity]);
  const [jLo, jHi] = ends(jaw), [, sHi] = ends(skull);
  // the lips at the very front: the top of the chin's tip and the underside of the snout's tip
  const chin = [jHi, Math.max(...jaw.filter(([f]) => f >= jHi - (jHi - jLo) * 0.06).map(([, y]) => y))];
  const snout = [sHi, Math.min(...skull.filter(([f]) => f >= sHi - (jHi - jLo) * 0.06).map(([, y]) => y))];
  // a hinge at the back of the jaw, as far from one tip as from the other
  const hf = jLo + (jHi - jLo) * 0.05;
  const hy = (snout[0] ** 2 - chin[0] ** 2 + snout[1] ** 2 - chin[1] ** 2 - 2 * hf * (snout[0] - chin[0])) / (2 * (snout[1] - chin[1]));
  const shut = Math.atan2(snout[1] - hy, snout[0] - hf) - Math.atan2(chin[1] - hy, chin[0] - hf);
  if (!isFinite(hy) || !(shut > 0)) return null;
  const at = F.clone().multiplyScalar(hf).addScaledVector(across, mid);
  at.y = hy;

  const jawAt = addBone(mesh, 'jaw', parent, at, true);
  mesh.skeleton.init();
  // everything the old jaw bones carried goes to the new one
  for (let i = 0; i < pos.count; i++) {
    let w = 0, slot = -1;
    for (let k = 0; k < 4; k++) {
      if (!isJaw[skinIndex.getComponent(i, k)]) continue;
      w += skinWeight.getComponent(i, k);
      skinWeight.setComponent(i, k, 0);
      if (slot < 0) slot = k;
    }
    if (slot < 0) continue;
    skinIndex.setComponent(i, slot, jawAt);
    skinWeight.setComponent(i, slot, w);
  }
  skinIndex.needsUpdate = true; skinWeight.needsUpdate = true;
  return { name: 'jaw', shut };
}

// extendChain(source, { F, from, count }): `count` more bones behind the bone called
// `from`, evenly spaced to the very end of the model, each carrying its stretch of the
// skin and sharing it with its neighbours at the joints. Returns the new bones' names.
export function extendChain(source, { F, from: fromName, count }) {
  const mesh = skinOf(source);
  if (!mesh) return [];
  const geo = mesh.geometry, pos = geo.attributes.position;
  const skinIndex = geo.attributes.skinIndex, skinWeight = geo.attributes.skinWeight;
  const bones = mesh.skeleton.bones;
  const from = bones.find((b) => b.name === fromName);
  if (!from) return [];
  const start = from.getWorldPosition(new THREE.Vector3());
  const startF = start.dot(F);

  // how far back the model goes, and where its middle line is at the very end
  const p = new THREE.Vector3(), f = new Float32Array(pos.count);
  let endF = Infinity;
  const end = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    f[i] = p.dot(F);
    if (f[i] < endF) { endF = f[i]; end.copy(p); }
  }
  const seg = (startF - endF) / (count + 1);
  if (seg <= 0) return [];

  // joint k is k + 1 segments behind `from`; bone k carries the skin from there back
  const chain = [bones.indexOf(from)], names = [];
  let parent = from;
  for (let k = 0; k < count; k++) {
    const at = start.clone().lerp(end, (k + 1) / (count + 1));
    const name = `${fromName}_more_${k}`;
    chain.push(addBone(mesh, name, parent, at));
    parent = bones[bones.length - 1];
    names.push(name);
  }
  mesh.skeleton.init();

  for (let i = 0; i < pos.count; i++) {
    const d = (startF - f[i]) / seg; // how many segments behind `from`
    if (d < 0.5) continue;           // the front half of `from`'s own stretch stays as it was
    // in the middle of a bone's stretch the skin is all that bone's; at a joint it is shared half and half
    const k = Math.min(count, Math.floor(d)), t = d - k; // t: 0..1 along bone k's stretch
    let a = k, b = k, wb = 0;
    if (t < 0.5 && k > 0) { b = k - 1; wb = 0.5 - t; }
    else if (t >= 0.5 && k < count) { b = k + 1; wb = t - 0.5; }
    skinIndex.setXYZW(i, chain[a], chain[b], 0, 0);
    skinWeight.setXYZW(i, 1 - wb, wb, 0, 0);
  }
  skinIndex.needsUpdate = true; skinWeight.needsUpdate = true;
  return names;
}

// rehome(source, { from, under }): skin that the bone `from` carries but that lies nearer to
// a bone of the limb starting at `under` goes to that nearer bone. Returns how many
// vertices moved.
export function rehome(source, { from: fromName, under: underName }) {
  const mesh = skinOf(source);
  if (!mesh) return 0;
  const geo = mesh.geometry, pos = geo.attributes.position;
  const skinIndex = geo.attributes.skinIndex, skinWeight = geo.attributes.skinWeight;
  const bones = mesh.skeleton.bones;
  const fromAt = bones.findIndex((b) => b.name === fromName);
  const limbRoot = bones.find((b) => b.name === underName);
  if (fromAt < 0 || !limbRoot) return 0;
  const limb = [];
  limbRoot.traverse((o) => { const at = bones.indexOf(o); if (at >= 0) limb.push([at, o.getWorldPosition(new THREE.Vector3())]); });
  const home = bones[fromAt].getWorldPosition(new THREE.Vector3());
  const p = new THREE.Vector3();
  let moved = 0;
  for (let i = 0; i < pos.count; i++) {
    for (let k = 0; k < 4; k++) {
      if (skinIndex.getComponent(i, k) !== fromAt || skinWeight.getComponent(i, k) === 0) continue;
      p.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      let best = -1, near = p.distanceTo(home);
      for (const [at, where] of limb) { const d = p.distanceTo(where); if (d < near) { near = d; best = at; } }
      if (best >= 0) { skinIndex.setComponent(i, k, best); moved++; }
    }
  }
  if (moved) skinIndex.needsUpdate = true;
  return moved;
}

// untangle(source, limbs): each limb is a list of the names of its top bones. Skin on one leg
// that is partly carried by a bone of another leg (a toe hung on the other foot stretches
// into a spike as the feet move apart) is handed to the nearest bone of the leg it is on.
// Which leg that is goes by where the skin is, since the weights are what is wrong. Only a
// bone more than twice as far away as the leg's own nearest bone counts as another leg's,
// so skin on the body between two legs keeps both. Returns how many vertices changed.
export function untangle(source, limbs) {
  const mesh = skinOf(source);
  if (!mesh) return 0;
  const geo = mesh.geometry, pos = geo.attributes.position;
  const skinIndex = geo.attributes.skinIndex, skinWeight = geo.attributes.skinWeight;
  const bones = mesh.skeleton.bones;
  const limbOf = new Array(bones.length).fill(-1);
  const where = bones.map((b) => b.getWorldPosition(new THREE.Vector3()));
  limbs.forEach((roots, l) => roots.forEach((name) => {
    bones.find((b) => b.name === name)?.traverse((o) => { const at = bones.indexOf(o); if (at >= 0) limbOf[at] = l; });
  }));
  const p = new THREE.Vector3();
  let changed = 0;
  for (let i = 0; i < pos.count; i++) {
    let onLimb = false;
    for (let k = 0; k < 4; k++) if (skinWeight.getComponent(i, k) > 0 && limbOf[skinIndex.getComponent(i, k)] >= 0) onLimb = true;
    if (!onLimb) continue;
    p.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    let home = -1, near = Infinity;
    for (let b = 0; b < bones.length; b++) {
      if (limbOf[b] < 0) continue;
      const d = p.distanceTo(where[b]);
      if (d < near) { near = d; home = b; }
    }
    let moved = false;
    for (let k = 0; k < 4; k++) {
      const at = skinIndex.getComponent(i, k);
      if (skinWeight.getComponent(i, k) === 0 || limbOf[at] < 0 || limbOf[at] === limbOf[home]) continue;
      if (p.distanceTo(where[at]) <= near * 2) continue;
      skinIndex.setComponent(i, k, home);
      moved = true;
    }
    if (moved) changed++;
  }
  if (changed) skinIndex.needsUpdate = true;
  return changed;
}
