// Sounds, all made in code from filtered noise and simple tones (no sound
// files) and kept quiet and natural: wind that rises with speed, the hiss of
// skis on firm snow, their hush in powder, the scrape of a slide or a hard
// stop, the hum of a rail, a soft thump on landing, the tick of a pole and a
// tumble on a crash. Nothing plays
// until the first tap has started the audio (see unlock.js). If the game stops
// drawing (paused, map open, app hidden) the loops fade out by themselves.
import { getAudioContext } from './unlock.js';
import { speedLevel, snowSounds, landingLoudness } from '../fx/feel-math.js';

/** Seconds the loops take to follow a change in speed. */
const SMOOTH = 0.08;

/**
 * @param {typeof import('../config/tuning.js').tuning} tuning
 */
export function createSounds(tuning) {
  /** @type {ReturnType<typeof build> | null} */
  let g = null;
  let lastUpdate = 0;
  const snow = { hiss: 0, hush: 0, scrape: 0 };

  /** @param {AudioContext} ctx */
  function build(ctx) {
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    // Two seconds of white noise, shared by every sound.
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    /** A looping noise source starting at `offset` seconds into the buffer. @param {number} offset */
    const loop = (offset) => {
      const src = ctx.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      src.start(0, offset);
      return src;
    };
    /** @param {BiquadFilterType} type @param {number} freq @param {number} q */
    const filter = (type, freq, q) => {
      const f = ctx.createBiquadFilter();
      f.type = type; f.frequency.value = freq; f.Q.value = q;
      return f;
    };
    const gain = (/** @type {number} */ v) => {
      const n = ctx.createGain();
      n.gain.value = v;
      return n;
    };

    // Wind: low rushing noise with slow gusts.
    const windFilter = filter('bandpass', 400, 0.6);
    const gust = gain(1);
    const windGain = gain(0);
    loop(0).connect(windFilter).connect(gust).connect(windGain).connect(master);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.17;
    const lfoDepth = gain(0);
    lfo.connect(lfoDepth).connect(gust.gain);
    lfo.start();
    // Firm snow: a bright hiss. Powder: a low, soft hush. Sliding: a rougher scrape.
    const skiSrc = loop(0.73);
    const carveFilter = filter('bandpass', 3000, 0.7);
    const carveGain = gain(0);
    skiSrc.connect(carveFilter).connect(carveGain).connect(master);
    const skidFilter = filter('bandpass', 900, 1.1);
    const skidGain = gain(0);
    skiSrc.connect(skidFilter).connect(skidGain).connect(master);

    const hushFilter = filter('lowpass', 500, 0.4);
    const hushGain = gain(0);
    skiSrc.connect(hushFilter).connect(hushGain).connect(master);
    // A rail or box: a thin, hollow hum with a little grit.
    const railFilter = filter('bandpass', 1500, 7);
    const railLow = filter('bandpass', 420, 4);
    const railGain = gain(0);
    skiSrc.connect(railFilter).connect(railGain);
    skiSrc.connect(railLow).connect(railGain);
    railGain.connect(master);

    return { hushFilter, hushGain, railFilter, railGain, ctx, master, noise, windFilter, windGain, lfoDepth, carveFilter, carveGain, skidFilter, skidGain, filter, gain };
  }

  /** Builds the sound graph once audio has been unlocked by a tap. */
  function ready() {
    if (g) return g.ctx.state === 'running' ? g : null;
    const ctx = getAudioContext();
    if (!ctx || ctx.state !== 'running') return null;
    g = build(ctx);
    return g;
  }

  /**
   * @param {AudioParam} param @param {number} value
   * @param {number} [smooth] seconds
   */
  function glide(param, value, smooth = SMOOTH) {
    if (!g) return;
    param.setTargetAtTime(value, g.ctx.currentTime, smooth);
  }

  /**
   * Follow the skier. Call once per drawn frame.
   * @param {import('../motion/state.js').SkierState} s
   * @param {boolean} skiing false on a lift (no ski sounds)
   */
  function update(s, skiing) {
    const a = ready();
    if (!a) return;
    lastUpdate = performance.now();
    const t = tuning.sound;
    glide(a.master.gain, t.enabled >= 0.5 ? t.volume : 0, 0.15);
    const speed3 = Math.hypot(s.vx, s.vy, s.vz);
    const wind = speedLevel(speed3, t.windFrom, t.windFull, t.windCurve);
    glide(a.windGain.gain, wind * t.wind);
    glide(a.windFilter.frequency, 250 + 1100 * wind);
    glide(a.lfoDepth.gain, wind * t.windGusts * 0.8, 0.3);
    const onSnow = skiing && !s.airborne && s.rail < 0 && s.fallTimer <= 0;
    if (onSnow) snowSounds(s, t, snow); else snow.hiss = snow.hush = snow.scrape = 0;
    glide(a.carveGain.gain, snow.hiss * t.carve);
    glide(a.carveFilter.frequency, 1700 + 2300 * snow.hiss);
    glide(a.hushGain.gain, snow.hush * t.powder);
    glide(a.hushFilter.frequency, 260 + 420 * snow.hush);
    glide(a.skidGain.gain, snow.scrape * t.skid);
    glide(a.skidFilter.frequency, 600 + 700 * snow.scrape - 250 * s.powder);
    const rail = skiing && s.rail >= 0 ? speedLevel(s.speed, 0.5, 16, 0.7) : 0;
    glide(a.railGain.gain, rail * t.rail);
    glide(a.railFilter.frequency, 1100 + 900 * rail);
  }

  /**
   * A short burst of filtered noise.
   * @param {number} at start time @param {number} length seconds
   * @param {number} freq lowpass cutoff @param {number} volume
   */
  function noiseHit(at, length, freq, volume) {
    if (!g) return;
    const src = g.ctx.createBufferSource();
    src.buffer = g.noise;
    const f = g.filter('lowpass', freq, 0.8);
    const env = g.gain(0);
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(volume, at + 0.008);
    env.gain.exponentialRampToValueAtTime(0.001, at + length);
    src.connect(f).connect(env).connect(g.master);
    src.start(at, Math.random() * 1.5, length + 0.05);
  }

  /**
   * A falling low tone, the body of a thump.
   * @param {number} at @param {number} from Hz @param {number} to Hz
   * @param {number} length seconds @param {number} volume
   */
  function drop(at, from, to, length, volume) {
    if (!g) return;
    const osc = g.ctx.createOscillator();
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + length);
    const env = g.gain(0);
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(volume, at + 0.01);
    env.gain.exponentialRampToValueAtTime(0.001, at + length);
    osc.connect(env).connect(g.master);
    osc.start(at);
    osc.stop(at + length + 0.05);
  }

  /** True when a one-off sound may play. */
  const mayPlay = () => ready() !== null && tuning.sound.enabled >= 0.5;

  /** Skis coming down. @param {number} impact speed into the slope, m/s @param {number} [powder] 0..1 softer and duller */
  function landing(impact, powder = 0) {
    if (!mayPlay() || !g || impact < 0.8) return;
    const v = landingLoudness(impact) * tuning.sound.landing, now = g.ctx.currentTime, soft = 1 - 0.4 * powder;
    noiseHit(now, 0.16 + 0.12 * powder, 900 - 500 * powder, 0.7 * v); // the crunch of snow
    drop(now, 100, 45, 0.2, 0.8 * v * soft); // the thud
  }

  /** Skis touching down on a rail or box. */
  function tap() {
    if (!mayPlay() || !g) return;
    const v = tuning.sound.landing, now = g.ctx.currentTime;
    drop(now, 520, 300, 0.09, 0.16 * v);
    noiseHit(now, 0.05, 2600, 0.25 * v);
  }

  /** A pole tip going into the snow. */
  function push() {
    if (!mayPlay() || !g) return;
    const v = tuning.sound.push, now = g.ctx.currentTime;
    noiseHit(now, 0.05, 3200, 0.35 * v); // the tick
    noiseHit(now + 0.05, 0.16, 1100, 0.3 * v); // and the shove
  }

  /** @param {number} strength 0..1 */
  function crash(strength) {
    const t = tuning.sound;
    if (!ready() || t.enabled < 0.5 || !g) return;
    const v = strength * t.crash;
    const now = g.ctx.currentTime;
    noiseHit(now, 0.9, 700, 0.8 * v); // sliding through the snow
    [0, 0.17, 0.38, 0.62].forEach((dt, i) => {
      const k = 1 - i * 0.2;
      drop(now + dt, 95, 40, 0.2, v * k);
      noiseHit(now + dt, 0.15, 1300, 0.6 * v * k);
    });
  }

  // Fade the loops out whenever the game stops drawing (pause, map, hidden).
  setInterval(() => {
    if (g && performance.now() - lastUpdate > 250) glide(g.master.gain, 0, 0.05);
  }, 200);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && g) g.master.gain.setValueAtTime(0, g.ctx.currentTime);
  });

  return { update, landing, crash, tap, push };
}
