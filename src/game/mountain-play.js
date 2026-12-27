// What you do on the mountain beyond skiing: riding the gondola (ski into
// the bottom station, tap to skip), the piste map with "Go here", finding
// hidden spots, the credits screen, and remembering where you've been and
// your best jumps. main.js calls in here each physics step and each frame.
import { createRiding } from '../world/mountain/riding.js';
import { createMapModel } from '../world/mountain/map-model.js';
import {
  createExplored, loadExplored, saveExplored, loadRecords, saveRecords, recordJump, loadSecrets, saveSecrets,
} from '../world/mountain/explore.js';
import { createPisteMap } from '../ui/piste-map.js';
import { createCredits } from '../ui/credits.js';
import { toWorld } from '../world/mountain/layout.js';
import { pointAlong } from '../world/mountain/run-path.js';

/** Map cells are this many metres across (changing it forgets saved exploring). */
const EXPLORE_CELL = 16;
/** Seconds between saves of the explored map. */
const SAVE_EVERY = 5;
/** Seconds the "you found it" card stays up. */
const CARD_TIME = 5;

/** @typedef {ReturnType<typeof import('../world/mountain/mountain.js').createMountain>} Mountain */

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
 * @param {Mountain} o.world
 * @param {ReturnType<typeof import('../skier/skier.js').createSkier>} o.skier
 * @param {typeof import('../config/tuning.js').tuning} o.tuning
 * @param {HTMLCanvasElement} o.canvas
 * @param {() => void} o.resetRun clears rewind history, popups and trick tracking
 * @param {(open: boolean) => void} o.onMapToggle
 */
