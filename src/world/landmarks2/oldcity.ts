/** Buildings of the historic peninsula: the imperial mosques, the spice market, the terminus, the palace, the obelisks of the hippodrome. */
import type { RGB } from '../meshBuilder';
import { chamfer, cornice, Kit, LEAD, mul, ngon, rect, TAU, type Open, type Skin, type XZ } from './kit';
import type { Generator } from './index';

const shift = (p: readonly XZ[], x: number, z: number): XZ[] => p.map(([a, c]) => [a + x, c + z]);
const pt = (y: number, w: number, h: number): Open => ({ y, w, h, arch: 'pointed', d: 0.4, trim: 0.15, bars: [1, 2], panes: [3, 11], lit: 2 });

/** Square hall with a cascade of half domes on all four sides; courtyard towards +z. */
interface Cascade { a: number; cz: number; h: number[]; R: number; court: number; col: RGB; minarets: readonly (readonly [x: number, z: number, h: number, balconies: number])[] }
const CASCADE: Record<string, Cascade> = {
  'sultanahmet-cami': { a: 15.5, cz: -15, h: [12, 5.6, 3], R: 8.6, court: 27, col: [0.7, 0.75, 0.8], minarets: [[19, 1.5, 47, 3], [-19, 1.5, 47, 3], [19, -31, 47, 3], [-19, -31, 47, 3], [18, 29.5, 40, 2], [-18, 29.5, 40, 2]] },
  'yeni-cami': { a: 11.2, cz: -7.6, h: [10.6, 4.4, 2.6], R: 6.3, court: 15.4, col: [0.76, 0.77, 0.75], minarets: [[13.8, 3.6, 40, 3], [-13.8, 3.6, 40, 3]] },
};
function cascade(k: Kit, q: Cascade): void {
  const { a, cz, R, col: c } = q, [h1, h2, h3] = q.h as [number, number, number], f = k.f, C = f.sub(0, 0, cz), s: Skin = { mat: 'stone', col: c, trim: mul(c, 1.14), frame: [0.2, 0.13, 0.08], far: true }, [W, D] = [k.l.foot[0] / 2, k.l.foot[1] / 2];
  // Terrace
  const T = rect(-W, -D, W, D); k.ring(T, [[0.3, k.low - 0.9], [0.3, -0.4], [0.42, -0.34], [0.42, -0.06], [0, 0]], 'stone', mul(c, 0.78)); k.cap(T, 0, 'marbleB', mul(c, 0.88)); k.solid(0, k.low - 0.5, 0, 0, W + 0.2, D + 0.2, 0, 'platform');
  // Hall: three rows of windows, buttresses, lead roof
  const H = rect(-a, cz - a, a, cz + a), n = Math.round((2 * a - 1.6) / 3.3), mid = (n - 1) / 2;
  k.block(H, { floors: [{ h: h1, o: [{ y: 0.9, w: 1.25, h: 2.2, d: 0.45, trim: 0.2, hood: 'flat', bars: [3, 4], panes: [3, 11], lit: 2 }, { y: 0.02, w: 2.4, h: 3.4, arch: 'pointed', fill: 'door', d: 0.9, trim: 0.6, key: true }, pt(h1 * 0.42, 1.15, 1.7), pt(h1 * 0.71, 1, 1.25)] }], bay: 3.3, margin: 0.8, skin: s, plinth: 0.3, cor: [0.6, 0.8], roof: false,
    keep: (e, i, _n, _f, o) => { const m = e === 0 && Math.abs(i - mid) < 0.6; return o?.fill === 'door' ? m : !(m && o!.y < h1 * 0.6); } });
  k.cap(H, h1 + 0.68, 'lead', LEAD);
  for (const { sf, len } of k.edges(H).slice(1)) for (const x of [len * 0.2, len * 0.5, len * 0.8]) { sf.box(k.S('stone'), x - 0.7, k.low, 0, x + 0.7, h1 * 0.8, 1, c, 'flr'); k.solid(x, 0, h1 * 0.8, 0.5, 0.7, 0.5, 0, 'building', sf); sf.face(k.S('lead'), [[x - 0.8, h1 * 0.8, 1.1], [x + 0.8, h1 * 0.8, 1.1], [x + 0.8, h1 * 0.88, 0], [x - 0.8, h1 * 0.88, 0]], LEAD); }
  // Second body, half domes with two small ones each, turrets over the piers
  const t = a * 0.79, y1 = h1 + 0.6, y2 = y1 + h2, B = chamfer(t, t, t * 0.36); k.block(B, { f: C, y: y1, floors: [{ h: h2, o: pt(h2 * 0.36, 1.05, h2 * 0.24) }], bay: 2.9, skin: s, cor: [0.45, 0.55], roof: false }); k.cap(B, y2 + 0.45, 'lead', LEAD, { f: C });
  for (let i = 0; i < 4; i++) {
    const w = (i * Math.PI) / 2, r = R * 0.95, m = f.sub(Math.sin(w) * a * 0.64, y1, cz + Math.cos(w) * a * 0.64, w); k.turn(k.S('stone'), 0, 0, 0, [[r, 0], [r, h2 * 0.32], [r + 0.3, h2 * 0.36], [r + 0.3, h2 * 0.42]], 24, s.trim, { f: m }); k.dome(0, h2 * 0.4, 0, r, 0.66, 24, LEAD, m);
    for (let j = -3; j <= 3; j++) { const g = m.sub(Math.sin(j * 0.3) * (r - 0.02), 0, Math.cos(j * 0.3) * (r - 0.02), j * 0.3); k.disc(g, 0, h2 * 0.17, 0.4, 0.05, 'glassWin', [0.6, 0.65, 0.7], 2, 12); }
    for (const e of [-1, 1]) { k.turn(k.S('stone'), e * r * 0.95, 0, r * 0.32, [[r * 0.42, 0], [r * 0.42, h2 * 0.2]], 12, s.trim, { f: m }); k.dome(e * r * 0.95, h2 * 0.18, r * 0.32, r * 0.42, 0.75, 12, LEAD, m); }
    const v = w + Math.PI / 4, o = t * 1.02, X = Math.sin(v) * o * 1.05, Z = Math.cos(v) * o * 1.05, u: XZ[] = shift(ngon(R * 0.24, 8), X * 0.86, Z * 0.86); k.ring(u, [[0, y1], [0, y2 + h3 + 0.6], ...cornice(y2 + h3 + 0.6, 0.25, 0.4)], 'stone', s.trim, { f: C }); k.dome(X * 0.86, y2 + h3 + 1, Z * 0.86, R * 0.25, 1, 8, LEAD, C); k.finial(X * 0.86, y2 + h3 + 1 + R * 0.25, Z * 0.86, 1, false, C);
    const e = a * 0.8; k.turn(k.S('stone'), Math.sign(X) * e, y1, Math.sign(Z) * e, [[a * 0.15, 0], [a * 0.15, 0.9], [a * 0.165, 1]], 12, s.trim, { f: C }); k.dome(Math.sign(X) * e, y1 + 0.95, Math.sign(Z) * e, a * 0.155, 0.85, 12, LEAD, C);
  }
  // Drum and main dome
  const n2 = 24; k.drum(C, () => R, y2 + 0.3, y2 + h3, n2, [{ y: y2 + h3 * 0.36, w: (TAU * R) / n2 * 0.5, h: h3 * 0.3, arch: 'round', d: 0.3, trim: 0.12, bars: [1, 1], lit: 2, panes: [3] }], s, 48); for (let i = 0; i < n2; i++) { const w = ((i + 0.5) / n2) * TAU; C.sub(Math.sin(w) * R, 0, Math.cos(w) * R, w).box(k.S('stone'), -0.24, y2 + 0.3, -0.1, 0.24, y2 + h3 - 0.2, 0.45, s.trim, 'flrt'); }
  k.turn(k.S('marbleB'), 0, 0, 0, cornice(y2 + h3 - 0.1, 0.4, 0.5).map(([r, y]) => [R + r, y] as XZ), 40, s.trim, { f: C }); k.dome(0, y2 + h3 + 0.3, 0, R - 0.05, 0.86, 40, LEAD, C); k.finial(0, y2 + h3 + 0.3 + R * 0.9, 0, R * 0.42, true, C);
  // Courtyard: walls with a gate in the middle of three sides, arcades with small domes, fountain
  const z0 = cz + a, z1 = z0 + q.court, d = 3.7, h = 5.2, win: Open = { y: 1.1, w: 1.1, h: 1.7, d: 0.35, trim: 0.16, hood: 'flat', bars: [2, 3], panes: [6, 14], lit: 0 }, gate: Open = { y: 0.02, w: 2.6, h: 2.6, arch: 'pointed', d: 0.6, fill: 'open', sill: false, trim: 0.4, key: true };
  for (const [i, { sf, len }] of k.edges(rect(-a, z0, a, z1)).entries()) {
    if (i === 2) continue; const n = Math.max(5, Math.round(len / 3.9) | 1), m = (n - 1) / 2, w = len / n; k.wall(sf, 0, len, 0, h, n, [{ ...win, at: (j) => j !== m }, { ...gate, at: (j) => j === m }], s); k.wall(sf.sub(0, 0, -0.6, Math.PI), -len, 0, 0, h, n, [{ ...gate, d: 0.001, trim: 0, at: (j) => j === m }], { ...s, col: mul(c, 0.95) });
    sf.box(k.S('stone'), 0, k.low - 0.6, -0.6, len, 0, 0, mul(c, 0.8), 'f'); for (const [x0, x1] of [[0, m * w + w / 2 - 1.3], [m * w + w / 2 + 1.3, len]] as const) k.solid((x0 + x1) / 2, k.low - 0.5, h, -0.3, (x1 - x0) / 2, 0.3, 0, 'building', sf); k.solid(len / 2, 4, h + 2.4, -0.3, 1.3, 0.3, 0, 'building', sf);
    // Raised gate house
    const g = len / 2; k.wall(sf.sub(0, 0, 0.35), g - 2.4, g + 2.4, 0, h + 2.2, 1, [{ ...gate, h: 3, w: 2.6, d: 0.95, trim: 0.3 }], s); sf.box(k.S('stone'), g - 2.4, k.low - 0.6, -0.6, g + 2.4, h + 2.2, 0.35, s.trim, 'lrt'); sf.box(k.S('marbleB'), g - 2.6, h + 2.2, -0.7, g + 2.6, h + 2.55, 0.6, s.trim, 'fblrtd'); if (i === 0) { k.turn(k.S('stone'), g, h + 2.5, -0.2, [[1.3, 0], [1.3, 0.9], [1.45, 1]], 12, s.trim, { f: sf }); k.dome(g, h + 3.45, -0.2, 1.35, 0.95, 16, LEAD, sf); k.finial(g, h + 4.7, -0.2, 1.3, true, sf); }
    const st = sf.sub(g, 0, W - a < 3 || i === 0 ? 0 : W - a, 0), y = k.g(...(i === 0 ? [0, D + 2] : [i === 1 ? W + 2 : -W - 2, (z0 + z1) / 2]) as [number, number]); if (y < -0.2) k.steps(-2.6, 2.6, i === 0 ? D - z1 : 0.4, 0, Math.max(y, -4), mul(s.trim, 0.88), { f: st });
  }
  const I = [...rect(-a + d, z0 + d, a - d, z1 - d)].reverse();
  for (const { sf, len } of k.edges(I)) { const n = Math.max(3, Math.round(len / 3.6)), w = len / n; k.arcade(sf, 0, len, 3, h, n, { y: 3, w: w - 0.75, h: 0.2, arch: 'pointed', trim: 0.14, sill: false }, s, 0.5); for (let i = 0; i < n; i++) { k.column(i * w, 0, -0.25, 3, 0.23, s.trim, { f: sf, seg: 8 }); k.solid(i * w, 0, 5, -0.25, 0.27, 0.27, 0, 'building', sf); } }
  for (const p of [rect(-a, z1 - d, a, z1), rect(-a, z0, a, z0 + d), rect(-a, z0 + d, -a + d, z1 - d), rect(a - d, z0 + d, a, z1 - d)]) { k.cap(p, h + 0.35, 'lead', LEAD); k.cap(p, h - 0.02, 'plaster', [0.82, 0.8, 0.74], { down: true }); }
  k.ring(rect(-a, z0, a, z1), [[0, h - 0.1], [0.3, h + 0.05], [0.35, h + 0.3], [0, h + 0.4]], 'marbleB', s.trim, { skip: [2] }); k.ring(I, [[0, h - 0.1], [0.2, h + 0.1], [0, h + 0.4]], 'marbleB', s.trim);
  const bays = (len: number): number => Math.max(3, Math.round(len / 3.7)), cap = (x: number, z: number): void => { k.turn(k.S('stone'), x, h + 0.3, z, [[1.5, 0], [1.5, 0.35], [1.62, 0.42]], 10, s.trim); k.dome(x, h + 0.68, z, 1.52, 0.8, 10); };
  { const n = bays(2 * a), w = (2 * a) / n; for (let i = 0; i < n; i++) for (const z of [z0 + d / 2, z1 - d / 2]) cap(-a + (i + 0.5) * w, z); const m = bays(q.court - 2 * d), v = (q.court - 2 * d) / m; for (let i = 0; i < m; i++) for (const x of [-a + d / 2, a - d / 2]) cap(x, z0 + d + (i + 0.5) * v); }
  { const z = (z0 + z1) / 2, o = shift(ngon(1.9, 6), 0, z); k.ring(shift(ngon(2.5, 6), 0, z), [[0, 0], [0, 0.16], [-0.6, 0.16]], 'marbleB', s.trim); for (const [x, v] of o) k.column(x, 0.1, v, 2.7, 0.15, s.trim, { seg: 6 }); for (const { sf, len } of k.edges(o)) k.arcade(sf, 0, len, 2.8, 3.8, 1, { y: 2.8, w: len - 0.4, h: 0.05, arch: 'pointed', sill: false }, s, 0.2); k.ring(o, [[0.05, 3.7], [0.45, 3.85], [0.45, 4], [-0.4, 4.3]], 'lead', LEAD); k.dome(0, 4.2, z, 1.6, 0.9, 16); k.finial(0, 5.7, z, 1); k.turn(k.S('marbleB'), 0, 0.1, z, [[1.1, 0], [1.1, 1.1], [1.2, 1.2], [0, 1.3]], 12, mul(s.trim, 0.9)); k.solid(0, 0, 4, z, 1.6, 1.6, 0, 'prop'); }
  for (const [x, z, hh, b] of q.minarets) k.minaret(x, z, 0, hh, hh * 0.021, mul(c, 1.08), { foot: h1 * 0.7, balconies: b });
  k.solid(0, 0, h1, cz, a, a); k.solid(0, h1, y2, cz, t, t); k.poi();
}

