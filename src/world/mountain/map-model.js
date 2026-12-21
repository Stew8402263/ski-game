// The piste map's model: the mountain cut out as a tabletop block, like
// GMA's. Runs you've skied are ribbons of snow with little green trees
// through dark brown rock; runs you haven't are only faintly paler. The
// gondola line, stations and markers sit on top. Drawn by ui/piste-map.js.
import * as THREE from 'three';
import { smooth } from './run-path.js';

/** @typedef {import('./explore.js').Explored} Explored */
/** @typedef {{ x: number, z: number }} Spot */

/** The snow fades to rock over this many metres outside a run. */
const SNOW_SPILL = 13;
/** Trees farther than this from a run are left off the map. */
const TREE_REACH = 45;

const COLORS = {
  background: 0x75798e, rock: 0x3f342f, rockHi: 0x64544c, unskied: 0x7d6a5f, side: 0x4c3f39,
  tree: 0x2f5a3a, treeUnskied: 0x2b2421, line: 0x15181f,
};

/**
 * @param {Pick<ReturnType<typeof import('./mountain.js').createMountain>, 'heightfield' | 'colorAt' | 'edge' | 'openEdge' | 'lifts' | 'trees'>} world
 */
export function createMapModel(world) {
  const { heightfield: hf, edge, openEdge, trees, lifts } = world;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COLORS.background);
  scene.add(new THREE.HemisphereLight(0xe4e6ff, 0x5a5468, 1.7));
  const sun = new THREE.DirectionalLight(0xfff0e0, 2.1);
  sun.position.set(1, 1.1, -0.5);
  scene.add(sun);

  const cols = hf.nx, rows = hf.nz;
  let minY = Infinity, maxY = -Infinity;
  const pos = new Float32Array(cols * rows * 3);
  const col = new Float32Array(cols * rows * 3);
  /** @param {number} c @param {number} r */
  const P = (c, r) => [hf.xMin + c * hf.cell, hf.sample(c, r), hf.zMin + r * hf.cell];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const p = P(c, r);
      pos.set(p, (r * cols + c) * 3);
      minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]);
    }
  }
  const baseY = minY - 70;

  // Top surface.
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
  /** @param {number[][]} line points along one edge, in order */
  const wall = (line) => {
    for (let n = 0; n + 1 < line.length; n++) {
      const [ax, ay, az] = line[n], [bx, by, bz] = line[n + 1];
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
  scene.add(new THREE.Mesh(sideGeo, new THREE.MeshLambertMaterial({ color: COLORS.side, side: THREE.DoubleSide })));

  // Trees beside the runs, as tiny cones.
  /** @type {number[]} */
  const shown = [];
  for (let t = 0; t < trees.count; t++) {
    const x = trees.data[t * 4], z = trees.data[t * 4 + 1];
    if (edge[Math.round((z - hf.zMin) / hf.cell) * cols + Math.round((x - hf.xMin) / hf.cell)] < TREE_REACH) shown.push(t);
  }
  const cone = new THREE.ConeGeometry(2.6, 9, 5, 1, true).translate(0, 4.5, 0);
  const treeMesh = new THREE.InstancedMesh(cone, new THREE.MeshLambertMaterial(), Math.max(1, shown.length));
  treeMesh.count = shown.length;
  const m = new THREE.Matrix4();
  shown.forEach((t, i) => {
    const d = trees.data, size = d[t * 4 + 3];
    treeMesh.setMatrixAt(i, m.makeScale(size, size, size).setPosition(d[t * 4], d[t * 4 + 2], d[t * 4 + 1]));
  });
  scene.add(treeMesh);

  // The gondola: a dark line with a dot at each end.
  /** @type {number[]} */
  const lp = [];
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(9, 12, 8), new THREE.MeshLambertMaterial({ color: COLORS.line }), Math.max(1, lifts.length * 2));
  lifts.forEach((l, i) => {
    for (let k = 0; k + 1 < l.cable.length; k++) {
      const a = l.cable[k], b = l.cable[k + 1];
      lp.push(a.x, a.y + 4, a.z, b.x, b.y + 4, b.z);
    }
    [l.bottom, l.top].forEach((e, k) => dots.setMatrixAt(i * 2 + k, m.makeTranslation(e.x, e.y + 6, e.z)));
  });
  const liftGeo = new THREE.BufferGeometry();
  liftGeo.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  scene.add(new THREE.LineSegments(liftGeo, new THREE.LineBasicMaterial({ color: COLORS.line })), dots);

  // Markers: you (red), longest jump (gold), highest drop (blue).
  /** @param {number} color */
  const pin = (color) => {
    const g = new THREE.Mesh(new THREE.ConeGeometry(11, 36, 12).rotateX(Math.PI).translate(0, 18, 0), new THREE.MeshLambertMaterial({ color }));
    g.visible = false;
    scene.add(g);
    return g;
  };
  const markers = { you: pin(0xe53935), jump: pin(0xffc928), drop: pin(0x3d8bfd) };

  const snow = new THREE.Color(), out = new THREE.Color();
  const rock = new THREE.Color(COLORS.rock), rockHi = new THREE.Color(COLORS.rockHi), unskied = new THREE.Color(COLORS.unskied);
  const green = new THREE.Color(COLORS.tree), dark = new THREE.Color(COLORS.treeUnskied);
  return {
    scene,
    top,
    markers,
    center: new THREE.Vector3((hf.xMin + hf.xMax) / 2, (minY + maxY) / 2 - 30, (hf.zMin + hf.zMax) / 2),
    size: Math.max(hf.xMax - hf.xMin, hf.zMax - hf.zMin),
    /** Metres above the lodge at a spot. @param {Spot} at */
    heightAt: (at) => hf.heightAt(at.x, at.z),
    /**
     * Repaints: skied runs as snow, the rest as rock-brown.
     * @param {Explored} explored
     */
    paint(explored) {
      for (let k = 0; k < cols * rows; k++) {
        const c = k % cols, r = (k - c) / cols, a = k * 3;
        // How much of the ground just around here has been found, so the snow's edge is soft.
        const x = pos[a], z = pos[a + 2], q = explored.cell * 0.4;
        const seen = (+explored.found(x - q, z - q) + +explored.found(x + q, z - q) + +explored.found(x - q, z + q) + +explored.found(x + q, z + q)) / 4;
        out.copy(rock).lerp(rockHi, Math.max(0, Math.min(1, (pos[a + 1] - minY) / (maxY - minY))));
        out.lerp(unskied, 1 - smooth(openEdge[k] / SNOW_SPILL));
        if (seen > 0 && edge[k] < SNOW_SPILL) {
          world.colorAt(c, r, snow);
          out.lerp(snow, seen * (1 - smooth(edge[k] / SNOW_SPILL)));
        }
        col[a] = out.r; col[a + 1] = out.g; col[a + 2] = out.b;
      }
      topGeo.getAttribute('color').needsUpdate = true;
      shown.forEach((t, i) => treeMesh.setColorAt(i, explored.found(trees.data[t * 4], trees.data[t * 4 + 1]) ? green : dark));
      if (treeMesh.instanceColor) treeMesh.instanceColor.needsUpdate = true;
    },
    /**
     * Places a marker on the ground (or hides it).
     * @param {'you' | 'jump' | 'drop'} name @param {Spot | null} at
     */
    place(name, at) {
      const g = markers[name];
      g.visible = !!at;
      if (at) g.position.set(at.x, hf.heightAt(at.x, at.z), at.z);
    },
  };
}
