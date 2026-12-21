// The look lab (pause menu → Look lab): a small scene recreating one GMA
// screenshot (a carving turn with spray, pines, rocks and an old track), for
// matching the art style one layer at a time. It has its own scene and
// camera, shares the renderer, and is built when opened and thrown away when
// closed. The run underneath is never touched. ?looklab opens it at start;
// ?shot adds the hooks the screenshot script uses (window.__lookLab).
import * as THREE from 'three';
import { carveAt, loopTime, groundHeight, groundNormal } from './lab-world.js';
import { aimLabCamera } from './lab-camera.js';
import { buildLayout } from './lab-layout.js';
import { createLabUi } from './lab-ui.js';
import { createKit, KIT_NAMES } from './lab-kits.js';
import { labShape } from './lab-ground.js';
import { createSkierState } from '../skier/physics.js';
import { disposeScene, keepRendererState } from './lab-dispose.js';

/** Seconds of skiing simulated before the reference pose (tracks, spray, lean). */
const SETTLE_SECONDS = 3;

/**
 * @param {object} o
 * @param {THREE.WebGLRenderer} o.renderer
 * @param {typeof import('../config/tuning.js').tuning} o.tuning
 * @param {typeof import('../config/tuning.js').tuning} o.defaults the lab places things with the default camera
 * @param {(err: unknown, where: string) => void} o.showError
 */