function ayasofya(k: Kit): void {
  const f = k.f, c: RGB = [0.74, 0.5, 0.4], st: RGB = [0.72, 0.62, 0.5], s: Skin = { mat: 'plaster', col: c, trim: [0.8, 0.68, 0.56], trimMat: 'stone', frame: [0.16, 0.12, 0.09], far: true }, W = 25, D = 28, a = 16, d = 19;
  const T = rect(-W, -D, W, D); k.ring(T, [[0.3, k.low - 0.9], [0.3, -0.4], [0, 0]], 'stone', mul(st, 0.8)); k.cap(T, 0, 'marbleB', [0.68, 0.64, 0.56]); k.solid(0, k.low - 0.5, 0, 0, W + 0.2, D + 0.2, 0, 'platform');
  const arch = (y: number, w: number, h: number): Open => ({ y, w, h, arch: 'round', d: 0.4, trim: 0.12, bars: [1, 2], panes: [3, 11, 6], lit: 2 });
  // Aisles and galleries, narthex, central block with the great side arches
  k.block(rect(-a, -d, a, d), { floors: [{ h: 6.4, o: arch(1.5, 1.4, 2.6), ledge: 0.2 }, { h: 6, o: arch(1.2, 1.5, 2.6) }], bay: 3.5, margin: 1, skin: s, plinth: 0.4, cor: [0.5, 0.6], roof: false }); k.cap(rect(-a, -d, a, d), 12.9, 'lead', LEAD);
  const N = rect(-a - 1, d - 0.5, a + 1, d + 6.5); k.block(N, { floors: [{ h: 8.4, o: [{ y: 0.02, w: 2.3, h: 3.2, arch: 'round', fill: 'door', d: 0.8, trim: 0.4 }, { ...arch(5.4, 1.3, 1.4), at: () => true }] }], bay: 5, margin: 1.5, skin: s, plinth: 0.3, cor: [0.5, 0.6], roof: false, keep: (e, _i, _n, _f, o) => e === 0 || o?.fill !== 'door' }); k.hip(-a - 1.5, d - 0.9, a + 1.5, d + 7, 8.9, 2.4, 'lead', LEAD);
  for (const x of [-12.5, -4.2, 4.2, 12.5]) { f.box(k.S('stone'), x - 0.9, k.low, d + 6.5, x + 0.9, 6.6, d + 8.2, st, 'flr'); f.face(k.S('stone'), [[x - 0.9, 6.6, d + 8.2], [x + 0.9, 6.6, d + 8.2], [x + 0.9, 8.3, d + 6.5], [x - 0.9, 8.3, d + 6.5]], mul(st, 0.92)); k.solid(x, 0, 7, d + 7.3, 0.9, 0.9); }
  const B = rect(-10.6, -10.6, 10.6, 10.6), y1 = 12.8, y2 = 21.6; k.block(B, { y: y1, floors: [{ h: y2 - y1, o: [{ ...arch(1.6, 1.05, 1.5), at: undefined }, { ...arch(4.7, 1.05, 1.3), at: undefined }] }], bay: 2.4, margin: 3, skin: s, cor: [0.4, 0.5], roof: false, keep: (e) => e === 1 || e === 3 }); k.cap(B, y2 + 0.4, 'lead', LEAD);
  for (const i of [1, 3]) { const { sf, len } = k.edges(B)[i]!; for (let j = 0; j < 20; j++) { const u0 = Math.PI * (j / 20), u1 = Math.PI * ((j + 1) / 20), P = (u: number, r: number): XZ => [len / 2 - Math.cos(u) * r, y1 + 0.4 + Math.sin(u) * r * 0.88], [A, C, E, G] = [P(u0, 8.4), P(u1, 8.4), P(u1, 9.6), P(u0, 9.6)]; sf.face(k.S('stone'), [[A[0], A[1], 0.5], [C[0], C[1], 0.5], [E[0], E[1], 0.5], [G[0], G[1], 0.5]].reverse() as never, s.trim); sf.face(k.S('stone'), [[A[0], A[1], 0], [C[0], C[1], 0], [C[0], C[1], 0.5], [A[0], A[1], 0.5]], mul(s.trim, 0.8)); } }
  // Four heavy buttress towers beside the dome
  for (const x of [-1, 1]) for (const z of [-1, 1]) { const p = rect(x > 0 ? 9.8 : -16.6, z * 8.4 - 2.3, x > 0 ? 16.6 : -9.8, z * 8.4 + 2.3); k.ring(p, [[0, y1 - 1], [0, 22.4], [0.25, 22.5], [0.25, 22.9], [0, 23]], 'plaster', c); k.hip(x > 0 ? 9.6 : -16.8, z * 8.4 - 2.5, x > 0 ? 16.8 : -9.6, z * 8.4 + 2.5, 23, 1.3, 'lead', LEAD); k.solid(x * 13.2, 0, 23, z * 8.4, 3.4, 2.3); }
  // Half domes on the long axis, each with two small ones
  for (const z of [-1, 1]) { const m = f.sub(0, y1, z * 10.4, z > 0 ? 0 : Math.PI); k.drum(m, () => 9.4, 0, 3.4, 20, [{ y: 1, w: 1, h: 1.1, arch: 'round', d: 0.3, trim: 0.1, lit: 2, panes: [3] }], s, 40); k.turn(k.S('stone'), 0, 3.3, 0, [[9.4, 0], [9.75, 0.15], [9.75, 0.4]], 32, s.trim, { f: m }); k.dome(0, 3.6, 0, 9.4, 0.56, 32, LEAD, m); for (const x of [-1, 1]) { k.turn(k.S('stone'), x * 7.6, 0, 4.2, [[4, 0], [4, 1.4], [4.2, 1.5]], 16, s.trim, { f: m }); k.dome(x * 7.6, 1.45, 4.2, 4, 0.7, 16, LEAD, m); } }
  // Low drum with forty windows between ribs, flat dome
  k.drum(f, () => 10, y2 + 0.2, y2 + 2.9, 40, [{ y: y2 + 0.8, w: 0.8, h: 1.1, arch: 'round', d: 0.35, trim: 0.08, lit: 2, panes: [3] }], s, 40); for (let i = 0; i < 40; i++) { const w = ((i + 0.5) / 40) * TAU, q = f.sub(Math.sin(w) * 10, 0, Math.cos(w) * 10, w); q.box(k.S('stone'), -0.3, y2 + 0.2, -0.2, 0.3, y2 + 2.7, 0.7, s.trim, 'flr'); q.face(k.S('lead'), [[-0.35, y2 + 2.7, 0.75], [0.35, y2 + 2.7, 0.75], [0.35, y2 + 3.4, -0.2], [-0.35, y2 + 3.4, -0.2]], LEAD); }
  k.dome(0, y2 + 2.8, 0, 10, 0.64, 48); k.finial(0, y2 + 9.4, 0, 3.4);
  // Minarets of different ages: one of brick, one slender, two stout ones
  k.swap.stone = 'brick'; k.minaret(21, -24, 0, 42, 1.05, [1, 0.88, 0.8], { foot: 13 }); delete k.swap.stone; k.minaret(-21, -24, 0, 43, 0.95, [0.8, 0.74, 0.64], { foot: 12 }); for (const x of [-1, 1]) k.minaret(x * 21, 24, 0, 44, 1.2, [0.78, 0.72, 0.62], { foot: 14 });
  // Tombs with single domes at the side
  for (const z of [-9, 3]) { const o = shift(ngon(3.4, 8), -20.8, z); k.block(o, { floors: [{ h: 5, o: arch(1.2, 0.95, 1.6) }], bay: 2.2, skin: { ...s, mat: 'marbleB', col: [0.8, 0.77, 0.7] }, plinth: 0.2, cor: [0.35, 0.45], roof: false }); k.dome(-20.8, 5.4, z, 3.3, 0.85, 20); k.finial(-20.8, 8.4, z, 1.1); k.solid(-20.8, 0, 6, z, 3.2, 3.2); }
  k.steps(-4, 4, D, 0, k.g(0, D + 2.5), [0.76, 0.72, 0.64]); k.solid(0, 0, 13, 0, a, d); k.solid(0, 0, 9, d + 3, a + 1, 3.5); k.solid(0, 12, 22, 0, 10.6, 19); k.poi();
}
export const imperial: Generator = (l, b, det, out) => { const k = new Kit(l, b, det, out, (_lo, hi) => hi + 0.35); if (l.id === 'ayasofya') ayasofya(k); else cascade(k, CASCADE[l.id]!); };

