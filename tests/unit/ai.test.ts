import { LINES, course } from '../../src/world/ferryLines';
import { Cargo, lane } from '../../src/ai/cargo';
import { describe, expect, it } from 'vitest';
import { coastField, heightAt } from '../../src/world/plan';
import { waterNear } from '../../src/ai/birds';
import { tramLine } from '../../src/world/tram';
import { Flock } from '../../src/ai/pigeons';
import { Rng } from '../../src/core/rng';
import { RoadNetwork } from '../../src/world/roads';
import { LaneGraph } from '../../src/ai/lanes';
import { PedGraph } from '../../src/ai/pedgraph';
import { crowdShare, eyes, hitsBody, jamStep, laneChangeSafe, shiftAt } from '../../src/ai/rules';

const net = new RoadNetwork(), graph = new LaneGraph(net);

describe('lane graph', () => {
  it('finds with the grid what a scan of every segment finds', () => {
    const all = [...graph.lanes, ...graph.connectors];
    let seed = 1; const r = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let n = 0; n < 400; n++) {
      const l = all[Math.floor(r() * all.length)]!, p = l.pts[Math.floor(r() * l.pts.length)]!, x = p[0] + (r() - 0.5) * 30, z = p[1] + (r() - 0.5) * 30, yaw = r() * 6.28, hx = Math.sin(yaw), hz = Math.cos(yaw);
      let best = Infinity, path: unknown = null;
      for (const q of all) for (let i = 0; i + 1 < q.pts.length; i++) { const a = q.pts[i]!, b = q.pts[i + 1]!, ex = b[0] - a[0], ez = b[1] - a[1], L = q.cum[i + 1]! - q.cum[i]!; if (Math.abs(a[0] - x) > 12 || Math.abs(a[1] - z) > 12 || (ex * hx + ez * hz) / L < 0.6) continue; const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (L * L))), d = Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t); if (d < best) { best = d; path = q; } }
      const g = graph.nearest(x, z, yaw); expect(g?.path ?? null).toBe(path); if (g) expect(g.d).toBe(best);
    }
  });
  it('keeps the bridge and the streets under it apart', () => {
    let over = 0;
    for (const l of graph.lanes) if (l.y) for (let i = 1; i + 1 < l.pts.length; i++) {
      const [x, z] = l.pts[i]!, q = l.pts[i + 1]!, yaw = Math.atan2(q[0] - x, q[1] - z), y = l.y[i]!, ground = heightAt(x, z);
      expect(graph.nearest(x, z, yaw, y)?.path.y, 'on the deck').toBeDefined(); if (y - ground < 10) continue;
      over++; expect(graph.nearest(x, z, yaw, ground)?.path.y, 'under the deck').toBeUndefined();
    }
    expect(over).toBeGreaterThan(20);
  });
  it('lets a car turn round at a dead end instead of ending there', () => { expect(graph.lanes.filter((l) => !l.out.length).map((l) => `${l.edge.road.id} into ${l.to}`)).toEqual([]); });
  it('uses every lane after a road widens', () => { const reached = new Set(graph.connectors.map((c) => c.b.id)); expect(graph.lanes.filter((l) => !reached.has(l.id)).map((l) => `${l.edge.road.id} from ${l.from}`)).toEqual([]); });
});
describe('driving rules', () => {
  it('changes lane only with room ahead and behind', () => {
    expect(laneChangeSafe(30, 30, 14, 14)).toBe(true); expect(laneChangeSafe(8, 30, 14, 14)).toBe(false); expect(laneChangeSafe(30, 4, 14, 14)).toBe(false); expect(laneChangeSafe(30, 14, 8, 20)).toBe(false); expect(laneChangeSafe(Infinity, Infinity, 20, 0)).toBe(true);
  });
  it('keeps the lateral move continuous', () => {
    const lane = { a: 3.4, from: 10, len: 20, hold: 0 }, pass = { a: -3, from: 0, len: 7, hold: 10 };
    expect(shiftAt(lane, 10)).toBe(3.4); expect(shiftAt(lane, 30)).toBe(0); expect(shiftAt(pass, 0)).toBeCloseTo(0); expect(shiftAt(pass, 12)).toBe(-3); expect(shiftAt(pass, 24)).toBeCloseTo(0);
  });
  it('tries a way out of a jam long before a minute', () => {
    expect(jamStep(3, 1, true)).toBe('wait'); expect(jamStep(9, 4, true)).toBe('round'); expect(jamStep(15, 1, true)).toBe('back'); expect(jamStep(34, 1, true)).toBe('push'); expect(jamStep(35, 1, true)).toBe('back'); expect(jamStep(35, 4, true)).toBe('push'); expect(jamStep(45, 1, false)).toBe('recycle'); expect(jamStep(46, 1, true)).toBe('push');
  });
  it('looks from behind the player too', () => { const e = eyes(0, 0, 0, 50); expect(e[0]).toEqual([0, 0]); for (const [, z] of e.slice(1)) expect(z).toBe(-6); });
  it('sees the nose of a car that stands in the way of a pass', () => { expect(hitsBody(0, 2.2, 0.9, 0, 0, 0, 4.6, 1.8)).toBe(true); expect(hitsBody(3.1, 0, 0.9, 0, 0, 0, 4.6, 1.8)).toBe(false); expect(hitsBody(0, 4.5, 0.9, 0, 0, 0, 4.6, 1.8)).toBe(false); });
  it('sends fewer out at night and in the rain', () => { expect(crowdShare(0, 0, 0.5, 0.5)).toBe(1); expect(crowdShare(1, 0, 0.6, 0.5)).toBeCloseTo(0.6); expect(crowdShare(1, 1, 0.6, 0.5)).toBeCloseTo(0.3); });
});
describe('pavement graph', () => {
  it('builds the same graph twice', () => { const a = new PedGraph(net).nodes, b = new PedGraph(net).nodes; expect(a.map((n) => [n.x, n.z, n.all.length])).toEqual(b.map((n) => [n.x, n.z, n.all.length])); }, 30_000);
  it('never leads over the carriageway outside a crossing', () => { const g = new PedGraph(net); let bad = 0; for (const n of g.nodes) for (const l of n.links) if (!l.cross && net.fields((n.x + l.to.x) / 2, (n.z + l.to.z) / 2)[0] < -0.6) bad++; expect(bad).toBeLessThan(5); }, 30_000);
});
describe('gulls', () => { it('find the sea at the quay and stay away inland', () => { const q = waterNear(-2262, -1616)!; expect(coastField(q[0], q[1])).toBeGreaterThan(33); expect(waterNear(20, -190)).toBeNull(); }); });
describe('pigeons', () => {
  const flock = (): Flock => { const r = new Rng(3), f = new Flock(12, r, (x, z, d) => [x + r.range(-d, d) * 0.7, 0, z + r.range(-d, d) * 0.7]); f.settle(0, 0); return f; };
  it('stay on the ground while nobody comes close', () => { const f = flock(); for (let i = 0; i < 1200; i++) f.step(1 / 60, [{ x: 40, z: 0, r: 3 }]); expect(f.birds.every((b) => !b.fly && b.y === 0 && Math.hypot(b.x, b.z) < 25)).toBe(true); });
  it('fly up together, away from the danger, and land', () => {
    const f = flock(); let most = 0; const danger = { x: 0, z: -1, r: 4 }; for (let i = 0; i < 60; i++) { f.step(1 / 60, [danger]); most = Math.max(most, f.birds.filter((b) => b.fly).length); } expect(most).toBe(12);
    for (let i = 0; i < 900; i++) f.step(1 / 60, [danger]); for (const b of f.birds) { expect(b.fly).toBe(false); expect(b.y).toBe(0); expect(Math.hypot(b.x - danger.x, b.z - danger.z)).toBeGreaterThan(4); }
  });
});
describe('tram', () => { it('has a closed line over the lanes of Kadıköy', () => { const { lanes, links } = tramLine(graph); expect(lanes.length).toBe(8); lanes.forEach((l, i) => expect(links.get(l)?.b).toBe(lanes[(i + 1) % 8])); const len = lanes.reduce((s, l) => s + l.len + links.get(l)!.len, 0); expect(len).toBeGreaterThan(450); expect(len).toBeLessThan(700); }); });

