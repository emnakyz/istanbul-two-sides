import { describe, expect, it } from 'vitest';
import { AREAS, BUS_STOPS, LANDMARKS, ROADS, TERRAIN, WALLS, hasChunk, heightAt, inPlay, rampDrop, regionAt, type V2 } from '../../src/world/plan';
import { LEVENT_LANDMARKS, LEVENT_ROADS, RAMPS } from '../../src/world/plan/levent';
import { RoadNetwork, along, isClosed, offsetPose, roadY, type Edge } from '../../src/world/roads';
import { CityGen, chunkOf } from '../../src/world/gen';
import { lotCorners, overlap, rectDist } from '../../src/world/lots';
import { GENERATORS, buildFarLandmarks } from '../../src/world/landmarks2';
import { ChunkedBuilder } from '../../src/world/meshBuilder';
import { hasCrossing } from '../../src/world/markings';
import { LaneGraph } from '../../src/ai/lanes';
import { PedGraph } from '../../src/ai/pedgraph';

/** x, z, height of v2.1.1 in the older districts, closest to the new one. */
const OLD: readonly (readonly [number, number, number])[] = [[-2430, -1980, 24.4278], [-2440, -1920, 23.2739], [-2560, -1800, 25.0436], [-2500, -1780, 24.4081], [-2420, -1760, 24.7722], [-2900, -1740, 46.1830], [-3030, -1700, 47.1627], [-2880, -1600, 43.3214], [-2850, -1480, 40.6891], [-2960, -1300, 35.7503], [-2300, -1970, 9.1438], [-2600, -1500, 11.5222], [-2550, -1340, 4.6925], [-2860, -820, 12.3781], [-2900, -300, 8.8611], [-1900, -1000, 4.4567], [-1500, -300, 7.6806], [-700, 60, 2.8119]];
const net = new RoadNetwork(), open = (e: Edge): boolean => !isClosed(net, e), lanes = new LaneGraph(net), gen = new CityGen(), { dress, land } = gen.statics(), own = net.edges.filter((e) => LEVENT_ROADS.includes(e.road)), decks = own.filter((e) => e.y), solids = [...dress.colliders, ...land.colliders].filter((c) => c.x < -2380 && c.z < -1790);
const cross = (a: V2, b: V2, c: V2, d: V2): boolean => { const s = (p: V2, q: V2, r: V2): number => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return s(a, b, c) * s(a, b, d) < 0 && s(c, d, a) * s(c, d, b) < 0; };
const plot = (l: { x: number; z: number; yaw: number; foot: readonly [number, number] }): { x: number; z: number; yaw: number; w: number; d: number } => ({ x: l.x, z: l.z, yaw: l.yaw, w: l.foot[0], d: l.foot[1] });

describe('the older districts', () => {
  it('keep their ground, edge numbers and house plots', () => {
    for (const [x, z, h] of OLD) expect(heightAt(x, z), `${x},${z}`).toBeCloseTo(h, 3);
    expect(new Set(ROADS.map((r) => r.id)).size).toBe(ROADS.length); expect(own[0]!.id).toBe(317); expect(net.edges.slice(317, 317 + own.length)).toEqual(own); /* the northern bridge follows */
    expect(gen.lots.findIndex((l) => /^(sisli|levent|maslak)$/.test(l.region))).toBe(2070); expect(gen.lots[1879]!.region).toMatch(/istiklal|taksim/);
  });
  it('lie, with the new one, inside the limits a save may name', () => { for (const e of own) for (const [x, z] of e.pts) { expect(z).toBeGreaterThan(TERRAIN.z0 + 100); expect(x).toBeGreaterThan(TERRAIN.x0 + 100); } });
});

