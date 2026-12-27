// The camera on real paths: turns, stops, big jumps, folding the phone.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { createCameraRig } from '../src/camera/camera-rig.js';
import { createSkierState } from '../src/motion/state.js';
import { tuningDefaults as tuning } from '../src/config/tuning.js';

const DEG = Math.PI / 180;
const VIEWS = /** @type {const} */ (['behind', 'front']);
const LAYOUTS = /** @type {const} */ ([['outer-upright', 382, 678], ['inner-upright', 669, 869], ['inner-sideways', 867, 669]]);

/** @param {(x: number, z: number) => number} heightAt */
function world(heightAt) {
  const e = 0.05;
  return /** @type {any} */ ({ shape: {
    heightAt,
    normalAt: (/** @type {number} */ x, /** @type {number} */ z, /** @type {any} */ out) => {
      const n = new THREE.Vector3(heightAt(x - e, z) - heightAt(x + e, z), 2 * e, heightAt(x, z - e) - heightAt(x, z + e)).normalize();
      out.x = n.x; out.y = n.y; out.z = n.z;
      return out;
    },
    surfaceAt: () => ({ groomed: 1, powder: 0 }), powderAt: () => 0,
  } });
}
const hill = world((_x, z) => z * 0.35);

/** A rig ready to use. @param {any} w @param {'behind' | 'front'} view @param {typeof LAYOUTS[number]} [layout] */
function rigFor(w, view, layout = LAYOUTS[1]) {
  const rig = createCameraRig(w, tuning, { view, zoom: 'far' });
  rig.resize(layout[1], layout[2], layout[0]);
  return rig;
}

/** Puts a state at a spot on the snow, moving along the map. @param {any} w @param {any} s @param {number} x @param {number} z @param {number} vx @param {number} vz */
function put(w, s, x, z, vx, vz) {
  s.x = x; s.z = z; s.y = w.shape.heightAt(x, z);
  s.vx = vx; s.vz = vz; s.vy = (w.shape.heightAt(x + vx * 0.01, z + vz * 0.01) - s.y) / 0.01;
  s.speed = Math.hypot(s.vx, s.vy, s.vz);
}

/** Which way the camera looks, on the map. @param {THREE.Camera} c */
const lookYaw = (c) => { const d = c.getWorldDirection(new THREE.Vector3()); return Math.atan2(d.x, -d.z); };
/** @param {number} a */
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Where a point is drawn, 0..1 from the top left. @param {THREE.PerspectiveCamera} c @param {number} x @param {number} y @param {number} z */
function drawn(c, x, y, z) {
  c.updateMatrixWorld();
  const p = new THREE.Vector3(x, y, z).project(c);
  return { x: (p.x + 1) / 2, y: (1 - p.y) / 2 };
}

/**
 * Skis linked turns down the hill and calls back every drawn frame.
 * @param {{ fps: number, time: number, view?: 'behind' | 'front', swing?: number, period?: number, speed?: number, along?: (t: number) => number, each: (t: number, rig: any, s: any) => void }} o
 */
function ski({ fps, time, view = 'behind', swing = 40, period = 2.2, speed = 14, along = () => 0, each }) {
  const rig = rigFor(hill, view), s = createSkierState(hill.shape, 0, 0, speed), at = new THREE.Vector3();
  let x = 0, z = 0;
  const steps = 240 / fps; // the path itself is the same at every frame rate
  for (let f = 0; f <= time * fps; f++) {
    const t = f / fps, h = along(t) + swing * DEG * Math.sin((t * 2 * Math.PI) / period);
    put(hill, s, x, z, Math.sin(h) * speed, -Math.cos(h) * speed);
    s.heading = h;
    rig.update(at.set(s.x, s.y, s.z), s, f ? 1 / fps : 0);
    each(t, rig, s);
    for (let k = 0; k < steps; k++) {
      const u = t + (k + 0.5) / 240, a = along(u) + swing * DEG * Math.sin((u * 2 * Math.PI) / period);
      x += (Math.sin(a) * speed) / 240; z -= (Math.cos(a) * speed) / 240;
    }
  }
}

