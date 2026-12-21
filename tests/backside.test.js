// Milestone 12: the back side. Magic carpets, the Peruvian Tunnel (riding
// it, its darkness, the cuts at its portals) and the real lift data.
import { describe, it, expect } from 'vitest';
// @ts-ignore Node's types aren't installed; vitest runs in Node so this works.
import { readFileSync } from 'node:fs';
import { createHeightfield } from '../src/world/snowbird/heightfield.js';
import { buildLiftLine, cablePoint, liftAt, liftStyle } from '../src/world/snowbird/lift-line.js';
import { createRiding, rideSpeedOf, tunnelDarkness } from '../src/world/snowbird/riding.js';
import { carvePortalCut } from '../src/world/snowbird/tunnel-cut.js';
import { tuningDefaults } from '../src/config/tuning.js';

const T = () => /** @type {typeof tuningDefaults} */ (JSON.parse(JSON.stringify(tuningDefaults))).snowbird;
const opts = { towerSpacing: 60, towerHeight: 12, stationHeight: 6, clearance: 8, exitDistance: 20, carpetExit: 6 };

/**
 * A small test heightfield from a height function of (x, z), 8 m cells.
 * @param {(x: number, z: number) => number} f
 */
function field(f) {
  const nx = 61, nz = 61, cell = 8;
  const meta = { cell, nx, nz, xMin: -240, zMin: -240, base: 2000, scale: 0.1, origin: { lat: 0, lon: 0 }, metresPerDegree: { lat: 1, lon: 1 } };
  const data = new Uint16Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) data[j * nx + i] = Math.round(f(meta.xMin + i * cell, meta.zMin + j * cell) / meta.scale);
  return createHeightfield(meta, data, 2000);
}
/** A ridge along x = 0, 60 m high, on a gentle slope rising to the east. */
const ridge = () => field((x) => 100 + x * 0.05 + 60 * Math.exp(-((x / 40) ** 2)));
/** A plane rising to the south (+z). */
const plane = () => field((x, z) => 100 + (z + 240) * 0.2);
/** @param {number} x @param {number} z */
const skier = (x, z) => /** @type {any} */ ({ x, z, airborne: false, rail: -1, fallTimer: 0 });

describe('lift styles', () => {
  it('sorts OpenStreetMap lift types into cables, carpets and the tunnel', () => {
    expect(liftStyle('chair_lift', 'Baldy')).toBe('cable');
    expect(liftStyle('cable_car', 'Aerial Tram')).toBe('cable');
    expect(liftStyle('magic_carpet', 'Thunder Tube')).toBe('carpet');
    expect(liftStyle('magic_carpet', 'Peruvian Tunnel')).toBe('tunnel');
    expect(liftStyle('rope_tow', 'Kids')).toBe('carpet');
  });
});

describe('magic carpets', () => {
  const hf = plane();
  const carpet = buildLiftLine({ name: 'Carpet', kind: 'magic_carpet', pts: [[0, 60], [10, 20], [0, -60]] }, hf, opts);
  it('run uphill along the snow, with no towers, and you stand on the belt', () => {
    expect(carpet.style).toBe('carpet');
    expect(carpet.bottom.z).toBe(-60);
    expect(carpet.top.z).toBe(60);
    expect(carpet.towers.length).toBe(0);
    expect(carpet.hang).toBeLessThan(0);
    for (const c of carpet.cable) expect(Math.abs(c.y - hf.heightAt(c.x, c.z))).toBeLessThan(0.01);
    // It follows the bend in the middle.
    expect(carpet.cable.some((c) => c.x > 9)).toBe(true);
  });
  it('drop you off a few metres past the top', () => {
    expect(carpet.exit.z).toBeGreaterThan(carpet.top.z);
    expect(Math.hypot(carpet.exit.x - carpet.top.x, carpet.exit.z - carpet.top.z)).toBeCloseTo(opts.carpetExit, 3);
  });
  it('ride at carpet speed, standing on the belt', () => {
    const t = T();
    expect(rideSpeedOf(carpet, t)).toBe(t.carpetSpeed);
    const r = createRiding([carpet], t);
    expect(r.check(skier(carpet.bottom.x, carpet.bottom.z), 1 / 120)).toBe(carpet);
    const at = { x: 0, y: 0, z: 0 };
    let steps = 0, arrived = null;
    while (!arrived && steps < 120 * 300) {
      arrived = r.advance(1 / 120, at);
      if (!arrived) expect(at.y).toBeGreaterThan(hf.heightAt(at.x, at.z));
      steps++;
    }
    expect(arrived).toBe(carpet);
    expect(steps / 120).toBeCloseTo(carpet.length / t.carpetSpeed, 0);
    expect(r.darkness).toBe(0);
  });
});

