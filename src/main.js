// Starts the game: Home Screen app setup, saved tuning, renderer, the world
// (Juniper Peak, or the test slope with ?testslope), gondola and piste map, skier, pole controls, cameras and camera button, Rewind button and history,
// landing popup, game feel extras (tracks, puffs, shake, sounds; fx/feel.js),
// tuning panel, menus and saving (start screen, pause menu, HUD, bests; game/menus.js),
// screen manager, debug overlay, then the fixed-step loop. The look (light, shadows, sky, snow, trees, falling snow, blur) is in look/;
// the look lab (pause menu → Look lab, or ?looklab) is in looklab/.
import * as THREE from 'three';
import { tuning, tuningDefaults, ranges, groupLabels } from './config/tuning.js';
import { mergeSaved, loadSaved } from './config/tuning-store.js';
import { VERSION } from './core/version.js';
import { startLoop } from './core/loop.js';
import { createScreen } from './core/screen.js';
import { needsUpright } from './core/layout.js';
import { setupAppShell, warmOfflineCache } from './core/app-shell.js';
import { setupUpdateCheck } from './core/update-check.js';
import { setupAudioUnlock } from './audio/unlock.js';
import { createRotatePause } from './ui/rotate-pause.js';
import { createSlope } from './world/slope.js';
import { createMountain } from './world/mountain/mountain.js';
import { setupMountainPlay } from './game/mountain-play.js';
import { createLookSkier } from './look/skier-figure.js';
import { createPlume } from './look/plume.js';
import { createSnowSurface } from './look/snow.js';
import { createFeel } from './fx/feel.js';
import { createSounds } from './audio/sounds.js';
import { noInput } from './skier/physics.js';
import { createPoles } from './input/poles.js';
import { createCameraRig } from './camera/camera-rig.js';
import { loadCameraPrefs, saveCameraPrefs } from './camera/camera-prefs.js';
import { createCameraButton } from './ui/camera-button.js';
import { createRewindHistory, playbackFrame } from './skier/rewind.js';
import { createRewindButton } from './ui/rewind-button.js';
import { createLandingPopup } from './ui/landing-popup.js';
import { createTrickTracker } from './tricks/tracker.js';
import { createTuningPanel } from './ui/tuning-panel.js';
import { createDebugOverlay } from './ui/debug-overlay.js';
import { showError } from './ui/error-box.js';
import { createWorldLook } from './look/world-look.js';
import { createQualityGovernor } from './core/quality.js';
import { setupMenus } from './game/menus.js';
import { createLookLab } from './looklab/look-lab.js';

/**
 * The mountain, unless the address has ?testslope or building it fails.
 * @param {THREE.Scene} scene
 * @param {THREE.Material} snow the ground's material
 */
function createWorld(scene, snow) {
  if (new URLSearchParams(location.search).has('testslope')) return { slope: createSlope(scene, tuning, snow), mountain: null };
  try {
    const mountain = createMountain(scene, tuning, snow);
    return { slope: mountain, mountain };
  } catch (err) {
    showError(err, 'the mountain (using the test slope instead)');
    return { slope: createSlope(scene, tuning, snow), mountain: null };
  }
}