/** Spice market: two halls at a right angle, gate houses at the ends, small domes along the roofs. */
export const bazaar: Generator = (l, b, det, out) => {
  const k = new Kit(l, b, det, out, (_lo, hi) => hi + 0.12), f = k.f, c: RGB = [0.8, 0.7, 0.58], st: RGB = [0.82, 0.77, 0.67], s: Skin = { mat: 'brick', col: c, trim: st, trimMat: 'stone', frame: [0.18, 0.12, 0.08], far: true };
  const halls = [rect(-22, 6, 22, 19), rect(-22, -20, -9, 6)] as const, L: XZ[] = [[-22, 19], [22, 19], [22, 6], [-9, 6], [-9, -20], [-22, -20]], h = 7.4;
  k.block(L, { floors: [{ h: 4.2, o: { y: 0.25, w: 2.9, h: 2.5, fill: 'shop', kind: 'market', d: 0.3, trim: 0.14, arch: 'seg', bars: [2, 1], lit: 2 }, ledge: 0.22 }, { h: h - 4.2, o: { y: 0.7, w: 1.1, h: 1, arch: 'seg', d: 0.3, trim: 0.12, bars: [1, 1], panes: [6, 14] } }], bay: 4.3, margin: 1.2, skin: s, plinth: 0.2, cor: [0.4, 0.5], roof: false }); k.cap(L, h + 0.4, 'lead', LEAD);
  // Bands of stone between the brick
  for (let y = 0.9; y < h - 0.4; y += 1.15) k.ring(L, [[0.02, y], [0.03, y + 0.02], [0.03, y + 0.24], [0.02, y + 0.26]], 'stone', st, { near: y > 1.5 });
  for (const [i, p] of halls.entries()) { const [x0, , x1] = [p[0]![0], 0, p[1]![0]], z1 = p[0]![1], z0 = p[2]![1], long = i ? z1 - z0 : x1 - x0, m = Math.round(long / 4.3); for (let j = 0; j < m; j++) for (const e of [-1, 1]) { const u = ((j + 0.5) * long) / m, x = i ? (x0 + x1) / 2 + e * 3.1 : x0 + u, z = i ? z0 + u : (z0 + z1) / 2 + e * 3.1; k.turn(k.S('stone'), x, h + 0.35, z, [[1.55, 0], [1.55, 0.5], [1.7, 0.6]], 10, st); k.dome(x, h + 0.9, z, 1.6, 0.8, 12); } }
  // Gate houses: two storeys, wide pointed gate, hipped roof
  for (const [x, z, yaw, board] of [[14, 19, 0, true], [-15.5, -20, Math.PI, false], [-22, 12.5, -Math.PI / 2, false]] as const) {
    const q = f.sub(x, 0, z, yaw), p = rect(-5.4, -8, 5.4, 1.4); k.block(p, { f: q, floors: [{ h: 6.4, o: [{ y: 0.02, w: 3.6, h: 3.1, arch: 'pointed', fill: 'door', d: 1.1, trim: 0.5, key: true }], ledge: 0.24 }, { h: 4.6, o: { y: 0.9, w: 1.1, h: 1.7, arch: 'pointed', d: 0.3, trim: 0.14, bars: [1, 2], panes: [6, 14, 3] } }], bay: 2.7, margin: 0, skin: { ...s, mat: 'stone', col: st }, plinth: 0.2, cor: [0.6, 0.7], roof: false, keep: (e, i, n, fl) => (fl === 0 ? e === 0 && i === Math.floor(n / 2) : e !== 2) });
    k.hip(-6.2, -8.8, 6.2, 2.2, 11.5, 2.6, 'lead', LEAD, { f: q }); k.finial(0, 14, -3.3, 1.4, true, q); k.solid(0, k.low - 0.5, 12, -3.3, 5.4, 4.7, 0, 'building', q); if (board) k.board(q.sub(0, 0, 1.4), 'MISIR ÇARŞISI', 0, 5.15, 4.6, 0.02);
  }
  for (let i = 0; i < 7; i++) { const x = -20 + i * 4.3 + 0.9; if (x > 7) break; f.face(k.S('wood'), [[x - 1.5, 2.55, 21.2], [x + 1.5, 2.55, 21.2], [x + 1.5, 3.25, 19.1], [x - 1.5, 3.25, 19.1]], i % 2 ? [0.5, 0.12, 0.1] : [0.12, 0.28, 0.2]); f.face(k.S('wood'), [[x + 1.5, 2.55, 21.2], [x - 1.5, 2.55, 21.2], [x - 1.5, 3.25, 19.1], [x + 1.5, 3.25, 19.1]], [0.3, 0.2, 0.15]); f.box(k.S('wood'), x - 1.3, 0.05, 19.4, x + 1.3, 0.75, 20.5, [0.42, 0.28, 0.17], 'flrt'); for (let j = 0; j < 5; j++) k.turn(k.S('marbleB'), x - 1 + j * 0.5, 0.75, 19.95, [[0.21, 0], [0.19, 0.08], [0, 0.34]], 8, ([[0.75, 0.2, 0.06], [0.85, 0.6, 0.1], [0.35, 0.16, 0.08], [0.3, 0.4, 0.12], [0.6, 0.1, 0.08]] as const)[(i + j) % 5]!); k.solid(x, 0, 1, 19.95, 1.3, 0.6, 0, 'prop'); }
  k.solid(0, 0, h, 12.5, 22, 6.5); k.solid(-15.5, 0, h, -7, 6.5, 13); k.poi();
};