describe('the camera through turns', () => {
  it('ignores single turns: it swings at most 40% as far as the skier', () => {
    for (const view of VIEWS) for (const period of [1.6, 2.2, 3]) {
      let low = 9, high = -9;
      ski({ fps: 60, time: 14, view, period, each: (t, rig) => {
        if (t < 5) return;
        const yaw = wrap(lookYaw(rig.camera) + (view === 'front' ? Math.PI : 0));
        low = Math.min(low, yaw); high = Math.max(high, yaw);
      } });
      expect((high - low) / (80 * DEG), `${view} ${period}`).toBeLessThan(0.4);
    }
  });
  it('follows a real change of direction within a few seconds, never jerking', () => {
    let last = 0, lastSpeed = 0, sharpest = 0, end = 0;
    ski({ fps: 60, time: 12, swing: 0, along: (t) => (t < 3 ? 0 : t < 4 ? (t - 3) * 90 * DEG : 90 * DEG), each: (t, rig) => {
      const yaw = lookYaw(rig.camera), speed = (yaw - last) * 60;
      if (t > 0.1) sharpest = Math.max(sharpest, Math.abs(speed - lastSpeed) * 60);
      last = yaw; lastSpeed = speed;
      if (Math.abs(t - 6.5) < 0.001) end = yaw;
    } });
    expect(end).toBeGreaterThan(70 * DEG);
    expect(last).toBeGreaterThan(87 * DEG);
    expect(sharpest).toBeLessThan(200 * DEG); // degrees per second, per second
  });
  it('holds still when stopping, turning on the spot or sliding slowly', () => {
    const rig = rigFor(hill, 'behind'), s = createSkierState(hill.shape, 0, 0, 10), at = new THREE.Vector3();
    put(hill, s, 0, 0, 0, -10);
    rig.update(at.set(s.x, s.y, s.z), s, 0);
    for (let f = 0; f < 240; f++) {
      put(hill, s, 0, 0, Math.sin(f) * 0.4, Math.cos(f) * 0.4);
      s.heading = f * 0.05;
      rig.update(at.set(s.x, s.y, s.z), s, 1 / 60);
    }
    expect(Math.abs(lookYaw(rig.camera))).toBeLessThan(1 * DEG);
  });
  it('eases round to face the way the gondola goes, without spinning', () => {
    const rig = rigFor(hill, 'behind'), s = createSkierState(hill.shape, 0, 0, 0), at = new THREE.Vector3();
    let last = 0, fastest = 0;
    for (let f = 0; f < 600; f++) {
      // Hanging from the cabin: moved along uphill with no speed of its own.
      s.vx = s.vy = s.vz = s.speed = 0;
      s.x = f * 0.03; s.z = f * 0.1; s.y = s.z * 0.35 + 8; s.heading = 2.85;
      rig.update(at.set(s.x, s.y, s.z), s, f ? 1 / 60 : 0);
      const yaw = lookYaw(rig.camera);
      if (f > 1) fastest = Math.max(fastest, Math.abs(wrap(yaw - last)) * 60);
      last = yaw;
    }
    expect(Math.abs(wrap(last - 2.85))).toBeLessThan(3 * DEG);
    expect(fastest).toBeLessThan(150 * DEG);
  });
  it('takes the same path at 30, 60 and 120 frames per second', () => {
    for (const view of VIEWS) {
      /** @type {Record<number, THREE.Vector3[]>} */
      const paths = {};
      /** @type {Record<number, number[]>} */
      const yaws = {};
      for (const fps of [30, 60, 120]) {
        paths[fps] = []; yaws[fps] = [];
        ski({ fps, time: 9, view, along: (t) => t * 6 * DEG, each: (t, rig) => {
          if (Math.abs(t * 2 - Math.round(t * 2)) > 1e-6) return;
          paths[fps].push(rig.camera.position.clone()); yaws[fps].push(lookYaw(rig.camera));
        } });
      }
      for (const fps of [30, 60]) paths[fps].forEach((p, i) => {
        expect(p.distanceTo(paths[120][i]), `${view} ${fps} fps at ${i / 2} s`).toBeLessThan(0.25);
        expect(Math.abs(wrap(yaws[fps][i] - yaws[120][i]))).toBeLessThan(0.4 * DEG);
      });
    }
  });
});

