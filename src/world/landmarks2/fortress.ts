/** Ruin of a small fortress on the quay of Göksu, own design: a round keep with a broken crown, two lower towers and what is left of the walls between them. */
import type { Generator } from '.';
import { Kit, mul, type XZ } from './kit';
import type { P3, RGB } from '../meshBuilder';

const STONE: RGB = [0.74, 0.66, 0.54], TAU = Math.PI * 2;

/** Wall of uneven height along a line that runs from left to right as seen from outside; `tops` holds the height over every piece. Closed lines are towers. */
function ragged(k: Kit, line: readonly XZ[], thick: number, tops: readonly number[], closed = false): void {
  const o = k.S('stone'), n = tops.length, f = k.f; let u = 0;
  const side = (i: number): XZ => { const m = line.length, a = line[closed ? (i + m - 1) % m : Math.max(0, i - 1)]!, b = line[closed ? (i + 1) % m : Math.min(m - 1, i + 1)]!, x = b[0] - a[0], z = b[1] - a[1], l = Math.hypot(x, z); return [(z / l) * thick, (-x / l) * thick]; };
  for (let i = 0; i < n; i++) {
    const j = closed ? (i + 1) % line.length : i + 1, a = line[i]!, b = line[j]!, p = side(i), q = side(j), l = Math.hypot(b[0] - a[0], b[1] - a[1]), h = tops[i]!, lo = Math.min(k.g(...a), k.g(...b)) - 0.6, tone = 0.86 + 0.14 * k.r.next(), col = (v: P3): RGB => mul(STONE, tone * (0.72 + 0.28 * Math.min(1, Math.max(0, (v[1] - lo) / 5))));
    const A = (y: number): P3 => [a[0], y, a[1]], B = (y: number): P3 => [b[0], y, b[1]], C = (y: number): P3 => [a[0] + p[0], y, a[1] + p[1]], D = (y: number): P3 => [b[0] + q[0], y, b[1] + q[1]], uv = (y0: number, y1: number): XZ[] => [[u, y0], [u + l, y0], [u + l, y1], [u, y1]];
    f.face(o, [A(lo), B(lo), B(h), A(h)], col, 0, uv(lo, h)); f.face(o, [D(lo), C(lo), C(h), D(h)], col, 0, uv(lo, h)); f.face(o, [A(h), B(h), D(h), C(h)], mul(STONE, 0.95), 0, uv(0, thick));
    // Where the wall drops, its broken end shows
    const before = i ? tops[i - 1]! : closed ? tops[n - 1]! : lo, after = i + 1 < n ? tops[i + 1]! : closed ? tops[0]! : lo;
    if (before < h) f.face(o, [C(before), A(before), A(h), C(h)], mul(STONE, 0.8)); if (after < h) f.face(o, [B(after), D(after), D(h), B(h)], mul(STONE, 0.8)); u += l;
  }
}
const circle = (x: number, z: number, r: number, n: number): XZ[] => Array.from({ length: n }, (_, i) => [x + Math.sin((i / n) * TAU) * r, z + Math.cos((i / n) * TAU) * r]);

export const fortress: Generator = (l, b, det, out) => {
  const k = new Kit(l, b, det, out, (lo) => lo + 0.1), r = k.r;
  /** Height of a tower piece by piece: merlons where the crown still stands, a jagged gap around `gone`. */
  const crown = (n: number, h: number, gone: number, wide: number, deep: number): number[] => Array.from({ length: n }, (_, i) => { const d = Math.abs((((i - gone) % n) + n * 1.5) % n - n / 2); return d < wide ? h - deep * (1 - d / wide) - r.range(0, 0.9) : h + (i % 2 ? 0.9 : 0); });
  for (const [x, z, R, n, h, gone, wide, deep] of [[-8, -1.5, 6.2, 28, 14, 20, 7, 6], [11.5, 7, 3.7, 18, 8.2, 4, 5, 3], [11, -8.5, 3.5, 18, 5, 12, 7, 2.6]] as const) { ragged(k, circle(x, z, R, n), 1.2, crown(n, h, gone, wide, deep), true); k.round(x, z, R, 0, h); }
  // Slits of the keep
  for (const [a, y] of [[0.2, 4], [1.5, 7], [-1.1, 6.4], [2.6, 4.6], [-2.4, 9]] as const) k.f.sub(-8 + Math.sin(a) * 6.17, 0, -1.5 + Math.cos(a) * 6.17, a).box(k.S('frame'), -0.16, y, -0.1, 0.16, y + 1.3, 0.04, [0.03, 0.03, 0.03], 'f');
  const run = (x0: number, z0: number, x1: number, z1: number, tops: readonly number[]): void => { const n = tops.length; ragged(k, Array.from({ length: n + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n]), 1, tops); k.solid((x0 + x1) / 2, 0, Math.min(...tops), (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2, 0.6, Math.atan2(-(z1 - z0), x1 - x0)); };
  run(-2.6, 3.2, 8.2, 8, [6.2, 5.3, 6.2, 5.3, 6.1, 5.3, 6.2, 5.2]); run(12.6, 3.4, 12.8, 0.4, [5.2, 3.9, 2.2, 0.9]); run(11.6, -5.1, 12, -2.8, [2.6, 1.5, 0.7]); run(7.6, -9, 2.6, -8.2, [4.2, 5, 4.2, 5]); run(-0.6, -7.4, -2.6, -5.6, [5.1, 4.2, 5]);
  for (let i = 0; i < 16; i++) { const x = r.range(9, 15.5), z = r.range(-3, 3.4), s = r.range(0.2, 0.55); k.f.sub(x, k.g(x, z) - 0.1, z, r.range(0, 3)).box(k.S('stone'), -s, 0, -s * 0.7, s, s * 0.9, s * 0.7, mul(STONE, r.range(0.7, 0.95)), 'fblrt'); } // rubble in the breach
  // Place for two on the quay beside it: benches that look past the bridge to the setting sun, a table, plane trees behind them
  for (const [x, z, yaw] of [[21, 15.5, 0.36], [17.4, 15.9, 0.32]] as const) k.prop('bench', x, z, yaw, { box: [0.85, 0.4, 0.3] }); k.prop('planter', 23.4, 14.2, 1.7, { box: [0.8, 0.5, 0.35] }); k.prop('planter', 15.2, 15.2, 1.7, { box: [0.8, 0.5, 0.35] }); k.prop('cafe_table', 19.2, 15.6, 0.3, { box: [0.35, 0.38, 0.35] }); k.prop('lamp_promenade', 25.2, 13, 0, { box: [0.08, 1.6, 0.08] });
  k.poi();
};
