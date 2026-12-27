// Game feel director: watches the skier every physics step for touchdowns,
// knocks, pole pushes and crashes, and answers with puffs of snow, marks in
// the tracks and sounds. Each frame it also lays the ski tracks and updates
// the wind and ski sounds. Every effect has its own on/off switch in the
// tuning panel.
import { createTracks } from './tracks.js';
import { landingStamp } from './track-math.js';
import { impactOf, isPush, puffCount } from './feel-math.js';

/** @typedef {import('../motion/state.js').SkierState} SkierState */

/**
 * @param {object} o
 * @param {import('three').Scene} o.scene
 * @param {typeof import('../config/tuning.js').tuning} o.tuning
 * @param {(x: number, z: number) => number} o.groundAt
 * @param {Parameters<typeof createTracks>[2]} o.grooves the ski tracks' material (look/snow.js)
 * @param {{ burst: (x: number, y: number, z: number, count: number, speed: number, scale: number, vx?: number, vz?: number) => void }} o.spray
 * @param {ReturnType<typeof import('../audio/sounds.js').createSounds>} o.sounds
 */
export function createFeel(o) {
  const { tuning, spray, sounds } = o;
  const tracks = createTracks(o.scene, o.groundAt, o.grooves, tuning);
  /** The step before: what the skier was doing, and how fast. */
  const was = { air: false, rail: false, down: false, x: 0, y: 0, z: 0, speed: 0 };
  /** Seconds since the last push heard, so one push is one sound. */
  let sincePush = 1;

  /** @param {SkierState} s */
  function remember(s) {
    was.air = s.airborne; was.rail = s.rail >= 0; was.down = s.crashed;
    was.x = s.vx; was.y = s.vy; was.z = s.vz; was.speed = s.speed;
  }

  /** Throws up snow. @param {SkierState} s @param {number} impact m/s @param {boolean} crash */
  function puff(s, impact, crash) {
    const p = tuning.puffs;
    if (p.enabled < 0.5) return;
    const n = Math.round(puffCount(impact, crash, p) * (1 + 0.5 * s.powder));
    if (n > 0) spray.burst(s.x, s.y, s.z, n, p.speed * (crash ? 1.2 : 0.6 + 0.6 * Math.min(1, impact / 10)), p.size, s.vx, s.vz);
  }

  /**
   * Call after each physics step of normal skiing (not Rewind or lift rides).
   * @param {SkierState} s
   */
  function step(s) {
    const dt = 1 / tuning.sim.stepsPerSecond;
    const onSnow = !s.airborne && !s.crashed && s.rail < 0;
    sincePush += dt;
    if (s.crash) {
      puff(s, s.crash.impact, true);
      sounds.crash(Math.min(1, 0.35 + Math.max(s.crash.speed, s.crash.impact) / 18));
    } else if (was.air && onSnow) {
      const impact = s.landed ? s.landed.impact : impactOf(was, s);
      puff(s, impact, false);
      tracks.stamp(landingStamp(impact, tuning.tracks));
      sounds.landing(impact, s.powder);
    } else if (was.air && s.rail >= 0 && !was.rail) sounds.tap();
    else if (s.bump > 1) sounds.landing(s.bump * 0.7, s.powder); // brushed past something
    else if (onSnow && !was.air && !was.down && !was.rail && sincePush > 0.12 && isPush(was.speed, s.speed, dt, tuning.sim.gravity)) {
      sincePush = 0;
      sounds.push();
    }
    remember(s);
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
    was.air = was.rail = was.down = false;
    was.speed = Infinity; // whatever speed comes next isn't a push
    tracks.lift();
  }

  return { step, render, reset, clearTracks: tracks.clear, tracks };
}