describe('where the skier is on screen', () => {
  it('60 to 70% down from behind, near the top from in front, a little left of the middle sideways', () => {
    for (const view of VIEWS) for (const layout of LAYOUTS) {
      const rig = rigFor(hill, view, layout), s = createSkierState(hill.shape, 0, 0, 12), at = new THREE.Vector3();
      for (let f = 0; f < 240; f++) {
        put(hill, s, 0, -f * 0.2, 0, -12);
        rig.update(at.set(s.x, s.y, s.z), s, f ? 1 / 60 : 0);
      }
      const p = drawn(rig.camera, s.x, s.y + 0.8, s.z);
      expect(p.y).toBeGreaterThan(view === 'behind' ? 0.6 : 0.15);
      expect(p.y).toBeLessThan(view === 'behind' ? 0.7 : 0.4);
      expect(Math.abs(p.x - (layout[0] === 'inner-sideways' ? (view === 'behind' ? tuning.camBehind : tuning.camFront).skierAcross : 0.5))).toBeLessThan(0.03);
      // The way ahead has most of the picture: up it from behind, down it from in front.
      const ahead = drawn(rig.camera, 0, hill.shape.heightAt(0, s.z - 12), s.z - 12);
      if (view === 'behind') expect(ahead.y).toBeLessThan(p.y - 0.12); else expect(ahead.y).toBeGreaterThan(p.y + 0.12);
    }
  });
});

describe('a big jump', () => {
  it('keeps the skier and the landing on screen in both views and every layout', () => {
    for (const view of VIEWS) for (const layout of LAYOUTS) {
      const rig = rigFor(hill, view, layout), s = createSkierState(hill.shape, 0, 0, 20), at = new THREE.Vector3();
      const dt = 1 / 60;
      for (let f = 0; f < 90; f++) { put(hill, s, 0, 30 - f * 20 * dt, 0, -20); rig.update(at.set(s.x, s.y, s.z), s, f ? dt : 0); }
      s.airborne = true; s.vy = 7;
      // Fly it: where it will land.
      const path = /** @type {number[][]} */ ([]);
      for (let y = s.y, z = s.z, vy = s.vy; path.length === 0 || y > hill.shape.heightAt(0, z); ) { path.push([y, z, vy]); vy -= tuning.sim.gravity * dt; y += vy * dt; z += s.vz * dt; }
      const [ly, lz] = path[path.length - 1];
      expect(path.length * dt).toBeGreaterThan(2.2); // really big
      path.forEach(([y, z, vy], i) => {
        s.y = y; s.z = z; s.vy = vy;
        rig.update(at.set(0, y, z), s, dt);
        const me = drawn(rig.camera, 0, y + 0.8, z), end = drawn(rig.camera, 0, ly, lz), where = `${view} ${layout[0]} ${(i * dt).toFixed(2)} s`;
        for (const v of [me.x, me.y]) { expect(v, where).toBeGreaterThan(0.03); expect(v, where).toBeLessThan(0.97); }
        if (i * dt > 0.8) for (const v of [end.x, end.y]) { expect(v, `landing ${where}`).toBeGreaterThan(0.02); expect(v, `landing ${where}`).toBeLessThan(0.98); }
      });
    }
  });
});

describe('folding, unfolding and rotating mid-run', () => {
  it('glides to the new framing with no jump and no reset', () => {
    for (const view of VIEWS) {
      const rig = rigFor(hill, view), s = createSkierState(hill.shape, 0, 0, 14), at = new THREE.Vector3();
      let last = 0, lastFar = 0, z = 0;
      for (let f = 0; f < 480; f++) {
        if (f === 200) rig.resize(382, 678, 'outer-upright');
        if (f === 340) rig.resize(867, 669, 'inner-sideways');
        z -= 14 / 60;
        put(hill, s, 0, z, 0, -14);
        rig.update(at.set(s.x, s.y, s.z), s, f ? 1 / 60 : 0);
        const p = drawn(rig.camera, s.x, s.y + 0.8, s.z), far = rig.camera.position.distanceTo(at);
        if (f > 60) {
          expect(Math.abs(p.y - last), `${view} frame ${f}`).toBeLessThan(0.012);
          expect(Math.abs(far - lastFar), `${view} frame ${f}`).toBeLessThan(1);
        }
        last = p.y; lastFar = far;
      }
      expect(rig.camera.aspect).toBeCloseTo(867 / 669);
    }
  });
});

