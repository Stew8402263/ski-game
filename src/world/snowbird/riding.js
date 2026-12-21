// Riding lifts: ski into a bottom station to board, glide up the cable (or
// along a magic carpet, or through the Peruvian Tunnel), and get off just
// past the top. Tap during a ride to skip to the top. Pure (positions
// only); game/snowbird-play.js moves the skier and camera.
import { liftAt, cablePoint } from './lift-line.js';

/** @typedef {import('./lift-line.js').LiftLine} LiftLine */
/** @typedef {typeof import('../../config/tuning.js').tuning.snowbird} SnowbirdTuning */

/**
 * Metres per second along a lift: cables are quick, belts slower.
 * @param {LiftLine} lift @param {SnowbirdTuning} T
 */
export function rideSpeedOf(lift, T) {
  return lift.style === 'cable' ? T.rideSpeed : T.carpetSpeed;
}

/**
 * How dark the screen is `d` metres along a tunnel: clear in the cuts
 * outside the portals (`T.tunnelCut` metres at each end), fully dark
 * `T.tunnelFade` metres inside. Always 0 on other lifts.
 * @param {LiftLine} lift @param {number} d @param {SnowbirdTuning} T
 * @returns {number} 0 to 1
 */
export function tunnelDarkness(lift, d, T) {
  if (lift.style !== 'tunnel') return 0;
  const inside = Math.min(d, lift.length - d) - T.tunnelCut;
  return Math.max(0, Math.min(1, inside / Math.max(0.1, T.tunnelFade)));
}

/**
 * @param {LiftLine[]} lifts
 * @param {SnowbirdTuning} T read live
 */
export function createRiding(lifts, T) {
  /** @type {{ lift: LiftLine, d: number } | null} */
  let ride = null;
  let cooldown = 0;
  return {
    get lift() { return ride ? ride.lift : null; },
    /** 0..1 of the way up. */
    get progress() { return ride ? Math.min(1, ride.d / ride.lift.length) : 0; },
    /** 0 to 1: how dark it is inside a tunnel. */
    get darkness() { return ride ? tunnelDarkness(ride.lift, ride.d, T) : 0; },
    /**
     * After a physics step on the snow: board a lift if you're in its bottom station.
     * @param {import('../../skier/physics.js').SkierState} s @param {number} dt
     * @returns {LiftLine | null} the lift just boarded
     */
    check(s, dt) {
      cooldown = Math.max(0, cooldown - dt);
      if (ride || cooldown > 0 || s.airborne || s.rail >= 0 || s.fallTimer > 0) return null;
      const l = liftAt(lifts, s.x, s.z, T.boardRadius);
      if (l) ride = { lift: l, d: 0 };
      return l;
    },
    /**
     * Moves up the lift. Writes where the skier is (hanging 3 m under a cable, or standing on a belt).
     * @param {number} dt @param {{ x: number, y: number, z: number }} out
     * @returns {LiftLine | null} the lift, on the step you reach the top
     */
    advance(dt, out) {
      if (!ride) return null;
      ride.d += rideSpeedOf(ride.lift, T) * dt;
      cablePoint(ride.lift, ride.d, out);
      out.y -= ride.lift.hang;
      if (ride.d < ride.lift.length) return null;
      const l = ride.lift;
      ride = null;
      cooldown = 3;
      return l;
    },
    /** Jump to the top on the next step. */
    skip() { if (ride) ride.d = ride.lift.length; },
    /** Stop riding without arriving (e.g. a teleport). */
    cancel() { ride = null; cooldown = 2; },
  };
}
