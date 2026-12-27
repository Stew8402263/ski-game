// Ski tracks: grooves pressed into the snow behind the skis, lit like the
// snow (the material comes from look/snow.js). Thin lines in a carve, a wide
// scraped smear in a drift, a messy trench after a fall (track-math.js). They
// stay for the whole run: the strips are kept in blocks, each drawn only when
// it's in the picture, and only the very oldest block is used again. Purely
// visual, updated on drawn frames. The pressed-in tracks (carve/) are laid
// along with them; near the skier those show instead.
import * as THREE from 'three';
import { markFor, rough } from './track-math.js';

/** Pieces of strip in a block, and blocks. Together a few kilometres. */
const QUADS = 1200;
const BLOCKS = 10;
/** Width of the sloping sides of a wide mark, metres. A mark wider than two of them has a flat bottom. */
const WALL = 0.13;

/**
 * Strips across a mark: which of its four edge points (0 outer left, 1 and 2
 * the bottom's edges, 3 outer right), where they sit across the groove's
 * picture (0..1), and how far out they are (-1..1, for the soft edges).
 * @type {{ a: number, b: number, ua: number, ub: number, sa: number, sb: number }[]}
 */
const THIN = [{ a: 0, b: 3, ua: 0, ub: 1, sa: -1, sb: 1 }];
const WIDE = [
  { a: 0, b: 1, ua: 0, ub: 0.46, sa: -1, sb: 0 },
  { a: 1, b: 2, ua: 0.46, ub: 0.54, sa: 0, sb: 0 },
  { a: 2, b: 3, ua: 0.54, ub: 1, sa: 0, sb: 1 },
];

/** Everything a strip's corners hold, and how many numbers each. */
const HOLDS = /** @type {const} */ ({ position: 3, normal: 3, aInfo: 2, aSide: 1, uv: 2 });
/** @typedef {keyof typeof HOLDS} Hold */

/**
 * @param {THREE.Scene} scene
 * @param {(x: number, z: number) => number} groundAt snow height
 * @param {{ material: THREE.Material, uniforms: { uTime: { value: number }, uFade: { value: number } },
 *   settings: typeof import('../config/tuning.js').tuning.tracks & { width: number, gap: number } }} grooves
 *   from the snow's grooves(): the material gets a normal and a uv across each
 *   groove (0 to 1), and `settings` is tuning.tracks plus the groove size (read live)
 * @param {typeof import('../config/tuning.js').tuning} [tuning] the game's: marks follow the skiing. Without it (the look lab) they're two even grooves.
 */
