// Juniper Peak, built entirely from layout.js: sculpted ground, trees,
// boulders, buildings, jumps, the park and the gondola. Provides the same
// "world" the skier and cameras use on the test slope. To move things, edit
// layout.js; to change how they're drawn, the `mountain` tuning.
import * as THREE from 'three';
import { buildMountain } from './mountain-build.js';
import { createTerrainMesh } from './terrain-mesh.js';
import { createTreesMesh } from './trees-mesh.js';
import { createLiftsMesh } from './lifts-mesh.js';
import { placeRocks, placeScrub, spotSet } from './props.js';
import { createPropsMesh } from './props-mesh.js';
import { buildingSpot } from './jumps.js';
import { jumpMesh } from './jumps-mesh.js';
import { createSplat } from '../../look/splat/index.js';
import { asTint, palette } from '../look/palette.js';
import { buildParkMeshes } from '../park-mesh.js';
import { createClipmap } from '../clipmap/clipmap.js';

/** @typedef {typeof import('../../config/tuning.js').tuning} Tuning */
/** @typedef {import('./terrain-mesh.js').Surface} Surface */

/**
 * @param {THREE.Scene} scene
 * @param {Tuning} tuning
 * @param {ReturnType<typeof import('../../look/snow.js').createSnowSurface>} snowSurface the matched look's snow materials
 * @param {import('../../core/graphics.js').Graphics} graphics the graphics techniques' switches
 */
