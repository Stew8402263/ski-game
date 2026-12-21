// What you do on Snowbird beyond skiing: riding lifts (ski into a bottom
// station, tap to skip; the Peruvian Tunnel goes dark inside), the piste map with "Go here", the credits screen,
// and remembering where you've been and your best jumps. main.js calls in
// here each physics step and each frame.
import { createRiding } from '../world/snowbird/riding.js';
import { createMapModel } from '../world/snowbird/map-model.js';
import {
  createExplored, loadExplored, saveExplored, loadRecords, saveRecords, recordJump,
} from '../world/snowbird/explore.js';
import { createPisteMap } from '../ui/piste-map.js';
import { createCredits } from '../ui/credits.js';
import { Y_OFFSET } from '../world/snowbird/snowbird.js';

/** Map cells are this many metres across (changing it forgets saved exploring). */
const EXPLORE_CELL = 48;
/** Seconds between saves of the explored map. */
const SAVE_EVERY = 5;

/** @typedef {ReturnType<typeof import('../world/snowbird/snowbird.js').createSnowbird>} Snowbird */

/**
 * Fills a tip card: a yellow serif title over a line of white text.
 * @param {HTMLElement} el @param {string} title @param {string} text
 */
function showCard(el, title, text) {
  const t = document.createElement('div');
  t.className = 'card-title';
  t.textContent = title;
  const b = document.createElement('div');
  b.className = 'card-text';
  b.textContent = text;
  el.replaceChildren(t, b);
  el.style.display = 'block';
}

/**
 * @param {object} o
 * @param {Snowbird} o.world
 * @param {ReturnType<typeof import('../skier/skier.js').createSkier>} o.skier
 * @param {typeof import('../config/tuning.js').tuning} o.tuning
 * @param {HTMLCanvasElement} o.canvas
 * @param {() => void} o.resetRun clears rewind history, popups and trick tracking
 * @param {(open: boolean) => void} o.onMapToggle
 */
