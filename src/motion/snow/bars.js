// The park's rails and boxes from the snow: you can't ski through them. A bump
// into the side slides you along it, and riding into the front end slows you
// and nudges you off to one side. It never crashes anyone. Pure maths.
import { railTop } from '../../world/park.js';
import { wrap } from '../vec.js';
import { layOnSnow } from './contact.js';
import { facing } from './steer.js';

/** @typedef {import('../state.js').SkierState} SkierState */
/** @typedef {import('../state.js').Terrain} Terrain */
/** @typedef {import('../state.js').Tuning} Tuning */

/** Slower than this (m/s) a touch is leaning on it, not a knock worth a sound. */
const KNOCK = 0.3;

/**
 * Checks for a bar in the way after a move along the snow.
 * @param {SkierState} s @param {number} wasX @param {number} wasZ where they were before the move
 * @param {Terrain} terrain @param {Tuning} t
 */
export function hitBars(s, wasX, wasZ, terrain, t) {
  const rails = terrain.rails;
  if (!rails) return;
  const B = t.bump;
  for (const r of rails) {
    const dist = -s.z;
    if (dist < r.s0 || dist > r.s1 || Math.abs(s.x - r.x) > 2 + r.halfWidth) continue;
    if (railTop(r, dist) - s.y < B.barStep) continue;
    const half = r.halfWidth + B.barMargin, before = wasX - r.x;
    const crossed = (s.x - r.x) * before < 0;
    if (Math.abs(s.x - r.x) >= half && !crossed) continue;
    const out = before < 0 ? -1 : 1, headOn = -wasZ < r.s0 && Math.abs(before) < half;
    s.x = r.x + out * half;
    s.y = terrain.heightAt(s.x, s.z);
    const flat = Math.hypot(s.vx, s.vz), into = headOn ? Math.min(flat, B.softSpeed) : -s.vx * out;
    // Swing the skis along it, whichever way you were going.
    const face = facing(s), toward = -Math.sin(face) * out;
    if (toward > 0) {
      const swing = Math.sign(wrap((s.vz > KNOCK ? Math.PI : 0) - face)) * B.swing * Math.min(1, 0.25 + toward);
      if (s.turnRate * Math.sign(swing) < Math.abs(swing)) s.turnRate = swing;
    }
    if (into <= 0) return;
    if (into > KNOCK) s.bump = into;
    const past = Math.abs(s.vz), on = Math.max(0, past - into * B.rub);
    const vx = headOn ? s.vx : out * into * B.bounce, vz = Math.sign(s.vz) * on;
    layOnSnow(s, terrain, vx, vz, Math.hypot(vx, vz));
    return;
  }
}
