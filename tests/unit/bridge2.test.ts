import { describe, expect, it } from 'vitest';
import { BRIDGE, BRIDGE2, BUS_STOPS, CHUNK, LANDMARKS, PLAYABLE, ROADS, WALLS, coastField, hasChunk, heightAt, inPlay, playDist, polySdf, regionAt, type V2 } from '../../src/world/plan';
import { KUZEY_ROADS } from '../../src/world/plan/kuzey';
import { FIRST, NORTHERN, buildBridge, deckStops, farBridge, runs } from '../../src/world/bridge';
import { RoadNetwork, along, isClosed, offsetPose, roadY, type Edge } from '../../src/world/roads';
import { CityGen, chunkOf } from '../../src/world/gen';
import { lotCorners, overlap, rectDist } from '../../src/world/lots';
import { ChunkedBuilder } from '../../src/world/meshBuilder';
import { hasCrossing } from '../../src/world/markings';
import { LaneGraph } from '../../src/ai/lanes';
import { lane } from '../../src/ai/cargo';
import { PedGraph } from '../../src/ai/pedgraph';

/** x, z, height of v2.2.0 beside the three open ends the new roads start from. */
const OLD: readonly (readonly [number, number, number])[] = [[-1520, -1592, 19.485], [-1472, -1480, 24.913], [-1504, -1704, 13.997], [-1600, -1768, 7.675], [-1648, -1816, 3.068], [-2480, -2808, 54.193], [-2496, -2824, 54.91], [-2544, -2696, 54.039], [-2430, -1980, 24.4278], [-1900, -1000, 4.4567], [-700, 60, 2.8119]];
/** Number, middle and region of house plots of v2.2.0. */
const PLOTS: readonly (readonly [number, number, number, string])[] = [[0, -378.977, 81.081, 'pendik'], [600, -2566.123, -1274.156, 'besiktas'], [1031, -1642.635, -1854.187, 'beylerbeyi'], [1400, -1869.238, -814.35, 'uskudar'], [1879, -2905.358, -1145.77, 'taksim'], [2070, -2885.234, -1797.717, 'sisli'], [2300, -3038.612, -2604.623, 'levent'], [2420, -3017.742, -3.396, 'sultanahmet']];
const net = new RoadNetwork(), lanes = new LaneGraph(net), gen = new CityGen(), { dress, land } = gen.statics(), own = net.edges.filter((e) => KUZEY_ROADS.includes(e.road)), deck = own.find((e) => e.y)!, mine = gen.lots.filter((l) => /^(kuzey-kopru|anadoluhisari|kavacik)$/.test(l.region));
const cross = (a: V2, b: V2, c: V2, d: V2): boolean => { const s = (p: V2, q: V2, r: V2): number => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return s(a, b, c) * s(a, b, d) < 0 && s(c, d, a) * s(c, d, b) < 0; };
const height = (e: Edge, s: number): number => { const p = along(e, s); return roadY(e, s, p.x, p.z); };

describe('the older districts', () => {
  it('keep their ground, edge numbers and house plots', () => {
    for (const [x, z, h] of OLD) expect(heightAt(x, z), `${x},${z}`).toBeCloseTo(h, 2);
    expect(new Set(ROADS.map((r) => r.id)).size).toBe(ROADS.length); expect(own[0]!.id).toBe(359); expect(net.edges.slice(359, 359 + own.length)).toEqual(own); /* the tunnel comes after them */
    for (const [i, x, z, region] of PLOTS) { const l = gen.lots[i]!; expect(l.id).toBe(i); expect(l.region).toBe(region); expect(l.x).toBeCloseTo(x, 2); expect(l.z).toBeCloseTo(z, 2); } expect(Math.min(...mine.map((l) => l.id))).toBeGreaterThan(4300);
  });
  it('keep the first bridge as it was, to the last corner', () => { const b = new ChunkedBuilder(CHUNK); buildBridge(net, b, FIRST); let n = 0, h = 0; for (const s of b.soups.values()) { n += s.pos.length / 3; for (const v of [...s.pos, ...s.nor]) h = (Math.imul(h, 31) + Math.round(v * 1000)) | 0; } expect(n).toBe(138_288); expect(h).toBe(-1_632_005_478); });
  it('are not drawn with more triangles from afar than before', () => { expect(gen.farCity().geo.idx.length / 3).toBeLessThan(343_218); });
  it('are found by the faster search for the edge of the playable area', () => { for (let x = -3000; x < 300; x += 97) for (let z = -3000; z < 200; z += 89) expect(playDist(x, z)).toBe(Math.min(...PLAYABLE.map((p) => polySdf(p, x, z)))); });
});

