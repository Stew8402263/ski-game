// Game feel director: watches the skier every physics step for touchdowns,
// crashes and edge catches, and answers with landing puffs, camera shake and
// sounds. Each frame it also lays ski tracks and updates the wind and ski
// sounds. Every effect has its own on/off switch in the tuning panel.
import { createTracks } from './tracks.js';
import { puffCount, shakeStrength } from './feel-math.js';

/** @typedef {import('../skier/physics.js').SkierState} SkierState */

/**
 * @param {object} o
 * @param {import('three').Scene} o.scene
 * @param {typeof import('../config/tuning.js').tuning} o.tuning
 * @param {(x: number, z: number) => number} o.groundAt
 * @param {Parameters<typeof createTracks>[2]} o.grooves the ski tracks' material (look/snow.js)
 * @param {{ burst: (x: number, y: number, z: number, count: number, speed: number, scale: number, vx?: number, vz?: number) => void }} o.spray
 * @param {{ kick: (amount: number) => void }} o.camera
 * @param {ReturnType<typeof import('../audio/sounds.js').createSounds>} o.sounds
 */
export function createFeel(o) {
  const { tuning, spray, camera, sounds } = o;
  const tracks = createTracks(o.scene, o.groundAt, o.grooves);
  let wasAirborne = false;
  let wasOnRail = false;
  let wasDown = false;

  /**
   * Puffs, shake and a sound for a touchdown or crash.
   * @param {SkierState} s @param {number} airTime @param {boolean} crash
   */
  function impact(s, airTime, crash) {
    const p = tuning.puffs;
    if (p.enabled >= 0.5) {
      const n = puffCount(airTime, crash, p);
      if (n > 0) spray.burst(s.x, s.y, s.z, n, p.speed * (crash ? 1.2 : 0.7 + 0.3 * Math.min(2, airTime)), p.size, s.vx, s.vz);
    }
    if (tuning.shake.enabled >= 0.5) {
      const amount = shakeStrength(airTime, crash, tuning.shake);
      if (amount > 0) camera.kick(amount);
    }
    if (crash) sounds.crash(1);
    else if (airTime >= tuning.puffs.minAirTime) sounds.landing(airTime);
  }

  /**
   * Call after each physics step of normal skiing (not Rewind or lift rides).
   * @param {SkierState} s
   */
  function step(s) {
    const crash = !!s.landed && s.landed.grade === 'Crash';
    const touchdown = (wasAirborne && !s.airborne && s.rail < 0) || (!!s.landed && !crash);
    if (touchdown || crash || s.hitTree) {
      impact(s, s.airTime, crash || s.hitTree);
    } else if (s.edgeCaught) {
      if (tuning.puffs.enabled >= 0.5) spray.burst(s.x, s.y, s.z, Math.round(tuning.puffs.crashCount * 0.6), tuning.puffs.speed, tuning.puffs.size, s.vx, s.vz);
      if (tuning.shake.enabled >= 0.5) camera.kick(tuning.shake.crash * 0.5);
      sounds.crash(0.6);
    } else if (wasAirborne && s.rail >= 0 && !wasOnRail) {
      sounds.landing(0.2); // a light tap landing on a rail or box
    }
    if (s.fallTimer > 0 && !wasDown) tracks.lift();
    wasAirborne = s.airborne;
    wasOnRail = s.rail >= 0;
    wasDown = s.fallTimer > 0;
  }

  /**
   * Call once per drawn frame.
   * @param {import('three').Vector3} at skier position as drawn
   * @param {SkierState} s
   * @param {number} frameTime seconds
   * @param {{ skiing: boolean, playback: boolean }} mode skiing is false on a lift
   */
  function render(at, s, frameTime, mode) {
    tracks.update(at, s, frameTime, mode.skiing && !mode.playback);
    sounds.update(s, mode.skiing);
  }

  /** Forget the last state (after a teleport, Rewind or going back to the top). */
  function reset() {
    wasAirborne = false;
    wasOnRail = false;
    wasDown = false;
    tracks.lift();
  }

  return { step, render, reset, clearTracks: tracks.clear, tracks };
}
