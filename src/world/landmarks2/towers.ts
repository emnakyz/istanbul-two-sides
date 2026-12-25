/** Galata tower, the maiden's tower on its islet, the clock tower and the harbour light. */
import type { P3, RGB } from '../meshBuilder';
import { chamfer, cornice, GLASS, GOLD, grow, IRON, Kit, LEAD, mul, ngon, rect, TAU, type Skin, type XZ } from './kit';
import { windowUV } from '../signs';
import type { Generator } from './index';

export const galata: Generator = (l, b, det, out) => {
  const k = new Kit(l, b, det, out, (lo) => lo + 0.7), stone: RGB = [0.66, 0.59, 0.49], pale: RGB = [0.8, 0.74, 0.63], s: Skin = { mat: 'stone', col: stone, trim: pale, trimMat: 'stone', frame: [0.13, 0.08, 0.05], far: true };
  const rad = (y: number): number => 8.75 - 0.75 * Math.min(1, y / 38), S = k.S('stone'), f = k.f;
  k.turn(S, 0, 0, 0, [[9.5, -2.4], [9.35, -0.1], [9.0, -0.02], [8.7, 0]], 40, mul(stone, 0.82));
  // Shaft: sparse arched windows that get denser upwards
  const win = (y: number, w: number, h: number, at: (i: number) => boolean) => ({ y, w, h, arch: 'round' as const, d: 0.55, trim: 0.2, at, panes: [6, 14, 3] });
  k.drum(f, rad, 0, 38, 16, [{ y: 0, w: 1.9, h: 2.5, arch: 'round', d: 0.8, fill: 'door', trim: 0.42, key: true, at: (i) => i === 8 }, win(9.5, 0.6, 1.2, (i) => i % 4 === 0), win(15.5, 0.6, 1.2, (i) => i % 4 === 2), win(21.5, 0.75, 1.4, (i) => i % 4 === 0), win(27.2, 0.9, 1.7, (i) => i % 2 === 0), win(33, 0.95, 1.8, (i) => i % 2 === 1)], s, 48);
  for (const y of [7.2, 19.4, 31.2]) k.turn(S, 0, y, 0, [[rad(y) - 0.02, 0], [rad(y) + 0.16, 0.08], [rad(y) + 0.16, 0.34], [rad(y) - 0.02, 0.46]], 40, pale);
  // Protruding rubble stones and putlog holes
  for (let i = 0; i < 420; i++) { const y = k.r.range(0.4, 37.4), a = k.r.range(0, TAU), w = k.r.range(0.14, 0.4), h = k.r.range(0.1, 0.22), c = k.r.range(0.62, 1.12); if (Math.abs(Math.sin(a / 2)) < 0.24 && y < 5.5) continue; const q = f.sub(Math.sin(a) * rad(y), y, Math.cos(a) * rad(y), a); if (i % 7) q.box(k.D('stone'), -w, -h, -0.1, w, h, k.r.range(0.03, 0.08), mul(stone, c), 'flrtd'); else q.box(k.D('frame'), -0.09, -0.09, -0.1, 0.09, 0.09, 0.012, [0.05, 0.04, 0.035], 'f'); }
  // Corbelled arcade storey
  k.turn(S, 0, 0, 0, [[8.0, 37.9], [8.18, 38.1], [8.18, 38.5], [8.5, 38.9], [8.5, 39.3], [8.35, 39.4]], 48, pale);
  k.drum(f, () => 8.35, 39.4, 44.4, 14, [{ y: 40.2, w: 2.1, h: 2.3, arch: 'round', d: 0.75, trim: 0.26, key: true, bars: [1, 2], lit: 2, panes: [3, 11] }], s, 56);
  // Gallery on consoles
  k.turn(S, 0, 0, 0, [[8.33, 44.3], [8.55, 44.45], [8.55, 44.75], [9.75, 45.05], [9.75, 45.4], [6.9, 45.4]], 48, pale);
  for (let i = 0; i < 28; i++) { const a = ((i + 0.5) / 28) * TAU, q = f.sub(Math.sin(a) * 8.4, 44.1, Math.cos(a) * 8.4, a), o = k.D('stone'), e = 0.14; q.face(o, [[e, 0, 0], [e, 0.6, 1.15], [e, 0.9, 1.15], [e, 0.9, 0]], pale); q.face(o, [[-e, 0.9, 0], [-e, 0.9, 1.15], [-e, 0.6, 1.15], [-e, 0, 0]], pale); q.face(o, [[-e, 0, 0], [e, 0, 0], [e, 0.6, 1.15], [-e, 0.6, 1.15]], mul(pale, 0.8)); }
  const circle = (r: number, y: number, n: number): P3[] => Array.from({ length: n }, (_, i) => [Math.sin((i / n) * TAU) * r, y, Math.cos((i / n) * TAU) * r]); k.rail(circle(9.6, 45.4, 28), 1.15, IRON, { closed: true });
  k.drum(f, () => 7.1, 45.4, 49.8, 14, [{ y: 45.45, w: 1.55, h: 2.5, arch: 'round', d: 0.5, trim: 0.22, sill: false, bars: [1, 2], lit: 2, panes: [3, 11] }], s, 56);
  k.turn(S, 0, 0, 0, [[7.08, 49.6], [7.3, 49.75], [7.35, 50.1], [7.8, 50.3], [7.8, 50.55]], 48, pale);
  // Lead cone with slightly flared eaves
  k.turn(k.S('lead'), 0, 0, 0, [[7.8, 50.42], [8.25, 50.42], [8.25, 50.6], [7.4, 51.5], [6.6, 52.9], [0.34, 60.6]], 32, [0.24, 0.27, 0.3], { seam: 0.12 }); for (const t of [0.25, 0.5, 0.75]) { const r = 6.6 - 6.26 * t, y = 52.9 + 7.7 * t; k.turn(k.D('lead'), 0, y, 0, [[r + 0.02, -0.06], [r + 0.05, -0.02], [r + 0.02, 0.07], [r - 0.06, 0.09]], 32, [0.2, 0.225, 0.25]); }
  k.finial(0, 60.4, 0, 3, false);
  k.board(f.sub(0, 0, 9.02), 'GALATA KULESİ', 0, 4.35, 3);
  k.steps(-1.7, 1.7, 9.0, 0, k.g(0, 11), mul(pale, 0.9), { mat: 'stone' }); k.solid(0, -0.6, 0, 8.7, 1.7, 0.4, 0, 'platform');
  for (const x of [-2.1, 2.1]) { const g = k.g(x, 9.8); k.turn(k.S('iron'), x, 0, 9.9, [[0.16, g], [0.16, 0.3], [0.05, 0.5], [0.045, 2.5], [0.12, 2.6], [0.03, 2.66]], 8, IRON); k.turn(k.S('lampPanel'), x, 2.66, 9.9, [[0.09, 0], [0.17, 0.32], [0.05, 0.4]], 6, [1, 0.92, 0.75], { ext: 2 }); k.turn(k.S('iron'), x, 3.04, 9.9, [[0.21, 0], [0.05, 0.16], [0, 0.26]], 6, IRON); k.solid(x, g, 3, 9.9, 0.15, 0.15, 0, 'pole'); }
  k.round(0, 0, 9.05, -2, 50); k.poi();
};

