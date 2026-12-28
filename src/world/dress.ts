/** Street furniture, trees and parking bays derived from the road graph and the plan. */
import { Rng } from '../core/rng';
import { AREAS, BED, BUS_STOPS, CHUNK, CURB, CUTS, ISLANDS, ISTIKLAL_TRAM, SIGNALS, TERRAIN, areaBox, areaField, coastField, hasChunk, heightAt, inCut, onDrive, playDist, type V2, LANDMARKS } from './plan';
import { MONUMENT, TAKSIM_MASTS, TAXI_RANK } from './plan/taksim';
import { along, cumulative, isClosed, offsetPose, type Edge, type RoadNetwork } from './roads';

const at2 = (e: Edge, s: number): V2 => { const p = along(e, s); return [p.x, p.z]; };
import { LANTERN, MAST, spans } from './avenue';
import { isRank } from './business';
import { STOP_AT, hasCrossing } from './markings';
import { rectDist, type Lot } from './lots';
import type { BoxCollider, Placement } from './buildings';

export interface ParkingBay { x: number; z: number; yaw: number; /** Always this model. */ id?: string }
export interface Lamp { x: number; y: number; z: number; /** Width of the pool of light, 1 = street lamp. */ pool?: number }
export interface Dressing { props: Placement[]; colliders: BoxCollider[]; bays: ParkingBay[]; lamps: Lamp[]; signs: { x: number; y: number; z: number; yaw: number; kind: 'ped' | 'noPark' | 'limit50' | 'yield' | 'park' | 'stop' }[]; signals: SignalPole[]; /** Homes of the live cats (src/ai/cats.ts). */ cats: { x: number; z: number; yaw: number }[]; }
/** One traffic light head, facing the arriving traffic of `edge` at `node`. */
export interface SignalPole { x: number; y: number; z: number; yaw: number; node: string; edge: number }

/** Points with a radius in 32 m cells. */
class Spots {
  private readonly m = new Map<number, [number, number, number][]>();
  add(x: number, z: number, r: number): void { const k = Math.floor(x / 32) * 4096 + Math.floor(z / 32), a = this.m.get(k); if (a) a.push([x, z, r]); else this.m.set(k, [[x, z, r]]); }
  hit(x: number, z: number, r: number): boolean { const i = Math.floor(x / 32), j = Math.floor(z / 32); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const t of this.m.get((i + a) * 4096 + j + b) ?? []) if (Math.hypot(t[0] - x, t[1] - z) < t[2] + r) return true; return false; }
}

