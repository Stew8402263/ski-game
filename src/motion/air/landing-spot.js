// Looks ahead along the flight for where and when the skis meet the snow.
// Pure maths.
import { slopeUnder } from '../snow/contact.js';

/** @typedef {import('../state.js').SkierState} SkierState */
/** @typedef {import('../state.js').Terrain} Terrain */
/** @typedef {{ x: number, y: number, z: number }} Vec */

/** Seconds between looks, and how far ahead it looks. */
const STEP = 0.12;
const MOST = 3;

/**
 * Seconds until touchdown (MOST if it's further off than that), and the slope there.
 * @param {SkierState} s @param {Terrain} terrain @param {number} gravity pull right now, m/s² @param {number} skiLength @param {Vec} n filled in with the slope's normal
 */
export function landingAhead(s, terrain, gravity, skiLength, n) {
  let time = 0, before = Math.max(0, s.y - terrain.heightAt(s.x, s.z));
  for (let a = STEP; a <= MOST; a += STEP) {
    const gap = s.y + s.vy * a - (gravity * a * a) / 2 - terrain.heightAt(s.x + s.vx * a, s.z + s.vz * a);
    time = a;
    if (gap <= 0) { time = a - (STEP * -gap) / Math.max(1e-6, before - gap); break; }
    before = gap;
  }
  slopeUnder(terrain, s.x + s.vx * time, s.z + s.vz * time, s.heading, skiLength, n);
  return time;
}
