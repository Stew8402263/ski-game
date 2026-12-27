// Where a jump will come down: the skier's flight worked out ahead with the
// same gravity and air drag, until it meets the snow. Only for the camera.

const STEP = 0.08; // seconds between looks
const LONGEST = 5; // seconds ahead

/**
 * @param {{ x: number, y: number, z: number, vx: number, vy: number, vz: number }} s
 * @param {(x: number, z: number) => number} groundAt
 * @param {number} gravity @param {number} drag tuning.glide.drag
 * @param {{ x: number, y: number, z: number, time: number }} out the spot, and seconds until then
 */
export function landingSpot(s, groundAt, gravity, drag, out) {
  let x = s.x, y = s.y, z = s.z, vx = s.vx, vy = s.vy, vz = s.vz, above = Math.max(0, y - groundAt(x, z));
  for (let t = 0; t < LONGEST; t += STEP) {
    const px = x, py = y, pz = z;
    const slow = 1 - Math.min(0.5, drag * Math.hypot(vx, vy, vz) * STEP);
    vx *= slow; vz *= slow;
    const fall = vy * slow - gravity * STEP;
    x += vx * STEP; y += ((vy + fall) / 2) * STEP; z += vz * STEP;
    vy = fall;
    const now = y - groundAt(x, z);
    if (now <= 0) { // between the last two looks
      const f = above > 0 ? above / (above - now) : 0;
      out.x = px + (x - px) * f; out.y = py + (y - py) * f; out.z = pz + (z - pz) * f;
      out.time = t + STEP * f;
      return out;
    }
    above = now;
  }
  out.x = x; out.y = groundAt(x, z); out.z = z; out.time = LONGEST;
  return out;
}
