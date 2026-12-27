// Trick scores, landing grades and crashes as they pop up on screen.

/**
 * @param {typeof import('../config/tuning.js').tuning} tuning
 * @param {ReturnType<typeof import('../ui/landing-popup.js').createLandingPopup>} popup
 * @param {{ state: import('../skier/physics.js').SkierState }} skier
 */
export function createRunEvents(tuning, popup, skier) {
  let lastGrade = '–';
  return {
    /** For the debug overlay. */
    get lastGrade() { return lastGrade; },
    /**
     * After each physics step.
     * @param {import('../tricks/tracker.js').TrickEvent | null} ev
     * @param {string[]} beaten best scores just beaten
     */
    show(ev, beaten) {
      const s = skier.state, time = tuning.landing.popupTime;
      if (ev && ev.grade !== 'Crash' && ev.points > 0) {
        lastGrade = ev.grade;
        const mult = ev.multiplier > 1.001 ? `  ×${+ev.multiplier.toFixed(2)}` : '';
        const chain = ev.chainJumps > 1 ? `  · chain ${ev.chainTotal}p` : '';
        const best = beaten.includes('trick') ? '  · New best!' : '';
        popup.show(`${ev.points}p`, ev.name, tuning.tricks.popupTime, `${ev.grade}${mult}${chain}${best}`, ev.grade);
      } else if (s.landed) {
        lastGrade = s.landed.grade;
        const label = s.landed.grade === 'Crash' ? (ev && ev.name ? `${ev.name} · bad landing` : 'Bad landing') : `${s.landed.airTime.toFixed(1)} s air`;
        popup.show(s.landed.grade, label, time);
      } else if (s.edgeCaught) {
        lastGrade = 'Crash (edge)';
        popup.show('Crash', 'Edge cut', time);
      }
    },
  };
}
