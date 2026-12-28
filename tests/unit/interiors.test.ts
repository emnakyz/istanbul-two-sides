import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { INTERIORS, ROOM } from '../../src/world/interiors';
import { PERA, SHOPS, interiorUV } from '../../src/world/signs';

const DIR = 'public/textures/interiors/', kind = (name: string): string | undefined => [...SHOPS, ...PERA].find((s) => s.name === name)?.kind;

describe('shop interiors', () => {
  it('have one picture each, small enough to follow after the start', () => {
    for (const k of INTERIORS) expect(existsSync(`${DIR}${k}.webp`), k).toBe(true);
    const files = readdirSync(DIR); expect(files).toHaveLength(INTERIORS.length); expect(files.reduce((s, f) => s + statSync(DIR + f).size, 0)).toBeLessThan(2.5e6);
  });
  it('are uploaded through three.js: settings of the graphics card changed behind its back turned flags and signs upside down', () => {
    const raw = (readdirSync('src', { recursive: true }) as string[]).filter((f) => f.endsWith('.ts') && /(?<!state)\.pixelStorei\(/.test(readFileSync(`src/${f}`, 'utf8'))); expect(raw).toEqual([]);
  });
  it('match the sign above the window', () => {
    expect([['SAHİL BALIKÇISI', 'fish'], ['BEREKET DÖNER', 'doner'], ['BEYOĞLU LOKUMCUSU', 'sweets'], ['Tünel Müzikevi', 'music'], ['ANADOLU HALI', 'carpet'], ['TELEFONCU CAN', 'phone']].filter(([n, k]) => kind(n!) !== k)).toEqual([]);
  });
  it('are cropped, not squeezed, and stay inside their own cell', () => {
    for (const k of INTERIORS) {
      const [a, b, c, d] = interiorUV(k);
      for (const [w, h] of [[1.9, 3.4], [4.8, 2.83], [8, 4.7], [5, 1.6]] as const) for (const at of [0, 0.4, 1]) {
        const [x0, y0, x1, y1] = interiorUV(k, w, h, at); expect(x0).toBeGreaterThanOrEqual(a - 1e-9); expect(x1).toBeLessThanOrEqual(c + 1e-9); expect(y0).toBe(b); expect(y1).toBeLessThanOrEqual(d + 1e-9);
        const across = w / ((x1 - x0) / (c - a)) / ROOM.width, up = h / ((y1 - y0) / (d - b)) / ROOM.height; expect(across / up).toBeCloseTo(1, 1);
      }
    }
  });
});
