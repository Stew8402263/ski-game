// Skis into every rock on the mountain, from above, and tries to get away
// again: nobody may be trapped by one, or between two.
//   node scripts/mountain/rocks.mjs
import { tuningDefaults as t } from '../../src/config/tuning.js';
import { buildMountain } from '../../src/world/mountain/mountain-build.js';
import { createSkierState } from '../../src/motion/state.js';
import { stepSkier } from '../../src/motion/step.js';
import { noInput } from '../../src/motion/input.js';

/** @typedef {{ shape: import('../../src/world/slope.js').WorldShape }} World */
const DT = 1 / 120, AWAY = 16;

/**
 * Pushes on from a spot, turning after each crash, until it's well away from (x, z).
 * @param {World} M @param {import('../../src/motion/state.js').SkierState} s @param {number} x @param {number} z
 * @param {number} far metres @param {number} limit seconds
 * @returns {{ away: boolean, hits: number }}
 */
function leave(M, s, x, z, far, limit) {
  const input = noInput();
  let push = 0, hits = 0, down = false;
  for (let time = 0; time < limit; time += DT) {
    input.push = 0;
    input.brake = s.speed > 6 && time > 5 ? 1 : 0;
    if (s.speed < 4 && (push -= DT) <= 0) { input.push = 1; push = 0.4; }
    stepSkier(s, input, M.shape, t, DT);
    if (Math.hypot(s.x - x, s.z - z) > far) return { away: true, hits };
    const lying = s.fallTimer > 0;
    if (lying && !down) hits++;
    if (down && !lying) s.heading += hits * 2.4; // up again: try another way
    down = lying;
  }
  return { away: false, hits };
}

/**
 * @param {World} M @param {{ x: number, z: number, radius: number }[]} rocks
 * @returns {{ tries: number, hit: number, trapped: string[] }}
 */
export function checkRocks(M, rocks) {
  const n = { x: 0, y: 1, z: 0 };
  /** @type {string[]} */ const trapped = [];
  let tries = 0, hit = 0;
  for (const o of rocks) {
    M.shape.normalAt(o.x, o.z, n);
    const l = Math.hypot(n.x, n.z) || 1, dx = n.x / l, dz = n.z / l; // straight down
    for (const aside of [-1.5, -0.5, 0.5, 1.5]) {
      for (const speed of [4, 10]) {
        const x = o.x - dx * 9 - dz * aside, z = o.z - dz * 9 + dx * aside;
        if (M.shape.treesNear?.(x, z, 3).some((q) => Math.hypot(q.x - x, q.z - z) < (q.trunk ?? q.radius) + 0.6)) continue;
        const s = createSkierState(M.shape, x, z, 0);
        s.heading = Math.atan2(dx, -dz); s.vx = dx * speed; s.vz = dz * speed;
        tries++;
        const r = leave(M, s, o.x, o.z, AWAY, 60);
        if (r.hits) hit++;
        if (r.away) continue;
        // Still here after a minute: is there any way out at all?
        let ways = 0;
        for (let k = 0; k < 24; k++) {
          const q = createSkierState(M.shape, s.x, s.z, 0);
          q.heading = (k * Math.PI) / 12;
          if (leave(M, q, s.x, s.z, 8, 10).away) ways++;
        }
        if (ways < 4) trapped.push(`${(-s.x).toFixed(1)},${(-s.z).toFixed(1)} (${ways} of 24 ways out)`);
      }
    }
  }
  return { tries, hit, trapped };
}

const argv = /** @type {string[]} */ (/** @type {any} */ (globalThis).process?.argv || []);
if (argv[1]?.endsWith('rocks.mjs')) {
  const M = buildMountain(t), r = checkRocks(M, M.dressing?.obstacles ?? []);
  console.log(`${r.tries} skiers aimed at ${M.dressing?.obstacles.length} rocks, ${r.hit} hit one, ${r.trapped.length} trapped`);
  for (const w of new Set(r.trapped)) console.log(`trapped at ${w}`);
  if (r.trapped.length) /** @type {any} */ (globalThis).process.exitCode = 1;
}
