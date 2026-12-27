import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import {
  smoothFactor, followAngle, travelYaw, slopeAlongDeg, orbitOffset, aimTilt, speedPull, layoutFraming, hitsSkier,
} from '../src/camera/framing.js';
import { behindPose } from '../src/camera/behind-view.js';
import { frontPose } from '../src/camera/front-view.js';
import { loadCameraPrefs, saveCameraPrefs } from '../src/camera/camera-prefs.js';
import { tuning } from '../src/config/tuning.js';

const deg = (/** @type {number} */ d) => (d * Math.PI) / 180;

describe('smooth following', () => {
  it('is frame-rate independent', () => {
    const one = smoothFactor(2, 1 / 60);
    const half = smoothFactor(2, 1 / 120);
    expect(1 - (1 - half) * (1 - half)).toBeCloseTo(one, 10);
  });
  it('turns the short way round across ±180°', () => {
    const a = followAngle(deg(170), deg(-170), 1000, 1);
    expect(Math.cos(a - deg(-170))).toBeCloseTo(1, 6);
    // a tiny step from 170° toward -170° goes up past 170°, not down through 0°
    expect(followAngle(deg(170), deg(-170), 1, 0.01)).toBeGreaterThan(deg(170));
  });
  it('the camera swings only part way through quick linked turns, like GMA', () => {
    // Skier swings ±30° every 1.1 s; GMA's camera swings about 40% as far.
    let yaw = 0, peak = 0;
    const dt = 1 / 120;
    for (let t = 0; t < 20; t += dt) {
      const travel = deg(30) * Math.sign(Math.sin((Math.PI * t) / 1.1));
      yaw = followAngle(yaw, travel, tuning.camMove.turnRate, dt);
      if (t > 10) peak = Math.max(peak, Math.abs(yaw));
    }
    const ratio = peak / deg(30);
    expect(ratio).toBeGreaterThan(0.2);
    expect(ratio).toBeLessThan(0.6);
  });
});

describe('travel direction', () => {
  it('follows the velocity, so riding switch stays behind the path', () => {
    expect(travelYaw(0, -10, Math.PI, 1)).toBeCloseTo(0);
    expect(travelYaw(10, 0, 0, 1)).toBeCloseTo(Math.PI / 2);
  });
  it('uses the skis when nearly stopped', () => {
    expect(travelYaw(0.1, 0, 1.2, 1)).toBe(1.2);
  });
});

describe('the view from behind', () => {
  it('sits at the set angle and distance behind the travel direction', () => {
    const o = orbitOffset(0, 60, 24);
    expect(Math.hypot(o.x, o.y, o.z)).toBeCloseTo(24);
    expect(Math.atan2(o.y, Math.hypot(o.x, o.z))).toBeCloseTo(deg(60));
    expect(o.z).toBeGreaterThan(0); // travel is -z, so behind is +z
    expect(o.x).toBeCloseTo(0);
  });
  it('puts the skier at the chosen height on screen', () => {
    for (const layout of /** @type {const} */ (['outer-upright', 'inner-upright', 'inner-sideways'])) {
      const framing = layoutFraming(layout, tuning.camMove);
      const focus = new THREE.Vector3(5, 100, -40);
      const pose = { position: new THREE.Vector3(), look: new THREE.Vector3(), tilt: 0, fov: 0 };
      behindPose({ focus, yaw: 0.4, scale: 1, pull: 0, slopeDeg: 0, tall: framing.tall, groundAt: () => 0 }, tuning.camBehind, tuning.camMove.aimHeight, pose);
      const cam = new THREE.PerspectiveCamera(pose.fov, framing.tall ? 0.7 : 1.3, 0.1, 1000);
      cam.position.copy(pose.position);
      cam.lookAt(pose.look);
      cam.rotateX(pose.tilt);
      cam.updateMatrixWorld();
      const p = pose.look.clone().project(cam);
      const want = framing.tall ? tuning.camBehind.skierTall : tuning.camBehind.skierWide;
      expect((1 - p.y) / 2).toBeCloseTo(want, 5);
      expect(p.x).toBeCloseTo(0, 5);
    }
  });
  it('tilt is zero for a centred skier', () => {
    expect(aimTilt(0.5, 50)).toBeCloseTo(0);
    expect(aimTilt(0.64, 50)).toBeGreaterThan(0);
  });
});

describe('the view from in front', () => {
  it('sits downhill of the skier and above, looking back up at them', () => {
    const pose = { position: new THREE.Vector3(), look: new THREE.Vector3(), tilt: 0, fov: 0 };
    frontPose({ focus: new THREE.Vector3(0, 10, 0), yaw: 0, scale: 1, pull: 0, slopeDeg: 20, tall: true, groundAt: () => 0 }, tuning.camFront, tuning.camMove.aimHeight, pose);
    expect(pose.position.z).toBeLessThan(-5); // travel is -z
    expect(pose.position.y).toBeGreaterThan(15);
    expect(pose.fov).toBe(tuning.camFront.fovTall);
  });
});

