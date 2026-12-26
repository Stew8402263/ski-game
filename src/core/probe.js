// Opt-in measuring hooks for the test scripts (add ?probe to the address):
// they read the skier's state, the counters and the scene through these.
// The game itself never uses them.

/** @typedef {{ from: [number, number, number], at: [number, number, number], fov: number }} FixedView */

/** Puts each hook on the window, only with ?probe. @param {Record<string, unknown>} hooks */
export function setupProbe(hooks) {
  if (new URLSearchParams(location.search).has('probe')) Object.assign(window, hooks);
}

/**
 * Points a camera from a fixed spot (for before/after pictures).
 * @param {import('three').PerspectiveCamera} camera @param {FixedView} view
 */
export function applyView(camera, view) {
  camera.position.set(...view.from);
  camera.lookAt(...view.at);
  camera.fov = view.fov;
  camera.updateProjectionMatrix();
}
