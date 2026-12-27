// The matched look's snow spray: a short comet tail behind the skis. Each
// piece starts as a long, thin, white streak along the skier's path and turns
// into a soft, pinkish puff, so the tail ends in a small cloud. All pieces
// are one draw call. A few faceted snow chunks fly out beside it, land, and
// lie on the snow for a while (one more draw call, plus its shadow).
// Landings and crashes throw a ring of the same puffs and chunks (burst).
// With "Puffy spray" on, puffs/ draws all of it instead.
import * as THREE from 'three';
import { castsShadow } from '../world/look/parts.js';
import { createPuffs } from './puffs/index.js';

const POOL = 400;
const CHUNKS = 48;

const vertexShader = `
  attribute vec3 aPos; attribute vec3 aDir; attribute vec3 aInfo; attribute float aSize; // aInfo: age 0..1 (below 0 = unused), seed, strength; aSize: puff size ×
  uniform float uStreak; uniform float uWidth; uniform float uPuff;
  varying vec2 vAt; varying vec3 vInfo; varying float vPuff;
  void main() {
    vAt = position.xy * 2.0;
    vInfo = aInfo;
    vPuff = smoothstep(0.3, 0.7, aInfo.x);
    vec3 side = normalize(cross(aDir, cameraPosition - aPos));
    float puff = uPuff * aSize * (0.6 + 0.8 * aInfo.y) * (0.6 + 0.5 * aInfo.x);
    vec3 p = aPos + aDir * position.x * mix(uStreak, puff, vPuff) + side * position.y * mix(uWidth, puff, vPuff);
    gl_Position = aInfo.x < 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`;
const fragmentShader = `
  uniform vec3 uStreakColor; uniform vec3 uPuffColor; uniform float uOpacity;
  varying vec2 vAt; varying vec3 vInfo; varying float vPuff;
  void main() {
    // Streak: a few fine lines, fading at both ends.
    float lines = 0.65 + 0.35 * sin(vAt.y * 6.0 + vInfo.y * 50.0);
    float streak = (1.0 - vAt.x * vAt.x) * (1.0 - vAt.y * vAt.y) * lines;
    // Puff: a soft, lumpy disc, lighter on top.
    float d = length(vAt);
    float lump = 0.9 - 0.12 * sin(atan(vAt.y, vAt.x) * 5.0 + vInfo.y * 40.0);
    float puff = 1.0 - smoothstep(lump * 0.35, lump, d);
    vec3 col = mix(uStreakColor, uPuffColor * (0.93 + 0.14 * smoothstep(0.6, -0.6, vAt.y)), vPuff);
    float fade = smoothstep(0.0, 0.12, vInfo.x) * (1.0 - smoothstep(0.75, 1.0, vInfo.x));
    float a = mix(streak, puff * 0.7, vPuff) * fade * uOpacity * vInfo.z;
    if (a < 0.004) discard;
    gl_FragColor = vec4(col, a);
    #include <colorspace_fragment>
  }`;

/**
 * How hard the skis throw snow, 0..1: carving, skidding, braking and sliding after a fall, on snow only.
 * @param {{ airborne: boolean, rail: number, turnRate: number, speed: number, skid: number, brake: number, fallTimer?: number }} s
 * @param {{ carveTurnFull: number, carveSpeedFull: number }} P turn rate and speed for full spray
 */
export function sprayAmount(s, P) {
  if (s.airborne || s.rail >= 0) return 0;
  if ((s.fallTimer ?? 0) > 0) return Math.min(1, s.speed / P.carveSpeedFull); // sliding after a fall
  const pace = Math.min(1, s.speed / P.carveSpeedFull);
  return Math.min(1, pace * (Math.min(1, Math.abs(s.turnRate) / P.carveTurnFull) + s.skid + s.brake));
}

/**
 * @param {THREE.Scene} scene
 * @param {import('../config/tuning.js').Tuning} tuning
 * @param {(x: number, z: number) => number} heightAt
 * @param {import('../core/graphics.js').Graphics | null} [graphics] the switches, read live: "Puffy spray" (the look lab has none)
 */
