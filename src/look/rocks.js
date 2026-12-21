// Rocks and dead scrub for the matched look. Rocks are faceted, dark stones
// with snow lying on their upward-facing facets; scrub is a clump of thin,
// orange-brown dead twigs poking out of the snow. Both use vertex colours and
// flat shading (one draw call per kind).
import * as THREE from 'three';

/**
 * @typedef {object} RockSettings
 * @property {number} rockColor @property {number} rockSnow snow on the rocks
 * @property {number} snowCap how level a facet must be to hold snow (0 = all, 1 = none)
 * @property {number} rough how lumpy the stones are (0..1)
 * @property {number} twigColor
 * @property {number} twigs twigs per clump
 */

/** The settings that shape rocks and scrub, in a fixed order (to spot changes). */
export const ROCK_KEYS = /** @type {(keyof RockSettings)[]} */ (['rockColor', 'rockSnow', 'snowCap', 'rough', 'twigColor', 'twigs']);

/** A repeatable random number generator. @param {number} seed */
function random(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/**
 * Turns triangle positions into a flat-shaded, vertex-coloured geometry.
 * @param {number[]} pos @param {number[]} col
 */
function finish(pos, col) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * A lumpy, faceted stone about 2 m across, half sunk, with snow on the
 * facets that face up.
 * @param {RockSettings} R
 * @param {number} [seed]
 */
export function rockGeometry(R, seed = 9) {
  const rnd = random(seed);
  const stone = new THREE.IcosahedronGeometry(1, 1);
  const a = stone.getAttribute('position');
  // The same push for every copy of a corner, so the facets stay joined.
  /** @type {Map<string, number>} */
  const push = new Map();
  for (let i = 0; i < a.count; i++) {
    const key = `${a.getX(i).toFixed(3)},${a.getY(i).toFixed(3)},${a.getZ(i).toFixed(3)}`;
    if (!push.has(key)) push.set(key, 1 + (rnd() - 0.5) * R.rough);
    const k = /** @type {number} */ (push.get(key));
    a.setXYZ(i, a.getX(i) * k * 1.1, Math.max(-0.35, a.getY(i) * k * 0.7), a.getZ(i) * k);
  }
  const flat = stone.index ? stone.toNonIndexed() : stone;
  const p = flat.getAttribute('position');
  /** @type {number[]} */
  const pos = [];
  /** @type {number[]} */
  const col = [];
  const rock = new THREE.Color(R.rockColor), snow = new THREE.Color(R.rockSnow), c = new THREE.Color();
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3(), v0 = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    v0.fromBufferAttribute(p, i);
    e1.fromBufferAttribute(p, i + 1).sub(v0);
    e2.fromBufferAttribute(p, i + 2).sub(v0);
    n.crossVectors(e1, e2).normalize();
    if (n.y > R.snowCap) c.copy(snow);
    else c.copy(rock).multiplyScalar(0.8 + rnd() * 0.4);
    for (let k = 0; k < 3; k++) {
      pos.push(p.getX(i + k), p.getY(i + k), p.getZ(i + k));
      col.push(c.r, c.g, c.b);
    }
  }
  return finish(pos, col);
}

/**
 * A clump of dead twigs about 1 m tall: thin crossed strips leaning out
 * from one spot, a few with a side shoot.
 * @param {RockSettings} R
 * @param {number} [seed]
 */
export function twigGeometry(R, seed = 4) {
  const rnd = random(seed);
  /** @type {number[]} */
  const pos = [];
  /** @type {number[]} */
  const col = [];
  const base = new THREE.Color(R.twigColor), c = new THREE.Color();
  /**
   * One twig as two crossed thin strips from `o` along `d` for `len`.
   * @param {THREE.Vector3} o @param {THREE.Vector3} d unit @param {number} len @param {number} w
   */
  const strip = (o, d, len, w) => {
    const t = o.clone().addScaledVector(d, len);
    const side = new THREE.Vector3(-d.z, 0, d.x).normalize();
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    const up = new THREE.Vector3().crossVectors(d, side).normalize();
    c.copy(base).multiplyScalar(0.8 + rnd() * 0.4);
    for (const s of [side, up]) {
      const a = o.clone().addScaledVector(s, w), b = o.clone().addScaledVector(s, -w);
      for (const v of [a, b, t]) {
        pos.push(v.x, v.y, v.z);
        col.push(c.r, c.g, c.b);
      }
    }
    return t;
  };
  const n = Math.max(1, Math.round(R.twigs));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd();
    const lean = 0.35 + rnd() * 0.6;
    const d = new THREE.Vector3(Math.cos(a) * Math.sin(lean), Math.cos(lean), Math.sin(a) * Math.sin(lean));
    const len = 0.6 + rnd() * 0.5;
    const o = new THREE.Vector3((rnd() - 0.5) * 0.2, 0, (rnd() - 0.5) * 0.2);
    strip(o, d, len, 0.025);
    if (rnd() < 0.6) {
      const from = o.clone().addScaledVector(d, len * (0.4 + rnd() * 0.3));
      const a2 = a + (rnd() < 0.5 ? -0.9 : 0.9);
      const d2 = new THREE.Vector3(Math.cos(a2) * 0.8, 0.6, Math.sin(a2) * 0.8).normalize();
      strip(from, d2, len * 0.4, 0.015);
    }
  }
  return finish(pos, col);
}