/** The older districts are furnished without the newest one, so that every lamp, tree and parked car stays; what stands in its way goes, and its own streets come last. */
export function dressStreets(now: RoadNetwork, lots: Lot[], busy: BoxCollider[]): Dressing {
  let net = now.older, r = new Rng(1923); const d: Dressing = { props: [], colliders: [], bays: [], lamps: [], signs: [], signals: [], cats: [] };
  const taken = new Spots(); for (const c of busy) if (c.tag !== 'platform' && c.tag !== 'invisible' && c.tag !== 'hedge') { // long boxes are several spots; hedges stand behind the pavement
    const long = Math.max(c.hx, c.hz), n = Math.ceil(long / 8), ax = c.hx >= c.hz, sx = ax ? Math.cos(c.yaw) : Math.sin(c.yaw), sz = ax ? -Math.sin(c.yaw) : Math.cos(c.yaw); if (long > 60) continue;
    for (let i = 0; i < n; i++) { const t = -long + ((i + 0.5) * 2 * long) / n; taken.add(c.x + sx * t, c.z + sz * t, Math.max(Math.min(8, Math.min(c.hx, c.hz)), long / n)); }
  }
  // Raised floors of landmarks (terraces, stairs, sports grounds): nothing from the street stands on them
  const floors = busy.filter((c) => c.tag === 'platform').map((c) => ({ x: c.x, z: c.z, yaw: c.yaw, w: c.hx * 2, d: c.hz * 2, r: Math.hypot(c.hx, c.hz) })), onFloor = (x: number, z: number, rad: number): boolean => floors.some((f) => Math.abs(f.x - x) < f.r + rad && Math.abs(f.z - z) < f.r + rad && rectDist(f, x, z) < rad);
  const lotsAt = new Map<number, Lot[]>(); for (const l of lots) { const k = Math.floor(l.x / 32) * 4096 + Math.floor(l.z / 32), a = lotsAt.get(k); if (a) a.push(l); else lotsAt.set(k, [l]); }
  const byLot = (x: number, z: number, d: number): boolean => { const i = Math.floor(x / 32), j = Math.floor(z / 32); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const l of lotsAt.get((i + a) * 4096 + j + b) ?? []) if (rectDist(l, x, z) < d) return true; return false; };
  const clear = (x: number, z: number, rad: number): boolean => !onDrive(x, z, rad * 0.4) && !taken.hit(x, z, rad) && !onFloor(x, z, rad) && !byLot(x, z, rad * 0.6 + 0.25);
  const put = (id: string, x: number, z: number, yaw: number, rad: number, o: { col?: number; h?: number; scale?: number; check?: boolean; box?: [number, number, number] } = {}): boolean => {
    if (o.check !== false && !clear(x, z, rad)) return false;
    const y = heightAt(x, z) + (net.fields(x, z)[0] < 0 ? 0 : CURB); d.props.push({ id, x, y, z, yaw, scale: o.scale }); taken.add(x, z, rad);
    if (o.box) d.colliders.push({ x, y: y + o.box[1], z, hx: o.box[0], hy: o.box[1], hz: o.box[2], yaw, tag: 'prop' });
    else if (o.col) d.colliders.push({ x, y: y + (o.h ?? 2) / 2, z, hx: o.col, hy: (o.h ?? 2) / 2, hz: o.col, yaw, tag: 'pole' });
    return true;
  };

  // Traffic lights first, so that lamps and trees keep clear of them
  for (const id of SIGNALS) for (const e of now.nodes.get(id)!.edges) {
    const atA = e.a === id, sg = atA ? 1 : -1, p = along(e, atA ? e.trimA + STOP_AT - 0.9 : e.len - e.trimB - STOP_AT + 0.9), q = offsetPose(p, -sg * (e.hw + 0.42)), yaw = Math.atan2(p.tx * sg, p.tz * sg), y = heightAt(q[0], q[1]) + CURB;
    d.signals.push({ x: q[0], y, z: q[1], yaw, node: id, edge: e.id }); d.props.push({ id: 'traffic_light', x: q[0], y, z: q[1], yaw }); d.colliders.push({ x: q[0], y: y + 1.6, z: q[1], hx: 0.1, hy: 1.6, hz: 0.1, yaw, tag: 'pole' }); taken.add(q[0], q[1], 0.7);
  }
  /** One street runs into another round a sharp corner without a junction. A car that cuts it was wedged between hydrant, lamp and tree, so no hydrant stands there. */
  const turns = (id: string): boolean => { const n = net.nodes.get(id)!.edges; if (n.length !== 2) return false; const [a, b] = n.map((o) => { const p = along(o, o.a === id ? 6 : o.len - 6), sg = o.a === id ? 1 : -1; return [p.tx * sg, p.tz * sg] as const; }) as [readonly [number, number], readonly [number, number]]; return a[0] * b[0] + a[1] * b[1] > -0.7; };
  /** Taksim comes last with dice of its own: the streets of the older districts keep every lamp, tree and parked car. */
  const taksim = (e: Edge): boolean => /^(istiklal|taksim)$/.test(e.road.region), north = (e: Edge): boolean => /^(kuzey-kopru|anadoluhisari|kavacik)$/.test(e.road.region), newest = (e: Edge): boolean => /^(sisli|levent|maslak)$/.test(e.road.region) || north(e), young = (e: Edge): boolean => taksim(e) || newest(e), bend = (e: Edge, s: number): boolean => [-13, 0, 13].some((d) => { const a = along(e, s + d - 7), b = along(e, s + d + 7); return a.tx * b.tx + a.tz * b.tz < 0.985; }), furnish = (e: Edge): void => { // no parking in tight bends and just before or after them
    if (e.y) return; // the bridge brings its own furniture
    if (!e.road.lanes) { avenue(e); return; } if (e.road.walk < 1.5) { motorway(e); return; }
    const R = e.road, cA = hasCrossing(net, e.a), cB = hasCrossing(net, e.b), fork = (id: string): number => (net.nodes.get(id)!.edges.length > 2 ? 14 : 1) /* a slip road leaves the motorway: cars cut that corner */, s0 = e.trimA + (cA ? 7 : fork(e.a)), s1 = e.len - (/^X[TILEG]$/.test(e.b) ? 0 : e.trimB) - (cB ? 7 : fork(e.b));
    // Now and then a dug-up piece of the parking lane, fenced off; its own dice, so that nothing else of the street moves
    const dig = new Rng(e.id * 131 + 17), side = dig.chance(0.5) ? 1 : -1; if (R.park > 1 && s1 - s0 > 40 && R.fronts !== 'none' && dig.chance(0.13)) {
      const s = dig.range(s0 + 14, s1 - 14), lane = e.hw - R.park, at = (ds: number, off: number): { x: number; z: number; yaw: number } => { const p = along(e, s + ds), q = offsetPose(p, side * off); return { x: q[0], z: q[1], yaw: Math.atan2(p.tx, p.tz) }; }, c = at(0, e.hw - R.park / 2);
      if (clear(c.x, c.z, 2)) {
        const set = (id: string, ds: number, off: number, turn: number, box?: [number, number, number]): void => { const q = at(ds, off); put(id, q.x, q.z, q.yaw + turn, 0.3, { check: false, box }); }, B: [number, number, number] = [0.58, 0.55, 0.25];
        for (const ds of [-2.4, -0.8, 0.8, 2.4]) set('barrier_construction', ds, lane + 0.35, Math.PI / 2, B); for (const ds of [-3.5, 3.5]) set('barrier_construction', ds, e.hw - R.park / 2 + 0.1, 0, B);
        for (const ds of [-4.6, 4.6]) { set('traffic_cone', ds, lane + 0.5, 0); set('traffic_cone', ds * 1.17, lane + 1.1, 0); } set('dumpster', -1.7, e.hw - 0.75, side > 0 ? -Math.PI / 2 : Math.PI / 2, [0.7, 0.6, 0.5]); set('crate', 0.9, e.hw - 0.7, 0.4, [0.35, 0.35, 0.35]); set('crate', 1.9, e.hw - 0.8, 1.1, [0.35, 0.35, 0.35]); taken.add(c.x, c.z, 5.6);
      }
    }
    for (const sd of [1, -1]) {
      const sea = (R.fronts === 'left' && sd === 1) || (R.fronts === 'right' && sd === -1) || R.fronts === 'none', kerb = e.hw + 0.55;
      // Lamps (alternating sides), then trees, then small furniture
      for (let s = s0 + (sd > 0 ? 3 : 14); s < s1; s += R.lanes >= 4 ? 27 : 23) {
        const p = along(e, s), q = offsetPose(p, sd * kerb), yaw = Math.atan2(p.tz * sd, -p.tx * sd);
        if (put('street_lamp', q[0], q[1], yaw, 0.6, { col: 0.12, h: 5 })) { const h = offsetPose(p, sd * (kerb - 1.8)); d.lamps.push({ x: h[0], y: heightAt(q[0], q[1]) + 7.6, z: h[1] }); }
      }
      if (R.walk >= 2 && R.trees?.length !== 0) for (let s = s0 + 6; s < s1 - 2; s += r.range(8.5, 13)) { const p = along(e, s), q = offsetPose(p, sd * (e.hw + 0.95)); if (r.chance(R.id === 'carsi' ? 0.55 : 0.7)) put(r.pick(R.trees ?? ['tree_small']), q[0], q[1], r.range(0, 6.28), 0.9, { col: 0.17, h: 3, scale: r.range(0.8, 1.1) }); }
      for (let s = s0 + 4; s < s1; s += r.range(16, 30)) {
        const p = along(e, s), q = offsetPose(p, sd * (e.hw + 0.7)), yaw = Math.atan2(p.tz * sd, -p.tx * sd), k = r.next();
        if (k < 0.3) put('trash_bin', q[0], q[1], yaw, 0.5, { col: 0.22, h: 1 }); else if (k < 0.45) { if ((s < s0 + 8 && turns(e.a)) || (s > s1 - 8 && turns(e.b))) continue; put('fire_hydrant', q[0], q[1], yaw, 0.4, { col: 0.16, h: 0.8 }); } else if (k < 0.6) put('utility_box', q[0], q[1], yaw, 0.8, { box: [0.45, 0.65, 0.25] });
        else if (k < 0.74 && R.park > 1 && !(young(e) && bend(e, s))) put('dumpster', offsetPose(p, sd * (e.hw - 0.75))[0], offsetPose(p, sd * (e.hw - 0.75))[1], yaw, 1.2, { box: [0.7, 0.6, 0.5] }); else if (k < 0.84 && R.walk > 3) put('bench', offsetPose(p, sd * (e.hw + 1.3))[0], offsetPose(p, sd * (e.hw + 1.3))[1], yaw + Math.PI, 1.1, { box: [0.85, 0.4, 0.3] }); else if (k < 0.92 && R.walk > 4) put('planter', q[0], q[1], yaw, 0.9, { box: [0.5, 0.4, 0.4] });
      }
      if (sea) continue;
      if (R.park > 1) for (let s = s0 + 4; s < s1 - 4; s += 5.8) { const p = along(e, s + 2.9), q = offsetPose(p, sd * (e.hw - R.park / 2 - 0.05)); if (r.chance(newest(e) ? 0.38 : young(e) ? 0.48 : 0.7) && clear(q[0], q[1], 1.4) && !(young(e) && bend(e, s + 2.9))) { d.bays.push({ x: q[0], z: q[1], yaw: Math.atan2(p.tx * sd, p.tz * sd), ...(newest(e) ? { id: r.pick(['sedan', 'hatchback', 'hatchback', 'suv']) } : {}) }); taken.add(q[0], q[1], 1.6); } } // three models are enough here: every further one costs a dozen draw calls
    }
    // Junction furniture: bollards on corners, signs in the approach
    for (const [has, sg, tr] of [[cA, 1, e.trimA], [cB, -1, e.len - e.trimB]] as const) if (has) for (const sd of [1, -1]) {
      for (let i = 0; i < 3; i++) { const p = along(e, tr + sg * (4.6 + i * 1.5)), q = offsetPose(p, sd * (e.hw + 0.35)); put('bollard', q[0], q[1], 0, 0.3, { col: 0.09, h: 0.9 }); }
      const p = along(e, tr + sg * 9.6), q = offsetPose(p, -sg * (e.hw + 0.45)); if (sd > 0) { d.signs.push({ x: q[0], y: heightAt(q[0], q[1]) + CURB, z: q[1], yaw: Math.atan2(p.tx * sg, p.tz * sg), kind: r.pick(['ped', 'noPark', 'limit50', 'ped', 'yield'] as const) }); d.colliders.push({ x: q[0], y: heightAt(q[0], q[1]) + 1.3, z: q[1], hx: 0.05, hy: 1.2, hz: 0.05, yaw: 0, tag: 'pole' }); }
    }
    if (R.median > 1) for (let s = s0 + 5; s < s1 - 4; s += 7) { const p = along(e, s); d.props.push({ id: s % 21 < 7 ? 'tree_cypress' : r.chance(0.5) ? 'bush_1' : 'bush_2', x: p.x, y: heightAt(p.x, p.z) + 0.2, z: p.z, yaw: r.range(0, 6), scale: r.range(0.7, 1) }); }
  };
  for (const e of net.edges) if (!young(e)) furnish(e);

  for (const e of now.edges) if (isClosed(now, e) && e.road.lanes) { // barriers where the street leaves the playable area
    const atA = now.nodes.get(e.a)!.edges.length === 1; let s = atA ? 0 : e.len; const sg = atA ? 1 : -1; while (s > 0.5 - 1 && s < e.len + 1 && playDist(...at2(e, s)) > -2.5) s += sg; const p = along(e, s), yaw = Math.atan2(p.tx, p.tz), n = Math.round((e.hw * 2) / 2.3);
    for (let i = 0; i < n; i++) { const q = offsetPose(p, -e.hw + ((i + 0.5) * 2 * e.hw) / n), y = heightAt(q[0], q[1]); d.props.push({ id: i % 3 === 1 ? 'barrier_construction' : 'barrier_concrete', x: q[0], y, z: q[1], yaw }); d.colliders.push({ x: q[0], y: y + 0.6, z: q[1], hx: e.hw / n + 0.05, hy: 0.6, hz: 0.35, yaw, tag: 'prop' }); taken.add(q[0], q[1], 1.6); }
  }

  // Bus stops
  for (const b of BUS_STOPS) {
    const e = now.edges.find((q) => (q.a === b.a && q.b === b.b) || (q.a === b.b && q.b === b.a)); if (!e) throw new Error(`bus stop ${b.name}: no road ${b.a}-${b.b}`);
    const fwd = e.a === b.a, p = along(e, e.len * (fwd ? b.t : 1 - b.t)), sd = fwd ? b.side : -b.side, q = offsetPose(p, sd * (e.hw + Math.min(2.3, e.road.walk - 0.9))), yaw = Math.atan2(p.tz * sd, -p.tx * sd), y = heightAt(q[0], q[1]);
    d.props.push({ id: 'bus_stop', x: q[0], y: y + CURB, z: q[1], yaw }); d.colliders.push({ x: q[0] - Math.sin(yaw) * 0.6, y: y + 1.2, z: q[1] - Math.cos(yaw) * 0.6, hx: 1.9, hy: 1.2, hz: 0.08, yaw, tag: 'prop' }); taken.add(q[0], q[1], 2.6);
  }

  // Green areas: scattered trees and bushes, denser away from paths
  const hard = AREAS.filter((a) => a.id !== 'park' && !(a.mat === 'grass' && a.keepOut)).map((a) => ({ a, b: areaBox(a) })), inHard = (x: number, z: number, g: number): boolean => hard.some(({ a, b }) => x > b[0] - g && x < b[2] + g && z > b[1] - g && z < b[3] + g && areaField(a, x, z) < g);
  const scatter = (n: number, x0: number, z0: number, x1: number, z1: number, trees: string[], ok: (x: number, z: number) => boolean): void => { for (let i = 0; i < n; i++) { const x = r.range(x0, x1), z = r.range(z0, z1); if (!ok(x, z) || inHard(x, z, 1.3) || net.fields(x, z)[1] < 1.4 || coastField(x, z) > -3) continue; const id = r.pick(trees), bush = id.startsWith('bush'); if (id === 'bench') put('bench', x, z, r.range(0, 6), 1.2, { box: [0.85, 0.4, 0.3] }); else put(id, x, z, r.range(0, 6.28), bush ? 0.8 : 2.2, bush ? { scale: r.range(0.7, 1.2) } : { col: 0.2, h: 3, scale: r.range(0.85, 1.2) }); } };
  scatter(150, -68, -16, -14, 57, ['tree_plane', 'tree_plane', 'tree_pine', 'tree_small', 'bush_1', 'bush_2', 'bush_1'], () => true);
  scatter(520, -380, 122, 380, 153, ['tree_pine', 'tree_plane', 'palm', 'tree_small', 'bush_1', 'bush_2', 'bush_2'], (x) => Math.abs(x) > 42);
  scatter(620, -300, -300, 300, -20, ['tree_plane', 'tree_small', 'tree_pine', 'bush_1'], (x, z) => z > -205 || z < -232 || Math.abs(x) > 70);
  scatter(260, -170, -10, 165, 104, ['tree_plane', 'tree_small', 'bush_1', 'bush_2'], () => true);
  // Fixed rows: promenade lamps, benches facing the sea, palms on the ferry plaza, park benches
  for (let x = -372; x < 372; x += 17) { if (coastField(x, 172) > -2.4) continue; const y = 170; if (Math.abs(x) < 40) continue; if (put('lamp_promenade', x, y, 0, 0.4, { col: 0.08, h: 3 })) d.lamps.push({ x, y: heightAt(x, y) + CURB + 3.7, z: y }); put('bench', x + 5, 171, 0, 1.2, { box: [0.85, 0.4, 0.3] }); put('trash_bin', x + 8.4, 171.3, 0, 0.5, { col: 0.22, h: 1 }); if (x % 2 === 0) put('palm', x - 4, 157.5, x, 1, { col: 0.2, h: 3 }); }
  for (const x of [-34, -22, 22, 34]) for (const z of [130, 142, 154]) put('palm', x, z, x + z, 1, { col: 0.2, h: 3, check: false });
  for (const [x, z, a] of [[-33, 24, -2.2], [-47, 24, 2.2], [-46, 10, 0.9], [-33, 11, -0.9], [2, 4, 0], [10, 4, 0], [2, 40, Math.PI], [24, 40, Math.PI], [36, 26, -1.6]] as const) put('bench', x, z, a, 1.1, { box: [0.85, 0.4, 0.3] });
  for (const [x, z] of [[-6, 2], [-6, 14], [-6, 28], [32, 34], [34, 16], [20, -4]] as const) put('planter', x, z, 0, 0.9, { box: [0.5, 0.4, 0.4] });
  put('cart', 4, 10, 0.4, 1.4, { box: [0.7, 0.8, 0.5] }); put('cart', -20, 148, Math.PI, 1.4, { box: [0.7, 0.8, 0.5] }); put('planter', -24, -13, 0, 2, { box: [0.8, 0.5, 0.35] });
  for (let i = 0; i < 5; i++) { put('traffic_cone', 90.5, -112 - i * 3, 0, 0.3, { check: false }); } for (const z of [-104, -128]) put('barrier_concrete', 90.6, z, Math.PI / 2, 1, { box: [1.4, 0.45, 0.25], check: false });
  // Car parks
  const lot = (x0: number, z0: number, n: number, step: number, yaw: number, fill: number): void => { for (let i = 0; i < n; i++) if (r.chance(fill)) d.bays.push({ x: x0 + i * step, z: z0, yaw }); };
  lot(78, 67.5, 24, 2.75, 0, 0.62); lot(78, 92, 24, 2.75, Math.PI, 0.55); lot(78, 79.5, 24, 2.75, 0, 0.3); lot(150, 131, 22, 2.75, 0, 0.5); lot(150, 145.5, 22, 2.75, Math.PI, 0.4);
  for (let i = 0; i < 3; i++) d.bays.push({ x: 24 + i * 5.6, z: 127.5 + i * 0.2, yaw: Math.PI / 2 - 0.036, id: 'taxi' }); // rank on the plaza beside the pavement: Sahil Yolu has no parking lane
  districts(); r = new Rng(1928); for (const e of net.edges) if (taksim(e)) furnish(e); square(); r = new Rng(2200); for (const e of net.edges) if (newest(e) && !north(e)) furnish(e); r = new Rng(2300); for (const e of net.edges) if (north(e)) furnish(e); for (const b of d.bays) if (isRank(b.x, b.z)) b.id = 'taxi';
  // A container or sign that came later than the parking place wins
  const bulky = d.colliders.filter((c) => c.tag === 'prop').map((c) => ({ x: c.x, z: c.z, yaw: c.yaw, w: c.hx * 2, d: c.hz * 2 }));
  d.bays = d.bays.filter((b) => !bulky.some((c) => Math.abs(c.x - b.x) < 5 && Math.abs(c.z - b.z) < 5 && [-1.5, 0, 1.5].some((k) => rectDist(c, b.x + Math.sin(b.yaw) * k, b.z + Math.cos(b.yaw) * k) < 0.9)));
  // Chestnut carts among the simit carts, cats beside benches and bins, fish and bread from a boat at Eminönü beside the bridge and at Üsküdar
  const few = new Rng(1923), quay = { x: -2940, z: -440 }; let carts = 0; while (coastField(quay.x, quay.z) < 3.1) quay.z -= 0.25;
  d.props = d.props.filter((q) => !/boat|yacht/.test(q.id) || Math.hypot(q.x - quay.x, q.z - quay.z) > 20);
  for (const q of [...d.props]) {
    if (q.id === 'cart' && carts++ % 3 === 1) q.id = 'chestnut_cart'; if (q.id === 'yacht' && Math.hypot(q.x + 1991, q.z + 966) < 12) q.id = 'fish_boat';
    if ((q.id === 'bench' || q.id === 'trash_bin') && few.chance(0.06)) { const k = q.id === 'bench' ? 1.25 : 0.6; d.cats.push({ x: q.x + Math.cos(q.yaw) * k, z: q.z - Math.sin(q.yaw) * k, yaw: q.yaw }); }
  }
  d.props.push({ id: 'fish_boat', x: quay.x, y: 0, z: quay.z, yaw: Math.PI / 2 });
  makeRoom(); r = new Rng(2400); net = now; for (const e of now.edges.slice(now.older.edges.length)) furnish(e);
  return d;

  /** Takes away what stands on the streets, squares and ramps of the newest district. */
  function makeRoom(): void {
    const sites = [...CUTS.map(areaBox), ...now.edges.slice(net.edges.length).filter((e) => !e.y).map((e) => areaBox({ id: '', mat: 'void', path: e.pts, width: 2 * (e.hw + e.road.walk) + 20 }))];
    const lost = ({ x, z }: { x: number; z: number }): boolean => sites.some((b) => x > b[0] - 2 && x < b[2] + 2 && z > b[1] - 2 && z < b[3] + 2) && (inCut(x, z, 1) || [0, 1].some((k) => now.fields(x, z)[k]! < 0.25 && net.fields(x, z)[k]! >= 0.25));
    const poles = d.props.filter((q) => /lamp/.test(q.id) && lost(q)); d.lamps = d.lamps.filter((l) => !lost(l) && !poles.some((p) => Math.hypot(p.x - l.x, p.z - l.z) < 2));
    d.props = d.props.filter((q) => !lost(q) || q.id === 'traffic_light'); d.colliders = d.colliders.filter((q) => !lost(q) || q.tag === 'pole' && d.signals.some((s) => s.x === q.x && s.z === q.z)); d.bays = d.bays.filter((q) => !lost(q)); d.signs = d.signs.filter((q) => !lost(q)); d.cats = d.cats.filter((q) => !lost(q));
  }
  /** Motorway on the ground: tall lamps behind the hard shoulder, nothing else. */
  function motorway(e: Edge): void {
    for (const sd of [1, -1]) for (let s = e.trimA + (sd > 0 ? 15 : 28); s < e.len - e.trimB - 13; s += 27) { /* none in the corners where a road forks off */ const p = along(e, s), q = offsetPose(p, sd * (e.hw + 0.9)), h = offsetPose(p, sd * (e.hw - 1.2)); if (north(e) && busy.some((c) => c.tag === 'pole' && Math.hypot(c.x - q[0], c.z - q[1]) < 12)) continue; /* no lamp before a direction board */ if (net.fields(...q)[0] > 0.5 && put('street_lamp', q[0], q[1], Math.atan2(p.tz * sd, -p.tx * sd), 0.6, { col: 0.12, h: 5 })) d.lamps.push({ x: h[0], y: heightAt(...q) + 7.6, z: h[1] }); }
  }
  /** Street without cars: lanterns on cables, benches and planters beside the track, bins and carts along the walls, tables in the side lanes, bollards where a car road begins. */
  function avenue(e: Edge): void {
    const w = e.road.walk, wide = w > 5, at = (s: number, off: number): { q: V2; yaw: number } => { const p = along(e, s); return { q: offsetPose(p, off), yaw: Math.atan2(p.tx, p.tz) }; };
    for (const { s, hung } of spans(e, lots)) { // where nothing can carry a cable, a post by the wall
      const { q } = at(s, hung ? 0 : w - 0.9); if (hung) d.lamps.push({ x: q[0], y: heightAt(...q) + CURB + LANTERN, z: q[1] }); else if (net.fields(...q)[0] > 1 && put('lamp_promenade', q[0], q[1], 0, 0.4, { col: 0.08, h: 3 })) d.lamps.push({ x: q[0], y: heightAt(...q) + CURB + 3.7, z: q[1] });
    }
    for (const [id, atA] of [[e.a, true], [e.b, false]] as const) if (net.nodes.get(id)!.edges.some((o) => o.road.lanes)) for (let o = -w + 0.5, n = Math.round((2 * w - 1) / 1.5), i = 0; i <= n; i++) { const { q } = at(atA ? e.trimA + 1.6 : e.len - e.trimB - 1.6, o + (i * (2 * w - 1)) / n); if (net.fields(...q)[0] > 0.3) put('bollard', q[0], q[1], 0, 0.3, { col: 0.09, h: 0.9, check: false }); }
    const s0 = e.trimA + 8, s1 = e.len - e.trimB - 6;
    if (wide) for (let s = s0, i = 0; s < s1; s += r.range(9, 13), i++) {
      const sd = i % 2 ? 1 : -1, { q, yaw } = at(s, sd * 2.45), k = r.next(); if (ISTIKLAL_TRAM.stops.some(({ i: n }) => Math.hypot(ISTIKLAL_TRAM.pts[n]![0] - q[0], ISTIKLAL_TRAM.pts[n]![1] - q[1]) < 11)) continue; // people get on and off the tram here
      if (k < 0.4) put('bench', q[0], q[1], yaw + sd * 1.5708, 1, { box: [0.85, 0.4, 0.3] }); else if (k < 0.8) put('planter', q[0], q[1], yaw + 1.5708, 1, { box: [0.8, 0.5, 0.35] });
      const b = at(s + 4, -sd * (w - 0.75)).q; if (r.chance(0.45)) put('trash_bin', b[0], b[1], yaw, 0.4, { col: 0.22, h: 1 }); if (r.chance(0.2)) { const c = at(s + 5.5, sd * 5.4); put('cart', c.q[0], c.q[1], c.yaw - sd * 1.5708, 1.2, { box: [0.7, 0.8, 0.5] }); }
    }
    else for (let s = s0; s < s1; s += 3.4) for (const sd of [1, -1]) if (e.road.id !== 'kumbaraci' && e.road.id !== 'galipdede' && r.chance(0.55)) { // meyhane tables along the walls
      const { q, yaw } = at(s + r.range(-0.4, 0.4), sd * (w - 0.62)); if (!put('cafe_table', q[0], q[1], yaw, 0.5, { box: [0.35, 0.38, 0.35] })) continue;
      for (const k of [1, -1]) { const c = at(s + k * 0.78, sd * (w - 0.62)).q; put('cafe_chair', c[0], c[1], yaw + (k > 0 ? Math.PI : 0) + r.range(-0.25, 0.25), 0.2, { check: false }); }
    }
  }
  /** Taksim Square: bollards against cars, lamps and benches around the monument, carts, the taxi rank. */
  function square(): void {
    const [x0, z0, x1, z1] = TAXI_RANK, [mx, mz] = MONUMENT, BENCH = { box: [0.85, 0.4, 0.3] as [number, number, number] };
    for (const b of d.bays) if (b.x > x0 && b.x < x1 && b.z > z0 && b.z < z1) b.id = 'taxi';
    for (const e of net.edges) for (const [road, from, sd] of [['mete', 'Tk1', -1], ['siraselviler', 'Sr3', -1]] as const) if (e.road.id === road && e.a === from) for (let s = road === 'mete' ? 1 : e.len - 32; s < e.len - 2; s += 1.9) { const q = offsetPose(along(e, s), sd * (e.hw + e.road.walk + 0.35)); if (net.fields(...q)[0] > 0.3) put('bollard', q[0], q[1], 0, 0.3, { col: 0.09, h: 0.9 }); }
    const lamp = (x: number, z: number): void => { if (put('lamp_promenade', x, z, 0, 0.4, { col: 0.08, h: 3 })) d.lamps.push({ x, y: heightAt(x, z) + CURB + 3.7, z }); };
    for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; put('flowers', mx + Math.sin(a) * 9.6, mz + Math.cos(a) * 9.6, a, 0.5, { check: false, scale: 1 + 0.15 * (i % 3) }); }
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) * (Math.PI / 4), s = Math.sin(a), c = Math.cos(a); if (i % 2) lamp(mx + s * 16.5, mz + c * 16.5); else for (const k of [-1, 1]) put('bench', mx + s * 16 + c * k * 1.3, mz + c * 16 - s * k * 1.3, a, 1, BENCH); }
    for (const [x, z] of TAKSIM_MASTS) { const y = heightAt(x, z) + CURB; d.lamps.push({ x, y: y + MAST - 0.6, z, pool: 2.3 }); d.colliders.push({ x, y: y + 2, z, hx: 0.16, hy: 2, hz: 0.16, yaw: 0, tag: 'pole' }); taken.add(x, z, 0.5); }
    for (const [x, z, a] of [[-2925, -1600, 0], [-2932, -1600, 0], [-2990, -1612, 0], [-2984, -1612, 0], [-2918, -1560, 1.57], [-2918, -1576, 1.57], [-3004, -1590, -1.57], [-3004, -1598, -1.57]] as const) { put('bench', x, z, a + Math.PI, 1, BENCH); put('planter', x + 2.6 * Math.cos(a), z - 2.6 * Math.sin(a), a, 1, { box: [0.8, 0.5, 0.35] }); }
    for (const [x, z, a, id] of [[-2986, -1538, 0.5, 'cart'], [-2944, -1528, 0.2, 'chestnut_cart'], [-2990, -1574, 1.2, 'cart'], [-2930, -1588, -1.8, 'chestnut_cart'], [-2966, -1624, 3.1, 'cart']] as const) put(id, x, z, a, 1.4, { box: [0.7, 0.8, 0.5] });
    for (const [x, z] of [[-2950, -1540], [-2912, -1596], [-2997, -1586], [-2960, -1614]] as const) put('trash_bin', x, z, 0, 0.5, { col: 0.22, h: 1 });
  }

  /** Parks, squares, promenades, car parks and gardens west of Pendik, from the shape and surface of each area. */
  function districts(): void {
    const LAMP = { col: 0.08, h: 3 }, BENCH = { box: [0.85, 0.4, 0.3] as [number, number, number] }, tree = (id: string, x: number, z: number): boolean => { const bush = id.startsWith('bush'); return put(id, x, z, r.range(0, 6.28), bush ? 0.8 : 2.2, bush ? { scale: r.range(0.7, 1.2) } : { col: 0.2, h: 3, scale: r.range(0.85, 1.2) }); };
    const lamp = (x: number, z: number): void => { if (put('lamp_promenade', x, z, 0, 0.4, LAMP)) d.lamps.push({ x, y: heightAt(x, z) + CURB + 3.7, z }); };
    // Squares: planted beds with benches around them, café corners between them
    ISLANDS.forEach(([x, z, yaw, kind], n) => {
      const c = Math.cos(yaw), s = Math.sin(yaw), at = (u: number, v: number): V2 => [x + u * c + v * s, z - u * s + v * c], set = (id: string, u: number, v: number, turn: number, o: Parameters<typeof put>[5] = {}): boolean => put(id, ...at(u, v), yaw + turn, 0.6, { check: false, ...o });
      if (kind) {
        for (const u of [-1.9, 1.9]) { set('parasol', u, 0, 0, { col: 0.05, h: 2.4 }); set('cafe_table', u + 0.45, 0.3, r.range(0, 3), { box: [0.35, 0.38, 0.35] }); for (let k = 0; k < 4; k++) if (r.chance(0.85)) { const a = k * 1.5708 + 0.4; set('cafe_chair', u + 0.45 + Math.sin(a) * 0.8, 0.3 + Math.cos(a) * 0.8, a + Math.PI + r.range(-0.3, 0.3)); } }
        if (n % 3 === 0) set('cart', 0, -2.6, 0, { box: [0.7, 0.8, 0.5] }); taken.add(x, z, 4.5); return;
      }
      const [big, low] = r.pick([['tree_plane', 'flowers'], ['tree_plane', 'bush_2'], ['palm', 'flowers'], ['tree_pine', 'bush_1'], ['tree_small', 'flowers']] as const);
      for (const u of [-3, 3]) set(big, u, 0, r.range(0, 6), { col: 0.2, h: 3, scale: r.range(0.85, 1.1) }); for (const u of [-1.2, 1.2]) set(low, u, r.range(-0.5, 0.5), r.range(0, 6), { scale: r.range(0.8, 1.1) });
      for (const v of [1, -1]) { set('bench', v * 1.7, v * (BED.hz + 0.75), v > 0 ? 0 : Math.PI, BENCH); if (r.chance(0.5)) set('trash_bin', v * 3.1, v * (BED.hz + 0.7), 0, { col: 0.22, h: 1 }); }
      const q = at(BED.hx + 1.1, 0); lamp(q[0], q[1]); taken.add(x, z, 6);
    });
    // Boats tied up along the promenades, away from the ferry piers; their own dice as well
    const sea = new Rng(1453), piers = LANDMARKS.filter((l) => /iskele/.test(l.id));
    for (const a of AREAS) if (a.path && a.mat === 'promenade' && a.path[0]![0] < -400) {
      const c = cumulative([...a.path] as V2[]), side = coastField(...offsetPose(along(c, c.len / 2), a.width! / 2)) > coastField(...offsetPose(along(c, c.len / 2), -a.width! / 2)) ? 1 : -1;
      for (let s = 12; s < c.len - 10; s += sea.range(15, 42)) {
        const p = along(c, s), [id, half, len] = sea.pick([['fishing_boat', 1.95, 5.5], ['fishing_boat_2', 2.4, 6.5], ['rowboat', 1.1, 2.1], ['rowboat', 1.1, 2.1], ['yacht', 2.3, 11]] as const);
        for (let o = 0; o < a.width!; o += 0.5) {
          const q = offsetPose(p, side * o); if (coastField(q[0], q[1]) < half + 0.7) continue;
          const free = [-1, -0.5, 0.5, 1].every((k) => coastField(q[0] + p.tx * len * k, q[1] + p.tz * len * k) > half * 0.6 + 0.4); if (free && [-1, 0, 1].every((k) => net.deckAt(q[0] + p.tx * (len + 5) * k, q[1] + p.tz * (len + 5) * k) === null) && !piers.some((l) => Math.hypot(l.x - q[0], l.z - q[1]) < 90)) d.props.push({ id, x: q[0], y: 0, z: q[1], yaw: Math.atan2(p.tx, p.tz) + (sea.chance(0.5) ? Math.PI : 0) }); break;
        }
      }
    }
    for (const a of AREAS) {
      const b = areaBox(a); if (b[2] > -384 && a.id !== 'rail-w') continue; if (a.id === 'rail-w' || a.id === 'kizkulesi') continue;
      const inside = (x: number, z: number, m: number): boolean => areaField(a, x, z) < -m && net.fields(x, z)[1] > 0.8 && coastField(x, z) < -1.6 && AREAS.every((o) => o === a || AREAS.indexOf(o) > AREAS.indexOf(a) || areaField(o, x, z) > 0.9);
      if (a.id === 'tk-tarh') continue; // flower bed of the monument: see square()
      if (a.path && a.mat === 'promenade') { // shore promenade: lamps, benches facing the water, a palm in between
        const c = cumulative([...a.path] as V2[]), h = a.width! / 2;
        for (let s = 6; s < c.len - 6; s += 17) {
          const p = along(c, s), out = coastField(...offsetPose(p, h * 0.6)) > coastField(...offsetPose(p, -h * 0.6)) ? 1 : -1, at = (k: number, t = 0): V2 => offsetPose(along(c, Math.min(c.len, s + t)), out * h * k), yaw = Math.atan2(-p.tz * out, p.tx * out);
          const q = at(0.35); if (inside(q[0], q[1], 0.6)) lamp(q[0], q[1]); const e = at(0.45, 5); if (inside(e[0], e[1], 0.8)) { put('bench', e[0], e[1], yaw, 1.2, BENCH); const g = at(0.45, 8.4); put('trash_bin', g[0], g[1], yaw, 0.5, { col: 0.22, h: 1 }); }
          const t = at(-0.6, 9); if (r.chance(0.7) && inside(t[0], t[1], 1)) put('palm', t[0], t[1], s, 1, { col: 0.2, h: 3 }); if (r.chance(0.06)) { const k = at(-0.2, 12); if (inside(k[0], k[1], 1.5)) put('cart', k[0], k[1], yaw, 1.4, { box: [0.7, 0.8, 0.5] }); }
        }
      } else if (a.mat === 'grass' && !a.path) { // park: loose groups of trees
        for (let i = 0, n = ((b[2] - b[0]) * (b[3] - b[1])) / (a.per ?? 75); i < n; i++) { const x = r.range(b[0], b[2]), z = r.range(b[1], b[3]); if (inside(x, z, 1.2)) tree(r.pick(['tree_plane', 'tree_plane', 'tree_pine', 'tree_pine', 'tree_small', 'bush_1', 'bush_2', 'bush_1', 'tree_cypress']), x, z); }
      } else if (a.mat === 'grass') { for (let i = 0, n = ((b[2] - b[0]) * (b[3] - b[1])) / 160; i < n; i++) { const x = r.range(b[0], b[2]), z = r.range(b[1], b[3]); if (inside(x, z, 1)) tree(r.pick(['bush_1', 'bush_2', 'tree_small']), x, z); } }
      else if (a.mat === 'asphalt2' && a.poly && !/otobus|dolmus|otogar/.test(a.id)) { // rows of bays along the longest side
        const P = a.poly; let k = 0, best = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length]!, l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > best) { best = l; k = i; } });
        const p = P[k]!, q = P[(k + 1) % P.length]!, tx = (q[0] - p[0]) / best, tz = (q[1] - p[1]) / best, cx = (b[0] + b[2]) / 2, cz = (b[1] + b[3]) / 2, sg = (cx - p[0]) * -tz + (cz - p[1]) * tx > 0 ? 1 : -1;
        for (const [row, face] of [[3, 1], [13.6, -1], [19, 1]] as const) for (let s = 3; s < best - 2; s += 2.75) { const x = p[0] + tx * s - tz * sg * row, z = p[1] + tz * s + tx * sg * row; if (areaField(a, x, z) < -2 && !onDrive(x, z, 2) && r.chance(0.55) && !taken.hit(x, z, 1.2)) { d.bays.push({ x, z, yaw: Math.atan2(-tz * sg * face, tx * sg * face) }); taken.add(x, z, 1.2); } }
      } else if (a.mat === 'promenade' || a.mat === 'marble') { // square: furniture on a loose grid
        for (let x = b[0] + 5; x < b[2]; x += 13) for (let z = b[1] + 5; z < b[3]; z += 13) {
          const X = x + r.range(-2, 2), Z = z + r.range(-2, 2); if (!inside(X, Z, 2)) continue; const k = r.next();
          if (k < 0.22) lamp(X, Z); else if (k < 0.45) put('bench', X, Z, r.int(0, 3) * 1.5708, 1.2, BENCH); else if (k < 0.62) put('planter', X, Z, r.int(0, 1) * 1.5708, 1, { box: [0.8, 0.5, 0.35] }); else if (k < 0.74) tree(r.chance(0.5) ? 'tree_plane' : 'palm', X, Z); else if (k < 0.8) put('cart', X, Z, r.range(0, 6), 1.4, { box: [0.7, 0.8, 0.5] }); else if (k < 0.83) put('planter', X, Z, r.int(0, 3) * 1.5708, 2.4, { box: [0.8, 0.5, 0.35] }); else if (k < 0.89) put('trash_bin', X, Z, 0, 0.5, { col: 0.22, h: 1 });
        }
      }
    }
    // What is still bare on the squares: café corners under parasols and trees in ones and twos, from dice of their own
    const spare = new Rng(1561);
    for (const a of AREAS) {
      const b = areaBox(a); if (!a.poly || a.mat !== 'promenade' || b[2] > -384) continue; const near = (x: number, z: number, m: number): boolean => areaField(a, x, z) < -m && net.fields(x, z)[1] > 2.4 && coastField(x, z) < -5 && !onDrive(x, z, 2.5) && !LANDMARKS.some((l) => l.on !== 'air' && Math.hypot(l.x - x, l.z - z) < Math.max(...l.foot) / 2 + m + 2);
      for (let x = b[0] + 7; x < b[2]; x += 15) for (let z = b[1] + 7; z < b[3]; z += 15) {
        const X = x + spare.range(-3, 3), Z = z + spare.range(-3, 3), kind = spare.next(), yaw = spare.int(0, 3) * 1.5708 + 0.3;
        if (kind < 0.42 && near(X, Z, 3.4) && !taken.hit(X, Z, 3.6)) {
          const c = Math.cos(yaw), s = Math.sin(yaw), at = (u: number, v: number): V2 => [X + u * c + v * s, Z - u * s + v * c], free = { check: false } as const;
          for (const u of [-1.7, 1.7]) { put('parasol', ...at(u, 0), yaw, 0.6, { ...free, col: 0.05, h: 2.4 }); put('cafe_table', ...at(u + 0.45, 0.3), spare.range(0, 3), 0.6, { ...free, box: [0.35, 0.38, 0.35] }); for (let k = 0; k < 4; k++) if (spare.chance(0.8)) { const t = k * 1.5708 + 0.4; put('cafe_chair', ...at(u + 0.45 + Math.sin(t) * 0.8, 0.3 + Math.cos(t) * 0.8), yaw + t + Math.PI + spare.range(-0.3, 0.3), 0.4, free); } }
          for (const u of [-3.3, 3.3]) put('planter', ...at(u, 0), yaw + 1.5708, 0.8, { ...free, box: [0.8, 0.5, 0.35] });
        } else if (kind < 0.85 && near(X, Z, 2)) put(spare.chance(0.75) ? 'tree_plane' : 'tree_small', X, Z, spare.range(0, 6.28), 2.4, { col: 0.2, h: 3, scale: spare.range(0.8, 1.05) });
      }
    }
    // Gardens and lawns between the buildings
    for (let cx = Math.floor(TERRAIN.x0 / CHUNK); cx < -3; cx++) for (let cz = Math.floor(TERRAIN.z0 / CHUNK); cz * CHUNK < TERRAIN.z1; cz++) {
      if (!hasChunk(cx, cz)) continue; r = new Rng(80 + cx * 4096 + cz); // dice per chunk: a new district does not replant the gardens of the others
      const wood = cx > -20 && cz < -16; /* the slopes beside the northern bridge */ for (let i = 0; i < (wood ? 170 : 80); i++) { const x = (cx + r.next()) * CHUNK, z = (cz + r.next()) * CHUNK, w = net.fields(x, z)[1]; if (w < 2.5 || coastField(x, z) > -3 || playDist(x, z) > (wood ? 150 : 60) || inHard(x, z, 1.3) || AREAS.some((a) => a.mat === 'grass' && a.keepOut && areaField(a, x, z) < 0)) continue; tree(r.pick(['tree_plane', 'tree_small', 'tree_small', 'tree_pine', 'bush_1', 'bush_2', 'bush_1', 'tree_cypress']), x, z); }
    }
  }
}
