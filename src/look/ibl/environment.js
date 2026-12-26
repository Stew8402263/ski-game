// What the world looks like in every direction from the snow, captured into
// a tiny cube of pictures: the sky, a ring of far mountains, and sunlit snow
// below. From it come the soft light that falls on everything (nine colours
// per scene, "spherical harmonics") and blurred copies for reflections.
// Plain numbers, no drawing, so it can be tested and takes a few milliseconds.
// Colours are linear, in the same units as the atmosphere's.

/** @typedef {[number, number, number]} RGB */
/** @typedef {(x: number, y: number, z: number, out: Float32Array, at: number) => void} Radiance writes the light from a direction */

/** Pixels along an edge of each cube face, sharpest first. */
export const SIZES = [32, 16, 8, 4, 2];

/** The direction through a face at s, t (-1 to 1), as graphics chips order cube maps (+x, -x, +y, -y, +z, -z). @param {number} face @param {number} s @param {number} t @param {Float64Array} out */
export function faceDirection(face, s, t, out) {
  const k = 1 / Math.sqrt(1 + s * s + t * t);
  switch (face) {
    case 0: out[0] = k; out[1] = -t * k; out[2] = -s * k; break;
    case 1: out[0] = -k; out[1] = -t * k; out[2] = s * k; break;
    case 2: out[0] = s * k; out[1] = k; out[2] = t * k; break;
    case 3: out[0] = s * k; out[1] = -k; out[2] = -t * k; break;
    case 4: out[0] = s * k; out[1] = -t * k; out[2] = k; break;
    default: out[0] = -s * k; out[1] = -t * k; out[2] = -k;
  }
}

/** Which pixel of a cube (its place in the data) a direction meets. @param {number} x @param {number} y @param {number} z @param {number} size */
export function pixelAt(x, y, z, size) {
  const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
  let face, s, t, m;
  if (ax >= ay && ax >= az) { m = ax; face = x > 0 ? 0 : 1; s = x > 0 ? -z : z; t = -y; }
  else if (ay >= az) { m = ay; face = y > 0 ? 2 : 3; s = x; t = y > 0 ? z : -z; }
  else { m = az; face = z > 0 ? 4 : 5; s = z > 0 ? x : -x; t = -y; }
  const i = Math.min(size - 1, Math.floor(((s / m + 1) / 2) * size)), j = Math.min(size - 1, Math.floor(((t / m + 1) / 2) * size));
  return (face * size + j) * size + i;
}

/** The nine shapes three.js's LightProbe adds up, for a direction. @param {number} x @param {number} y @param {number} z @param {Float64Array} out */
function shapes(x, y, z, out) {
  out[0] = 0.282095;
  out[1] = 0.488603 * y; out[2] = 0.488603 * z; out[3] = 0.488603 * x;
  out[4] = 1.092548 * x * y; out[5] = 1.092548 * y * z; out[6] = 0.315392 * (3 * z * z - 1);
  out[7] = 1.092548 * x * z; out[8] = 0.546274 * (x * x - y * y);
}

/** Every pixel's direction and share of the whole sphere, and its nine shapes; the same for every capture, so made once. */
/** @type {{ dirs: Float32Array, solid: Float32Array, shape: Float32Array }[]} */
const grids = [];
/** @param {number} level */
function grid(level) {
  if (grids[level]) return grids[level];
  const n = SIZES[level], count = 6 * n * n, d = new Float64Array(3), sh = new Float64Array(9);
  const dirs = new Float32Array(count * 3), solid = new Float32Array(count), shape = new Float32Array(level ? 0 : count * 9);
  let all = 0;
  for (let face = 0, p = 0; face < 6; face++) {
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++, p++) {
        const s = (2 * (i + 0.5)) / n - 1, t = (2 * (j + 0.5)) / n - 1;
        faceDirection(face, s, t, d);
        dirs.set(d, p * 3);
        all += solid[p] = Math.pow(1 + s * s + t * t, -1.5);
        if (level === 0) { shapes(d[0], d[1], d[2], sh); shape.set(sh, p * 9); }
      }
    }
  }
  for (let p = 0; p < count; p++) solid[p] *= (4 * Math.PI) / all;
  return (grids[level] = { dirs, solid, shape });
}

/** Height of the far mountains above the horizon in a direction, as an upward part. A made-up skyline that joins up all the way round. @param {number} x @param {number} z */
export function skyline(x, z) {
  const a = Math.atan2(z, x);
  return 0.09 + 0.035 * Math.sin(a * 3 + 1) + 0.025 * Math.abs(Math.sin(a * 5.5 + 0.4)) + 0.015 * Math.sin(a * 13);
}

