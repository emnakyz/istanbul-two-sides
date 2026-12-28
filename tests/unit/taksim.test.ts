import { describe, expect, it } from 'vitest';
import { AREAS, CHUNK, ISTIKLAL_TRAM, LANDMARKS, ROADS, WALLS, areaField, hasChunk, heightAt, inPlay, playable, type V2 } from '../../src/world/plan';
import { TAKSIM_MASTS, TAKSIM_ROADS } from '../../src/world/plan/taksim';
import { RoadNetwork, along } from '../../src/world/roads';
import { CityGen, chunkOf } from '../../src/world/gen';
import { lotCorners, overlap, rectDist } from '../../src/world/lots';
import { LaneGraph } from '../../src/ai/lanes';
import { TramRun } from '../../src/gameplay/streetTram';
import { PedGraph, type PedNode } from '../../src/ai/pedgraph';

/** x, z, height at places of every older district around the hill and far from it. */
const OLD: readonly (readonly [number, number, number])[] = [[-2870, -800, 10.29], [-2850, -850, 13.762], [-2910, -840, 14.052], [-2930, -900, 16.768], [-2940, -960, 19.539], [-2980, -850, 13.643], [-2980, -790, 10.886], [-2820, -760, 6.058], [-2790, -710, 2.981], [-2900, -680, 2.967], [-2790, -940, 11.936], [-2780, -1000, 10.515], [-2760, -1090, 9.935], [-2830, -1100, 13.137], [-2870, -1110, 15.152], [-2640, -1070, 2.974], [-2720, -1230, 9.695], [-2710, -1380, 13.022], [-2740, -1330, 12.09], [-2620, -1450, 10.76], [-2550, -1590, 15.375], [-2500, -1780, 24.408], [-2320, -1630, 2.845], [-2510, -1340, 3.032], [-1900, -1080, 3.544], [-1880, -440, 2.431], [-600, 100, 2.318], [-60, 110, 1.702], [-2900, -410, 2.926], [-2850, -140, 16.142]];
const net = new RoadNetwork(), lanes = new LaneGraph(net), gen = new CityGen(), { dress } = gen.statics(), ped = net.edges.filter((e) => !e.road.lanes);
const TOWER: V2 = [-2872, -822], MONUMENT: V2 = [-2962, -1551], square = AREAS.find((a) => a.id === 'tk-meydan')!;
const between = (w: readonly V2[], a: V2, b: V2): boolean => w.some((p, i) => { const q = w[i + 1]; if (!q) return false; const side = (o: V2, d: V2, c: V2): number => (d[0] - o[0]) * (c[1] - o[1]) - (d[1] - o[1]) * (c[0] - o[0]); return side(p, q, a) > 0 !== side(p, q, b) > 0 && side(a, b, p) > 0 !== side(a, b, q) > 0; });

describe('the older districts', () => {
  it('share no road id with the new one', () => { const ids = ROADS.map((r) => r.id); expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]); });
  it('keep their ground', () => { // heights of v2.0.1
    for (const [x, z, h] of OLD) expect(heightAt(x, z), `${x},${z}`).toBeCloseTo(h, 3);
  });
  it('keep their edge numbers and the lots along their streets', () => {
    const first = net.edges.findIndex((e) => TAKSIM_ROADS.includes(e.road)); expect(first).toBe(294); expect(net.edges.slice(first, 317).every((e) => TAKSIM_ROADS.includes(e.road))).toBe(true); expect(net.edges.slice(317).some((e) => TAKSIM_ROADS.includes(e.road))).toBe(false);
    const own = gen.lots.findIndex((l) => /^(istiklal|taksim)$/.test(l.region)); expect(own).toBe(1879);
  });
});

describe('from Galata up to Taksim', () => {
  const way = net.route(TOWER, MONUMENT, true);
  it('one walks without a gap, a step or a wall', () => {
    let len = 0; for (let i = 1; i < way.length; i++) {
      const [a, b] = [way[i - 1]!, way[i]!], d = Math.hypot(b[0] - a[0], b[1] - a[1]); len += d; if (i > 1 && i < way.length - 1) expect(d).toBeLessThan(26);
      for (let k = 0; k <= 4; k++) { const x = a[0] + ((b[0] - a[0]) * k) / 4, z = a[1] + ((b[1] - a[1]) * k) / 4; expect(inPlay(x, z), `${x.toFixed()},${z.toFixed()}`).toBe(true); expect(hasChunk(chunkOf(x), chunkOf(z))).toBe(true); }
      expect(WALLS.some((w) => between(w, a, b))).toBe(false); if (d > 1) expect(Math.abs(heightAt(...b) - heightAt(...a)) / d).toBeLessThan(0.2);
    }
    expect(len).toBeGreaterThan(700); expect(len).toBeLessThan(1000); expect(way.some(([x, z]) => net.nearest(x, z).edge.road.id === 'istiklal')).toBe(true);
  });
  it('the pavement graph leads there too', () => {
    const near = (g: PedGraph, [x, z]: V2): PedNode => g.near(x, z, 30).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]!, g = new PedGraph(net), goal = near(g, MONUMENT), seen = new Set([near(g, TOWER)]);
    for (const n of seen) for (const l of n.links) seen.add(l.to); expect(seen.has(goal)).toBe(true);
    const on = g.nodes.filter((n) => net.fields(n.x, n.z)[3] < 0); expect(on.length).toBeGreaterThan(100); expect(on.filter((n) => n.links.length < 1)).toEqual([]);
  });
});