/** Terminus of the Orient line: brick bands, round windows, clock turrets. */
export const orientStation: Generator = (l, b, det, out) => {
  const k = new Kit(l, b, det, out, (_lo, hi) => hi + 0.3), f = k.f, c: RGB = [0.86, 0.6, 0.48], st: RGB = [0.86, 0.8, 0.7], s: Skin = { mat: 'brick', col: c, trim: st, trimMat: 'stone', frame: [0.24, 0.13, 0.08], far: true }, tall: Open = { y: 0.9, w: 1.7, h: 2.6, arch: 'pointed', d: 0.35, trim: 0.24, bars: [2, 2], panes: [6, 14], lit: 2 };
  for (const e of [-1, 1]) { const p = shift(rect(-8, -6, 8, 6), e * 14.8, 0); k.block(p, { floors: [{ h: 6.6, o: [tall] }], bay: 3.2, margin: 0.6, skin: s, plinth: 0.3, cor: [0.4, 0.5], roof: false }); k.hip(e * 14.8 - 8.5, -6.5, e * 14.8 + 8.5, 6.5, 7, 2.4, 'roof', [0.8, 0.75, 0.72]); k.solid(e * 14.8, 0, 7, 0, 8, 6); for (const { sf, len } of k.edges(p)) for (const y of [1.6, 3.2, 4.9]) sf.box(k.S('stone'), 0, y, 0, len, y + 0.2, 0.03, st, 'f'); }
  const M = rect(-7, -7.5, 7, 7.5); k.block(M, { floors: [{ h: 9.6, o: [{ y: 0.02, w: 3.6, h: 4, arch: 'pointed', fill: 'door', d: 0.8, trim: 0.5, key: true, at: (i) => i === 1 }, { ...tall, h: 3.2, at: (i) => i !== 1 }] }], bay: 4.6, margin: 0.4, skin: s, plinth: 0.3, cor: [0.6, 0.8], roof: false, keep: (e) => e === 0 || e === 2 }); k.cap(M, 10.2, 'lead', LEAD);
  for (const i of [0, 2]) { const { sf, len } = k.edges(M)[i]!; for (const y of [1.6, 3.2, 4.9, 8.4]) for (const [x0, x1] of [[0, 4.6], [len - 4.6, len]] as const) sf.box(k.S('stone'), x0, y, 0, x1, y + 0.2, 0.03, st, 'f'); k.disc(sf, len / 2, 8.4, 0.95, 0.06, 'stone', st, 0, 20); k.disc(sf, len / 2, 8.4, 0.75, 0.09, 'glassWin', [0.75, 0.45, 0.4], 2, 20); }
  k.board(k.edges(M)[0]!.sf, 'SİRKECİ GARI', 7, 6.6, 4.2, 0.05); k.turn(k.S('stone'), 0, 10.1, 0, [[5.4, 0], [5.4, 1], [5.6, 1.1]], 8, st); k.dome(0, 11.1, 0, 5.4, 0.6, 24); k.finial(0, 14.4, 0, 1.6, false);
  for (const x of [-6.3, 6.3]) { const p = shift(chamfer(1.5, 1.5, 0.45), x, 7); k.ring(p, [[0.1, k.low - 0.6], [0.1, 0.4], [0, 0.5], [0, 12.6], ...cornice(12.6, 0.35, 0.5)], 'brick', c); k.turn(k.S('lead'), x, 13.1, 7, [[1.7, 0], [1.3, 0.8], [0.9, 1.5], [0.25, 2.3], [0.05, 3]], 10, LEAD, { seam: 0.06 }); k.clock(f.sub(x, 0, 8.5), 0, 11, 0.85, 0.02); k.solid(x, 0, 13, 7, 1.5, 1.5); }
  // Platform roof behind the building
  for (let x = -20; x <= 20; x += 5) { k.column(x, 0, -9.4, 4, 0.12, [0.16, 0.24, 0.2], { mat: 'iron', seg: 8 }); k.solid(x, 0, 4, -9.4, 0.14, 0.14, 0, 'pole'); } f.box(k.S('metalB'), -22, 4, -11, 22, 4.25, -6, [0.4, 0.44, 0.42], 'fblrtd');
  k.steps(-3.2, 3.2, 7.5, 0, k.g(0, 10), mul(st, 0.9)); k.solid(0, 0, 11, 0, 7, 7.5); k.poi();
};