describe('cargo ships', () => {
  it('stay in deep water, clear of the bridge towers and of each other', () => {
    const [a, b] = [lane(true), lane(false)].map((c) => c.getSpacedPoints(400));
    for (const p of [...a!, ...b!]) if (p.z > -2300 && p.z < 700) expect(coastField(p.x, p.z), p.x.toFixed(0) + ',' + p.z.toFixed(0)).toBeGreaterThan(39); /* the field ends at 40 */
    for (const p of a!) expect(Math.min(...b!.map((q) => Math.hypot(q.x - p.x, q.z - p.z)))).toBeGreaterThan(90);
  });
  it('never touch a ferry in two hours of traffic, and get on', () => {
    const ferries = LINES.map((l) => ({ s: 0, path: course(l) })), c = new Cargo(ferries), no = (): boolean => false; let rounds = 0;
    for (const f of c.ships) expect(f.cross.length).toBeGreaterThan(1);
    for (let t = 0; t < 7200; t++) {
      const at = ferries.map((f) => { f.s = (t * 10) % f.path.len; const i = Math.floor((f.s / f.path.len) * (f.path.p.length / 3)) * 3; return { x: f.path.p[i]!, z: f.path.p[i + 1]! }; });
      for (const f of c.ships) { const s = f.s; f.step(1, no); if (f.s < s) rounds++; for (const q of at) { const dx = q.x - f.x, dz = q.z - f.z, sin = Math.sin(f.yaw), cos = Math.cos(f.yaw); expect(Math.abs(dx * sin + dz * cos) < 60 && Math.abs(dx * cos - dz * sin) < 14, `t ${t}`).toBe(false); } }
    }
    expect(rounds).toBeGreaterThan(10);
  });
});