export function createLookLab(o) {
  const L = o.tuning.lookLab;
  const params = new URLSearchParams(location.search);
  const clean = params.has('clean');
  /** @type {'old' | 'new'} */
  let kitName = params.get('kit') === 'old' || !KIT_NAMES.includes('new') ? 'old' : 'new';
  /** @type {{ scene: THREE.Scene, camera: THREE.PerspectiveCamera, kit: import('./lab-kits.js').Kit, restore: () => void } | null} */
  let lab = null;
  /** @type {ReturnType<typeof createLabUi> | null} */
  let ui = null;
  let playing = true;
  let clock = 0;
  let lastT = 0;
  let onClosed = () => {};
  let width = 1, height = 1, ratio = 1;
  let fpsTime = 0, fpsFrames = 0, fps = 0, statsTime = 0;
  const carve = { x: 0, z: 0, vx: 0, vz: 0, speed: 0, heading: 0, turnRate: 0 };
  const state = createSkierState(labShape, 0, 0, 10);
  const n = { x: 0, y: 1, z: 0 };

  /** The skier's state at `t` seconds from the reference pose. @param {number} t */
  function skierAt(t) {
    carveAt(t, L, carve);
    state.x = carve.x; state.z = carve.z; state.y = groundHeight(carve.x, carve.z);
    groundNormal(carve.x, carve.z, n);
    state.ux = n.x; state.uy = n.y; state.uz = n.z;
    state.vx = carve.vx; state.vz = carve.vz;
    state.vy = -(n.x * carve.vx + n.z * carve.vz) / n.y; // along the snow
    state.speed = Math.hypot(carve.vx, state.vy, carve.vz);
    state.heading = carve.heading;
    state.turnRate = carve.turnRate;
    return state;
  }

  /** Moves everything to time `t`, `dt` seconds after the last frame. @param {number} t @param {number} dt */
  function stepTo(t, dt) {
    if (!lab) return;
    const s = skierAt(t);
    lab.kit.skier.restore(s);
    lab.kit.skier.render(1, dt);
    aimLabCamera(lab.camera, lab.kit.skier.mesh.position, L);
    lab.kit.update(s, dt, ratio, height * ratio);
  }

  function build() {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(L.fovWide, width / height, 0.5, 3000);
    // Placed with the default camera, so moving the camera sliders doesn't move the trees (?fitcam: the live one).
    const layout = buildLayout(params.has('fitcam') ? L : o.defaults.lookLab, (z) => carveAt(-z / Math.max(1, L.speed), L, carve).x,
      { zMin: -L.after * L.speed - 120, zMax: L.before * L.speed + 60 });
    const restore = keepRendererState(o.renderer, o.showError);
    const kit = createKit(kitName, { scene, renderer: o.renderer, tuning: o.tuning, layout, camera });
    lab = { scene, camera, kit, restore };
    resize({ width, height, pixelRatio: ratio });
  }

  function teardown() {
    if (!lab) return;
    lab.kit.dispose();
    disposeScene(lab.scene);
    lab.restore();
    lab = null;
  }

  /** Simulates the seconds before the reference pose without drawing, then freezes there. */
  function settle() {
    if (!lab) return;
    lab.kit.clearTracks();
    const dt = 1 / 60;
    const steps = Math.round(Math.min(SETTLE_SECONDS, L.before) / dt);
    for (let i = steps; i >= 0; i--) stepTo(-i * dt, i === steps ? 0 : dt);
    lab.kit.afterSettle();
    clock = L.before;
    lastT = 0;
    playing = false;
    ui?.refresh(playing, kitName);
  }

  function refreshUi() { ui?.refresh(playing, kitName); }

  /** @param {{ width: number, height: number, pixelRatio: number }} info */
  function resize(info) {
    width = info.width; height = info.height; ratio = info.pixelRatio;
    if (!lab) return;
    lab.camera.aspect = width / height;
    lab.camera.updateProjectionMatrix();
    lab.kit.resize(width, height, ratio);
  }

  /** @param {() => void} [closed] called after closing */
  function open(closed) {
    if (lab) return;
    onClosed = closed || (() => {});
    playing = true;
    clock = 0;
    lastT = -L.before;
    build();
    ui ||= createLabUi({
      onClose: close,
      onPlay() { playing = !playing; refreshUi(); },
      onPose: settle,
      onKit: KIT_NAMES.length > 1 ? () => {
        kitName = KIT_NAMES[(KIT_NAMES.indexOf(kitName) + 1) % KIT_NAMES.length];
        const t = clock, wasPlaying = playing;
        teardown();
        build();
        settle();
        if (wasPlaying) { playing = true; clock = t; }
        refreshUi();
      } : null,
    });
    ui.show(true, clean);
    refreshUi();
  }

  function close() {
    if (!lab) return;
    teardown();
    ui?.show(false);
    const done = onClosed;
    onClosed = () => {};
    done();
  }

  /** One drawn frame. @param {number} frameTime seconds */
  function render(frameTime) {
    if (!lab) return;
    const dt = playing ? Math.min(frameTime, 0.1) : 0;
    clock += dt;
    const t = loopTime(clock, L);
    if (t < lastT - 0.5) lab.kit.clearTracks(); // the loop started again
    lastT = t;
    stepTo(t, dt);
    lab.kit.render();
    // Frame rate, draws and triangles, a few times a second.
    fpsTime += frameTime;
    fpsFrames++;
    if (fpsTime >= 0.5) {
      fps = fpsFrames / fpsTime;
      fpsTime = 0;
      fpsFrames = 0;
    }
    statsTime += frameTime;
    if (ui && statsTime >= 0.25) {
      statsTime = 0;
      const s = stats();
      ui.setStats(`${fps.toFixed(0)} fps · ${s.calls} draws · ${(s.tris / 1000).toFixed(0)}k triangles · ${s.size}`);
    }
  }

  function stats() {
    const info = o.renderer.info.render;
    return {
      calls: info.calls, tris: info.triangles, size: `${Math.round(width * ratio)}×${Math.round(height * ratio)} px`,
      kit: kitName, fps: Math.round(fps),
    };
  }

  const api = {
    get isOpen() { return lab !== null; },
    open, close, render, resize, settle, stats,
    get blurOn() { return lab ? lab.kit.blurOn : false; },
    /** @param {boolean} v */
    setBlurAllowed(v) { lab?.kit.setBlurAllowed(v); },
  };
  if (params.has('shot') || params.has('probe')) {
    /** @type {any} */ (window).__lookLab = { get ready() { return lab !== null; }, settle, stats, api, tuning: o.tuning };
  }
  return api;
}
