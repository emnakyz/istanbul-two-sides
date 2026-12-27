/** The Galata bridge: low road deck with wide pavements and anglers, restaurants on the lower floor, an open span between four control towers. */
import { Rng } from '../core/rng';
import { CHUNK, CURB, heightAt } from './plan';
import { along, offsetPose, roadY, type RoadNetwork } from './roads';
import type { ChunkedBuilder, P3, RGB, Soup } from './meshBuilder';
import { bar, face, type BridgeOut } from './bridge';
import { boardUV, interiorUV, type NAMES } from './signs';

const PAINT: RGB = [0.42, 0.5, 0.52], CONC: RGB = [0.66, 0.65, 0.62], DARK: RGB = [0.2, 0.23, 0.25], WOOD: RGB = [0.42, 0.28, 0.17];
/** Open span for boats, and the reach of the lower floor from both ends: metres along the axis. */
const SPAN = [80, 114] as const, FLOOR = 1.25, ENDS = 33, GIRDER = 0.75;
const PLACES: readonly (typeof NAMES)[number][] = ['BALIK EKMEK', 'GALATA BALIKÇISI', 'HALİÇ LOKANTASI', 'MARTI KAHVE'];

export function buildGalata(net: RoadNetwork, b: ChunkedBuilder, near: ChunkedBuilder): BridgeOut {
  const out: BridgeOut = { colliders: [], props: [], lamps: [], deck: new Map() }, e = net.edges.find((q) => q.road.id === 'galata-kopru'); if (!e?.y) return out;
  const r = new Rng(1845), L = e.len, H = e.hw, W = H + e.road.walk, y = (s: number): number => roadY(e, s, 0, 0);
  const abs = (s: number, off: number, h: number): P3 => { const q = offsetPose(along(e, s), off); return [q[0], h, q[1]]; }, P = (s: number, off: number, dy: number): P3 => abs(s, off, y(s) + dy);
  const dir = (s: number, side: number, up: number, fwd = 0): P3 => { const p = along(e, s); return [-p.tz * side + p.tx * fwd, up, p.tx * side + p.tz * fwd]; };
  const S = (s: number, mat: string): Soup => { const p = along(e, s); return b.soup(p.x, p.z, mat); }, N = (s: number, mat: string): Soup => { const p = along(e, s); return near.soup(p.x, p.z, mat); };
  const solid = (s: number, off: number, len: number, half: number, y0: number, y1: number, tag = 'prop'): void => { const p = along(e, s), q = offsetPose(p, off); out.colliders.push({ x: q[0], y: (y0 + y1) / 2, z: q[1], hx: half, hy: (y1 - y0) / 2, hz: len / 2, yaw: Math.atan2(p.tx, p.tz), tag }); };
  /** Box from s0 to s1 along the bridge, a to c across it, with absolute heights. */
  const box = (o: Soup, s0: number, s1: number, a: number, c: number, h0: number, h1: number, col: RGB, sides = 'fblrt'): void => {
    const m = (s0 + s1) / 2; if (sides.includes('b')) face(o, abs(s0, a, h0), abs(s0, c, h0), abs(s0, c, h1), abs(s0, a, h1), dir(m, 0, 0, -1), col); if (sides.includes('f')) face(o, abs(s1, a, h0), abs(s1, c, h0), abs(s1, c, h1), abs(s1, a, h1), dir(m, 0, 0, 1), col);
    if (sides.includes('l')) face(o, abs(s0, a, h0), abs(s1, a, h0), abs(s1, a, h1), abs(s0, a, h1), dir(m, -1, 0), col); if (sides.includes('r')) face(o, abs(s0, c, h0), abs(s1, c, h0), abs(s1, c, h1), abs(s0, c, h1), dir(m, 1, 0), col); if (sides.includes('t')) face(o, abs(s0, a, h1), abs(s1, a, h1), abs(s1, c, h1), abs(s0, c, h1), [0, 1, 0], col); if (sides.includes('d')) face(o, abs(s0, a, h0), abs(s1, a, h0), abs(s1, c, h0), abs(s0, c, h0), [0, -1, 0], col);
  };

  // ---- Upper floor: carriageway, pavements, girder, railings
  const n = Math.round(L / 4);
  for (let i = 0; i < n; i++) {
    const s0 = (i * L) / n, s1 = ((i + 1) * L) / n, m = (s0 + s1) / 2, col: number[] = [], st = S(m, 'metalB');
    const top = (o: Soup, a: number, c: number, dy: number, k: RGB): void => { const v = [P(s0, a, dy), P(s0, c, dy), P(s1, c, dy), P(s1, a, dy)] as const; for (const j of [0, 1, 2, 0, 2, 3]) { const p = v[j]!; o.vert(p[0], p[1], p[2], 0, 1, 0, p[0], p[2], ...k); col.push(...p); } };
    top(S(m, 'asphalt'), -H, H, 0, [1, 1, 1]); for (const sd of [1, -1]) { top(S(m, 'promenade'), sd > 0 ? H : -W, sd > 0 ? W : -H, CURB, [0.9, 0.9, 0.9]); face(S(m, 'concreteB'), P(s0, sd * H, 0), P(s1, sd * H, 0), P(s1, sd * H, CURB), P(s0, sd * H, CURB), dir(m, -sd, 0), CONC); face(st, P(s0, sd * W, -GIRDER), P(s1, sd * W, -GIRDER), P(s1, sd * W, CURB), P(s0, sd * W, CURB), dir(m, sd, 0), PAINT); }
    { const p = along(e, m), key = `${Math.floor(p.x / CHUNK)},${Math.floor(p.z / CHUNK)}`, d = out.deck.get(key); if (d) d.push(...col); else out.deck.set(key, col); }
    face(S(m, 'concreteB'), P(s0, -W, -GIRDER), P(s1, -W, -GIRDER), P(s1, W, -GIRDER), P(s0, W, -GIRDER), [0, -1, 0], [0.5, 0.5, 0.49]);
    for (const sd of [1, -1]) {
      const a = sd * (W - 0.12); bar(st, P(s0, a, 1.14), P(s1, a, 1.14), 0.05, 5, PAINT); bar(st, P(s0, a, CURB), P(s0, a, 1.14), 0.05, 5, PAINT); bar(st, P(s0, a, 0.28), P(s1, a, 0.28), 0.03, 4, PAINT); for (let j = 1; j < 16; j++) { const s = s0 + ((s1 - s0) * j) / 16; bar(N(m, 'metalB'), P(s, a, 0.28), P(s, a, 1.12), 0.014, 3, PAINT); }
      // Anglers' rods over the water, buckets behind them
      if (m > 10 && m < L - 10) for (let j = 0; j < 3; j++) if (r.chance(0.5)) { const s = s0 + ((j + 0.5) * (s1 - s0)) / 3, lean = r.range(1.6, 2.4), up = r.range(1.4, 2.4), tip = P(s + r.range(-0.4, 0.4), a + sd * lean, 1 + up); bar(N(m, 'frame'), P(s, a - sd * 0.5, 0.75), P(s, a, 1.2), 0.018, 4, [0.1, 0.1, 0.1]); bar(N(m, 'frame'), P(s, a, 1.2), tip, 0.01, 3, r.pick([[0.45, 0.1, 0.08], [0.1, 0.18, 0.35], [0.14, 0.14, 0.14], [0.5, 0.42, 0.2]] as const)); if (r.chance(0.6)) { const w = r.range(0.9, 1.2), c = r.pick([[0.75, 0.75, 0.72], [0.15, 0.3, 0.5], [0.55, 0.15, 0.1]] as const); bar(N(m, 'frame'), P(s + 0.4, a - sd * w, CURB), P(s + 0.4, a - sd * w, CURB + 0.32), 0.15, 9, c); const q = P(s + 0.4, a - sd * w, CURB + 0.27), ring = Array.from({ length: 6 }, (_, g): P3 => [q[0] + Math.sin(g * 1.047) * 0.14, q[1], q[2] + Math.cos(g * 1.047) * 0.14]); for (let g = 1; g < 5; g++) face(N(m, 'glassWin'), ring[0]!, ring[g]!, ring[g + 1]!, ring[g + 1]!, [0, 1, 0], [0.3, 0.42, 0.45]); } }
    }
  }
  for (let s = 6; s < L; s += 12) for (const sd of [1, -1]) solid(s, sd * (W - 0.05), Math.min(12, (L - s) * 2) + 0.3, 0.1, y(s) - 0.4, y(s) + 1.25);
  for (let s = 14; s < L - 8; s += 27.6) for (const sd of [1, -1]) { const p = along(e, s), q = offsetPose(p, sd * (H + 0.55)), h = offsetPose(p, sd * (H - 1.4)); out.props.push({ id: 'street_lamp', x: q[0], y: y(s) + CURB, z: q[1], yaw: Math.atan2(p.tz * sd, -p.tx * sd) }); out.lamps.push({ x: h[0], y: y(s) + 7.7, z: h[1] }); solid(s, sd * (H + 0.55), 0.24, 0.12, y(s), y(s) + 3, 'pole'); }

  // ---- Lower floor: pontoons, terraces in front of glazed restaurants, stairs of light
  for (const [f0, f1] of [[ENDS, SPAN[0]], [SPAN[1], L - ENDS]] as const) {
    const parts = 4, w = (f1 - f0) / parts; box(S((f0 + f1) / 2, 'concreteB'), f0, f1, -W, W, -1.6, FLOOR, CONC, 'fblrd'); box(S((f0 + f1) / 2, 'wood'), f0, f1, -W, W, FLOOR - 0.02, FLOOR, WOOD, 't'); solid((f0 + f1) / 2, 0, f1 - f0, W, -1.6, FLOOR, 'platform');
    for (let i = 0; i < parts; i++) {
      const a = f0 + i * w, c = a + w, m = (a + c) / 2, hi = Math.min(y(a), y(c)) - GIRDER, name = PLACES[(i + (f0 > 90 ? 1 : 0)) % PLACES.length]!, core = 6.4;
      for (const s of [a, c]) box(S(m, 'concreteB'), s - 0.35, s + 0.35, -core - 0.2, core + 0.2, FLOOR, y(s) - GIRDER, CONC, 'fblr');
      for (const sd of [1, -1]) {
        const flip = (s: number): number => (sd > 0 ? s : a + c - s), F = (s: number, off: number, h: number): P3 => abs(flip(s), sd * off, h), out1 = dir(m, sd, 0);
        for (const [j, kind] of [[0, 'cafe'], [1, 'fish']] as const) { const g = (w - 0.8) / 2, s = a + 0.4 + j * g; face(S(m, 'shopGlass'), F(s, core, FLOOR + 0.25), F(s + g, core, FLOOR + 0.25), F(s + g, core, hi - 0.62), F(s, core, hi - 0.62), out1, [0.85, 0.9, 0.95], 2, interiorUV(kind, g, hi - FLOOR - 0.87)); } face(S(m, 'wood'), F(a + 0.3, core + 0.01, FLOOR), F(c - 0.3, core + 0.01, FLOOR), F(c - 0.3, core + 0.01, FLOOR + 0.27), F(a + 0.3, core + 0.01, FLOOR + 0.27), out1, WOOD); face(S(m, 'frame'), F(a + 0.3, core + 0.01, hi - 0.64), F(c - 0.3, core + 0.01, hi - 0.64), F(c - 0.3, core + 0.01, hi), F(a + 0.3, core + 0.01, hi), out1, [0.09, 0.13, 0.17]);
        for (let j = 0; j <= 5; j++) { const s = a + 0.4 + ((w - 0.8) * j) / 5; box(S(m, 'frame'), s - 0.04, s + 0.04, sd > 0 ? core : -core - 0.06, sd > 0 ? core + 0.06 : -core, FLOOR + 0.25, hi - 0.62, [0.1, 0.12, 0.13], sd > 0 ? 'fbr' : 'fbl'); }
        const uv = boardUV(name); face(S(m, 'board'), F(m - 1.75, core + 0.04, hi - 0.6), F(m + 1.75, core + 0.04, hi - 0.6), F(m + 1.75, core + 0.04, hi - 0.06), F(m - 1.75, core + 0.04, hi - 0.06), out1, [1, 1, 1], 1.8, uv);
        // Awning, railing at the water, tables with chairs, string of lamps
        const aw = r.pick([[0.55, 0.12, 0.1], [0.12, 0.24, 0.36], [0.78, 0.72, 0.6], [0.13, 0.3, 0.22]] as const); face(S(m, 'wood'), F(a + 0.5, core + 0.05, hi - 0.1), F(c - 0.5, core + 0.05, hi - 0.1), F(c - 0.5, W - 1.7, hi - 0.42), F(a + 0.5, W - 1.7, hi - 0.42), [0, 1, 0], aw); face(S(m, 'wood'), F(a + 0.5, core + 0.05, hi - 0.11), F(c - 0.5, core + 0.05, hi - 0.11), F(c - 0.5, W - 1.7, hi - 0.43), F(a + 0.5, W - 1.7, hi - 0.43), [0, -1, 0], aw);
        bar(S(m, 'metalB'), F(a, W - 0.1, FLOOR + 1), F(c, W - 0.1, FLOOR + 1), 0.035, 5, PAINT); for (let s = a; s < c; s += 1.2) bar(N(m, 'metalB'), F(s, W - 0.1, FLOOR), F(s, W - 0.1, FLOOR + 1), 0.02, 4, PAINT); bar(S(m, 'metalB'), F(a, W - 0.1, FLOOR + 0.5), F(c, W - 0.1, FLOOR + 0.5), 0.02, 4, PAINT);
        for (let s = a + 1.5; s < c - 1; s += 2.5) { const q = F(s, W - 2.2, FLOOR); out.props.push({ id: 'cafe_table', x: q[0], y: q[1], z: q[2], yaw: r.range(0, 3) }); for (const t of [-0.75, 0.75]) { const v = F(s + t, W - 2.2, FLOOR), p = along(e, s); out.props.push({ id: 'cafe_chair', x: v[0], y: v[1], z: v[2], yaw: Math.atan2(p.tx, p.tz) + (t * sd > 0 ? Math.PI : 0) }); } }
        for (let s = a + 0.8; s < c; s += 1.1) { const q = F(s, W - 0.4, hi - 0.35), g = 0.07; for (const [t, v] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) face(N(m, 'lampPanel'), [q[0] - v * g - t * 0, q[1] - g, q[2] + t * g], [q[0] + v * g, q[1] - g, q[2] - t * g], [q[0] + v * g, q[1] + g, q[2] - t * g], [q[0] - v * g, q[1] + g, q[2] + t * g], [t, 0, v], [1, 0.82, 0.5], 2); }
      }
    }
  }
  // Piers under the ends and beside the open span
  for (const s of [10, 21, SPAN[0] - 1.6, SPAN[1] + 1.6, L - 21, L - 10]) { const o = S(s, 'concreteB'), h = y(s) - GIRDER; for (const off of [-8, 0, 8]) bar(o, abs(s, off, -3), abs(s, off, h), 0.8, 12, CONC); box(o, s - 1, s + 1, -W + 0.8, W - 0.8, h - 0.7, h, CONC, 'fblrd'); }
  for (const s of [0, L]) { const f = s ? -1 : 1, o = S(s ? L - 1 : 1, 'concreteB'), g = Math.min(heightAt(...offsetPose(along(e, s), -W)), heightAt(...offsetPose(along(e, s), W))) - 3; box(o, s, s + f * 3, -W, W, g, y(s) - 0.02, CONC, f > 0 ? 'flr' : 'flr'); box(o, s + f * 3 - 0.02, s + f * 3, -W, W, g, y(s) - GIRDER, CONC, 'fb'); solid(s + f * 1.5, 0, 3, W, g, y(s) - 0.1, 'building'); }
  // Arched girders of the open span
  for (const off of [-W + 0.3, -4, 4, W - 0.3]) for (let i = 0; i < 12; i++) { const s0 = SPAN[0] + ((SPAN[1] - SPAN[0]) * i) / 12, s1 = SPAN[0] + ((SPAN[1] - SPAN[0]) * (i + 1)) / 12, h = (s: number): number => { const t = (s - SPAN[0]) / (SPAN[1] - SPAN[0]) * 2 - 1; return y(s) - GIRDER - 1.5 * t * t; }; for (const sd of [1, -1]) face(S((s0 + s1) / 2, 'metalB'), abs(s0, off + sd * 0.15, h(s0)), abs(s1, off + sd * 0.15, h(s1)), abs(s1, off + sd * 0.15, y(s1) - GIRDER), abs(s0, off + sd * 0.15, y(s0) - GIRDER), dir((s0 + s1) / 2, sd, 0), PAINT); }

  // ---- Four control towers beside the open span
  for (const s of [SPAN[0] - 1.6, SPAN[1] + 1.6]) for (const sd of [1, -1]) {
    const c = sd * (W + 2), o = S(s, 'concreteB'), g = S(s, 'metalB'), top = y(s) + 6.4; box(o, s - 2.6, s + 2.6, c - 2.4, c + 2.4, -2.5, 1, CONC); box(o, s - 1.8, s + 1.8, c - 1.7, c + 1.7, 1, top - 2.7, [0.74, 0.73, 0.69]); for (const h of [y(s) + 0.4, top - 3]) box(g, s - 1.95, s + 1.95, c - 1.85, c + 1.85, h, h + 0.24, PAINT, 'fblrtd');
    for (let i = 0; i < 4; i++) { const q = (u: number, h: number): P3 => { const [a, d] = ([[u, 1.6], [1.7, -u], [-u, -1.6], [-1.7, u]] as const)[i]!; return abs(s + a * 1, c + d * 1, h); }, m = q(0, 0), z = abs(s, c, 0), v: P3 = [m[0] - z[0], 0, m[2] - z[2]]; face(S(s, 'glassWin'), q(-1.55, top - 2.6), q(1.55, top - 2.6), q(1.55, top - 0.5), q(-1.55, top - 0.5), v, [0.7, 0.8, 0.85], 0.8, [0.5, 0.25, 0.53, 0.31]); for (const u of [-1.6, 0, 1.6]) { const a = q(u, top - 2.7), d = q(u, top - 0.4); bar(g, a, d, 0.07, 4, PAINT); } }
    box(g, s - 2.3, s + 2.3, c - 2.2, c + 2.2, top - 0.45, top - 0.2, PAINT, 'fblrtd'); { const tip = abs(s, c, top + 1.9); for (const [p, q] of [[[-2.3, -2.2], [2.3, -2.2]], [[2.3, -2.2], [2.3, 2.2]], [[2.3, 2.2], [-2.3, 2.2]], [[-2.3, 2.2], [-2.3, -2.2]]] as const) { const A = abs(s + p[0], c + p[1], top - 0.2), B = abs(s + q[0], c + q[1], top - 0.2), z = abs(s, c, 0); face(S(s, 'lead'), A, B, tip, tip, [(A[0] + B[0]) / 2 - z[0], 1.5, (A[2] + B[2]) / 2 - z[2]], DARK); } bar(g, tip, [tip[0], tip[1] + 1.3, tip[2]], 0.04, 4, PAINT); }
    solid(s, c, 3.6, 1.7, -2, top, 'building'); solid(s, c, 5.2, 2.4, -2, 1, 'building');
  }
  return out;
}
