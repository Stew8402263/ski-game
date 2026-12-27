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
import { loadBakes } from './world/mountain/bakes.js';
import { setupMountainPlay } from './game/mountain-play.js';
import { createLookSkier } from './look/skier-figure.js';
import { createPlume } from './look/plume.js';
import { createSnowSurface } from './look/snow.js';
import { createFeel } from './fx/feel.js';
import { createPress } from './fx/carve/press.js';
import { createCarve } from './fx/carve/index.js';
import { createContactShadows } from './look/contact/index.js';
import { createWireframe } from './look/wireframe.js';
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
import { setupMenus } from './game/menus.js';
import { createLookLab } from './looklab/look-lab.js';
import { loadGraphics, restartHere, takeResume } from './core/graphics.js';
import { createUpkeep } from './core/upkeep.js';
import { createRunEvents } from './core/run-events.js';
import { createMapPicture } from './core/map-picture.js';
import { takeLossRestart } from './core/context-loss.js';
import { setupProbe, applyView } from './core/probe.js';
import { createGraphicsTest } from './ui/graphics-test.js';

/**
 * The mountain, unless the address has ?testslope or building it fails.
 * @param {THREE.Scene} scene
 * @param {ReturnType<typeof createSnowSurface>} snow the ground's materials
 * @param {import('./core/graphics.js').Graphics} graphics
 */
function createWorld(scene, snow, graphics) {
  if (new URLSearchParams(location.search).has('testslope')) return { slope: createSlope(scene, tuning, snow.terrain), mountain: null };
  try {
    const mountain = createMountain(scene, tuning, snow, graphics);
    return { slope: mountain, mountain };
  } catch (err) {
    showError(err, 'the mountain (using the test slope instead)');
    return { slope: createSlope(scene, tuning, snow.terrain), mountain: null };
  }
}

