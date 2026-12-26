// The physics of clear air, for the sky and the distance haze. Tiny air
// molecules scatter blue light far more than red (Rayleigh scattering): that
// is why the sky is blue, why a low sun turns warm, and why far peaks turn
// blue. Dust and mist (Mie scattering) add a white glow around the sun, and
// ozone high up keeps the low-sun sky blue instead of yellow-green.
// Everything here is plain numbers, with no drawing, so it can be tested.
// All colours are [red, green, blue] in linear light, for a sun of brightness 1.

/** @typedef {[number, number, number]} RGB */
/** @typedef {{ mie: number, ozone: number }} AirMix how much dust and ozone, compared to clean, real air (1) */

/** Metres: the Earth's radius, and how high the air is followed. */
export const EARTH = 6360e3;
export const TOP = 60e3;

/** Light scattered per metre at sea level by air molecules (standard measured values for red, green and blue). */
export const RAYLEIGH = /** @type {RGB} */ ([5.802e-6, 13.558e-6, 33.1e-6]);
/** The same for dust (all colours alike), and the light it swallows. */
export const MIE = 3.996e-6;
export const MIE_ABSORB = 0.444e-6;
/** Light swallowed per metre by ozone, in the middle of its layer. */
export const OZONE = /** @type {RGB} */ ([0.65e-6, 1.881e-6, 0.085e-6]);

/** How thick the molecules and the dust still are at a height, compared to sea level. @param {number} h metres */
export const rayleighAt = (h) => Math.exp(-h / 8000);
/** @param {number} h metres */
export const mieAt = (h) => Math.exp(-h / 1200);
/** @param {number} h metres */
const ozoneAt = (h) => Math.max(0, 1 - Math.abs(h - 25e3) / 15e3);

/** Light lost per metre at a height, each colour. @param {number} h metres @param {AirMix} mix @param {RGB} out */
export function lossAt(h, mix, out) {
  const r = rayleighAt(h), m = mieAt(h) * mix.mie * (MIE + MIE_ABSORB), o = ozoneAt(h) * mix.ozone;
  for (let c = 0; c < 3; c++) out[c] = RAYLEIGH[c] * r + m + OZONE[c] * o;
  return out;
}

/** Share of light that molecules send off at an angle. @param {number} cos of the angle to the sun */
export const rayleighPhase = (cos) => (3 / (16 * Math.PI)) * (1 + cos * cos);

/** The same for dust: mostly straight on, so it glows around the sun. @param {number} cos @param {number} g 0 = all round, near 1 = a tight glow */
export function miePhase(cos, g) {
  const g2 = g * g;
  return ((3 / (8 * Math.PI)) * (1 - g2) * (1 + cos * cos)) / ((2 + g2) * Math.pow(1 + g2 - 2 * g * cos, 1.5));
}

/** Distance to the top of the air. @param {number} h metres up @param {number} up the direction's upward part, -1..1 */
export function toTop(h, up) {
  const r = EARTH + h, R = EARTH + TOP;
  return -r * up + Math.sqrt(Math.max(0, r * r * (up * up - 1) + R * R));
}

/** Height after going `t` metres. @param {number} h @param {number} up @param {number} t */
export const heightAlong = (h, up, t) => Math.sqrt((EARTH + h) ** 2 + t * t + 2 * (EARTH + h) * up * t) - EARTH;

/** Whether a direction runs into the ground. @param {number} h @param {number} up */
export const hitsGround = (h, up) => up < 0 && (EARTH + h) ** 2 * (1 - up * up) < EARTH * EARTH;

/**
 * Share of light left after crossing all the air in a direction, each colour.
 * @param {number} h metres @param {number} up @param {AirMix} mix @param {RGB} [out]
 */
export function transmittance(h, up, mix, out = [0, 0, 0]) {
  if (hitsGround(h, up)) { out[0] = out[1] = out[2] = 0; return out; }
  const far = toTop(h, up), steps = 24, loss = /** @type {RGB} */ ([0, 0, 0]);
  let a = 0, b = 0, c = 0;
  for (let i = 0; i < steps; i++) {
    // Steps grow with distance: the air is thickest near the start.
    const t0 = (i / steps) ** 2 * far, t1 = ((i + 1) / steps) ** 2 * far;
    lossAt(heightAlong(h, up, (t0 + t1) / 2), mix, loss);
    a += loss[0] * (t1 - t0); b += loss[1] * (t1 - t0); c += loss[2] * (t1 - t0);
  }
  out[0] = Math.exp(-a); out[1] = Math.exp(-b); out[2] = Math.exp(-c);
  return out;
}

