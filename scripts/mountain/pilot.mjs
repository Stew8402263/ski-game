// A robot skier for the checks (the game never uses it): follows a line down
// the mountain by pressing the left or right thumb, the way a person would.
// Works on plain numbers, so it can steer the physics directly (sim.mjs) or
// real touches in Chrome (ski-routes.mjs). Must stay self-contained:
// ski-routes.mjs copies the function into the page as text.

/**
 * @param {{ x: number, z: number }[]} line spots to ski through, a few metres apart
 */
export function createPilot(line) {
  let at = 0;
  let side = 0;
  /** @param {number} a */
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  return {
    /** Share of the line behind you, 0 to 1. */
    get progress() { return at / (line.length - 1); },
    get done() { return at >= line.length - 2; },
    /**
     * Which thumb to hold: -1 left, 1 right, 0 none.
     * @param {{ x: number, z: number, speed: number, heading: number, turnRate: number, airborne: boolean, switch: boolean }} s
     */
    steer(s) {
      let best = Infinity, near = at;
      for (let i = at; i < Math.min(line.length, at + 40); i++) {
        const d = Math.hypot(line[i].x - s.x, line[i].z - s.z);
        if (d < best) { best = d; near = i; }
      }
      at = near;
      const ahead = 7 + s.speed * 0.75;
      let j = at;
      while (j + 1 < line.length && Math.hypot(line[j].x - s.x, line[j].z - s.z) < ahead) j++;
      if (s.airborne) { side = 0; return 0; }
      const want = Math.atan2(line[j].x - s.x, -(line[j].z - s.z));
      // Allow for the turn carrying on a moment after letting go, as a person does.
      const err = wrap(want - s.heading - (s.switch ? Math.PI : 0) - 0.2 * s.turnRate);
      // Press when clearly off line, let go once nearly back on it.
      if (side && (Math.sign(err) !== side || Math.abs(err) < 0.02)) side = 0;
      if (!side && Math.abs(err) > 0.07) side = Math.sign(err);
      return side;
    },
  };
}
