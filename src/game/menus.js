// Menus and saving: the start screen, the pause menu, the pause button and
// the rest of the in-run HUD, plus the saved settings and best scores.
// main.js builds this once and calls in each step and frame.
import { loadSettings, saveSettings } from '../save/settings.js';
import { loadBests, saveBests, bestsLines } from '../save/bests.js';
import { createScorekeeper } from './scorekeeper.js';
import { createHud } from '../ui/hud.js';
import { createStartScreen } from '../ui/start-screen.js';
import { createPauseMenu } from '../ui/pause-menu.js';

/**
 * @param {object} o
 * @param {typeof import('../config/tuning.js').tuning} o.tuning
 * @param {Record<string, [number, number, number, string]>} o.ranges
 * @param {string} o.version
 * @param {{ view: 'behind' | 'front', setView: (v: 'behind' | 'front') => void }} o.cam
 * @param {() => void} o.onCameraChange save the camera choice and update its button
 * @param {{ setOpen: (o: boolean) => void, refresh: () => void, persist: () => void, copy: (copied?: () => void) => void }} o.tuningPanel
 * @param {ReturnType<typeof import('./mountain-play.js').setupMountainPlay> | null} o.play
 * @param {(on: boolean) => void} o.onFlip left and right swapped or put back
 * @param {() => void} o.onRestart back to the top
 * @param {() => void} o.onPauseChange the pause menu opened or closed
 * @param {() => void} o.onLookLab open the look lab
 * @param {() => void} o.onPauseHeld a long press on the pause button
 */
export function setupMenus(o) {
  const settings = loadSettings();
  const keeper = createScorekeeper(loadBests(), (b) => saveBests(b));
  const hud = createHud({ hold: () => o.tuning.quality.panelHold, onPause: () => pause.set(true), onPauseHeld: o.onPauseHeld });
  const bests = () => bestsLines(keeper.bests, o.play ? o.play.records : null, o.play ? o.play.explored.fraction() : undefined);
  const credits = o.play ? () => o.play?.showCredits() : null;

  /** @param {boolean} on */
  function setTuning(on) {
    settings.showTuning = on;
    saveSettings(settings);
    hud.setTuningVisible(on);
    if (!on) o.tuningPanel.setOpen(false);
  }
  setTuning(settings.showTuning);
  o.onFlip(settings.flipControls);

  const pause = createPauseMenu({
    version: o.version,
    bests,
    getView: () => o.cam.view,
    setView(v) { o.cam.setView(v); o.onCameraChange(); },
    getFlip: () => settings.flipControls,
    setFlip(on) {
      settings.flipControls = on;
      saveSettings(settings);
      o.onFlip(on);
    },
    feel: {
      knobs: o.tuning.knobs, ranges: o.ranges,
      onSave() { o.tuningPanel.refresh(); o.tuningPanel.persist(); },
      onCopy: o.tuningPanel.copy,
    },
    getTuning: () => settings.showTuning,
    setTuning,
    onRestart: o.onRestart,
    onLookLab: o.onLookLab,
    onCredits: credits,
    onToggle(open) {
      if (open) o.tuningPanel.setOpen(false);
      o.onPauseChange();
    },
  });

  const start = createStartScreen({ version: o.version, bests, onCredits: credits, onStart() {} });
  start.set(true);

  // Leaving the app mid-run opens the pause menu, so coming back never drops you into a run.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !start.shown && !o.play?.map.open) pause.set(true);
  });

  return {
    keeper,
    hud,
    pause,
    /** Straight to skiing, without the start screen. */
    skipStart() { start.set(false); },
    /** The start screen is up: the skier waits at the top. */
    get starting() { return start.shown; },
    /** The pause menu is open: physics and drawing stop. */
    get paused() { return pause.open; },
  };
}
