// The matched look's snow spray. Skis on edge or sliding throw round, lumpy
// puffs off their outside edge, away from the turn: a row of them in the hard
// middle of a fast turn, a wall of them in a drift or a hard stop. Skis that
// only bend (the look lab's) leave a short comet tail of streaks that turn
// into puffs. All pieces are one draw call. A few faceted snow chunks fly out
// too, land, and lie on the snow for a while (one more draw call, plus its
// shadow). Landings and crashes throw a ring of puffs and chunks (burst).
// With "Puffy spray" on, puffs/ draws all of it instead.
import * as THREE from 'three';
import { castsShadow } from '../world/look/parts.js';
import { createPuffs } from './puffs/index.js';

const POOL = 700;
const CHUNKS = 48;

const vertexShader = `
  attribute vec3 aPos; attribute vec3 aDir; attribute vec3 aInfo; attribute float aSize; // aInfo: age 0..1 (below 0 = unused), seed, strength; aSize: puff size ×, below 0 = a thrown puff, round from the start
  uniform float uStreak; uniform float uWidth; uniform float uPuff;
  varying vec2 vAt; varying vec3 vInfo; varying float vPuff; varying float vThrown;
  void main() {
    vThrown = step(aSize, 0.0);
    vAt = position.xy * 2.0;
    vInfo = aInfo;
    vPuff = smoothstep(0.3, 0.7, aInfo.x);
    vec3 side = normalize(cross(aDir, cameraPosition - aPos));
    float puff = uPuff * aSize * (0.6 + 0.8 * aInfo.y) * (0.6 + 0.5 * aInfo.x);
    vec3 p = aPos + aDir * position.x * mix(uStreak, puff, vPuff) + side * position.y * mix(uWidth, puff, vPuff);
    if (vThrown > 0.5) {
      vPuff = 1.0;
      float grown = uPuff * -aSize * (0.75 + 0.5 * aInfo.y) * (0.45 + 0.8 * sqrt(max(aInfo.x, 0.0)));
      p = aPos + (vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * position.x
        + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * position.y) * grown;
    }
    gl_Position = aInfo.x < 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`;