function start() {
  setupAppShell();
  setupAudioUnlock();
  setupUpdateCheck({ version: VERSION });
  mergeSaved(tuning, loadSaved(), ranges);
  const graphics = loadGraphics(); // the graphics techniques' switches

  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('game'));
  // Everything is drawn off-screen first and only its last, flat pass lands here, so the screen itself needs no smoothing or depth.
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, powerPreference: 'high-performance' });

  // A broken shader would otherwise just draw nothing: show it in the red box.
  renderer.debug.onShaderError = (gl, program, vs, fs) => {
    const log = [gl.getProgramInfoLog(program), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)].filter(Boolean).join('\n');
    showError(new Error(`Shader error: ${log.slice(0, 600)}`), 'graphics');
  };

  const mapPicture = createMapPicture(renderer);
  const scene = new THREE.Scene();
  const press = createPress(); // where skis have pressed the snow down
  const snow = createSnowSurface(tuning, { press, graphics });
  const { slope, mountain } = createWorld(scene, snow, graphics);
  const groundAt = (/** @type {number} */ x, /** @type {number} */ z) => slope.shape.heightAt(x, z);
  slope.prepare(slope.start.x, slope.start.z);
  const { skier, updateFigure } = createLookSkier(scene, slope, tuning);
  /** A fixed camera for before/after pictures (test scripts only, see core/probe.js). @type {import('./core/probe.js').FixedView | null} */
  let fixedView = null;
  const spray = createPlume(scene, tuning, groundAt, graphics);
  const poles = createPoles(canvas, tuning);
  const cam = createCameraRig(slope, tuning, loadCameraPrefs());
  if (mountain) {
    cam.camera.far = tuning.mountain.viewDistance;
    cam.camera.updateProjectionMatrix();
  }
  // Light, sky, shadows, haze, falling snow, the edge blur and the colour grade.
  const look = createWorldLook({ scene, renderer, tuning, heightAt: groundAt, far: cam.camera.far, graphics });
  look.receiveShadows();
  if (mountain) look.useWorld(mountain); // sunbeams find the gaps between its trees
  // The look lab: its own little scene for matching GMA's art style.
  const lab = createLookLab({ renderer, tuning, defaults: tuningDefaults, showError });
  // Ski tracks, landing puffs, camera shake and sounds.
  const feel = createFeel({
    scene, tuning, spray, camera: cam, sounds: createSounds(tuning),
    groundAt, grooves: snow.grooves(),
  });
  const carve = createCarve({ renderer, tuning, tracks: feel.tracks, press });
  const contact = mountain ? createContactShadows({ scene, tuning, world: mountain }) : null;
  const wireframe = createWireframe(scene);
  look.adopt(); // everything that's drawn exists now
  const controls = noInput();
  const drawSize = new THREE.Vector2();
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
  const popup = createLandingPopup(tuning), events = createRunEvents(tuning, popup, skier);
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
      if (open) look.rest(); else mapPicture.free(); // only one big picture at a time
      poles.cancelAll();
    },
  }) : null;
  /** @type {HTMLElement} */ (document.getElementById('map-btn')).style.display = play ? 'flex' : 'none';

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
        `landing  ${events.lastGrade}${s.lastErrors ? `  tilt ${s.lastErrors.tiltDeg.toFixed(0)}° yaw ${s.lastErrors.yawDeg.toFixed(0)}°` : ''}\n` +
        `rewind   ${history.seconds.toFixed(1)} s saved\n` +
        `poles    L ${poles.status.left}  R ${poles.status.right}\n` +
        `camera   ${cam.view} ${cam.zoom}\n` +
        `draws    ${renderer.info.render.calls}  tris ${(renderer.info.render.triangles / 1000).toFixed(0)}k\n` +
        `quality  ${upkeep.quality.describe()}`;
    },
  });
  const rotatePause = createRotatePause({ version: VERSION });
  /** @type {{ setPaused: (p: boolean) => void, redraw: () => void } | null} */
  let loop = null;
  /** Stops physics and drawing while the phone is sideways, the pause menu is open, or there's nothing to draw with. */
  function applyPause() {
    const p = rotatePause.shown || menus.paused || upkeep.loss.lost;
    if (p) poles.cancelAll();
    loop?.setPaused(p);
  }
  const menus = setupMenus({
    tuning, ranges, version: VERSION, cam, tuningPanel, play,
    onCameraChange() { savePrefs(); camButton.refresh(); },
    onRestart: backToTop,
    onPauseChange: applyPause,
    // Closing the lab goes back to the pause menu, over a fresh picture of the run.
    onPauseHeld() { graphicsTest.open(); },
    onLookLab() { lab.open(() => { menus.pause.set(true); loop?.redraw(); }); },
  });

  const screen = createScreen({ maxPixelRatio: tuning.render.maxPixelRatio, layout: tuning.layout });
  // Quality levels, frame numbers, getting ready behind the start screen, and losing the graphics.
  const upkeep = createUpkeep({
    renderer, scene, tuning, graphics, version: VERSION, screen, look, lab, world: mountain ?? {}, skier,
    onHold() { applyPause(); loop?.redraw(); },
    onLate() { if (!menus.starting) menus.pause.set(true); },
  });
  // The hidden Graphics Test panel (hold the pause button).
  const graphicsTest = createGraphicsTest({
    version: VERSION, graphics, stats: upkeep.stats, describe: upkeep.describe,
    now: () => {
      const size = renderer.getDrawingBufferSize(drawSize);
      return {
        layout: screen.info.layout, res: `${size.x} × ${size.y} pixels`, ratio: screen.info.pixelRatio,
        draws: renderer.info.render.calls, tris: renderer.info.render.triangles, quality: upkeep.quality.describe(),
      };
    },
    onOpen() { poles.cancelAll(); },
    onChange: upkeep.changed,
    onRestart() { restartHere(skier.state); },
  });

  screen.onChange((info, prev) => {
    renderer.setDrawingBufferSize(info.width, info.height, info.pixelRatio); // in one go: each change remakes the picture
    upkeep.resized(info, prev);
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
  /** What's going on, for the frame numbers. */
  const now = { lift: false, view: '', playing: true };
  loop = startLoop({
    stepsPerSecond: tuning.physics.stepsPerSecond,
    maxStepsPerFrame: tuning.physics.maxStepsPerFrame,
    maxFps: () => upkeep.quality.fpsCap,
    step(dt) {
      if (failed) return;
      try {
        if (menus.starting || playback.length || mapOpen || lab.isOpen || graphicsTest.holding || play?.riding.lift) {
          poles.sample(controls); // swallow taps made during playback, the map or a ride
          if (!graphicsTest.holding) play?.stepRide(dt);
          return;
        }
        skier.step(dt, poles.sample(controls));
        history.record(skier.state, dt);
        const ev = tracker.step(skier.state, dt);
        events.show(ev, menus.keeper.step(ev, skier.state));
        feel.step(skier.state);
        play?.afterStep(dt);
      } catch (err) {
        failed = true;
        showError(err, 'physics');
      }
    },
    idle() {
      if (failed) return;
      upkeep.begin();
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
          upkeep.judge(frameTime);
          overlay.update(frameTime, screen.info);
          return;
        }
        if (play && mapOpen) {
          renderer.info.reset(); // the look counts its passes by hand
          mapPicture.render(() => play?.map.render(renderer, screen.info.width, screen.info.height));
          overlay.update(frameTime, screen.info);
          return;
        }
        if (playback.length) stepPlayback(frameTime);
        const waiting = graphicsTest.holding; // the skier waits while the panel is up
        skier.render(waiting ? 1 : alpha, frameTime);
        play?.render();
        updateFigure();
        snow.update();
        spray.update(skier.mesh.position, skier.state, waiting ? 0 : frameTime);
        // In a cabin the camera looks up at it from below, like GMA's gondola rides.
        const camState = play?.inCabin ? Object.assign(rideView, skier.state, { heading: skier.state.heading + Math.PI }) : skier.state;
        cam.update(skier.mesh.position, camState, frameTime);
        if (fixedView) applyView(cam.camera, fixedView);
        feel.render(skier.mesh.position, skier.state, frameTime, { skiing: !play?.riding.lift && !waiting, playback: playback.length > 0 });
        carve.update(skier.mesh.position, graphics.carve);
        slope.update(cam.camera, frameTime, skier.mesh.position);
        contact?.update(cam.camera, graphics.contact);
        wireframe.set(tuning.powder.wireframe >= 0.5);
        look.update(cam.camera, skier.mesh.position, frameTime, screen.info.pixelRatio);
        upkeep.draw(cam.camera);
        carve.count(); // drawing the world starts the count afresh
        popup.setLive(skier.state.airborne ? tracker.current() : '');
        menus.hud.update(menus.keeper.run, poles.status);
        overlay.update(frameTime, screen.info);
        now.lift = !!play?.riding.lift; now.view = cam.view; now.playing = !waiting && !menus.starting;
        upkeep.drawn(frameTime, now);
        graphicsTest.update(frameTime);
      } catch (err) {
        failed = true; // stop the loop spamming the same error every frame
        showError(err, 'render');
      }
    },
  });
  setupProbe({
    __probe: () => skier.state,
    __probeGround: groundAt,
    __probeCam: () => cam.camera,
    __probeView: (/** @type {typeof fixedView} */ v) => { fixedView = v; },
    __probeDraws: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles }),
    __probePoles: () => ({ ...poles.status, held: poles.held }),
    __probeTricks: () => ({ total: tracker.total, current: tracker.current() }),
    __probeQuality: () => ({ fpsCap: upkeep.quality.fpsCap, ...upkeep.quality.settings, blurOn: look.blurOn, pixels: renderer.getPixelRatio() }),
    __probeRenderer: renderer, __probeUpkeep: upkeep,
    __probeScene: scene,
    __probeFeel: feel, __probeCarve: carve,
    __probePlay: play,
    __lifts: mountain?.lifts,
  });
  screen.emit();
  // Back where you were after a Graphics Test switch rebuilt the world.
  const resume = takeResume();
  if (resume && play) {
    menus.skipStart();
    play.goTo(resume.x, resume.z);
    if (takeLossRestart()) menus.pause.set(true); else graphicsTest.open();
  }
  if (new URLSearchParams(location.search).has('looklab')) lab.open();
  warmOfflineCache();
}

try {
  await loadBakes(loadGraphics());
  start();
} catch (err) { showError(err, 'start'); }