/** A small table over height (denser near the ground) and the sun's upward part, read with smooth blending. */
/** @param {number} nh @param {number} nu @param {number} lowest the lowest sun, as an upward part @param {(h: number, up: number, out: RGB) => void} fill */
function table(nh, nu, lowest, fill) {
  const data = new Float32Array(nh * nu * 3), v = /** @type {RGB} */ ([0, 0, 0]);
  // Twice the detail where the sun is low, where it changes fastest.
  const upOf = (/** @type {number} */ s) => lowest + (1 - lowest) * s * s;
  for (let j = 0; j < nh; j++) {
    for (let i = 0; i < nu; i++) {
      fill((j / (nh - 1)) ** 2 * TOP, upOf(i / (nu - 1)), v);
      data.set(v, (j * nu + i) * 3);
    }
  }
  return (/** @type {number} */ h, /** @type {number} */ up, /** @type {RGB} */ out) => {
    const y = Math.sqrt(Math.min(1, Math.max(0, h / TOP))) * (nh - 1);
    const x = Math.sqrt(Math.min(1, Math.max(0, (up - lowest) / (1 - lowest)))) * (nu - 1);
    const j = Math.min(nh - 2, Math.floor(y)), i = Math.min(nu - 2, Math.floor(x)), fy = y - j, fx = x - i;
    const k = (j * nu + i) * 3, k2 = k + nu * 3;
    for (let c = 0; c < 3; c++) {
      out[c] = (data[k + c] * (1 - fx) + data[k + 3 + c] * fx) * (1 - fy) + (data[k2 + c] * (1 - fx) + data[k2 + 3 + c] * fx) * fy;
    }
    return out;
  };
}

/**
 * The parts of the air that don't depend on where the sun is, worked out
 * once: how much sunlight reaches a height, and the soft light that has
 * bounced around the air more than once (after Hillaire 2020: each further
 * bounce is a fixed share of the one before, so they add up in one go).
 * @param {AirMix} mix
 */
export function createAir(mix) {
  const sunAt = table(20, 32, -0.12, (h, up, out) => transmittance(h, up, mix, out));
  const DIRS = 20, STEPS = 10, GROUND = 0.4; // GROUND: light thrown back by a mix of snow, rock and forest
  const loss = /** @type {RGB} */ ([0, 0, 0]), sun = /** @type {RGB} */ ([0, 0, 0]);
  const bounceAt = table(8, 12, -0.12, (h, sunUp, out) => {
    const once = [0, 0, 0], again = [0, 0, 0], side = Math.sqrt(1 - sunUp * sunUp);
    for (let d = 0; d < DIRS; d++) {
      // Directions spread evenly over the whole sphere.
      const up = 1 - (2 * (d + 0.5)) / DIRS, turn = d * 2.399963;
      const toSun = up * sunUp + Math.sqrt(1 - up * up) * Math.cos(turn) * side;
      const ground = hitsGround(h, up);
      const r = EARTH + h;
      const far = ground ? -r * up - Math.sqrt(Math.max(0, r * r * (up * up - 1) + EARTH * EARTH)) : toTop(h, up);
      const left = [1, 1, 1];
      for (let i = 0; i < STEPS; i++) {
        const t0 = (i / STEPS) ** 2 * far, t1 = ((i + 1) / STEPS) ** 2 * far, t = (t0 + t1) / 2, dt = t1 - t0;
        const hh = Math.max(0, heightAlong(h, up, t));
        lossAt(hh, mix, loss);
        sunAt(hh, (r * sunUp + t * toSun) / (EARTH + hh), sun);
        for (let c = 0; c < 3; c++) {
          const sends = RAYLEIGH[c] * rayleighAt(hh) + MIE * mix.mie * mieAt(hh);
          const part = (left[c] * sends * (1 - Math.exp(-loss[c] * dt))) / loss[c];
          once[c] += (part * sun[c]) / (4 * Math.PI) / DIRS;
          again[c] += part / DIRS;
          left[c] *= Math.exp(-loss[c] * dt);
        }
      }
      if (ground) {
        const upThere = Math.max(0, (r * sunUp + far * toSun) / EARTH);
        sunAt(0, upThere, sun);
        for (let c = 0; c < 3; c++) once[c] += (left[c] * sun[c] * upThere * GROUND) / Math.PI / DIRS;
      }
    }
    for (let c = 0; c < 3; c++) out[c] = once[c] / (1 - again[c]);
  });
  return { mix, sunAt, bounceAt };
}

/** @typedef {ReturnType<typeof createAir>} Air */
