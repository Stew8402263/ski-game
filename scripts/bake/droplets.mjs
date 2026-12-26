// Raindrop erosion. Each drop lands somewhere at random and rolls downhill:
// where it runs fast it picks up soil, where it slows down it drops it. Tens
// of thousands of drops find the same hollows and dig them into gullies, with
// fans of soil at the bottom. Digging uses a soft round brush, so there are
// no pits or spikes. Pure maths.

/**
 * @param {import('./grid.mjs').Grid} g
 * @param {Float32Array} h rock heights, changed in place
 * @param {Float32Array} fixed protected mask, 0 to 1: drops roll over protected ground but can't change it
 * @param {() => number} chance random numbers, 0 to 1
 * @param {import('./settings.mjs').BakeSettings['droplets']} s
 * @returns {{ settled: Float32Array }} metres of soil dropped at each point (also where it couldn't stay)
 */
export function rainDroplets(g, h, fixed, chance, s) {
  const { nx, nz, cell } = g, settled = new Float32Array(h.length);
  /** @type {number[]} */ const brushStep = [];
  /** @type {number[]} */ const brushShare = [];
  let total = 0;
  const R = s.brush;
  for (let b = -R; b <= R; b++) {
    for (let a = -R; a <= R; a++) {
      const w = Math.max(0, 1 - Math.hypot(a, b) / (R + 0.5)) ** 1.5;
      if (w > 0) { brushStep.push(b * nx + a); brushShare.push(w); total += w; }
    }
  }
  const brush = Int32Array.from(brushStep), share = Float64Array.from(brushShare, (w) => w / total);
  const loX = R + 1, hiX = nx - R - 3, loZ = R + 1, hiZ = nz - R - 3;

  for (let n = 0; n < s.count; n++) {
    let x = loX + chance() * (hiX - loX), z = loZ + chance() * (hiZ - loZ);
    let dx = 0, dz = 0, speed = 1, water = 1, load = 0;
    for (let life = 0; life < s.life; life++) {
      const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, k = j * nx + i;
      const a = h[k], b = h[k + 1], c = h[k + nx], d = h[k + nx + 1];
      const gx = ((b - a) * (1 - v) + (d - c) * v) / cell, gz = ((c - a) * (1 - u) + (d - b) * u) / cell;
      const here = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
      dx = dx * s.inertia - gx * (1 - s.inertia);
      dz = dz * s.inertia - gz * (1 - s.inertia);
      const len = Math.hypot(dx, dz);
      if (len < 1e-6) break;
      dx /= len; dz /= len;
      const x2 = x + dx, z2 = z + dz;
      if (x2 < loX || x2 >= hiX || z2 < loZ || z2 >= hiZ) break;
      const i2 = Math.floor(x2), j2 = Math.floor(z2), u2 = x2 - i2, v2 = z2 - j2, k2 = j2 * nx + i2;
      const there = (h[k2] * (1 - u2) + h[k2 + 1] * u2) * (1 - v2) + (h[k2 + nx] * (1 - u2) + h[k2 + nx + 1] * u2) * v2;
      const fall = here - there;
      const room = Math.max(fall / cell, s.leastSlope) * speed * water * s.capacity;
      if (load > room || fall < 0) {
        // Slowing down, or climbing out of a dip: drop soil (never more than fills the dip).
        const drop = fall < 0 ? Math.min(load, -fall) : (load - room) * s.deposit;
        load -= drop;
        const put = (/** @type {number} */ q, /** @type {number} */ w) => { settled[q] += drop * w; h[q] += drop * w * (1 - fixed[q]); };
        put(k, (1 - u) * (1 - v)); put(k + 1, u * (1 - v)); put(k + nx, (1 - u) * v); put(k + nx + 1, u * v);
      } else {
        const dig = Math.min((room - load) * s.erode, fall);
        for (let m = 0; m < brush.length; m++) {
          const q = k + brush[m], cut = dig * share[m] * (1 - fixed[q]);
          h[q] -= cut; load += cut;
        }
      }
      speed = Math.min(s.mostSpeed, Math.sqrt(Math.max(0.01, speed * speed * 0.9 + fall * s.gravity * 0.25)));
      water *= 1 - s.evaporate;
      x = x2; z = z2;
    }
  }
  return { settled };
}
