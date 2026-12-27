// Remembers where the skier has been, frame by frame, and how much track had
// been laid by then. Rewind plays saved moments backwards; each one is a
// moment the skier really had, so its place and speed are found here again,
// and everything laid after it can go. A lift ride or a teleport matches
// nothing. Pure maths, so it's easy to test.

/** Frames remembered: over 30 seconds at 120 a second. */
const FRAMES = 4096;
/** Numbers kept a frame: x, y, z, speed along x and z, time, two marks, and whether it carried on from the frame before. */
const N = 9;
/** A saved moment lies on the line between two frames, this closely: metres sideways, metres up or down, metres a second. */
const NEAR = 0.15, NEAR_UP = 0.6, NEAR_SPEED = 0.8;

/** How far a point is from the line between two others. @param {number} px @param {number} pz @param {number} ax @param {number} az @param {number} bx @param {number} bz */
function away(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  const t = l2 > 0 ? Math.min(1, Math.max(0, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}

export function createTrail() {
  const log = new Float64Array(FRAMES * N);
  let count = 0, oldest = 0; // frame numbers; frame n sits at n % FRAMES
  const at = (/** @type {number} */ i) => (i % FRAMES) * N;

  return {
    /**
     * A frame of ordinary skiing.
     * @param {{ x: number, y: number, z: number, vx: number, vz: number }} s
     * @param {number} time seconds @param {number} a how much track there is now @param {number} b
     */
    note(s, time, a, b) {
      // Too far from the frame before to have skied it: a teleport or a lift.
      const p = at(count - 1), joined = count > oldest && Math.hypot(s.x - log[p], s.z - log[p + 2]) < 1 + 0.25 * Math.hypot(s.vx, s.vz);
      const k = at(count++);
      log[k] = s.x; log[k + 1] = s.y; log[k + 2] = s.z; log[k + 3] = s.vx; log[k + 4] = s.vz;
      log[k + 5] = time; log[k + 6] = a; log[k + 7] = b; log[k + 8] = joined ? 1 : 0;
      oldest = Math.max(oldest, count - FRAMES);
    },
    /**
     * Finds the newest time the skier was here like this, at most since `since`, and forgets what came after.
     * @param {{ x: number, y: number, z: number, vx: number, vz: number }} s @param {number} since
     * @param {{ a: number, b: number }} marks filled in with the marks from just before then
     */
    find(s, since, marks) {
      for (let i = count - 1; i >= oldest; i--) {
        const q = at(i);
        if (log[q + 5] < since) return false;
        // On the way from the frame before to this one (or right at it, after a teleport).
        const p = i > oldest && log[q + 8] ? at(i - 1) : q;
        if (Math.min(Math.abs(s.y - log[p + 1]), Math.abs(s.y - log[q + 1])) > NEAR_UP + Math.abs(log[p + 1] - log[q + 1])) continue;
        if (away(s.x, s.z, log[p], log[p + 2], log[q], log[q + 2]) > NEAR) continue;
        if (away(s.vx, s.vz, log[p + 3], log[p + 4], log[q + 3], log[q + 4]) > NEAR_SPEED) continue;
        // Exactly where this frame ended, its own track may stay.
        const whole = Math.hypot(s.x - log[q], s.z - log[q + 2]) < 0.02;
        const keep = whole || p === q ? q : p;
        marks.a = log[keep + 6]; marks.b = log[keep + 7];
        count = keep === q ? i + 1 : i;
        return true;
      }
      return false;
    },
    clear() { oldest = count; },
  };
}
