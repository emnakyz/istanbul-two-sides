import { describe, expect, it } from 'vitest';
import { catGeometry } from '../../src/ai/catModel';
import { Colony, MAX_CATS, REACH, catHomes, type CatWorld, type Walker } from '../../src/ai/cats';
import { windowYaw } from '../../src/ai/pedestrians';
import { RoadNetwork } from '../../src/world/roads';

/** Flat ground with a wall at x = 3. */
const world: CatWorld = { height: () => 0, free: (x) => x < 3 };
const homes = Array.from({ length: 30 }, (_, i) => ({ x: 0, z: i * 3, dir: 0 }));
const unseen = (): boolean => false;
const run = (c: Colony, seconds: number, player: Walker | null, check?: () => void): void => { for (let i = 0; i < seconds * 60; i++) { c.step(1 / 60, 0, 0, player, [], unseen); check?.(); } };
const one = (): Colony => { const c = new Colony([{ x: 0, z: 0, dir: 0 }], world); run(c, 0.1, null); c.cats[0]!.friendly = true; return c; };

describe('cats', () => {
  it('keeps at most ten, all near', () => {
    const c = new Colony(homes, world); run(c, 2, null);
    expect(c.cats.length).toBe(MAX_CATS);
    for (const q of c.cats) expect(Math.hypot(q.x, q.z)).toBeLessThan(REACH);
    c.step(1 / 60, 500, 500, null, [], unseen); expect(c.cats.length).toBe(0);
  });
  it('strolls without going through a wall', () => {
    const c = new Colony([{ x: 2.5, z: 0, dir: Math.PI / 2 }], world); let walked = 0;
    run(c, 200, null, () => { for (const q of c.cats) { expect(q.x).toBeLessThan(3); if (q.v > 0.3) walked++; } });
    expect(walked).toBeGreaterThan(0);
  });
  it('trots away from a runner', () => {
    const c = one(), q = c.cats[0]!, p = { x: q.x - 2, z: q.z, speed: 4 };
    run(c, 2, p); expect(Math.hypot(q.x - p.x, q.z - p.z)).toBeGreaterThan(3); expect(q.x).toBeLessThan(3);
  });
  it('comes to somebody who stands quietly, and never into the legs', () => {
    const c = one(), q = c.cats[0]!, p = { x: q.x - 4, z: q.z, speed: 0 };
    let nearest = Infinity; run(c, 12, p, () => { nearest = Math.min(nearest, Math.hypot(q.x - p.x, q.z - p.z)); });
    expect(nearest).toBeLessThan(0.75); expect(nearest).toBeGreaterThan(0.33);
  });
  it('has homes in the lanes', () => { expect(catHomes(new RoadNetwork(), []).length).toBeGreaterThan(20); });
  it('stays within the triangle budget', () => {
    const g = catGeometry(), per = { body: 1, head: 1, upper: 4, lower: 4, tail: 3 };
    let n = 0; for (const [k, v] of Object.entries(per)) n += (g[k as keyof typeof per].index!.count / 3) * v;
    expect(n).toBeLessThan(960);
  });
});

describe('window shopping', () => {
  it('faces the house front beside the walker, and nothing where there is none', () => {
    // walking north (+z) with a house to the east (x > 2)
    const yaw = windowYaw((x) => x > 2, 0, 0, 0, 1)!; expect(Math.sin(yaw)).toBeCloseTo(1); expect(windowYaw(() => false, 0, 0, 0, 1)).toBeNull();
  });
});
