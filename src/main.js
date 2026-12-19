// Starts the game: renderer, test slope, skier, camera, screen manager,
// debug overlay, then the fixed-step loop.
import * as THREE from 'three';
import { tuning } from './config/tuning.js';
import { VERSION } from './core/version.js';
import { startLoop } from './core/loop.js';
import { createScreen } from './core/screen.js';
import { createSlope } from './world/slope.js';
import { createSkier } from './skier/skier.js';
import { createFollowCamera } from './camera/follow-camera.js';
import { createDebugOverlay } from './ui/debug-overlay.js';
import { showError } from './ui/error-box.js';

function start() {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('game'));
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });

  const scene = new THREE.Scene();
  const slope = createSlope(scene, tuning);
  const skier = createSkier(scene, slope, tuning);
  const follow = createFollowCamera(slope, tuning);
  const overlay = createDebugOverlay({ version: VERSION, updatesPerSecond: tuning.debug.overlayUpdatesPerSecond });

  const screen = createScreen({ maxPixelRatio: tuning.render.maxPixelRatio });
  screen.onChange((info) => {
    renderer.setPixelRatio(info.pixelRatio);
    renderer.setSize(info.width, info.height, false);
    follow.resize(info.width, info.height);
    overlay.cancelTouches();
  });
  screen.emit();

  let failed = false;
  startLoop({
    stepsPerSecond: tuning.physics.stepsPerSecond,
    maxStepsPerFrame: tuning.physics.maxStepsPerFrame,
    step(dt) {
      if (failed) return;
      try {
        skier.step(dt);
      } catch (err) {
        failed = true;
        showError(err, 'physics');
      }
    },
    render(alpha, frameTime) {
      if (failed) return;
      try {
        screen.update();
        skier.render(alpha);
        follow.update(skier.mesh.position, frameTime);
        renderer.render(scene, follow.camera);
        overlay.update(frameTime, screen.info);
      } catch (err) {
        failed = true; // stop the loop spamming the same error every frame
        showError(err, 'render');
      }
    },
  });
}

try {
  start();
} catch (err) {
  showError(err, 'start');
}
