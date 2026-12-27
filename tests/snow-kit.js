// Shared helpers for the snow tests: small made-up slopes, and a skier driven
// by a list of inputs at the game's fixed 120 steps a second.
import { tuningDefaults } from '../src/config/tuning.js';
import { createSkierState } from '../src/motion/state.js';
import { stepSkier } from '../src/motion/step.js';
import { noInput } from '../src/motion/input.js';
import { layOnSnow } from '../src/motion/snow/contact.js';
import { planeTerrain } from '../src/world/terrain-shape.js';

export const DT = 1 / 120;
export const DEG = Math.PI / 180;
/** @typedef {import('../src/motion/state.js').SkierState} SkierState */
/** @typedef {import('../src/motion/state.js').Terrain} Terrain */
/** @typedef {Partial<import('../src/motion/input.js').SkierInput>} Press */

/** @returns {typeof tuningDefaults} a copy that's safe to change */
export const tun = () => JSON.parse(JSON.stringify(tuningDefaults));
/** @param {number} a */
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** Way of travel, radians. @param {SkierState} s */
export const travel = (s) => Math.atan2(s.vx, -s.vz);
/** @param {number} deg @param {number} [powder] @returns {Terrain} */
export const slope = (deg, powder = 0) => ({ ...planeTerrain(deg), powderAt: () => powder });

/**
 * Any ground from a height function (x, metres downhill).
 * @param {(x: number, s: number) => number} h @returns {Terrain}
 */
export function ground(h) {
  const heightAt = (/** @type {number} */ x, /** @type {number} */ z) => h(x, -z), e = 0.05;
  return {
    heightAt,
    normalAt(x, z, out) {
      const dx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), dz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e), l = Math.hypot(dx, 1, dz);
      out.x = -dx / l; out.y = 1 / l; out.z = -dz / l;
      return out;
    },
  };
}

/** A skier already moving. @param {Terrain} terrain @param {{ x?: number, z?: number, speed?: number, heading?: number, backwards?: boolean }} [o] heading = way of travel */
export function skier(terrain, { x = 0, z = 0, speed = 0, heading = 0, backwards = false } = {}) {
  const s = createSkierState(terrain, x, z, 0);
  s.switch = backwards;
  s.heading = wrap(heading + (backwards ? Math.PI : 0));
  layOnSnow(s, terrain, Math.sin(heading), -Math.cos(heading), speed);
  s.speed = speed;
  return s;
}

/**
 * Skis for some seconds.
 * @param {SkierState} s @param {Terrain} terrain @param {number} seconds
 * @param {Press | ((time: number, s: SkierState) => Press)} [press] @param {(s: SkierState, time: number) => void} [watch] after every step
 * @param {typeof tuningDefaults} [t]
 */
export function ski(s, terrain, seconds, press = {}, watch, t = tuningDefaults) {
  const steps = Math.round(seconds * 120);
  for (let i = 0; i < steps; i++) {
    stepSkier(s, { ...noInput(), ...(typeof press === 'function' ? press(i * DT, s) : press) }, terrain, t, DT);
    watch?.(s, i * DT);
  }
  return s;
}

/** Thumb held down: the turn builds over a quarter of a second. @param {1 | -1} side @param {'sharp' | 'drift'} [kind] */
export const hold = (side, kind) => (/** @type {number} */ time) => {
  const slid = side * Math.min(1, Math.max(0, (time - 0.1) / 0.1));
  return { turn: side * Math.min(1, time / 0.25), ...(kind ? { [kind]: slid } : {}) };
};
