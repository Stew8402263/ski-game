// Snowbird, built from the saved data in data/snowbird/: real ground from
// elevation data, OpenStreetMap runs (lighter groomed snow) and lifts on
// both sides (GMA-style gondolas, magic carpets, and the Peruvian Tunnel
// into Mineral Basin), trees in the forests, and the terrain park in Gad
// Valley. Provides the same "world" the skier and cameras use on the test
// slope. Never downloads anything from outside the game.
import * as THREE from 'three';
import { createHeightfield } from './heightfield.js';
import { fillPolygons, stampLines, maskAt, placeTrees } from './masks.js';
import { createTerrainMesh } from './terrain-mesh.js';
import { createTreesMesh } from './trees-mesh.js';
import { buildLiftLine, liftStyle } from './lift-line.js';
import { carvePortalCut } from './tunnel-cut.js';
import { createLiftsMesh } from './lifts-mesh.js';
import { createCarpetsMesh } from './carpets-mesh.js';
import { placeRocks, placeLodges } from './props.js';
import { createPropsMesh } from './props-mesh.js';
import { createSnowMaterial } from '../look/snow-material.js';
import { palette } from '../look/palette.js';
import { kickerList, kickerHeight } from '../kickers.js';
import { parkFeatures } from '../park.js';
import { buildParkMeshes } from '../park-mesh.js';

/** @typedef {typeof import('../../config/tuning.js').tuning} Tuning */
/** @typedef {import('./heightfield.js').TerrainMeta} TerrainMeta */
/** @typedef {import('./lift-line.js').LiftLine} LiftLine */

/**
 * @typedef {object} MapData
 * @property {string} credits
 * @property {{ name: string, kind: string, side: string, pts: number[][] }[]} lifts
 * @property {{ name: string, area: boolean, pts: number[][] }[]} runs
 * @property {number[][][]} forest
 * @property {number[][]} boundary
 */

/** @typedef {{ meta: TerrainMeta, heights: Uint16Array, map: MapData }} SnowbirdData */

/** Heights are stored relative to this many metres above sea level, so numbers stay small. */
export const Y_OFFSET = 2400;

/**
 * Loads the saved Snowbird files that ship with the game.
 * @param {string} [base] folder URL
 * @returns {Promise<SnowbirdData>}
 */
export async function loadSnowbirdData(base = './data/snowbird/') {
  const get = async (/** @type {string} */ name) => {
    const res = await fetch(new URL(name, new URL(base, location.href)));
    if (!res.ok) throw new Error(`Could not load ${name} (${res.status})`);
    return res;
  };
  const [metaRes, binRes, mapRes] = await Promise.all([get('terrain.json'), get('terrain.bin'), get('map.json')]);
  const meta = await metaRes.json();
  const heights = new Uint16Array(await binRes.arrayBuffer());
  const map = await mapRes.json();
  return { meta, heights, map };
}

/**
 * @param {THREE.Scene} scene
 * @param {Tuning} tuning
 * @param {SnowbirdData} data
 * @param {{ sides: ('front' | 'back')[] }} [opts] which sides' lifts to build (both by default)
 */
