// Cleaning up after the look lab: frees everything its scene used on the
// graphics chip, and puts back any renderer and page settings it changed,
// so the game looks exactly as before once the lab closes.
import * as THREE from 'three';

/**
 * Frees every geometry, material, texture, instance buffer and shadow map in a scene.
 * @param {THREE.Scene} scene
 */
export function disposeScene(scene) {
  scene.traverse((obj) => {
    const mesh = /** @type {THREE.Mesh} */ (obj);
    if (mesh.geometry) mesh.geometry.dispose();
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const m of mats) {
      for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
      const u = /** @type {THREE.ShaderMaterial} */ (m).uniforms;
      if (u) for (const { value } of Object.values(u)) if (value instanceof THREE.Texture) value.dispose();
      m.dispose();
    }
    if (obj instanceof THREE.InstancedMesh) obj.dispose();
    if (obj instanceof THREE.Light) obj.dispose();
  });
  scene.clear();
}

/**
 * Remembers the renderer settings and the CSS edge blur the lab may change,
 * and shows shader errors in the red error box while the lab is open.
 * @param {THREE.WebGLRenderer} renderer
 * @param {(err: unknown, where: string) => void} showError
 * @returns {() => void} puts everything back
 */
export function keepRendererState(renderer, showError) {
  const tilt = /** @type {HTMLElement} */ (document.getElementById('tilt-shift'));
  const saved = {
    shadowType: renderer.shadowMap.type, shadows: renderer.shadowMap.enabled,
    toneMapping: renderer.toneMapping, exposure: renderer.toneMappingExposure,
    colorSpace: renderer.outputColorSpace, autoClear: renderer.autoClear, autoReset: renderer.info.autoReset,
    onShaderError: renderer.debug.onShaderError, tiltCss: tilt.style.cssText,
    clearColor: renderer.getClearColor(new THREE.Color()), clearAlpha: renderer.getClearAlpha(),
  };
  renderer.debug.onShaderError = (gl, program, vs, fs) => {
    const log = [gl.getProgramInfoLog(program), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)].filter(Boolean).join('\n');
    showError(new Error(`Shader error: ${log.slice(0, 600)}`), 'look lab');
  };
  return () => {
    renderer.shadowMap.type = saved.shadowType;
    renderer.shadowMap.enabled = saved.shadows;
    renderer.toneMapping = saved.toneMapping;
    renderer.toneMappingExposure = saved.exposure;
    renderer.outputColorSpace = saved.colorSpace;
    renderer.autoClear = saved.autoClear;
    renderer.info.autoReset = saved.autoReset;
    renderer.debug.onShaderError = saved.onShaderError;
    renderer.setClearColor(saved.clearColor, saved.clearAlpha);
    renderer.setRenderTarget(null);
    tilt.style.cssText = saved.tiltCss;
  };
}