export const maiden: Generator = (l, b, det, out) => {
  const k = new Kit(l, b, det, out), f = k.f, white: RGB = [0.9, 0.87, 0.8], stone: RGB = [0.72, 0.68, 0.6], s: Skin = { mat: 'plaster', col: white, trim: [0.76, 0.71, 0.62], trimMat: 'stone', frame: [0.2, 0.12, 0.07], far: true }, st: Skin = { ...s, mat: 'stone', col: [0.86, 0.82, 0.74] };
  // Sea wall round the islet, open at the landing stage, with boulders at its foot
  const isle = grow(chamfer(17, 18, 10), -1.1), wall: XZ[] = [[0, -4], [0, 0.45], [0.09, 0.5], [0.09, 0.68], [-0.5, 0.68], [-0.5, -0.5]]; k.ring(isle, wall, 'stone', stone, { skip: [0] });
  const E = k.edges(isle); for (const [a, c] of [[0, E[0]!.len / 2 - 2.6], [E[0]!.len / 2 + 2.6, E[0]!.len]] as const) { const q = E[0]!.sf; q.box(k.S('stone'), a, -4, -0.5, c, 0.68, 0.045, stone, a ? 'fbtl' : 'fbtr'); k.solid((a + c) / 2, -1, 0.75, -0.25, (c - a) / 2, 0.28, 0, 'fence', q); } E.forEach(({ sf, len }, i) => { if (i) k.solid(len / 2, -1, 0.75, -0.25, len / 2, 0.28, 0, 'fence', sf); });
  k.rocks(64, (i) => { const { sf, len } = E[i % 8]!, x = k.r.range(0, len), z = k.r.range(0.4, 3.4); const p = sf.at([(i % 8 === 0 && Math.abs(x - len / 2) < 4) ? 0.5 : x, 0, z]); const c = Math.cos(f.yaw), q = Math.sin(f.yaw), dx = p[0] - f.ox, dz = p[2] - f.oz; return [dx * c - dz * q, -f.oy + 0.5 - z * 0.42, dx * q + dz * c]; }, 0.7, 1.5);
  // Low building with battlements
  const low = chamfer(7.9, 6.6, 1.7); k.block(low, { floors: [{ h: 5.2, o: [{ y: 1.1, w: 1.15, h: 1.7, arch: 'round', d: 0.4, trim: 0.18, bars: [1, 1], lit: 2, panes: [3, 11] }, { y: 0.02, w: 1.7, h: 2.3, arch: 'round', d: 0.45, fill: 'door', trim: 0.26, key: true }] }], bay: 2.5, skin: s, plinth: 0.18, roof: false, keep: (e, i, n, _f, o) => (o?.fill === 'door') === (e === 0 && i === (n - 1) / 2) });
  k.ring(low, [[0, 5.0], [0.22, 5.2], [0.22, 5.5], [0.1, 5.5], [0.1, 6.0], [-0.4, 6.0], [-0.4, 5.2]], 'stone', st.col); k.cap(grow(low, -0.4), 5.25, 'marbleB', stone);
  for (const { sf, len } of k.edges(grow(low, 0.1))) { const n = Math.max(2, Math.round(len / 1.25)); for (let i = 0; i < n; i++) { const x = ((i + 0.5) * len) / n; sf.box(k.S('stone'), x - 0.34, 6, -0.5, x + 0.34, 6.62, 0, st.col, 'fblr'); sf.face(k.S('stone'), [[x - 0.34, 6.62, 0], [x + 0.34, 6.62, 0], [x + 0.34, 6.8, -0.25], [x - 0.34, 6.8, -0.25]], stone); sf.face(k.S('stone'), [[x + 0.34, 6.62, -0.5], [x - 0.34, 6.62, -0.5], [x - 0.34, 6.8, -0.25], [x + 0.34, 6.8, -0.25]], stone); for (const q of [-0.34, 0.34]) sf.face(k.S('stone'), q > 0 ? [[x + q, 6.62, 0], [x + q, 6.62, -0.5], [x + q, 6.8, -0.25]] : [[x + q, 6.62, -0.5], [x + q, 6.62, 0], [x + q, 6.8, -0.25]], stone); } }
  // Tower: square shaft, gallery, glazed lantern, bell-shaped lead roof
  const T = f.sub(0, 0, -1.1), sh = chamfer(3.15, 3.15, 0.55), o8 = (r: number): XZ[] => ngon(r, 8);
  k.block(sh, { f: T, y: 5.2, floors: [{ h: 4.4, ledge: 0.14, o: { y: 1.2, w: 0.95, h: 1.7, arch: 'round', d: 0.4, trim: 0.18, lit: 2, panes: [3] } }, { h: 4.7, o: { y: 1.3, w: 0.95, h: 1.8, arch: 'round', d: 0.4, trim: 0.18, lit: 2, panes: [3] } }], bay: 2.4, skin: st, roof: false });
  k.ring(sh, [[0, 14.0], [0.12, 14.1], [0.18, 14.45], [0.7, 14.75], [1.0, 14.85], [1.0, 15.1], [-1, 15.1]], 'stone', stone, { f: T }); const g = grow(sh, 0.88); k.rail(g.map((q) => [q[0], 15.1, q[1]]), 1.05, [0.16, 0.1, 0.06], { f: T, closed: true });
  k.block(o8(2.55), { f: T, y: 15.1, floors: [{ h: 3.4, o: { y: 0.5, w: 1.15, h: 1.75, arch: 'round', d: 0.22, trim: 0.12, bars: [1, 2], lit: 2, panes: [3] } }], bay: 2, skin: s, cor: [0.5, 0.45], roof: false }); for (const q of o8(2.55)) k.column(q[0], 15.1, q[1], 3.35, 0.13, s.trim, { f: T, seg: 7 });
  k.turn(k.S('lead'), 0, 18.8, 0, [[3.05, 0.08], [2.75, 0.35], [2.5, 0.9], [2.05, 1.55], [1.25, 2.15], [0.62, 2.6], [0.42, 3.1], [0.36, 3.5]], 24, LEAD, { f: T, seam: 0.09 }); k.turn(k.S('lead'), 0, 22.2, 0, [[0.5, 0], [0.5, 0.1], [0.3, 0.45], [0.05, 0.75]], 12, LEAD, { f: T }); k.finial(0, 22.8, 0, 1.5, true, T);
  k.board(E[0]!.sf.sub(E[0]!.len / 2, 0, 0).sub(0, 0, 6.65 - isle[0]![1]), 'KIZ KULESİ', 0, 3.75, 2.4);
  // Landing stage to the east
  const z0 = isle[0]![1] - 0.6, z1 = k.shore(0, 10) + 8, wd: RGB = [0.62, 0.5, 0.38], q = f.sub(0, -0.1, 0); q.box(k.S('wood'), -2.5, -0.3, z0, 2.5, 0, z1, wd, 'fblrtd'); for (const x of [-2.55, 2.55]) for (let z = z0 + 1.6; z <= z1; z += 2.2) { k.turn(k.S('wood'), x, 0, z, [[0.17, -6.2], [0.17, 0.75], [0.12, 0.85], [0, 0.88]], 8, mul(wd, 0.6)); } for (let z = z0; z < z1; z += 0.32) q.box(k.D('frame'), -2.5, 0.001, z, 2.5, 0.004, z + 0.03, [0.09, 0.07, 0.05], 't');
  k.solid(0, -0.5, -0.1, (z0 + z1) / 2, 2.5, (z1 - z0) / 2, 0, 'platform'); k.prop('rowboat', 4.2, z1 - 3, 0.1, { y: -f.oy }); k.prop('lamp_promenade', -4.4, 12, 0, { box: [0.1, 2, 0.1] }); k.prop('lamp_promenade', 4.4, 12, 0, { box: [0.1, 2, 0.1] }); for (const x of [-8, 8]) k.prop('bench', x, 13, 0, { box: [0.9, 0.4, 0.4] });
  k.flag(-10.5, 6.5, 9); k.solid(0, -0.5, 6.4, 0, 7.9, 4.9); k.solid(0, -0.5, 6.4, 0, 6.2, 6.6); k.solid(0, 6, 20, -1.1, 3.2, 3.2); k.poi(l.id, l.name, 11);
};

