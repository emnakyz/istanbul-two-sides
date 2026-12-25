/** The quay mosque of Ortaköy, the classical mosque and the fountain house of Üsküdar. */
import type { RGB } from '../meshBuilder';
import { band, chamfer, cornice, grow, Kit, LEAD, mul, ngon, rect, TAU, type Open, type Skin, type XZ } from './kit';
import type { Generator } from './index';

export const mosqueSmall: Generator = (l, b, det, out) => {
  const k = new Kit(l, b, det, out, (_lo, hi) => hi + 0.42), f = k.f, c: RGB = [0.88, 0.83, 0.73], s: Skin = { mat: 'marbleB', col: c, trim: [0.95, 0.92, 0.85], frame: [0.32, 0.22, 0.14], far: true };
  k.swap.marbleB = k.swap.stone = 'plaster';
  // Prayer hall: a cube, three tall bays in two tiers on every side
  const H = rect(-6.6, -1.6, 6.6, 11.6), tall = (y: number, h: number): Open => ({ y, w: 1.7, h, arch: 'round', d: 0.5, trim: 0.24, key: true, bars: [1, 3], panes: [3, 11], lit: 2 });
  k.block(H, { floors: [{ h: 6.3, o: tall(0.75, 3.7), order: 'half', r: 0.24, ledge: 0.3 }, { h: 6, o: tall(0.8, 3.1), order: 'half', r: 0.22 }], bay: 3.5, margin: 1.25, skin: s, plinth: 0.35, cor: [0.75, 1], roof: false, keep: (e, _i, _n, fl) => e !== 2 || fl === 1 });
  k.cap(H, 13.2, 'lead', LEAD);
  for (const [i, { sf, len }] of k.edges(H).entries()) { k.lunette(sf, len / 2, 13.25, 9, 2.5, 1.6, s); if (i !== 2) for (const x of [-2.2, 0, 2.2]) { k.disc(sf, len / 2 + x, 14.35, 0.42, 0.04, 'marbleB', s.trim, 0, 16); k.disc(sf, len / 2 + x, 14.35, 0.27, 0.07, 'iron', [0.06, 0.09, 0.12], 0, 16); } }
  // Corner piers with bulbous turrets
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const p = chamfer(1.15, 1.15, 0.25).map(([a, d]) => [a + x * 6.35, d + 5 + z * 6.35] as XZ);
    k.ring(p, [[0.2, k.low - 0.6], [0.2, 0.7], [0, 0.85], [0, 12.2]], 'marbleB', (q) => mul(c, 0.82 + 0.18 * Math.min(1, q[1] / 3))); k.ring(p, band(6.16, 0.22, 0.3), 'marbleB', s.trim); k.ring(p, cornice(12.2, 0.7, 1.02), 'marbleB', s.trim); k.cap(p, 13.2, 'marbleB', s.trim);
    const o: XZ[] = ngon(0.95, 8).map(([a, d]) => [a + x * 6.35, d + 5 + z * 6.35]); k.block(o, { y: 13.2, floors: [{ h: 1.9, o: { y: 0.35, w: 0.42, h: 0.85, arch: 'round', d: 0.12, trim: 0.07 } }], bay: 0.8, skin: s, cor: [0.25, 0.3], roof: false }); k.turn(k.S('lead'), x * 6.35, 15.4, 5 + z * 6.35, [[1.15, 0], [1.02, 0.35], [1.06, 0.7], [0.75, 1.25], [0.25, 1.65], [0.08, 2.05]], 10, LEAD, { seam: 0.08 }); k.finial(x * 6.35, 17.4, 5 + z * 6.35, 1);
  }
  // Drum with windows and the single dome
  const D = f.sub(0, 0, 5); k.turn(k.S('marbleB'), 0, 13.2, 0, [[6.5, 0], [6.5, 0.5], [6.15, 0.62]], 32, s.trim, { f: D }); k.drum(D, () => 6.1, 13.8, 16.3, 16, [{ y: 14.3, w: 0.95, h: 1.05, arch: 'round', d: 0.3, trim: 0.13, bars: [1, 1], lit: 2, panes: [3] }], s, 32); for (let i = 0; i < 16; i++) { const a = ((i + 0.5) / 16) * TAU; D.sub(Math.sin(a) * 6.1, 0, Math.cos(a) * 6.1, a).box(k.S('marbleB'), -0.2, 13.8, -0.1, 0.2, 16.3, 0.22, s.trim, 'flr'); }
  k.turn(k.S('marbleB'), 0, 0, 0, cornice(16.2, 0.55, 0.55).map(([r, y]) => [6.1 + r, y] as XZ), 32, s.trim, { f: D }); k.dome(0, 16.75, 0, 6.05, 0.92, 32, LEAD, D); k.finial(0, 22.5, 0, 2.6, true, D);
  // Two slender minarets where the hall meets the sultan's pavilion
  for (const x of [-1, 1]) k.minaret(x * 7.75, -2.9, 0, 32, 0.72, [0.93, 0.89, 0.81], { foot: 10.4 });
  // Pavilion on the land side: two storeys, U-shaped
  const P: XZ[] = [[-10, -1.6], [10, -1.6], [10, -12], [4.6, -12], [4.6, -9.4], [-4.6, -9.4], [-4.6, -12], [-10, -12]], w = (y: number, h: number): Open => ({ y, w: 1.1, h, d: 0.28, trim: 0.18, bars: [1, 2], hood: 'flat', panes: [0, 1, 5, 13] });
  k.block(P, { floors: [{ h: 4.1, o: [w(0.75, 2.1), { y: 0.02, w: 1.9, h: 2.4, arch: 'round', fill: 'door', d: 0.4, trim: 0.28, key: true }], order: 'pil', r: 0.2 }, { h: 4, o: w(0.7, 2.1), order: 'pil', r: 0.18 }], bay: 2.7, margin: 0.4, skin: s, plinth: 0.3, cor: [0.55, 0.7], roof: false, keep: (e, i, n, fl, o) => { if (e === 0) return i === 0 || i === n - 1; const door = e === 4 && i === (n - 1) / 2 && fl === 0; return !o || (o.fill === 'door') === door; } });
  k.hip(-10.4, -12.4, -4.2, -1.2, 8.7, 1.3, 'lead', LEAD); k.hip(4.2, -12.4, 10.4, -1.2, 8.7, 1.3, 'lead', LEAD); k.hip(-10.4, -9.8, 10.4, -1.2, 8.7, 1.25, 'lead', mul(LEAD, 0.96));
  // Entrance canopy towards the square
  k.steps(-2.4, 2.4, 12, 0, k.g(0, -14), mul(s.trim, 0.9), { f: f.sub(0, 0, 0, Math.PI) }); f.box(k.S('marbleB'), -2.4, k.low - 0.6, -12, 2.4, 0, -9.4, mul(s.trim, 0.9), 'blrt'); k.solid(0, -0.7, 0, -10.7, 2.4, 1.3, 0, 'platform');
  for (const x of [-1.9, 1.9]) k.column(x, 0, -11.5, 3.3, 0.2, s.trim); f.box(k.S('marbleB'), -2.4, 3.3, -11.95, 2.4, 3.75, -9.4, s.trim, 'blrd'); k.ring(rect(-2.4, -11.95, 2.4, -9.4), [[0, 3.75], [0.3, 3.85], [0.3, 4], [-1.1, 4.5]], 'marbleB', s.trim); k.board(f.sub(0, 0, -12, Math.PI), 'ORTAKÖY CAMİİ', 0, 3.33, 2.3);
  k.solid(0, 0, 14, 5, 7.5, 7.5); k.solid(0, 0, 9, -5.5, 10, 3.9); for (const x of [-7.3, 7.3]) k.solid(x, 0, 9, -10.7, 2.7, 1.3); k.solid(0, 14, 22, 5, 5, 5); k.poi();
};

