// Starts the game: Home Screen app setup, saved tuning, renderer, test slope,
// skier, pole controls, cameras and camera button, tuning panel, screen manager, debug overlay,
// then the fixed-step loop.
import * as THREE from 'three';
import { tuning, tuningDefaults, ranges, groupLabels } from './config/tuning.js';
import { mergeSaved, loadSaved } from './config/tuning-store.js';
import { VERSION } from './core/version.js';
import { startLoop } from './core/loop.js';
import { createScreen } from './core/screen.js';
import { needsUpright } from './core/layout.js';
import { setupAppShell } from './core/app-shell.js';
import { setupUpdateCheck } from './core/update-check.js';
import { setupAudioUnlock } from './audio/unlock.js';
import { createRotatePause } from './ui/rotate-pause.js';
import { createSlope } from './world/slope.js';
import { createSkier } from './skier/skier.js';
import { createSpray } from './skier/spray.js';
import { noInput } from './skier/physics.js';
import { createPoles } from './input/poles.js';
import { createCameraRig } from './camera/camera-rig.js';
import { loadCameraPrefs, saveCameraPrefs } from './camera/camera-prefs.js';
import { createCameraButton } from './ui/camera-button.js';
import { createTuningPanel } from './ui/tuning-panel.js';
import { createDebugOverlay } from './ui/debug-overlay.js';
import { showError } from './ui/error-box.js';

function start() {
  setupAppShell();
  setupAudioUnlock();
  setupUpdateCheck({ version: VERSION });
  mergeSaved(tuning, loadSaved(), ranges);

  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('game'));
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });

  const scene = new THREE.Scene();
  const slope = createSlope(scene, tuning);
  const skier = createSkier(scene, slope, tuning);
  // Opt-in measuring hook (add ?probe to the address): lets test scripts read the skier's state.
  if (new URLSearchParams(location.search).has('probe')) {
    /** @type {any} */ (window).__probe = () => skier.state;
  }
  const spray = createSpray(scene, tuning);
  const poles = createPoles(canvas, tuning);
  const cam = createCameraRig(slope, tuning, loadCameraPrefs());
  const controls = noInput();
  const savePrefs = () => saveCameraPrefs({ view: cam.view, zoom: cam.zoom });
  createCameraButton({
    getView: () => cam.view,
    onPress() {
      cam.setView(cam.view === 'mountain' ? 'chase' : 'mountain');
      savePrefs();
    },
  });
  // GMA's zoom: tapping the skier toggles the camera distance (and isn't a pole push).
  poles.setTapFilter((x, y) => {
    if (!cam.tapHitsSkier(x, y, skier.mesh.position)) return false;
    cam.toggleZoom();
    savePrefs();
    return true;
  });

  function backToTop() {
    skier.backToTop();
    cam.snap();
  }
  createTuningPanel({
    tuning, defaults: tuningDefaults, ranges, groupLabels, version: VERSION,
    onSlopeChange() {
      slope.rebuild();
      backToTop();
    },
    onBackToTop: backToTop,
  });

  const overlay = createDebugOverlay({
    version: VERSION,
    updatesPerSecond: tuning.debug.overlayUpdatesPerSecond,
    innerMinShortSide: tuning.layout.innerMinShortSide,
    extra() {
      const s = skier.state;
      return `speed    ${(s.speed * 3.6).toFixed(0)} km/h  skid ${(s.skid * 100).toFixed(0)}%\n` +
        `poles    L ${poles.status.left}  R ${poles.status.right}\n` +
        `camera   ${cam.view} ${cam.zoom}\n` +
        `draws    ${renderer.info.render.calls}  tris ${(renderer.info.render.triangles / 1000).toFixed(0)}k`;
    },
  });
  const rotatePause = createRotatePause({ version: VERSION });

  const screen = createScreen({ maxPixelRatio: tuning.render.maxPixelRatio, layout: tuning.layout });
  /** @type {{ setPaused: (p: boolean) => void } | null} */
  let loop = null;
  screen.onChange((info, prev) => {
    renderer.setPixelRatio(info.pixelRatio);
    renderer.setSize(info.width, info.height, false);
    cam.resize(info.width, info.height, info.layout);
    // The left and right poles meet at the fold on the inner screen sideways.
    poles.setSplit(info.fold && info.fold.axis === 'x' ? info.fold.position : info.width / 2);
    if (!prev || prev.layout !== info.layout) {
      overlay.cancelTouches();
      poles.cancelAll();
    }
    overlay.refresh(info);
    const pause = needsUpright(info.layout);
    rotatePause.set(pause);
    loop?.setPaused(pause);
  });

  let failed = false;
  loop = startLoop({
    stepsPerSecond: tuning.physics.stepsPerSecond,
    maxStepsPerFrame: tuning.physics.maxStepsPerFrame,
    step(dt) {
      if (failed) return;
      try {
        skier.step(dt, poles.sample(controls));
      } catch (err) {
        failed = true;
        showError(err, 'physics');
      }
    },
    idle() {
      if (failed) return;
      try {
        screen.update();
      } catch (err) {
        failed = true;
        showError(err, 'screen');
      }
    },
    render(alpha, frameTime) {
      if (failed) return;
      try {
        skier.render(alpha, frameTime);
        spray.update(skier.mesh.position, skier.state, frameTime);
        cam.update(skier.mesh.position, skier.state, frameTime);
        renderer.render(scene, cam.camera);
        overlay.update(frameTime, screen.info);
      } catch (err) {
        failed = true; // stop the loop spamming the same error every frame
        showError(err, 'render');
      }
    },
  });
  screen.emit();
}

try {
  start();
} catch (err) {
  showError(err, 'start');
}
