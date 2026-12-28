import * as THREE from 'three';
import { raiseCrown } from '../../src/world/instances';
import { CityGen } from '../../src/world/gen';
import { LINES, course } from '../../src/world/ferryLines';
import { boardUV, HOUSES, houseUV, streetUV, NAMES } from '../../src/world/signs';
import { describe, expect, it } from 'vitest';
import { RoadNetwork, along, offsetPose } from '../../src/world/roads';
import { DESTINATIONS, ROADS, SIGNALS, coastField } from '../../src/world/plan';
import { LaneGraph, Signals } from '../../src/ai/lanes';
import { PedGraph } from '../../src/ai/pedgraph';

const net = new RoadNetwork(), lanes = new LaneGraph(net);
describe('road network', () => {
  it('offsets to the right of the travel direction', () => { expect(offsetPose({ x: 0, z: 0, tx: 0, tz: 1 }, 2)[0]).toBe(-2); }); // facing +Z (south) the right hand is west
  it('routes between any two streets without gaps', () => { for (const [a, b] of [[[-20, 118], [16, -164]], [[-200, -100], [200, 100]], [[0, 0], [0.5, 0]]] as const) { const r = net.route(a, b); expect(r[0]).toEqual(a); expect(r[r.length - 1]).toEqual(b); for (let i = 2; i < r.length - 1; i++) expect(Math.hypot(r[i]![0] - r[i - 1]![0], r[i]![1] - r[i - 1]![1])).toBeLessThan(26); } });
});
describe('traffic lanes', () => {
  it('drive on the right and stay on the carriageway', () => { for (const l of lanes.lanes) { const n = net.nearest(...(l.pts[l.pts.length >> 1] as [number, number])), p = along(l.edge, n.s), [x, z] = l.pts[l.pts.length >> 1]!; if (n.edge !== l.edge) continue; const side = ((x - p.x) * -p.tz + (z - p.z) * p.tx) * l.dir; expect(side).toBeGreaterThan(0); expect(side).toBeLessThan(l.edge.hw); } });
  it('only dead-end at the edge of the map', () => { for (const l of lanes.lanes) if (net.nodes.get(l.to)!.edges.length > 1) expect(l.out.length, `lane ${l.id} into ${l.to}`).toBeGreaterThan(0); });
});
describe('signals', () => {
  it('never show green or yellow to both phases at once', () => { const s = new Signals(net); for (let t = 0; t < s.cycle * 2; t += 0.25) { s.update(0.25); for (const id of SIGNALS) { const n = net.nodes.get(id)!, main = [...n.edges].sort((a, b) => a.road.rank - b.road.rank)[0]!.road, open = new Set(n.edges.filter((e) => s.state(id, e.id).light !== 'red').map((e) => e.road === main)); expect(open.size, `${id} at ${t}`).toBeLessThanOrEqual(1); } } });
  it('give every arm a green phase', () => { const s = new Signals(net), seen = new Set<string>(); for (let t = 0; t < s.cycle; t += 0.5) { s.update(0.5); for (const id of SIGNALS) for (const e of net.nodes.get(id)!.edges) if (s.state(id, e.id).light === 'green') seen.add(`${id}:${e.id}`); } expect(seen.size).toBe(SIGNALS.reduce((n, id) => n + net.nodes.get(id)!.edges.length, 0)); });
});
describe('pavement graph', () => {
  it('keeps pedestrians off the carriageway', () => { const g = new PedGraph(net), on = g.nodes.filter((n) => net.fields(n.x, n.z)[0] < -0.4); expect(g.nodes.length).toBeGreaterThan(300); expect(on.map((n) => [Math.round(n.x), Math.round(n.z)])).toEqual([]); });
  it('links are mutual', () => { for (const n of new PedGraph(net).nodes) for (const l of n.links) expect(l.to.links.some((q) => q.to === n)).toBe(true); });
});

describe('street plates', () => {
  it('gives every street name and house number its own cell below the direction boards', () => {
    const cells = [...new Set(ROADS.map((r) => r.name))].map((n) => streetUV(ROADS.find((r) => r.name === n)!.id)); for (let i = 0; i < HOUSES; i++) cells.push(houseUV(i));
    for (const [i, a] of cells.entries()) { expect(a[1]).toBeGreaterThanOrEqual(0); for (const b of cells.slice(i + 1)) expect(a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]).toBe(false); }
    const top = Math.max(...cells.map((c) => c[3])); for (const t of [...NAMES, ...Object.values(DESTINATIONS).flatMap((n) => Object.values(n).flat())]) expect(boardUV(t)[1], t).toBeGreaterThan(top);
  });
});

describe('boats at the promenades', () => {
  it('lie in the water and leave the ferries their course', () => {
    const boats = new CityGen().statics().dress.props.filter((p) => /boat|yacht/.test(p.id) && p.x < -400), way = LINES.map((l) => course(l).p); expect(boats.length).toBeGreaterThan(40); expect(boats.filter((b) => b.id === 'fish_boat').length).toBe(2); for (const b of boats) expect(net.deckAt(b.x, b.z) ?? -1, 'not in a bridge; a tunnel far below does not count').toBeLessThan(0);
    for (const b of boats) { expect(coastField(b.x, b.z)).toBeGreaterThan(1); for (const p of way) for (let i = 0; i < p.length; i += 3) expect(Math.hypot(p[i]! - b.x, p[i + 1]! - b.z)).toBeGreaterThan(16); }
  });
});

describe('street trees', () => {
  it('leave room for a head beside the trunk and keep trunk and crown', () => {
    const at = [[0.1, 0.5, 0], [1.5, 0.9, 0], [0, 1.6, 2.8], [2, 3, 1], [1, 5, 1]], g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at.flat(), 3)); raiseCrown(g); raiseCrown(g); const y = at.map((_, i) => g.getAttribute('position').getY(i));
    expect(y[0]).toBeCloseTo(0.5); expect(y[1]).toBeGreaterThanOrEqual(2.2); expect(y[2]).toBeGreaterThan(y[1]!); expect(y[3]).toBeGreaterThan(y[2]!); expect(y[3]).toBeLessThan(3.4); expect(y[4]).toBeCloseTo(5);
  });
});