/** Palace on the point: gate with two pointed towers, walled court, council hall, Tower of Justice, kitchens with their chimneys. */
export const topkapi: Generator = (l, b, det, out) => {
  const k = new Kit(l, b, det, out, (lo, hi) => lo + (hi - lo) * 0.72), f = k.f, c: RGB = [0.76, 0.7, 0.6], s: Skin = { mat: 'stone', col: c, trim: [0.88, 0.84, 0.76], frame: [0.16, 0.1, 0.06], far: true }, W = 23, D = 25;
  const T = rect(-W, -D, W, D); k.ring(T, [[0.6, k.low - 0.9], [0, 0]], 'stone', mul(c, 0.75)); k.cap(T, 0, 'grass', [1, 1, 1]); k.solid(0, k.low - 0.5, 0, 0, W, D, 0, 'platform'); f.quad(k.S('marbleB'), [-2.2, 0.03, D], [2.2, 0.03, D], [2.2, 0.03, -6], [-2.2, 0.03, -6], [0, 0, 4.4, 31], [0.72, 0.68, 0.6]);
  // Wall with battlements; the gate stays open
  for (const [i, { sf, len }] of k.edges(T).entries()) { const g = i === 0 ? 3 : -1, parts: [number, number][] = i === 0 ? [[0, len / 2 - g], [len / 2 + g, len]] : [[0, len]]; for (const [x0, x1] of parts) { sf.box(k.S('stone'), x0, k.low - 0.8, -0.9, x1, 4.6, 0, c, 'fblrt'); k.solid((x0 + x1) / 2, k.low - 0.5, 4.6, -0.45, (x1 - x0) / 2, 0.45, 0, 'building', sf); for (let x = x0 + 0.6; x < x1 - 0.4; x += 1.7) sf.box(k.S('stone'), x - 0.45, 4.6, -0.9, x + 0.45, 5.5, -0.45, mul(c, 1.05), 'fblrt'); } }
  const G = f.sub(0, 0, D); k.wall(G.sub(0, 0, 0.3), -3, 3, 0, 7.4, 1, [{ y: 0.02, w: 3.2, h: 3, arch: 'round', d: 1.6, fill: 'open', sill: false, trim: 0.5, key: true }], s); k.wall(G.sub(0, 0, -1.3, Math.PI), -3, 3, 0, 7.4, 1, [{ y: 0.02, w: 3.2, h: 3, arch: 'round', d: 0.001, fill: 'open', sill: false }], s); G.box(k.S('stone'), -3, 7.4, -1.3, 3, 8.3, 0.3, mul(c, 1.05), 'fblrt'); k.board(G.sub(0, 0, 0.3), 'TOPKAPI SARAYI', 0, 5.7, 3.6, 0.02); k.solid(0, 5, 8, -0.5, 3, 0.8, 0, 'building', G); for (const x of [-2.3, 2.3]) k.solid(x, 0, 5, -0.5, 0.7, 0.8, 0, 'building', G);
  for (const x of [-5.4, 5.4]) { const o = shift(ngon(2.6, 8), x, D - 0.6); k.ring(o, [[0.35, k.low - 0.6], [0.35, 0.5], [0, 0.7], [0, 10.4], ...cornice(10.4, 0.35, 0.5)], 'stone', c); for (const { sf, len } of k.edges(o)) { sf.panel(k.S('frame'), len / 2 - 0.16, 6.4, len / 2 + 0.16, 7.6, [0.05, 0.05, 0.05], 0.02); sf.box(k.S('stone'), len / 2 - 0.5, 10.9, -0.3, len / 2 + 0.5, 11.7, 0.1, c, 'fblrt'); } k.turn(k.S('lead'), x, 11, D - 0.6, [[2.35, 0], [2.2, 0.4], [0.12, 9.4], [0, 9.6]], 8, LEAD, { seam: 0.07 }); k.finial(x, 20.2, D - 0.6, 1.4); k.round(x, D - 0.6, 2.6, 0, 11); }
  // Council hall with three domes and a porch, the tower behind it
  const V = shift(rect(-8.6, -3.6, 8.6, 3.6), -12, -8); k.block(V, { floors: [{ h: 5.4, o: pt(1, 1.1, 1.7) }], bay: 2.9, margin: 0.4, skin: { ...s, mat: 'marbleB', col: [0.84, 0.8, 0.72] }, plinth: 0.2, cor: [0.5, 0.5], roof: false }); k.cap(V, 5.8, 'lead', LEAD); for (const x of [-5.7, 0, 5.7]) { k.turn(k.S('stone'), x - 12, 5.75, -8, [[2.5, 0], [2.5, 0.7], [2.7, 0.8]], 14, s.trim); k.dome(x - 12, 6.5, -8, 2.6, 0.85, 18); k.finial(x - 12, 8.9, -8, 1); } k.solid(-12, 0, 6, -8, 8.6, 3.6);
  for (let i = 0; i <= 5; i++) { const x = -20 + i * 3.2; k.column(x, 0, -1.9, 3.6, 0.16, s.trim, { seg: 8 }); k.solid(x, 0, 4, -1.9, 0.2, 0.2, 0, 'pole'); } f.box(k.S('wood'), -20.8, 3.6, -4.5, -3.2, 3.95, -1.3, [0.4, 0.24, 0.13], 'fblrtd'); f.face(k.S('lead'), [[-21.1, 3.95, -1], [-2.9, 3.95, -1], [-2.9, 4.9, -4.5], [-21.1, 4.9, -4.5]], LEAD);
  { const o = shift(rect(-2.9, -2.9, 2.9, 2.9), -12, -15.2); k.block(o, { floors: [{ h: 9, ledge: 0.24 }, { h: 6, o: { y: 1, w: 1.3, h: 3, arch: 'round', d: 0.4, trim: 0.18, bars: [1, 2], lit: 2, panes: [3, 11] }, order: 'pil', r: 0.2 }], bay: 2.6, margin: 0.3, skin: { ...s, col: [0.82, 0.78, 0.7] }, plinth: 0.3, cor: [0.5, 0.6], roof: false }); k.block(shift(chamfer(2.1, 2.1, 0.6), -12, -15.2), { y: 15.4, floors: [{ h: 4.2, o: { y: 0.8, w: 1, h: 2, arch: 'round', d: 0.25, trim: 0.12, lit: 2, panes: [3] } }], bay: 1.8, skin: { ...s, col: [0.84, 0.8, 0.73] }, cor: [0.4, 0.45], roof: false }); k.cap(o, 15.5, 'lead', LEAD); k.turn(k.S('lead'), -12, 19.9, -15.2, [[2.6, 0], [2.3, 0.5], [0.12, 9], [0, 9.2]], 8, LEAD, { seam: 0.07 }); k.finial(-12, 28.8, -15.2, 1.8); k.solid(-12, 0, 20, -15.2, 2.9, 2.9); }
  // Kitchens: a long hall under two rows of tall chimneys
  const K = rect(14, -21, 21, 16); k.block(K, { floors: [{ h: 5.6, o: { y: 1.4, w: 1, h: 1.5, arch: 'pointed', d: 0.35, trim: 0.14, bars: [1, 1], panes: [6, 14] } }], bay: 3.4, margin: 0.4, skin: s, plinth: 0.2, cor: [0.35, 0.4], roof: false }); k.cap(K, 5.9, 'lead', LEAD); k.solid(17.5, 0, 6, -2.5, 3.5, 18.5); for (let i = 0; i < 10; i++) { const z = -19 + i * 3.7; k.dome(15.8, 5.85, z, 1.45, 0.9, 12); k.turn(k.S('stone'), 19.3, 5.8, z, [[1.5, 0], [1.4, 0.8], [0.75, 4.4], [0.62, 5.6], [0.85, 5.75], [0.85, 6.1], [0.2, 6.9], [0, 7]], 10, [0.8, 0.76, 0.69]); }
  for (const [x, z] of [[-6, 16], [6, 16], [-6, 8], [6, 8], [-17, 14], [-17, 5], [9, -4], [-4, -18], [5, -18]] as const) k.prop('tree_cypress', x, z, 0, { y: 0, box: [0.2, 1.5, 0.2] }); for (const x of [-9.5, 9.5]) k.prop('bench', x, 11, x > 0 ? -1.57 : 1.57, { y: 0, box: [0.9, 0.4, 0.4] });
  k.steps(-3, 3, D + 0.6, 0, k.g(0, D + 4), mul(s.trim, 0.86)); k.poi();
};