describe('roads of Levent and Maslak', () => {
  it('lead from Beşiktaş over Levent and Maslak to Taksim and back without a gap, a wall or a missing chunk', () => {
    const at: readonly V2[] = [[-2540, -1440], [-2656, -2310], [-2692, -2850], [-2892, -1640]];
    for (const way of [at, [...at].reverse()]) for (let k = 0; k + 1 < way.length; k++) {
      const r = net.route(way[k]!, way[k + 1]!); for (let i = 2; i < r.length - 1; i++) {
        const a = r[i - 1]!, b = r[i]!; expect(Math.hypot(b[0] - a[0], b[1] - a[1])).toBeLessThan(26); expect(inPlay(...b), b.join()).toBe(true); expect(hasChunk(chunkOf(b[0]), chunkOf(b[1]))).toBe(true); for (const w of WALLS) for (let j = 0; j + 1 < w.length; j++) expect(cross(a, b, w[j]!, w[j + 1]!), b.join()).toBe(false);
      }
    }
  });
  it('are one network for cars: every lane reaches every other one', () => {
    const mine = lanes.lanes.filter((l) => own.includes(l.edge)), from = lanes.lanes.find((l) => l.from === 'Or7' && l.to === 'XL')!, seen = new Set([from]); for (const l of seen) for (const c of l.out) seen.add(c.b); expect(mine.filter((l) => !seen.has(l)).map((l) => `${l.from}-${l.to}`)).toEqual([]);
    const back = new Set([lanes.lanes.find((l) => l.from === 'XL' && l.to === 'Or7')!]), into = new Map<unknown, typeof mine>(); for (const l of lanes.lanes) for (const c of l.out) into.set(c.b, [...(into.get(c.b) ?? []), l]); for (const l of back) for (const p of into.get(l) ?? []) back.add(p); expect(mine.filter((l) => !back.has(l)).map((l) => `${l.from}-${l.to}`)).toEqual([]);
  });
  it('climb gently and keep a distance to the walls', () => {
    for (const e of own) if (!e.y) for (let s = 0; s + 6 < e.len; s += 3) { const a = along(e, s), b = along(e, s + 6); expect(Math.abs(heightAt(a.x, a.z) - heightAt(b.x, b.z)) / 6, `${e.road.id} ${s}`).toBeLessThan(0.1); if (open(e)) for (const o of [-e.hw, e.hw]) expect(inPlay(...offsetPose(a, o)), `${e.road.id} ${s}`).toBe(true); }
  });
  it('are free of posts, furniture and walls on every lane', () => {
    const bad = solids.filter((c) => c.tag !== 'median' && c.tag !== 'platform' && c.y + c.hy > heightAt(c.x, c.z) + 0.3 && c.y - c.hy < heightAt(c.x, c.z) + 3.4).filter((c) => { const n = net.nearest(c.x, c.z, heightAt(c.x, c.z), true); return open(n.edge) && n.d < (n.edge.road.lanes * n.edge.road.laneW + n.edge.road.median) / 2 - 0.2 && net.fields(c.x, c.z)[0] < -0.2 && inPlay(c.x, c.z) && !(n.edge.road.median && n.d < n.edge.road.median / 2); });
    expect(bad.map((c) => `${c.tag} ${c.x.toFixed(1)},${c.z.toFixed(1)}`)).toEqual([]);
  });
  it('have no zebra where the motorway forks, and nobody walks along it', () => {
    for (const id of ['K0', 'M1', 'M2']) { const n = net.nodes.get(id)!; expect(hasCrossing(net, id)).toBe(false); expect(dress.props.filter((p) => p.id === 'street_lamp' && Math.hypot(p.x - n.x, p.z - n.z) < 17).map((p) => `lamp in the fork ${id} ${p.x.toFixed()},${p.z.toFixed()}`)).toEqual([]); } for (const id of ['Zk', 'L1', 'L2', 'L3', 'Ms']) expect(hasCrossing(net, id)).toBe(true);
    const g = new PedGraph(net), wide = own.filter((e) => e.road.walk < 1.5 && !e.y); for (const n of g.nodes) if (n.z < -1790 && n.x < -2380) for (const e of wide) for (let s = 40; s < e.len - 40; s += 8) { const p = along(e, s); expect(Math.hypot(p.x - n.x, p.z - n.z)).toBeGreaterThan(e.hw); }
    const near = ([x, z]: V2): (typeof g.nodes)[number] => g.near(x, z, 30).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]!, seen = new Set([near([-2895, -1640])]); for (const n of seen) for (const l of n.links) seen.add(l.to); for (const p of [[-2660, -2300], [-2560, -2370], [-2690, -2640], [-2700, -2860], [-2430, -1990]] as const) expect(seen.has(near(p)), p.join()).toBe(true);
  });
  it('have a region of their own everywhere and bus stops on real streets', () => { for (const e of own) for (const [x, z] of e.pts) if (inPlay(x, z)) expect(regionAt(x, z).id, `${x},${z}`).toMatch(/sisli|levent|maslak|taksim|ortakoy/); expect(BUS_STOPS.filter((b) => own.some((e) => e.a === b.a && e.b === b.b)).length).toBeGreaterThan(6); });
});

