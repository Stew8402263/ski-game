// The mountain's ground as geometry clipmaps: nested rings of the same flat
// grids around the point the camera looks at, raised by a height texture in
// the vertex shader. (Not built yet: null keeps the old chunks.)

/**
 * @param {object} o
 * @param {import('three').Group} o.group what to add the meshes to
 * @param {import('../mountain/heightfield.js').Heightfield} o.hf the ground, without the jumps (they have their own mesh)
 * @param {(x: number, z: number) => number} o.heightAt the ground the skis ride on: `hf` plus the jumps
 * @param {(i: number, j: number, out: import('three').Color) => import('../mountain/terrain-mesh.js').Surface} o.surfaceAt colour, groomed or rocky, and direction at a point of hf's 4 m grid
 * @param {ReturnType<typeof import('../../look/snow.js').createSnowSurface>} o.snow the snow's materials
 * @param {typeof import('../../config/tuning.js').tuning} o.tuning
 * @returns {Clipmap | null}
 */
export function createClipmap(o) {
  void o;
  return null;
}

/**
 * @typedef {object} Clipmap
 * @property {(on: boolean) => void} setVisible
 * @property {(camera: import('three').PerspectiveCamera) => void} update each drawn frame, after the camera has moved
 * @property {(x: number, z: number) => number} drawnHeightAt the height actually drawn there now, worked out the way the vertex shader does (for the checks)
 * @property {string} info for the debug overlay
 */
