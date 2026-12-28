import { describe, expect, it } from 'vitest';
import { CHUNK, CUTS, OLDER_ROADS, ROADS, WALLS, areaField, coastField, hasChunk, heightAt, inCut, inPlay, type V2 } from '../../src/world/plan';
import { RoadNetwork, along, isClosed, offsetPose, roadY } from '../../src/world/roads';
import { CityGen, chunkOf } from '../../src/world/gen';
import { ChunkedBuilder } from '../../src/world/meshBuilder';
import { KIND, TUBE, buildTunnel, dryGaps, keepInside, tubeMesh, vaultAt, widthAt } from '../../src/world/tunnel';
import { World } from '../../src/world/world';
import { LaneGraph } from '../../src/ai/lanes';
import { PedGraph } from '../../src/ai/pedgraph';
import { MissionRunner, type Facts } from '../../src/gameplay/missions';
import { parseSave } from '../../src/gameplay/save';

const net = new RoadNetwork(), older = net.older, lanes = new LaneGraph(net), gen = new CityGen(), { dress, land } = gen.statics(), tube = net.edges.find((e) => e.road.tube)!, [P0, P1] = tube.road.tube!, MID = tube.len / 2;
const at = (s: number, off = 0, h = 0): [number, number, number] => { const [x, z] = offsetPose(along(tube, s), off); return [x, roadY(tube, s, 0, 0) + h, z]; }, lengthOf = (r: readonly V2[]): number => r.slice(1).reduce((t, p, i) => t + Math.hypot(p[0] - r[i]![0], p[1] - r[i]![1]), 0);
/** Heights and house plots of v2.3.0, most of them close to the tunnel. */
const GROUND = [[-2776, 34, 2.6831], [-2834, 36, 4.798], [-2912, 20, 9.8568], [-2700, -150, 2.1295], [-2747, -109, 3.9021], [-2838, 10, 5.9833], [-1542, -185, 2.3669], [-1679, -235, 2.7468], [-1744, -259, 4.5647], [-1885, -300, 1.8925], [-2960, -60, 14.5189], [-1510, -198, 2.6183]] as const;
const PLOTS = [[0, -378.977, 81.081, 'pendik'], [371, -1548.801, -230.05, 'bostanci'], [834, -1703.145, -266.728, 'kadikoy'], [1343, -1533.914, -244.79, 'bostanci'], [1876, -2844.891, 17.213, 'sultanahmet'], [1878, -2811.81, 18.258, 'sultanahmet'], [2413, -3019.176, -150.546, 'sultanahmet'], [2538, -2974.784, 82.195, 'sultanahmet'], [2600, -2933.559, -2877.939, 'maslak'], [2901, -2831.948, -1239.066, 'taksim'], [3400, -2471.532, -2626.61, 'maslak'], [4299, -624.058, -358.902, 'kartal'], [4700, -1424.344, -2208.093, 'anadoluhisari'], [5036, -1045.068, -2205.422, 'kavacik']] as const;
/** Plots behind the old limits of Sultanahmet that made room for the ramp and the loop. */
const GONE = [2539, 2588, 2589, 2590, 2640, 2641, 2642, 2643, 2644, 2645, 2696, 2697, 2698, 2699, 2700, 2754, 2755, 2756, 2757, 2758, 2759, 2811, 2812, 2813, 2814, 2862, 2863, 2864, 2865, 2909, 2910, 2953];

describe('the older districts', () => {
  it('keep their ground, edge numbers and house plots', () => {
    for (const [x, z, h] of GROUND) expect(heightAt(x, z), `${x},${z}`).toBeCloseTo(h, 3);
    expect(OLDER_ROADS.length).toBe(ROADS.length - 3); expect(older.edges.length).toBe(368); for (const [i, e] of older.edges.entries()) { const n = net.edges[i]!; expect([n.id, n.road.id, n.a, n.b, n.len]).toEqual([e.id, e.road.id, e.a, e.b, e.len]); }
    const by = new Map(gen.lots.map((l) => [l.id, l])); expect(by.size).toBe(gen.lots.length); for (const [i, x, z, region] of PLOTS) { const l = by.get(i)!; expect(l.region).toBe(region); expect(l.x).toBeCloseTo(x, 2); expect(l.z).toBeCloseTo(z, 2); }
    expect(Array.from({ length: 5037 }, (_, i) => i).filter((i) => !by.has(i))).toEqual(GONE);
  });
  it('find the deck of a bridge as before', () => { let n = 0; for (const e of net.edges) if (e.y && !e.road.tube) for (let s = 3; s < e.len; s += 23) for (const o of [0, -e.hw - 0.4, e.hw + e.road.walk + 0.3]) { const p = along(e, s), [x, z] = offsetPose(p, o), d = net.deckAt(x, z); expect(d, `${e.road.id} ${s} ${o}`).not.toBeNull(); expect(Math.abs(d! - roadY(e, s, x, z))).toBeLessThan(0.3); n++; } expect(n).toBeGreaterThan(150); });
});

