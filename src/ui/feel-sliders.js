// The ten big movement sliders in the pause menu (Controls & feel), with
// Reset and Copy settings. Each is a plain word with 1 = as designed in the
// middle, shown as "Normal", "+15%" or "−10%". They change tuning.knobs live.
import { KNOBS } from '../config/tuning-feel-ranges.js';

/** A slider's value in plain words. @param {number} v 1 = as designed */
export function knobText(v) {
  const pct = Math.round((v - 1) * 100);
  return pct === 0 ? 'Normal' : pct > 0 ? `+${pct}%` : `−${-pct}%`;
}

/**
 * @param {object} o
 * @param {HTMLElement[]} o.lists where the sliders go, shared out evenly in order
 * @param {HTMLElement} o.resetBtn
 * @param {HTMLElement} o.copyBtn
 * @param {import('../config/tuning.js').tuning['knobs']} o.knobs changed live
 * @param {Record<string, [number, number, number, string]>} o.ranges
 * @param {() => void} o.onSave a slider was let go, or reset
 * @param {(done: () => void) => void} o.onCopy copy every changed number; call done when it worked
 */
export function createFeelSliders(o) {
  /** @type {(() => void)[]} */
  const refreshers = [];
  const each = Math.ceil(KNOBS.length / o.lists.length);
  KNOBS.forEach(([key, name, low, high], i) => {
    const [min, max, step] = o.ranges[`knobs.${key}`];
    const row = document.createElement('label');
    row.className = 'knob';
    const top = document.createElement('span');
    top.className = 'knob-top';
    const label = document.createElement('span');
    label.textContent = name;
    const value = document.createElement('span');
    value.className = 'knob-value';
    top.append(label, value);
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = String(min); slider.max = String(max); slider.step = String(step);
    slider.setAttribute('aria-label', name);
    const ends = document.createElement('span');
    ends.className = 'knob-ends';
    const lo = document.createElement('span'), hi = document.createElement('span');
    lo.textContent = low; hi.textContent = high;
    ends.append(lo, hi);
    row.append(top, slider, ends);
    const refresh = () => { slider.value = String(o.knobs[key]); value.textContent = knobText(o.knobs[key]); value.classList.toggle('changed', knobText(o.knobs[key]) !== 'Normal'); };
    slider.addEventListener('input', () => { o.knobs[key] = Number(slider.value); refresh(); });
    slider.addEventListener('change', o.onSave);
    refreshers.push(refresh);
    o.lists[Math.floor(i / each)].append(row);
  });
  const refresh = () => { for (const r of refreshers) r(); };
  o.resetBtn.addEventListener('click', () => {
    for (const [key] of KNOBS) o.knobs[key] = 1;
    refresh();
    o.onSave();
  });
  const copyLabel = o.copyBtn.textContent;
  o.copyBtn.addEventListener('click', () => o.onCopy(() => {
    o.copyBtn.textContent = 'Copied!';
    setTimeout(() => { o.copyBtn.textContent = copyLabel; }, 1500);
  }));
  refresh();
  return { refresh };
}
