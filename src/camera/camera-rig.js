// The camera rig: owns the one three.js camera and looks at the skier from
// high up, behind or in front. It turns slowly with their general direction,
// eases out with speed and big air, keeps the landing in the picture and the
// hill out of the way, and re-frames smoothly on every fold, unfold or
// rotate. Everything glides, whatever the frame rate; only a start, a
// teleport or a change of view cuts.
import * as THREE from 'three';
import {
  createGlide, createTracker, speedPull, layoutFraming, hitsSkier, slopeAlongDeg, placeCamera, drawnAt,
} from './framing.js';
import { createDirection, travelYaw } from './direction.js';
import { landingSpot } from './landing-spot.js';
import { clearPitch } from './clear-sight.js';
import { behindAim, viewFrame } from './behind-view.js';
import { frontAim } from './front-view.js';

/** @typedef {import('./camera-prefs.js').CameraView} CameraView */
/** @typedef {import('./camera-prefs.js').CameraZoom} CameraZoom */

/** Seconds ahead the hill is checked, so the camera is already rising when it gets there. */
const LOOK_AHEAD = 0.7;

/**
 * @param {{ shape: import('../world/slope.js').WorldShape }} slope
 * @param {typeof import('../config/tuning.js').tuning} tuning
 * @param {import('./camera-prefs.js').CameraPrefs} prefs starting view and zoom
 */
