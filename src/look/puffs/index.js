// Puffy spray, like Grand Mountain Adventure's: in a turn the ski edges throw
// up clump after clump of snow on the outside of the track. Each clump is a
// row of lumpy puffs that fly out, swell, slow down in the air, settle and
// thin out, with a small chunk of snow at its tip. Going fast and straight
// there are fine white streaks instead, ending in little puffs. Landings and
// crashes throw a ring of the same puffs.
// In a drift or a hard stop it's a wall of snow, off the whole length of the
// skis; powder throws more, and softer; sliding after a fall raises dust.
//
// math.js has the sums, atlas.js the puffs' shape, shader.js the drawing and
// chunks.js the lumps. Everything is one draw call, the soft shadows on the
// snow included, plus one for the chunks and one for their shadows.
import * as THREE from 'three';
import { createChunks } from './chunks.js';
import { clumpRecipe, createSpacer, dice, flown, presence, straightAmount, swollen } from './math.js';
import { PUFF, SHADOW, STREAK, puffMaterial } from './shader.js';

/** Most puffs and streaks at once. When there are more, the oldest go. */
const MOST = 260;
/** Copies of the square there's room for: them and their shadows. */
const COPIES = MOST * 2;
/** Numbers kept for each: birth place, speed, age, life, size, turn, ball, solid, seed, kind, and the ground's height and slope there. */
const F = 17;
const X = 0, Y = 1, Z = 2, VX = 3, VY = 4, VZ = 5, T = 6, LIFE = 7, SIZE = 8, TURN = 9, BALL = 10, SOLID = 11, WAIT = 12, KIND = 13, GROUND = 14, GX = 15, GZ = 16;
/** The amount of spray follows the turn this quickly (seconds), so it never starts or stops with a jerk. */
const EASE = 0.07;
/** Half the distance between the skis' outer edges, m, and how far behind the skier's middle the snow leaves them. */
const EDGE = 0.32, BEHIND = 0.55;
/** The length of ski that throws snow when it slides sideways, m. */
const SKI = 1.5;

/**
 * The knowledge shared with the plain spray (all in plume.js).
 * @typedef {object} Skis
 * @property {typeof import('../plume.js').sprayAmount} amountOf how hard they throw snow, 0..1
 * @property {typeof import('../plume.js').sprayThrow} throwOf which way it goes, and how heavily
 * @property {typeof import('../plume.js').offSnow} offSnow true when they can't reach it
 */

/**
 * @param {THREE.Scene} scene
 * @param {import('../../config/tuning.js').Tuning} tuning read live
 * @param {(x: number, z: number) => number} heightAt
 * @param {Skis} skis what the skis do to the snow
 */
