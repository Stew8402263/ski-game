// The matched look's snow spray: a short comet tail behind the skis. Each
// piece starts as a long, thin, white streak along the skier's path and turns
// into a soft, pinkish puff, so the tail ends in a small cloud. All pieces
// are one draw call. A few faceted snow chunks fly out beside it, land, and
// lie on the snow for a while (one more draw call, plus its shadow).
import * as THREE from 'three';
import { castsShadow } from '../world/look/parts.js';

const POOL = 240;
const CHUNKS = 48;

const vertexShader = `
  attribute vec3 aPos; attribute vec3 aDir; attribute vec3 aInfo; // aInfo: age 0..1 (below 0 = unused), seed, strength
  uniform float uStreak; uniform float uWidth; uniform float uPuff;
  varying vec2 vAt; varying vec3 vInfo; varying float vPuff;
  void main() {
    vAt = position.xy * 2.0;
    vInfo = aInfo;
    vPuff = smoothstep(0.3, 0.7, aInfo.x);
    vec3 side = normalize(cross(aDir, cameraPosition - aPos));
    float puff = uPuff * (0.6 + 0.8 * aInfo.y) * (0.6 + 0.5 * aInfo.x);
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
 * How hard the skis throw snow, 0..1: carving, skidding and braking, on snow only.
 * @param {{ airborne: boolean, rail: number, turnRate: number, speed: number, skid: number, brake: number }} s
 * @param {{ carveTurnFull: number, carveSpeedFull: number }} P turn rate and speed for full spray
 */
export function sprayAmount(s, P) {
  if (s.airborne || s.rail >= 0) return 0;
  const pace = Math.min(1, s.speed / P.carveSpeedFull);
  return Math.min(1, pace * (Math.min(1, Math.abs(s.turnRate) / P.carveTurnFull) + s.skid + s.brake));
}

/**
 * @param {THREE.Scene} scene
 * @param {import('../config/tuning.js').Tuning} tuning
 * @param {(x: number, z: number) => number} heightAt
 */
export function createPlume(scene, tuning, heightAt) {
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
  geo.instanceCount = POOL;
  const vel = new Float32Array(POOL * 3), life = new Float32Array(POOL);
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
    life[i] = P.lifetime * (0.8 + 0.4 * rand());
    vel[i * 3] = side.x * off * 0.5;
    vel[i * 3 + 1] = 0.5 + 0.6 * rand();
    vel[i * 3 + 2] = side.z * off * 0.5;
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

  return {
    /**
     * @param {THREE.Vector3} skierAt @param {any} s skier state
     * @param {number} frameTime seconds
     */
    update(skierAt, s, frameTime) {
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
        const amount = sprayAmount(s, P);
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
        pos.setXYZ(i, pos.getX(i) + vel[i * 3] * dt, pos.getY(i) + vel[i * 3 + 1] * dt, pos.getZ(i) + vel[i * 3 + 2] * dt);
      }
      pos.needsUpdate = dir.needsUpdate = info.needsUpdate = true;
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
    clear() {
      for (let i = 0; i < POOL; i++) info.setX(i, -1);
      for (const c of chunks) c.left = 0;
      owed = owedChunks = 0;
      started = false;
    },
  };
}
