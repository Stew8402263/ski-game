// Snowbird's ground as pure maths: a grid of real elevations (from
// data/snowbird/terrain.bin) read with smooth Catmull-Rom curves, so the
// skier glides instead of bumping over the 8 m grid. No Three.js here.
//
// World axes: x = metres east of the map origin, z = metres south, y = metres
// above sea level minus `yOffset` (so numbers stay small near the base).

/**
 * @typedef {object} TerrainMeta
 * @property {number} cell metres between samples
 * @property {number} nx samples west to east
 * @property {number} nz samples north to south
 * @property {number} xMin x of the first column
 * @property {number} zMin z of the first row
 * @property {number} base metres above sea level that stored value 0 means
 * @property {number} scale metres per stored unit
 * @property {{ lat: number, lon: number }} origin
 * @property {{ lat: number, lon: number }} metresPerDegree
 */

/**
 * @typedef {object} Heightfield
 * @property {(x: number, z: number) => number} heightAt
 * @property {(x: number, z: number, out: {x: number, y: number, z: number}) => {x: number, y: number, z: number}} normalAt
 * @property {(i: number, j: number) => number} sample height of one grid point
 * @property {(i: number, j: number, y: number) => void} lower brings one grid point down to at most y (cuts into the ground)
 * @property {number} xMin
 * @property {number} xMax
 * @property {number} zMin
 * @property {number} zMax
 * @property {number} cell
 * @property {number} nx
 * @property {number} nz
 * @property {number} yOffset metres above sea level of y = 0
 */

/**
 * @param {TerrainMeta} meta
 * @param {Uint16Array} data
 * @param {number} [yOffset] subtract this many metres from every height
 * @returns {Heightfield}
 */
export function createHeightfield(meta, data, yOffset = 0) {
  const { nx, nz, cell, xMin, zMin } = meta;
  const add = meta.base - yOffset;
  /** @param {number} i @param {number} j */
  function sample(i, j) {
    i = i < 0 ? 0 : i > nx - 1 ? nx - 1 : i;
    j = j < 0 ? 0 : j > nz - 1 ? nz - 1 : j;
    return data[j * nx + i] * meta.scale + add;
  }
  /** Catmull-Rom weights for fraction t. @param {number} t @param {number[]} w */
  function weights(t, w) {
    const t2 = t * t, t3 = t2 * t;
    w[0] = -0.5 * t3 + t2 - 0.5 * t;
    w[1] = 1.5 * t3 - 2.5 * t2 + 1;
    w[2] = -1.5 * t3 + 2 * t2 + 0.5 * t;
    w[3] = 0.5 * t3 - 0.5 * t2;
  }
  const wx = [0, 0, 0, 0], wz = [0, 0, 0, 0];
  /** @param {number} x @param {number} z */
  function heightAt(x, z) {
    const fx = (x - xMin) / cell, fz = (z - zMin) / cell;
    const i = Math.floor(fx), j = Math.floor(fz);
    weights(fx - i, wx);
    weights(fz - j, wz);
    let h = 0;
    for (let b = 0; b < 4; b++) {
      let row = 0;
      for (let a = 0; a < 4; a++) row += wx[a] * sample(i - 1 + a, j - 1 + b);
      h += wz[b] * row;
    }
    return h;
  }
  const e = 1;
  return {
    heightAt,
    normalAt(x, z, out) {
      const dx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e);
      const dz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
      const len = Math.hypot(dx, 1, dz);
      out.x = -dx / len; out.y = 1 / len; out.z = -dz / len;
      return out;
    },
    sample,
    lower(i, j, y) {
      if (i < 0 || j < 0 || i >= nx || j >= nz) return;
      const k = j * nx + i;
      data[k] = Math.min(data[k], Math.max(0, Math.round((y - add) / meta.scale)));
    },
    xMin, zMin, cell, nx, nz,
    xMax: xMin + (nx - 1) * cell,
    zMax: zMin + (nz - 1) * cell,
    yOffset,
  };
}

/**
 * Latitude/longitude to world metres (and back), matching the data scripts.
 * @param {TerrainMeta} meta
 */
export function geo(meta) {
  return {
    /** @param {number} lat @param {number} lon */
    toWorld: (lat, lon) => ({ x: (lon - meta.origin.lon) * meta.metresPerDegree.lon, z: -(lat - meta.origin.lat) * meta.metresPerDegree.lat }),
  };
}

/**
 * True if point (x, z) is inside the outline.
 * @param {number} x @param {number} z @param {number[][]} poly [[x, z], ...]
 */
export function insidePolygon(x, z, poly) {
  let c = false;
  for (let i = 0, k = poly.length - 1; i < poly.length; k = i++) {
    const [x1, z1] = poly[i], [x2, z2] = poly[k];
    if ((z1 > z) !== (z2 > z) && x < ((x2 - x1) * (z - z1)) / (z2 - z1) + x1) c = !c;
  }
  return c;
}