describe('roads to and from the northern bridge', () => {
  it('close the ring: Maslak, new bridge, Kavacık, first bridge, and the shore road, without a gap, a wall or a missing chunk', () => {
    for (const at of [[[-2692, -2850], [-1262, -2240], [-1500, -1489], [-2430, -1760]], [[-1716, -1640], [-1554, -2318], [-1474, -2790], [-1236, -2344]]] as const) for (const way of [at, [...at].reverse()]) for (let k = 0; k + 1 < way.length; k++) {
      const r = net.route(way[k]!, way[k + 1]!); for (let i = 2; i < r.length - 1; i++) {
        const a = r[i - 1]!, b = r[i]!; expect(Math.hypot(b[0] - a[0], b[1] - a[1])).toBeLessThan(26); expect(inPlay(...b) || net.deckAt(...b) !== null, b.join()).toBe(true); expect(hasChunk(chunkOf(b[0]), chunkOf(b[1]))).toBe(true); for (const w of WALLS) for (let j = 0; j + 1 < w.length; j++) expect(cross(a, b, w[j]!, w[j + 1]!), b.join()).toBe(false);
      }
    }
  });
  it('are one network for cars in both directions, with no dead end', () => {
    const at = lanes.lanes.filter((l) => own.includes(l.edge)), start = lanes.lanes.find((l) => l.from === 'M2' && l.to === 'XTEM')!, seen = new Set([start]); for (const l of seen) for (const c of l.out) seen.add(c.b); expect(at.filter((l) => !seen.has(l)).map((l) => `${l.from}-${l.to}`)).toEqual([]);
    const back = new Set([lanes.lanes.find((l) => l.from === 'XTEM' && l.to === 'M2')!]), into = new Map<unknown, typeof at>(); for (const l of lanes.lanes) for (const c of l.out) into.set(c.b, [...(into.get(c.b) ?? []), l]); for (const l of back) for (const p of into.get(l) ?? []) back.add(p); expect(at.filter((l) => !back.has(l)).map((l) => `${l.from}-${l.to}`)).toEqual([]);
    for (const e of own) { expect(isClosed(net, e)).toBe(false); expect(lanes.lanes.filter((l) => l.edge === e && l.dir > 0).length).toBe(e.road.lanes / 2); expect(lanes.lanes.filter((l) => l.edge === e && l.dir < 0).length).toBe(e.road.lanes / 2); }
  });
  it('climb at most 6 %, lie level across and keep a distance to the walls', () => {
    for (const e of own) for (let s = 0; s + 6 < e.len; s += 3) {
      expect(Math.abs(height(e, s) - height(e, s + 6)) / 6, `${e.road.id} ${s}`).toBeLessThan(0.06); if (e.y) continue;
      const p = along(e, s), a = offsetPose(p, e.hw), b = offsetPose(p, -e.hw); expect(Math.abs(heightAt(...a) - heightAt(...b)) / (2 * e.hw), `${e.road.id} ${s} across`).toBeLessThan(0.05); for (const q of [a, b]) expect(inPlay(...q), `${e.road.id} ${s}`).toBe(true);
    }
  });
  it('are free of posts, furniture and walls on every lane', () => {
    const bad = [...dress.colliders, ...land.colliders].filter((c) => c.x > -2480 && c.x < -1100 && c.z < -1840 && c.tag !== 'median' && c.tag !== 'platform' && c.y + c.hy > heightAt(c.x, c.z) + 0.3 && c.y - c.hy < heightAt(c.x, c.z) + 3.4).filter((c) => { const n = net.nearest(c.x, c.z, heightAt(c.x, c.z), true); return !n.edge.y && !isClosed(net, n.edge) && n.d < (n.edge.road.lanes * n.edge.road.laneW + n.edge.road.median) / 2 - 0.2 && net.fields(c.x, c.z)[0] < -0.2 && !(n.edge.road.median && n.d < n.edge.road.median / 2); });
    expect(bad.map((c) => `${c.tag} ${c.x.toFixed(1)},${c.z.toFixed(1)}`)).toEqual([]);
  });
  it('have a region of their own, bus stops on the shore road, and nobody walks on the motorway', () => {
    for (const e of own) for (const [x, z] of e.pts) expect(regionAt(x, z).id, `${x},${z}`).toMatch(/kuzey-kopru|anadoluhisari|kavacik|beylerbeyi|maslak/); expect(BUS_STOPS.filter((b) => own.some((e) => e.a === b.a && e.b === b.b)).length).toBe(4); expect(hasCrossing(net, 'KJ')).toBe(false);
    const g = new PedGraph(net); for (const n of g.nodes) if (n.x > -2480 && n.x < -1150 && n.z < -1900) for (const e of own) if (e.road.walk < 1.5) for (let s = 40; s < e.len - 40; s += 8) { const p = along(e, s); if (!e.y) expect(Math.hypot(p.x - n.x, p.z - n.z), `${n.x},${n.z}`).toBeGreaterThan(e.hw); }
    expect(g.nodes.filter((n) => n.x > -1700 && n.x < -1400 && n.z < -1900 && n.spawn).length).toBeGreaterThan(80); expect(g.nodes.some((n) => n.y !== undefined && n.x < -1320 && n.z < -2600)).toBe(false);
  });
});