export const clocktower: Generator = (l, b, det, out) => {
  const k = new Kit(l, b, det, out, (_lo, hi) => hi + 0.55), c: RGB = [0.9, 0.86, 0.77], s: Skin = { mat: 'stone', col: c, trim: [0.95, 0.92, 0.85], frame: [0.12, 0.08, 0.05], far: true };
  for (let i = 0; i < 3; i++) { const p = rect(-3.4 - i * 0.4, -3.4 - i * 0.4, 3.4 + i * 0.4, 3.4 + i * 0.4), y = -i * 0.18; k.ring(p, [[0, i < 2 ? y - 0.19 : k.low - 0.6], [0, y], [-0.5, y]], 'marbleB', mul(c, 0.92 - 0.04 * i)); k.solid(0, y - 0.7, y, 0, 3.4 + i * 0.4, 3.4 + i * 0.4, 0, 'platform'); } k.cap(rect(-3, -3, 3, 3), 0, 'marbleB', mul(c, 0.9));
  const corner = (r: number, y: number, h: number, R: number): void => { for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) for (const [dx, dz] of [[0, -0.95], [-0.95, 0]] as const) k.column((R + dx * R * 0.42) * x, y, (R + dz * R * 0.42) * z, h, r, s.trim, { seg: 10 }); }, urns = (R: number, y: number, h: number): void => { for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) k.turn(k.S('marbleB'), R * x, y, R * z, [[0.24 * h, 0], [0.24 * h, 0.14 * h], [0.1 * h, 0.24 * h], [0.3 * h, 0.6 * h], [0.34 * h, 0.78 * h], [0.2 * h, 0.86 * h], [0.1 * h, h], [0, 1.15 * h]], 9, s.trim); };
  // Four tiers, each narrower than the last
  const t1 = chamfer(2.35, 2.35, 0.7), T1 = chamfer(3, 3, 0.5); k.ring(T1, [[0, 0], [0, 0.9], [0.1, 1.0], [0.1, 1.15], [-0.7, 1.15]], 'marbleB', s.trim); k.block(t1, { y: 1.15, floors: [{ h: 6.1, o: { y: 0.5, w: 1.25, h: 3.1, arch: 'round', d: 0.4, trim: 0.24, key: true, bars: [1, 3], panes: [3], lit: 2 } }], bay: 3, skin: s, roof: false }); corner(0.23, 1.15, 5.7, 2.55); k.ring(T1, [[-0.7, 6.85], ...cornice(6.85, 0.45, 1)], 'marbleB', s.trim); k.cap(T1, 7.9, 'marbleB', s.trim); urns(2.5, 7.9, 1.1);
  const t2 = chamfer(1.85, 1.85, 0.55), T2 = chamfer(2.4, 2.4, 0.45); k.block(t2, { y: 7.9, floors: [{ h: 4.7, o: { y: 0.9, w: 1.05, h: 2.1, arch: 'round', d: 0.32, trim: 0.2, key: true, bars: [1, 2], panes: [3], lit: 2 } }], bay: 2.6, skin: s, roof: false }); corner(0.17, 8.1, 4.3, 2.0); k.ring(T2, [[-0.55, 12.35], ...cornice(12.35, 0.4, 0.85)], 'marbleB', s.trim); k.cap(T2, 13.24, 'marbleB', s.trim); urns(1.95, 13.24, 0.9);
  const t3 = chamfer(1.62, 1.62, 0.45); k.block(t3, { y: 13.2, floors: [{ h: 4.5 }], bay: 9, skin: s, cor: [0.5, 0.8], roof: false }); k.cap(t3, 18.3, 'marbleB', s.trim);
  for (const [i, { sf, len }] of k.edges(t3).entries()) if (i % 2 === 0) { const m = len / 2; k.clock(sf, m, 15.7, 0.86, 0.05); sf.box(k.S('marbleB'), m - 0.8, 13.5, 0, m + 0.8, 14.3, 0.08, s.trim, 'flrtd'); k.lunette(sf, m, 18.3, 1.7, 0.75, 0.5, s); for (const x of [0.16, len - 0.16]) k.pilaster(sf, x, 13.3, 17.6, 0.26, 0.1, s.trim); for (const e of [-1, 1]) k.tube(k.D('gold'), sf, [[m + e * 0.95, 16.3, 0.1], [m + e * 1.05, 15.6, 0.13], [m + e * 0.7, 14.7, 0.12], [m + e * 0.1, 14.55, 0.1]], (t) => 0.045 + 0.035 * Math.sin(t * 9), 5, GOLD); }
  const t4 = chamfer(1.12, 1.12, 0.32), lant: Skin = { ...s }; for (const { sf, len } of k.edges(t4)) { if (len > 1) k.arcade(sf, 0, len, 18.3, 21.6, 1, { y: 18.75, w: 0.85, h: 1.4, arch: 'round', trim: 0.12 }, lant, 0.22); else k.wall(sf, 0, len, 18.3, 21.6, 1, [], s); } k.turn(k.S('lampPanel'), 0, 20.6, 0, [[0.02, -0.3], [0.2, -0.1], [0.14, 0.2], [0, 0.26]], 8, [1, 0.9, 0.7], { ext: 2 }); k.ring(t4, cornice(21.5, 0.35, 0.6), 'marbleB', s.trim); k.cap(t4, 21.5, 'marbleB', s.trim, { down: true });
  k.turn(k.S('lead'), 0, 22.1, 0, [[1.4, 0], [1.3, 0.35], [1.05, 0.95], [0.6, 1.45], [0.5, 1.7], [0.62, 1.95], [0.3, 2.5], [0.12, 2.9]], 16, LEAD, { seam: 0.08 }); k.finial(0, 24.8, 0, 2.3);
  for (const { sf, len } of k.edges(rect(-3.4, -3.4, 3.4, 3.4))) for (const x of [0.4, len - 0.4]) k.turn(k.D('marbleB'), x, 0, -0.3, [[0.2, 0], [0.2, 0.5], [0.13, 0.6], [0.16, 0.85], [0, 0.95]], 8, s.trim, { f: sf });
  k.solid(0, 0, 8, 0, 3.05, 3.05); k.solid(0, 8, 26, 0, 2, 2); k.poi();
};