describe('slope-relative angle', () => {
  it('measures how steeply the snow drops away ahead', () => {
    const k = Math.tan(deg(20));
    const ground = (/** @type {number} */ _x, /** @type {number} */ z) => k * z; // downhill toward -z
    expect(slopeAlongDeg(ground, 0, 0, 0, 10)).toBeCloseTo(20);
    expect(slopeAlongDeg(ground, 0, 0, Math.PI, 10)).toBeCloseTo(-20);
    expect(slopeAlongDeg(ground, 0, 0, Math.PI / 2, 10)).toBeCloseTo(0);
  });
  it('adds the slope to the look-down angle, capped', () => {
    const pose = { position: new THREE.Vector3(), look: new THREE.Vector3(), tilt: 0, fov: 0 };
    const c = tuning.camBehind, aim = tuning.camMove.aimHeight;
    const focus = new THREE.Vector3();
    behindPose({ focus, yaw: 0, scale: 1, pull: 0, slopeDeg: 20, tall: true, groundAt: () => 0 }, c, aim, pose);
    const d = pose.position.clone().sub(pose.look.clone().setY(pose.look.y - aim));
    expect(Math.atan2(d.y, Math.hypot(d.x, d.z))).toBeCloseTo(deg(Math.min(c.maxPitchDeg, c.pitchDeg + 20)));
    behindPose({ focus, yaw: 0, scale: 1, pull: 0, slopeDeg: 60, tall: true, groundAt: () => 0 }, c, aim, pose);
    const e = pose.position.clone().sub(focus);
    expect(Math.atan2(e.y, Math.hypot(e.x, e.z))).toBeCloseTo(deg(c.maxPitchDeg));
  });
});

describe('speed pull-back', () => {
  const c = { pullFrom: 12, pullPerSpeed: 0.5, pullMax: 8 };
  it('starts above the set speed and is capped', () => {
    expect(speedPull(10, c)).toBe(0);
    expect(speedPull(16, c)).toBeCloseTo(2);
    expect(speedPull(100, c)).toBe(8);
  });
});

describe('layout framing', () => {
  it('uses each layout\'s own numbers', () => {
    const c = { ...tuning.camMove, scaleOuterUpright: 1.1, scaleInnerUpright: 1.2, scaleInnerSideways: 1.3 };
    expect(layoutFraming('outer-upright', c)).toEqual({ tall: true, distanceScale: 1.1 });
    expect(layoutFraming('inner-upright', c)).toEqual({ tall: true, distanceScale: 1.2 });
    expect(layoutFraming('inner-sideways', c)).toEqual({ tall: false, distanceScale: 1.3 });
  });
});

describe('tapping the skier', () => {
  it('hits within the radius only, and never when the skier is off camera', () => {
    expect(hitsSkier(100, 100, { x: 110, y: 120, visible: true }, 45)).toBe(true);
    expect(hitsSkier(100, 100, { x: 200, y: 100, visible: true }, 45)).toBe(false);
    expect(hitsSkier(100, 100, { x: 100, y: 100, visible: false }, 45)).toBe(false);
  });
});

describe('camera prefs', () => {
  /** @returns {Storage} */
  const memory = () => {
    /** @type {Record<string, string>} */
    const m = {};
    return /** @type {any} */ ({ getItem: (/** @type {string} */ k) => m[k] ?? null, setItem: (/** @type {string} */ k, /** @type {string} */ v) => { m[k] = v; } });
  };
  it('defaults to the view from behind, far zoom', () => {
    expect(loadCameraPrefs(memory())).toEqual({ view: 'behind', zoom: 'far' });
    expect(loadCameraPrefs(null)).toEqual({ view: 'behind', zoom: 'far' });
  });
  it('remembers both choices', () => {
    const s = memory();
    saveCameraPrefs({ view: 'front', zoom: 'near' }, s);
    expect(loadCameraPrefs(s)).toEqual({ view: 'front', zoom: 'near' });
  });
  it('ignores broken saves', () => {
    const s = memory();
    s.setItem('ski-game-camera', '{not json');
    expect(loadCameraPrefs(s)).toEqual({ view: 'behind', zoom: 'far' });
    s.setItem('ski-game-camera', '{"view":"drone","zoom":7}');
    expect(loadCameraPrefs(s)).toEqual({ view: 'behind', zoom: 'far' });
    s.setItem('ski-game-camera', '{"view":"chase","zoom":"near"}'); // from before version 0.20.0
    expect(loadCameraPrefs(s)).toEqual({ view: 'behind', zoom: 'near' });
  });
});