describe('the northern bridge', () => {
  it('joins the ground without a step and leaves 38 m for the ships', () => {
    for (const s of [0, deck.len]) { const p = along(deck, s); expect(Math.abs(roadY(deck, s, 0, 0) - heightAt(p.x, p.z)), `${s}`).toBeLessThan(0.1); }
    let last = 0; for (let s = 0; s + 4 < deck.len; s += 4) { const g = (roadY(deck, s + 4, 0, 0) - roadY(deck, s, 0, 0)) / 4; if (s) expect(Math.abs(g - last)).toBeLessThan(0.01); last = g; }
    for (const north of [true, false]) { const c = lane(north).getSpacedPoints(600).filter((p) => p.z < -2600 && net.deckAt(p.x, p.z) !== null); expect(c.length).toBeGreaterThan(1); for (const p of c) { expect(net.deckAt(p.x, p.z)! - BRIDGE2.girder - 1.8).toBeGreaterThan(38); expect(coastField(p.x, p.z)).toBeGreaterThan(39); } }
    for (let s = 12; s < deck.len - 12; s += 6) for (const o of [-11, 0, 11]) expect(heightAt(...offsetPose(along(deck, s), o)), `ground at ${s}`).toBeLessThan(roadY(deck, s, 0, 0) - 0.3);
  });
  it('is solid from end to end in the chunks it crosses', () => {
    const made = new Map<string, ReturnType<CityGen['base']>['collision']>(); for (let s = 2; s < deck.len; s += 6) { const p = along(deck, s), y = roadY(deck, s, 0, 0), c = [-3, 3].flatMap((d) => { const q = along(deck, s + d), k = `${chunkOf(q.x)},${chunkOf(q.z)}`; let m = made.get(k); if (!m) made.set(k, (m = gen.base(chunkOf(q.x), chunkOf(q.z)).collision)); return m; });
      for (const o of [-10, -3, 3, 10]) { const [x, z] = offsetPose(p, o); expect(c.some((m) => { for (let i = 0; i + 2 < m.i.length; i += 3) { const v = [0, 1, 2].map((k) => m.i[i + k]! * 3) as [number, number, number]; if (Math.abs(m.v[v[0] + 1]! - y) > 0.6) continue; const P = v.map((q) => [m.v[q]!, m.v[q + 2]!] as V2) as [V2, V2, V2], sg = P.map((a, k) => { const b = P[(k + 1) % 3]!; return (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]); }); if (sg.every((t) => t <= 1e-6) || sg.every((t) => t >= -1e-6)) return true; } return false; }), `${s} ${o}`).toBe(true); } }
  }, 60_000);
  it('has barriers on both edges and in the middle that leave no gap, and no pier on a road', () => {
    const c = land.colliders.filter((q) => q.tag === 'prop' && Math.abs(q.yaw - Math.atan2(along(deck, 5).tx, along(deck, 5).tz)) < 0.02); for (let s = 2; s < deck.len - 1; s += 2) for (const o of [0, 11.24, -11.24]) { const [x, z] = offsetPose(along(deck, s), o); expect(c.some((q) => rectDist({ x: q.x, z: q.z, yaw: q.yaw, w: q.hx * 2, d: q.hz * 2 }, x, z) < 0.05 && q.y + q.hy > roadY(deck, s, 0, 0) + 0.8), `${s} ${o}`).toBe(true); }
    const piers = land.colliders.filter((q) => q.tag === 'building' && (q.hx === 1.5 || q.hx === 3.2) && net.deckAt(q.x, q.z) !== undefined && q.x > -2300 && q.x < -1300 && Math.abs(q.z + 2750) < 60); expect(piers.length).toBeGreaterThan(12); for (const q of piers) for (const [x, z] of lotCorners({ x: q.x, z: q.z, yaw: q.yaw, w: q.hx * 2, d: q.hz * 2 })) expect(net.fields(x, z)[0], `pier ${q.x.toFixed()},${q.z.toFixed()}`).toBeGreaterThan(1.5);
  });
  it('is another bridge than the first: name, towers, hangers, colours', () => { expect(NORTHERN.name).not.toBe(FIRST.name); expect(NORTHERN.gate).not.toBe(FIRST.gate); expect(NORTHERN.top).toBeGreaterThan(FIRST.top + 10); expect(NORTHERN.nose[0]).toBeGreaterThan(FIRST.nose[0] + 2); expect(BRIDGE2.towers[1] - BRIDGE2.towers[0]).toBeGreaterThan(BRIDGE.towers[1] - BRIDGE.towers[0]); });
  it('shows from afar with few triangles, and near and far parts meet at the borders of the chunks', () => {
    const far = new ChunkedBuilder(CHUNK); farBridge(net, far); let n = 0, top = 0; for (const s of far.soups.values()) { n += s.pos.length / 9; for (let i = 1; i < s.pos.length; i += 3) top = Math.max(top, s.pos[i]!); } expect(n).toBeLessThan(3000); expect(top).toBeGreaterThan(105);
    const key = (s: number): string => { const p = along(deck, s); return `${chunkOf(p.x)},${chunkOf(p.z)}`; }, stops = deckStops(deck.len), pieces = runs(deck, stops, 6); expect(pieces[0]![0]).toBe(0); expect(pieces.at(-1)![1]).toBeCloseTo(deck.len, 6);
    for (const [i, [a, b, m]] of pieces.entries()) { if (i) expect(a).toBe(pieces[i - 1]![1]); for (let k = 0; k + 1 < stops.length; k++) if (stops[k]! >= a && stops[k + 1]! <= b) expect(key((stops[k]! + stops[k + 1]!) / 2), `${a}`).toBe(key(m)); }
  });
});

