import { describe, expect, it } from 'vitest';
import { ShopFronts, shopWindows } from '../../src/ai/pedestrians';
import { placeLots } from '../../src/world/lots';
import { RoadNetwork } from '../../src/world/roads';

const lots = placeLots(new RoadNetwork()), fronts = new ShopFronts(lots);
/** A call looks at one new house at most: ask until all houses around are known. */
const gaze = (x: number, z: number): number | null => { let r: number | null = null; for (let i = 0; i < 8; i++) r = fronts.gaze(x, z); return r; };
/** Points `out` metres off the front of a landmark of this place and yaw, spread along it. */
const along = (x: number, z: number, yaw: number, out: number, half: number): [number, number][] => Array.from({ length: 2 * half + 1 }, (_, i) => [x + Math.sin(yaw) * out + Math.cos(yaw) * (i - half), z + Math.cos(yaw) * out - Math.sin(yaw) * (i - half)]);

describe('window shopping', () => {
  it('does not stop at the school fence of İstiklal or at the palace garden wall', () => {
    // Galatasaray Lisesi, where somebody was seen studying the wall, and the wall of Dolmabahçe
    for (const [x, z] of [[-3001.7, -1253.2], ...along(-2984.3, -1259.5, -1.79, 15, 10), ...along(-2567, -1146, 1.159, 14, 30)] as const) expect(gaze(x, z), `${x} ${z}`).toBeNull();
  });
  it('stops in front of a shop window and faces it within 20 degrees', () => {
    let tried = 0;
    for (const region of ['istiklal', 'kadikoy', 'pendik']) {
      for (const lot of lots.filter((l) => l.region === region && l.shop && !l.back).slice(0, 6)) for (const w of shopWindows(lot).slice(0, 2)) {
        const x = w.x + w.nx * 2.5 + w.nz * 0.4, z = w.z + w.nz * 2.5 - w.nx * 0.4, yaw = gaze(x, z); tried++;
        expect(yaw, `${region} ${x} ${z}`).not.toBeNull();
        const into = Math.atan2(-w.nx, -w.nz); expect(Math.abs(Math.atan2(Math.sin(yaw! - into), Math.cos(yaw! - into)))).toBeLessThan(Math.PI / 9 + 1e-6);
      }
    }
    expect(tried).toBeGreaterThan(12);
  });
  it('has no window in a house without a shop', () => { expect(shopWindows(lots.find((l) => !l.shop)!)).toEqual([]); });
});
