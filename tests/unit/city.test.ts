import { describe, expect, it } from 'vitest';
import { RoadNetwork, along, roadY } from '../../src/world/roads';
import { BRIDGE, CHUNK, coastField, hasChunk, heightAt, playable, type V2 } from '../../src/world/plan';
import { CityGen, chunkOf } from '../../src/world/gen';
import { weld } from '../../src/world/pack';
import { rectDist } from '../../src/world/lots';
import { LaneGraph } from '../../src/ai/lanes';

const net = new RoadNetwork(), gen = new CityGen();
const lengthOf = (r: readonly V2[]): number => r.slice(1).reduce((t, p, i) => t + Math.hypot(p[0] - r[i]![0], p[1] - r[i]![1]), 0);

describe('two-sided city', () => {
  it('no way through a junction runs over the raised strip in the middle of a road', () => {
    const strips = gen.statics().medians, bad = new Set<string>();
    for (const c of new LaneGraph(net).connectors) { const n = net.nodes.get(c.node)!, near = strips.filter((m) => Math.hypot(m.x - n.x, m.z - n.z) < 45); for (const [x, z] of c.pts) for (const m of near) { const dx = x - m.x, dz = z - m.z, s = Math.sin(m.yaw), k = Math.cos(m.yaw); if (Math.abs(dx * k - dz * s) < m.hx + 0.3 && Math.abs(dx * s + dz * k) < m.hz + 0.3) bad.add(`${c.node} ${c.turn} ${c.a.edge.road.id} > ${c.b.edge.road.id}`); } }
    expect([...bad]).toEqual([]);
  });
  it('drives from Pendik over the bridge to Galata and back without a gap', () => {
    const a: V2 = [-20, 118], b: V2 = [-2860, -830];
    for (const r of [net.route(a, b), net.route(b, a)]) { expect(lengthOf(r)).toBeGreaterThan(4500); expect(lengthOf(r)).toBeLessThan(8000); for (let i = 2; i < r.length - 1; i++) expect(Math.hypot(r[i]![0] - r[i - 1]![0], r[i]![1] - r[i - 1]![1])).toBeLessThan(26); expect(r.some(([x, z]) => net.deckAt(x, z) !== null)).toBe(true); }
  });
  it('joins the bridge deck to the ground without a bump', () => {
    const e = net.edges.find((q) => q.y)!; for (const s of [0, e.len]) { const p = along(e, s); expect(Math.abs(roadY(e, s, 0, 0) - heightAt(p.x, p.z))).toBeLessThan(0.12); }
    let worst = 0; for (let s = 0; s + 4 < e.len; s += 4) worst = Math.max(worst, Math.abs(roadY(e, s + 4, 0, 0) - roadY(e, s, 0, 0)) / 4); expect(worst).toBeLessThan(0.07); expect(BRIDGE.towers[1]).toBeLessThan(e.len);
  });
  it('has a chunk under every street that can be reached', () => { const miss: string[] = []; for (const e of net.edges) for (let s = 0; s <= e.len; s += 8) { const p = along(e, s); if (playable(p.x, p.z, 0) && !hasChunk(chunkOf(p.x), chunkOf(p.z))) miss.push(`${e.road.id} ${p.x.toFixed()} ${p.z.toFixed()}`); } expect(miss).toEqual([]); });
  it('keeps buildings off the streets and out of the water', () => { const bad = gen.lots.filter((l) => coastField(l.x, l.z) > -3 || net.edges.some((e) => !e.y && Math.abs(e.pts[0]![0] - l.x) < 400 && Math.abs(e.pts[0]![1] - l.z) < 400 && e.pts.some(([x, z]) => rectDist(l, x, z) < e.hw - 0.2))); expect(bad.map((l) => [Math.round(l.x), Math.round(l.z)])).toEqual([]); });
});
describe('chunk generator', () => {
  it('builds the same chunk twice', () => { const k: [number, number] = [chunkOf(-2860), chunkOf(-830)], a = gen.base(...k), b = new CityGen().base(...k); expect(a.ground[0]!.pos).toEqual(b.ground[0]!.pos); expect(a.walls[0]!.idx).toEqual(b.walls[0]!.idx); expect(a.collision.length).toBeGreaterThan(0); }, 30_000);
  it('gives every bridge chunk a deck to drive on', () => { const e = net.edges.find((q) => q.y)!; for (let s = 10; s < e.len; s += CHUNK / 2) { const p = along(e, s), y = roadY(e, s, 0, 0), c = gen.base(chunkOf(p.x), chunkOf(p.z)).collision; expect(c.some((m) => { for (let i = 1; i < m.v.length; i += 3) if (Math.abs(m.v[i]! - y) < 1.2) return true; return false; }), `s ${s}`).toBe(true); } });
  it('welds shared corners and drops collapsed triangles', () => { const w = weld([0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 1, 5, 0, 5, 5, 0, 5, 6, 0, 5]); expect(w.v.length / 3).toBeLessThanOrEqual(6); expect(w.i.length).toBe(6); });
});
