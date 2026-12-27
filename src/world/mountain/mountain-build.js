// The whole mountain as pure maths, from layout.js: ground, trees, jumps,
// rails, the gondola and things to crash into. No Three.js here, so the
// tests and scripts/mountain/sim.mjs can ski it without drawing anything.
import { layout, toWorld } from './layout.js';
import { buildGround } from './terrain-build.js';
import { createHeightfield, layerHeightfield } from './heightfield.js';
import { maskAt, placeTrees, treeHeight } from './masks.js';
import { buildLiftLine } from './lift-line.js';
import { buildJumps, buildObstacles, jumpHeight } from './jumps.js';
import { parkFeatures } from '../park.js';
import { createProtection } from './protect.js';
import { decodeTerrain, groundKey } from './terrain-data.js';
import { bakesFor } from './bakes.js';
import { loadDressing } from './dressing/index.js';
import { createPowder } from './powder.js';

/** @typedef {typeof import('../../config/tuning.js').tuning} Tuning */

/**
 * Everything about the mountain that needs no drawing: ground, trees, jumps,
 * rails, lift and things to crash into. The tests and the game share it.
 * @param {Tuning} tuning
 * @param {import('./layout.js').Layout} [L]
 * @param {{ erosion?: boolean, wfc?: boolean, hills?: boolean }} [graphics] erosion: false leaves the ground as sculpted, without the baked maps;
 *   wfc: false leaves trees and boulders where they stood before the saved dressing;
 *   hills: false takes the craggy mountain from before the deep powder upgrade (await loadBakes first)
 */
export function buildMountain(tuning, L = layout, graphics = {}) {
  const T = tuning.mountain;
  const ground = buildGround(L, T);
  const sculpted = createHeightfield(ground.grid, ground.heights);
  const protectedAt = createProtection(L, ground.grid, ground.edge);
  const bakes = bakesFor(graphics);
  const terrainData = graphics.erosion === false ? null : decodeTerrain(bakes.terrain, groundKey(L, T), ground.grid);
  // The one height everything uses: physics, drawing and placing things.
  const hf = terrainData ? layerHeightfield(sculpted, terrainData) : sculpted;

  const G = L.gondola, span = G.bottom[1] - G.top[1];
  const lift = buildLiftLine({
    name: G.name, bottom: toWorld(G.bottom), top: toWorld(G.top), exit: toWorld(L.summit.at),
    towers: [...G.towers].sort((a, b) => b - a).map((down) => (G.bottom[1] - down) / span),
  }, hf, { towerHeight: T.towerHeight, stationHeight: 6, clearance: 8 });

  const jumps = buildJumps(L, ground.paths, tuning.jumps);
  /** Ground plus jumps. @param {number} x @param {number} z */
  function heightAt(x, z) {
    let h = hf.heightAt(x, z);
    for (const j of jumps) h += jumpHeight(j, x, z);
    return h;
  }

  const park = toWorld(L.park.start), R = L.park.rails;
  const rails = parkFeatures((x, z) => hf.heightAt(x + park.x, z + park.z),
    { ...tuning.park, x: -R.across, boxAt: R.boxAt, railAt: R.railAt, longBoxAt: 0, longRailAt: R.longRailAt })
    .map((r) => ({ ...r, x: r.x + park.x, s0: r.s0 - park.z, s1: r.s1 - park.z }));

  const line = [[lift.bottom.x, lift.bottom.z], [lift.top.x, lift.top.z]];
  const plainTrees = placeTrees(hf, ground.runMask, ground.forestMask, [line], {
    spacing: T.treeSpacing, forestDensity: T.forestDensity, maxSlopeDeg: T.treeSlopeDeg,
    minSize: T.treeMinSize, maxSize: T.treeMaxSize, clear: T.liftClear,
  }, ground.planted);
  const dressing = graphics.wfc === false ? null : loadDressing({ layout: L, T, ground, hf, trees: plainTrees, protectedAt }, bakes.dressing, bakes.terrain);
  const trees = dressing?.trees ?? plainTrees;
  const obstacles = buildObstacles(L, lift, hf.heightAt); // the dressing's boulders are looked up by bucket (treesNear)

  /** @type {number[]} */
  const near = [];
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
    rails,
    powderAt: createPowder(ground),
    treesNear(x, z, r) {
      trees.near(x, z, r, near);
      const out = [];
      for (const t of near) {
        const tx = trees.data[t * 4], tz = trees.data[t * 4 + 1];
        if (Math.hypot(tx - x, tz - z) > r) continue;
        const size = trees.data[t * 4 + 3], g = trees.data[t * 4 + 2], h = treeHeight(size, T) - 0.3; // drawn sunk 0.3 m
        out.push({ x: tx, z: tz, top: g + h, height: h, radius: 0.6 * size, trunk: T.treeHitRadius * size });
      }
      for (const o of obstacles) if (Math.hypot(o.x - x, o.z - z) < r + o.radius) out.push(o);
      dressing?.bouldersNear(x, z, r, out);
      return out;
    },
  };
  const margin = 12;
  const bounds = { xMin: hf.xMin + margin, xMax: hf.xMax - margin, zMin: hf.zMin + margin, zMax: hf.zMax - margin };
  return {
    bounds,
    /**
     * A last resort: cliffs, ridges and forest turn you back long before the edge of the map.
     * @param {import('../../motion/state.js').SkierState} s @returns {boolean} true to restart
     */
    keepInside(s) {
      const b = bounds;
      if (s.x < b.xMin || s.x > b.xMax) { s.x = Math.max(b.xMin, Math.min(b.xMax, s.x)); s.vx = 0; }
      if (s.z < b.zMin || s.z > b.zMax) { s.z = Math.max(b.zMin, Math.min(b.zMax, s.z)); s.vz = 0; }
      return false;
    },
    layout: L, ground, hf, sculpted, terrainData, protectedAt, lift, jumps, rails, trees, obstacles, shape, dressing,
    /** Where forest stands, on the ground's grid. */
    forestMask: dressing?.forestMask ?? ground.forestMask,
    /** True if (x, z) is on a run. @param {number} x @param {number} z */
    onRun: (/** @type {number} */ x, /** @type {number} */ z) => maskAt(hf, ground.runMask, x, z) > 0,
  };
}