function start() {
  setupAppShell();
  setupAudioUnlock();
  setupUpdateCheck({ version: VERSION });
  mergeSaved(tuning, loadSaved(), ranges);

  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('game'));
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });

  // A broken shader would otherwise just draw nothing: show it in the red box.
  renderer.debug.onShaderError = (gl, program, vs, fs) => {
    const log = [gl.getProgramInfoLog(program), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)].filter(Boolean).join('\n');
    showError(new Error(`Shader error: ${log.slice(0, 600)}`), 'graphics');
  };

  const scene = new THREE.Scene();
  const snow = createSnowSurface(tuning);
  const { slope, mountain } = createWorld(scene, snow.terrain);
  const groundAt = (/** @type {number} */ x, /** @type {number} */ z) => slope.shape.heightAt(x, z);
  slope.prepare(slope.start.x, slope.start.z);
  const { skier, updateFigure } = createLookSkier(scene, slope, tuning);
  // Opt-in measuring hook (add ?probe to the address): lets test scripts read the skier's state.
  if (new URLSearchParams(location.search).has('probe')) {
    /** @type {any} */ (window).__probe = () => skier.state;
    /** @type {any} */ (window).__probeGround = groundAt;
    /** @type {any} */ (window).__probeCam = () => cam.camera;
    /** @type {any} */ (window).__probeDraws = () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles });
    /** @type {any} */ (window).__probePoles = () => ({ ...poles.status, held: poles.held });
    /** @type {any} */ (window).__probeTricks = () => ({ total: tracker.total, current: tracker.current() });
    /** @type {any} */ (window).__lifts = mountain?.lifts;
    /** @type {any} */ (window).__probeQuality = () => ({ fpsCap: quality.fpsCap, cap: quality.cap, blur: look.blurOn, ratio: renderer.getPixelRatio() });
  }
  const spray = createPlume(scene, tuning, groundAt);
  const poles = createPoles(canvas, tuning);
  const cam = createCameraRig(slope, tuning, loadCameraPrefs());
  if (mountain) {
    cam.camera.far = tuning.mountain.viewDistance;
    cam.camera.updateProjectionMatrix();
  }
  // Light, sky, shadows, haze, falling snow, the edge blur and the colour grade.
  const look = createWorldLook({ scene, renderer, tuning, heightAt: groundAt, far: cam.camera.far });
  look.receiveShadows();
  const quality = createQualityGovernor(tuning.render);
  // The look lab: its own little scene for matching GMA's art style.
  const lab = createLookLab({ renderer, tuning, defaults: tuningDefaults, showError });
  // Ski tracks, landing puffs, camera shake and sounds.
  const feel = createFeel({
    scene, tuning, spray, camera: cam, sounds: createSounds(tuning),
    groundAt, grooves: snow.grooves(),
  });
  if (new URLSearchParams(location.search).has('probe')) /** @type {any} */ (window).__probeFeel = feel;
  const controls = noInput();
  const savePrefs = () => saveCameraPrefs({ view: cam.view, zoom: cam.zoom });
  const camButton = createCameraButton({
    getView: () => cam.view,
    onPress() {
      cam.setView(cam.view === 'mountain' ? 'chase' : 'mountain');
      savePrefs();
    },
  });
  // GMA's zoom: tapping the skier toggles the camera distance (and isn't a pole push).
  poles.setTapFilter((x, y) => {
    if (!cam.tapHitsSkier(x, y, skier.mesh.position)) return false;
    cam.toggleZoom();
    savePrefs();
    return true;
  });

  // Rewind: history of the run, and the quick reverse playback.
  const history = createRewindHistory(tuning.rewind);
  /** @type {import('./skier/physics.js').SkierState[]} snapshots being played back, newest first */
  let playback = [];
  let playbackTime = 0;
  let lastGrade = '–';
  const popup = createLandingPopup(tuning);
  const tracker = createTrickTracker(tuning, () => slope.shape.rails || []);
  /** Clears the run's history, popups and trick tracking (after a lift ride or a teleport). */
  function resetRun() {
    menus.keeper.resetRun();
    history.clear();
    playback = [];
    popup.hide();
    tracker.cancel();
    poles.cancelAll();
    feel.reset();
  }
  let mapOpen = false;
  const play = mountain ? setupMountainPlay({
    world: mountain, skier, tuning, canvas, resetRun,
    onMapToggle(open) {
      mapOpen = open;
      document.documentElement.classList.toggle('map-open', open);
      poles.cancelAll();
    },
  }) : null;
  /** @type {HTMLElement} */ (document.getElementById('map-btn')).style.display = play ? 'flex' : 'none';
  if (play && new URLSearchParams(location.search).has('probe')) /** @type {any} */ (window).__probePlay = play;

  createRewindButton(() => {
    if (play?.busy) return;
    poles.cancelAll();
    popup.hide();
    tracker.cancel();
    // Tapping again during playback carries on further back from where it has got to.
    const shown = playbackFrame(playbackTime, tuning.rewind.playbackTime, playback.length);
    const before = playback.length ? playback.slice(shown.index) : [];
    const more = history.rewind(tuning.rewind.seconds);
    if (!more.length) return;
    feel.reset();
    playback = before.length ? before.concat(more.slice(1)) : more;
    playbackTime = 0;
  });

  /** @param {number} frameTime */
  function stepPlayback(frameTime) {
    playbackTime += frameTime;
    const f = playbackFrame(playbackTime, tuning.rewind.playbackTime, playback.length);
    skier.restore(playback[f.index], true);
    if (f.done) {
      playback = [];
      playbackTime = 0;
    }
  }

  function backToTop() {
    play?.cancelRide();
    play?.map.setOpen(false);
    slope.prepare(slope.start.x, slope.start.z);
    skier.backToTop();
    history.clear();
    playback = [];
    popup.hide();
    tracker.cancel();
    feel.reset();
    feel.clearTracks();
    spray.clear();
    menus.keeper.resetRun();
    cam.snap();
  }

  /**
   * Trick scores, landing grades and crashes pop up on screen.
   * @param {import('./tricks/tracker.js').TrickEvent | null} ev
   * @param {string[]} beaten best scores just beaten
   */
  function showEvents(ev, beaten) {
    const s = skier.state;
    const time = tuning.landing.popupTime;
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
  }
  const tuningPanel = createTuningPanel({
    tuning, defaults: tuningDefaults, ranges, groupLabels, version: VERSION,
    onSlopeChange() {
      slope.rebuild();
      backToTop();
    },
    onBackToTop: backToTop,
  });

  const overlay = createDebugOverlay({
    version: VERSION,
    updatesPerSecond: tuning.debug.overlayUpdatesPerSecond,
    innerMinShortSide: tuning.layout.innerMinShortSide,
    extra() {
      const s = skier.state;
      return (mountain && play ? `${mountain.debugLine()}\n${play.debugLine()}\n` : 'world    test slope\n') +
        `speed    ${(s.speed * 3.6).toFixed(0)} km/h  skid ${(s.skid * 100).toFixed(0)}%\n` +
        `air      ${s.airborne ? 'flying' : 'snow'} ${s.airTime.toFixed(2)} s  pop ${s.lastPopTiming.toFixed(2)}\n` +
        `trick    ${s.airClass}${s.airStyle ? ' ' + s.airStyle : ''}${s.switch ? '  SWITCH' : ''}${s.press > 0 ? '  press' : ''}  score ${tracker.total}\n` +
        `landing  ${lastGrade}${s.lastErrors ? `  tilt ${s.lastErrors.tiltDeg.toFixed(0)}° yaw ${s.lastErrors.yawDeg.toFixed(0)}°` : ''}\n` +
        `rewind   ${history.seconds.toFixed(1)} s saved\n` +
        `poles    L ${poles.status.left}  R ${poles.status.right}\n` +
        `camera   ${cam.view} ${cam.zoom}\n` +
        `draws    ${renderer.info.render.calls}  tris ${(renderer.info.render.triangles / 1000).toFixed(0)}k\n` +
        `quality  ${quality.describe()}`;
    },
  });
  const rotatePause = createRotatePause({ version: VERSION });
  /** @type {{ setPaused: (p: boolean) => void, redraw: () => void } | null} */
  let loop = null;
  /** Stops physics and drawing while the phone is sideways or the pause menu is open. */
  function applyPause() {
    const p = rotatePause.shown || menus.paused;
    if (p) poles.cancelAll();
    loop?.setPaused(p);
  }
  const menus = setupMenus({
    tuning, ranges, version: VERSION, cam, tuningPanel, play,
    onCameraChange() { savePrefs(); camButton.refresh(); },
    onRestart: backToTop,
    onPauseChange: applyPause,
    // Closing the lab goes back to the pause menu, over a fresh picture of the run.
    onLookLab() { lab.open(() => { menus.pause.set(true); loop?.redraw(); }); },
  });

  const screen = createScreen({ maxPixelRatio: tuning.render.maxPixelRatio, layout: tuning.layout });
  screen.onChange((info, prev) => {
    renderer.setPixelRatio(info.pixelRatio);
    renderer.setSize(info.width, info.height, false);
    cam.resize(info.width, info.height, info.layout);
    lab.resize(info);
    // The left and right poles meet at the fold on the inner screen sideways.
    poles.setSplit(info.fold && info.fold.axis === 'x' ? info.fold.position : info.width / 2);
    if (!prev || prev.layout !== info.layout) {
      overlay.cancelTouches();
      poles.cancelAll();
      play?.map.cancelTouches();
    }
    overlay.refresh(info);
    rotatePause.set(needsUpright(info.layout));
    applyPause();
    // Where the fold is, so menus can keep off it (css/menus.css).
    const root = document.documentElement.style;
    root.setProperty('--fold-x', (info.fold && info.fold.axis === 'x' ? info.fold.position : info.width / 2) + 'px');
    root.setProperty('--fold-y', (info.fold && info.fold.axis === 'y' ? info.fold.position : info.height / 2) + 'px');
    root.setProperty('--fold-gap', tuning.layout.foldClearance + 'px');
    loop?.redraw(); // the resize cleared the picture; redraw it under a pause
  });

  /** @type {import('./skier/physics.js').SkierState} */
  const rideView = /** @type {any} */ ({});
  let failed = false;
  loop = startLoop({
    stepsPerSecond: tuning.physics.stepsPerSecond,
    maxStepsPerFrame: tuning.physics.maxStepsPerFrame,
    maxFps: () => quality.fpsCap,
    step(dt) {
      if (failed) return;
      try {
        if (menus.starting || playback.length || mapOpen || lab.isOpen || play?.riding.lift) {
          poles.sample(controls); // swallow taps made during playback, the map or a ride
          play?.stepRide(dt);
          return;
        }
        skier.step(dt, poles.sample(controls));
        history.record(skier.state, dt);
        const ev = tracker.step(skier.state, dt);
        showEvents(ev, menus.keeper.step(ev, skier.state));
        feel.step(skier.state);
        play?.afterStep(dt);
      } catch (err) {
        failed = true;
        showError(err, 'physics');
      }
    },
    idle() {
      if (failed) return;
      try {
        screen.update();
      } catch (err) {
        failed = true;
        showError(err, 'screen');
      }
    },
    render(alpha, frameTime) {
      if (failed) return;
      try {
        if (lab.isOpen) {
          try { lab.render(frameTime); } catch (err) { showError(err, 'look lab'); lab.close(); }
          const change = quality.sample(frameTime, screen.info.pixelRatio, lab.blurOn);
          if (change === 'ratio') screen.setPixelCap(quality.cap);
          if (change === 'blur') { lab.setBlurAllowed(false); look.setBlurAllowed(false); }
          overlay.update(frameTime, screen.info);
          return;
        }
        if (play && mapOpen) {
          renderer.info.reset(); // the look counts its passes by hand
          play.map.render(renderer, screen.info.width, screen.info.height);
          overlay.update(frameTime, screen.info);
          return;
        }
        if (playback.length) stepPlayback(frameTime);
        skier.render(alpha, frameTime);
        play?.render();
        updateFigure();
        snow.update();
        spray.update(skier.mesh.position, skier.state, frameTime);
        // In a cabin the camera looks up at it from below, like GMA's gondola rides.
        const camState = play?.inCabin ? Object.assign(rideView, skier.state, { heading: skier.state.heading + Math.PI }) : skier.state;
        cam.update(skier.mesh.position, camState, frameTime);
        feel.render(skier.mesh.position, skier.state, frameTime, { skiing: !play?.riding.lift, playback: playback.length > 0 });
        slope.update(cam.camera.position.x, cam.camera.position.z, frameTime);
        look.update(cam.camera, skier.mesh.position, frameTime, screen.info.pixelRatio);
        look.render(cam.camera);
        const change = quality.sample(frameTime, screen.info.pixelRatio, look.blurOn);
        if (change === 'ratio') screen.setPixelCap(quality.cap);
        if (change === 'blur') look.setBlurAllowed(false);
        popup.setLive(skier.state.airborne ? tracker.current() : '');
        menus.hud.update(menus.keeper.run, poles.status);
        overlay.update(frameTime, screen.info);
      } catch (err) {
        failed = true; // stop the loop spamming the same error every frame
        showError(err, 'render');
      }
    },
  });
  screen.emit();
  if (new URLSearchParams(location.search).has('looklab')) lab.open();
  warmOfflineCache();
}

try { start(); } catch (err) { showError(err, 'start'); }
