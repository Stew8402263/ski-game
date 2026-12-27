// How the skier's body moves: the sums, and the drawn skier on real physics.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { createSpring, kickFor, squashDepth, leanFor, pullOn, skiAngle, kneeAt, poseFor, standing } from '../src/skier/body-math.js';
import { shadowAt } from '../src/skier/ground-shadow.js';
import { createSkier } from '../src/skier/skier.js';
import { createSkierState } from '../src/motion/state.js';
import { createFigure } from '../src/look/skier-figure.js';
import { noInput } from '../src/motion/input.js';
import { tuningDefaults as tuning } from '../src/config/tuning.js';

const DEG = Math.PI / 180, B = tuning.body;

describe('springs', () => {
  it('come out the same at any frame rate', () => {
    for (const damping of [0.6, 1, 1.4]) {
      const values = [30, 60, 120].map((fps) => {
        const s = createSpring(0);
        s.kick(2);
        for (let i = 0; i < fps * 0.4; i++) s.update(0.5, 10, Math.min(1, damping), 1 / fps);
        return s.value;
      });
      expect(values[0]).toBeCloseTo(values[2], 6);
      expect(values[1]).toBeCloseTo(values[2], 6);
    }
  });
  it('a landing kick folds the knees by the depth asked for, then springs back', () => {
    for (const damping of [0.5, 0.75, 1]) {
      const s = createSpring(0);
      s.kick(kickFor(0.2, 11, damping));
      let most = 0;
      for (let i = 0; i < 600; i++) most = Math.max(most, s.update(0, 11, damping, 1 / 240));
      expect(most).toBeCloseTo(0.2, 2);
      expect(s.value).toBeCloseTo(0, 3);
    }
  });
});

describe('landing', () => {
  it('knees fold further for a harder impact, never past the deepest bend', () => {
    expect(squashDepth(0, B)).toBe(0);
    expect(squashDepth(2, B)).toBeGreaterThan(0.05);
    expect(squashDepth(8, B)).toBeGreaterThan(squashDepth(4, B));
    expect(squashDepth(100, B)).toBeLessThanOrEqual(B.squashMax);
  });
});

describe('leaning', () => {
  it('grows with the sideways pull, the same both ways, and rounds off', () => {
    expect(leanFor(0, B)).toBe(0);
    expect(leanFor(6, B)).toBeCloseTo(-leanFor(-6, B));
    expect(leanFor(12, B)).toBeGreaterThan(leanFor(6, B));
    expect(leanFor(1000, B)).toBeLessThanOrEqual(B.maxLeanDeg * DEG + 1e-9);
  });
  it('feels the turn, not the hill: sliding straight down a slope there is nothing to lean on', () => {
    const n = new THREE.Vector3(0, Math.cos(0.4), -Math.sin(0.4)), g = 9.8, dt = 1 / 120, out = { right: 9, forward: 9 };
    const s = { vx: 0, vy: 0, vz: -10 + g * n.y * n.z * dt, heading: 0, nx: n.x, ny: n.y, nz: n.z };
    pullOn({ x: 0, y: 0, z: -10 }, s, g, dt, out);
    expect(out.right).toBeCloseTo(0, 6);
    expect(out.forward).toBeCloseTo(0, 6);
    // Turning right at 12 m/s and 1 radian a second on the flat pulls 12 m/s².
    pullOn({ x: 0, y: 0, z: -12 }, { vx: 12 * Math.sin(dt), vy: 0, vz: -12 * Math.cos(dt), heading: 0, nx: 0, ny: 1, nz: 0 }, g, dt, out);
    expect(out.right).toBeCloseTo(12, 1);
  });
  it('knows how far the skis are turned across the travel, forwards and in switch', () => {
    expect(skiAngle(0, -10, 0.5, false)).toBeCloseTo(0.5);
    expect(skiAngle(0, -10, Math.PI + 0.5, true)).toBeCloseTo(0.5);
    expect(skiAngle(0, -0.1, 0.5, false)).toBe(0);
  });
});