export const lighthouse: Generator = (l, b, det, out) => {
  const k = new Kit(l, b, det, out, (_lo, hi) => hi + 0.5), f = k.f, w: RGB = [0.92, 0.91, 0.87], red: RGB = [0.55, 0.04, 0.03], s: Skin = { mat: 'plaster', col: w, trim: [0.7, 0.68, 0.64], trimMat: 'concreteB', frame: [0.1, 0.16, 0.24], far: true };
  k.ring(ngon(2.7, 8), [[0.15, k.low - 0.8], [0.15, -0.12], [0, 0], [-1.2, 0]], 'concreteB', [0.68, 0.66, 0.62]);
  const R = (y: number): number => 1.75 - 0.075 * y; for (let i = 0; i < 8; i++) { const q = ngon(1, 8), a = q[i]!, c = q[(i + 1) % 8]!, face = (y0: number, y1: number, col: RGB): void => f.face(k.S('plaster'), [[a[0] * R(y0), y0, a[1] * R(y0)], [c[0] * R(y0), y0, c[1] * R(y0)], [c[0] * R(y1), y1, c[1] * R(y1)], [a[0] * R(y1), y1, a[1] * R(y1)]], col); face(0, 3.4, w); face(3.4, 5.6, red); face(5.6, 8.2, w); }
  const d = f.sub(0, 0, 1.75 * Math.cos(Math.PI / 8) - 0.02); d.box(k.S('concreteB'), -0.62, 0, -0.4, 0.62, 2.25, 0.16, s.trim, 'flrt'); k.leaves(d, 0, 0.05, 0.9, 1.95, 0.17, [0.1, 0.18, 0.28]); d.box(k.S('concreteB'), -0.8, 2.25, -0.4, 0.8, 2.4, 0.5, s.trim, 'flrtd');
  for (const [y, a] of [[4.3, Math.PI], [6.6, 0], [6.6, Math.PI]] as const) { const q = f.sub(Math.sin(a) * R(y) * 0.924, y, Math.cos(a) * R(y) * 0.924, a); q.box(k.S('concreteB'), -0.34, -0.5, -0.3, 0.34, 0.5, 0.05, s.trim, 'flrtd'); q.quad(k.S('glassWin'), [-0.24, -0.4, 0.055], [0.24, -0.4, 0.055], [0.24, 0.4, 0.055], [-0.24, 0.4, 0.055], windowUV(3), GLASS, 2); }
  k.turn(k.S('concreteB'), 0, 0, 0, [[1.1, 8.0], [1.2, 8.15], [1.85, 8.4], [1.85, 8.6], [0.6, 8.6]], 24, s.trim); k.rail(Array.from({ length: 12 }, (_, i) => [Math.sin((i / 12) * TAU) * 1.75, 8.6, Math.cos((i / 12) * TAU) * 1.75] as P3), 1, red, { closed: true });
  k.turn(k.S('frame'), 0, 0, 0, [[0.95, 8.6], [0.95, 9.2], [0.85, 9.2]], 12, red); k.turn(k.S('glassWin'), 0, 9.2, 0, [[0.86, 0], [0.86, 1.25]], 12, [0.9, 0.95, 1], { ext: 2 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; k.rod(k.S('frame'), f, [Math.sin(a) * 0.88, 9.2, Math.cos(a) * 0.88], [Math.sin(a) * 0.88, 10.45, Math.cos(a) * 0.88], 0.035, red, 5); } k.turn(k.S('lampPanel'), 0, 9.5, 0, [[0.1, 0], [0.32, 0.12], [0.32, 0.55], [0.1, 0.66]], 10, [1, 0.95, 0.8], { ext: 2 });
  k.turn(k.S('frame'), 0, 10.45, 0, [[0.86, 0], [1.12, 0], [1.12, 0.08], [0.8, 0.42], [0.2, 0.75], [0.14, 0.95], [0.22, 1.05], [0.14, 1.2], [0, 1.25]], 16, red); k.rod(k.S('iron'), f, [0, 11.6, 0], [0, 12.9, 0], 0.02, IRON, 5);
  for (let i = 0; i < 24; i++) f.sub(0, 0, 0, Math.PI / 2).box(k.D('iron'), -0.22, 0.3 + i * 0.34, R(0.3 + i * 0.34) * 0.93, 0.22, 0.33 + i * 0.34, R(0.3 + i * 0.34) * 0.93 + 0.16, IRON, 'flrtd');
  k.steps(-1, 1, 2.6, 0, k.g(0, 4), [0.7, 0.68, 0.64], { mat: 'concreteB' }); k.round(0, 0, 2.7, k.low - 0.5, 0, 'platform'); k.round(0, 0, 1.8, 0, 10); k.poi();
};