export function createTracks(scene, groundAt, grooves, tuning) {
  const index = new Uint32Array(QUADS * 6);
  // Corners: 0 = old left, 1 = old right, 2 = new left, 3 = new right.
  for (let q = 0; q < QUADS; q++) [0, 1, 2, 2, 1, 3].forEach((v, i) => { index[q * 6 + i] = v + q * 4; });
  const indexAttr = new THREE.BufferAttribute(index, 1);
  const blocks = Array.from({ length: BLOCKS }, () => makeBlock(scene, indexAttr, grooves.material));
  let block = blocks[0], at_ = 0;

  let time = 0, pieces = 0, laid = 0;
  /** The pressed-in tracks, laid along with these (none in the look lab). @type {ReturnType<typeof import('./carve/strips.js').createStrips> | null} */
  let pressed = null;
  /** Each ski's last edge points: four of x, y, z. */
  const ends = [new Float32Array(12), new Float32Array(12)], fresh = new Float32Array(12);
  let hasEnds = false, lastX = 0, lastZ = 0, lastDirX = 0, lastDirZ = -1, wasWide = false;
  let stamp = 0, wasDown = false;
  const mark = { width: 0, gap: 0, strength: 1 }, eased = { width: 0, gap: 0, strength: 1 };

  /** Stop the current track; the next one starts fresh (after a jump, teleport or Rewind). */
  function lift() { hasEnds = false; }

  /** Takes back the newest strips, down to when `to` had been laid: Rewind went back past them. @param {number} to */
  function takeBack(to) {
    for (let k = 0; k < BLOCKS && laid > to; k++) {
      const n = Math.min(block.used, laid - to);
      block.shorten(block.used - n);
      laid -= n;
      if (laid <= to) break;
      const before = blocks[(at_ + BLOCKS - 1) % BLOCKS];
      if (!before.used) break;
      at_ = (at_ + BLOCKS - 1) % BLOCKS;
      block = before;
    }
    laid = Math.min(laid, to);
    stamp = 0; // a landing that's been taken back leaves no dent
    lift();
  }

  /**
   * The four edge points of one mark at the skier's position.
   * @param {number} cx @param {number} cz middle between the skis
   * @param {number} px @param {number} pz unit vector to the right of the travel
   * @param {number} offset this mark's distance right of the middle @param {number} width
   */
  function edges(cx, cz, px, pz, offset, width) {
    const half = width / 2, wall = Math.min(WALL, half);
    for (let i = 0; i < 4; i++) {
      const d = offset + (i < 2 ? -1 : 1) * (i === 0 || i === 3 ? half : half - wall);
      const x = cx + px * d, z = cz + pz * d;
      fresh[i * 3] = x; fresh[i * 3 + 1] = groundAt(x, z) + grooves.settings.lift; fresh[i * 3 + 2] = z;
    }
  }

  /**
   * Adds one strip from the old edges to the new ones.
   * @param {Float32Array} from @param {Float32Array} to @param {typeof THIN[0]} s @param {number} strength
   */
  function addStrip(from, to, s, strength) {
    if (block.used >= QUADS) {
      at_ = (at_ + 1) % BLOCKS;
      block = blocks[at_];
      block.empty();
    }
    block.add(from, to, s, time, strength);
    laid++;
  }

  /**
   * One piece of one mark.
   * @param {Float32Array} end where it ended before, moved on to `fresh` @param {boolean} wide @param {number} strength
   */
  function addPiece(end, wide, strength) {
    if (hasEnds) for (const s of wide || wasWide ? WIDE : THIN) addStrip(end, fresh, s, strength);
    end.set(fresh);
  }

  /**
   * @param {THREE.Vector3} at skier position (drawn, so it's smooth)
   * @param {import('../motion/state.js').SkierState} s
   * @param {number} frameTime seconds
   * @param {boolean} active false during Rewind playback or a lift ride
   */
  function update(at, s, frameTime, active) {
    const T = grooves.settings;
    time += Math.min(frameTime, 0.1);
    grooves.uniforms.uTime.value = time;
    grooves.uniforms.uFade.value = T.fadeTime;
    const on = T.enabled >= 0.5;
    const back = pressed ? pressed.retrace(s, time, active) : -1;
    if (back >= 0 && pressed?.on) takeBack(back);
    for (const b of blocks) b.mesh.visible = on && b.used > 0;
    const down = !!tuning && s.crashed && at.y - groundAt(at.x, at.z) < 0.4;
    const onSnow = active && on && !s.airborne && s.rail < 0 && (!s.crashed || down);
    const dent = stamp;
    if (onSnow) lay(at, s, down); else lift();
    if (!pressed) return;
    if (onSnow) pressed.lay(at, s, time, groundAt, dent, down); else pressed.lift();
    if (active) pressed.note(s, time, laid);
  }

  /** Lays the strips up to the skier, on the snow. @param {THREE.Vector3} at @param {import('../motion/state.js').SkierState} s @param {boolean} down fallen */
  function lay(at, s, down) {
    const T = grooves.settings;
    if (down !== wasDown) { lift(); wasDown = down; }

    const moved = Math.hypot(at.x - lastX, at.z - lastZ);
    if (moved > 3 + T.segmentLength * 4) lift(); // a teleport, not a slide
    const sp = Math.hypot(s.vx, s.vz);
    // Across the way you're going (or the skis, when nearly stopped).
    const fx = sp > 0.3 ? s.vx / sp : Math.sin(s.heading), fz = sp > 0.3 ? s.vz / sp : -Math.cos(s.heading);
    // Longer pieces where the track runs straight, so more of the run fits.
    const straight = !!tuning && !wasWide && fx * lastDirX + fz * lastDirZ > 0.9995;
    if (hasEnds && moved < T.segmentLength * (straight ? 2 : 1)) return;

    const px = -fz, pz = fx, strong = T.darkness;
    let wide = false;
    pieces++;
    if (down) {
      // Where the body ploughs through: one rough trench that never runs quite straight.
      const width = T.crashWidth * (1 + 0.35 * rough(pieces, 1));
      edges(at.x, at.z, px, pz, T.crashWidth * 0.3 * rough(pieces, 2), width);
      wide = true;
      addPiece(ends[0], wide, strong * (0.8 + 0.2 * rough(pieces, 3)));
    } else {
      if (tuning) {
        // A smear opens up and closes over about a ski's length.
        markFor(s, T, tuning.brake, stamp, eased);
        const k = hasEnds ? 1 - Math.exp(-moved / 0.7) : 1;
        mark.width += (eased.width - mark.width) * k;
        mark.gap += (eased.gap - mark.gap) * k;
        mark.strength += (eased.strength - mark.strength) * k;
      } else { mark.width = T.width; mark.gap = T.gap; mark.strength = 1; }
      stamp *= Math.exp(-moved / 1.2); // the landing's dent narrows within a few metres
      wide = !!tuning && mark.width > WALL * 2.4;
      const ragged = wide ? 0.12 : 0;
      for (let ski = 0; ski < 2; ski++) {
        edges(at.x, at.z, px, pz, (ski ? 0.5 : -0.5) * mark.gap, mark.width * (1 + ragged * rough(pieces, ski)));
        addPiece(ends[ski], wide, strong * mark.strength);
      }
    }
    hasEnds = true;
    wasWide = wide;
    lastX = at.x; lastZ = at.z; lastDirX = fx; lastDirZ = fz;
  }

  /** Clear every track (back to the top). */
  function clear() {
    for (const b of blocks) b.empty();
    at_ = 0;
    block = blocks[0];
    lift();
    pressed?.clear();
  }

  return {
    update, clear,
    /** Stop the current track: the skier is about to be somewhere else (a teleport or Rewind). */
    lift() { lift(); pressed?.lift(); pressed?.seek(); },
    /** Lays pressed-in tracks (carve/strips.js) along with these. @param {ReturnType<typeof import('./carve/strips.js').createStrips>} strips */
    press(strips) { pressed = strips; },
    /** Presses the start of the next track wider, where a jump came down. @param {number} width metres */
    stamp(width) { stamp = width; },
    /** The block being written. */
    get mesh() { return block.mesh; },
    /** All of them. */
    blocks,
    get pieces() { return pieces; },
    /** The tracks' own clock, seconds. */
    get time() { return time; },
  };
}