describe('the elevated roads', () => {
  it('join the ground without a step and never bend sharply', () => {
    expect(decks.length).toBe(2); for (const e of decks) {
      for (const s of [0, e.len]) { const p = along(e, s); expect(Math.abs(roadY(e, s, 0, 0) - heightAt(p.x, p.z)), `${e.road.id} ${s}`).toBeLessThan(0.1); }
      let last = 0; for (let s = 0; s + 4 < e.len; s += 4) { const g = (roadY(e, s + 4, 0, 0) - roadY(e, s, 0, 0)) / 4; expect(Math.abs(g)).toBeLessThan(0.085); if (s) expect(Math.abs(g - last)).toBeLessThan(0.02); last = g; }
    }
  });
  it('are solid from end to end in the chunks they cross', () => { const made = new Map<string, ReturnType<CityGen['base']>['collision']>(); for (const e of decks) for (let s = 2; s < e.len; s += 6) { const p = along(e, s), y = roadY(e, s, 0, 0), c = [-3, 3].flatMap((d) => { const q = along(e, s + d), k = `${chunkOf(q.x)},${chunkOf(q.z)}`; let m = made.get(k); if (!m) made.set(k, (m = gen.base(chunkOf(q.x), chunkOf(q.z)).collision)); return m; }); expect(c.some((m) => { for (let i = 0; i + 2 < m.i.length; i += 3) { const v = [0, 1, 2].map((k) => m.i[i + k]! * 3) as [number, number, number], P = v.map((q) => [m.v[q]!, m.v[q + 2]!] as V2) as [V2, V2, V2], sg = P.map((a, k) => { const b = P[(k + 1) % 3]!; return (b[0] - a[0]) * (p.z - a[1]) - (b[1] - a[1]) * (p.x - a[0]); }); if ((sg.every((t) => t <= 1e-6) || sg.every((t) => t >= -1e-6)) && Math.abs(m.v[v[0] + 1]! - y) < 0.6) return true; } return false; }), `${e.road.id} ${s}`).toBe(true); } }, 60_000);
  it('leave 5 m for the streets below and put no pier on them', () => {
    let over = 0; for (const e of decks) for (let s = 30; s < e.len - 30; s += 2) for (const o of [-8, 0, 8]) { const q = offsetPose(along(e, s), o); if (net.fields(...q)[0] < 0) { over++; expect(roadY(e, s, 0, 0) - 1.6 - heightAt(...q), `${e.road.id} ${s}`).toBeGreaterThan(4.9); } } expect(over).toBeGreaterThan(20);
    const piers = land.colliders.filter((c) => c.hx === 1.45 && c.hy > 2); expect(piers.length).toBeGreaterThan(20); for (const c of piers) expect(net.fields(c.x, c.z)[0], `pier ${c.x.toFixed()},${c.z.toFixed()}`).toBeGreaterThan(1);
    for (const e of decks) for (const l of gen.lots) if (Math.abs(l.x - e.pts[0]![0]) < 700 && Math.abs(l.z - e.pts[0]![1]) < 700) for (const [x, z] of lotCorners(l)) { const n = net.deckAt(x, z); expect(n, `lot ${l.id}`).toBeNull(); }
  });
});

