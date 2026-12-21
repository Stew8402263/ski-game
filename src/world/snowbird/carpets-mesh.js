// Draws the lifts that run on the snow: magic carpets (a dark belt between
// low yellow side walls, following the ground) and the Peruvian Tunnel's two
// portals (a concrete arch with a snowy top at the end of a cut into the
// slope, see tunnel-cut.js, with the belt running in along the cut). Nothing is drawn through the mountain: no
// cable, towers or cabins. Each kind of part is one instanced draw call.
import * as THREE from 'three';
import { palette } from '../look/palette.js';
import { box, castsShadow, mergeParts, partsMaterial } from '../look/parts.js';
import { cablePoint } from './lift-line.js';

/** @typedef {import('./lift-line.js').LiftLine} LiftLine */

/** One metre of belt along z, its top 0.3 m above the snow. */
function beltGeometry() {
  return mergeParts([
    { geo: box(1.3, 0.3, 1), at: [0, 0.15, 0], color: palette.cable },
    { geo: box(0.18, 0.55, 1), at: [0.78, 0.27, 0], color: palette.stationTrim },
    { geo: box(0.18, 0.55, 1), at: [-0.78, 0.27, 0], color: palette.stationTrim },
  ]);
}

/** A tunnel portal: its mouth at z = 0 facing -z, the tunnel running off to +z. */
function portalGeometry() {
  return mergeParts([
    { geo: box(1.6, 5.5, 7), at: [-3.3, 2.75, 3.5], color: palette.concrete },
    { geo: box(1.6, 5.5, 7), at: [3.3, 2.75, 3.5], color: palette.concrete },
    { geo: box(8.2, 1.4, 7), at: [0, 6.2, 3.5], color: palette.concrete },
    { geo: box(8.8, 0.5, 1), at: [0, 6.6, 0.4], color: palette.stationTrim },
    { geo: box(8.6, 0.7, 7.4), at: [0, 7.25, 3.7], color: palette.roofSnow },
    // The dark inside, just behind the mouth (the hillside closes in behind
    // it), and the floor under the belt.
    { geo: box(5, 5.5, 0.3), at: [0, 2.75, 1.2], color: 0x151820 },
    { geo: box(5, 0.2, 7), at: [0, -0.05, 3.5], color: palette.concrete },
  ]);
}

/**
 * @param {THREE.Group} group
 * @param {LiftLine[]} lifts all lifts; only carpets and tunnels are drawn here
 * @param {{ cutLength: number }} o metres from each end of a tunnel to its portal
 */
export function createCarpetsMesh(group, lifts, o) {
  const mat = partsMaterial();
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  const zAxis = new THREE.Vector3(0, 0, 1), yAxis = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
  const carpets = lifts.filter((l) => l.style === 'carpet');
  const tunnels = lifts.filter((l) => l.style === 'tunnel');

  // Belt pieces: every stretch of each carpet, and the cut in front of each tunnel portal.
  /** @type {{ x: number, y: number, z: number }[][]} */
  const pieces = [];
  for (const l of carpets) for (let i = 0; i + 1 < l.cable.length; i++) pieces.push([l.cable[i], l.cable[i + 1]]);
  for (const l of tunnels) {
    const cut = Math.min(o.cutLength + 1, l.length / 2);
    pieces.push([cablePoint(l, 0), cablePoint(l, cut)], [cablePoint(l, l.length - cut), cablePoint(l, l.length)]);
  }
  if (pieces.length) {
    const belts = new THREE.InstancedMesh(beltGeometry(), mat, pieces.length);
    pieces.forEach(([a, b], k) => {
      dir.set(b.x - a.x, b.y - a.y, b.z - a.z);
      const len = dir.length();
      q.setFromUnitVectors(zAxis, dir.normalize());
      p.set((a.x + b.x) / 2, (a.y + b.y) / 2 + 0.05, (a.z + b.z) / 2);
      // A little longer than the gap so the pieces overlap at bends.
      s.set(1, 1, len + 0.3);
      belts.setMatrixAt(k, m.compose(p, q, s));
    });
    belts.computeBoundingSphere();
    belts.receiveShadow = true;
    group.add(belts);
  }

  if (tunnels.length) {
    const portals = new THREE.InstancedMesh(portalGeometry(), mat, tunnels.length * 2);
    let k = 0;
    for (const l of tunnels) {
      const yaw = Math.atan2(l.top.x - l.bottom.x, l.top.z - l.bottom.z);
      // Each portal stands at the end of its cut, facing out: the bottom one
      // back the way you came, the top one out into Mineral Basin.
      const cut = Math.min(o.cutLength, l.length / 2);
      [[cablePoint(l, cut), yaw], [cablePoint(l, l.length - cut), yaw + Math.PI]].forEach(([at, y]) => {
        const st = /** @type {{ x: number, y: number, z: number }} */ (at);
        q.setFromAxisAngle(yAxis, /** @type {number} */ (y));
        p.set(st.x, st.y - 0.1, st.z);
        s.set(1, 1, 1);
        portals.setMatrixAt(k++, m.compose(p, q, s));
      });
    }
    portals.computeBoundingSphere();
    portals.receiveShadow = true;
    castsShadow(portals);
    group.add(portals);
  }
}
