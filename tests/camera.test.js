// The camera's sums: smooth following, framing and angles. What the whole
// camera does on real paths is in camera-rig.test.js.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import {
  smoothFactor, followMoving, createGlide, createTracker, wrapAngle, slopeAlongDeg, orbitOffset, aimTilt, speedPull, layoutFraming, hitsSkier, placeCamera, drawnAt,
} from '../src/camera/framing.js';
import { travelYaw } from '../src/camera/direction.js';
import { landingSpot } from '../src/camera/landing-spot.js';
import { clearPitch } from '../src/camera/clear-sight.js';
import { behindAim } from '../src/camera/behind-view.js';
import { frontAim } from '../src/camera/front-view.js';
import { loadCameraPrefs, saveCameraPrefs } from '../src/camera/camera-prefs.js';
import { tuning } from '../src/config/tuning.js';

const deg = (/** @type {number} */ d) => (d * Math.PI) / 180;

describe('smooth following', () => {
  it('is frame-rate independent', () => {
    const one = smoothFactor(2, 1 / 60), half = smoothFactor(2, 1 / 120);
    expect(1 - (1 - half) * (1 - half)).toBeCloseTo(one, 10);
    // Chasing something that moves evenly, two half frames land where one whole one does.
    const whole = followMoving(0, 1, 2, 3, 1 / 30);
    expect(followMoving(followMoving(0, 1, 1.5, 3, 1 / 60), 1.5, 2, 3, 1 / 60)).toBeCloseTo(whole, 10);
  });
  it('a glide starts gently and arrives', () => {
    const g = createGlide(0);
    const first = g.update(1, 5, 1 / 60);
    expect(first).toBeLessThan(0.02);
    for (let i = 0; i < 240; i++) g.update(1, 5, 1 / 60);
    expect(g.value).toBeCloseTo(1, 4);
  });
  it('a tracker keeps up with steady movement, with no lag', () => {
    const a = createTracker(0);
    let x = 0;
    for (let i = 0; i < 600; i++) { x += 0.2; a.update(x, 6, 1 / 60); }
    expect(a.value).toBeCloseTo(x, 2);
  });
  it('turns the short way round', () => {
    expect(wrapAngle(deg(350))).toBeCloseTo(deg(-10));
    expect(wrapAngle(deg(-350))).toBeCloseTo(deg(10));
  });
});

describe('travel direction', () => {
  it('follows the velocity, so riding switch stays behind the path', () => {
    expect(travelYaw(0, -10)).toBeCloseTo(0);
    expect(travelYaw(10, 0)).toBeCloseTo(Math.PI / 2);
  });
});

describe('framing', () => {
  it('sits at the set angle and distance behind the travel direction', () => {
    const o = orbitOffset(0, 60, 24);
    expect(Math.hypot(o.x, o.y, o.z)).toBeCloseTo(24);
    expect(Math.atan2(o.y, Math.hypot(o.x, o.z))).toBeCloseTo(deg(60));
    expect(o.z).toBeGreaterThan(0); // travel is -z, so behind is +z
  });
  it('puts the skier exactly where the numbers say, and knows where things are drawn', () => {
    for (const aspect of [0.56, 0.77, 1.3]) for (const sx of [0.44, 0.5]) for (const sy of [0.27, 0.64]) {
      const shot = { x: 5, y: 100, z: -40, yaw: 0.4, pitch: deg(50), distance: 32, fov: 50, aspect, sx, sy };
      const at = placeCamera(shot, { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 });
      const p = drawnAt(shot, at, 5, 100, -40, { x: 0, y: 0, front: false });
      expect(p.x).toBeCloseTo(sx, 5);
      expect(p.y).toBeCloseTo(sy, 5);
      // And the real camera agrees, for any point.
      const cam = new THREE.PerspectiveCamera(50, aspect, 0.1, 1000);
      cam.rotation.set(-at.pitch, -at.yaw, 0, 'YXZ');
      cam.position.set(at.x, at.y, at.z);
      cam.updateMatrixWorld();
      const real = new THREE.Vector3(9, 96, -52).project(cam), mine = drawnAt(shot, at, 9, 96, -52, { x: 0, y: 0, front: false });
      expect(mine.x).toBeCloseTo((real.x + 1) / 2, 5);
      expect(mine.y).toBeCloseTo((1 - real.y) / 2, 5);
    }
  });
  it('tilt is zero for a centred skier', () => {
    expect(aimTilt(0.5, 50)).toBeCloseTo(0);
    expect(aimTilt(0.64, 50)).toBeGreaterThan(0);
  });
  it('in front looks back up the hill, both look down steeply, more on a steep slope', () => {
    const c = tuning.camBehind, out = { yaw: 0, pitch: 0 };
    behindAim(0.3, 0, 0, c, out);
    expect(out.yaw).toBeCloseTo(0.3);
    expect(out.pitch).toBeCloseTo(deg(c.pitchDeg));
    behindAim(0.3, 20, 0, c, out);
    expect(out.pitch).toBeCloseTo(deg(Math.min(c.maxPitchDeg, c.pitchDeg + 20 * c.slopeShare)));
    behindAim(0.3, 400, 0, c, out);
    expect(out.pitch).toBeCloseTo(deg(c.maxPitchDeg));
    frontAim(0.3, 0, 0, tuning.camFront, out);
    expect(Math.cos(out.yaw - 0.3)).toBeCloseTo(-1);
    expect(out.pitch).toBeGreaterThan(deg(30));
  });
});

describe('the landing worked out ahead', () => {
  it('matches the flight', () => {
    const spot = landingSpot({ x: 0, y: 10, z: 0, vx: 3, vy: 0, vz: -10 }, () => 0, 9.8, 0, { x: 0, y: 0, z: 0, time: 0 });
    const t = Math.sqrt(20 / 9.8);
    expect(spot.time).toBeCloseTo(t, 1);
    expect(spot.x).toBeCloseTo(3 * t, 0);
    expect(spot.z).toBeCloseTo(-10 * t, 0);
  });
});

describe('seeing over the hill', () => {
  it('only looks down more steeply when snow is in the way', () => {
    expect(clearPitch(() => 0, 0, 1, 0, 0, deg(45), 30, 3)).toBeCloseTo(deg(45));
    const wall = (/** @type {number} */ _x, /** @type {number} */ z) => (z > 5 ? 25 : 0);
    expect(clearPitch(wall, 0, 1, 0, 0, deg(45), 30, 3)).toBeGreaterThan(deg(60));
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