export function createCameraRig(slope, tuning, prefs) {
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1500);
  camera.rotation.order = 'YXZ';
  const groundAt = (/** @type {number} */ x, /** @type {number} */ z) => slope.shape.heightAt(x, z);
  let view = prefs.view, zoom = prefs.zoom;
  /** `cut`: go straight there on the next frame. `newDirection`: and face the travel afresh. */
  let cut = true, newDirection = true;
  let width = 1, height = 1;
  let layout = layoutFraming('outer-upright', tuning.camMove);

  const at = { x: createTracker(), y: createTracker(), z: createTracker() };
  const direction = createDirection();
  // What the picture is made of, each gliding on its own.
  const g = {
    zoom: createGlide(1), pull: createGlide(), slope: createGlide(), raise: createGlide(), air: createGlide(),
    fov: createGlide(50), sx: createGlide(0.5), sy: createGlide(0.6), slant: createGlide(), scale: createGlide(1),
  };
  const last = new THREE.Vector3();
  const frame = { fov: 50, sx: 0.5, sy: 0.6, slant: 0 };
  const aim = { yaw: 0, pitch: 1 };
  const landing = { x: 0, y: 0, z: 0, time: 0 };
  const placed = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  const drawn = { x: 0, y: 0, front: true };
  /** @type {import('./framing.js').Shot} */
  const shot = { x: 0, y: 0, z: 0, yaw: 0, pitch: 1, distance: 30, fov: 50, aspect: 1, sx: 0.5, sy: 0.6 };
  const projected = new THREE.Vector3();
  const skierPoint = { x: 0, y: 0, visible: false };

  /** Moves one gliding number on, or cuts it. @param {ReturnType<typeof createGlide>} glide @param {number} to @param {number} rate @param {number} dt */
  const go = (glide, to, rate, dt) => (cut ? glide.snap(to) : glide.update(to, rate, dt));

  const viewTuning = () => (view === 'behind' ? tuning.camBehind : tuning.camFront);
  /** Points `aim` for the current view. @param {number} yaw @param {number} slopeDeg @param {number} slant */
  const aimView = (yaw, slopeDeg, slant) => (view === 'behind' ? behindAim(yaw, slopeDeg, slant, tuning.camBehind, aim) : frontAim(yaw, slopeDeg, slant, tuning.camFront, aim));

  /** Frames the shot for a share (0..1) of the big-air framing: further out, and the skier nearer the edge they came from. @param {number} k @param {number} base distance */
  function airShot(k, base) {
    const c = viewTuning();
    shot.distance = base + k * tuning.camMove.airPullMax;
    shot.sy = g.sy.value + k * (c.skierAir - g.sy.value);
  }

  /** How much big-air framing it takes to have the landing on screen, 0..1. @param {number} base distance */
  function airNeed(base) {
    const m = tuning.camMove.airMargin;
    const fits = (/** @type {number} */ k) => {
      airShot(k, base);
      placeCamera(shot, placed);
      drawnAt(shot, placed, landing.x, landing.y, landing.z, drawn);
      return drawn.front && drawn.x > m && drawn.x < 1 - m && drawn.y > m && drawn.y < 1 - m;
    };
    if (fits(0)) return 0;
    let lo = 0, hi = 1;
    for (let i = 0; i < 7; i++) { const mid = (lo + hi) / 2; if (fits(mid)) hi = mid; else lo = mid; }
    return hi;
  }

  /**
   * @param {THREE.Vector3} target skier position, as drawn
   * @param {import('../motion/state.js').SkierState} s skier state, for speed and travel direction
   * @param {number} frameTime seconds since last frame
   */
  function update(target, s, frameTime) {
    const c = tuning.camMove, dt = Math.max(0, frameTime), knobs = tuning.knobs;
    // A big jump in position (back to top, the map) cuts instead of flying across the mountain.
    if (!cut && last.distanceTo(target) > c.snapDistance) cut = newDirection = true;
    // Moving with no speed of their own: hanging from the gondola. Then face the way we're told.
    const carried = s.vx === 0 && s.vz === 0 && dt > 0 && !cut && Math.hypot(target.x - last.x, target.z - last.z) > c.minSpeed * dt;
    last.copy(target);
    if (cut) {
      at.x.snap(target.x); at.y.snap(target.y); at.z.snap(target.z);
      if (newDirection) direction.snap(Math.hypot(s.vx, s.vz) > c.minSpeed ? travelYaw(s.vx, s.vz) : s.heading + (s.switch ? Math.PI : 0));
    } else {
      at.x.update(target.x, c.followRate, dt);
      at.z.update(target.z, c.followRate, dt);
      at.y.update(target.y, c.heightRate, dt);
      direction.update(s.vx, s.vz, carried ? s.heading : null, c, knobs.cameraTurnSpeed, dt);
    }
    const x = at.x.value, y = at.y.value, z = at.z.value, yaw = direction.yaw;
    shot.x = x; shot.y = y + c.aimHeight; shot.z = z;

    viewFrame(viewTuning(), layout.tall, frame);
    shot.fov = go(g.fov, frame.fov, c.reframeRate, dt);
    shot.sx = go(g.sx, frame.sx, c.reframeRate, dt);
    go(g.sy, frame.sy, c.reframeRate, dt);
    go(g.slant, frame.slant, c.reframeRate, dt);
    go(g.scale, layout.distanceScale, c.reframeRate, dt);
    go(g.zoom, zoom === 'near' ? c.nearScale : 1, c.zoomRate, dt);
    const high = s.airborne ? Math.max(0, target.y - groundAt(target.x, target.z)) : 0;
    go(g.pull, speedPull(s.speed, c) + Math.min(c.airHeightMax, high * c.airPull), c.pullRate, dt);
    go(g.slope, slopeAlongDeg(groundAt, x, z, yaw, c.slopeSample), c.slopeRate, dt);
    shot.aspect = width / height;

    // The whole picture's size: zoom, layout, the big slider, speed and height.
    const base = (viewTuning().distance * g.zoom.value * knobs.cameraHeight + g.pull.value) * g.scale.value;
    aimView(yaw, g.slope.value, g.slant.value);
    // The hill in the way, here and a moment ahead: look down more steeply over it.
    const ahead = LOOK_AHEAD * (cut ? 0 : 1);
    const need = Math.max(
      clearPitch(groundAt, x, shot.y, z, aim.yaw, aim.pitch, base, c.clearance),
      clearPitch(groundAt, x + s.vx * ahead, shot.y + Math.min(0, s.vy || 0) * ahead, z + s.vz * ahead, aim.yaw, aim.pitch, base, c.clearance));
    go(g.raise, Math.min(need, 1.45) - aim.pitch, c.raiseRate, dt);
    shot.yaw = aim.yaw;
    shot.pitch = aim.pitch + g.raise.value;

    // In a jump, fit the landing in too.
    let air = 0;
    if (s.airborne) {
      landingSpot(s, groundAt, tuning.sim.gravity, tuning.glide.drag, landing);
      air = airNeed(base);
    }
    go(g.air, air, s.airborne ? c.airRate : c.airBackRate, dt);
    airShot(g.air.value, base);
    placeCamera(shot, placed);

    camera.position.set(placed.x, Math.max(placed.y, groundAt(placed.x, placed.z) + c.clearance / 2), placed.z);
    camera.rotation.set(-placed.pitch, -placed.yaw, 0);
    camera.fov = shot.fov;
    camera.updateProjectionMatrix();
    cut = newDirection = false;
  }

  /**
   * Re-frame for a new screen size or layout. Never resets the run: the shape
   * of the picture changes at once (or it would look stretched), the rest glides.
   * @param {number} w CSS pixels
   * @param {number} h CSS pixels
   * @param {import('../core/layout.js').LayoutName} name
   */
  function resize(w, h, name) {
    width = w;
    height = h;
    layout = layoutFraming(name, tuning.camMove);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  /**
   * Where a point (e.g. the skier) is drawn, in CSS pixels.
   * @param {THREE.Vector3} point world position
   */
  function toScreen(point) {
    projected.copy(point);
    projected.y += tuning.camMove.tapHeight;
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
    snap() { cut = newDirection = true; },
    get view() { return view; },
    get zoom() { return zoom; },
    /** Switch views: a clean cut that keeps the direction. @param {CameraView} v */
    setView(v) {
      if (v === view) return;
      view = v;
      cut = true;
    },
    toggleZoom() { zoom = zoom === 'far' ? 'near' : 'far'; },
    toScreen,
    /**
     * True when a tap at (x, y), CSS pixels, lands on the skier.
     * @param {number} x @param {number} y @param {THREE.Vector3} skierPos
     */
    tapHitsSkier(x, y, skierPos) {
      return hitsSkier(x, y, toScreen(skierPos), tuning.camMove.tapRadius);
    },
  };
}
