// Where things stand in the look lab, copied from the GMA reference shot
// (reference/gma/play-trees-rail-score.png, cropped to the inner screen
// sideways). Each tree, rock and the old ski track is a point on that
// picture (0..1 across, 0..1 down; outside 0..1 is just off screen), dropped
// onto the lab slope through the lab camera at the reference pose, so the
// lab frames them the way the reference does. More trees are scattered
// along the rest of the run, kept out of the reference frame.
import * as THREE from 'three';
import { groundHeight } from './lab-world.js';
import { aimLabCamera } from './lab-camera.js';

/** @typedef {{ x: number, y: number, z: number, height: number, turn: number, shade?: boolean }} TreeSpot */
/** @typedef {{ x: number, y: number, z: number, size: number, turn: number }} RockSpot */

/** Trees in the reference: base on screen [x, y] and height in metres. */
const REF_TREES = /** @type {[number, number, number][]} */ ([
  [0.217, 0.650, 15], // the big pine left of the skier
  [0.194, 0.221, 14], // top left, behind the tip card
  [0.265, 0.180, 13],
  [0.354, 0.117, 12],
  [0.549, 0.142, 12],
  [0.612, 0.175, 18], // tall, with a long bare trunk
  [0.686, 0.075, 12],
  [0.563, 0.259, 4], // a sapling
  [0.03, 0.66, 12], // branches poking in at the left edge
  [-0.03, 0.78, 11],
]);

/**
 * Forests just off the right of the screen whose long shadows make GMA's
 * big shade: the top right, and the band along the bottom. The sun is on
 * the right, so shadows run sideways: trees stacked closely down the screen
 * merge their shadows into one solid shade. Each column: across, from and
 * to (down the screen), the gap between trees, and the tallest and
 * shortest tree in metres.
 */
const SHADE_COLUMNS = /** @type {[number, number, number, number, number, number][]} */ ([
  [1.1, -0.6, 0.33, 0.035, 15, 18],
  [1.2, -0.6, 0.3, 0.035, 15, 18],
  [1.32, -0.6, 0.3, 0.035, 15, 18],
  [1.45, 0.98, 1.5, 0.05, 19, 22],
  [1.58, 0.98, 1.5, 0.05, 19, 22],
]);

/** Rocks and dark scrub: on screen [x, y] and size in metres. */
const REF_ROCKS = /** @type {[number, number, number][]} */ ([
  [0.93, 0.03, 1.4], [0.965, 0.05, 1.0], [0.9, 0.01, 0.8], // the dark patch top right
  [0.04, 0.30, 0.5], [0.07, 0.31, 0.4], // scrub at the left
  [0.39, 0.012, 0.5],
]);

/**
 * The matched look's rocks and dead scrub (today's look keeps REF_ROCKS):
 * single spots [x, y, size], and the dark band of rocks and twigs in the top
 * right, scattered along a line from one point to another.
 */
const REF_STONES = /** @type {[number, number, number][]} */ ([[0.075, 0.295, 1]]);
const REF_TWIGS = /** @type {[number, number, number][]} */ ([
  [0.02, 0.30, 1.8], [0.045, 0.305, 1.6], [0.389, 0.015, 1.6], [0.177, 0.027, 1.4],
]);
/** [from x, from y, to x, to y, half-width (down the screen), rocks, twig clumps] */
const REF_BAND = /** @type {[number, number, number, number, number, number, number]} */ ([0.87, 0.07, 1.08, -0.02, 0.04, 90, 14]);

/** The old double track crossing the frame, top left to bottom right. */
const REF_TRACK = /** @type {[number, number][]} */ ([
  [0.231, 0.359], [0.346, 0.407], [0.375, 0.429], [0.398, 0.451], [0.427, 0.493],
  [0.461, 0.546], [0.496, 0.598], [0.531, 0.643], [0.577, 0.695], [0.611, 0.755], [0.646, 0.815],
  [0.681, 0.882], [0.698, 0.919], [0.721, 0.972], [0.75, 1.06],
]);

const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();

/**
 * Where a point on the reference picture lands on the slope.
 * @param {THREE.PerspectiveCamera} camera at the reference pose
 * @param {number} sx 0..1 across @param {number} sy 0..1 down
 */