/**
 * Room for one capture: the sharp cube and its blurred copies (red, green, blue per pixel).
 * `sky` and `ground` are the soft light's nine colours, kept apart: the sky's, and what a snowy ground of brightness 1 sends up.
 */
export function createCapture() {
  return {
    levels: SIZES.map((n) => new Float32Array(6 * n * n * 3)),
    sky: new Float64Array(27),
    ground: new Float64Array(9),
  };
}
/** @typedef {ReturnType<typeof createCapture>} Capture */

/**
 * Takes the picture. @param {Capture} c
 * @param {Radiance} sky the sky's light from a direction above the horizon
 * @param {ArrayLike<number>} snow the light from the snow below
 * @param {number} far how much of the sky's colour the far mountains have taken on (0 to 1)
 */
export function capture(c, sky, snow, far) {
  const g = grid(0), base = c.levels[0], one = new Float32Array(3);
  c.sky.fill(0);
  c.ground.fill(0);
  for (let p = 0, count = g.solid.length; p < count; p++) {
    const x = g.dirs[p * 3], y = g.dirs[p * 3 + 1], z = g.dirs[p * 3 + 2], w = g.solid[p], k = p * 9;
    if (y > 0) {
      sky(x, y, z, one, 0);
      for (let i = 0; i < 9; i++) {
        const s = g.shape[k + i] * w;
        c.sky[i * 3] += one[0] * s; c.sky[i * 3 + 1] += one[1] * s; c.sky[i * 3 + 2] += one[2] * s;
      }
      // The mountains only show in reflections; the haze has turned them partly to sky.
      if (y < 0.16 && y < skyline(x, z)) for (let i = 0; i < 3; i++) one[i] = snow[i] + (one[i] - snow[i]) * far;
    } else {
      for (let i = 0; i < 9; i++) c.ground[i] += g.shape[k + i] * w;
      one[0] = snow[0]; one[1] = snow[1]; one[2] = snow[2];
    }
    base[p * 3] = one[0]; base[p * 3 + 1] = one[1]; base[p * 3 + 2] = one[2];
  }
  for (let l = 1; l < SIZES.length; l++) blur(c.levels[l - 1], SIZES[l - 1], c.levels[l], l);
}

/** Spots around the middle of a blur, as [sideways, up, weight], in widths of the blur. */
const TAPS = [[0, 0, 1]];
for (let i = 0; i < 12; i++) {
  const r = Math.sqrt((i + 0.5) / 12) * 1.6, a = i * 2.399963;
  TAPS.push([Math.cos(a) * r, Math.sin(a) * r, Math.exp(-r * r)]);
}

/** Each level is the one before, half the size and blurred by a bit more than its pixels. @param {Float32Array} from @param {number} size @param {Float32Array} to @param {number} level */
function blur(from, size, to, level) {
  const g = grid(level), wide = 3.2 / size;
  for (let p = 0, count = g.solid.length; p < count; p++) {
    const x = g.dirs[p * 3], y = g.dirs[p * 3 + 1], z = g.dirs[p * 3 + 2];
    // Two directions across: u and v = d × u.
    const flat = Math.hypot(x, z) || 1, ux = flat > 0.01 ? -z / flat : 1, uz = flat > 0.01 ? x / flat : 0;
    const vx = y * uz, vy = z * ux - x * uz, vz = -y * ux;
    let r = 0, gr = 0, b = 0, all = 0;
    for (const [a, h, w] of TAPS) {
      const s = a * wide, t = h * wide;
      const k = pixelAt(x + ux * s + vx * t, y + vy * t, z + uz * s + vz * t, size) * 3;
      r += from[k] * w; gr += from[k + 1] * w; b += from[k + 2] * w; all += w;
    }
    to[p * 3] = r / all; to[p * 3 + 1] = gr / all; to[p * 3 + 2] = b / all;
  }
}

/** The soft light arriving on a surface facing a direction, from nine colours (the sum three.js's shader does). @param {ArrayLike<{ x: number, y: number, z: number }>} sh @param {number} x @param {number} y @param {number} z @returns {RGB} */
export function lightOn(sh, x, y, z) {
  const w = [0.886227, 1.023328 * y, 1.023328 * z, 1.023328 * x, 0.858086 * x * y, 0.858086 * y * z,
    0.743125 * z * z - 0.247708, 0.858086 * x * z, 0.429043 * (x * x - y * y)];
  const out = /** @type {RGB} */ ([0, 0, 0]);
  for (let i = 0; i < 9; i++) { out[0] += sh[i].x * w[i]; out[1] += sh[i].y * w[i]; out[2] += sh[i].z * w[i]; }
  return out;
}
