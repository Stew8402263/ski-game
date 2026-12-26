// The mountain's ground as pure maths: a grid of heights (from
// terrain-build.js) read with smooth Catmull-Rom curves, so the skier glides
// instead of bumping over the 4 m grid. No Three.js here.
//
// World axes: downhill to the lodge is -z, x = metres to the right when
// facing that way, y = metres above the lodge.

/**
 * @typedef {object} Grid
 * @property {number} cell metres between samples
 * @property {number} nx samples along x
 * @property {number} nz samples along z
 * @property {number} xMin x of the first column
 * @property {number} zMin z of the first row
 */

/**
 * @typedef {object} Heightfield
 * @property {(x: number, z: number) => number} heightAt
 * @property {(x: number, z: number, out: {x: number, y: number, z: number}) => {x: number, y: number, z: number}} normalAt
 * @property {(i: number, j: number) => number} sample height of one grid point
 * @property {number} xMin
 * @property {number} xMax
 * @property {number} zMin
 * @property {number} zMax
 * @property {number} cell
 * @property {number} nx
 * @property {number} nz
 */

/**
 * @param {Grid} grid
 * @param {ArrayLike<number>} data heights in metres, row by row
 * @returns {Heightfield}
 */
export function createHeightfield(grid, data) {
  const { nx, nz, cell, xMin, zMin } = grid;
  /** @param {number} i @param {number} j */
  function sample(i, j) {
    i = i < 0 ? 0 : i > nx - 1 ? nx - 1 : i;
    j = j < 0 ? 0 : j > nz - 1 ? nz - 1 : j;
    return data[j * nx + i];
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
    xMin, zMin, cell, nx, nz,
    xMax: xMin + (nx - 1) * cell,
    zMax: zMin + (nz - 1) * cell,
  };
}

/**
 * The sculpted ground with the baked maps on top. Where the baked change is
 * 0 for two grid points all round, the height is exactly the sculpted one.
 * @param {Heightfield} base
 * @param {Pick<import('./terrain-data.js').TerrainData, 'grid' | 'delta'>} data its corner is the same as the base's
 * @returns {Heightfield} on the base's grid
 */
export function layerHeightfield(base, data) {
  const change = createHeightfield(data.grid, data.delta);
  const { xMin, zMin, cell, nx, nz } = base;
  const heightAt = (/** @type {number} */ x, /** @type {number} */ z) => base.heightAt(x, z) + change.heightAt(x, z);
  const points = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) points[j * nx + i] = base.sample(i, j) + change.heightAt(xMin + i * cell, zMin + j * cell);
  const e = 1;
  return {
    ...base,
    heightAt,
    normalAt(x, z, out) {
      const dx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), dz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
      const len = Math.hypot(dx, 1, dz);
      out.x = -dx / len; out.y = 1 / len; out.z = -dz / len;
      return out;
    },
    sample: (i, j) => points[(j < 0 ? 0 : j > nz - 1 ? nz - 1 : j) * nx + (i < 0 ? 0 : i > nx - 1 ? nx - 1 : i)],
  };
}