describe('legs and poses', () => {
  it('the knee keeps both bones their length', () => {
    const hip = { x: 0.1, y: 0.6, z: 0.1 }, ankle = { x: 0.15, y: 0.1, z: 0 };
    const k = kneeAt(hip, ankle, 0.4, 0.35, { x: 0, y: 0.4, z: -1 }, { x: 0, y: 0, z: 0 });
    expect(Math.hypot(k.x - hip.x, k.y - hip.y, k.z - hip.z)).toBeCloseTo(0.4, 5);
    expect(Math.hypot(k.x - ankle.x, k.y - ankle.y, k.z - ankle.z)).toBeCloseTo(0.35, 5);
    expect(k.z).toBeLessThan(hip.z);
  });
  it('tucks when fast and straight, stands tall when slow, opens up for a spread grab', () => {
    const shape = flat().shape, s = createSkierState(shape, 0, 0, 25), now = { angle: 0, pull: 0, brake: 0, height: 0 };
    const at = (/** @type {any} */ change, /** @type {any} */ more = {}) => poseFor(Object.assign({ ...s }, change), { ...now, ...more }, B, standing());
    expect(at({}).crouch).toBeGreaterThan(0.05);
    expect(at({}, { pull: 10 }).crouch).toBeLessThan(at({}).crouch);
    expect(at({ speed: 0 }).crouch).toBeLessThan(0);
    const air = { airborne: true, vy: 3, airClass: 'none' };
    expect(at({ ...air, grab: 'open' }).out).toBeGreaterThan(at({ ...air, grab: 'tucked' }).out + 1);
  });
  it('the shadow below grows and pales with height', () => {
    expect(shadowAt(0, B).opacity).toBe(0);
    expect(shadowAt(8, B).size).toBeGreaterThan(shadowAt(1, B).size);
    expect(shadowAt(8, B).opacity).toBeLessThan(shadowAt(1, B).opacity);
    expect(shadowAt(8, B).opacity).toBeGreaterThan(0.2); // still easy to see
  });
});

/** @param {number} [k] how steep */
function flat(k = 0) {
  const n = new THREE.Vector3(0, 1, -k).normalize();
  return /** @type {any} */ ({
    shape: {
      heightAt: (/** @type {number} */ _x, /** @type {number} */ z) => z * k,
      normalAt: (/** @type {number} */ _x, /** @type {number} */ _z, /** @type {any} */ o) => { o.x = n.x; o.y = n.y; o.z = n.z; return o; },
      surfaceAt: () => ({ groomed: 1, powder: 0 }), powderAt: () => 0, solids: [], rails: [],
    },
    start: { x: 0, z: 0, heading: 0 }, keepInside: () => false,
  });
}

/** A drawn skier, and where the figure's hips are in the world. */
function drawnSkier(slope = flat(0.3)) {
  const scene = new THREE.Scene(), figure = createFigure(structuredClone(tuning.lookSkier));
  const skier = createSkier(scene, slope, structuredClone(tuning), figure.model);
  const hips = () => { scene.updateMatrixWorld(true); return figure.model.skis.parent?.parent?.localToWorld(new THREE.Vector3(0, tuning.body.middleHeight, 0)) ?? new THREE.Vector3(); };
  return { skier, figure, hips };
}

