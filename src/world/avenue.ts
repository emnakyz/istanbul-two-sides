/** What belongs to streets without cars: lanterns on cables from wall to wall, the rails of the old tram and its contact wire. */
import { CURB, ISTIKLAL_TRAM, heightAt, type V2 } from './plan';
import { TAKSIM_MASTS } from './plan/taksim';
import { rectDist, type Lot } from './lots';
import { along, offsetPose, type Edge, type RoadNetwork } from './roads';
import type { BoxCollider } from './buildings';
import type { ChunkedBuilder, P3, RGB, Soup } from './meshBuilder';

const GAUGE = 1, WIRE = 5.7, CABLE = 6.5, IRON: RGB = [0.05, 0.055, 0.06];
/** Places for the cables with lanterns over a pedestrian street, about every 21 m; `hung` if there is a house at both ends to hang one from. */
export function spans(e: Edge, lots: readonly Lot[]): { s: number; hung: boolean }[] {
  const near = lots.filter((l) => Math.abs(l.x - e.pts[0]![0]) < e.len + 40 && Math.abs(l.z - e.pts[0]![1]) < e.len + 40), wall = ([x, z]: V2): boolean => near.some((l) => rectDist(l, x, z) < 0.2), n = Math.max(1, Math.round(e.len / 21));
  return Array.from({ length: n }, (_, i) => { const m = ((i + 0.5) * e.len) / n, w = e.road.walk + 0.4, k = [0, 2, -2, 4, -4, 6, -6, 8, -8].find((d) => m + d > 1 && m + d < e.len - 1 && [-1.2, 1.2].every((t) => [-w, w].every((o) => wall(offsetPose(along(e, m + d + t), o))))); return { s: m + (k ?? 0), hung: k !== undefined }; });
}
/** Height of a lantern above the paving. */
export const LANTERN = CABLE - 1.05;

/** Height of the light of a mast on Taksim Square. */
export const MAST = 8.6;

/** Square bar between two points. */
function bar(o: Soup, a: P3, b: P3, r: number, c: RGB): void {
  const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz), up = l < Math.abs(b[1] - a[1]), S: P3 = up ? [r, 0, 0] : [(-dz / l) * r, 0, (dx / l) * r], T: P3 = up ? [0, 0, -r] : [0, r, 0], P = (p: P3, i: number): P3 => { const u = i === 1 || i === 2 ? 1 : -1, v = i > 1 ? 1 : -1; return [p[0] + S[0] * u + T[0] * v, p[1] + S[1] * u + T[1] * v, p[2] + S[2] * u + T[2] * v]; };
  for (const [i, j, nx, ny, nz] of [[0, 1, -T[0] / r, -T[1] / r, -T[2] / r], [1, 2, S[0] / r, 0, S[2] / r], [2, 3, T[0] / r, T[1] / r, T[2] / r], [3, 0, -S[0] / r, 0, -S[2] / r]] as const) for (const [p, k] of [[a, i], [b, i], [b, j], [a, i], [b, j], [a, j]] as const) { const v = P(p, k); o.vert(v[0], v[1], v[2], nx, ny, nz, 0, 0, ...c); }
}

