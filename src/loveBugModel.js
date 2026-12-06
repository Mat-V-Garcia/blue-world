import * as THREE from 'three';
import { toon } from './materials.js';

// The love bug: a small round bug with two wings that are hearts. Built here from a few
// simple shapes; every bug shares the same geometry and materials.
// It faces +z. The wings stand up behind its head, side by side, and open and close.

// A heart, point down, about 1 tall and 1.2 wide, centred on x.
function heartShape() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.5);
  s.bezierCurveTo(-0.15, -0.3, -0.6, -0.05, -0.6, 0.22);
  s.bezierCurveTo(-0.6, 0.5, -0.2, 0.58, 0, 0.3);
  s.bezierCurveTo(0.2, 0.58, 0.6, 0.5, 0.6, 0.22);
  s.bezierCurveTo(0.6, -0.05, 0.15, -0.3, 0, -0.5);
  return s;
}
// A wing: the heart made a little thick, leaning out, with its inner edge on the hinge (x = 0).
function wingGeo(size, depth) {
  const g = new THREE.ExtrudeGeometry(heartShape(), { depth, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2, curveSegments: 10 });
  g.translate(0, 0, -depth / 2);
  g.scale(size, size, 1);
  g.rotateZ(-0.22);
  return g;
}

export function createLoveBugModel() {
  const WING = 0.46;
  const geo = {
    wing: wingGeo(WING, 0.04).translate(WING * 0.68, WING * 0.5, 0),
    spot: wingGeo(WING * 0.5, 0.14).translate(WING * 0.68, WING * 0.53, 0), // the paler heart inside, showing on both sides
    body: new THREE.SphereGeometry(0.13, 12, 8).scale(1, 0.85, 1.45),
    head: new THREE.SphereGeometry(0.1, 12, 8),
    eye: new THREE.SphereGeometry(0.036, 8, 6),
    pupil: new THREE.SphereGeometry(0.018, 6, 4),
    cheek: new THREE.SphereGeometry(0.028, 6, 4),
    feeler: new THREE.CylinderGeometry(0.008, 0.008, 0.16, 4).translate(0, 0.08, 0),
    tip: new THREE.SphereGeometry(0.026, 6, 4),
  };
  const mat = {
    wing: toon(0xff3b6b, { emissive: 0x8a0025, emissiveIntensity: 0.45 }), // a little of its own light, so it is red in the shade too
    spot: toon(0xffc2d4, { emissive: 0x8a3050, emissiveIntensity: 0.3 }),
    body: toon(0x5a2a44),
    white: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    dark: new THREE.MeshBasicMaterial({ color: 0x1c0f18 }),
    cheek: toon(0xff8fb0),
  };
  const part = (g, m, x, y, z, parent) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); parent.add(o); return o; };

  // one bug: { root, flap(open) } with open from 0 (wings together) to 1 (wide open)
  return function make() {
    const root = new THREE.Group();
    part(geo.body, mat.body, 0, 0.14, -0.04, root).castShadow = true;
    part(geo.head, mat.body, 0, 0.19, 0.17, root);
    for (const s of [-1, 1]) {
      part(geo.eye, mat.white, s * 0.045, 0.22, 0.245, root);
      part(geo.pupil, mat.dark, s * 0.045, 0.222, 0.275, root);
      part(geo.cheek, mat.cheek, s * 0.085, 0.17, 0.215, root);
      const f = part(geo.feeler, mat.dark, s * 0.035, 0.27, 0.19, root);
      f.rotation.set(0.5, 0, -s * 0.45);
      part(geo.tip, mat.wing, 0, 0.16, 0, f);
    }
    // the wings lean back a little so they face whoever the bug is looking at
    const wings = new THREE.Group();
    wings.position.set(0, 0.2, -0.04);
    wings.rotation.x = -0.3;
    root.add(wings);
    const hinges = [1, -1].map((s) => {
      const h = new THREE.Group();
      h.position.x = s * 0.03;
      wings.add(h);
      part(geo.wing, mat.wing, 0, 0, 0, h).castShadow = true;
      part(geo.spot, mat.spot, 0, 0, 0, h);
      return h;
    });
    function flap(open) {
      const a = 0.75 * (1 - open); // how far each wing swings forward from wide open
      hinges[0].rotation.y = -a;
      hinges[1].rotation.y = Math.PI + a;
    }
    flap(1);
    return { root, flap };
  };
}