describe('houses beside the new roads', () => {
  it('stand off the streets, dry, clear of each other, of the ruin and of the deck', () => {
    expect(mine.length).toBeGreaterThan(300); const bad: string[] = [], marks = LANDMARKS.filter((l) => l.region === 'anadoluhisari');
    for (const l of mine) { for (const [x, z] of lotCorners(l, -0.1)) { if (net.fields(x, z)[1] < -0.05) bad.push(`lot ${l.id} on a street`); if (net.deckAt(x, z) !== null) bad.push(`lot ${l.id} below the deck`); if (coastField(x, z) > -5) bad.push(`lot ${l.id} in the water`); } for (const m of marks) if (overlap(lotCorners(l), lotCorners({ ...m, w: m.foot[0], d: m.foot[1] }))) bad.push(`lot ${l.id} in ${m.id}`); }
    for (const [i, a] of mine.entries()) for (const b of mine.slice(i + 1)) if (Math.hypot(a.x - b.x, a.z - b.z) < 26 && overlap(lotCorners(a, -0.36), lotCorners(b, -0.36))) bad.push(`lot ${a.id} in ${b.id}`); expect(bad).toEqual([]);
  });
  it('keep to the budget of a chunk', () => { const tris = (l: readonly { idx: ArrayLike<number> }[]): number => l.reduce((n, g) => n + g.idx.length / 3, 0); for (const [cx, cz] of [[-11, -20], [-10, -19], [-12, -21], [-12, -22], [-13, -18], [-11, -22], [-16, -22]] as const) { const b = gen.base(cx, cz); expect(tris([...b.ground, ...b.walls]), `base ${cx},${cz}`).toBeLessThan(100_000); expect(tris(gen.near(cx, cz).detail), `near ${cx},${cz}`).toBeLessThan(60_000); } });
});