export const obelisk: Generator = (l, b, det, out) => {
  const k = new Kit(l, b, det, out, (_lo, hi) => hi + 0.1), f = k.f, old = l.id === 'dikilitas', m: RGB = [0.78, 0.74, 0.66];
  for (let i = 0; i < 3; i++) k.ring(rect(-2.6 + i * 0.4, -2.6 + i * 0.4, 2.6 - i * 0.4, 2.6 - i * 0.4), [[0, i ? i * 0.22 - 0.02 : k.low - 0.6], [0, (i + 1) * 0.22], [-0.42, (i + 1) * 0.22]], 'marbleB', mul(m, 0.82 + i * 0.05)); k.cap(rect(-1.8, -1.8, 1.8, 1.8), 0.66, 'marbleB', m);
  const taper = (y0: number, y1: number, r0: number, r1: number, mat: string, c: RGB): void => k.ring(rect(-r0, -r0, r0, r0), [[0, y0], [r1 - r0, y1]], mat, (q) => mul(c, 0.86 + 0.14 * Math.sin(q[1] * 2.3 + q[0] * 3)));
  if (old) {
    const g: RGB = [0.86, 0.68, 0.6]; k.ring(rect(-1.45, -1.45, 1.45, 1.45), [[0.1, 0.66], [0.1, 0.9], [0, 1], [0, 3.1], [0.16, 3.25], [0.16, 3.5], [-0.5, 3.5]], 'marbleB', m); k.cap(rect(-1, -1, 1, 1), 3.5, 'marbleB', m);
    for (const { sf, len } of k.edges(rect(-1.45, -1.45, 1.45, 1.45))) for (let j = 0; j < 3; j++) for (let i = 0; i < 7; i++) { const x = 0.35 + (i * (len - 0.7)) / 6; k.turn(k.D('marbleB'), x, 1.15 + j * 0.62, 0, [[0.12, 0], [0.1, 0.28], [0.05, 0.3], [0.075, 0.38], [0, 0.47]], 6, mul(m, 0.95), { f: sf }); }
    for (const x of [-0.72, 0.72]) for (const z of [-0.72, 0.72]) f.box(k.S('gold'), x - 0.22, 3.5, z - 0.22, x + 0.22, 3.95, z + 0.22, [0.42, 0.33, 0.2], 'fblr');
    taper(3.95, 19.8, 1, 0.72, 'plaster', g); k.ring(rect(-0.72, -0.72, 0.72, 0.72), [[0, 19.8], [-0.71, 21.6]], 'plaster', mul(g, 1.1));
    // Column of signs on every side
    for (const { sf, len } of k.edges(rect(-1, -1, 1, 1))) for (let y = 4.6; y < 19; y += 0.62) { const t = (y - 3.95) / 15.85, z = -0.28 * t + 0.012, w = k.r.range(0.2, 0.46), h = k.r.range(0.18, 0.44), x = len / 2 + k.r.range(-0.12, 0.12); sf.panel(k.D('frame'), x - w, y, x + w, y + h * 0.35, mul(g, 0.42), z); if (k.r.chance(0.7)) sf.panel(k.D('frame'), x - 0.08, y, x + 0.08, y + h, mul(g, 0.42), z + 0.004); }
  } else { k.ring(rect(-1.5, -1.5, 1.5, 1.5), [[0, 0.66], [0, 2.2], [0.15, 2.3], [0.15, 2.5], [-0.3, 2.5]], 'marbleB', mul(m, 0.9)); taper(2.5, 25.4, 1.35, 0.8, 'stone', [0.7, 0.64, 0.54]); k.ring(rect(-0.8, -0.8, 0.8, 0.8), [[0, 25.4], [-0.79, 27]], 'stone', [0.72, 0.66, 0.56]); }
  k.rail([[-3.6, k.g(-3.6, 3.6), 3.6], [3.6, k.g(3.6, 3.6), 3.6], [3.6, k.g(3.6, -3.6), -3.6], [-3.6, k.g(-3.6, -3.6), -3.6]], 0.9, [0.06, 0.07, 0.07], { closed: true, solid: true, gap: 0.3 }); k.solid(0, 0, 20, 0, 1.6, 1.6); k.poi();
};