export function setupMountainPlay(o) {
  const { world, skier, tuning } = o;
  const riding = createRiding(world.lifts, tuning.mountain);
  const banner = /** @type {HTMLElement} */ (document.getElementById('ride-banner'));
  /** Seconds left of the card saying what you found. */
  let cardTime = 0;
  /** Hides the ride banner and your cabin. */
  const endRide = () => {
    banner.style.display = 'none';
    cardTime = 0;
    world.setRider(null);
  };
  const credits = createCredits();
  for (const el of document.querySelectorAll('.mountain-name')) el.textContent = world.layout.name;

  const hf = world.heightfield;
  const explored = createExplored({ xMin: hf.xMin, xMax: hf.xMax, zMin: hf.zMin, zMax: hf.zMax }, EXPLORE_CELL,
    world.paths.flatMap((p) => Array.from({ length: p.count }, (_, i) => ({ x: p.x[i], z: p.z[i] }))));
  loadExplored(explored);
  const records = loadRecords();
  const secrets = loadSecrets();
  const secretSpots = world.layout.secrets.map((d) => ({ ...d, ...toWorld(d.at) }));
  let saveTimer = 0;
  let dirty = false;
  /** @type {{ x: number, y: number, z: number } | null} */
  let takeoff = null;
  /** Rewind dropped you back in mid-air: that flight can't be measured. */
  let cutIn = false;

  const model = createMapModel(world);
  const map = createPisteMap({
    model,
    explored,
    labels: mapLabels(world, secrets),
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
    secrets,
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
      // Ride in a cabin on the up-going cable, 2.5 m to the side of the lift's middle line.
      const dx = lift.top.x - lift.bottom.x, dz = lift.top.z - lift.bottom.z;
      const L = Math.hypot(dx, dz) || 1;
      skier.hang(hangAt.x + (dz / L) * 2.5, hangAt.y, hangAt.z - (dx / L) * 2.5, Math.atan2(dx, -dz));
      if (arrived) {
        endRide();
        world.prepare(arrived.exit.x, arrived.exit.z);
        skier.teleport(arrived.exit.x, arrived.exit.z, arrived.exitHeading);
        o.resetRun();
      }
    },
    /**
     * After each skiing step: board the gondola, mark found places, keep records.
     * @param {number} dt
     */
    afterStep(dt) {
      const s = skier.state;
      const boarded = riding.check(s, dt);
      if (boarded) {
        cardTime = 0;
        showCard(banner, boarded.name, 'Tap anywhere to skip to the top.');
        o.resetRun();
        return;
      }
      if (explored.mark(s.x, s.z, tuning.mountain.exploreRadius)) dirty = true;
      for (const d of secretSpots) {
        if (secrets.has(d.id) || Math.hypot(s.x - d.x, s.z - d.z) > d.radius) continue;
        secrets.add(d.id);
        saveSecrets(secrets);
        showCard(banner, `You found ${d.name}!`, d.text);
        cardTime = CARD_TIME;
      }
      if (cardTime > 0 && (cardTime -= dt) <= 0) banner.style.display = 'none';
      saveTimer += dt;
      if (dirty && saveTimer > SAVE_EVERY) {
        saveExplored(explored);
        dirty = false;
        saveTimer = 0;
      }
      if (!s.airborne) cutIn = false;
      if (s.airborne && !takeoff && !cutIn) takeoff = { x: s.x, y: s.y, z: s.z };
      if (!s.airborne && takeoff) {
        if (s.landed && s.landed.grade !== 'Crash' && recordJump(records, takeoff, s)) saveRecords(records);
        takeoff = null;
      }
    },
    /** Rewind has started: the jump being measured no longer counts. */
    forgetJump() { takeoff = null; cutIn = true; },
    /** Cancels a ride (Rewind, back to top). */
    cancelRide() {
      if (!riding.lift) return;
      riding.cancel();
      endRide();
    },
    /** True while riding (the camera looks up at your cabin). */
    get inCabin() { return !!riding.lift; },
    /** Each frame: keeps your cabin around the (smoothly drawn) skier while riding. */
    render() {
      const lift = riding.lift;
      if (!lift) return;
      const p = skier.mesh.position;
      cabinAt.x = p.x; cabinAt.y = p.y + 3; cabinAt.z = p.z;
      world.setRider(cabinAt, Math.atan2(lift.top.x - lift.bottom.x, lift.top.z - lift.bottom.z));
    },
    /** For the debug overlay. */
    debugLine() {
      const s = skier.state;
      const lift = riding.lift ? `  riding ${riding.lift.name} ${(riding.progress * 100).toFixed(0)}%` : '';
      return `where    x ${s.x.toFixed(0)} z ${s.z.toFixed(0)} height ${s.y.toFixed(0)} m${lift}\n` +
        `found    ${(explored.fraction() * 100).toFixed(1)}%  hidden spots ${secrets.size}/${secretSpots.length}`;
    },
  };
}

/**
 * Names for the piste map, most important first. Hidden spots only appear once found.
 * @param {Mountain} world @param {Set<string>} secrets ids found
 * @returns {import('../ui/piste-map.js').MapLabel[]}
 */
function mapLabels(world, secrets) {
  const L = world.layout;
  const along = (/** @type {Mountain['paths'][number]} */ p) => [0.42, 0.3, 0.55, 0.2, 0.7].map((f) => pointAlong(p, p.length * f));
  const lift = world.lifts[0];
  const runs = world.paths.filter((p) => p.def.kind !== 'hidden');
  return [
    ...L.secrets.map((d) => ({ text: `★ ${d.name}`, cls: 'secret', spots: [toWorld(d.at)], show: () => secrets.has(d.id) })),
    ...runs.map((p) => ({ text: p.def.name, cls: `run ${p.def.kind}`, spots: along(p) })),
    { text: L.park.name, cls: 'place', spots: [90, 40, 150].map((d) => toWorld([L.park.start[0], L.park.start[1] + d])) },
    { text: lift.name, cls: 'lift', spots: [0.62, 0.5, 0.75, 0.35].map((f) => ({ x: lift.bottom.x + (lift.top.x - lift.bottom.x) * f, z: lift.bottom.z + (lift.top.z - lift.bottom.z) * f })) },
    ...L.junctions.map((j) => ({ text: j.name, cls: 'place', spots: [toWorld(j.at)] })),
    { text: L.buildings[0].name, cls: 'place', spots: [toWorld(L.buildings[0].at)] },
  ];
}
