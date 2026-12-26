// Gives each off-run line the theme its ground suits best, so the mountain
// gets a glade line, a powder bowl, a rock garden and a deep forest, not ten
// of the same.

/** @typedef {import('./survey.mjs').Survey} Survey */

/** What to hand out, the most important first. */
const WANTED = ['glades', 'bowl', 'rocks', 'forest', 'glades', 'mixed', 'bowl', 'rocks', 'forest', 'mixed'];

/** How well ground suits a theme, by its average steepness (degrees), snow (m), height (m) and hollowness (m). @type {Record<string, (g: { steep: number, snow: number, high: number, hollow: number, length: number }) => number>} */
const SUITS = {
  glades: (g) => 1.5 - Math.abs(g.steep - 31) / 10 + g.snow * 0.4 + g.length / 400 - Math.max(0, g.high - 185) / 20,
  bowl: (g) => g.snow * 1.3 + g.hollow * 0.5 - Math.max(0, g.steep - 34) / 8,
  rocks: (g) => 1.6 - g.snow * 1.4 + (g.steep - 30) / 14,
  forest: (g) => 1.2 - Math.max(0, g.high - 130) / 50 + g.snow * 0.5 - Math.max(0, g.steep - 38) / 6,
  mixed: () => 0,
};

/** Share of track b that runs within 70 m of track a. @param {number[]} a @param {number[]} b x, z pairs */
function beside(a, b) {
  let n = 0;
  for (let i = 0; i < b.length; i += 2) for (let j = 0; j < a.length; j += 2) if (Math.hypot(a[j] - b[i], a[j + 1] - b[i + 1]) < 70) { n++; break; }
  return n / (b.length / 2);
}

/** @param {Survey} S @param {import('./explore.mjs').Track[]} tracks @returns {import('./tiles.mjs').ThemedLine[]} */
export function giveThemes(S, tracks) {
  const ground = tracks.map((t) => {
    let steep = 0, snow = 0, high = 0, hollow = 0, n = 0;
    for (let i = 0; i < t.points.length; i += 2) {
      const k = S.at(t.points[i], t.points[i + 1]);
      if (S.fixed[k] > 0) continue;
      steep += S.steep[k]; snow += S.snow[k]; high += S.high[k]; hollow += S.hollow[k]; n++;
    }
    return { steep: steep / n, snow: snow / n, high: high / n, hollow: hollow / n, length: t.free };
  });
  /** @type {string[]} */ const theme = tracks.map(() => '');
  /** @type {Record<string, number>} */ const used = {};
  for (const want of WANTED) {
    // Not the same as a line close by.
    const suits = (/** @type {number} */ i) => SUITS[want](ground[i]) - (tracks.some((q, k) => theme[k] === want && beside(q.points, tracks[i].points) > 0.25) ? 3 : 0);
    let best = -1;
    for (let i = 0; i < tracks.length; i++) if (!theme[i] && (best < 0 || suits(i) > suits(best))) best = i;
    if (best >= 0) theme[best] = want;
  }
  return tracks.map((t, i) => {
    const what = theme[i] || 'mixed';
    used[what] = (used[what] ?? 0) + 1;
    return { name: `${what} ${used[what]}`, theme: what, from: t.run, points: t.points };
  });
}
