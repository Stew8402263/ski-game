// Runs the game's pure physics on a press schedule. usage: node sim.mjs sched.json '{"turn.gentleRate":2}' [csv]
import fs from 'fs';
const R = new URL('../../../../src/', import.meta.url).href;
const { tuning, ranges } = await import(R + 'config/tuning.js');
const { mergeSaved } = await import(R + 'config/tuning-store.js');
const { createTerrainShape } = await import(R + 'world/terrain-shape.js');
const { createSkierState } = await import(R + 'motion/state.js');
const { stepSkier } = await import(R + 'motion/step.js');
const { noInput } = await import(R + 'motion/input.js');
const { classifyPole, combinePoles } = await import(R + 'input/gestures.js');
const [schedFile, over = '{}', csv] = process.argv.slice(2);
mergeSaved(tuning, { 'slope.gentleLength': 20, 'slope.mediumLength': 600, 'slope.rollerCount': 0, 'sim.startSpeed': 15, ...JSON.parse(over) }, ranges);
const sched = JSON.parse(fs.readFileSync(schedFile, 'utf8'));
const shape = createTerrainShape(tuning.slope);
const s = createSkierState(shape, 0, -5, tuning.sim.startSpeed);
const dt = 1 / 120, steps = Math.round((sched.at(-1).t + sched.at(-1).dur + 1.5) * 120);
// 1.5 s pre-roll like the browser recording
for (let i = 0; i < 180; i++) stepSkier(s, noInput(), shape, tuning, dt);
const h0 = (JSON.parse(over).startHeadingDeg ?? 72) * Math.PI / 180;
{ const v = s.speed; s.heading = h0; s.vx = Math.sin(h0) * v * Math.cos(0); s.vz = -Math.cos(h0) * v; }
const rows = [];
for (let i = 0; i < steps; i++) {
  const t = i * dt;
  const e = sched.find((e) => t >= e.t && t < e.t + e.dur);
  const actions = [];
  if (e) {
    const side = e.side === 'L' ? -1 : 1;
    actions.push(classifyPole(side, e.kind === 'sharp' ? side * 80 : 0, 0, t - e.t, tuning));
  }
  const inp = { ...noInput(), ...combinePoles(actions) };
  stepSkier(s, inp, shape, tuning, dt);
  if (i % 4 === 0) rows.push([t, s.x, s.z, s.vx, s.vz, s.speed, s.skid, s.heading, s.turnRate, e ? (e.side === 'L' ? -1 : 1) : 0, s.fallTimer, s.sideSpeed]);
}
const out = csv || '/dev/stdout';
fs.writeFileSync(out, 't,x,z,vx,vz,speed,skid,heading,turnRate,press,fall,side\n' + rows.map((r) => r.join(',')).join('\n'));