export function createMountain(scene, tuning, snowSurface, graphics) {
  const snowMaterial = snowSurface.terrain;
  const T = tuning.mountain;
  const M = buildMountain(tuning, undefined, graphics);
  const { hf, lift, trees, shape } = M;
  const { forestMask } = M, { runMask, groomMask, runDir } = M.ground;

  const snow = new THREE.Color(palette.groomed);
  const offPiste = new THREE.Color(palette.offPiste);
  const rock = new THREE.Color(palette.rock);
  const forestCol = new THREE.Color(palette.forestFar);
  const cosRock = Math.cos((T.rockDeg * Math.PI) / 180);
  const cosRock2 = Math.cos(((T.rockDeg + 10) * Math.PI) / 180);
  /** How rocky a grid point is, 0 (snow) to 1 (cliff), from its steepness. @param {number} i @param {number} j */
  function rockAt(i, j) {
    const dx = (hf.sample(i + 1, j) - hf.sample(i - 1, j)) / (2 * hf.cell);
    const dz = (hf.sample(i, j + 1) - hf.sample(i, j - 1)) / (2 * hf.cell);
    return Math.min(1, Math.max(0, (cosRock - 1 / Math.hypot(dx, 1, dz)) / Math.max(1e-3, cosRock - cosRock2)));
  }
  /**
   * Snow colours before rock: groomed runs bright, wild snow a touch
   * lavender, a green tint where forest stands (seen from far away).
   * @param {number} i @param {number} j @param {THREE.Color} out @returns {number} the grid point's index
   */
  function snowAt(i, j, out) {
    const k = Math.max(0, Math.min(hf.nz - 1, j)) * hf.nx + Math.max(0, Math.min(hf.nx - 1, i));
    out.copy(runMask[k] ? snow : offPiste);
    if (forestMask[k]) out.lerp(forestCol, T.forestTint);
    return k;
  }
  /** The piste map's colour at a grid point. @param {number} i @param {number} j @param {THREE.Color} out */
  function colorAt(i, j, out) {
    snowAt(i, j, out);
    out.lerp(rock, rockAt(i, j));
  }
  /** @type {Surface} */
  const surface = { groom: 0, dirX: 0, dirZ: -1 };
  /**
   * The drawn ground at a grid point: `out` tints the snow, and the snow
   * material paints the rock itself (so its edges are ragged, not in steps).
   * @param {number} i @param {number} j @param {THREE.Color} out
   * @returns {Surface} the same object each time
   */
  function surfaceAt(i, j, out) {
    const k = snowAt(i, j, out);
    surface.dirX = Math.cos(runDir[k]);
    surface.dirZ = Math.sin(runDir[k]);
    asTint(out);
    const rocky = rockAt(i, j);
    surface.groom = rocky > 0 ? -rocky : groomMask[k];
    return surface;
  }

  const group = new THREE.Group();
  scene.add(group);
  const chunks = new THREE.Group();
  group.add(chunks);
  snowSurface.useSplat(createSplat(M, tuning));
  const terrain = createTerrainMesh(chunks, hf, surfaceAt, { chunkCells: 48, lodDistances: [T.lod1, T.lod2, T.lod3], skirt: 20 }, snowMaterial);
  const clipmap = createClipmap({ group, hf, heightAt: shape.heightAt, surfaceAt, snow: snowSurface, tuning });
  /** True while the clipmap draws the ground instead of the chunks. */
  const useClipmap = () => {
    const on = !!clipmap && graphics.clipmap;
    clipmap?.setVisible(on);
    chunks.visible = !on;
    return on;
  };
  const treesMesh = createTreesMesh(group, trees, tuning);
  const rocks = M.dressing?.rocks ?? placeRocks(hf, runMask, { spacing: T.rockSpacing, rockDeg: T.rockDeg, cliffChance: T.cliffRocks, openChance: T.openRocks });
  const scrub = M.dressing?.scrub ?? placeScrub(hf, runMask, M.ground.edge, { spacing: T.scrubSpacing, chance: T.scrubChance, rockDeg: T.rockDeg });
  const lodges = spotSet(M.layout.buildings.flatMap((b) => {
    const at = buildingSpot(b);
    return [at.x, at.z, hf.heightAt(at.x, at.z), b.size, at.yaw];
  }));
  const propsMesh = createPropsMesh(group, { rocks, scrub, lodges }, tuning);
  const liftsMesh = createLiftsMesh(group, [lift], { cabinSpacing: T.cabinSpacing, cabinSpeed: T.cabinSpeed });
  buildParkMeshes(group, M.rails, shape.heightAt);
  group.add(jumpMesh(M.jumps, shape.heightAt,
    (x, z, out) => surfaceAt(Math.round((x - hf.xMin) / hf.cell), Math.round((z - hf.zMin) / hf.cell), out), asTint(new THREE.Color(palette.kicker)), snowMaterial));

  return {
    kind: 'mountain',
    layout: M.layout,
    paths: M.ground.paths,
    shape,
    heightfield: hf,
    lifts: [lift],
    trees,
    /** Stones and boulders: x, z, y, size, yaw for each; buildings the same. */
    rocks,
    lodges,
    jumps: M.jumps,
    runMask,
    forestMask,
    edge: M.ground.edge,
    openEdge: M.ground.openEdge,
    colorAt,
    start: { x: lift.exit.x, z: lift.exit.z, heading: lift.exitHeading },
    bounds: M.bounds,
    keepInside: M.keepInside,
    onRun: M.onRun,
    /**
     * Detail, trees and cabins around the camera's focus.
     * @param {THREE.PerspectiveCamera} camera @param {number} dt @param {THREE.Vector3} [skier]
     */
    update(camera, dt, skier) {
      const { x, z } = camera.position;
      snowSurface.showSplat(graphics.splat);
      if (useClipmap()) clipmap?.update(camera);
      else terrain.update(x, z, 2);
      treesMesh.update(x, z);
      propsMesh.update(x, z);
      if (skier) propsMesh.clearView(camera.position, skier);
      liftsMesh.update(dt);
    },
    /** Builds every chunk around (x, z) at once (start-up, teleports). @param {number} x @param {number} z */
    prepare(x, z) {
      snowSurface.showSplat(graphics.splat);
      if (!useClipmap()) terrain.update(x, z);
      treesMesh.reset();
      treesMesh.update(x, z);
      propsMesh.reset();
      propsMesh.update(x, z);
    },
    rebuild() {},
    /** From the quality level: draw only this share of the far trees. */
    setFarTrees: treesMesh.setFar,
    /** Your cabin while riding (null hides it). @param {{ x: number, y: number, z: number } | null} at @param {number} [yaw] */
    setRider: (at, yaw) => liftsMesh.setRider(at, yaw),
    /** For the debug overlay. */
    debugLine() {
      return `world    ${M.layout.name}  ${clipmap && graphics.clipmap ? clipmap.info : `chunks ${terrain.chunkCount}`}  trees ${treesMesh.drawn}/${trees.count}  rocks ${propsMesh.rockCount}`;
    },
  };
}
