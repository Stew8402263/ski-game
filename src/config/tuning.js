// Every number in the game, gathered into one object. How the skiing, tricks,
// touches and camera feel is all in tuning-feel.js. The tuning panel (src/ui/tuning-panel.js)
// shows each number listed in `ranges` as a slider and edits this object live.
// Slider ranges and folder names live in tuning-ranges.js and are re-exported here.
// Effects and sounds are in tuning-fx.js; screen layouts in tuning-view.js;
// the mountain in tuning-mountain.js; the look and the look lab in tuning-look.js.
export { ranges, groupLabels } from './tuning-ranges.js';
import { feelTuning } from './tuning-feel.js';
import { fxTuning } from './tuning-fx.js';
import { viewTuning } from './tuning-view.js';
import { mountainTuning } from './tuning-mountain.js';
import { lookTuning } from './tuning-look.js';
import { clipmapTuning } from './tuning-clipmap.js';
import { skyTuning } from './tuning-sky.js';
import { splatTuning } from './tuning-splat.js';
import { iblTuning } from './tuning-ibl.js';
import { raysTuning } from './tuning-rays.js';
import { qualityTuning } from './tuning-quality.js';
import { powderTuning } from './tuning-powder.js';
import { carveTuning } from './tuning-carve.js';
import { snowlookTuning } from './tuning-snowlook.js';
import { groundingTuning } from './tuning-grounding.js';

export const tuning = {
  ...feelTuning,
  tricks: {
    /** Shifty counts as a trick when held at least this long, seconds. */
    shiftyMinTime: 0.25,
    /** Grabs count when held at least this long, seconds. */
    grabMinTime: 0.25,
    /** Spins count in 180° steps; this many degrees short still counts. */
    spinTolerance: 60,
    /** Flips and rolls count whole turns; this many degrees short still counts. */
    flipTolerance: 70,
    /** Seconds the trick names stay on screen. */
    popupTime: 2,
  },
  scoring: {
    /** Points for each 180° of spin. */
    spinPoints: 10,
    /** Points for each whole flip. */
    flipPoints: 30,
    /** Points for each whole roll. */
    rollPoints: 25,
    /** Points for a shifty. */
    shiftyPoints: 5,
    /** Points for a grab. */
    grabPoints: 8,
    /** Points for each metre slid on a rail. */
    railPoints: 4,
    /** Points for each metre slid on a box. */
    boxPoints: 3,
    /** Points for a spin tap. */
    spinTapPoints: 20,
    /** Cork, rodeo, misty and off-axis tricks score this many times more. */
    offAxisBonus: 1.3,
    /** Layout flips score this many times more. */
    layoutBonus: 1.2,
    /** Each extra different trick on a jump (or press chain) adds this to the multiplier. */
    comboStep: 0.5,
    /** Switch takeoffs score this many times more. */
    switchBonus: 1.25,
    /** The same trick as on your last jump scores this fraction. */
    repeatFactor: 0.5,
    /** Landing grade multipliers. */
    perfectFactor: 1.2,
    goodFactor: 1,
    sketchyFactor: 0.5,
  },
  rewind: {
    /** Each tap of Rewind goes back this many seconds. */
    seconds: 3,
    /** The crash Rewind never drops you back in mid jump: it goes on to this many seconds before that take-off (0 = mid air is fine). */
    runUp: 0.5,
    /** Once you've been skiing again for this long after a crash, Rewind is an ordinary one, seconds. */
    crashMemory: 6,
    /** How much history is kept, seconds. */
    historySeconds: 30,
    /** Snapshots saved per second. */
    snapshotsPerSecond: 20,
    /** How long the quick reverse playback takes, seconds. */
    playbackTime: 0.35,
  },
  ...fxTuning,
  slope: {
    /** Groomed run width in metres. */
    width: 70,
    /** Section lengths (m) and pitches (degrees) from top to bottom. */
    gentleLength: 150,
    gentleAngle: 8,
    mediumLength: 250,
    mediumAngle: 17,
    steepLength: 200,
    steepAngle: 28,
    flatLength: 150,
    bumpyLength: 220,
    bumpyAngle: 12,
    runoutLength: 80,
    /** Negative = uphill at the end. */
    runoutAngle: -5,
    /** Metres over which one pitch blends into the next. */
    blendLength: 30,
    /** Rolling bumps across the medium section. */
    rollerCount: 3,
    rollerHeight: 1.2,
    rollerWidth: 6,
    /** Moguls in the bumpy section. */
    mogulHeight: 0.8,
    mogulSpacing: 7,
    /** The snow rises this high (m) this far (m) past each edge of the run. */
    bankHeight: 6,
    bankWidth: 25,
    /** Distance between marker poles in metres. */
    markerSpacing: 25,
  },
  park: {
    /** Where the park line runs across the run, metres (negative = left). */
    x: -20,
    /** Each feature's start (metres down the run, 0 = none) and length. */
    boxAt: 160,
    boxLength: 14,
    railAt: 240,
    railLength: 18,
    longBoxAt: 290,
    longBoxLength: 24,
    longRailAt: 470,
    longRailLength: 28,
    /** Box and rail top heights above the snow, metres. */
    boxHeight: 0.45,
    railHeight: 0.7,
    /** Box and rail widths, metres. */
    boxWidth: 0.9,
    railWidth: 0.12,
  },
  jumps: {
    /** Where each kicker's lip is, metres down the run (0 = no kicker). */
    smallAt: 110,
    /** Lip height and ramp length in metres. */
    smallHeight: 1,
    smallLength: 6,
    mediumAt: 370,
    mediumHeight: 1.8,
    mediumLength: 9,
    largeAt: 470,
    largeHeight: 3,
    largeLength: 13,
    /** Kicker width in metres. */
    width: 12,
    /** How far across the run the kickers sit, metres (0 = middle). */
    offsetX: 0,
    /** Back face length = lip height × this. Smaller = steeper drop behind the lip. */
    backScale: 1.2,
  },
  ...mountainTuning,
  ...viewTuning,
  ...lookTuning,
  ...clipmapTuning,
  ...skyTuning,
  ...splatTuning,
  ...iblTuning,
  ...raysTuning,
  ...qualityTuning,
  ...powderTuning,
  ...carveTuning,
  ...snowlookTuning,
  ...groundingTuning,
};

/** @typedef {typeof tuning} Tuning */

/** The values above, before any saved changes are applied. */
export const tuningDefaults = /** @type {Tuning} */ (JSON.parse(JSON.stringify(tuning)));