const fragmentShader = `
  uniform vec3 uStreakColor; uniform vec3 uPuffColor; uniform float uOpacity;
  uniform vec3 uThrownColor; uniform vec3 uThrownShade; uniform float uThrownOpacity;
  varying vec2 vAt; varying vec3 vInfo; varying float vPuff; varying float vThrown;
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
    if (vThrown > 0.5) {
      // A ball of snow dust: bright on top, shaded below, with a soft, bumpy rim.
      float bumpy = 0.9 - 0.1 * sin(atan(vAt.y, vAt.x) * 4.0 + vInfo.y * 40.0) - 0.05 * sin(atan(vAt.y, vAt.x) * 9.0 + vInfo.y * 17.0);
      float body = 1.0 - smoothstep(bumpy * 0.45, bumpy, d);
      col = mix(uThrownShade, uThrownColor, smoothstep(-0.7, 0.45, vAt.y + 0.25 * vAt.x));
      a = body * smoothstep(0.0, 0.06, vInfo.x) * (1.0 - smoothstep(0.55, 1.0, vInfo.x)) * uThrownOpacity * vInfo.z;
    }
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

/** This far off the snow a fallen skier is flying, not sliding, metres. */
const TUMBLING = 0.6;

/**
 * Whether there's no snow to throw: flying, on a rail, or tumbling through
 * the air after a crash. Someone rolling head over heels along the snow is
 * still on it, so what counts is the lower end of the body, feet or head.
 * @param {{ airborne: boolean, rail: number, crashed?: boolean, ux?: number, uy?: number, uz?: number }} s
 * @param {{ x: number, y: number, z: number }} feet @param {(x: number, z: number) => number} heightAt @param {number} tall the skier, metres
 */
export function offSnow(s, feet, heightAt, tall) {
  if (s.airborne || s.rail >= 0) return true;
  if (!s.crashed) return false;
  const x = feet.x + (s.ux ?? 0) * tall, y = feet.y + (s.uy ?? 1) * tall, z = feet.z + (s.uz ?? 0) * tall;
  return Math.min(feet.y - heightAt(feet.x, feet.z), y - heightAt(x, z)) > TUMBLING;
}

/** @param {number} v */
const clamp01 = (v) => Math.min(1, Math.max(0, v));
/** @param {number} from @param {number} to @param {number} v */
const ramp = (from, to, v) => { const f = clamp01((v - from) / (to - from)); return f * f * (3 - 2 * f); };

/**
 * How the snow comes off the skis.
 * @typedef {object} Throw
 * @property {number} thrown 0..1 of it that goes off the edge as puffs; the rest trails behind as a tail
 * @property {number} heavy 0..1 extra from sliding sideways and hard braking
 * @property {number} side which way it goes: -1 the skier's left, 1 their right, 0 both
 */

/**
 * Which side the snow goes to, and how heavily. Always the outside: away
 * from the turn, the way the skis are sliding.
 * @param {{ edge?: number, slip?: number, skid: number, sideSpeed?: number, brake: number, turnRate: number, speed: number, vx?: number, vz?: number, heading?: number, fallTimer?: number }} s
 * @param {{ edgeFull: number, slideFull: number }} P edge angle that throws it all, and sideways speed for a full wall
 * @param {Throw} out
 */
export function sprayThrow(s, P, out) {
  const edge = s.edge ?? 0, slip = s.slip ?? 0, sideSpeed = s.sideSpeed ?? 0;
  if ((s.fallTimer ?? 0) > 0) { out.thrown = 1; out.heavy = 0.5; out.side = 0; return out; }
  const pace = Math.min(1, s.speed / P.slideFull);
  out.thrown = Math.max(clamp01(Math.abs(edge) / P.edgeFull), ramp(0.07, 0.35, Math.abs(slip)), ramp(0.1, 0.5, s.brake));
  out.heavy = clamp01(s.skid * clamp01(sideSpeed / P.slideFull) + s.brake * pace);
  // The slide itself says which way, when there is one; otherwise the edges do.
  const h = s.heading ?? 0, across = (s.vx ?? 0) * Math.cos(h) + (s.vz ?? 0) * Math.sin(h);
  out.side = Math.abs(across) > 0.6 ? Math.sign(across) : -Math.sign(edge || s.turnRate);
  return out;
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
      uThrownColor: { value: new THREE.Color() }, uThrownShade: { value: new THREE.Color() }, uThrownOpacity: { value: 1 },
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
  const puffs = graphics ? createPuffs(scene, tuning, heightAt, { amountOf: sprayAmount, throwOf: sprayThrow, offSnow }) : null;
  let puffy = false;
  /** @type {{ p: THREE.Vector3, v: THREE.Vector3, q: THREE.Quaternion, size: number, left: number }[]} */
  const chunks = Array.from({ length: CHUNKS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), size: 1, left: 0 }));

  let next = 0, nextChunk = 0, owed = 0, owedChunks = 0, owedPuffs = 0, started = false;
  const last = new THREE.Vector3(), at = new THREE.Vector3(), along = new THREE.Vector3(), side = new THREE.Vector3();
  const skiDir = new THREE.Vector3(), out = new THREE.Vector3();
  /** @type {Throw} */
  const how = { thrown: 0, heavy: 0, side: 0 };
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
   * One puff thrown off the skis' outside edge.
   * @param {any} s @param {number} strength 0..1
   */
  function throwPuff(s, strength) {
    const i = next;
    next = (next + 1) % POOL;
    const to = how.side || (rand() < 0.5 ? -1 : 1), soft = s.powder ?? 0;
    // Anywhere along the ski, mostly behind the boot, a little off its edge.
    const back = (rand() - 0.7) * 1.4, off = to * (0.15 + 0.2 * rand());
    const x = at.x + skiDir.x * back + out.x * off, z = at.z + skiDir.z * back + out.z * off;
    pos.setXYZ(i, x, Math.max(at.y - 0.4, heightAt(x, z)) + 0.12 + 0.12 * rand(), z);
    const reach = to * P.throwOut * (0.35 + 0.75 * rand()) * (0.5 + 0.7 * how.heavy) * (1 - 0.3 * soft), carried = 0.08 + 0.17 * rand();
    vel[i * 3] = out.x * reach + s.vx * carried;
    vel[i * 3 + 1] = P.throwUp * (0.4 + 0.7 * rand()) * (0.6 + 0.6 * how.heavy + 0.3 * soft);
    vel[i * 3 + 2] = out.z * reach + s.vz * carried;
    dir.setXYZ(i, along.x, along.y, along.z);
    info.setXYZ(i, 0, rand(), strength * (1 - 0.25 * soft));
    size.setX(i, -P.thrownSize * (0.55 + 0.6 * rand()) * (0.65 + 0.35 * strength + 0.4 * how.heavy) * (1 + 0.5 * soft));
    falls[i] = 1;
    life[i] = P.thrownLasts * (0.7 + 0.6 * rand()) * (1 + 0.4 * soft);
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
      info.setXYZ(i, 0, rand(), 1);
      size.setX(i, -scale * (0.6 + 0.6 * rand()));
      falls[i] = 1;
      life[i] = P.thrownLasts * P.burstLasts * (0.7 + 0.6 * rand());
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
    const far = how.thrown > 0 && how.side ? how.side * (1.2 + 2.4 * rand()) * (1 + how.heavy) : (rand() < 0.5 ? -1 : 1) * (0.8 + 1.6 * rand());
    c.p.copy(at).addScaledVector(side, Math.sign(far) * 0.3);
    c.p.y += 0.15;
    c.v.copy(along).multiplyScalar(speed * 0.25 * rand()).addScaledVector(side, far);
    c.v.y = Math.max(0, c.v.y) + 1.5 + 1.2 * rand();
    c.q.setFromEuler(e.set(rand() * 6, rand() * 6, rand() * 6));
    c.size = P.chunkSize * (0.6 + 0.8 * rand());
    c.left = P.chunkStay * (0.7 + 0.6 * rand());
  }

  /** Forgets every piece of the plain spray. */
  function clearPlain() {
    for (let i = 0; i < POOL; i++) info.setX(i, -1);
    for (const c of chunks) c.left = 0;
    owed = owedChunks = owedPuffs = 0;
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
      u.uThrownColor.value.set(P.thrownColor);
      u.uThrownShade.value.set(P.thrownShade);
      u.uThrownOpacity.value = P.thrownOpacity;
      lumpMat.color.set(tuning.lookSnow.color);
      if (!started || last.distanceTo(skierAt) > 5) last.copy(skierAt); // first frame, or a jump cut
      started = true;
      along.subVectors(skierAt, last);
      if (dt > 0 && along.lengthSq() > 1e-8) {
        along.normalize();
        side.set(-along.z, 0, along.x).normalize();
        // Tumbling through the air throws nothing.
        const amount = P.enabled < 0.5 || (s.crashed && skierAt.y - heightAt(skierAt.x, skierAt.z) > TUMBLING) ? 0 : sprayAmount(s, P);
        sprayThrow(s, P, how);
        // Off the edges: nothing until the turn bites, then more and more, and a wall of it in a slide.
        const bite = Math.max(ramp(P.biteFrom, 1, amount), how.heavy * Math.min(1, amount * 2)), powder = s.powder ?? 0;
        const thrown = bite * how.thrown * (1 + how.heavy * P.slideBoost) * (1 + powder * P.powderBoost);
        owedPuffs += thrown * P.throwRate * dt;
        owed += amount * (1 - how.thrown) * P.rate * dt;
        owedChunks += (how.thrown > 0 ? thrown : amount) * P.chunkRate * dt;
        skiDir.set(Math.sin(s.heading ?? 0), 0, -Math.cos(s.heading ?? 0));
        if (skiDir.dot(along) < 0) skiDir.negate(); // riding switch: the tails lead
        out.set(Math.cos(s.heading ?? 0), 0, Math.sin(s.heading ?? 0));
        for (; owedPuffs >= 1; owedPuffs--) {
          at.lerpVectors(last, skierAt, rand());
          throwPuff(s, 0.45 + 0.55 * bite);
        }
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
          vel[i * 3 + 1] -= tuning.sim.gravity * P.puffFall * dt;
        }
        pos.setXYZ(i, pos.getX(i) + vel[i * 3] * dt, pos.getY(i) + vel[i * 3 + 1] * dt, pos.getZ(i) + vel[i * 3 + 2] * dt);
      }
      pos.needsUpdate = dir.needsUpdate = info.needsUpdate = size.needsUpdate = true;
      chunks.forEach((c, i) => {
        c.left = Math.max(0, c.left - dt);
        if (c.left > 0) {
          const rest = heightAt(c.p.x, c.p.z) + c.size * 0.2;
          if (c.p.y > rest || c.v.y > 0) {
            c.v.y -= tuning.sim.gravity * dt;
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