describe('the way through the tunnel', () => {
  it('joins the shore roads of both sides and is the shortest between the old city and Kadıköy', () => {
    for (const [a, b] of [[[-2858, -118], [-1730, -300]], [[-2870, -398], [-1870, -440]]] as const) for (const r of [net.route(a, b), net.route(b, a)]) { for (let i = 2; i < r.length - 1; i++) expect(Math.hypot(r[i]![0] - r[i - 1]![0], r[i]![1] - r[i - 1]![1])).toBeLessThan(26); expect(lengthOf(r)).toBeLessThan(3400); expect(r.some(([x, z]) => coastField(x, z) > 30)).toBe(true); }
    const old = older.route([-2858, -118], [-1730, -300]); expect(lengthOf(old)).toBeGreaterThan(4000); expect(lengthOf(net.route([-2858, -118], [-1730, -300], true))).toBeGreaterThan(4000); // nobody is sent through on foot
  });
  it('has two lanes in each direction without a dead end, and no wall across it', () => {
    const mine = net.edges.slice(368); for (const e of mine) { expect(isClosed(net, e)).toBe(false); for (const dir of [1, -1]) expect(lanes.lanes.filter((l) => l.edge === e && l.dir === dir).length).toBe(2); } const inside = lanes.lanes.filter((l) => mine.includes(l.edge)), reached = new Set(lanes.connectors.map((c) => c.b)); for (const l of inside) { expect(l.out.length).toBeGreaterThan(0); expect(reached.has(l)).toBe(true); }
    const cross = (a: V2, b: V2, c: V2, d: V2): boolean => { const s = (p: V2, q: V2, r: V2): number => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return s(a, b, c) * s(a, b, d) < 0 && s(c, d, a) * s(c, d, b) < 0; };
    for (const e of mine) for (let i = 0; i + 1 < e.pts.length; i++) for (const w of WALLS) for (let j = 0; j + 1 < w.length; j++) expect(cross(e.pts[i]!, e.pts[i + 1]!, w[j]!, w[j + 1]!), `${e.road.id} ${e.pts[i]!.join()}`).toBe(false);
    for (const e of mine) for (const [x, z] of e.pts) { expect(hasChunk(chunkOf(x), chunkOf(z))).toBe(true); if (!e.y) expect(inPlay(x, z)).toBe(true); }
  });
  it('is 1.3 to 1.9 km long, falls and climbs at most 6 % and bends gently', () => {
    expect(tube.len).toBeGreaterThan(1300); expect(tube.len).toBeLessThan(1900); let last = 0;
    for (let s = 0; s + 4 < tube.len; s += 2) { const g = (roadY(tube, s + 4, 0, 0) - roadY(tube, s, 0, 0)) / 4; expect(Math.abs(g), `${s}`).toBeLessThan(0.06); if (s) expect(Math.abs(g - last), `${s}`).toBeLessThan(0.012); last = g; }
    for (let s = 20; s + 20 < tube.len; s += 10) { const a = along(tube, s - 10), b = along(tube, s + 10); expect(Math.abs(Math.asin(a.tx * b.tz - a.tz * b.tx)) / 20, `bend at ${s}`).toBeLessThan(1 / 300); }
    for (const [id, node, s] of [['kennedy-guney', 'TE', 0], ['kalamis-tunel', 'TA', tube.len]] as const) { const e = net.edges.find((q) => q.road.id === id)!, p = along(tube, s); expect(net.nodes.get(node)!.edges).toContain(e); expect(Math.abs(roadY(tube, s, 0, 0) - heightAt(p.x, p.z)), node).toBeLessThan(0.1); for (let q = 0; q + 6 < e.len; q += 3) { const a = along(e, q), b = along(e, q + 6), l = offsetPose(a, e.hw), r = offsetPose(a, -e.hw); expect(Math.abs(heightAt(a.x, a.z) - heightAt(b.x, b.z)) / 6).toBeLessThan(0.06); expect(Math.abs(heightAt(...l) - heightAt(...r)) / (2 * e.hw)).toBeLessThan(0.05); } }
  });
  it('leaves 5.2 m over both lanes, whatever hangs under the vault', () => {
    for (const x of [1.5, 3.2, 4.9, 6.6, 8.3]) expect(vaultAt(x - TUBE.mid)).toBeGreaterThan(5.2); let n = 0;
    for (const p of tubeMesh(net)) for (let i = 0; i < p.pos.length / 3; i++) { const x = TUBE.mid + p.at[i * 3 + 1]! * p.side, h = p.at[i * 3 + 2]!, kind = p.nor[i * 4 + 3]!; n++; if (x > 1.45 && x < 8.35 && h < 5.2 && h > 0.06) throw new Error(`something of kind ${kind} hangs ${h.toFixed(2)} m over the lane at ${p.at[i * 3]}`); } expect(n).toBeGreaterThan(50_000);
  });
  it('lies under at least 6 m of ground or sea bed, except behind the portals where it comes up', () => {
    for (let s = P0; s <= P1; s += 4) for (const off of [-10, 0, 10]) { const [x, y, z] = at(s, off, TUBE.crown + TUBE.shell), deep = Math.min(s - P0, P1 - s), sea = coastField(x, z) > 0; const cover = (sea ? -4 : heightAt(x, z)) - y; expect(cover, `${s.toFixed()} ${off} ${sea ? 'sea' : 'land'}`).toBeGreaterThan(sea || deep > 110 ? 6 : 0.3); }
  });
});

