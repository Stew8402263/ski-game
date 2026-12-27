// Every number for how the skiing and touches feel, together with the air
// tricks (tuning-air.js) and the camera and body (tuning-cam.js). Metres, seconds and degrees unless it says otherwise. The sliders
// are in tuning-feel-ranges.js. The names are all new for version 0.20.0, so
// slider changes saved for the old skiing can't leak into this one.
//
// `knobs` are the ten big sliders in the pause menu: 1 = as designed. Physics
// and camera code multiply their own numbers by them, nowhere else.

import { airTuning } from './tuning-air.js';
import { camTuning } from './tuning-cam.js';

export const feelTuning = {
  knobs: {
    /** Tighter turns above 1. */
    turnSharpness: 1,
    /** Turns build and settle more slowly above 1. */
    turnSmoothness: 1,
    /** Skis hold their line harder above 1, slide more below. */
    grip: 1,
    /** Drifts scrub off more speed above 1. */
    driftSlowdown: 1,
    /** Faster straight down above 1. */
    topSpeed: 1,
    /** Jumps pop higher above 1. */
    jumpHeight: 1,
    /** Spins, flips and rolls turn faster above 1. */
    spinSpeed: 1,
    /** Landings forgive bigger mistakes above 1. */
    landingForgiveness: 1,
    /** The camera sits higher and further away above 1. */
    cameraHeight: 1,
    /** The camera swings round sooner above 1. */
    cameraTurnSpeed: 1,
  },
  sim: {
    /** Simulation steps per second (fixed, separate from drawing). */
    stepsPerSecond: 120,
    /** Most steps run in one frame, so a long pause can't freeze the game. */
    maxStepsPerFrame: 12,
    /** Gravity, metres per second squared. */
    gravity: 9.81,
    /** Speed when starting at the top. */
    startSpeed: 0,
  },

  // --- Skiing on snow (src/motion/snow/) ---
  glide: {
    /** The slope is averaged over this length under the skis, so small bumps don't jitter. */
    skiLength: 2.2,
    /** Snow friction on groomed runs and in powder. */
    friction: 0.045,
    powderFriction: 0.075,
    /** Air drag. Higher = lower top speed. Powder adds this many times more. */
    drag: 0.0053,
    powderDrag: 1.35,
    /** Seconds for the snow to change from groomed to powder under you. */
    powderEase: 0.35,
    /** Below this speed (m/s) the skis don't skid. */
    minSpeed: 0.3,
    /** The legs soak up bumps: you only take off if the snow drops further than this (m) below your path within this long (s). */
    legReach: 0.2,
    legTime: 0.25,
    /** Slowing when sliding tails first, metres per second squared. */
    backHold: 6,
  },
  turn: {
    /** Turn rate of a held (gentle) turn, a sharp turn and a drift, radians per second. */
    gentleRate: 1.8,
    sharpRate: 4,
    driftRate: 4.4,
    /** Turning slows at speed: the rate is divided by (1 + speed × this). */
    speedWidens: 0.02,
    /** Seconds for a turn to build, to settle after letting go, and for a drift to settle. */
    buildTime: 0.28,
    settleTime: 0.2,
    driftSettle: 0.45,
    /** Seconds the skis themselves lag behind, so they swing round instead of snapping. */
    swingTime: 0.115,
    /** The furthest the skis point off the direction of travel: gentle turn, sharp turn and drift, degrees. */
    gentleSlip: 20,
    sharpSlip: 38,
    driftAngle: 62,
    /** How firmly they're held at that angle (per second). */
    angleHold: 6,
    /** The edges: sideways push they give before sliding at all, metres per second squared. */
    carveHold: 8,
    sharpHold: 7,
    driftHold: 1.5,
    /** How much harder they push for each m/s of sideways slide (per second), and the most they ever give. */
    carveGrip: 7,
    sharpGrip: 5.5,
    driftGrip: 1.1,
    mostGrip: 42,
    /** Slip angles between which the edges stop biting and just slide, degrees. */
    letGoFrom: 26,
    letGoTo: 58,
    /** Sliding slower than this (m/s) the edges bite whatever the angle, so standing across the hill doesn't slip. */
    standSpeed: 2.5,
    /** The fastest the skis ever swing, radians per second. */
    mostSwing: 5,
    /** Share of the bent-away speed the skis give back (1 = loses nothing). */
    carveKeep: 0.97,
    sharpKeep: 0.8,
    driftKeep: 0.85,
    /** Extra slowing from sliding sideways in a sharp turn and in a drift, metres per second squared, fading out below a speed (m/s). */
    sharpScrub: 1,
    driftScrub: 9,
    scrubFade: 5,
    /** Slip angles where a skid starts to show and is full, degrees, and the sideways speed it needs (m/s). */
    skidFrom: 2,
    skidFull: 33,
    skidSpeed: 1.5,
    /** In powder: grip and turn rate are multiplied by these, and turns build and settle this many times slower. */
    powderGrip: 0.65,
    powderTurn: 0.85,
    powderSlow: 1.25,
    /** The most the skis tip onto their edges (degrees), and how long that takes (seconds). */
    mostEdge: 65,
    edgeTime: 0.12,
  },
  brake: {
    /** Slowing at a full pull-down, metres per second squared. */
    decel: 9,
    /** Seconds for the brake to bite, and to let go so you start off smoothly. */
    biteTime: 0.12,
    releaseTime: 0.3,
    /** Braking turns the skis sideways by up to this much on screen and in the tracks, degrees. */
    skiAngle: 60,
  },
  push: {
    /** Speed added by a full-strength pole push, m/s. */
    impulse: 1.4,
    /** Pushing fades to nothing at this speed (m/s). */
    fadeSpeed: 11,
    /** Stopped facing up the hill, each push steps the skis round toward downhill: how hard (radians per second), below a speed (m/s). */
    stepRound: 4.4,
    stepBelow: 6,
    /** The best time between taps, and how far off it still helps, seconds. */
    idealInterval: 0.37,
    rhythmWindow: 0.22,
    /** Strength of the first tap, and of tapping the same side twice (0 to 1). */
    firstTap: 0.4,
    sameSide: 0.2,
    /** Strength multiplier in full rhythm, and how many good taps that takes. */
    rhythmBonus: 1.6,
    rhythmStreak: 4,
  },
  bump: {
    /** Hitting something slower than this (m/s, straight into it) only nudges you round it. */
    softSpeed: 6,
    /** Faster than this, and fairly straight on, crashes you. Between the two you lose a lot more speed. */
    crashSpeed: 11,
    /** How straight on a crash has to be: share of the speed going into it (1 = dead centre). Glancing blows never crash. */
    crashStraight: 0.7,
    /** Speed lost rubbing past, for each m/s straight into it: a light touch, and a hard knock. */
    rub: 0.35,
    hardRub: 0.6,
    /** Share of the speed into it that bounces back, and that carries you round it. */
    bounce: 0.15,
    slideRound: 0.4,
    /** Leaning on something, you shuffle round it at least this fast, m/s. */
    shuffle: 1,
    /** How quickly a knock swings the skis round the thing, radians per second. */
    swing: 5,
    /** Things closer together than this (m) count as one: there's no squeezing between them. */
    gap: 0.5,
    /** Dead ends narrower than this (m) between things in one clump are closed off. */
    pocket: 3,
    /** A park rail or box this much (m) above the snow is in the way, and this close (m) to its side you touch it. */
    barStep: 0.2,
    barMargin: 0.15,
    /** Share of the speed kept in a tree crash. */
    crashKeep: 0.15,
  },

  // --- The two poles (src/input/) ---
  touch: {
    /** Seconds a press takes to reach a full gentle turn. It starts at once; quick taps barely steer. */
    turnBuild: 0.25,
    /** Share of the turn there on the very first step of a press (0 to 1). */
    turnStart: 0.1,
    /** Points to drag outward for a sharp turn, and inward for a drift. */
    sharpDrag: 34,
    driftDrag: 34,
    /** Points over which a sharp turn or drift grows to full strength. */
    dragBlend: 30,
    /** Points to pull down before braking starts, and for full braking. */
    brakeDrag: 32,
    brakeFull: 105,
    /** Braking strength the moment it starts (0 to 1). */
    brakeStart: 0.35,
    /** A pole keeps braking, or keeps turning, until the drag's shape has changed by this much (1 = swaps at once, lower = stickier). */
    stick: 0.75,
    /** A press shorter than this (seconds) that moves less than this (points) is a tap. */
    tapTime: 0.28,
    tapMove: 18,
    /** Once you're tapping left, right, left to push, each tap steers this share of a normal press. */
    pushSteer: 0.25,
    /** Two thumbs landing this close together (seconds) jump. */
    jumpPair: 0.08,
    /** A finger held through take-off or landing does nothing until it has moved this many points more, or lifts. */
    reArmDrag: 24,
    /** But a turn held over a hop shorter than this (seconds) carries on after it. */
    hopTime: 0.3,
  },

  ...airTuning,
  ...camTuning,
};
