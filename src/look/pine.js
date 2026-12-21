// GMA-style pines for the matched look: a thin, dark reddish trunk that is
// bare near the ground, with tiers of long, flat branch blades that droop
// away from it. Each blade is folded down its middle and bent at a knee,
// so its two halves catch the low sun differently (flat shading). The model
// is 1 m tall; each copy is scaled to its tree's height. Two simpler versions
// (fewer, wider, flat blades) stand in for it further away.
import * as THREE from 'three';

/**
 * @typedef {object} PineSettings
 * @property {number} trunkColor @property {number} needleLight @property {number} needleDark
 * @property {number} tiers branch tiers up the trunk
 * @property {number} blades blades per tier
 * @property {number} bareTrunk share of the height with no branches
 * @property {number} crown longest blade, as a share of the height
 * @property {number} topBlade the top blade's length as a share of the longest
 * @property {number} droopDeg how far blades point down from level, degrees
 * @property {number} tipDroopDeg extra droop past the blade's knee, degrees
 * @property {number} bladeWidth blade width as a share of its length
 * @property {number} fold how much the blade's edges fold down (share of its width)
 * @property {number} trunkWidth trunk radius at the ground, share of the height
 * @property {number} jitter randomness in blade angles and lengths (0..1)
 * @property {number} forestCore width of the shadow-only core, share of the crown
 */