describe('streets above, tunnel below', () => {
  const crossings: { s: number; x: number; z: number }[] = []; for (let s = P0 + 60; s < P1 - 60; s += 3) { const p = along(tube, s); if (net.fields(p.x, p.z)[0] < -1) crossings.push({ s, x: p.x, z: p.z }); }
  it('are found by height, on both levels', () => {
    expect(crossings.length).toBeGreaterThan(20); for (const { s, x, z } of crossings) {
      const g = heightAt(x, z), y = roadY(tube, s, 0, 0); expect(net.nearest(x, z).edge.road.tube, `on the map at ${x.toFixed()}, ${z.toFixed()}`).toBeUndefined(); expect(net.nearest(x, z, g).edge.road.tube).toBeUndefined(); expect(net.nearest(x, z, y).edge).toBe(tube);
      expect(World.surface(x, z, net)).toBeCloseTo(g, 6); expect(World.surface(x, z, net, g + 1)).toBeCloseTo(g, 6); expect(World.surface(x, z, net, y + 1)).toBeCloseTo(y, 1); expect(net.tunnelAt(x, z, g)).toBeNull(); expect(net.tunnelAt(x, z, y)!.s).toBeCloseTo(s, 0); expect(net.deckAt(x, z)).toBeCloseTo(y, 1);
      const p = along(tube, s), [lx, lz] = offsetPose(p, 3.2), yaw = Math.atan2(p.tx, p.tz); expect(lanes.nearest(lx, lz, yaw, y)!.path.y).toBeDefined(); expect(lanes.nearest(lx, lz, yaw, g)?.path.y).toBeUndefined();
    }
  });
  it('are routed on their own level, and a mark on the sea means the tunnel', () => {
    const { s, x, z } = crossings[0]!, y = roadY(tube, s, 0, 0), up = net.route([x, z], [-2870, -398]), down = net.route([x, z], [-2870, -398], false, y); expect(lengthOf(down)).toBeGreaterThan(lengthOf(up) + 250);
    const [a, , b] = at(MID, 3); expect(net.nearest(a, b).edge).toBe(tube); expect(net.nearest(a, b, 0).edge.road.tube).toBeUndefined();
  });
  it('keep people, plots and furniture where they belong', () => {
    const g = new PedGraph(net); for (const n of g.nodes) { expect(n.y === undefined || n.y > 0).toBe(true); if (n.spawn) expect(inCut(n.x, n.z), `${n.x.toFixed()},${n.z.toFixed()}`).toBe(false); }
    for (const q of [...dress.props, ...dress.colliders, ...dress.bays]) expect(inCut(q.x, q.z), `${'id' in q ? q.id : ''} ${q.x.toFixed()},${q.z.toFixed()}`).toBe(false); for (const l of gen.lots) for (const c of CUTS) if (areaField(c, l.x, l.z) < 12) throw new Error(`lot ${l.id} beside the ramp`);
    for (const c of land.colliders) { const q = net.tunnelAt(c.x, c.z, c.y); if (q && q.deep > 0 && c.tag !== 'invisible' && c.tag !== 'building') throw new Error(`${c.tag} in the tube at ${q.s.toFixed()}`); }
    for (const c of [...dress.colliders, ...land.colliders]) { if (c.tag === 'median' || c.tag === 'platform' || c.tag === 'invisible') continue; for (const e of net.edges.slice(368)) if (!e.y) { const n = net.nearest(c.x, c.z, heightAt(c.x, c.z)); if (n.edge === e && c.y - c.hy < heightAt(c.x, c.z) + 3 && Math.abs(c.y - heightAt(c.x, c.z)) < 6) expect(n.d, `${c.tag} on ${e.road.id} ${c.x.toFixed(1)},${c.z.toFixed(1)}`).toBeGreaterThan(e.hw - 0.3); } }
  });
  it('do not take part in the same missions', () => {
    const { x, z } = crossings[0]!, run = new MissionRunner(net, [{ id: 'q', no: '1', title: '', brief: '', done: '', reward: 0, needs: [], start: { p: [0, 0] }, car: { model: 'sedan', color: 0, at: { p: [0, 0] }, from: 9 }, actors: {}, steps: [{ kind: 'reach', at: { p: [x, z] }, r: 9, text: '' }, { kind: 'reach', at: { road: 'bogaz-tuneli', at: -2300, side: 1, off: 'lane' }, r: 12, text: '' }, { kind: 'reach', at: { p: [0, 0] }, r: 9, text: '' }] }]);
    const f = (q: { x: number; z: number }, under: boolean): Facts => ({ x: q.x, z: q.z, under, driving: true, own: true, speed: 5, carHealth: 100, carDist: 0, interact: false, boarded: false, busy: false }); run.start('q');
    run.update(0.1, f({ x, z }, true)); expect(run.step).toBe(0); run.update(0.1, f({ x, z }, false)); expect(run.step).toBe(1); const t = run.target()!; expect(t.y).toBeLessThan(-15); run.update(0.1, f(t, false)); expect(run.step).toBe(1); run.update(0.1, f(t, true)); expect(run.step).toBe(2);
  });
  it('are both remembered in a save', () => { const s = { version: 1, player: { x: at(MID)[0], y: at(MID)[1], z: at(MID)[2], yaw: 0, health: 100 }, money: 1, hour: 1, rain: 0, playTime: 0, missions: { completed: [], active: null }, vehicle: null, missionCar: null }; expect(parseSave(s, {}, [])!.player.y).toBeCloseTo(at(MID)[1], 5); });
});

