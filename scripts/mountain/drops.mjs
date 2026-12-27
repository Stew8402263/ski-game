// Drops skiers all over the mountain, off the runs too, and lets each one
// turn downhill and carry on: everyone must reach the lodge.
//   node scripts/mountain/drops.mjs
import { tuningDefaults as t } from '../../src/config/tuning.js';
import { buildMountain } from '../../src/world/mountain/mountain-build.js';
import { createSkierState } from '../../src/motion/state.js';
import { stepSkier } from '../../src/motion/step.js';
import { noInput } from '../../src/motion/input.js';

/**
 * @param {ReturnType<typeof buildMountain>} M
 * @param {number} x @param {number} z
 * @param {number} [limit] seconds
 * @returns {{ ok: boolean, time: number, s: import('../../src/motion/state.js').SkierState, crashes: number, fellThrough: boolean }}
 */
export function dropSkier(M, x, z, limit = 240) {
  const s = createSkierState(M.shape, x, z, 0), n = { x: 0, y: 1, z: 0 }, input = noInput(), dt = 1 / 120;
  M.shape.normalAt(x, z, n);
  s.heading = Math.atan2(n.x, -n.z);
  let time = 0, push = 0, around = 0, turned = true, crashes = 0, knocks = 0, fellThrough = false;
  for (; time < limit; time += dt) {
    // Turn towards straight downhill, as anyone would.
    M.hf.normalAt(s.x, s.z, n);
    const err = Math.atan2(n.x, -n.z) - s.heading - (s.switch ? Math.PI : 0);
    const e = Math.atan2(Math.sin(err), Math.cos(err));
    input.turn = Math.abs(e) < 0.05 ? 0 : Math.sign(e);
    input.brake = s.speed > 16 ? 1 : 0;
    input.push = 0;
    if (s.speed < 4 && (push -= dt) <= 0) { input.push = 1; push = 0.4; }
    // Hit something: try going round it, a little wider each time.
    if (around > 0) { around -= dt; input.turn = 0; }
    stepSkier(s, input, M.shape, t, dt);
    M.keepInside(s);
    if (s.crash) { crashes++; turned = false; }
    // Stopped against something: turn away from it, as anyone would.
    if (s.bump > 0 && s.speed < 1 && around <= 0) { knocks++; around = 2; s.heading += knocks % 2 ? 1.3 : -1.3; }
    if (crashes && !turned && s.fallTimer <= 0 && !s.airborne) { turned = true; around = Math.min(6, 2 + crashes * 0.5); s.heading += (1 + ((crashes >> 1) % 4) * 0.4) * (crashes % 2 ? 1 : -1); }
    if (s.y < M.shape.heightAt(s.x, s.z) - 0.5) fellThrough = true;
    if (Math.hypot(s.x - M.lift.bottom.x, s.z - M.lift.bottom.z) < t.mountain.boardRadius) return { ok: true, time, s, crashes, fellThrough };
  }
  return { ok: false, time, s, crashes, fellThrough };
}

const argv = /** @type {string[]} */ (/** @type {any} */ (globalThis).process?.argv || []);
if (argv[1]?.endsWith('drops.mjs')) {
  const M = buildMountain(t), gap = Number(argv[2] || 45);
  let n = 0, bad = 0, longest = 0;
  for (let x = M.hf.xMin + 20; x < M.hf.xMax - 10; x += gap) {
    for (let z = M.hf.zMin + 20; z < M.hf.zMax - 10; z += gap) {
      const r = dropSkier(M, x, z);
      n++;
      longest = Math.max(longest, r.time);
      if (r.ok && !r.fellThrough) continue;
      bad++;
      console.log(`from ${-x | 0},${-z | 0}: ${r.fellThrough ? 'FELL THROUGH ' : ''}ended at ${(-r.s.x).toFixed(0)},${(-r.s.z).toFixed(0)} crashes ${r.crashes} speed ${r.s.speed.toFixed(1)}`);
    }
  }
  console.log(`${n} skiers, ${bad} stuck, slowest ${longest.toFixed(0)} s`);
}