/** A repeatable random number generator. @param {number} seed */
function random(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/** The settings that shape the pine model, in a fixed order (to spot changes). */
export const PINE_KEYS = /** @type {(keyof PineSettings)[]} */ ([
  'trunkColor', 'needleLight', 'needleDark', 'tiers', 'blades', 'bareTrunk', 'crown', 'topBlade',
  'droopDeg', 'tipDroopDeg', 'bladeWidth', 'fold', 'trunkWidth', 'jitter', 'forestCore',
]);

/**
 * Adds one folded, bent blade from `b` pointing out at angle `a` (radians).
 * @param {number[]} pos @param {number[]} col
 * @param {THREE.Vector3} b base on the trunk
 * @param {number} a direction around the trunk
 * @param {number} len @param {number} droop @param {number} tipDroop radians
 * @param {number} width @param {number} fold @param {THREE.Color} c
 */
function blade(pos, col, b, a, len, droop, tipDroop, width, fold, c) {
  const ux = Math.cos(a), uz = Math.sin(a); // outward
  const sx = -uz, sz = ux; // sideways
  const d1x = ux * Math.cos(droop), d1y = -Math.sin(droop), d1z = uz * Math.cos(droop);
  const d2 = droop + tipDroop;
  const d2x = ux * Math.cos(d2), d2y = -Math.sin(d2), d2z = uz * Math.cos(d2);
  const h = len / 2;
  const k = [b.x + d1x * h, b.y + d1y * h, b.z + d1z * h]; // the knee
  const t = [k[0] + d2x * h, k[1] + d2y * h, k[2] + d2z * h]; // the tip
  const down = fold * width;
  /** @param {number[]} o @param {number[]} d @param {number} along @param {number} side */
  const edge = (o, d, along, side) => [o[0] + d[0] * along + sx * side, o[1] + d[1] * along - down, o[2] + d[2] * along + sz * side];
  const B = [b.x, b.y, b.z];
  const d1 = [d1x, d1y, d1z], d2v = [d2x, d2y, d2z];
  // A wedge: narrow at the trunk, widest at a blunt, slightly pointed tip.
  const w1 = width * 0.33, w2 = width / 2;
  const l1 = edge(B, d1, h, w1), r1 = edge(B, d1, h, -w1);
  const l2 = edge(k, d2v, h * 0.9, w2), r2 = edge(k, d2v, h * 0.62, -w2);
  const tris = [B, l1, k, B, k, r1, l1, l2, t, l1, t, k, k, t, r2, k, r2, r1];
  for (const v of tris) {
    pos.push(v[0], v[1], v[2]);
    col.push(c.r, c.g, c.b);
  }
}

/**
 * How each level of detail simplifies the model: share of the tiers and
 * blades kept, how much wider the blades get to fill the gaps, triangles per
 * blade, and sides of the trunk. 0 = full (406 triangles), 1 = a few trees
 * away (about 76), 2 = far forest (about 30).
 */
const DETAIL = [
  { tiers: 1, blades: 1, wide: 1, tris: 6, sides: 5 },
  { tiers: 0.64, blades: 0.84, wide: 1.6, tris: 2, sides: 3 },
  { tiers: 0.45, blades: 0.84, wide: 2.6, tris: 1, sides: 3 },
];

/**
 * A simpler blade for trees further away: a flat wedge of one or two triangles.
 * @param {number[]} pos @param {number[]} col @param {THREE.Vector3} b base on the trunk
 * @param {number} a direction @param {number} len @param {number} droop radians
 * @param {number} width @param {number} fold @param {THREE.Color} c @param {number} tris 1 or 2
 */
function flatBlade(pos, col, b, a, len, droop, width, fold, c, tris) {
  const ux = Math.cos(a), uz = Math.sin(a), out = Math.cos(droop) * len, down = Math.sin(droop) * len;
  const w = width / 2, drop = tris > 1 ? fold * width : 0;
  const tip = [b.x + ux * out, b.y - down, b.z + uz * out];
  const l = [b.x + ux * out * 0.9 - uz * w, b.y - down * 0.9 - drop, b.z + uz * out * 0.9 + ux * w];
  const r = [b.x + ux * out * 0.75 + uz * w, b.y - down * 0.75 - drop, b.z + uz * out * 0.75 - ux * w];
  const B = [b.x, b.y, b.z];
  for (const v of tris > 1 ? [B, l, tip, B, tip, r] : [B, l, r]) {
    pos.push(v[0], v[1], v[2]);
    col.push(c.r, c.g, c.b);
  }
}

/**
 * The pine model, 1 m tall, its trunk's foot at the origin.
 * @param {PineSettings} P
 * @param {number} [seed]
 * @param {0 | 1 | 2} [detail] 0 = full, 1 and 2 = simpler, for trees further away
 * @returns {THREE.BufferGeometry}
 */
export function pineGeometry(P, seed = 3, detail = 0) {
  const D = DETAIL[detail];
  const rnd = random(seed);
  /** @type {number[]} */
  const pos = [];
  /** @type {number[]} */
  const col = [];
  const light = new THREE.Color(P.needleLight), dark = new THREE.Color(P.needleDark), c = new THREE.Color();
  const tiers = Math.max(1, Math.round(P.tiers * D.tiers)), per = Math.max(1, Math.round(P.blades * D.blades));
  const j = P.jitter;
  const at = new THREE.Vector3();
  const deg = Math.PI / 180;
  for (let i = 0; i < tiers; i++) {
    const f = tiers === 1 ? 0 : i / (tiers - 1); // 0 = lowest tier, 1 = top
    const y = P.bareTrunk + (0.97 - P.bareTrunk) * f;
    const len = P.crown * (1 + (P.topBlade - 1) * f);
    const turn = i * 2.39996; // golden angle: tiers don't line up
    for (let n = 0; n < per; n++) {
      const a = turn + (n / per) * Math.PI * 2 + (rnd() - 0.5) * j * (Math.PI * 2) / per;
      const l = len * (1 + (rnd() - 0.5) * j);
      const droop = (P.droopDeg + (rnd() - 0.5) * j * 30) * deg;
      c.copy(dark).lerp(light, rnd());
      at.set(0, y + (rnd() - 0.5) * j * 0.04, 0);
      if (detail === 0) blade(pos, col, at, a, l, droop, P.tipDroopDeg * deg, l * P.bladeWidth, P.fold, c);
      else flatBlade(pos, col, at, a, l, droop + (P.tipDroopDeg / 2) * deg, l * P.bladeWidth * D.wide, P.fold, c, D.tris);
    }
  }
  // The trunk: a thin taper from the snow to the top.
  const trunk = new THREE.CylinderGeometry(P.trunkWidth * 0.25, P.trunkWidth, 1, D.sides, 1, true).toNonIndexed();
  trunk.translate(0, 0.5, 0);
  const tp = trunk.getAttribute('position');
  c.set(P.trunkColor);
  for (let i = 0; i < tp.count; i++) {
    pos.push(tp.getX(i), tp.getY(i), tp.getZ(i));
    col.push(c.r, c.g, c.b);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals(); // non-indexed: one flat normal per triangle
  geo.computeBoundingSphere();
  return geo;
}

/**
 * A plain cone filling a pine's crown, for trees that only need to cast a
 * solid shadow (dense forest just off screen).
 * @param {PineSettings} P
 */
export function pineCoreGeometry(P) {
  const h = 1 - P.bareTrunk;
  const geo = new THREE.ConeGeometry(Math.max(0.001, P.crown * P.forestCore), h, 6, 1);
  geo.translate(0, P.bareTrunk + h / 2, 0);
  return geo;
}

/** Blades are thin sheets, so both sides are drawn; flat shading shows their folds. */
export function pineMaterial() {
  return new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
}