describe('the Peruvian Tunnel', () => {
  const hf = ridge();
  const tunnel = buildLiftLine({ name: 'Peruvian Tunnel', kind: 'magic_carpet', side: 'back', pts: [[-100, 0], [100, 0]] }, hf, opts);
  it('is a straight passage from portal to portal, under the ridge, with no towers', () => {
    expect(tunnel.style).toBe('tunnel');
    expect(tunnel.side).toBe('back');
    expect(tunnel.cable.length).toBe(2);
    expect(tunnel.towers.length).toBe(0);
    // Low end (west) to high end (east).
    expect(tunnel.bottom.x).toBe(-100);
    const mid = cablePoint(tunnel, tunnel.length / 2);
    expect(hf.heightAt(mid.x, mid.z) - mid.y).toBeGreaterThan(40);
  });
  it('goes dark inside and is clear at both ends', () => {
    const t = T();
    expect(tunnelDarkness(tunnel, 0, t)).toBe(0);
    expect(tunnelDarkness(tunnel, t.tunnelCut, t)).toBe(0);
    expect(tunnelDarkness(tunnel, tunnel.length / 2, t)).toBe(1);
    expect(tunnelDarkness(tunnel, tunnel.length, t)).toBe(0);
    const half = tunnelDarkness(tunnel, t.tunnelCut + t.tunnelFade / 2, t);
    expect(half).toBeGreaterThan(0.3);
    expect(half).toBeLessThan(0.7);
  });
  it('rides through to the far side, and a tap skips to the end', () => {
    const t = T();
    const r = createRiding([tunnel], t);
    expect(r.check(skier(tunnel.bottom.x + 3, tunnel.bottom.z), 1 / 120)).toBe(tunnel);
    const at = { x: 0, y: 0, z: 0 };
    for (let i = 0; i < 120 * 10; i++) r.advance(1 / 120, at);
    expect(r.lift).toBe(tunnel);
    expect(r.darkness).toBe(1);
    r.skip();
    expect(r.advance(1 / 120, at)).toBe(tunnel);
    expect(tunnel.exit.x).toBeGreaterThan(tunnel.top.x);
  });
  it('gets a cut into the slope in front of each portal, never raising the ground', () => {
    const before = ridge(), hf2 = ridge();
    const a = { x: -30, z: 0 }, b = { x: 30, z: 0 };
    carvePortalCut(hf2, a, b, { length: 14, halfWidth: 4 });
    const ya = before.heightAt(a.x, a.z), yb = before.heightAt(b.x, b.z);
    // The floor 10 m in follows the line between the ends, well below the slope.
    const floor = ya + ((yb - ya) * 10) / 60;
    expect(hf2.heightAt(a.x + 10, 0)).toBeLessThan(floor + 1.5);
    expect(before.heightAt(a.x + 10, 0)).toBeGreaterThan(floor + 5);
    // Behind the boarding spot and far to the side nothing changes.
    expect(hf2.heightAt(a.x - 20, 0)).toBeCloseTo(before.heightAt(a.x - 20, 0), 3);
    expect(hf2.heightAt(a.x + 10, 60)).toBeCloseTo(before.heightAt(a.x + 10, 60), 3);
    for (let x = -200; x <= 200; x += 7) for (let z = -60; z <= 60; z += 7) {
      expect(hf2.heightAt(x, z)).toBeLessThanOrEqual(before.heightAt(x, z) + 1.5);
    }
  });
});

describe('the real Snowbird lifts', () => {
  const map = JSON.parse(readFileSync(new URL('../data/snowbird/map.json', import.meta.url), 'utf8'));
  const meta = JSON.parse(readFileSync(new URL('../data/snowbird/terrain.json', import.meta.url), 'utf8'));
  const bin = readFileSync(new URL('../data/snowbird/terrain.bin', import.meta.url));
  const hf = createHeightfield(meta, new Uint16Array(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length)), 2400);
  /** @type {import('../src/world/snowbird/lift-line.js').LiftLine[]} */
  const lifts = map.lifts.map((/** @type {any} */ l) => buildLiftLine(l, hf, opts));
  const byName = (/** @type {string} */ n) => /** @type {import('../src/world/snowbird/lift-line.js').LiftLine} */ (lifts.find((l) => l.name === n));

  it('include the back side: Mineral Basin, Baldy and the Peruvian Tunnel', () => {
    expect(lifts.length).toBe(14);
    for (const n of ['Mineral Basin', 'Baldy', 'Peruvian Tunnel']) expect(byName(n).side).toBe('back');
    expect(byName('Peruvian Tunnel').style).toBe('tunnel');
    expect(byName('Thunder Tube').style).toBe('carpet');
    for (const l of lifts) expect(l.length).toBeGreaterThan(10);
  });
  it('board the tunnel on the Peruvian side, a short ski from the top of Peruvian Express', () => {
    const tunnel = byName('Peruvian Tunnel'), peru = byName('Peruvian');
    expect(Math.hypot(tunnel.bottom.x - peru.exit.x, tunnel.bottom.z - peru.exit.z)).toBeLessThan(120);
    // Downhill from where Peruvian drops you, so you can ski to it.
    expect(peru.exit.y).toBeGreaterThan(tunnel.bottom.y);
    // It comes out to the south, in Mineral Basin, above the bottom of Mineral Basin Express.
    expect(tunnel.top.z).toBeGreaterThan(tunnel.bottom.z + 100);
    expect(tunnel.exit.y).toBeGreaterThan(byName('Mineral Basin').bottom.y);
  });
  it('only board the lift whose bottom station you are at, on either side', () => {
    const mb = byName('Mineral Basin'), baldy = byName('Baldy');
    expect(liftAt(lifts, mb.bottom.x + 3, mb.bottom.z, 14)).toBe(mb);
    expect(liftAt(lifts, baldy.bottom.x, baldy.bottom.z + 3, 14)).toBe(baldy);
    expect(liftAt(lifts, mb.top.x, mb.top.z, 14)).toBe(null);
  });
});