describe('cars', () => {
  it('drive from Dolmabahçe to the square and leave another way', () => {
    const from = lanes.lanes.find((l) => l.from === 'Do3' && l.to === 'XT')!, seen = new Set([from]); for (const l of seen) for (const c of l.out) seen.add(c.b);
    const at = (a: string, b: string): boolean => [...seen].some((l) => l.from === a && l.to === b); expect(at('Tk1', 'Tk3'), 'drop-off').toBe(true); expect(at('Tk3', 'Tk4'), 'round the opera house').toBe(true); expect(at('Tk1', 'Sr3'), 'down Sıraselviler').toBe(true); expect(at('XI', 'Ga3'), 'to Galata').toBe(true); expect(at('XT', 'Do3'), 'back').toBe(true);
    const r = net.route([-2762, -1088], [-2890, -1560]); expect(r.slice(1, -1).every(([x, z]) => net.nearest(x, z).edge.road.lanes > 0)).toBe(true);
    for (const e of net.edges) if (/^(inonu-ust|siraselviler|mete|miralay|harbiye)$/.test(e.road.id)) for (let s = 0; s + 6 < e.len; s += 3) { const a = along(e, s), b = along(e, s + 6); expect(Math.abs(heightAt(a.x, a.z) - heightAt(b.x, b.z)) / 6, `${e.road.id} ${s}`).toBeLessThan(0.131); }
  });
  it('meet no post and no skip on the lanes, not even in the bends', () => { // furniture may stand in the parking lane of a straight street
    const bad = [...dress.colliders, ...gen.statics().land.colliders].filter((c) => (c.tag === 'pole' || c.tag === 'prop') && c.x < -2800 && c.x > -3060 && c.z < -1120 && c.z > -1740).filter((c) => { const n = net.nearest(c.x, c.z, undefined, true), r = n.edge.road; return net.fields(c.x, c.z)[0] < -0.2 && (c.tag === 'pole' || n.d < (r.lanes * r.laneW) / 2); });
    expect(bad.map((c) => `${c.tag} ${c.x.toFixed(1)},${c.z.toFixed(1)}`)).toEqual([]);
  });
  it('find no lane, no parking place and no way by the navigation in the pedestrian streets', () => {
    expect(ped.length).toBeGreaterThan(10); expect(ped.every((e) => e.hw === 0 && !lanes.lanes.some((l) => l.edge === e))).toBe(true);
    const inside = (x: number, z: number): boolean => net.carFree(x, z); for (const p of [...lanes.lanes, ...lanes.connectors]) for (const [x, z] of p.pts) expect(inside(x, z), `${x.toFixed()},${z.toFixed()}`).toBe(false);
    expect(dress.bays.filter((b) => inside(b.x, b.z))).toEqual([]);
    expect(net.route([-2850, -830], [-2890, -1560]).filter(([x, z]) => inside(x, z))).toEqual([]); expect(net.nearest(-3009, -1240).edge.road.id).toBe('istiklal'); expect(net.nearest(-3009, -1240, undefined, true).edge.road.lanes).toBeGreaterThan(0);
  });
  it('are kept out by bollards wherever a pedestrian street meets a road', () => {
    const posts = dress.props.filter((p) => p.id === 'bollard');
    for (const e of ped) for (const [id, s] of [[e.a, e.trimA + 1.6], [e.b, e.len - e.trimB - 1.6]] as const) if (net.nodes.get(id)!.edges.some((o) => o.road.lanes)) { const p = along(e, s); expect(posts.filter((q) => Math.hypot(q.x - p.x, q.z - p.z) < e.road.walk + 0.5).length, `${e.road.id} at ${id}`).toBeGreaterThan(3); }
  });
});