export function setupSnowbirdPlay(o) {
  const { world, skier, tuning } = o;
  const riding = createRiding(world.lifts, tuning.snowbird);
  const banner = /** @type {HTMLElement} */ (document.getElementById('ride-banner'));
  const shade = /** @type {HTMLElement} */ (document.getElementById('tunnel-shade'));
  /** Hides the ride banner, your cabin and the tunnel's darkness. */
  const endRide = () => {
    banner.style.display = 'none';
    shade.style.display = 'none';
    world.setRider(null);
  };
  const credits = createCredits(world.map.credits);

  const hf = world.heightfield;
  const explored = createExplored({ xMin: hf.xMin, xMax: hf.xMax, zMin: hf.zMin, zMax: hf.zMax }, EXPLORE_CELL);
  loadExplored(explored);
  const records = loadRecords();
  let saveTimer = 0;
  let dirty = false;
  /** @type {{ x: number, y: number, z: number } | null} */
  let takeoff = null;

  const model = createMapModel(world.heightfield, world.colorAt, world.lifts, world.map.runs);
  const map = createPisteMap({
    model,
    explored,
    lifts: world.lifts,
    where: () => skier.state,
    records: () => records,
    onGo: (x, z) => goTo(x, z),
    onToggle: o.onMapToggle,
    onCredits: () => credits.show(),
  });

  // A tap anywhere during a ride skips to the top.
  o.canvas.addEventListener('pointerdown', () => { if (riding.lift) riding.skip(); });

  const hangAt = { x: 0, y: 0, z: 0 };
  const cabinAt = { x: 0, y: 0, z: 0 };

  /** Puts the skier at a spot, facing downhill. @param {number} x @param {number} z */
  function goTo(x, z) {
    riding.cancel();
    endRide();
    const n = world.shape.normalAt(x, z, { x: 0, y: 1, z: 0 });
    const heading = Math.hypot(n.x, n.z) > 0.02 ? Math.atan2(n.x, -n.z) : skier.state.heading;
    world.prepare(x, z);
    skier.teleport(x, z, heading);
    takeoff = null;
    o.resetRun();
  }

  return {
    riding,
    goTo,
    map,
    explored,
    records,
    /** Opens the credits screen. */
    showCredits() { credits.show(); },
    /** True while the run is on hold (riding a lift or looking at the map). */
    get busy() { return !!riding.lift || map.open; },
    /**
     * One physics step while riding: hangs the skier from the cable.
     * @param {number} dt
     */
    stepRide(dt) {
      const lift = riding.lift;
      if (!lift) return;
      const arrived = riding.advance(dt, hangAt);
      // Ride in a cabin on the up-going cable, 2.5 m to the side of the lift's
      // middle line, or stand in the middle of a belt.
      const dx = lift.top.x - lift.bottom.x, dz = lift.top.z - lift.bottom.z;
      const L = Math.hypot(dx, dz) || 1;
      const heading = Math.atan2(dx, -dz);
      const off = lift.style === 'cable' ? 2.5 : 0;
      skier.hang(hangAt.x + (dz / L) * off, hangAt.y, hangAt.z - (dx / L) * off, heading);
      if (arrived) {
        endRide();
        world.prepare(arrived.exit.x, arrived.exit.z);
        skier.teleport(arrived.exit.x, arrived.exit.z, arrived.exitHeading);
        o.resetRun();
      }
    },
    /**
     * After each skiing step: board lifts, mark found places, keep records.
     * @param {number} dt
     */
    afterStep(dt) {
      const s = skier.state;
      const boarded = riding.check(s, dt);
      if (boarded) {
        showCard(banner, boarded.name, boarded.style === 'tunnel'
          ? 'Through the ridge to Mineral Basin. Tap to skip.'
          : 'Tap anywhere to skip to the top.');
        o.resetRun();
        return;
      }
      if (explored.mark(s.x, s.z, tuning.snowbird.exploreRadius)) dirty = true;
      saveTimer += dt;
      if (dirty && saveTimer > SAVE_EVERY) {
        saveExplored(explored);
        dirty = false;
        saveTimer = 0;
      }
      if (s.airborne && !takeoff) takeoff = { x: s.x, y: s.y, z: s.z };
      if (!s.airborne && takeoff) {
        if (s.landed && s.landed.grade !== 'Crash' && recordJump(records, takeoff, s)) saveRecords(records);
        takeoff = null;
      }
    },
    /** Cancels a ride (Rewind, back to top). */
    cancelRide() {
      if (!riding.lift) return;
      riding.cancel();
      endRide();
    },
    /** True while riding a cable lift (the camera looks up at your cabin). */
    get inCabin() { return riding.lift?.style === 'cable'; },
    /** Each frame: keeps your cabin around the (smoothly drawn) skier while riding, and darkens the tunnel. */
    render() {
      const lift = riding.lift;
      if (!lift) return;
      if (lift.style === 'tunnel') {
        const dark = riding.darkness;
        shade.style.display = dark > 0 ? 'block' : 'none';
        shade.style.opacity = dark.toFixed(3);
      }
      if (lift.style !== 'cable') return;
      const p = skier.mesh.position;
      cabinAt.x = p.x; cabinAt.y = p.y + 3; cabinAt.z = p.z;
      world.setRider(cabinAt, Math.atan2(lift.top.x - lift.bottom.x, lift.top.z - lift.bottom.z));
    },
    /** For the debug overlay. */
    debugLine() {
      const s = skier.state;
      const lift = riding.lift ? `  riding ${riding.lift.name} ${(riding.progress * 100).toFixed(0)}%` : '';
      return `where    x ${s.x.toFixed(0)} z ${s.z.toFixed(0)} alt ${(s.y + Y_OFFSET).toFixed(0)} m${lift}\n` +
        `found    ${(explored.fraction() * 100).toFixed(1)}%`;
    },
  };
}