export function buildAvenue(net: RoadNetwork, lots: readonly Lot[], b: ChunkedBuilder, near: ChunkedBuilder): BoxCollider[] {
  const masts: BoxCollider[] = [];
  const y = (x: number, z: number): number => heightAt(x, z) + CURB;
  for (const e of net.edges) if (!e.road.lanes) for (const { s, hung } of spans(e, lots)) {
    if (!hung) continue;
    const p = along(e, s), w = e.road.walk + 0.3, g = y(p.x, p.z) + CABLE, L = offsetPose(p, -w), R = offsetPose(p, w), sag = 0.35, n = 6, at = (i: number): P3 => { const t = i / n; return [L[0] + (R[0] - L[0]) * t, g - sag * 4 * t * (1 - t), L[1] + (R[1] - L[1]) * t]; };
    for (let i = 0; i < n; i++) bar(near.soup(p.x, p.z, 'iron'), at(i), at(i + 1), 0.012, IRON);
    for (const k of e.road.walk > 5 ? [1, 5] : [3]) { // lantern: hanger, hood, glass
      const [x, h, z] = at(k), o = b.soup(p.x, p.z, 'iron'); bar(near.soup(p.x, p.z, 'iron'), [x, h, z], [x + 0.001, h - 0.4, z], 0.014, IRON);
      const ring = (m: Soup, r0: number, y0: number, r1: number, y1: number, c: RGB, glow = 0): void => { for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.2832, d = ((i + 1) / 6) * 6.2832, v = (t: number, r: number, q: number): P3 => [x + Math.sin(t) * r, q, z + Math.cos(t) * r], q = [v(a, r0, y0), v(d, r0, y0), v(d, r1, y1), v(a, r1, y1)] as const, u = (a + d) / 2, tilt = r0 > r1 ? 0.6 : 0; for (const j of [0, 1, 2, 0, 2, 3]) { const f = q[j]!; m.vert(f[0], f[1], f[2], Math.sin(u) * (1 - tilt * 0.4), tilt, Math.cos(u) * (1 - tilt * 0.4), 0, 0, c[0], c[1], c[2], glow); } } };
      ring(b.soup(p.x, p.z, 'lampPanel'), 0.13, h - 1.05, 0.2, h - 0.62, [0.95, 0.86, 0.68], 2); ring(o, 0.3, h - 0.64, 0.05, h - 0.4, IRON); ring(o, 0.04, h - 1.14, 0.14, h - 1.05, IRON);
    }
  }
  // Masts of the square: a slender post with a ring of four flat lights
  for (const [x, z] of TAKSIM_MASTS) {
    const g = y(x, z), o = b.soup(x, z, 'iron'), P = b.soup(x, z, 'lampPanel'), c: RGB = [0.16, 0.17, 0.18]; bar(o, [x, g - 0.2, z], [x + 0.001, g + 0.9, z], 0.16, c); bar(o, [x, g + 0.9, z], [x + 0.001, g + MAST + 0.5, z], 0.075, c);
    for (let i = 0; i < 4; i++) { const a = i * 1.5708 + 0.7854, s = Math.sin(a), q = Math.cos(a), at = (r: number, w: number, h: number): P3 => [x + s * r + q * w, g + h, z + q * r - s * w]; bar(o, [x, g + MAST + 0.3, z], at(1.15, 0, MAST + 0.12), 0.035, c); const T = [at(0.7, -0.17, MAST + 0.1), at(1.5, -0.17, MAST), at(1.5, 0.17, MAST), at(0.7, 0.17, MAST + 0.1)] as const; for (const [j, up] of [[0, -1], [1, -1], [2, -1], [0, -1], [2, -1], [3, -1], [0, 1], [2, 1], [1, 1], [0, 1], [3, 1], [2, 1]] as const) { const v = T[j]!; (up > 0 ? o : P).vert(v[0], v[1] + (up > 0 ? 0.07 : 0), v[2], 0, up, 0, 0, 0, ...(up > 0 ? c : ([1, 0.9, 0.74] as const)), up > 0 ? 0 : 2); } }
  }
  // Track: a bed of small stones, two steel rails with their grooves
  const { pts } = ISTIKLAL_TRAM, dir = (i: number): readonly [number, number] => { const a = pts[Math.max(0, i - 1)]!, c = pts[Math.min(pts.length - 1, i + 1)]!, l = Math.hypot(c[0] - a[0], c[1] - a[1]); return [(c[0] - a[0]) / l, (c[1] - a[1]) / l]; };
  const strip = (mat: string, off: number, w: number, lift: number, c: RGB): void => { for (let i = 0; i + 1 < pts.length; i++) { const [p, q] = [pts[i]!, pts[i + 1]!], o = b.soup(p[0], p[1], mat), V = ([[i, off + w / 2], [i + 1, off + w / 2], [i + 1, off - w / 2], [i, off - w / 2]] as const).map(([k, d]) => { const [dx, dz] = dir(k), x = (k === i ? p : q)[0] - dz * d, z = (k === i ? p : q)[1] + dx * d; return [x, y(x, z) + lift, z] as const; }); for (const j of [0, 1, 2, 0, 2, 3]) { const v = V[j]!; o.vert(v[0], v[1], v[2], 0, 1, 0, v[0], v[2], ...c); } } };
  strip('trackbed', 0, 2.3, 0.008, [1, 1, 1]); for (const s of [-1, 1]) { strip('rail', (s * GAUGE) / 2 - s * 0.06, 0.05, 0.012, [0.03, 0.03, 0.03]); strip('rail', (s * GAUGE) / 2, 0.07, 0.014, [0.3, 0.31, 0.32]); }
  for (let i = 0; i + 1 < pts.length; i++) { const [p, q] = [pts[i]!, pts[i + 1]!]; bar(near.soup(p[0], p[1], 'iron'), [p[0], y(...p) + WIRE, p[1]], [q[0], y(...q) + WIRE, q[1]], 0.009, IRON); }
  for (const i of [0, pts.length - 1]) { const [x, z] = pts[i]!, [dx, dz] = dir(i), sg = i ? 1 : -1, X = x + dx * sg * 1.4, Z = z + dz * sg * 1.4, g = y(X, Z); bar(b.soup(x, z, 'iron'), [X, g - 0.3, Z], [X + 0.001, g + WIRE + 0.5, Z], 0.08, IRON); bar(near.soup(x, z, 'iron'), [X, g + WIRE, Z], [x, y(x, z) + WIRE, z], 0.02, IRON); masts.push({ x: X, y: g + 3, z: Z, hx: 0.12, hy: 3, hz: 0.12, yaw: 0, tag: 'pole' }); } // the wire ends at a mast
  return masts;
}
