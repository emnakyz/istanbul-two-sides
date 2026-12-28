/** Hand-made furniture of Levent and Maslak: way down to the car parks, planted beds, benches, light columns, water basins, advertising columns, hedges of the garden quarter. Runs before the street dressing, which keeps clear of it. */
import { Rng } from '../core/rng';
import { AREAS, CHUNK, CURB, LANDMARKS, areaBox, areaField, heightAt } from './plan';
import { RAMPS, WATER } from './plan/levent';
import { along, offsetPose, type RoadNetwork } from './roads';
import { rectDist, type Lot } from './lots';
import type { ChunkedBuilder, P3, RGB, Soup } from './meshBuilder';
import type { BridgeOut } from './bridge';
import type { Placement } from './buildings';
import { Fr } from './landmarks2/kit';
import { boardUV, posterUV } from './signs';

const STONE: RGB = [0.72, 0.71, 0.69], DARK: RGB = [0.09, 0.1, 0.11], WOOD: RGB = [0.5, 0.33, 0.2], WARM: RGB = [1, 0.9, 0.72];

export function buildBusiness(net: RoadNetwork, lots: readonly Lot[], b: ChunkedBuilder, near: ChunkedBuilder): BridgeOut {
  const out: BridgeOut = { colliders: [], props: [], lamps: [], deck: new Map() }, ground = (x: number, z: number): number => heightAt(x, z) + CURB, r = new Rng(1955);
  const S = (f: Fr, m: string): Soup => b.soup(f.ox, f.oz, m), N = (f: Fr, m: string): Soup => near.soup(f.ox, f.oz, m), frame = (x: number, z: number, yaw: number): Fr => new Fr(x, ground(x, z), z, yaw);
  const solid = (f: Fr, x: number, z: number, y0: number, y1: number, hx: number, hz: number, tag = 'prop'): void => { const p = f.p(x, (y0 + y1) / 2, z); out.colliders.push({ x: p[0], y: p[1], z: p[2], hx, hy: (y1 - y0) / 2, hz, yaw: f.yaw, tag }); }, prop = (id: string, f: Fr, x: number, z: number, yaw = 0, scale = 1, y = 0): Placement => { const p = f.p(x, y, z), q = { id, x: p[0], y: p[1], z: p[2], yaw: f.yaw + yaw, scale }; out.props.push(q); return q; };

  // ---- Ways down to the car parks: a slope between walls, closed by a shutter under a hood
  for (const { x, z, yaw, len, w, depth } of RAMPS) {
    const f = new Fr(x, ground(x, z), z, yaw), h = w / 2, end = f.p(0, 0, len), y1 = ground(end[0], end[2]) - f.oy, top = (t: number, s: number): number => { const p = f.p(s * h, 0, len * t); return ground(p[0], p[2]) - f.oy; }, /* starts flush with the pavement on both sides */ y = (t: number, s: number): number => top(0, s) * (1 - t) + (y1 - depth) * t, tri: number[] = [], n = 5, road = S(f, 'asphalt2');
    for (let i = 0; i < n; i++) { const a = i / n, c = (i + 1) / n, q: P3[] = [[-h, y(a, -1), a * len], [-h, y(c, -1), c * len], [h, y(c, 1), c * len], [h, y(a, 1), a * len]]; f.face(road, q, [0.9, 0.9, 0.9]); for (const k of [0, 1, 2, 0, 2, 3]) tri.push(...f.at(q[k]!));
      for (const s of [-1, 1]) { const m = (a + c) / 2, W = S(f, 'concreteB'), v: P3[] = [[s * h, y(a, s) - 0.05, a * len], [s * h, y(c, s) - 0.05, c * len], [s * h, top(c, s) + 0.85, c * len], [s * h, top(a, s) + 0.85, a * len]], o: P3[] = v.map((p) => [p[0] + s * 0.24, p[1], p[2]]); o[0] = [o[0]![0], top(a, s) - 0.3, a * len]; o[1] = [o[1]![0], top(c, s) - 0.3, c * len]; f.face(W, s > 0 ? v : [...v].reverse(), STONE); f.face(W, s > 0 ? [...o].reverse() : o, STONE); f.face(W, s > 0 ? [v[3]!, v[2]!, o[2]!, o[3]!] : [v[2]!, v[3]!, o[3]!, o[2]!], [0.8, 0.79, 0.77]); solid(f, s * (h + 0.12), m * len, y(c, s) - 0.2, Math.max(top(a, s), top(c, s)) + 0.85, 0.12, len / n / 2 + 0.02); } }
    for (const s of [-1, 1]) f.box(S(f, 'concreteB'), s * (h + 0.12) - 0.12, -0.3, -0.02, s * (h + 0.12) + 0.12, top(0, s) + 0.85, 0, STONE, 'b');
    { const p = f.p(0, 0, len / 2), k = `${Math.floor(p[0] / CHUNK)},${Math.floor(p[2] / CHUNK)}`, d = out.deck.get(k); if (d) d.push(...tri); else out.deck.set(k, tri); }
    const g = f.sub(0, 0, len), hi = y1 - depth + 2.35, W = S(f, 'concreteB'); g.box(W, -h - 0.3, hi, -1.6, h + 0.3, y1 + 1.35, 0.5, STONE, 'fblrtd'); g.box(S(f, 'shutter'), -h, y1 - depth, -0.12, h, hi, -0.1, [0.62, 0.64, 0.66], 'b'); g.box(W, -h - 0.3, y1 - 0.3, 0.5, h + 0.3, y1 + 1.35, 0.52, STONE, 'f'); g.box(S(f, 'lampPanel'), -h + 0.5, hi - 0.02, -1.2, h - 0.5, hi, -0.9, WARM, 'd', 1, 2);
    { const q = g.sub(0, 0, -1.62, Math.PI); q.box(S(f, 'frame'), -1.9, y1 + 0.2, 0, 1.9, y1 + 1.12, 0.06, DARK, 'fblrtd'); q.quad(S(f, 'board'), [-1.8, y1 + 0.26, 0.07], [1.8, y1 + 0.26, 0.07], [1.8, y1 + 1.06, 0.07], [-1.8, y1 + 1.06, 0.07], boardUV('OTOPARK'), [1, 1, 1], 2); for (let i = 0; i < 11; i++) q.box(S(f, 'frame'), -h + (i * w) / 11, hi - 0.24, 0, -h + ((i + 1) * w) / 11, hi, 0.02, i % 2 ? [0.9, 0.72, 0.05] : DARK, 'f'); }
    solid(g, 0, 0.2, y1 - depth - 0.2, y1 + 1.3, h + 0.3, 0.32, 'building'); solid(g, 0, -0.65, hi, y1 + 1.35, h + 0.3, 0.95, 'building');
    // Ticket column and the raised arm of the barrier
    const e = f.sub(-h + 0.35, 0, 1.1); e.box(S(f, 'frame'), -0.16, -0.4, -0.16, 0.16, 1.05, 0.16, [0.85, 0.55, 0.05], 'fblrt'); for (let i = 0; i < 6; i++) { const a = 1.15, p = (t: number, o: number): P3 => [Math.cos(a) * t - Math.sin(a) * o, 0.92 + Math.sin(a) * t + Math.cos(a) * o, 0.19], t0 = i * 0.72, t1 = t0 + 0.72, v = [p(t0, -0.05), p(t1, -0.05), p(t1, 0.05), p(t0, 0.05)]; for (const q of [v, [...v].reverse()]) e.face(S(f, 'frame'), q, i % 2 ? [0.75, 0.04, 0.03] : [0.9, 0.9, 0.9]); } solid(e, 0, 0, -0.4, 1.05, 0.16, 0.16, 'pole');
  }

  // ---- Water basins: dark stone, a sheet of water, a line of low jets
  for (const [x, z, yaw, hx, hz] of WATER) {
    const f = frame(x, z, yaw), at = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, c]) => { const p = f.p(a! * hx, 0, c! * hz); return ground(p[0], p[2]) - f.oy; }), lo = Math.min(...at), hi = Math.max(...at) + 0.3, o = S(f, 'marbleB'), c: RGB = [0.36, 0.37, 0.39]; // the rim is level: the ground may slope by half a metre
    for (const [a, d, e, g] of [[-hx, hz - 0.4, hx, hz], [-hx, -hz, hx, -hz + 0.4], [-hx, -hz + 0.4, -hx + 0.4, hz - 0.4], [hx - 0.4, -hz + 0.4, hx, hz - 0.4]] as const) f.box(o, a, lo - 0.3, d, e, hi, g, c, 'fblrt'); f.box(S(f, 'basin'), -hx + 0.4, 0, -hz + 0.4, hx - 0.4, hi - 0.12, hz - 0.4, [1, 1, 1], 't'); solid(f, 0, 0, lo - 0.3, hi, hx, hz); const m = Math.max(3, Math.round(hx / 1.6));
    for (let i = 0; i < m; i++) { const X = -hx + 1.2 + (i * (2 * hx - 2.4)) / (m - 1), H = 0.7 + 0.5 * Math.sin(i * 1.3); for (let j = 0; j < 5; j++) { const a = (j / 5) * 6.2832, d = ((j + 1) / 5) * 6.2832, q = (t: number, R: number, y: number): P3 => [X + Math.sin(t) * R, y, Math.cos(t) * R]; f.face(N(f, 'glassRail'), [q(a, 0.16, hi - 0.1), q(d, 0.16, hi - 0.1), q(d, 0.04, hi + H), q(a, 0.04, hi + H)], [1, 1, 1]); } f.box(S(f, 'lampPanel'), X - 0.09, hi - 0.12, -0.09, X + 0.09, hi - 0.1, 0.09, [0.7, 0.9, 1], 't', 1, 2); }
  }

  // ---- Plazas: planted beds with a wooden seat round them, trees, benches and light columns on a grid that leaves out buildings, ways and streets
  const marks = LANDMARKS.filter((l) => !l.on && l.x < -2400 && l.z < -2100).map((l) => ({ x: l.x, z: l.z, yaw: l.yaw, w: l.foot[0], d: l.foot[1] })), lawns = AREAS.filter((a) => a.id.startsWith('cim-')), wet = WATER.map(([x, z, yaw, hx, hz]) => ({ x, z, yaw, w: hx * 2, d: hz * 2 }));
  const free = (x: number, z: number, m: number): boolean => net.fields(x, z)[1] > m && !lawns.some((a) => areaField(a, x, z) < m) && !marks.some((l) => rectDist(l, x, z) < m + 1.2 || Math.abs((x - l.x) * Math.cos(l.yaw) - (z - l.z) * Math.sin(l.yaw)) < 6.5 && rectDist(l, x, z) < 12) && !wet.some((l) => rectDist(l, x, z) < m + 1.4) && !RAMPS.some((q) => rectDist({ x: q.x + Math.sin(q.yaw) * q.len / 2, z: q.z + Math.cos(q.yaw) * q.len / 2, yaw: q.yaw, w: q.w, d: q.len + 14 }, x, z) < m) && !lots.some((l) => Math.abs(l.x - x) < 24 && Math.abs(l.z - z) < 24 && rectDist(l, x, z) < m + 0.6);
  for (const a of AREAS) { if (a.mat !== 'granite' || !/^(lv|ms)-/.test(a.id)) continue; const q = areaBox(a);
    for (let i = 0, x = q[0] + 5; x < q[2]; x += 10.5, i++) for (let j = 0, z = q[1] + 5; z < q[3]; z += 10.5, j++) {
      const kind = (i + j * 2) % 5, m = kind === 0 ? 2.6 : 1.4; if (areaField(a, x, z) > -m || !free(x, z, m) || net.deckAt(x, z) !== null) continue; const f = frame(x, z, 0.03);
      if (kind === 0) { // bed
        const o = S(f, 'marbleB'), H = 0.5; f.box(o, -2, -0.6, -2, 2, H, 2, [0.58, 0.58, 0.57], 'fblr'); for (const [p, s, u, v] of [[-2, 1.6, 2, 2], [-2, -2, 2, -1.6], [-2, -1.6, -1.6, 1.6], [1.6, -1.6, 2, 1.6]] as const) f.box(S(f, 'wood'), p, H, s, u, H + 0.06, v, WOOD, 'fblrt'); f.box(S(f, 'grass'), -1.6, 0, -1.6, 1.6, H + 0.02, 1.6, [1, 1, 1], 't'); solid(f, 0, 0, -0.6, H + 0.06, 2, 2); prop(j % 2 ? 'tree_plane' : 'tree_small', f, 0, 0, r.range(0, 6), r.range(0.85, 1.05), H); prop('flowers', f, 0.7, 0.7, 1, 1, H); prop('bush_1', f, -0.7, -0.6, 2, 0.8, H);
      } else if (kind === 2) { f.box(S(f, 'steel'), -0.09, 0, -0.09, 0.09, 2.7, 0.09, DARK, 'fblr'); f.box(S(f, 'lampPanel'), -0.1, 2.7, -0.1, 0.1, 4.6, 0.1, WARM, 'fblrt', 1, 2); f.box(S(f, 'steel'), -0.12, 4.6, -0.12, 0.12, 4.68, 0.12, DARK, 'fblrt'); solid(f, 0, 0, 0, 2.5, 0.1, 0.1, 'pole'); out.lamps.push({ x, y: f.oy + 3.9, z }); }
      else if (kind === 3) { // long bench: slats on two stone feet
        for (const s of [-1, 1]) f.box(S(f, 'concreteB'), s * 1.1 - 0.12, -0.2, -0.26, s * 1.1 + 0.12, 0.4, 0.26, STONE, 'fblr'); for (let k = 0; k < 4; k++) f.box(S(f, 'wood'), -1.5, 0.4, -0.27 + k * 0.14, 1.5, 0.45, -0.15 + k * 0.14, WOOD, 'fblrt'); solid(f, 0, 0, 0, 0.45, 1.5, 0.28); if ((i + j) % 2) { const t = f.sub(2.3, 0, 0); t.box(S(f, 'steel'), -0.2, 0, -0.2, 0.2, 0.85, 0.2, DARK, 'fblrt'); solid(t, 0, 0, 0, 0.85, 0.2, 0.2); } }
      else if (kind === 4 && free(x, z, 3)) { f.box(N(f, 'steel'), -0.8, 0.004, -0.8, 0.8, 0.012, 0.8, [0.16, 0.17, 0.18], 't'); prop('tree_plane', f, 0, 0, r.range(0, 6), r.range(0.8, 1)); solid(f, 0, 0, 0, 3, 0.18, 0.18, 'pole'); }
    } }

  // ---- Advertising columns along the wide pavements: lit posters on both faces
  let ad = 0; for (const e of net.edges) if (e.road.id === 'buyukdere' || e.road.id === 'zincirlikuyu') for (const sd of [1, -1]) for (let s = e.trimA + 21 + (sd > 0 ? 0 : 24); s < e.len - e.trimB - 16; s += 48) {
    const p = along(e, s), c = offsetPose(p, sd * (e.hw + 3.1)), f = frame(c[0], c[1], Math.atan2(p.tx, p.tz)); if (net.nodes.get(e.b)!.edges.length === 1) continue;
    f.box(S(f, 'steel'), -0.72, 0, -0.1, 0.72, 0.42, 0.1, DARK, 'fblrt'); f.box(S(f, 'steel'), -0.72, 0.42, -0.12, 0.72, 3.0, 0.12, [0.16, 0.17, 0.19], 'fblrt'); for (const [k, q] of [f.sub(0, 0, 0), f.sub(0, 0, 0, Math.PI)].entries()) q.quad(S(f, 'advert'), [-0.62, 0.52, 0.13], [0.62, 0.52, 0.13], [0.62, 2.9, 0.13], [-0.62, 2.9, 0.13], posterUV(ad + k), [1, 1, 1], 2); ad += 3; solid(f, 0, 0, 0, 3, 0.72, 0.13);
  }

  // ---- Garden quarter: low walls with hedges between pavement and houses, open in front of the doors
  for (const e of net.edges) if ((e.road.garden ?? 0) > 2) for (const sd of [1, -1]) for (let s = e.trimA + 3; s + 3 < e.len - e.trimB - 1; s += 3) {
    const p = along(e, s + 1.5), c = offsetPose(p, sd * (e.hw + e.road.walk + 0.25)); if (net.fields(c[0], c[1])[1] < 0.1 || !lots.some((l) => rectDist(l, c[0], c[1]) < 6)) continue; const door = lots.some((l) => { const d = [l.x + Math.sin(l.yaw) * (l.d / 2 + 4), l.z + Math.cos(l.yaw) * (l.d / 2 + 4)] as const; return Math.hypot(d[0] - c[0], d[1] - c[1]) < 2; });
    const f = frame(c[0], c[1], Math.atan2(p.tx, p.tz)); if (door) { f.box(S(f, 'paving'), -1.5, 0, -1.6, 0, 0.01, 1.6, [1, 1, 1], 't'); continue; } f.box(S(f, 'stone'), -0.12, -0.4, -1.52, 0.12, 0.42, 1.52, [0.86, 0.84, 0.8], 'fblrt'); const h = 0.95 + 0.12 * Math.sin(s * 1.7); f.box(S(f, 'hedge'), sd > 0 ? -0.75 : 0.14, 0.1, -1.55, sd > 0 ? -0.14 : 0.75, h, 1.55, [0.7, 0.85, 0.55], 'fblrt'); solid(f, 0, 0, -0.3, 0.9, 0.16, 1.5, 'hedge');
  }
  return out;
}
/** Taxis wait in the parking places of this street, which is beside the shopping centre. */
export const isRank = (x: number, z: number): boolean => { const [a, b, c, d] = TAXIS; return x > a && x < c && z > b && z < d; };
const TAXIS = [-2636, -2316, -2596, -2302] as const;

