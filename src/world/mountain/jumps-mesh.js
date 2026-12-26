// Draws the jumps. The ground is drawn from points 4 m apart, too coarse for
// a sharp lip, so each jump also gets its own finer mesh on top. All of them
// together are one draw call.
//
// With the clipmap ground (world/clipmap/) that isn't exact enough: the mesh
// below sits up to 4 cm above the snow the skis ride on. So then a second mesh
// is shown instead, fine enough to be within a centimetre of it. Jumps far
// away use a coarser copy, and jumps off the screen are left out.
import * as THREE from 'three';
import { jumpHeight } from './jumps.js';
import { kickerHeight } from '../kickers.js';

/** Metres over which a jump's sides blend into the slope (the same as in world/kickers.js). */
const SIDE_FADE = 1.5;

/**
 * @param {import('./jumps.js').Jump[]} jumps
 * @param {(x: number, z: number) => number} heightAt ground plus jumps
 * @param {(x: number, z: number, out: THREE.Color) => import('./terrain-mesh.js').Surface} snowAt the ground there, which the ramp fades out of
 * @param {THREE.Color} color of the lip
 * @param {THREE.Material} material the snow's (look/snow.js)
 * @returns {THREE.Object3D}
 */
export function jumpMesh(jumps, heightAt, snowAt, color, material) {
  /** @type {number[]} */
  const pos = [], idx = [], col = [], groom = [];
  const c = new THREE.Color();
  for (const j of jumps) {
    const { k } = j;
    const xs = [], ss = [];
    for (let x = -k.halfWidth - 1.5; x <= k.halfWidth + 1.5 + 1e-6; x += 0.75) xs.push(x);
    for (let s = -k.length - 1; s <= k.back + 1 + 1e-6; s += 0.5) ss.push(s);
    if (!ss.includes(0)) { ss.push(0); ss.sort((a, b) => a - b); }
    const base = pos.length / 3, W = xs.length;
    for (const s of ss) {
      for (const a of xs) {
        const x = j.x + j.dx * s - j.dz * a, z = j.z + j.dz * s + j.dx * a;
        const rise = jumpHeight(j, x, z) / k.height;
        // The rim sinks gently under the drawn ground, so no edge shows.
        pos.push(x, heightAt(x, z) - 0.12 + 0.16 * Math.min(1, rise * 12), z);
        const on = snowAt(x, z, c);
        groom.push(rise > 0 ? 0 : on.groom, on.dirX, on.dirZ);
        c.lerp(color, Math.min(1, rise * 1.5));
        col.push(c.r, c.g, c.b);
      }
    }
    for (let r = 0; r + 1 < ss.length; r++) {
      for (let i = 0; i + 1 < W; i++) {
        const a = base + r * W + i, b = a + 1, d = a + W, e = d + 1;
        idx.push(a, b, d, b, e, d);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('groom', new THREE.Float32BufferAttribute(groom, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  const link = material.userData.jumps;
  if (!link?.material) return mesh;
  const both = new THREE.Group();
  both.add(mesh);
  link.mesh = fineJumps(both, mesh, jumps, color, link.material);
  return both;
}

/** Furthest the fine mesh strays from the real jump, metres; and the coarse copy's, and how far away that one is used. */
const FINE = 0.006, COARSE = 0.08, COARSE_FROM = 70;

/**
 * @typedef {object} FineJumps
 * @property {{ x: number, z: number, reach: number }[]} spots where the jumps are
 * @property {(groundAt: (x: number, z: number) => number, slopeAt: (x: number, z: number) => number[], surfaceAt: (x: number, z: number, out: number[]) => void) => void} build
 *   makes the mesh, from the ground without the jumps, its slopes for the light, and its r, g, b, groom, direction x and z
 * @property {(on: boolean) => void} show this one or the usual one
 * @property {(camera: THREE.Camera, frustum: THREE.Frustum) => void} update each drawn frame
 * @property {(x: number, z: number) => number} drawnHeightAt the drawn height, -Infinity where there's no jump (for the checks)
 */

/** One jump at one level of detail. @typedef {{ jump: import('./jumps.js').Jump, xs: number[], ss: number[], lip: number, base: number, index: Uint32Array }} Piece */

/**
 * @param {THREE.Group} group @param {THREE.Mesh} usual @param {import('./jumps.js').Jump[]} jumps
 * @param {THREE.Color} color @param {THREE.Material} material
 * @returns {FineJumps}
 */
function fineJumps(group, usual, jumps, color, material) {
  const geo = new THREE.BufferGeometry(), mesh = new THREE.Mesh(geo, material);
  mesh.name = 'jumps-fine';
  mesh.receiveShadow = true;
  mesh.frustumCulled = false; // done per jump, below
  mesh.visible = false;
  group.add(mesh);
  /** Each jump's fine and coarse pieces. @type {Piece[][]} */ const pieces = [];
  /** @type {Float32Array} */ let pos;
  /** @type {THREE.Sphere[]} */ const spheres = [];
  /** Per jump: 0 = off the screen, 1 = fine, 2 = coarse. */ const shown = new Uint8Array(jumps.length);

  /** @type {FineJumps['build']} */
  function build(groundAt, slopeAt, surfaceAt) {
    /** @type {number[][]} */ const [p, n, col, groom] = [[], [], [], []];
    const s6 = [0, 0, 0, 0, 0, 0];
    for (const j of jumps) {
      pieces.push([FINE, COARSE].map((error) => {
        const { xs, ss, lip } = steps(j.k, error), base = p.length / 3;
        // The lip's row is there twice, once with the ramp's light and once with the back's, so its edge is sharp.
        const rows = [...ss.slice(0, lip + 1), ...ss.slice(lip)];
        rows.forEach((s, r) => {
          for (const a of xs) {
            const x = j.x + j.dx * s - j.dz * a, z = j.z + j.dz * s + j.dx * a, h = kickerHeight(j.k, a, s), rise = h / j.k.height;
            p.push(x, groundAt(x, z) + h, z);
            // Steepness: the ground's (as the clipmap lights it) plus the jump's own, looking away from the lip.
            const e = 0.002, back = r > lip ? 0 : e;
            const ds = (kickerHeight(j.k, a, s + e - back) - kickerHeight(j.k, a, s - back)) / e;
            const da = (kickerHeight(j.k, a + e, s) - kickerHeight(j.k, a - e, s)) / (2 * e);
            const g = slopeAt(x, z), dx = g[0] + j.dx * ds - j.dz * da, dz = g[1] + j.dz * ds + j.dx * da, len = Math.hypot(dx, 1, dz);
            n.push(-dx / len, 1 / len, -dz / len);
            surfaceAt(x, z, s6);
            const own = Math.min(1, rise * 1.5);
            col.push(s6[0] + (color.r - s6[0]) * own, s6[1] + (color.g - s6[1]) * own, s6[2] + (color.b - s6[2]) * own);
            // The groomer's lines fade out up the ramp.
            groom.push(s6[3] * (1 - Math.min(1, rise * 25)), s6[4], s6[5]);
          }
        });
        const W = xs.length, index = [];
        for (let r = 0; r + 1 < rows.length; r++) {
          if (r === lip) continue;
          for (let i = 0; i + 1 < W; i++) {
            const a = base + r * W + i, b = a + 1, d = a + W, e = d + 1;
            index.push(a, b, d, b, e, d);
          }
        }
        return { jump: j, xs, ss, lip, base, index: Uint32Array.from(index) };
      }));
      spheres.push(new THREE.Sphere(new THREE.Vector3(j.x, groundAt(j.x, j.z) + j.k.height / 2, j.z), j.reach + j.k.height + 2));
    }
    pos = Float32Array.from(p);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('groom', new THREE.Float32BufferAttribute(groom, 3));
    const index = new THREE.BufferAttribute(new Uint32Array(pieces.reduce((t, [fine]) => t + fine.index.length, 0)), 1);
    index.setUsage(THREE.DynamicDrawUsage);
    geo.setIndex(index);
    geo.setDrawRange(0, 0);
  }

  return {
    spots: jumps,
    build,
    show(on) { mesh.visible = on; usual.visible = !on; },
    update(camera, frustum) {
      let changed = false;
      spheres.forEach((sphere, i) => {
        const now = !frustum.intersectsSphere(sphere) ? 0 : camera.position.distanceTo(sphere.center) < COARSE_FROM ? 1 : 2;
        if (now !== shown[i]) { shown[i] = now; changed = true; }
      });
      if (!changed) return;
      const index = /** @type {THREE.BufferAttribute} */ (geo.index);
      let n = 0;
      shown.forEach((v, i) => { if (v) { index.array.set(pieces[i][v - 1].index, n); n += pieces[i][v - 1].index.length; } });
      geo.setDrawRange(0, n);
      index.clearUpdateRanges();
      index.addUpdateRange(0, n);
      index.needsUpdate = n > 0;
    },
    drawnHeightAt(x, z) {
      let top = -Infinity;
      pieces.forEach((of, i) => { top = Math.max(top, pieceHeight(of[Math.max(0, shown[i] - 1)], pos, x, z)); });
      return top;
    },
  };
}

/**
 * Where a jump's mesh has its points, across and along: close enough together
 * that straight lines between them stay within `error` of the curves.
 * @param {import('../kickers.js').Kicker} k @param {number} error metres
 */
function steps(k, error) {
  const most = error < 0.05 ? 0.4 : 3;
  /** @param {number[]} out @param {number} from @param {number} to @param {number} bend how much the curve bends, per metre */
  const add = (out, from, to, bend) => {
    const n = Math.ceil((to - from) / Math.min(most, Math.sqrt((8 * error) / Math.max(1e-6, bend))));
    for (let i = out.length ? 1 : 0; i <= n; i++) out.push(from + ((to - from) * i) / n);
  };
  /** @type {number[]} */ const xs = [];
  /** @type {number[]} */ const ss = [];
  const flat = k.halfWidth - SIDE_FADE, side = (6 * k.height) / SIDE_FADE ** 2;
  add(xs, -k.halfWidth, -flat, side); add(xs, -flat, flat, 0); add(xs, flat, k.halfWidth, side);
  add(ss, -k.length, 0, (2 * k.height) / k.length ** 2);
  const lip = ss.length - 1;
  ss[lip] = 0;
  add(ss, 0, k.back, (2 * k.height) / k.back ** 2);
  return { xs, ss, lip };
}

/** The height of a piece's triangles at a spot, or -Infinity off it. @param {Piece} piece @param {Float32Array} pos @param {number} x @param {number} z */
function pieceHeight({ jump: j, xs, ss, lip, base }, pos, x, z) {
  const px = x - j.x, pz = z - j.z, a = -j.dz * px + j.dx * pz, s = j.dx * px + j.dz * pz;
  const W = xs.length;
  if (a < xs[0] || a > xs[W - 1] || s < ss[0] || s > ss[ss.length - 1]) return -Infinity;
  let i = 0, r = 0;
  while (i < W - 2 && xs[i + 1] < a) i++;
  while (r < ss.length - 2 && ss[r + 1] < s) r++;
  const u = (a - xs[i]) / (xs[i + 1] - xs[i]), v = (s - ss[r]) / (ss[r + 1] - ss[r]);
  const y = (/** @type {number} */ di, /** @type {number} */ dr) => pos[(base + (r + (r >= lip ? 1 : 0) + dr) * W + i + di) * 3 + 1];
  return u + v < 1 ? y(0, 0) * (1 - u - v) + y(1, 0) * u + y(0, 1) * v : y(1, 1) * (u + v - 1) + y(1, 0) * (1 - v) + y(0, 1) * (1 - u);
}
