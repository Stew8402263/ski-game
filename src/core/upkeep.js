// Everything that keeps the game smooth, in one place for main.js: quality
// levels (quality.js), frame numbers for the Graphics Test panel
// (frame-stats.js), getting everything ready behind the start screen
// (warm-up.js), and losing and getting back the graphics (context-loss.js).
import * as THREE from 'three';
import { createFrameStats } from './frame-stats.js';
import { createQualityGovernor, isMissed } from './quality.js';
import { splitShadowMaterials, warmUp } from './warm-up.js';
import { setupContextLoss } from './context-loss.js';
import { restartHere } from './graphics.js';
import { defaultStorage } from '../save/storage.js';

/**
 * @param {object} o
 * @param {THREE.WebGLRenderer} o.renderer @param {THREE.Scene} o.scene
 * @param {typeof import('../config/tuning.js').tuning} o.tuning
 * @param {import('./graphics.js').Graphics} o.graphics @param {string} o.version
 * @param {ReturnType<typeof import('./screen.js').createScreen>} o.screen
 * @param {ReturnType<typeof import('../look/world-look.js').createWorldLook>} o.look
 * @param {ReturnType<typeof import('../looklab/look-lab.js').createLookLab>} o.lab
 * @param {{ setFarTrees?: (share: number) => void }} o.world
 * @param {{ state: import('../skier/physics.js').SkierState }} o.skier
 * @param {() => void} o.onHold the graphics went away, or came back: hold or carry on
 * @param {() => void} o.onLate they came back after a while: the player may have let go
 */
export function createUpkeep(o) {
  const { renderer, tuning, graphics, screen, look, lab } = o, r = tuning.render;
  const stats = createFrameStats();
  const outer = () => screen.info.layout.startsWith('outer');
  const quality = createQualityGovernor(r, tuning.quality, {
    version: o.version, storage: defaultStorage(), level: () => graphics.quality,
    uses: () => ({
      rays: graphics.rays, shadow: true, trees: !!o.world.setFarTrees,
      blur: tuning.lookBlur.amount > 0 || tuning.lookBlur.glow > 0,
      full: Math.min(screen.info.devicePixelRatio, r.maxPixelRatio),
    }),
  });
  quality.useScreen(outer());

  /** Hands the quality level's settings to whatever draws. */
  function apply() {
    const s = quality.settings;
    look.setQuality(s);
    look.setBlurAllowed(s.blur);
    lab.setBlurAllowed(s.blur);
    o.world.setFarTrees?.(s.trees);
    screen.recheck(); // the resolution may be different now
  }
  screen.capWith((layout, full) => full * quality.settingsFor(layout.startsWith('outer')).ratio);
  splitShadowMaterials(o.scene);
  let level = graphics.quality, warmed = false;
  apply();
  stats.note('start');

  const loss = setupContextLoss({
    canvas: renderer.domElement, times: tuning.quality,
    onLost() { stats.note('picture lost'); o.onHold(); },
    onBack(told) {
      warmed = false; // the shaders are all gone
      quality.settle();
      stats.note('picture lost');
      o.onHold();
      if (told) o.onLate();
    },
    restart() { restartHere(o.skier.state); },
  });

  /** One frame's numbers, the same object every time. @type {import('./frame-stats.js').Frame} */
  const frame = { layout: '', work: 0, draws: 0, tris: 0, res: '', missed: false, settled: true, counts: true, x: 0, z: 0 };
  let workStart = 0, resW = 0, resH = 0, programs = 0;
  let wasLift = false, wasDown = false, wasAir = false, wasView = '';

  /** Names what happened in this frame, for the slow frames in Copy results. @param {{ lift: boolean, view: string }} now */
  function watch(now) {
    const s = o.skier.state, made = renderer.info.programs?.length ?? 0, down = s.fallTimer > 0;
    if (made > programs) stats.note('new shader');
    if (now.lift !== wasLift) { stats.note('lift'); quality.settle(); }
    if (down && !wasDown) stats.note('crash');
    if (wasAir && !s.airborne && !down) stats.note('landing');
    if (now.view !== wasView) stats.note('camera');
    programs = made; wasLift = now.lift; wasDown = down; wasAir = s.airborne; wasView = now.view;
  }

  return {
    stats, quality, loss,
    /** When this screen refresh's work begins. */
    begin() {
      workStart = performance.now();
      stats.tick(workStart);
    },
    /** The screen changed: a fold, a turn, or just the resolution. @param {import('./screen.js').ScreenInfo} info @param {import('./screen.js').ScreenInfo | null} prev */
    resized(info, prev) {
      if (!prev || (prev.width === info.width && prev.height === info.height)) return;
      stats.note('fold/resize');
      quality.settle();
      quality.useScreen(outer());
      apply();
    },
    /** Draws the world. @param {THREE.Camera} camera */
    draw(camera) {
      if (!warmed && !loss.lost) {
        warmed = true;
        warmUp(o.scene, () => look.render(camera));
      }
      look.render(camera);
    },
    /**
     * After each drawn frame: counts it, and lets the quality level follow.
     * @param {number} frameTime seconds
     * @param {{ lift: boolean, view: string, playing: boolean }} now the same object every time; `playing` is false on the start screen and under the panel
     */
    drawn(frameTime, now) {
      const canvas = renderer.domElement, info = renderer.info.render;
      if (canvas.width !== resW || canvas.height !== resH) {
        resW = canvas.width; resH = canvas.height;
        frame.res = `${resW} × ${resH} pixels`;
      }
      frame.layout = screen.info.layout;
      frame.missed = isMissed(frameTime, quality.fpsCap, tuning.quality.missedAt);
      frame.settled = quality.settled;
      frame.counts = now.playing;
      frame.draws = info.calls; frame.tris = info.triangles;
      frame.x = o.skier.state.x; frame.z = o.skier.state.z;
      frame.work = performance.now() - workStart;
      stats.add(frameTime, frame);
      watch(now);
      this.judge(frameTime);
    },
    /** Lets the quality level follow the frame rate. @param {number} frameTime seconds */
    judge(frameTime) {
      const change = quality.sample(frameTime, outer());
      if (change === null && level === graphics.quality) return;
      level = graphics.quality;
      stats.note('quality step');
      apply();
    },
    /** A switch or the level changed in the Graphics Test panel. */
    changed() {
      stats.note('switch');
      if (level === graphics.quality) quality.forget();
      quality.sample(0, outer());
      level = graphics.quality;
      apply();
    },
    /** Lines about the quality level for Copy results. */
    describe() {
      const hz = stats.refresh;
      return `Level: ${quality.describeLevel()}\nScreen: ${hz ? `refreshes about ${hz.toFixed(0)} times a second` : 'refresh rate not known yet'}`;
    },
  };
}
/** @typedef {ReturnType<typeof createUpkeep>} Upkeep */