describe('the ground plan', () => {
  it('keeps houses and landmarks off streets, squares and each other', () => {
    const lots = gen.lots.filter((l) => l.x < -2780 && l.z < -960), marks = LANDMARKS.filter((l) => l.x < -2780 && l.z < -960 && !l.on), bad: string[] = [];
    for (const l of lots) { const c = lotCorners(l, -0.1); for (const [x, z] of c) if (net.fields(x, z)[1] < -0.05 || areaField(square, x, z) < 0) bad.push(`lot ${l.id}`); for (const m of marks) if (overlap(c, lotCorners({ x: m.x, z: m.z, yaw: m.yaw, w: m.foot[0], d: m.foot[1] }))) bad.push(`lot ${l.id} in ${m.id}`); }
    for (const m of marks) for (const [x, z] of lotCorners({ x: m.x, z: m.z, yaw: m.yaw, w: m.foot[0], d: m.foot[1] })) if (net.fields(x, z)[1] < -0.05) bad.push(`${m.id} on a street`);
    expect(bad).toEqual([]);
  });
  it('gives the avenue a closed row of shops of different heights', () => {
    const row = gen.lots.filter((l) => l.roadId === 'istiklal' && l.shop); expect(row.length).toBeGreaterThan(38); expect(row.every((l) => l.style === 'pera' && l.floors >= 4 && l.floors <= 7)).toBe(true); expect(new Set(row.map((l) => l.floors)).size).toBe(4);
  });
  it('leaves room to get on and off at the tram stops', () => { // a strip of 1.3 to 3.6 m beside the car, on both sides
    const run = new TramRun(), solid = [...dress.colliders, ...gen.statics().land.colliders].filter((c) => c.tag !== 'platform');
    for (const { s, name } of run.stops) { const [x, z] = run.at(s), a = run.at(s - 1), b = run.at(s), l = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l; expect(solid.filter((c) => { const f = (c.x - x) * tx + (c.z - z) * tz, o = Math.abs((c.x - x) * -tz + (c.z - z) * tx), r = Math.max(c.hx, c.hz); return Math.abs(f) < 4.4 + r && o < 3.6 + r; }).map((c) => `${c.tag} ${c.x.toFixed(1)},${c.z.toFixed(1)}`), name).toEqual([]); }
  });
  it('closes every blind alley with a house', () => { for (const id of ['XAs', 'XSa', 'XZa']) { const e = net.nodes.get(id)!.edges[0]!, p = along(e, e.len), x = p.x + p.tx * 6, z = p.z + p.tz * 6; expect(gen.lots.some((l) => overlap(lotCorners(l), lotCorners({ x, z, yaw: 0, w: 1, d: 1 }))), id).toBe(true); } });
  it('has a tram line with three stops on the avenue, 400 to 500 m long', () => {
    const { pts, stops } = ISTIKLAL_TRAM; let len = 0; for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]); expect(d).toBeLessThan(5); len += d; }
    expect(len).toBeGreaterThan(400); expect(len).toBeLessThan(500); expect(stops.map((s) => s.name)).toEqual(['Tünel', 'Galatasaray', 'Taksim']); expect(stops.every((s, i) => i === 0 || s.i > stops[i - 1]!.i)).toBe(true);
    for (const [x, z] of pts) { expect(net.fields(x, z)[3]).toBeLessThan(-5); expect(playable(x, z, 5)).toBe(true); }
  });
  it('stays within the triangle budget of a chunk', () => { // 90 k for ground and walls, 100 k for the detail near by
    for (const [cx, cz] of [[-24, -11], [-23, -10], [-23, -9]] as const) { const tris = (l: readonly { idx: ArrayLike<number> }[]): number => l.reduce((n, g) => n + g.idx.length / 3, 0), b = gen.base(cx, cz); expect(tris([...b.ground, ...b.walls]), `base ${cx},${cz}`).toBeLessThan(90_000); expect(tris(gen.near(cx, cz).detail), `near ${cx},${cz}`).toBeLessThan(100_000); }
  });
  it('lights the square with masts that stand clear of buildings and roads', () => {
    expect(TAKSIM_MASTS.length).toBeGreaterThan(16); for (const [x, z] of TAKSIM_MASTS) { expect(areaField(square, x, z), `${x},${z}`).toBeLessThan(-2); expect(net.fields(x, z)[0]).toBeGreaterThan(4); expect(LANDMARKS.some((m) => !m.on && rectDist({ x: m.x, z: m.z, yaw: m.yaw, w: m.foot[0], d: m.foot[1] }, x, z) < 1)).toBe(false); }
  });
  it('lies in chunks that exist', () => { for (const a of AREAS.filter((q) => /^(tk|gz|gezi|akm|tunel)/.test(q.id))) for (const [x, z] of a.poly ?? a.path ?? []) expect(hasChunk(Math.floor(x / CHUNK), Math.floor(z / CHUNK)), `${a.id} ${x},${z}`).toBe(true); });
});
