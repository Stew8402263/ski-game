// The camera rig: owns the one three.js camera and drives it in Mountain view
// or Chase view. It smooths the skier's position and travel direction (so
// fast turns never jitter), blends the zoom, keeps the camera above the snow,
// re-frames on every fold, unfold or rotate without resetting anything, and
// adds a small shake after big landings and crashes.
import * as THREE from 'three';
import { smoothFactor, followAngle, travelYaw, speedPull, layoutFraming, hitsSkier, slopeAlongDeg } from './framing.js';
import { mountainPose } from './mountain-view.js';
import { chasePose } from './chase-view.js';
import { decayShake, shakeOffset } from '../fx/feel-math.js';

/** @typedef {import('./camera-prefs.js').CameraView} CameraView */
/** @typedef {import('./camera-prefs.js').CameraZoom} CameraZoom */

/**
 * @param {{ shape: import('../world/slope.js').WorldShape }} slope
 * @param {typeof import('../config/tuning.js').tuning} tuning
 * @param {import('./camera-prefs.js').CameraPrefs} prefs starting view and zoom
 */
export function createCameraRig(slope, tuning, prefs) {
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1500);
  const groundAt = (/** @type {number} */ x, /** @type {number} */ z) => slope.shape.heightAt(x, z);
  /** @type {CameraView} */
  let view = prefs.view;
  /** @type {CameraZoom} */
  let zoom = prefs.zoom;

  const focus = new THREE.Vector3();
  let yaw = 0;
  let zoomScale = 1;
  let pull = 0;
  let slopeDeg = 0;
  let first = true;
  let width = 1, height = 1;
  let framing = { tall: true, distanceScale: 1 };

  /** @type {import('./mountain-view.js').PoseInput} */
  const input = { focus, yaw: 0, scale: 1, pull: 0, slopeDeg: 0, tall: true, groundAt };
  /** @type {import('./mountain-view.js').Pose} */
  const pose = { position: new THREE.Vector3(), look: new THREE.Vector3(), tilt: 0, fov: 50 };
  const projected = new THREE.Vector3();
  const skierPoint = { x: 0, y: 0, visible: false };
  let shakeAmp = 0;
  let shakeTime = 0;
  const shake = { x: 0, y: 0, z: 0 };

  /** Settings for the current view. */
  function viewTuning() {
    return view === 'mountain' ? tuning.mountainView : tuning.chaseView;
  }

  /**
   * @param {THREE.Vector3} target skier position
   * @param {import('../skier/physics.js').SkierState} s skier state, for speed and travel direction
   * @param {number} frameTime seconds since last frame
   */
  function update(target, s, frameTime) {
    const c = tuning.camera;
    const v = viewTuning();
    const travel = travelYaw(s.vx, s.vz, s.heading, c.minTravelSpeed);
    const wantZoom = zoom === 'near' ? v.nearScale : 1;
    const wantPull = view === 'mountain' ? speedPull(s.speed, tuning.mountainView) : 0;
    const wantSlope = slopeAlongDeg(groundAt, target.x, target.z, yaw, tuning.mountainView.slopeSampleDist);

    // A big jump in position (back to top, later Rewind) snaps instead of flying across the map.
    if (first || focus.distanceTo(target) > c.snapDistance) {
      focus.copy(target);
      yaw = travel;
      zoomScale = wantZoom;
      pull = wantPull;
      slopeDeg = slopeAlongDeg(groundAt, target.x, target.z, travel, tuning.mountainView.slopeSampleDist);
      first = false;
    } else {
      const k = smoothFactor(v.followRate, frameTime);
      focus.x += (target.x - focus.x) * k;
      focus.z += (target.z - focus.z) * k;
      focus.y += (target.y - focus.y) * smoothFactor(v.heightRate, frameTime);
      yaw = followAngle(yaw, travel, v.turnFollowRate, frameTime);
      slopeDeg += (wantSlope - slopeDeg) * smoothFactor(v.heightRate, frameTime);
      zoomScale += (wantZoom - zoomScale) * smoothFactor(c.zoomRate, frameTime);
      if (view === 'mountain') pull += (wantPull - pull) * smoothFactor(tuning.mountainView.speedPullRate, frameTime);
    }

    input.yaw = yaw;
    input.scale = zoomScale * framing.distanceScale;
    input.pull = view === 'mountain' ? pull * framing.distanceScale : 0;
    input.slopeDeg = slopeDeg;
    input.tall = framing.tall;
    if (view === 'mountain') mountainPose(input, tuning.mountainView, pose);
    else chasePose(input, tuning.chaseView, pose);

    const floor = groundAt(pose.position.x, pose.position.z) + c.groundClearance;
    if (pose.position.y < floor) pose.position.y = floor;

    camera.position.copy(pose.position);
    camera.lookAt(pose.look);
    camera.rotateX(pose.tilt);
    applyShake(frameTime);
    if (camera.fov !== pose.fov) {
      camera.fov = pose.fov;
      camera.updateProjectionMatrix();
    }
  }

  /** Nudges the camera by the dying shake, if any. @param {number} frameTime */
  function applyShake(frameTime) {
    const sh = tuning.shake;
    if (sh.enabled < 0.5) shakeAmp = 0;
    if (shakeAmp <= 0) return;
    shakeTime += frameTime;
    shakeOffset(shakeTime, shakeAmp, sh.frequency, shake);
    camera.position.x += shake.x;
    camera.position.y += shake.y;
    camera.position.z += shake.z;
    camera.rotateZ(shake.x * sh.rollDeg * Math.PI / 180);
    shakeAmp = decayShake(shakeAmp, sh.decay, frameTime);
  }

  /**
   * Re-frame for a new screen size or layout. Never resets the run.
   * @param {number} w CSS pixels
   * @param {number} h CSS pixels
   * @param {import('../core/layout.js').LayoutName} layout
   */
  function resize(w, h, layout) {
    width = w;
    height = h;
    framing = layoutFraming(layout, tuning.camera);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  /**
   * Where a point (e.g. the skier) is drawn, in CSS pixels.
   * @param {THREE.Vector3} point world position
   */
  function toScreen(point) {
    projected.copy(point);
    projected.y += tuning.camera.tapAimHeight;
    projected.project(camera);
    skierPoint.visible = projected.z < 1 && projected.z > -1;
    skierPoint.x = (projected.x + 1) / 2 * width;
    skierPoint.y = (1 - projected.y) / 2 * height;
    return skierPoint;
  }

  return {
    camera,
    update,
    resize,
    /** Jump straight to the skier on the next frame (e.g. after going back to the top). */
    snap() { first = true; },
    get view() { return view; },
    get zoom() { return zoom; },
    /** Switch views instantly. @param {CameraView} v */
    setView(v) {
      if (v === view) return;
      view = v;
      first = true;
    },
    /** Start a shake of this size (metres); a bigger one replaces a smaller one. @param {number} amount */
    kick(amount) {
      if (amount > shakeAmp) shakeAmp = amount;
    },
    toggleZoom() { zoom = zoom === 'far' ? 'near' : 'far'; },
    toScreen,
    /**
     * True when a tap at (x, y), CSS pixels, lands on the skier.
     * @param {number} x @param {number} y @param {THREE.Vector3} skierPos
     */
    tapHitsSkier(x, y, skierPos) {
      return hitsSkier(x, y, toScreen(skierPos), tuning.camera.tapRadius);
    },
  };
}
