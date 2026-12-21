// Fills a "Your bests" card (start screen and pause menu) with label and value rows.

/**
 * @param {HTMLElement} list the card's .bests-list
 * @param {Array<[string, string]>} lines from bestsLines in save/bests.js
 */
export function fillBests(list, lines) {
  const rows = lines.map(([label, value]) => {
    const row = document.createElement('div');
    row.className = 'best-row';
    const l = document.createElement('span');
    l.className = 'best-label';
    l.textContent = label;
    const v = document.createElement('span');
    v.className = 'best-value';
    v.textContent = value;
    row.append(l, v);
    return row;
  });
  list.replaceChildren(...rows);
}