export function createPuffs(scene, tuning, heightAt, skis) {
  const P = tuning.puffySpray, data = new Float32Array(MOST * F), order = new Uint16Array(MOST), depth = new Float32Array(MOST);
  const live = new Uint8Array(MOST);
  const geo = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1);
  geo.index = quad.index;
  geo.setAttribute('position', quad.getAttribute('position'));
  const attr = (/** @type {string} */ name, /** @type {number} */ n) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(COPIES * n), n);
    a.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(name, a);
    return a;
  };
  const pos = attr('aPos', 4), look = attr('aLook', 4), dir = attr('aDir', 3);
  geo.instanceCount = 0;
  const mat = puffMaterial(), u = mat.uniforms;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  scene.add(mesh);
  // Which way the camera looked last frame: near enough for drawing the far ones first.
  const eye = new THREE.Vector3(), ahead = new THREE.Vector3(0, 0, -1);
  mesh.onBeforeRender = (_r, _s, camera) => { eye.setFromMatrixPosition(camera.matrixWorld); camera.getWorldDirection(ahead); };
  const chunks = createChunks(scene, heightAt);

  const clumps = createSpacer(1), streaks = createSpacer(1), tail = createSpacer(1);
  let next = 0, clump = 0, streakNo = 0, amount = 0, heavy = 0, fast = 0, started = false;
  /** @type {import('../plume.js').Throw} */ const how = { thrown: 0, heavy: 0, side: 0 };
  /** @type {import('./math.js').Recipe} */ const mix = { puffs: 1, size: 1, out: 1, up: 1, lasts: 1, solid: 1, chunks: 1 };
  /** Along the skis (the way they travel), and out to their right. */
  const ski = new THREE.Vector3(), right = new THREE.Vector3(), middle = new THREE.Vector3(), up = new THREE.Vector3();
  const last = new THREE.Vector3(), along = new THREE.Vector3(), at = new THREE.Vector3();
  /** The scene's own lights, found on the first frame. @type {THREE.Light[]} */ let lights = [];
  const lit = new THREE.Color(), one = new THREE.Color();

  /** Sun direction, and how bright level snow in the sun is now. */
  function readLights() {
    if (!lights.length) scene.traverse((o) => { if (o instanceof THREE.Light) lights.push(o); });
    const up = u.uToSun.value;
    lit.setRGB(0, 0, 0);
    for (const l of lights) {
      if (l instanceof THREE.DirectionalLight) {
        up.subVectors(l.position, l.target.position).normalize();
        lit.add(one.copy(l.color).multiplyScalar(l.intensity * Math.max(0.1, up.y)));
      } else if (!l.visible) continue;
      else if (l instanceof THREE.HemisphereLight) lit.add(one.copy(l.color).multiplyScalar(l.intensity));
      else if (l instanceof THREE.LightProbe) { // the light from straight up
        const c = l.sh.coefficients;
        lit.r += c[0].x * 0.886 + c[1].x * 1.023 - c[6].x * 0.248 - c[8].x * 0.429;
        lit.g += c[0].y * 0.886 + c[1].y * 1.023 - c[6].y * 0.248 - c[8].y * 0.429;
        lit.b += c[0].z * 0.886 + c[1].z * 1.023 - c[6].z * 0.248 - c[8].z * 0.429;
      }
    }
    lit.multiply(u.uSnow.value);
    u.uLevel.value = Math.max(0.01, (0.2126 * lit.r + 0.7152 * lit.g + 0.0722 * lit.b) / Math.PI);
  }

  /**
   * One puff or streak. `age`: how long ago it was born, seconds.
   * @param {number} kind @param {number} x @param {number} y @param {number} z @param {number} vx @param {number} vy @param {number} vz
   * @param {number} size @param {number} life @param {number} solid @param {number} age @param {number} wait seconds before it shows
   * @param {() => number} rand @param {number[]} ground height, and slope along x and z, at (x, z)
   * @param {number} [turn] which way round, radians; for a streak, how wide (×)
   */
  function add(kind, x, y, z, vx, vy, vz, size, life, solid, age, wait, rand, ground, turn = rand() * 6.283) {
    data.set([x, y, z, vx, vy, vz, age, life, size, turn, Math.floor(rand() * 4), solid, wait, kind, ground[0], ground[1], ground[2]], next * F);
    live[next] = 1;
    next = (next + 1) % MOST;
  }
  const ground = [0, 0, 0];
  /** @param {number} x @param {number} z */
  function feel(x, z) {
    ground[0] = heightAt(x, z);
    ground[1] = (heightAt(x + 0.8, z) - ground[0]) / 0.8;
    ground[2] = (heightAt(x, z + 0.8) - ground[0]) / 0.8;
    return ground;
  }

  /** A clump thrown off the skis' edge at `at`. @param {number} side 1 = the skier's right @param {number} speed the skier's @param {number} age */
  function throwClump(side, speed, age) {
    const rand = dice(clump), a = Math.sqrt(amount), rx = right.x * side, rz = right.z * side;
    // A carving ski throws from its tail; a sliding one from all along its edge.
    const back = BEHIND * (1 - heavy) + (rand() - 0.5) * SKI * heavy;
    const x = at.x + rx * EDGE - ski.x * back, z = at.z + rz * EDGE - ski.z * back, g = feel(x, z);
    const n = Math.max(2, Math.round(P.perClump * mix.puffs * (0.45 + 0.55 * amount) + rand() - 0.5));
    const reach = P.out * mix.out * a * (0.8 + 0.4 * rand()), keep = speed * (P.carry + (P.wallCarry - P.carry) * heavy);
    for (let k = 0; k < n; k++) {
      // Spread along the throw: the big round ones stay by the track, the tip is small and thin.
      const far = n > 1 ? k / (n - 1) : 0, out = reach * (0.08 + 0.92 * far) * (0.9 + 0.2 * rand());
      const slip = keep + (rand() - 0.5) * (1.1 + 1.5 * heavy);
      add(PUFF, x, g[0] + 0.1, z, rx * out + along.x * slip, P.up * mix.up * a * (0.45 + 0.75 * rand()) * (1 - 0.35 * far), rz * out + along.z * slip,
        P.size * mix.size * (0.5 + 0.5 * a) * (1 - P.taper * far) * (0.8 + 0.4 * rand()), P.lifetime * mix.lasts * (0.85 + 0.3 * rand()) * (1 - 0.2 * far),
        P.opacity * mix.solid * (1 - 0.3 * far), age, 0, rand, g);
    }
    if (rand() < P.chunks * mix.chunks) {
      // Just past the tip of the clump.
      const out = reach * (0.85 + 0.35 * rand());
      chunks.add(x, g[0] + 0.15, z, rx * out + along.x * keep, 1.6 + 1.4 * rand(), rz * out + along.z * keep,
        P.chunkSize * (0.55 + 0.9 * rand()), P.chunkStay * (0.8 + 0.4 * rand()), age, clump);
    }
  }

  /** @param {THREE.Vector3} skierAt what leaves the snow behind @param {THREE.Vector3} feet @param {any} s @param {number} dt */
  function emit(skierAt, feet, s, dt) {
    along.subVectors(skierAt, last);
    const moved = along.length(), ease = 1 - Math.exp(-dt / EASE);
    // Only while really skiing forwards: not while Rewind pulls the skier back.
    const flat = Math.hypot(s.vx, s.vz), back = along.x * s.vx + along.z * s.vz <= 0;
    if (moved < 1e-4 || dt <= 0 || flat < 0.3) { amount -= amount * ease; return; }
    if (back || moved / dt > 3 * s.speed + 6) { amount = fast = heavy = 0; return; }
    along.divideScalar(moved);
    // In the air, on rails and tumbling after a crash it stops at once.
    if (skis.offSnow(s, feet, heightAt, tuning.fall.headHeight)) { amount = fast = heavy = 0; return; }
    const S = tuning.lookSpray, fallen = (s.fallTimer ?? 0) > 0;
    skis.throwOf(s, S, how);
    const want = skis.amountOf(s, S) * how.thrown;
    amount += (want - amount) * ease;
    heavy += ((fallen ? 0 : how.heavy) - heavy) * ease;
    fast += (straightAmount(s, want, P) - fast) * ease;
    clumpRecipe(heavy, s.powder ?? 0, fallen, P, mix);
    const h = s.heading ?? 0;
    ski.set(Math.sin(h), 0, -Math.cos(h));
    right.set(-ski.z, 0, ski.x);
    if (ski.dot(along) < 0) ski.negate(); // riding switch: the tails lead
    clumps.spacing = Math.max(0.1, P.spacing / (1 + P.wallClose * heavy));
    clumps.step(moved, (f) => {
      clump++;
      if (amount < P.least) return;
      at.lerpVectors(last, skierAt, f);
      throwClump(how.side || (clump & 1 ? 1 : -1), s.speed, (1 - f) * dt);
    });
    streaks.spacing = 0.1;
    streaks.step(moved, (f) => {
      if (fast * P.streaks < 0.03) return;
      const rand = dice(next * 31 + clump), off = (rand() < 0.5 ? -1 : 1) * (0.1 + 0.34 * rand());
      // One in three is a wide, soft one under the fine ones.
      const wide = streakNo++ % 3 === 0;
      at.lerpVectors(last, skierAt, f);
      const x = at.x - along.z * off - along.x * (BEHIND + P.streakLength * 0.4), z = at.z + along.x * off - along.z * (BEHIND + P.streakLength * 0.4);
      add(STREAK, x, heightAt(x, z) + 0.1 + 0.16 * rand(), z, along.x, along.y, along.z, P.streakLength * (0.6 + 0.8 * rand()), 0.3 + 0.12 * rand(), fast * P.streaks * (wide ? 0.4 : 1), (1 - f) * dt, 0, rand, [0, 0, 0], wide ? 5 : 0.6 + 0.8 * rand());
    });
    tail.spacing = 0.34;
    tail.step(moved, (f) => {
      if (fast * P.tailPuffs < 0.05) return;
      const rand = dice(next * 17 + clump), off = (rand() - 0.5) * 0.9;
      at.lerpVectors(last, skierAt, f);
      const x = at.x - along.z * off - along.x * BEHIND, z = at.z + along.x * off - along.z * BEHIND, g = feel(x, z);
      add(PUFF, x, g[0] + 0.1, z, -along.z * off * 0.8, 0.7 + 0.8 * rand(), along.x * off * 0.8, P.size * P.tailPuffs * (0.6 + 0.6 * rand()), 0.62 + 0.2 * rand(),
        P.opacity * fast, (1 - f) * dt, 0.2, rand, g);
      if (rand() < P.chunks * 0.12) chunks.add(x, g[0] + 0.1, z, -along.z * off * 5, 1.2 + rand(), along.x * off * 5, P.chunkSize * (0.5 + 0.7 * rand()), P.chunkStay, 0, next);
    });
  }

  /** Moves everything on and puts it in the draw call, the furthest first. @param {number} dt */
  function place(dt) {
    let n = 0;
    for (let i = 0; i < MOST; i++) {
      if (!live[i]) continue;
      const d = i * F;
      data[d + T] += dt;
      if (data[d + T] >= data[d + LIFE]) { live[i] = 0; continue; }
      order[n++] = i;
      depth[i] = (data[d + X] - eye.x) * ahead.x + (data[d + Y] - eye.y) * ahead.y + (data[d + Z] - eye.z) * ahead.z;
      if (data[d + KIND] === PUFF) {
        const t = data[d + T];
        depth[i] += flown(data[d + VX], 0, P.drag, t) * ahead.x + flown(data[d + VZ], 0, P.drag, t) * ahead.z;
      }
    }
    order.subarray(0, n).sort((a, b) => depth[b] - depth[a]);
    const sunAt = u.uToSun.value, long = Math.min(4, Math.hypot(sunAt.x, sunAt.z) / Math.max(0.1, sunAt.y)) / (Math.hypot(sunAt.x, sunAt.z) || 1);
    let c = 0;
    // First the shadows, then everything else over them.
    for (const pass of [SHADOW, PUFF]) for (let k = 0; k < n; k++) {
      const d = order[k] * F, t = data[d + T], shown = t - data[d + WAIT], streak = data[d + KIND] === STREAK;
      const solid = data[d + SOLID] * (shown <= 0 ? 0 : presence(shown / (data[d + LIFE] - data[d + WAIT])));
      if (solid < 0.01 || (pass === SHADOW && streak)) continue;
      if (streak) {
        pos.setXYZW(c, data[d + X], data[d + Y], data[d + Z], data[d + SIZE]);
        dir.setXYZ(c, data[d + VX], data[d + VY], data[d + VZ]);
        look.setXYZW(c++, data[d + TURN], 0, solid, STREAK);
        continue;
      }
      const dx = flown(data[d + VX], 0, P.drag, t), dz = flown(data[d + VZ], 0, P.drag, t), across = data[d + SIZE] * swollen(t, P), gx = data[d + GX], gz = data[d + GZ];
      // Settles on the snow, a little sunk into it.
      const snow = data[d + GROUND] + dx * gx + dz * gz;
      const y = Math.max(snow + across * 0.2, data[d + Y] + flown(data[d + VY], tuning.sim.gravity * P.weight, P.drag, t));
      if (pass === PUFF) {
        pos.setXYZW(c, data[d + X] + dx, y, data[d + Z] + dz, across);
        dir.setXYZ(c, snow, gx, gz);
        look.setXYZW(c++, data[d + TURN], data[d + BALL], solid, PUFF);
      } else {
        // Where the sun puts its shadow.
        const sx = -sunAt.x * long * (y - snow), sz = -sunAt.z * long * (y - snow);
        pos.setXYZW(c, data[d + X] + dx + sx, snow + sx * gx + sz * gz, data[d + Z] + dz + sz, across * 1.15);
        dir.setXYZ(c, 0, gx, gz);
        look.setXYZW(c++, 0, 0, solid * P.shadow, SHADOW);
      }
    }
    geo.instanceCount = c;
    for (const a of [pos, look, dir]) { a.clearUpdateRanges(); a.addUpdateRange(0, c * a.itemSize); a.needsUpdate = c > 0; }
    mesh.visible = c > 0;
  }

  function clear() {
    live.fill(0);
    chunks.clear();
    geo.instanceCount = 0;
    mesh.visible = false;
    amount = fast = heavy = 0;
    started = false;
    for (const s of [clumps, streaks, tail]) s.reset();
  }
  clear();

  const puffs = {
    clear,
    /** Drawn or not (the switch). @param {boolean} on */
    show(on) { chunks.mesh.visible = on; if (!on) clear(); },
    /**
     * A ring of puffs thrown out low across the snow. The same as the plain spray's burst (plume.js).
     * @param {number} x @param {number} y @param {number} z @param {number} count @param {number} speed @param {number} scale @param {number} vx @param {number} vz
     */
    burst(x, y, z, count, speed, scale, vx = 0, vz = 0) {
      const n = Math.min(56, Math.round(count * P.burst)), g = feel(x, z).slice();
      for (let k = 0; k < n; k++) {
        const rand = dice(++clump * 5), a = (k + rand()) * 2.39996, cx = Math.cos(a), cz = Math.sin(a), out = speed * (0.35 + 1.1 * rand()), r = 0.2 + 0.4 * rand();
        const px = x + cx * r, pz = z + cz * r;
        const here = [g[0] + cx * r * g[1] + cz * r * g[2], g[1], g[2]];
        add(PUFF, px, Math.max(y, here[0]) + 0.1, pz, cx * out + vx * 0.4, speed * (0.25 + 0.6 * rand()), cz * out + vz * 0.4,
          P.size * scale * (0.6 + 0.7 * rand()), P.lifetime * P.burstLasts * (0.7 + 0.5 * rand()), P.opacity, 0.04, 0, rand, here);
        if (rand() < P.chunks * 0.6) {
          chunks.add(px, y + 0.2, pz, cx * out * 1.3 + vx * 0.4, 1.5 + speed * 0.6 * rand(), cz * out * 1.3 + vz * 0.4, P.chunkSize * (0.6 + 1.1 * rand()), P.chunkStay * (0.8 + 0.5 * rand()), 0, clump);
        }
      }
    },
    /** @param {THREE.Vector3} skierAt @param {any} s the skier's state @param {number} frameTime seconds */
    update(skierAt, s, frameTime) {
      const dt = Math.min(frameTime, 0.1), feet = skierAt;
      // The feet of someone rolling along go round and round: what counts then is the middle of the body.
      if (s.crashed) skierAt = middle.copy(feet).addScaledVector(up.set(s.ux, s.uy, s.uz), tuning.fall.pivot);
      if (!started || last.distanceTo(skierAt) > 5) { // first frame, or a jump cut
        if (started) clear();
        last.copy(skierAt);
        started = true;
      }
      if (tuning.lookSpray.enabled >= 0.5) emit(skierAt, feet, s, dt);
      last.copy(skierAt);
      u.uSkier.value.copy(feet);
      u.uSkier.value.y += 0.6;
      u.uColor.value.set(P.color);
      u.uCreases.value = P.creases;
      u.uWrap.value = P.wrap;
      u.uThrough.value = P.through;
      u.uInShade.value = P.inShade;
      u.uBright.value = P.bright;
      u.uStreakWidth.value = P.streakWidth;
      u.uSnow.value.set(tuning.lookSnow.color);
      u.uTop.value = Math.max(1.05, P.whitest);
      readLights();
      place(dt);
      chunks.update(dt, tuning.sim.gravity, P.chunkColor, P.bright);
    },
  };
  mesh.userData.puffs = { data, live, F, burst: puffs.burst }; // for scripts/graphics/grounding.mjs
  return puffs;
}
