// The piste map's model: Snowbird cut out as a tabletop block, like GMA's.
// Places you've found are snow; the rest stays dark rock-brown. Lift lines,
// stations and markers sit on top. Built from the same saved data as the
// game, at a quarter of the detail.
import * as THREE from 'three';

/** @typedef {import('./heightfield.js').Heightfield} Heightfield */
/** @typedef {import('./explore.js').Explored} Explored */
/** @typedef {import('./lift-line.js').LiftLine} LiftLine */

const STEP = 4; // grid points per map vertex (8 m × 4 = 32 m)

/**
 * @param {Heightfield} hf
 * @param {(i: number, j: number, out: THREE.Color) => void} snowColor game snow colour at a grid point
 * @param {LiftLine[]} lifts
 */
export function createMapModel(hf, snowColor, lifts) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1d2433);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x404858, 1.4));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(-1, 1.2, -0.6);
  scene.add(sun);

  const cols = Math.floor((hf.nx - 1) / STEP) + 1, rows = Math.floor((hf.nz - 1) / STEP) + 1;
  let minY = Infinity, maxY = -Infinity;
  for (let j = 0; j < hf.nz; j += STEP) {
    for (let i = 0; i < hf.nx; i += STEP) { const y = hf.sample(i, j); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  }
  const baseY = minY - 150;

  // Top surface.
  const pos = new Float32Array(cols * rows * 3);
  const col = new Float32Array(cols * rows * 3);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const k = (r * cols + c) * 3;
      pos[k] = hf.xMin + c * STEP * hf.cell;
      pos[k + 1] = hf.sample(c * STEP, r * STEP);
      pos[k + 2] = hf.zMin + r * STEP * hf.cell;
    }
  }
  const idx = [];
  for (let r = 0; r + 1 < rows; r++) {
    for (let c = 0; c + 1 < cols; c++) {
      const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  }
  const topGeo = new THREE.BufferGeometry();
  topGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  topGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  topGeo.setIndex(idx);
  topGeo.computeVertexNormals();
  const top = new THREE.Mesh(topGeo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  scene.add(top);

  // The cut-out sides, down to a flat base.
  /** @type {number[]} */
  const side = [];
  /** @param {number} c @param {number} r */
  const P = (c, r) => [hf.xMin + c * STEP * hf.cell, hf.sample(c * STEP, r * STEP), hf.zMin + r * STEP * hf.cell];
  /** @param {number[][]} edge points along one edge, in order */
  const wall = (edge) => {
    for (let n = 0; n + 1 < edge.length; n++) {
      const [ax, ay, az] = edge[n], [bx, by, bz] = edge[n + 1];
      side.push(ax, ay, az, ax, baseY, az, bx, by, bz, bx, by, bz, ax, baseY, az, bx, baseY, bz);
    }
  };
  wall([...Array(cols).keys()].map((c) => P(c, 0)));
  wall([...Array(cols).keys()].map((c) => P(cols - 1 - c, rows - 1)));
  wall([...Array(rows).keys()].map((r) => P(0, rows - 1 - r)));
  wall([...Array(rows).keys()].map((r) => P(cols - 1, r)));
  const sideGeo = new THREE.BufferGeometry();
  sideGeo.setAttribute('position', new THREE.Float32BufferAttribute(side, 3));
  sideGeo.computeVertexNormals();
  scene.add(new THREE.Mesh(sideGeo, new THREE.MeshLambertMaterial({ color: 0x6b4f3a, side: THREE.DoubleSide })));

  // Lifts: a dark line each, with a station box at both ends.
  const lp = [];
  // Along the cable, lifted clear of the coarse map ground.
  for (const l of lifts) {
    for (let i = 0; i + 1 < l.cable.length; i++) {
      const a = l.cable[i], b = l.cable[i + 1];
      lp.push(a.x, a.y + 25, a.z, b.x, b.y + 25, b.z);
    }
  }
  const liftGeo = new THREE.BufferGeometry();
  liftGeo.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  scene.add(new THREE.LineSegments(liftGeo, new THREE.LineBasicMaterial({ color: 0x15181f })));
  if (lifts.length) {
    const st = new THREE.InstancedMesh(new THREE.BoxGeometry(50, 40, 50), new THREE.MeshLambertMaterial({ color: 0xd94f3d }), lifts.length * 2);
    const m = new THREE.Matrix4();
    lifts.forEach((l, i) => {
      m.makeTranslation(l.bottom.x, l.bottom.y + 20, l.bottom.z); st.setMatrixAt(i * 2, m);
      m.makeTranslation(l.top.x, l.top.y + 20, l.top.z); st.setMatrixAt(i * 2 + 1, m);
    });
    scene.add(st);
  }

  // Markers: you (red), longest jump (gold), highest drop (blue).
  /** @param {number} color */
  const pin = (color) => {
    const g = new THREE.Group();
    const cone = new THREE.Mesh(new THREE.ConeGeometry(45, 140, 12).rotateX(Math.PI), new THREE.MeshLambertMaterial({ color }));
    cone.position.y = 70;
    g.add(cone);
    g.visible = false;
    scene.add(g);
    return g;
  };
  const markers = { you: pin(0xe53935), jump: pin(0xffc928), drop: pin(0x3d8bfd) };

  const snow = new THREE.Color();
  const rock = new THREE.Color(0x4d3b2e);
  const rockHi = new THREE.Color(0x6e5644);
  return {
    scene,
    top,
    markers,
    center: new THREE.Vector3((hf.xMin + hf.xMax) / 2, (minY + maxY) / 2, (hf.zMin + hf.zMax) / 2),
    size: Math.max(hf.xMax - hf.xMin, hf.zMax - hf.zMin),
    /**
     * Repaints found places as snow, the rest as rock-brown.
     * @param {Explored} explored
     */
    paint(explored) {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const k = (r * cols + c) * 3;
          if (explored.found(pos[k], pos[k + 2])) {
            snowColor(c * STEP, r * STEP, snow);
          } else {
            snow.copy(rock).lerp(rockHi, Math.max(0, Math.min(1, (pos[k + 1] - minY) / 1200)));
          }
          col[k] = snow.r; col[k + 1] = snow.g; col[k + 2] = snow.b;
        }
      }
      topGeo.getAttribute('color').needsUpdate = true;
    },
    /**
     * Places a marker on the ground (or hides it).
     * @param {'you' | 'jump' | 'drop'} name @param {{ x: number, z: number } | null} at
     */
    place(name, at) {
      const g = markers[name];
      g.visible = !!at;
      if (at) g.position.set(at.x, hf.heightAt(at.x, at.z), at.z);
    },
  };
}
