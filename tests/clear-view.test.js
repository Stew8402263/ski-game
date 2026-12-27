import { describe, it, expect } from 'vitest';
import { inTheWay } from '../src/world/mountain/dressing/clear-view.js';

const eye = { x: 0, y: 5, z: 10 }, skier = { x: 0, y: 1, z: 0 };
const share = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z, reach = 2) => inTheWay(eye, skier, x, y, z, reach, 1.5);

describe('rocks between the camera and the skier', () => {
  it('are in the way on the line between them', () => expect(share(0, 3, 6)).toBeLessThan(1));
  it('are in the way when the camera is inside them', () => expect(share(0.5, 5, 10.5)).toBeLessThan(1));
  it('are not when well to the side, or behind the camera', () => {
    expect(share(5, 3, 6)).toBeGreaterThan(1);
    expect(share(0, 5, 14)).toBeGreaterThan(1);
  });
  it('always show beside and past the skier', () => {
    expect(share(0, 1, 2)).toBe(Infinity);
    expect(share(0, 1, -5)).toBe(Infinity);
  });
});