describe('walls of the tunnel', () => {
  const { deck } = buildTunnel(net, new ChunkedBuilder(CHUNK)), walls = new Map<string, number[]>(); for (const [k, v] of deck) { const c = k.split('|')[0]!; walls.set(c, (walls.get(c) ?? []).concat(v)); }
  /** First surface hit from a point in a direction, and whether it was met from its front. */
  const ray = (o: readonly [number, number, number], d: readonly [number, number, number]): { t: number; front: boolean } => {
    let best = { t: Infinity, front: false }; for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) { const v = walls.get(`${chunkOf(o[0]) + i},${chunkOf(o[2]) + j}`) ?? []; for (let k = 0; k < v.length; k += 9) {
      if (Math.abs(v[k]! - o[0]) > 16 || Math.abs(v[k + 2]! - o[2]) > 16) continue; const e = [v[k + 3]! - v[k]!, v[k + 4]! - v[k + 1]!, v[k + 5]! - v[k + 2]!], f = [v[k + 6]! - v[k]!, v[k + 7]! - v[k + 1]!, v[k + 8]! - v[k + 2]!], h = [d[1] * f[2]! - d[2] * f[1]!, d[2] * f[0]! - d[0] * f[2]!, d[0] * f[1]! - d[1] * f[0]!], a = e[0]! * h[0]! + e[1]! * h[1]! + e[2]! * h[2]!; if (Math.abs(a) < 1e-12) continue;
      const s = [o[0] - v[k]!, o[1] - v[k + 1]!, o[2] - v[k + 2]!], u = (s[0]! * h[0]! + s[1]! * h[1]! + s[2]! * h[2]!) / a, q = [s[1]! * e[2]! - s[2]! * e[1]!, s[2]! * e[0]! - s[0]! * e[2]!, s[0]! * e[1]! - s[1]! * e[0]!], w = (d[0] * q[0]! + d[1] * q[1]! + d[2] * q[2]!) / a, t = (f[0]! * q[0]! + f[1]! * q[1]! + f[2]! * q[2]!) / a; if (u >= -1e-6 && w >= -1e-6 && u + w <= 1 + 1e-6 && t > 0 && t < best.t) best = { t, front: a > 0 };
    } } return best;
  };
  it('close around the road from portal to portal, and face inwards', () => {
    for (let s = P0 + 1.7; s < P1 - 1; s += 7.3) for (const side of [1, -1]) { const p = along(tube, s), o = at(s, side * TUBE.mid, 2.5); for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2 + 0.1, c = Math.cos(a), v = Math.sin(a), hit = ray(o, [-p.tz * c, v, p.tx * c]); expect(hit.t, `${s.toFixed(1)} ${side} ${k}`).toBeLessThan(6.2); expect(hit.t).toBeGreaterThan(2.3); expect(hit.front, `${s.toFixed(1)} ${side} ${k}`).toBe(true); } }
  });
  it('carry the road without a step from the street down and up again', () => {
    for (const off of [-6.6, -3.2, 3.2, 6.6]) for (let s = 0.5; s < tube.len - 0.5; s += 3.1) { const o = at(s, off, 1.6), hit = ray(o, [0, -1, 0]); expect(hit.t, `${s.toFixed(1)} ${off}`).toBeGreaterThan(1.3); expect(hit.t, `${s.toFixed(1)} ${off}`).toBeLessThan(1.9); expect(hit.front).toBe(true); }
  });
  it('hold a free camera inside, on both sides, and leave it alone everywhere else', () => {
    for (const [off, h] of [[12, 2], [0, 3], [5, 9], [-11, 1], [-5, -1]] as const) { const [x, y, z] = at(MID, off, h), c = { x, y, z }; keepInside(net, c); const q = net.tunnelAt(c.x, c.z, c.y)!; expect(Math.abs(Math.abs(q.off) - TUBE.mid), `${off},${h}`).toBeLessThan(widthAt(q.h) - 0.3); expect(q.h).toBeLessThan(vaultAt(Math.abs(q.off) - TUBE.mid) - 0.1); expect(q.h).toBeGreaterThan(0.2); }
    const [x, , z] = at(P0 + 200), up = { x, y: heightAt(x, z) + 2, z }; keepInside(net, up); expect(up).toEqual({ x, y: heightAt(x, z) + 2, z });
  });
  it('leave only the road to stand on in the open cuts, however high a car comes in', () => {
    let n = 0; for (const s of [15, 25, 40, 60, 80, tube.len - 80, tube.len - 50, tube.len - 25]) for (const off of [0, 3.2, 6.3, 8.4]) { const [x, y, z] = at(s, off); if (!inCut(x, z)) continue; n++; for (const h of [0, 1, 3, 6]) expect(Math.abs(World.surface(x, z, net, y + h) - y), `${s} ${off} ${h}`).toBeLessThan(0.3); } expect(n).toBeGreaterThan(20);
  });
  it('keep the ground above them closed and the ramps open', () => {
    for (const s of [P0 - 30, P1 + 30]) { const [x, , z] = at(s, 3); expect(inCut(x, z)).toBe(true); } for (const s of [P0 + 5, P1 - 5]) { const [x, , z] = at(s, 3); expect(inCut(x, z)).toBe(false); }
    const c = gen.base(chunkOf(at(P0 - 40)[0]), chunkOf(at(P0 - 40)[2])).collision, [x, y, z] = at(P0 - 40, 4); let over = 0; for (const m of c) for (let i = 0; i + 2 < m.i.length; i += 3) { const P = [0, 1, 2].map((k) => m.i[i + k]! * 3), sg = P.map((a, k) => { const b = P[(k + 1) % 3]!; return (m.v[b]! - m.v[a]!) * (z - m.v[a + 2]!) - (m.v[b + 2]! - m.v[a + 2]!) * (x - m.v[a]!); }); if ((sg.every((t) => t <= 0) || sg.every((t) => t >= 0)) && Math.max(...P.map((a) => m.v[a + 1]!)) > y + 1) over++; } expect(over).toBe(0);
    for (const { sea, bed } of dryGaps(net)) { expect(Math.hypot(sea[2] - sea[0], sea[3] - sea[1])).toBeGreaterThan(120); for (const q of [[bed[0], bed[1]], [bed[2], bed[3]]] as const) expect(coastField(...q)).toBeLessThan(-12); }
  });
  it('are made of few triangles and stay in the budget of a chunk', () => { const m = tubeMesh(net); expect(m.reduce((n, p) => n + p.idx.length / 3, 0)).toBeLessThan(120_000); expect(m.some((p) => p.nor.some((v, i) => i % 4 === 3 && v === KIND.niche))).toBe(true); for (const s of [P0 - 60, P1 + 60]) { const [x, , z] = at(s), b = gen.base(chunkOf(x), chunkOf(z)); expect([...b.ground, ...b.walls].reduce((n, g) => n + g.idx.length / 3, 0)).toBeLessThan(110_000); } });
});
