import { describe, it, expect } from 'vitest';
// @ts-ignore Node's types aren't installed; vitest runs in Node so this works.
import { readFileSync } from 'node:fs';
import { parseVersion, compareVersions } from '../src/core/update-check.js';
import { VERSION } from '../src/core/version.js';

describe('parseVersion', () => {
  it('reads the real version file', () => {
    const text = readFileSync(new URL('../src/core/version.js', import.meta.url), 'utf8');
    expect(parseVersion(text)).toBe(VERSION);
  });
  it('returns null when there is no version', () => {
    expect(parseVersion('export const OTHER = 1;')).toBeNull();
  });
});

describe('compareVersions', () => {
  it('spots a newer version', () => {
    expect(compareVersions('0.2.1', '0.2.0')).toBeGreaterThan(0);
    expect(compareVersions('0.10.0', '0.9.9')).toBeGreaterThan(0);
    expect(compareVersions('1.0', '0.9.9')).toBeGreaterThan(0);
  });
  it('treats equal versions as equal', () => {
    expect(compareVersions('0.2.0', '0.2.0')).toBe(0);
    expect(compareVersions('0.2', '0.2.0')).toBe(0);
  });
  it('spots an older version', () => {
    expect(compareVersions('0.1.9', '0.2.0')).toBeLessThan(0);
  });
});