describe('the hill never gets in the way', () => {
  it('sees the skier over lumpy, steep and cliffy ground, and never pops', () => {
    const steep = world((x, z) => z * 0.5 + 3 * Math.sin(x * 0.11) * Math.cos(z * 0.09) + (z < -150 ? -18 * Math.min(1, (-150 - z) / 6) : 0) + 12 * Math.exp(-((x - 14) ** 2 + (z + 60) ** 2) / 90));
    for (const view of VIEWS) {
      const rig = rigFor(steep, view), s = createSkierState(steep.shape, 0, 0, 14), at = new THREE.Vector3(), eye = new THREE.Vector3(), before = new THREE.Vector3(), move = new THREE.Vector3(), lastMove = new THREE.Vector3();
      let hidden = 0, jolt = 0;
      for (let f = 0; f < 1000; f++) {
        put(steep, s, 5 * Math.sin(f / 70), -f * 0.23, 3 * Math.cos(f / 70), -14);
        rig.update(at.set(s.x, s.y, s.z), s, f ? 1 / 60 : 0);
        const c = rig.camera.position;
        expect(c.y).toBeGreaterThan(steep.shape.heightAt(c.x, c.z) + 0.5);
        let blocked = false;
        for (let k = 0.1; k < 1; k += 0.05) { eye.lerpVectors(at, c, k); eye.y += 1.2 * (1 - k); if (eye.y < steep.shape.heightAt(eye.x, eye.z)) blocked = true; }
        if (blocked) hidden++;
        move.subVectors(c, before);
        if (f > 5) jolt = Math.max(jolt, move.distanceTo(lastMove));
        lastMove.copy(move); before.copy(c);
      }
      expect(hidden, view).toBeLessThan(15); // a quarter of a second at most, in the whole run
      expect(jolt, view).toBeLessThan(0.16); // metres per frame, from one frame to the next
    }
  });
});

describe('the two camera sliders', () => {
  it.each(VIEWS)('from %s: Camera height moves it away, Camera turn speed makes it follow sooner', (view) => {
    /** @param {'cameraHeight' | 'cameraTurnSpeed'} knob @param {number} v */
    const after = (knob, v) => {
      const own = structuredClone(tuning), rig = (own.knobs[knob] = v, createCameraRig(hill, own, { view, zoom: 'far' }));
      rig.resize(669, 869, 'inner-upright');
      const s = createSkierState(hill.shape, 0, 0, 14), at = new THREE.Vector3();
      let x = 0, z = 0;
      put(hill, s, 0, 0, 0, -14);
      rig.update(at.set(s.x, s.y, s.z), s, 0);
      const from = lookYaw(rig.camera);
      // Off across the hill for good, not just a turn.
      for (let f = 0; f < 180; f++) {
        x += 14 * Math.sin(1) / 60; z -= 14 * Math.cos(1) / 60;
        put(hill, s, x, z, 14 * Math.sin(1), -14 * Math.cos(1));
        s.heading = 1;
        rig.update(at.set(s.x, s.y, s.z), s, 1 / 60);
      }
      return { turned: Math.abs(wrap(lookYaw(rig.camera) - from)), away: rig.camera.position.distanceTo(at) };
    };
    expect(after('cameraHeight', 1.5).away).toBeGreaterThan(after('cameraHeight', 0.5).away * 1.5);
    expect(after('cameraTurnSpeed', 1.5).turned).toBeGreaterThan(after('cameraTurnSpeed', 0.5).turned * 1.2);
  });
});