export const mosque: Generator = (l, b, det, out) => {
  const k = new Kit(l, b, det, out, (_lo, hi) => hi + 0.8), f = k.f, c: RGB = [0.86, 0.81, 0.72], s: Skin = { mat: 'stone', col: c, trim: [0.93, 0.9, 0.83], frame: [0.2, 0.13, 0.08], far: true }, H1 = 10.2, cz = -6, C = f.sub(0, 0, cz);
  // Raised terrace with railing and a broad flight of steps
  const T = rect(-15, -18, 15, 18), paved = mul(c, 0.86); k.ring(T, [[0.3, k.low - 0.9], [0.3, -0.4], [0.42, -0.34], [0.42, -0.06], [0, 0]], 'stone', mul(c, 0.78)); k.cap(T, 0, 'marbleB', paved); k.solid(0, k.low - 0.5, 0, 0, 15.2, 18.2, 0, 'platform');
  k.rail([[-3.9, 0, 17.8], [-14.8, 0, 17.8], [-14.8, 0, -17.8], [14.8, 0, -17.8], [14.8, 0, 17.8], [3.9, 0, 17.8]], 1, [0.06, 0.08, 0.07], { gap: 0.24, solid: true }); k.steps(-3.6, 3.6, 18, 0, k.g(0, 21), mul(s.trim, 0.88));
  // Prayer hall with three tiers of windows and buttresses
  const H = rect(-9.5, cz - 9.5, 9.5, cz + 9.5), pt = (y: number, w: number, h: number): Open => ({ y, w, h, arch: 'pointed', d: 0.4, trim: 0.16, bars: [1, 2], panes: [3, 11], lit: 2 });
  k.block(H, { floors: [{ h: H1, o: [{ y: 0.8, w: 1.2, h: 2.1, d: 0.45, trim: 0.22, hood: 'flat', bars: [3, 4], panes: [3, 11], lit: 2 }, { y: 0.02, w: 2, h: 2.6, arch: 'pointed', fill: 'door', d: 0.8, trim: 0.55, key: true }, pt(4.4, 1.1, 1.5), pt(7.3, 0.95, 1.1)] }], bay: 3.6, margin: 0.8, skin: s, plinth: 0.3, cor: [0.55, 0.7], roof: false, keep: (e, i, _n, _f, o) => { const mid = e === 0 && i === 2; return o?.fill === 'door' ? mid : !(mid && o!.y < 7) && !(e === 0 && o!.y > 4 && o!.y < 7); } }); k.cap(H, H1 + 0.6, 'lead', LEAD);
  for (const { sf, len } of k.edges(H).slice(1)) for (const x of [len * 0.225, len * 0.775]) { const o = k.S('stone'); sf.box(o, x - 0.65, k.low, 0, x + 0.65, 8.4, 0.85, c, 'flr'); sf.face(k.S('lead'), [[x - 0.75, 8.35, 0.95], [x + 0.75, 8.35, 0.95], [x + 0.75, 9.2, 0], [x - 0.75, 9.2, 0]], LEAD); for (const q of [-1, 1]) sf.face(o, q > 0 ? [[x + 0.65, 8.4, 0.85], [x + 0.65, 8.4, 0], [x + 0.65, 9.12, 0]] : [[x - 0.65, 8.4, 0], [x - 0.65, 8.4, 0.85], [x - 0.65, 9.12, 0]], c); }
  // Stepped upper body, half domes, weight towers, corner domes
  k.block(chamfer(7.6, 7.6, 2.5), { f: C, y: H1 + 0.5, floors: [{ h: 4, o: pt(1.1, 1, 1.1) }], bay: 3.2, skin: s, cor: [0.45, 0.55], roof: false }); k.cap(chamfer(7.6, 7.6, 2.5), H1 + 4.95, 'lead', LEAD, { f: C });
  for (const a of [Math.PI / 2, Math.PI, -Math.PI / 2]) { const q = f.sub(Math.sin(a) * 6.6, H1 + 0.5, cz + Math.cos(a) * 6.6, a); k.turn(k.S('stone'), 0, 0, 0, [[5.15, 0], [5.15, 0.9], [5.4, 1], [5.4, 1.2]], 20, s.trim, { f: q }); k.dome(0, 1.15, 0, 5.2, 0.6, 20, LEAD, q); for (const t of [-0.35, 0, 0.35]) { const w = q.sub(Math.sin(t) * 5.13, 0, Math.cos(t) * 5.13, t); k.disc(w, 0, 0.5, 0.33, 0.05, 'glassWin', [0.6, 0.65, 0.7], 2, 12); } }
  for (const x of [-1, 1]) for (const z of [-1, 1]) { const o: XZ[] = ngon(1.1, 8).map(([a, d]) => [a + x * 6.3, d + z * 6.3]); k.ring(o, [[0, H1 + 0.5], [0, 15.6], ...cornice(15.6, 0.25, 0.4)], 'stone', s.trim, { f: C }); k.dome(x * 6.3, 16, z * 6.3, 1.15, 1, 8, LEAD, C); k.finial(x * 6.3, 17.2, z * 6.3, 0.9, false, C); k.turn(k.S('stone'), x * 8, H1 + 0.55, z * 8, [[1.25, 0], [1.25, 0.8], [1.4, 0.9]], 8, s.trim, { f: C }); k.dome(x * 8, H1 + 1.4, z * 8, 1.3, 0.85, 8, LEAD, C); }
  // Drum and main dome
  k.drum(C, () => 7, 14.9, 17.3, 20, [{ y: 15.4, w: 0.9, h: 0.9, arch: 'round', d: 0.3, trim: 0.12, bars: [1, 1], lit: 2, panes: [3] }], s, 40); for (let i = 0; i < 20; i++) { const a = ((i + 0.5) / 20) * TAU; C.sub(Math.sin(a) * 7, 0, Math.cos(a) * 7, a).box(k.S('stone'), -0.22, 14.9, -0.1, 0.22, 17, 0.4, s.trim, 'flrt'); }
  k.turn(k.S('marbleB'), 0, 0, 0, cornice(17.2, 0.4, 0.45).map(([r, y]) => [7 + r, y] as XZ), 32, s.trim, { f: C }); k.dome(0, 17.6, 0, 6.95, 0.88, 32, LEAD, C); k.finial(0, 23.9, 0, 2.8, true, C);
  // Porch: five domed bays towards the square
  const z1 = 9.4, y0 = 3.6, arch: Open = { y: y0, w: 3, h: 0.2, arch: 'pointed', trim: 0.2, sill: false }, por = rect(-9.5, 3.5, 9.5, z1), E = k.edges(por); k.arcade(E[0]!.sf, 0, 19, y0, 6.3, 5, arch, s, 0.5); for (const i of [1, 3]) k.arcade(E[i]!.sf, 0, 5.9, y0, 6.3, 1, { ...arch, w: 4 }, { ...s }, 0.5);
  for (let i = 0; i <= 5; i++) { k.column(-9.25 + i * 3.7, 0, z1 - 0.25, y0, 0.27, s.trim, { seg: 8 }); k.solid(-9.25 + i * 3.7, 0, 5, z1 - 0.25, 0.32, 0.32); } k.ring(por, [[0, 6.2], [0.3, 6.35], [0.45, 6.6], [0.45, 6.75], [0, 6.85]], 'marbleB', s.trim, { skip: [2] }); k.cap(por, 6.82, 'lead', LEAD); k.cap(por, 6.2, 'plaster', [0.8, 0.77, 0.7], { down: true }); for (let i = 0; i < 5; i++) { k.turn(k.S('stone'), -7.6 + i * 3.8, 6.8, 6.4, [[1.72, 0], [1.72, 0.35], [1.85, 0.42]], 12, s.trim); k.dome(-7.6 + i * 3.8, 7.2, 6.4, 1.75, 0.8, 12); }
  k.board(E[0]!.sf, 'MEYDAN CAMİİ', 9.5, 5.68, 2.9, 0.02); for (let i = 0; i < 5; i++) { k.rod(k.D('iron'), f, [-7.6 + i * 3.8, 6.2, 6.4], [-7.6 + i * 3.8, 4.4, 6.4], 0.015, [0.1, 0.08, 0.05], 4); k.turn(k.D('lampPanel'), -7.6 + i * 3.8, 4.1, 6.4, [[0.06, 0], [0.2, 0.12], [0.16, 0.3], [0.03, 0.36]], 8, [1, 0.88, 0.66], { ext: 2 }); }
  for (const x of [-1, 1]) { k.minaret(x * 11, 2, 0, 38, 1.05, [0.9, 0.86, 0.78], { foot: 9, balconies: 2 }); k.prop('bench', x * 11.6, 14.5, x > 0 ? -1.57 : 1.57, { y: 0, box: [0.9, 0.4, 0.4] }); k.prop('tree_cypress', x * 13.4, -13, 0, { y: 0, box: [0.2, 1.5, 0.2] }); }
  k.solid(0, 0, 11, cz, 9.5, 9.5); k.solid(0, 10, 16, cz, 7.6, 7.6); k.poi();
};

