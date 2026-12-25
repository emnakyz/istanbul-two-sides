import { expect, it } from 'vitest';
import { CHUNK, LANDMARKS, heightAt } from '../../src/world/plan';
import { ChunkedBuilder } from '../../src/world/meshBuilder';
import { GENERATORS, buildFarLandmarks, buildLandmarks2 } from '../../src/world/landmarks2';
import { familyOf } from '../../src/world/pack';
import type { LandmarkOut } from '../../src/world/landmarks';

const out = (): LandmarkOut => ({ props: [], colliders: [], flags: [], fountains: [], pois: [], clocks: [] });
const tris = (b: ChunkedBuilder): number => [...b.soups.values()].reduce((n, s) => n + s.pos.length / 9, 0);

it('landmarks built chunk by chunk are the same city as built at once', () => {
  const b = new ChunkedBuilder(CHUNK), d = new ChunkedBuilder(CHUNK), all = out(); buildLandmarks2(b, d, all);
  expect(all.colliders.filter((c) => ![c.x, c.y, c.z, c.yaw].every(Number.isFinite) || Math.min(c.hx, c.hy, c.hz) <= 0)).toEqual([]);
  let sum = 0, boxes = 0; for (const k of new Set(LANDMARKS.map((l) => `${Math.floor(l.x / CHUNK)},${Math.floor(l.z / CHUNK)}`))) {
    const [cx, cz] = k.split(',').map(Number) as [number, number], p = new ChunkedBuilder(1e6), q = new ChunkedBuilder(1e6), o = out(); buildLandmarks2(p, q, o, [cx, cz]); sum += tris(p) + tris(q); boxes += o.colliders.length;
  }
  expect(sum).toBe(tris(b) + tris(d)); expect(sum).toBeGreaterThan(300_000); expect(boxes).toBe(all.colliders.length);
  const only = out(); buildLandmarks2(null, null, only); expect(only.colliders).toEqual(all.colliders);
}, 30_000);

it('every landmark has a model and a silhouette of plain city material', () => {
  expect(LANDMARKS.filter((l) => l.on !== 'v1' && !l.kind.startsWith('bridge') && !GENERATORS[l.kind]).map((l) => `${l.id} ${l.kind}`)).toEqual([]);
  const far = new ChunkedBuilder(CHUNK); buildFarLandmarks(far); expect(tris(far)).toBeGreaterThan(1000); for (const k of far.soups.keys()) expect(familyOf(k.slice(k.indexOf('|') + 1))).toBe('city');
});

it('large buildings are solid down to the ground, so that no car drives in under the ground floor', () => {
  const all = out(); buildLandmarks2(null, null, all);
  const gap = all.colliders.filter((c) => c.tag === 'building' && c.hx * c.hz > 8).map((c) => ({ x: Math.round(c.x), z: Math.round(c.z), up: c.y - c.hy - heightAt(c.x, c.z) })); // from 4 m up: domes and upper floors
  expect(gap.length).toBeGreaterThan(60); expect(gap.filter((c) => c.up > 0.3 && c.up < 4)).toEqual([]);
});