describe('the drawn skier', () => {
  it('sits exactly between the last two physics steps', () => {
    const { skier } = drawnSkier();
    for (let i = 0; i < 200; i++) skier.step(1 / 120, noInput());
    const a = { ...skier.state };
    skier.step(1 / 120, noInput());
    const b = skier.state;
    for (const f of [0, 0.25, 0.8, 1]) {
      skier.render(f, 1 / 60);
      expect(skier.mesh.position.z).toBeCloseTo(a.z + (b.z - a.z) * f, 9);
      expect(skier.mesh.position.y).toBeCloseTo(a.y + (b.y - a.y) * f, 9);
    }
  });

  it('flips turn about the hips, which fly on smoothly, with no jump at take-off or landing', () => {
    const { skier, hips } = drawnSkier(flat(0.3)), s = skier.state, q = new THREE.Quaternion(), turn = new THREE.Quaternion();
    skier.teleport(0, 0, 0);
    const step = 1 / 60;
    // A made-up flight: a full backflip while rising and falling, then straight on along the snow.
    const st = skier.state, up = new THREE.Vector3(0, 1, -0.3).normalize(), slopeQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
    const off = new THREE.Vector3(), lastOff = new THREE.Vector3(), stand = up.clone().multiplyScalar(tuning.body.middleHeight);
    expect(s).toBeDefined();
    let upsideDown = 0;
    for (let f = 0; f < 150; f++) {
      const t = Math.min(1, Math.max(0, (f - 30) / 80)), z = -f * 0.2, flying = f > 30 && f < 110;
      const snap = { ...st, x: 0, z, y: z * 0.3 + (flying ? 12 * t * (1 - t) : 0), airborne: flying, vz: -12, vy: -3.6, speed: 12.5, heading: 0, nx: up.x, ny: up.y, nz: up.z, ux: up.x, uy: up.y, uz: up.z };
      q.copy(slopeQ).multiply(turn.setFromAxisAngle(new THREE.Vector3(1, 0, 0), flying ? t * t * (3 - 2 * t) * Math.PI * 2 : 0));
      Object.assign(snap, { qx: q.x, qy: q.y, qz: q.z, qw: q.w });
      skier.restore(snap);
      skier.render(1, step);
      // How far the hips are from riding straight above the feet's path.
      off.copy(hips()).sub(stand).sub(new THREE.Vector3(0, snap.y, z));
      if (f > 0) expect(off.distanceTo(lastOff), `frame ${f}`).toBeLessThan(0.04);
      if (f > 50 && f < 108) expect(off.length(), `frame ${f}`).toBeLessThan(0.08); // turning about the feet it'd be 1.5 m
      if (new THREE.Vector3(0, 1, 0).applyQuaternion(q).dot(up) < -0.9) upsideDown++;
      lastOff.copy(off);
    }
    expect(upsideDown).toBeGreaterThan(3);
  });

  it('eases a crooked touchdown straight instead of snapping', () => {
    const { skier, figure } = drawnSkier(flat(0)), s = skier.state;
    const tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.45);
    Object.assign(s, { airborne: true, y: 0.3, vy: -2, vz: -8, vx: 0, qx: tilt.x, qy: tilt.y, qz: tilt.z, qw: tilt.w, ux: 0, uy: tilt.w ** 2 - tilt.x ** 2, uz: 2 * tilt.x * tilt.w, wx: 0, wy: 0, wz: 0 });
    const last = new THREE.Quaternion().copy(tilt), now = new THREE.Quaternion();
    let most = 0, landed = false;
    skier.step(1 / 120, noInput()); // (the first step only remembers the pose)
    for (let i = 0; i < 60; i++) {
      skier.step(1 / 120, noInput());
      skier.render(1, 1 / 120);
      if (!skier.state.airborne) landed = true;
      figure.model.skis.updateWorldMatrix(true, false);
      now.copy(skier.mesh.quaternion);
      if (i > 0) most = Math.max(most, now.angleTo(last));
      last.copy(now);
    }
    expect(landed).toBe(true);
    expect(most).toBeLessThan(0.05); // radians in 1/120 s
    expect(last.angleTo(new THREE.Quaternion())).toBeLessThan(0.06);
  });

  it('stays cheap: a handful of meshes', () => {
    const { figure } = drawnSkier();
    let n = 0;
    figure.model.body.parent?.traverse((o) => { if (/** @type {any} */ (o).isMesh) n++; });
    expect(n).toBeLessThanOrEqual(4);
  });
});
