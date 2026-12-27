// Ski tracks: two grooves pressed into the snow behind the skis, lit like the
// snow (the material comes from look/snow.js), widening
// into a smear when skidding and fading away after a while. All tracks are
// one mesh (a ring buffer of quads, reused oldest first), so they cost a
// single draw call. Purely visual, updated on drawn frames.
import * as THREE from 'three';

/** Quads in the ring buffer (two per piece of track, one per ski). */
const QUADS = 4000;

/**
 * @param {THREE.Scene} scene
 * @param {(x: number, z: number) => number} groundAt snow height
 * @param {{ material: THREE.Material, uniforms: { uTime: { value: number }, uFade: { value: number } },
 *   settings: typeof import('../config/tuning.js').tuning.tracks & { width: number, gap: number } }} grooves
 *   from the snow's grooves(): the material gets a normal and a uv across each
 *   groove (0 to 1), and `settings` is tuning.tracks plus the groove size (read live)
 */
export function createTracks(scene, groundAt, grooves) {
  const pos = new Float32Array(QUADS * 4 * 3);
  const info = new Float32Array(QUADS * 4 * 2).fill(-1e6);
  const side = new Float32Array(QUADS * 4);
  const index = new Uint32Array(QUADS * 6);
  for (let q = 0; q < QUADS; q++) {
    // Corners: 0 = old left, 1 = old right, 2 = new left, 3 = new right.
    side.set([-1, 1, -1, 1], q * 4);
    index.set([0, 1, 2, 2, 1, 3].map((v) => v + q * 4), q * 6);
  }
  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(pos, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  const infoAttr = new THREE.BufferAttribute(info, 2);
  infoAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('aInfo', infoAttr);
  geo.setAttribute('aSide', new THREE.BufferAttribute(side, 1));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  const uv = new Float32Array(QUADS * 4 * 2);
  for (let q = 0; q < QUADS; q++) uv.set([0, 0, 1, 0, 0, 0, 1, 0], q * 8);
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const nor = new Float32Array(QUADS * 4 * 3);
  const norAttr = new THREE.BufferAttribute(nor, 3);
  norAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('normal', norAttr);
  const { uniforms, settings } = grooves;
  const mesh = new THREE.Mesh(geo, grooves.material);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.renderOrder = -1; // under the spray and the skier's shadow
  scene.add(mesh);

  let laid = 0; // quads laid so far; quad number n sits at n % QUADS
  let next = 0;
  let time = 0;
  let written = 0; // quads written this frame, starting at frameStart
  let frameStart = 0;
  /** The last piece's end for each ski: left edge x, y, z, right edge x, y, z. */
  const ends = [new Float32Array(6), new Float32Array(6)];
  let hasEnds = false;
  let lastX = 0, lastZ = 0;
  /** The pressed-in tracks, laid along with these (none in the look lab). @type {ReturnType<typeof import('./carve/strips.js').createStrips> | null} */
  let pressed = null;

  /** Stop the current track; the next one starts fresh (after a jump, teleport or Rewind). */
  function lift() {
    hasEnds = false;
    pressed?.lift();
  }

  /** Takes back the newest pieces, down to when `to` had been laid: Rewind went back past them. @param {number} to */
  function takeBack(to) {
    const n = Math.min(laid - to, QUADS);
    if (n <= 0) return;
    for (let i = laid - n; i < laid; i++) info.fill(-1e6, (i % QUADS) * 8, (i % QUADS) * 8 + 8);
    laid -= n;
    frameStart = next = laid % QUADS;
    written = n; // uploads them again, now gone
    hasEnds = false;
  }

  /**
   * Edges of one ski's groove at the skier's position.
   * @param {number} cx @param {number} cz centre between the skis
   * @param {number} px @param {number} pz unit vector to the skier's right
   * @param {number} offset this ski's distance right of centre
   * @param {number} halfWidth
   * @param {Float32Array} out
   */
  function edges(cx, cz, px, pz, offset, halfWidth, out) {
    const h = settings.lift;
    const lx = cx + px * (offset - halfWidth), lz = cz + pz * (offset - halfWidth);
    const rx = cx + px * (offset + halfWidth), rz = cz + pz * (offset + halfWidth);
    out[0] = lx; out[1] = groundAt(lx, lz) + h; out[2] = lz;
    out[3] = rx; out[4] = groundAt(rx, rz) + h; out[5] = rz;
  }

  const fresh = new Float32Array(6);
  /**
   * Adds one quad from the old edges to the new ones.
   * @param {Float32Array} from @param {Float32Array} to @param {number} strength
   */
  function addQuad(from, to, strength) {
    const q = next;
    next = ++laid % QUADS;
    pos.set(from, q * 12);
    pos.set(to, q * 12 + 6);
    // Up from the piece: across (left to right edge) × along (old to new).
    const ax = from[3] - from[0], ay = from[4] - from[1], az = from[5] - from[2];
    const fx = to[0] - from[0], fy = to[1] - from[1], fz = to[2] - from[2];
    let nx = ay * fz - az * fy, ny = az * fx - ax * fz, nz = ax * fy - ay * fx;
    const len = Math.hypot(nx, ny, nz);
    if (len > 1e-9 && ny / len > 0.1) { nx /= len; ny /= len; nz /= len; } else { nx = 0; ny = 1; nz = 0; }
    for (let k = 0; k < 4; k++) nor.set([nx, ny, nz], q * 12 + k * 3);
    for (let k = 0; k < 4; k++) {
      info[(q * 4 + k) * 2] = time;
      info[(q * 4 + k) * 2 + 1] = strength;
    }
    written++;
  }

  /** Uploads only the quads written this frame (one or two ranges if it wrapped). */
  function upload() {
    posAttr.clearUpdateRanges();
    infoAttr.clearUpdateRanges();
    norAttr.clearUpdateRanges();
    const n = Math.min(written, QUADS);
    const first = Math.min(n, QUADS - frameStart);
    posAttr.addUpdateRange(frameStart * 12, first * 12);
    infoAttr.addUpdateRange(frameStart * 8, first * 8);
    norAttr.addUpdateRange(frameStart * 12, first * 12);
    if (n > first) {
      posAttr.addUpdateRange(0, (n - first) * 12);
      infoAttr.addUpdateRange(0, (n - first) * 8);
      norAttr.addUpdateRange(0, (n - first) * 12);
    }
    posAttr.needsUpdate = true;
    infoAttr.needsUpdate = true;
    norAttr.needsUpdate = true;
  }

  /**
   * @param {THREE.Vector3} at skier position (drawn, so it's smooth)
   * @param {import('../skier/physics.js').SkierState} s
   * @param {number} frameTime seconds
   * @param {boolean} active false during Rewind playback or a lift ride
   */
  function update(at, s, frameTime, active) {
    const tr = settings;
    written = 0;
    frameStart = next;
    time += Math.min(frameTime, 0.1);
    uniforms.uTime.value = time;
    uniforms.uFade.value = tr.fadeTime;
    mesh.visible = tr.enabled >= 0.5;
    const back = pressed ? pressed.retrace(s, time, active) : -1;
    if (back >= 0 && pressed?.on) takeBack(back);
    const onSnow = active && tr.enabled >= 0.5 && !s.airborne && s.rail < 0 && !s.crashed;
    if (!onSnow) {
      lift();
    } else {
      const moved = Math.hypot(at.x - lastX, at.z - lastZ);
      if (moved > 3 + tr.segmentLength * 4) hasEnds = false; // a teleport, not a slide
      if (!hasEnds || moved >= tr.segmentLength) {
        const sp = Math.hypot(s.vx, s.vz);
        // Across the way you're going (or the skis, when nearly stopped).
        const fx = sp > 0.3 ? s.vx / sp : Math.sin(s.heading);
        const fz = sp > 0.3 ? s.vz / sp : -Math.cos(s.heading);
        const px = -fz, pz = fx;
        const smear = Math.min(1, Math.max(s.skid * Math.min(1, s.sideSpeed / 3), s.brake));
        const half = (tr.width + smear * tr.skidWidth) / 2;
        const strength = tr.darkness * (1 - smear * (1 - tr.skidDarkness));
        for (let ski = 0; ski < 2; ski++) {
          edges(at.x, at.z, px, pz, (ski ? 0.5 : -0.5) * tr.gap, half, fresh);
          if (hasEnds) addQuad(ends[ski], fresh, strength);
          ends[ski].set(fresh);
        }
        hasEnds = true;
        lastX = at.x;
        lastZ = at.z;
      }
    }
    if (written) upload();
    if (!pressed) return;
    if (onSnow) pressed.lay(at, s, time, groundAt);
    if (active) pressed.note(s, time, laid);
  }

  /** Clear every track (back to the top). */
  function clear() {
    info.fill(-1e6);
    infoAttr.clearUpdateRanges();
    infoAttr.needsUpdate = true;
    lift();
    pressed?.clear();
  }

  return {
    update, clear, mesh,
    /** Stop the current track: the skier is about to be somewhere else (a teleport or Rewind), or fell. */
    lift() { lift(); pressed?.seek(); },
    /** Lays pressed-in tracks (carve/strips.js) along with the ribbon. @param {ReturnType<typeof import('./carve/strips.js').createStrips>} strips */
    press(strips) { pressed = strips; },
    get pieces() { return next; },
    /** The tracks' own clock, seconds. */
    get time() { return time; },
  };
}
