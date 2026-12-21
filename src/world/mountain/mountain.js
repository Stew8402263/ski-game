// Juniper Peak, built entirely from layout.js: sculpted ground, trees,
// boulders, buildings, jumps, the park and the gondola. Provides the same
// "world" the skier and cameras use on the test slope. To move things, edit
// layout.js; to change how they're drawn, the `mountain` tuning.
import * as THREE from 'three';
import { buildMountain } from './mountain-build.js';
import { createTerrainMesh } from './terrain-mesh.js';
import { createTreesMesh } from './trees-mesh.js';
import { createLiftsMesh } from './lifts-mesh.js';
import { placeRocks, spotSet } from './props.js';
import { createPropsMesh } from './props-mesh.js';
import { buildingSpot } from './jumps.js';
import { jumpMesh } from './jumps-mesh.js';
import { createSnowMaterial } from '../look/snow-material.js';
import { palette } from '../look/palette.js';
import { buildParkMeshes } from '../park-mesh.js';

/** @typedef {typeof import('../../config/tuning.js').tuning} Tuning */

/**
 * @param {THREE.Scene} scene
 * @param {Tuning} tuning
 */
export function createMountain(scene, tuning) {
  const T = tuning.mountain;
  const M = buildMountain(tuning);
  const { hf, lift, trees, shape } = M;
  const { runMask, groomMask, forestMask } = M.ground;

  // Snow colours: groomed runs bright, wild snow a touch lavender, rock on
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
    const k = Math.max(0, Math.min(hf.nz - 1, j)) * hf.nx + Math.max(0, Math.min(hf.nx - 1, i));
    out.copy(runMask[k] ? snow : offPiste);
    if (forestMask[k]) out.lerp(forestCol, T.forestTint);
    const dx = (hf.sample(i + 1, j) - hf.sample(i - 1, j)) / (2 * hf.cell);
    const dz = (hf.sample(i, j + 1) - hf.sample(i, j - 1)) / (2 * hf.cell);
    const ny = 1 / Math.hypot(dx, 1, dz);
    if (ny < cosRock) out.lerp(rock, Math.min(1, (cosRock - ny) / Math.max(1e-3, cosRock - cosRock2)));
    return groomMask[k] && ny >= cosRock ? 1 : 0;
  }

  const group = new THREE.Group();
  scene.add(group);
  const snowMat = createSnowMaterial(tuning);
  const terrain = createTerrainMesh(group, hf, colorAt, { chunkCells: 48, lodDistances: [T.lod1, T.lod2, T.lod3], skirt: 20 }, snowMat.material);
  const treesMesh = createTreesMesh(group, trees, {
    radius: T.treeDrawRadius, detailRadius: T.treeDetailRadius, maxCount: T.treeMaxDrawn, refreshDistance: 40, shadowRadius: () => tuning.look.treeShadowRadius,
  });
  const rocks = placeRocks(hf, runMask, { spacing: T.rockSpacing, rockDeg: T.rockDeg, cliffChance: T.cliffRocks, openChance: T.openRocks });
  const buildings = spotSet(M.layout.buildings.flatMap((b) => {
    const at = buildingSpot(b);
    return [at.x, at.z, hf.heightAt(at.x, at.z), b.size, at.yaw];
  }));
  const propsMesh = createPropsMesh(group, rocks, buildings, { radius: T.rockDrawRadius, maxCount: 3000 });
  const liftsMesh = createLiftsMesh(group, [lift], { cabinSpacing: T.cabinSpacing, cabinSpeed: T.cabinSpeed });
  buildParkMeshes(group, M.rails, shape.heightAt);
  group.add(jumpMesh(M.jumps, shape.heightAt,
    (x, z, out) => colorAt(Math.round((x - hf.xMin) / hf.cell), Math.round((z - hf.zMin) / hf.cell), out), kickCol, snowMat.material));

  return {
    kind: 'mountain',
    layout: M.layout,
    paths: M.ground.paths,
    shape,
    heightfield: hf,
    lifts: [lift],
    trees,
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
    /** Your cabin while riding (null hides it). @param {{ x: number, y: number, z: number } | null} at @param {number} [yaw] */
    setRider: (at, yaw) => liftsMesh.setRider(at, yaw),
    /** For the debug overlay. */
    debugLine() {
      return `world    ${M.layout.name}  chunks ${terrain.chunkCount}  trees ${treesMesh.drawn}/${trees.count}  rocks ${propsMesh.rockCount}`;
    },
  };
}