function onGround(camera, sx, sy) {
  ndc.set(sx * 2 - 1, 1 - sy * 2);
  ray.setFromCamera(ndc, camera);
  const o = ray.ray.origin, d = ray.ray.direction;
  // March out until below the snow, then halve back to the surface.
  let lo = 0, hi = 2;
  while (hi < 3000 && o.y + d.y * hi > groundHeight(o.x + d.x * hi, o.z + d.z * hi)) hi *= 1.5;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (o.y + d.y * mid > groundHeight(o.x + d.x * mid, o.z + d.z * mid)) lo = mid; else hi = mid;
  }
  const x = o.x + d.x * hi, z = o.z + d.z * hi;
  return { x, y: groundHeight(x, z), z };
}

/** A repeatable random number generator. @param {number} seed */
function random(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/**
 * The lab camera at the reference pose for the inner screen sideways.
 * @param {import('./lab-camera.js').LabCameraSettings} c default lab camera numbers
 */
export function referenceCamera(c) {
  const camera = new THREE.PerspectiveCamera(c.fovWide, 867 / 669, 0.5, 2000);
  aimLabCamera(camera, { x: 0, y: groundHeight(0, 0), z: 0 }, c);
  return camera;
}

/**
 * Everything's place in the lab world.
 * @param {import('./lab-camera.js').LabCameraSettings} c default lab camera numbers
 * @param {(z: number) => number} pathX where the skier's line is across the slope at z
 * @param {{ zMin: number, zMax: number }} span how far up and down the run to scatter trees
 */
export function buildLayout(c, pathX, span) {
  const camera = referenceCamera(c);
  const rnd = random(5);
  /** @type {TreeSpot[]} */
  const trees = [];
  for (const [sx, sy, height] of REF_TREES) {
    trees.push({ ...onGround(camera, sx, sy), height, turn: rnd() * Math.PI * 2 });
  }
  // Their own random numbers, so changing these forests leaves the other trees where they are.
  const rndShade = random(7);
  for (const [sx, y0, y1, gap, h0, h1] of SHADE_COLUMNS) {
    for (let sy = y0; sy <= y1 + 1e-9; sy += gap) {
      const at = onGround(camera, sx + (rndShade() - 0.5) * gap, sy + (rndShade() - 0.5) * gap * 0.5);
      trees.push({ ...at, height: h0 + rndShade() * (h1 - h0), turn: rndShade() * Math.PI * 2, shade: true });
    }
  }
  /** @type {RockSpot[]} */
  const rocks = REF_ROCKS.map(([sx, sy, size]) => ({ ...onGround(camera, sx, sy), size, turn: rnd() * Math.PI * 2 }));
  const track = REF_TRACK.map(([sx, sy]) => onGround(camera, sx, sy));
  const rndBand = random(11);
  /** @type {RockSpot[]} */
  const stones = REF_STONES.map(([sx, sy, size]) => ({ ...onGround(camera, sx, sy), size, turn: rndBand() * Math.PI * 2 }));
  /** @type {RockSpot[]} */
  const twigs = REF_TWIGS.map(([sx, sy, size]) => ({ ...onGround(camera, sx, sy), size, turn: rndBand() * Math.PI * 2 }));
  const [x0, y0, x1, y1, half, nRocks, nTwigs] = REF_BAND;
  for (let i = 0; i < nRocks + nTwigs; i++) {
    const f = rndBand();
    const at = onGround(camera, x0 + (x1 - x0) * f + (rndBand() - 0.5) * 0.01, y0 + (y1 - y0) * f + (rndBand() - 0.5) * 2 * half);
    const spot = { ...at, size: 0.5 + rndBand() * 1.3, turn: rndBand() * Math.PI * 2 };
    (i < nRocks ? stones : twigs).push(spot);
  }

  // The rest of the run: trees either side of the skier's line, but none in the reference frame.
  const p = new THREE.Vector3();
  const inFrame = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z) => {
    p.set(x, y, z).project(camera);
    return p.z < 1 && Math.abs(p.x) < 1.15 && Math.abs(p.y) < 1.2;
  };
  for (let z = span.zMin; z < span.zMax; z += 3) {
    for (let k = 0; k < 2; k++) {
      if (rnd() > 0.45) continue;
      const side = rnd() < 0.5 ? -1 : 1;
      const x = pathX(z) + side * (11 + rnd() * 40);
      const zz = z + rnd() * 3;
      const y = groundHeight(x, zz);
      const height = 9 + rnd() * 9;
      if (inFrame(x, y, zz) || inFrame(x, y + height, zz)) continue;
      trees.push({ x, y, z: zz, height, turn: rnd() * Math.PI * 2 });
    }
  }
  return { trees, rocks, track, stones, twigs };
}
