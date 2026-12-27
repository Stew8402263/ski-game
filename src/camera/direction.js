// The skier's general direction: which way the run is going, with the single
// turns averaged away. The camera turns with this, slowly. Two followers in a
// row: the first averages the travel over about one turn, the second swings
// the camera toward that average, so its turning speed never jumps.
import { followMoving, smoothBetween, wrapAngle } from './framing.js';

/** @typedef {typeof import('../config/tuning.js').tuning['camMove']} Move */

/**
 * Direction of travel on the map (0 = straight down the hill, -z). Riding
 * switch still gives the travel, not the skis.
 * @param {number} vx @param {number} vz velocity, m/s
 */
export function travelYaw(vx, vz) {
  return Math.atan2(vx, -vz);
}

export function createDirection() {
  let travel = 0; // the last known direction of travel
  let average = 0;
  let yaw = 0;
  return {
    /** The camera's direction, radians. */
    get yaw() { return yaw; },
    /** The averaged direction it's heading for. */
    get average() { return average; },
    /**
     * @param {number} vx @param {number} vz velocity, m/s
     * @param {number | null} carried the way to face while being carried (a gondola), or null
     * @param {Move} c @param {number} knob the big "camera turn speed" slider
     * @param {number} dt seconds
     */
    update(vx, vz, carried, c, knob, dt) {
      // Slower than this there's no real direction: hold the last one, so
      // stopping, turning on the spot or a slow slide never swings the view.
      const sure = carried !== null ? 1 : smoothBetween(c.minSpeed, c.minSpeed * 4, Math.hypot(vx, vz));
      const now = carried !== null ? carried : sure > 0 ? travelYaw(vx, vz) : travel;
      // The short way round from the average, so a turn is followed the way it was skied.
      const to = average + wrapAngle(now - average);
      let from = average + wrapAngle(travel - average);
      if (Math.abs(to - from) > Math.PI) from = to;
      travel = now;
      const before = average;
      average = c.turnAverage > 0 ? followMoving(average, from, to, sure / c.turnAverage, dt) : to;
      // A real change of direction is caught up with a little sooner.
      const off = Math.min(1, Math.abs(average - yaw) / (Math.PI / 2));
      yaw = followMoving(yaw, before, average, c.turnRate * knob * (1 + c.turnCatchUp * off * off), dt);
      if (Math.abs(yaw) > Math.PI) { // keep the numbers small, all together
        const turn = Math.round(yaw / (2 * Math.PI)) * 2 * Math.PI;
        yaw -= turn; average -= turn;
      }
    },
    /** Straight to a direction (start, teleport). @param {number} to radians */
    snap(to) { travel = average = yaw = to; },
  };
}
