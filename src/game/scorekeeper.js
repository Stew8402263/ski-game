// Keeps this run's score and the best scores. A run starts at the top, after
// a lift ride or after a jump on the piste map. Pure (the save is passed in),
// so it's unit tested.
import { updateBests } from '../save/bests.js';

/**
 * @param {import('../save/bests.js').Bests} bests changed in place as they're beaten
 * @param {(b: import('../save/bests.js').Bests) => void} save called when a best is beaten
 */
export function createScorekeeper(bests, save) {
  let run = 0;
  return {
    bests,
    /** Points so far in this run. */
    get run() { return run; },
    /**
     * Call after every skiing physics step.
     * @param {import('../tricks/tracker.js').TrickEvent | null} ev the trick tracker's event, if any
     * @param {{ speed: number, landed: { grade: string, airTime: number } | null }} s the skier
     * @returns {import('../save/bests.js').BestKey[]} bests beaten on this step
     */
    step(ev, s) {
      /** @type {Parameters<typeof updateBests>[1]} */
      const now = { speed: s.speed * 3.6 };
      if (ev && ev.grade !== 'Crash') {
        run += ev.points;
        now.run = run;
        now.combo = ev.chainTotal;
        now.trick = ev.points;
        now.trickName = ev.name;
        now.air = ev.airTime;
      } else if (s.landed && s.landed.grade !== 'Crash') {
        now.air = s.landed.airTime;
      }
      const beaten = updateBests(bests, now);
      if (beaten.length) save(bests);
      return beaten;
    },
    /** Starts a new run (back to the top, a lift ride, a map jump). */
    resetRun() { run = 0; },
  };
}