export function createPlume(scene, tuning, heightAt, graphics = null) {
  const P = tuning.lookSpray;
  let seed = 5;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  const geo = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1);
  geo.index = quad.index;
  geo.setAttribute('position', quad.getAttribute('position'));
  const attr = (/** @type {string} */ name) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(POOL * 3), 3);
    a.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(name, a);
    return a;
  };
  const pos = attr('aPos'), dir = attr('aDir'), info = attr('aInfo');
  const size = new THREE.InstancedBufferAttribute(new Float32Array(POOL).fill(1), 1);
  size.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aSize', size);
  geo.instanceCount = POOL;
  // falls: 1 = thrown up by a burst, so gravity pulls it down and the air slows it.
  const vel = new Float32Array(POOL * 3), life = new Float32Array(POOL), falls = new Uint8Array(POOL);
  for (let i = 0; i < POOL; i++) info.setX(i, -1);
  const mat = new THREE.ShaderMaterial({
    vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: {
      uStreak: { value: 1 }, uWidth: { value: 1 }, uPuff: { value: 1 }, uOpacity: { value: 1 },
      uStreakColor: { value: new THREE.Color() }, uPuffColor: { value: new THREE.Color() },
    },
  });
  const plume = new THREE.Mesh(geo, mat);
  plume.frustumCulled = false;
  plume.renderOrder = 5;
  scene.add(plume);

  const lumpMat = new THREE.MeshLambertMaterial({ flatShading: true, emissive: 0x3a3a4a });
  const lumps = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 0), lumpMat, CHUNKS);
  lumps.frustumCulled = false;
  castsShadow(lumps);
  scene.add(lumps);
  /** The puffy spray, made only for a world with switches. */
  const puffs = graphics ? createPuffs(scene, tuning, heightAt, sprayAmount) : null;
  let puffy = false;
  /** @type {{ p: THREE.Vector3, v: THREE.Vector3, q: THREE.Quaternion, size: number, left: number }[]} */
  const chunks = Array.from({ length: CHUNKS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), size: 1, left: 0 }));

  let next = 0, nextChunk = 0, owed = 0, owedChunks = 0, started = false;
  const last = new THREE.Vector3(), at = new THREE.Vector3(), along = new THREE.Vector3(), side = new THREE.Vector3();
  const m = new THREE.Matrix4(), scale = new THREE.Vector3(), e = new THREE.Euler();

  /** @param {number} strength */
  function emitPiece(strength) {
    const i = next;
    next = (next + 1) % POOL;
    const off = (rand() - 0.5) * P.width;
    const x = at.x + side.x * off, z = at.z + side.z * off;
    pos.setXYZ(i, x, Math.max(at.y, heightAt(x, z)) + 0.12 + 0.15 * rand(), z);
    dir.setXYZ(i, along.x, along.y, along.z);
    info.setXYZ(i, 0, rand(), strength);
    size.setX(i, 1);
    falls[i] = 0;
    life[i] = P.lifetime * (0.8 + 0.4 * rand());
    vel[i * 3] = side.x * off * 0.5;
    vel[i * 3 + 1] = 0.5 + 0.6 * rand();
    vel[i * 3 + 2] = side.z * off * 0.5;
  }

  /**
   * A ring of soft puffs and a few chunks thrown out low across the snow (landings and crashes).
   * @param {number} x @param {number} y @param {number} z where
   * @param {number} count puffs @param {number} speed how fast they spread, m/s
   * @param {number} scale puff size compared to the tail's puffs
   * @param {number} vx @param {number} vz the skier's velocity, carried a little
   */
  function burst(x, y, z, count, speed, scale, vx = 0, vz = 0) {
    for (let k = 0; k < count; k++) {
      const i = next;
      next = (next + 1) % POOL;
      const a = rand() * Math.PI * 2, out = speed * (0.4 + 0.8 * rand()), r = 0.15 + 0.35 * rand();
      pos.setXYZ(i, x + Math.cos(a) * r, y + 0.2 + 0.2 * rand(), z + Math.sin(a) * r);
      vel[i * 3] = Math.cos(a) * out + vx * 0.35;
      vel[i * 3 + 1] = speed * (0.5 + 0.6 * rand());
      vel[i * 3 + 2] = Math.sin(a) * out + vz * 0.35;
      dir.setXYZ(i, Math.cos(a), 0, Math.sin(a));
      // Starts part-way to a puff, so the ring reads as a cloud, not as streaks.
      info.setXYZ(i, 0.45, rand(), 1);
      size.setX(i, scale * (0.6 + 0.6 * rand()));
      falls[i] = 1;
      life[i] = P.lifetime * P.burstLasts * (0.7 + 0.6 * rand());
    }
    for (let k = 0; k < Math.round(count * P.burstChunks); k++) {
      const c = chunks[nextChunk];
      nextChunk = (nextChunk + 1) % CHUNKS;
      const a = rand() * Math.PI * 2, out = speed * (0.5 + 0.7 * rand());
      c.p.set(x, y + 0.2, z);
      c.v.set(Math.cos(a) * out + vx * 0.3, 1.5 + speed * 0.6 * rand(), Math.sin(a) * out + vz * 0.3);
      c.q.setFromEuler(e.set(rand() * 6, rand() * 6, rand() * 6));
      c.size = P.chunkSize * (0.6 + 0.8 * rand());
      c.left = P.chunkStay * (0.7 + 0.6 * rand());
    }
  }

  /** @param {number} speed */
  function emitChunk(speed) {
    const c = chunks[nextChunk];
    nextChunk = (nextChunk + 1) % CHUNKS;
    const out = (rand() < 0.5 ? -1 : 1) * (0.8 + 1.6 * rand());
    c.p.copy(at).addScaledVector(side, Math.sign(out) * 0.3);
    c.p.y += 0.15;
    c.v.copy(along).multiplyScalar(speed * 0.25 * rand()).addScaledVector(side, out);
    c.v.y = Math.max(0, c.v.y) + 1.5 + 1.2 * rand();
    c.q.setFromEuler(e.set(rand() * 6, rand() * 6, rand() * 6));
    c.size = P.chunkSize * (0.6 + 0.8 * rand());
    c.left = P.chunkStay * (0.7 + 0.6 * rand());
  }

  /** Forgets every piece of the plain spray. */
  function clearPlain() {
    for (let i = 0; i < POOL; i++) info.setX(i, -1);
    for (const c of chunks) c.left = 0;
    owed = owedChunks = 0;
    started = false;
  }

  return {
    /** @type {typeof burst} */
    burst(...a) { (puffy && puffs ? puffs.burst : burst)(...a); },
    /**
     * @param {THREE.Vector3} skierAt @param {any} s skier state
     * @param {number} frameTime seconds
     */
    update(skierAt, s, frameTime) {
      if (puffs && puffy !== !!graphics?.puffs) {
        puffy = !puffy;
        plume.visible = lumps.visible = !puffy;
        puffs.show(puffy);
        clearPlain();
      }
      if (puffy && puffs) { puffs.update(skierAt, s, frameTime); return; }
      const dt = Math.min(frameTime, 0.1);
      const u = mat.uniforms;
      u.uStreak.value = P.streakLength; u.uWidth.value = P.streakWidth; u.uPuff.value = P.puffSize;
      u.uOpacity.value = P.opacity;
      u.uStreakColor.value.set(P.streakColor);
      u.uPuffColor.value.set(P.puffColor);
      lumpMat.color.set(tuning.lookSnow.color);
      if (!started || last.distanceTo(skierAt) > 5) last.copy(skierAt); // first frame, or a jump cut
      started = true;
      along.subVectors(skierAt, last);
      if (dt > 0 && along.lengthSq() > 1e-8) {
        along.normalize();
        side.set(-along.z, 0, along.x).normalize();
        const amount = P.enabled < 0.5 ? 0 : sprayAmount(s, P);
        owed += amount * P.rate * dt;
        owedChunks += amount * P.chunkRate * dt;
        for (; owed >= 1; owed--) {
          at.lerpVectors(last, skierAt, rand()).addScaledVector(along, -0.9); // from the ski tails
          emitPiece(0.6 + 0.4 * amount);
        }
        at.copy(skierAt).addScaledVector(along, -0.6);
        for (; owedChunks >= 1; owedChunks--) emitChunk(s.speed);
      }
      last.copy(skierAt);
      for (let i = 0; i < POOL; i++) {
        const age = info.getX(i);
        if (age < 0) continue;
        info.setX(i, age + dt / life[i] >= 1 ? -1 : age + dt / life[i]);
        if (falls[i]) {
          const drag = Math.exp(-2.5 * dt);
          vel[i * 3] *= drag; vel[i * 3 + 2] *= drag;
          vel[i * 3 + 1] -= tuning.physics.gravity * 0.6 * dt;
        }
        pos.setXYZ(i, pos.getX(i) + vel[i * 3] * dt, pos.getY(i) + vel[i * 3 + 1] * dt, pos.getZ(i) + vel[i * 3 + 2] * dt);
      }
      pos.needsUpdate = dir.needsUpdate = info.needsUpdate = size.needsUpdate = true;
      chunks.forEach((c, i) => {
        c.left = Math.max(0, c.left - dt);
        if (c.left > 0) {
          const rest = heightAt(c.p.x, c.p.z) + c.size * 0.2;
          if (c.p.y > rest || c.v.y > 0) {
            c.v.y -= tuning.physics.gravity * dt;
            c.p.addScaledVector(c.v, dt);
            const snow = heightAt(c.p.x, c.p.z) + c.size * 0.2;
            if (c.p.y <= snow) { c.p.y = snow; c.v.set(0, 0, 0); }
          }
        }
        // Melts into the snow over its last half second.
        lumps.setMatrixAt(i, m.compose(c.p, c.q, scale.setScalar(c.size * Math.min(1, c.left * 2))));
      });
      lumps.instanceMatrix.needsUpdate = true;
    },
    clear() { clearPlain(); puffs?.clear(); },
  };
}