export const fountain: Generator = (l, b, det, out) => {
  const k = new Kit(l, b, det, out, (_lo, hi) => hi + 0.36), m: RGB = [0.86, 0.82, 0.74], s: Skin = { mat: 'marbleB', col: m, trim: [0.94, 0.91, 0.84], frame: [0.2, 0.14, 0.08], far: true }, tile: RGB = [0.12, 0.34, 0.5], wood: RGB = [0.36, 0.2, 0.11];
  for (let i = 0; i < 2; i++) { const p = chamfer(3.5 + i * 0.42, 3.5 + i * 0.42, 1.1), y = -0.18 * i; k.ring(p, [[0, i ? k.low - 0.6 : y - 0.2], [0, y], [-0.5, y]], 'marbleB', mul(m, 0.86)); k.solid(0, y - 0.5, y, 0, 3.4 + i * 0.42, 3.4 + i * 0.42, 0, 'platform'); } k.cap(chamfer(3.1, 3.1, 1), 0, 'marbleB', mul(m, 0.88));
  const core = chamfer(2.7, 2.7, 0.95); k.ring(core, [[0.18, 0], [0.18, 0.5], [0, 0.62]], 'marbleB', s.trim);
  for (const [i, { sf, len }] of k.edges(core).entries()) {
    const c = len / 2, main = i % 2 === 0; if (main) { // deep niche with carved panel, tap and trough; small niches beside it
      k.wall(sf, 0.75, len - 0.75, 0, 4.3, 1, [{ y: 0.02, w: 1.5, h: 2.2, arch: 'pointed', d: 0.5, fill: 'open', trim: 0.2 }], s); for (const [a, e] of [[0, 0.75], [len - 0.75, len]] as const) k.wall(sf, a, e, 0, 4.3, 1, [{ y: 0.95, w: 0.42, h: 0.9, arch: 'pointed', d: 0.2, fill: 'open', trim: 0.08 }], s); for (const x of [0.375, len - 0.375]) sf.panel(k.S('marbleB'), x - 0.3, 0.9, x + 0.3, 2.4, mul(m, 0.7), -0.2);
      sf.panel(k.S('marbleB'), c - 0.8, 0, c + 0.8, 3.3, mul(m, 0.92), -0.5); sf.panel(k.S('tiles'), c - 0.55, 1.75, c + 0.55, 2.5, tile, -0.47); sf.box(k.D('gold'), c - 0.6, 2.5, -0.5, c + 0.6, 2.56, -0.44, [0.9, 0.68, 0.25], 'flrtd'); sf.box(k.D('marbleB'), c - 0.6, 0.95, -0.5, c + 0.6, 1.65, -0.43, s.trim, 'flrtd'); k.disc(sf, c, 1.3, 0.24, -0.42, 'marbleB', mul(m, 0.85), 0, 16); k.rod(k.D('gold'), sf, [c, 1.22, -0.43], [c, 1.18, -0.22], 0.03, [0.7, 0.5, 0.2], 6); k.rod(k.D('gold'), sf, [c, 1.19, -0.23], [c, 1.08, -0.21], 0.025, [0.7, 0.5, 0.2], 6);
      sf.box(k.S('marbleB'), c - 0.7, 0, -0.5, c + 0.7, 0.62, 0.32, s.trim, 'flr'); sf.panel(k.S('marbleB'), c - 0.7, 0.62, c + 0.7, 0.621, s.trim, 0.32); for (const [x0, z0, x1, z1] of [[-0.7, 0.2, 0.7, 0.32], [-0.7, -0.5, -0.58, 0.2], [0.58, -0.5, 0.7, 0.2]] as const) sf.box(k.S('marbleB'), c + x0, 0.4, z0, c + x1, 0.62, z1, s.trim, 'fblrt'); sf.box(k.S('glassWin'), c - 0.6, 0.44, -0.5, c + 0.6, 0.47, 0.22, [0.25, 0.4, 0.42], 't');
    } else { k.wall(sf, 0, len, 0, 4.3, 1, [{ y: 0.6, w: 0.62, h: 1.8, arch: 'pointed', d: 0.18, fill: 'open', trim: 0.08 }], s); sf.panel(k.S('marbleB'), c - 0.4, 0.5, c + 0.4, 2.9, mul(m, 0.75), -0.18); }
    sf.panel(k.S('tiles'), 0.1, 3.36, len - 0.1, 3.78, tile, 0.03); sf.box(k.S('gold'), 0.08, 3.8, 0, len - 0.08, 3.86, 0.06, [0.9, 0.68, 0.25], 'flrtd'); sf.box(k.S('gold'), 0.08, 3.28, 0, len - 0.08, 3.34, 0.06, [0.9, 0.68, 0.25], 'flrtd'); for (const x of [0, len]) k.turn(k.S('marbleB'), x, 0.62, 0, [[0.13, 0], [0.09, 0.12], [0.08, 2.4], [0.14, 2.55], [0.14, 2.66]], 8, s.trim, { f: sf });
  }
  // Wide wooden eaves under a tent-shaped lead roof with five domes
  k.ring(core, [[0, 4.2], [0.2, 4.35], [0.25, 4.6]], 'marbleB', s.trim); const eave = chamfer(4, 4, 1.35); k.ring(eave, [[-1.05, 4.6], [0, 4.86], [0, 5.08]], 'wood', wood); k.cap(grow(eave, -1.04), 4.6, 'wood', wood, { down: true }); k.ring(eave, [[0.06, 5.04], [0.06, 5.14], [-1.5, 5.75], [-2.2, 6.2]], 'lead', LEAD); k.cap(grow(eave, -2.19), 6.2, 'lead', LEAD);
  for (const { sf, len } of k.edges(eave)) { const n = Math.round(len / 0.34); for (let i = 0; i < n; i++) { const x = ((i + 0.5) * len) / n;  sf.face(k.D('wood'), [[x - 0.045, 4.52, -1.05], [x + 0.045, 4.52, -1.05], [x + 0.045, 4.78, -0.02], [x - 0.045, 4.78, -0.02]], mul(wood, 1.3)); } sf.box(k.D('gold'), 0, 4.93, 0, len, 4.99, 0.02, [0.9, 0.68, 0.25], 'f'); }
  k.turn(k.S('marbleB'), 0, 6, 0, [[1.35, 0], [1.35, 0.55], [1.5, 0.62]], 16, s.trim); k.dome(0, 6.6, 0, 1.4, 0.8, 20); k.finial(0, 7.7, 0, 1.1); for (const x of [-1, 1]) for (const z of [-1, 1]) { k.turn(k.S('marbleB'), x * 2.05, 5.5, z * 2.05, [[0.55, 0], [0.55, 0.4], [0.62, 0.45]], 12, s.trim); k.dome(x * 2.05, 5.95, z * 2.05, 0.58, 0.95, 12); k.finial(x * 2.05, 6.5, z * 2.05, 0.6, false); }
  k.solid(0, 0, 5, 0, 2.75, 1.8); k.solid(0, 0, 5, 0, 1.8, 2.75); k.solid(0, 0, 5, 0, 1.35, 2.45, Math.PI / 4); k.solid(0, 0, 5, 0, 2.45, 1.35, Math.PI / 4); k.poi();
};
