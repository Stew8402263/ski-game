// The shapes of the contact shadows: soft patches of a few triangles, bent to
// the snow's own height, round each tree, rock and building. Pure sums, no
// Three.js. Each corner has a place, and four numbers for the shader: where it
// is in the patch (0, 0 = the middle, length 1 = the rim), how far out it's
// fully dark, and how dark the patch is.

/** Directions round a patch, and its triangles: a middle, a ring half way and the rim. */
const ROUND = 8;
const RINGS = [0.45, 1];

/** Corners and triangles in a patch round a tree or rock, and round a building. */
export const DISC = { corners: 1 + ROUND * RINGS.length, triangles: ROUND * (2 * RINGS.length - 1) };
/** Points round a rock's outline or a building's walls, and loops going outwards: just inside, at the edge, part of the way, the rim. */
export const BAND = 12;
const LOOPS = [0, 0.4, 1];
export const RIM = { corners: BAND * (LOOPS.length + 1), triangles: BAND * 2 * LOOPS.length };

/** Triangles of a round patch, as corner numbers. */
export const discIndex = () => {
  /** @type {number[]} */ const out = [];
  for (let i = 0; i < ROUND; i++) {
    const a = 1 + i, b = 1 + ((i + 1) % ROUND);
    out.push(0, b, a, a, b, a + ROUND, b, b + ROUND, a + ROUND);
  }
  return out;
};

/** Triangles of a band. */
export const rimIndex = () => {
  /** @type {number[]} */ const out = [];
  for (let l = 0; l < LOOPS.length; l++) for (let i = 0; i < BAND; i++) {
    const a = l * BAND + i, b = l * BAND + ((i + 1) % BAND);
    out.push(a, b, a + BAND, b, b + BAND, a + BAND);
  }
  return out;
};

/**
 * @typedef {object} Patch
 * @property {Float32Array} at x, y, z of each corner
 * @property {Float32Array} shape the shader's four numbers for each corner
 */

/**
 * A round patch, for a tree.
 * @param {(x: number, z: number) => number} heightAt the snow
 * @param {number} x @param {number} z its middle @param {number} radius metres
 * @param {number} inner how far out it's fully dark (0 to 1) @param {number} dark 0 to 1
 * @returns {Patch}
 */
export function discPatch(heightAt, x, z, radius, inner, dark) {
  const at = new Float32Array(DISC.corners * 3), shape = new Float32Array(DISC.corners * 4);
  const put = (/** @type {number} */ i, /** @type {number} */ u, /** @type {number} */ v) => {
    const px = x + u * radius, pz = z + v * radius;
    at.set([px, heightAt(px, pz), pz], i * 3);
    shape.set([u, v, inner, dark], i * 4);
  };
  put(0, 0, 0);
  // The rim's straight sides lie just outside the true circle, so the fade is round.
  const out = 1 / Math.cos(Math.PI / ROUND);
  RINGS.forEach((r, k) => {
    for (let i = 0; i < ROUND; i++) { const a = (i / ROUND) * Math.PI * 2; put(1 + k * ROUND + i, Math.cos(a) * r * out, Math.sin(a) * r * out); }
  });
  return { at, shape };
}

/**
 * A band round something with an outline of its own: dark at its edge, and a little way under it.
 * @param {(x: number, z: number) => number} heightAt @param {number} x @param {number} z its middle
 * @param {ArrayLike<number>} edge x and z of the outline's points from the middle, BAND pairs going round
 * @param {number} reach how far out from there, metres @param {number} dark 0 to 1
 * @returns {Patch}
 */
export function rimPatch(heightAt, x, z, edge, reach, dark) {
  const at = new Float32Array(RIM.corners * 3), shape = new Float32Array(RIM.corners * 4);
  for (let i = 0; i < BAND; i++) {
    const a = (i / BAND) * Math.PI * 2, ex = edge[i * 2], ez = edge[i * 2 + 1];
    for (let l = -1; l < LOOPS.length; l++) {
      const t = l < 0 ? 0 : LOOPS[l], k = l < 0 ? 0.7 : 1, n = (l + 1) * BAND + i;
      const px = x + ex * k + Math.cos(a) * reach * t, pz = z + ez * k + Math.sin(a) * reach * t;
      at.set([px, heightAt(px, pz), pz], n * 3);
      shape.set([t, 0, 0.02, dark], n * 4);
    }
  }
  return { at, shape };
}

/**
 * A building's outline, for rimPatch: a rectangle, turned.
 * @param {number} halfX @param {number} halfZ metres @param {number} yaw radians
 */
export function wallsOutline(halfX, halfZ, yaw) {
  const out = new Float32Array(BAND * 2), c = Math.cos(yaw), s = Math.sin(yaw);
  for (let i = 0; i < BAND; i++) {
    // Seen from the building: the direction, stretched to a square, with several points at each corner.
    const a = (i / BAND) * Math.PI * 2, u = Math.cos(a) * c - Math.sin(a) * s, v = Math.cos(a) * s + Math.sin(a) * c, k = 1.3 / Math.max(Math.abs(u), Math.abs(v));
    const px = Math.max(-1, Math.min(1, u * k)) * halfX, pz = Math.max(-1, Math.min(1, v * k)) * halfZ;
    out[i * 2] = px * c + pz * s; out[i * 2 + 1] = pz * c - px * s;
  }
  return out;
}

/**
 * Where a stone goes into the snow, for rimPatch: its outline on the slope there.
 * @param {ArrayLike<number>} stone corners of its triangles, x, y, z each
 * @param {ArrayLike<number>} matrix how it stands in the world (16 numbers, three.js's order)
 * @param {number} x @param {number} y @param {number} z the snow at its middle @param {number} gx @param {number} gz the slope there
 */
export function stoneOutline(stone, matrix, x, y, z, gx, gz) {
  const far = new Float32Array(BAND), out = new Float32Array(BAND * 2), m = matrix, q = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let t = 0; t + 8 < stone.length; t += 9) {
    for (let k = 0; k < 9; k += 3) { // each corner from the middle, its with its height above the snow in between
      const a = stone[t + k], b = stone[t + k + 1], c = stone[t + k + 2];
      q[k] = m[0] * a + m[4] * b + m[8] * c + m[12] - x;
      q[k + 2] = m[2] * a + m[6] * b + m[10] * c + m[14] - z;
      q[k + 1] = m[1] * a + m[5] * b + m[9] * c + m[13] - y - q[k] * gx - q[k + 2] * gz;
    }
    /** @type {number[]} */ const cut = [];
    for (let k = 0; k < 9; k += 3) {
      const n = (k + 3) % 9;
      if (q[k + 1] < 0 === q[n + 1] < 0) continue;
      const u = q[k + 1] / (q[k + 1] - q[n + 1]);
      cut.push(q[k] + (q[n] - q[k]) * u, q[k + 2] + (q[n + 2] - q[k + 2]) * u);
    }
    if (cut.length < 4) continue;
    const [ax, az, bx, bz] = cut, ex = bx - ax, ez = bz - az;
    for (let i = 0; i < BAND; i++) {
      const a = (i / BAND) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a), side = dx * ez - dz * ex;
      if (Math.abs(side) < 1e-9) continue;
      const r = (ax * ez - az * ex) / side, u = (ax * dz - az * dx) / side;
      if (r > far[i] && u >= -1e-6 && u <= 1 + 1e-6) far[i] = r;
    }
  }
  for (let i = 0; i < BAND; i++) { const a = (i / BAND) * Math.PI * 2; out[i * 2] = Math.cos(a) * far[i]; out[i * 2 + 1] = Math.sin(a) * far[i]; }
  return out;
}