export function createSnowbird(scene, tuning, data, opts = { sides: ['front', 'back'] }) {
  const T = tuning.snowbird;
  const hf = createHeightfield(data.meta, data.heights, Y_OFFSET);
  const map = data.map;

  // What covers the snow: runs (1), forest (1).
  const runMask = new Uint8Array(hf.nx * hf.nz);
  stampLines(hf, map.runs.filter((r) => !r.area).map((r) => r.pts), T.runHalfWidth, runMask, 1);
  fillPolygons(hf, map.runs.filter((r) => r.area).map((r) => r.pts), runMask, 1);
  const forestMask = new Uint8Array(hf.nx * hf.nz);
  fillPolygons(hf, map.forest, forestMask, 1);

  // Every lift on the chosen sides: cables, magic carpets and the tunnel.
  const liftOpts = {
    towerSpacing: T.towerSpacing, towerHeight: T.towerHeight, stationHeight: 6, clearance: 8,
    exitDistance: T.exitDistance, carpetExit: T.carpetExit,
  };
  // Cut the ground at both ends of the Peruvian Tunnel so its portals stand in the slope.
  const cut = { length: T.tunnelCut, halfWidth: T.tunnelCutHalfWidth };
  for (const l of map.lifts) {
    if (liftStyle(l.kind, l.name) !== 'tunnel' || !opts.sides.includes(/** @type {'front' | 'back'} */ (l.side))) continue;
    const { bottom, top } = buildLiftLine(l, hf, liftOpts);
    carvePortalCut(hf, bottom, top, cut);
    carvePortalCut(hf, top, bottom, cut);
  }
  /** @type {LiftLine[]} */
  const lifts = map.lifts
    .filter((l) => opts.sides.includes(/** @type {'front' | 'back'} */ (l.side)))
    .map((l) => buildLiftLine(l, hf, liftOpts));

  // The park: kickers and rails laid out down the fall line from its start.
  const P = tuning.snowbirdPark;
  const px = P.x, pz = P.z;
  const kickers = kickerList({ ...tuning.jumps, offsetX: P.kickerX, smallAt: P.smallAt, mediumAt: P.mediumAt, largeAt: P.largeAt })
    .map((k) => ({ ...k, x: k.x + px, lip: k.lip - pz }));
  /** Ground plus kickers. @param {number} x @param {number} z */
  function heightAt(x, z) {
    let h = hf.heightAt(x, z);
    for (const k of kickers) h += kickerHeight(k, x, -z);
    return h;
  }
  const rails = parkFeatures((x, z) => hf.heightAt(x + px, z + pz), { ...tuning.park, x: P.railX, boxAt: P.boxAt, railAt: P.railAt, longBoxAt: P.longBoxAt, longRailAt: P.longRailAt })
    .map((r) => ({ ...r, x: r.x + px, s0: r.s0 - pz, s1: r.s1 - pz }));

  const trees = placeTrees(hf, runMask, forestMask, [...lifts.map((l) => [[l.bottom.x, l.bottom.z], [l.top.x, l.top.z]]),
    [[px + P.kickerX, pz + 20], [px + P.kickerX, pz - 280]], [[px + P.railX, pz + 20], [px + P.railX, pz - 280]]], {
    spacing: T.treeSpacing, forestDensity: T.forestDensity, openDensity: T.openDensity,
    treeLine: T.treeLine - Y_OFFSET, maxSlopeDeg: T.treeSlopeDeg, minSize: T.treeMinSize, maxSize: T.treeMaxSize,
  });
  /** @type {number[]} */
  const near = [];

  // Snow colours: groomed runs bright, off-piste a touch lavender, rock on
  // cliffs, a green tint where forest stands (seen from far away). (Sky,
  // haze and the sun are set up by world/look/lighting.js.)
  const snow = new THREE.Color(palette.groomed);
  const offPiste = new THREE.Color(palette.offPiste);
  const rock = new THREE.Color(palette.rock);
  const forestCol = new THREE.Color(palette.forestFar);
  const kickCol = new THREE.Color(palette.kicker);
  const cosRock = Math.cos((T.rockDeg * Math.PI) / 180);
  const cosRock2 = Math.cos(((T.rockDeg + 10) * Math.PI) / 180);
  /** @param {number} i @param {number} j @param {THREE.Color} out @returns {number} 1 on groomed runs */
  function colorAt(i, j, out) {
    const k = j * hf.nx + i;
    out.copy(runMask[k] ? snow : offPiste);
    if (forestMask[k] && hf.sample(i, j) < T.treeLine - Y_OFFSET) out.lerp(forestCol, T.forestTint);
    const dx = (hf.sample(i + 1, j) - hf.sample(i - 1, j)) / (2 * hf.cell);
    const dz = (hf.sample(i, j + 1) - hf.sample(i, j - 1)) / (2 * hf.cell);
    const ny = 1 / Math.hypot(dx, 1, dz);
    if (ny < cosRock) out.lerp(rock, Math.min(1, (cosRock - ny) / Math.max(1e-3, cosRock - cosRock2)));
    // Kickers show bluish so they read from above.
    const x = hf.xMin + i * hf.cell, z = hf.zMin + j * hf.cell;
    for (const kk of kickers) {
      const rise = kickerHeight(kk, x, -z) / kk.height;
      if (rise > 0) out.lerp(kickCol, Math.min(1, rise));
    }
    return runMask[k] && ny >= cosRock ? 1 : 0;
  }

  const group = new THREE.Group();
  scene.add(group);
  const snowMat = createSnowMaterial(tuning);
  const terrain = createTerrainMesh(group, hf, colorAt, { chunkCells: 96, lodDistances: [T.lod1, T.lod2, T.lod3], skirt: 20 }, snowMat.material);
  const treesMesh = createTreesMesh(group, trees, {
    radius: T.treeDrawRadius, detailRadius: T.treeDetailRadius, maxCount: T.treeMaxDrawn, refreshDistance: 40, shadowRadius: () => tuning.look.treeShadowRadius,
  });
  const rocks = placeRocks(hf, runMask, { spacing: T.rockSpacing, rockDeg: T.rockDeg, cliffChance: T.cliffRocks, openChance: T.openRocks });
  const lodges = placeLodges(hf, runMask, lifts.filter((l) => l.style === 'cable'), { baseRise: T.lodgeBaseRise, perStation: T.lodgesPerStation });
  const propsMesh = createPropsMesh(group, rocks, lodges, { radius: T.rockDrawRadius, maxCount: 3000 });
  const liftsMesh = createLiftsMesh(group, lifts, { cabinSpacing: T.cabinSpacing, cabinSpeed: T.cabinSpeed });
  createCarpetsMesh(group, lifts, { cutLength: T.tunnelCut });
  buildParkMeshes(group, rails, heightAt);
  // Kicker meshes: the ground chunks are 8 m apart, too coarse for a sharp
  // lip, so each kicker also gets its own finer mesh on top.
  for (const k of kickers) group.add(kickerMesh(k, heightAt, kickCol));

  const tram = lifts.find((l) => l.kind === 'cable_car') || lifts[0];
  const start = tram ? { x: tram.exit.x, z: tram.exit.z, heading: tram.exitHeading } : { x: 0, z: 0, heading: 0 };

  /** @type {import('../slope.js').WorldShape} */
  const shape = {
    heightAt,
    normalAt(x, z, out) {
      const e = 0.25;
      const dx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e);
      const dz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
      const len = Math.hypot(dx, 1, dz);
      out.x = -dx / len; out.y = 1 / len; out.z = -dz / len;
      return out;
    },
    kickers,
    rails,
    treesNear(x, z, r) {
      trees.near(x, z, r, near);
      const out = [];
      for (const t of near) {
        const tx = trees.data[t * 4], tz = trees.data[t * 4 + 1];
        if (Math.hypot(tx - x, tz - z) > r) continue;
        const size = trees.data[t * 4 + 3], g = trees.data[t * 4 + 2];
        out.push({ x: tx, z: tz, top: g + 5.8 * size, height: 5.8 * size, radius: 0.6 * size, trunk: T.treeHitRadius * size });
      }
      return out;
    },
  };

  const margin = 30;
  return {
    kind: 'snowbird',
    shape,
    heightfield: hf,
    lifts,
    trees,
    runMask,
    forestMask,
    map,
    colorAt,
    start,
    bounds: { xMin: hf.xMin + margin, xMax: hf.xMax - margin, zMin: hf.zMin + margin, zMax: hf.zMax - margin },
    /** Keeps the skier on the map. @param {import('../../skier/physics.js').SkierState} s @returns {boolean} true to restart */
    keepInside(s) {
      const b = this.bounds;
      if (s.x < b.xMin || s.x > b.xMax) { s.x = Math.max(b.xMin, Math.min(b.xMax, s.x)); s.vx = 0; }
      if (s.z < b.zMin || s.z > b.zMax) { s.z = Math.max(b.zMin, Math.min(b.zMax, s.z)); s.vz = 0; }
      return false;
    },
    /** True if (x, z) is on a groomed run. @param {number} x @param {number} z */
    onRun: (x, z) => maskAt(hf, runMask, x, z) > 0,
    /**
     * Detail, trees and cabins around the camera's focus.
     * @param {number} x @param {number} z @param {number} dt
     */
    update(x, z, dt) {
      terrain.update(x, z, 2);
      treesMesh.update(x, z);
      propsMesh.update(x, z);
      liftsMesh.update(dt);
      snowMat.update();
    },
    /** Builds every chunk around (x, z) at once (start-up, teleports). @param {number} x @param {number} z */
    prepare(x, z) {
      terrain.update(x, z);
      treesMesh.reset();
      treesMesh.update(x, z);
      propsMesh.reset();
      propsMesh.update(x, z);
    },
    rebuild() {},
    /** Your cabin while riding a lift (null hides it). @param {{ x: number, y: number, z: number } | null} at @param {number} [yaw] */
    setRider: (at, yaw) => liftsMesh.setRider(at, yaw),
    /** For the debug overlay. */
    debugLine() {
      return `world    Snowbird  chunks ${terrain.chunkCount}  trees ${treesMesh.drawn}/${trees.count}  rocks ${propsMesh.rockCount}  lodges ${propsMesh.lodgeCount}  lifts ${lifts.length}`;
    },
  };
}

/**
 * A fine mesh for one kicker, drawn just above the coarse ground.
 * @param {import('../kickers.js').Kicker} k
 * @param {(x: number, z: number) => number} heightAt ground plus kickers
 * @param {THREE.Color} color
 */
function kickerMesh(k, heightAt, color) {
  const pos = [], idx = [];
  const s0 = k.lip - k.length - 1, s1 = k.lip + k.back + 1;
  const xs = [], ss = [];
  for (let x = k.x - k.halfWidth - 1.5; x <= k.x + k.halfWidth + 1.5 + 1e-6; x += 0.75) xs.push(x);
  for (let s = s0; s <= s1 + 1e-6; s += 0.5) ss.push(s);
  if (!ss.includes(k.lip)) { ss.push(k.lip); ss.sort((a, b) => a - b); }
  for (const s of ss) for (const x of xs) pos.push(x, heightAt(x, -s) + 0.03, -s);
  const W = xs.length;
  for (let r = 0; r + 1 < ss.length; r++) {
    for (let c = 0; c + 1 < W; c++) {
      const a = r * W + c, b = a + 1, d = a + W, e = d + 1;
      idx.push(a, b, d, b, e, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color }));
  mesh.receiveShadow = true;
  return mesh;
}