describe('buildings', () => {
  const marks = LANDMARKS.filter((l) => LEVENT_LANDMARKS.includes(l)), towers = marks.filter((l) => l.kind === 'skyscraper');
  it('stand on their plots: off the streets, clear of each other, of houses and of the ways to the car parks', () => {
    const bad: string[] = [], lots = gen.lots.filter((l) => l.z < -1790 && l.x < -2380);
    for (const m of marks) { const c = lotCorners(plot(m)); for (let i = 0; i < 4; i++) for (let k = 0; k < 8; k++) { const a = c[i]!, b = c[(i + 1) % 4]!, x = a[0] + ((b[0] - a[0]) * k) / 8, z = a[1] + ((b[1] - a[1]) * k) / 8; if (net.fields(x, z)[1] < 0.3) bad.push(`${m.id} on a street`); if (net.deckAt(x, z) !== null) bad.push(`${m.id} under a deck`); } for (const o of marks) if (o !== m && overlap(c, lotCorners(plot(o)))) bad.push(`${m.id} in ${o.id}`); for (const l of lots) if (overlap(c, lotCorners(l))) bad.push(`lot ${l.id} in ${m.id}`); for (const q of RAMPS) if (rectDist(plot(m), q.x + (Math.sin(q.yaw) * q.len) / 2, q.z + (Math.cos(q.yaw) * q.len) / 2) < 6) bad.push(`${m.id} on a ramp`); }
    for (const l of lots) for (const [x, z] of lotCorners(l, -0.1)) if (net.fields(x, z)[1] < -0.05) bad.push(`lot ${l.id} on a street`); expect(bad).toEqual([]);
  });
  it('are at least ten towers between 90 and 240 m, all different, that stay over their own plot', () => {
    expect(towers.length).toBeGreaterThanOrEqual(10); const shapes = new Set<string>();
    for (const t of towers) {
      expect(t.height).toBeGreaterThanOrEqual(90); expect(t.height).toBeLessThanOrEqual(240); const b = new ChunkedBuilder(1e6), d = new ChunkedBuilder(1e6), out = { props: [], colliders: [], flags: [], fountains: [], pois: [], clocks: [] }, y0 = heightAt(t.x, t.z); GENERATORS[t.kind]!(t, b, d, out);
      let top = 0, tris = 0, wide = 0; for (const s of [...b.soups.values(), ...d.soups.values()]) { tris += s.pos.length / 9; for (let i = 0; i < s.pos.length; i += 3) { expect(Number.isFinite(s.pos[i]! + s.nor[i]! + s.pos[i + 1]!)).toBe(true); const h = s.pos[i + 1]! - y0; top = Math.max(top, h); if (h > 6) wide = Math.max(wide, rectDist(plot(t), s.pos[i]!, s.pos[i + 2]!)); } }
      expect(wide, `${t.id} leaves its plot`).toBeLessThan(2.2); expect(top, t.id).toBeGreaterThan(t.height * 0.93); expect(top, t.id).toBeLessThan(t.height + 22); expect(tris).toBeLessThan(20_000); expect(out.colliders.length).toBeGreaterThan(3); shapes.add(`${tris}`);
    } expect(shapes.size).toBe(towers.length);
  });
  it('show in the far city', () => { const far = new ChunkedBuilder(1e6); buildFarLandmarks(far); let high = 0; for (const s of far.soups.values()) for (let i = 1; i < s.pos.length; i += 3) if (s.pos[i]! > 200) high++; expect(high).toBeGreaterThan(200); });
  it('leave small houses with gardens behind the towers', () => { const v = gen.lots.filter((l) => /^(sulun|menekse)$/.test(l.roadId) && inPlay(l.x, l.z)); expect(v.length).toBeGreaterThan(20); for (const l of v) { expect(l.floors).toBeLessThanOrEqual(3); expect(net.fields(l.x + (Math.sin(l.yaw) * l.d) / 2, l.z + (Math.cos(l.yaw) * l.d) / 2)[1]).toBeGreaterThan(3); } });
  it('keep to the budget of a chunk', () => { // 100 k triangles for ground and walls, 60 k and the denser street of Şişli 95 k near by
    const tris = (l: readonly { idx: ArrayLike<number> }[]): number => l.reduce((n, g) => n + g.idx.length / 3, 0); for (const [cx, cz] of [[-21, -18], [-21, -19], [-22, -19], [-21, -21], [-20, -18], [-23, -16]] as const) { const b = gen.base(cx, cz); expect(tris([...b.ground, ...b.walls]), `base ${cx},${cz}`).toBeLessThan(100_000); expect(b.ground.length + b.walls.length).toBeLessThanOrEqual(6); expect(tris(gen.near(cx, cz).detail), `near ${cx},${cz}`).toBeLessThan(95_000); }
  });
});

describe('ways down to the car parks', () => {
  it('are holes in the ground with a slope in them, closed at the end', () => {
    for (const r of RAMPS) {
      const s = Math.sin(r.yaw), c = Math.cos(r.yaw), at = (f: number): V2 => [r.x + s * f, r.z + c * f]; expect(rampDrop(...at(-1))).toBe(0); expect(rampDrop(...at(r.len - 0.5))).toBeGreaterThan(r.depth * 0.9); expect(rampDrop(...at(r.len + 2))).toBe(0); expect(AREAS.some((a) => a.mat === 'void' && a.poly!.some(([x, z]) => Math.hypot(x - r.x, z - r.z) < r.w))).toBe(true);
      const [mx, mz] = at(r.len / 2), k = gen.base(chunkOf(mx), chunkOf(mz)), y = heightAt(mx, mz); for (const g of k.collision) for (let i = 0; i < g.v.length; i += 3) if (Math.hypot(g.v[i]! - mx, g.v[i + 2]! - mz) < 2) expect(g.v[i + 1]!).toBeLessThan(y - 0.4);
      const [ex, ez] = at(r.len + 0.2); expect(land.colliders.some((q) => q.tag === 'building' && rectDist({ x: q.x, z: q.z, yaw: q.yaw, w: q.hx * 2, d: q.hz * 2 }, ex, ez) < 0.5), 'gate').toBe(true); expect(net.fields(...at(-1.5))[1]).toBeLessThan(2.5);
    }
  });
});