/**
 * One block of strips: a mesh of its own, so it's skipped when out of the picture.
 * @param {THREE.Scene} scene @param {THREE.BufferAttribute} indexAttr shared @param {THREE.Material} material
 */
function makeBlock(scene, indexAttr, material) {
  const geo = new THREE.BufferGeometry();
  geo.setIndex(indexAttr);
  const data = /** @type {Record<Hold, Float32Array>} */ ({}), attrs = /** @type {THREE.BufferAttribute[]} */ ([]);
  for (const name of /** @type {Hold[]} */ (Object.keys(HOLDS))) {
    data[name] = new Float32Array(QUADS * 4 * HOLDS[name]);
    const a = new THREE.BufferAttribute(data[name], HOLDS[name]);
    a.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(name, a);
    attrs.push(a);
  }
  const ball = geo.boundingSphere = new THREE.Sphere();
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  mesh.renderOrder = -1; // under the spray and the skier's shadow
  mesh.visible = false;
  scene.add(mesh);
  const low = new THREE.Vector3(Infinity, Infinity, Infinity), high = new THREE.Vector3(-Infinity, -Infinity, -Infinity), p = new THREE.Vector3();
  /** Strips written since the graphics chip last had them. */
  let first = Infinity, last = 0;
  attrs[0].onUpload(() => { first = Infinity; last = 0; });

  const self = {
    mesh, used: 0,
    empty() {
      self.used = 0;
      geo.setDrawRange(0, 0);
      low.setScalar(Infinity); high.setScalar(-Infinity);
      mesh.visible = false;
    },
    /** Takes its newest strips away. @param {number} to how many stay */
    shorten(to) {
      if (to <= 0) return self.empty();
      self.used = to;
      geo.setDrawRange(0, to * 6);
    },
    /** @param {Float32Array} from @param {Float32Array} to @param {typeof THIN[0]} s @param {number} time @param {number} strength */
    add(from, to, s, time, strength) {
      const q = self.used++, { position, normal, aInfo, aSide, uv } = data;
      for (let k = 0; k < 4; k++) {
        const src = k < 2 ? from : to, e = (k & 1 ? s.b : s.a) * 3, v = q * 4 + k;
        position[v * 3] = src[e]; position[v * 3 + 1] = src[e + 1]; position[v * 3 + 2] = src[e + 2];
        aInfo[v * 2] = time; aInfo[v * 2 + 1] = strength;
        aSide[v] = k & 1 ? s.sb : s.sa;
        uv[v * 2] = k & 1 ? s.ub : s.ua; uv[v * 2 + 1] = 0;
        p.set(src[e], src[e + 1], src[e + 2]);
        low.min(p); high.max(p);
      }
      // Up from the whole mark: across (its left to its right edge) × along (old to new).
      const ax = from[9] - from[0], ay = from[10] - from[1], az = from[11] - from[2];
      const fx = to[0] - from[0], fy = to[1] - from[1], fz = to[2] - from[2];
      let nx = ay * fz - az * fy, ny = az * fx - ax * fz, nz = ax * fy - ay * fx;
      const len = Math.hypot(nx, ny, nz);
      if (len > 1e-9 && ny / len > 0.1) { nx /= len; ny /= len; nz /= len; } else { nx = 0; ny = 1; nz = 0; }
      for (let k = 0; k < 4; k++) { const v = (q * 4 + k) * 3; normal[v] = nx; normal[v + 1] = ny; normal[v + 2] = nz; }
      geo.setDrawRange(0, self.used * 6);
      ball.center.addVectors(low, high).multiplyScalar(0.5);
      ball.radius = low.distanceTo(high) / 2 + 0.5;
      mesh.visible = true;
      first = Math.min(first, q); last = Math.max(last, q + 1);
      for (const a of attrs) {
        a.clearUpdateRanges();
        a.addUpdateRange(first * 4 * a.itemSize, (last - first) * 4 * a.itemSize);
        a.needsUpdate = true;
      }
    },
  };
  self.empty();
  return self;
}
