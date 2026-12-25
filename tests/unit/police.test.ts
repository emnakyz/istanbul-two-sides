import { describe, expect, it } from 'vitest';
import { ARREST_SECONDS, arrestTick, carsFor, escapeAfter, fineFor, raise, spawnAllowed, speeding } from '../../src/ai/wanted';

describe('wanted level', () => {
  it('only warns for a light bump', () => { expect(raise(0, 'car', 3)).toBe(0); expect(raise(0, 'car', 9)).toBe(1); });
  it('starts at one star for the road code and two for hitting somebody, never above five', () => { expect(raise(0, 'red', 10)).toBe(1); expect(raise(0, 'person', 4)).toBe(2); expect(raise(5, 'person', 4)).toBe(5); expect(raise(2, 'speed', 30)).toBe(2); });
  it('sends one to four cars and takes longer to shake off', () => { expect([0, 1, 2, 3, 4, 5].map(carsFor)).toEqual([0, 1, 2, 3, 4, 4]); expect(escapeAfter(5)).toBeGreaterThan(escapeAfter(1)); expect(fineFor(5)).toBeGreaterThan(fineFor(1)); });
  it('arrests only somebody who stands still next to the police', () => {
    let t = 0; for (let i = 0; i < 200; i++) t = arrestTick(t, true, 0, 1 / 60); expect(t).toBeGreaterThan(ARREST_SECONDS);
    for (let i = 0; i < 100; i++) t = arrestTick(t, true, 5, 1 / 60); expect(t).toBe(0); expect(arrestTick(0, false, 0, 1)).toBe(0);
  });
  it('calls only clearly too fast speeding', () => { expect(speeding(14, 14)).toBe(false); expect(speeding(25, 14)).toBe(true); });
  it('never lets a patrol appear near, in view or ahead', () => {
    expect(spawnAllowed(0, -120, 0, false)).toBe(true); expect(spawnAllowed(120, 0, 0, false)).toBe(true); expect(spawnAllowed(0, 120, 0, false)).toBe(false); expect(spawnAllowed(0, -60, 0, false)).toBe(false); expect(spawnAllowed(0, -120, 0, true)).toBe(false); expect(spawnAllowed(0, -300, 0, false)).toBe(false);
  });
});
