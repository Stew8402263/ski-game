// Bugs found by the review of the new movement, kept from coming back.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { tuningDefaults } from '../src/config/tuning.js';
import { createSkierState } from '../src/motion/state.js';
import { noInput } from '../src/motion/input.js';
import { stepSkier } from '../src/motion/step.js';
import { createPoleCore } from '../src/input/pole-core.js';
import { createSkier } from '../src/skier/skier.js';
import { createFigure } from '../src/look/skier-figure.js';
import { tooHard } from '../src/tricks/landing.js';

const DT = 1 / 120;
const tun = () => /** @type {typeof tuningDefaults} */ (JSON.parse(JSON.stringify(tuningDefaults)));

/** An even slope falling toward −z, with a box on it from 40 to 54 m down. @param {number} deg */
function slope(deg) {
  const g = Math.tan((deg * Math.PI) / 180), l = Math.hypot(1, g);
  return {
    heightAt: (/** @type {number} */ _x, /** @type {number} */ z) => z * g,
    normalAt: (/** @type {number} */ _x, /** @type {number} */ _z, /** @type {any} */ out = {}) => { out.x = 0; out.y = 1 / l; out.z = -g / l; return out; },
    trees: [],
    rails: [/** @type {import('../src/world/park.js').RailFeature} */ ({ kind: 'box', name: 'Box', x: 0, s0: 40, s1: 54, y0: -40 * g + 0.45, y1: -54 * g + 0.45, halfWidth: 0.45 })],
  };
}

describe('a flip held into the landing', () => {
  it('presses for a moment, and the brakes work straight afterwards', () => {
    const t = tun(), land = { ...slope(20), rails: [] }, s = createSkierState(land, 0, 0, 14), core = createPoleCore(t), input = noInput();
    core.setSplit(400);
    /** @param {'down' | 'move' | 'up'} type @param {string} id @param {number} x @param {number} y @param {number} time */
    const touch = (type, id, x, y, time) => core.add(/** @type {any} */ ({ type, id, x, y, time }));
    touch('down', 'L', 200, 250, 0.5); touch('down', 'R', 600, 250, 0.52); touch('up', 'L', 200, 250, 0.62); touch('up', 'R', 600, 250, 0.62);
    touch('down', 'a', 200, 250, 1); touch('down', 'b', 600, 250, 1); touch('move', 'a', 200, 320, 1.05); touch('move', 'b', 600, 320, 1.05);
    touch('up', 'a', 200, 320, 2.2); touch('up', 'b', 600, 320, 2.2);
    touch('down', 'c', 200, 200, 2.6); touch('move', 'c', 200, 330, 2.7);
    let pressed = false;
    for (let i = 0; i < 9 / DT; i++) {
      core.sample(input, i * DT, s);
      stepSkier(s, input, land, t, DT);
      if (s.press > 0) pressed = true;
    }
    expect(pressed).toBe(true);
    expect(s.press).toBe(0);
    expect(s.speed).toBeLessThan(0.1);
  });

  it('ends by itself when nothing else happens', () => {
    const land = { ...slope(14), rails: [] }, t = tun(), s = createSkierState(land, 0, 0, 10);
    s.press = t.rotate.pressTime;
    for (let i = 0; i < (t.rotate.pressTime + 0.1) / DT; i++) stepSkier(s, noInput(), land, t, DT);
    expect(s.press).toBe(0);
  });
});

it('the forgiveness slider at its lowest still lets you ride off a drop', () => {
  const t = tun();
  t.knobs.landingForgiveness = 0.5;
  expect(tooHard(15, t)).toBe(false);
  expect(tooHard(t.land.crashImpact, t)).toBe(true);
});

describe('boxes and rails from the snow', () => {
  /** Rides at the box. @param {number} x @param {number} z @param {number} vx @param {number} vz */
  function ride(x, z, vx, vz) {
    const land = slope(14), t = tun(), s = createSkierState(land, x, z);
    s.vx = vx; s.vz = vz; s.vy = vz * Math.tan((14 * Math.PI) / 180);
    s.heading = Math.atan2(vx, -vz);
    let through = false, crashed = false;
    for (let i = 0; i < 3 / DT; i++) {
      stepSkier(s, noInput(), land, t, DT);
      const d = -s.z;
      if (d > 40.2 && d < 53.8 && Math.abs(s.x) < 0.45 && s.y < d * -Math.tan((14 * Math.PI) / 180) + 0.3) through = true;
      if (s.crashed) crashed = true;
    }
    return { s, through, crashed };
  }
  it.each([['slowly from the left', -3, 4], ['fast from the left', -5, 16], ['fast from the right', 5, -16]])('%s: slides along the side instead of through it', (_n, x, vx) => {
    const { s, through, crashed } = ride(x, -44, vx, -5);
    expect(through).toBe(false);
    expect(crashed).toBe(false);
    expect(Math.sign(s.x)).toBe(Math.sign(x));
    expect(s.speed).toBeGreaterThan(3);
  });
  it('riding into the front end nudges you round it', () => {
    const { s, through, crashed } = ride(0.1, -36, 0, -10);
    expect(through || crashed).toBe(false);
    expect(-s.z).toBeGreaterThan(54);
  });
});

it('being knocked sideways in one step is drawn as a smooth move', () => {
  const t = tun(), land = { ...slope(14), rails: [] };
  const world = { shape: /** @type {any} */ (land), start: { x: 0, z: 0, heading: 0 }, keepInside: () => false };
  const skier = createSkier(new THREE.Scene(), /** @type {any} */ (world), /** @type {any} */ (t), createFigure(t.lookSkier).model);
  skier.teleport(0, -5, 0);
  const input = noInput();
  for (let i = 0; i < 60; i++) skier.step(DT, input);
  skier.render(1, DT);
  const from = skier.mesh.position.x;
  // A post appears right on top of them: the physics puts them outside it at once.
  land.trees = /** @type {any} */ ([{ x: skier.state.x - 0.1, z: skier.state.z, top: skier.state.y + 5, height: 5, radius: 1, trunk: 1 }]);
  let last = from, most = 0;
  for (let i = 0; i < 120; i++) {
    skier.step(DT, input);
    skier.render(1, DT);
    most = Math.max(most, Math.abs(skier.mesh.position.x - last));
    last = skier.mesh.position.x;
  }
  expect(Math.abs(skier.state.x - from)).toBeGreaterThan(0.5);
  expect(most).toBeLessThan(0.15);
});