export const gardenGate: Generator = (l, b, det, out) => {
  const k = new Kit(l, b, det, out, (_lo, hi) => hi + 0.05), c: RGB = [0.78, 0.72, 0.61], s: Skin = { mat: 'stone', col: c, trim: [0.88, 0.84, 0.76], frame: [0.12, 0.09, 0.06], far: true }, g: Open = { y: 0.02, w: 3.6, h: 2.8, arch: 'round', d: 2.4, fill: 'open', sill: false, trim: 0.4, key: true }, f = k.f;
  k.wall(f.sub(0, 0, 1.2), -3.2, 3.2, 0, 6.6, 1, [g], s); k.wall(f.sub(0, 0, -1.2, Math.PI), -3.2, 3.2, 0, 6.6, 1, [{ ...g, d: 0.001, trim: 0 }], s); f.box(k.S('stone'), -3.2, k.low - 0.6, -1.2, 3.2, 6.6, 1.2, c, 'lrt'); for (let x = -2.8; x < 3; x += 1.4) for (const z of [-1.2, 0.8]) f.box(k.S('stone'), x - 0.35, 6.6, z, x + 0.35, 7.3, z + 0.4, c, 'fblrt'); k.board(f.sub(0, 0, 1.2), 'GÜLHANE PARKI', 0, 5.4, 3.4, 0.02);
  for (const e of [-1, 1]) { f.box(k.S('stone'), e > 0 ? 3.2 : -6, k.low - 0.8, -0.5, e > 0 ? 6 : -3.2, 4, 0.5, mul(c, 0.95), 'fblrt'); k.solid(e * 4.6, 0, 4, 0, 1.4, 0.5); k.solid(e * 2.5, 0, 6.5, 0, 0.7, 1.2); } k.solid(0, 4.6, 7, 0, 3.2, 1.2); k.poi();
};
