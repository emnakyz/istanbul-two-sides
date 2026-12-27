/** Shopping centre of Levent: two wings of shops, a glass hall with a barrel roof between them, large screens, a garden on the roof. */
import type { P3, RGB } from '../meshBuilder';
import { screenUV, SHOPS, signUV } from '../signs';
import { Kit, mul, rect, type Open, type Skin, type XZ } from './kit';
import type { Generator } from './index';

const WHITE: RGB = [0.88, 0.88, 0.86], LIME: RGB = [0.8, 0.75, 0.66], DARK: RGB = [0.08, 0.09, 0.1], STEEL: RGB = [0.64, 0.67, 0.7], GLASS: RGB = [0.62, 0.74, 0.8];
/** Half widths: whole house, glass hall. Fronts of wings and hall, back; heights of the wings and of the springing line of the roof. */
const W = 42, A = 12, F = 33, B = -45, H = 16.5, S = 15;
/** Shops that belong in a shopping centre. */
const BRANDS = SHOPS.map((q, i) => ({ q, i })).filter(({ q }) => /clothes|shoes|optics|phone|books|cafe|sweets|electronics|florist/.test(q.kind));

export const galleria: Generator = (l, b, det, out) => {
  const k = new Kit(l, b, det, out, (_lo, hi) => hi + 0.1), f = k.f, s: Skin = { mat: 'tiles', col: LIME, trim: WHITE, trimMat: 'plaster', frame: DARK, far: true }, low = k.low - 0.8;
  k.ring(rect(-W, B, W, 45), [[0, low], [0, 0], [-6, 0]], 'granite', [0.82, 0.82, 0.82]); k.cap(rect(-W + 0.5, F - 1, W - 0.5, 44.5), -0.003, 'granite', [0.9, 0.9, 0.9]); k.solid(0, low, 0, 0, W, 45, 0, 'platform');
  for (const e of [-1, 1]) {
    const p = e < 0 ? rect(-W + 1, B + 1, -A, F) : rect(A, B + 1, W - 1, F), kinds = [...new Set(BRANDS.map(({ q }) => q.kind))].slice(0, 6), shop = kinds.map((kind): Open => ({ y: 0.05, w: 4.6, h: 3.9, d: 0.4, fill: 'shop', kind, lit: 2, bars: [2, 1] }));
    k.block(p, { floors: [{ h: 5.6, o: shop, ledge: 0.5 }, { h: H - 5.6 }], bay: 5.2, margin: 0.5, skin: s, cor: [0.7, 0.9], keep: (_e, i, _n, fl, o) => fl === 0 && o !== null && o.kind === kinds[(i * 5 + (e > 0 ? 2 : 0)) % kinds.length] });
    k.edges(p).forEach(({ sf, len }, side) => {
      if (side === (e < 0 ? 1 : 3)) return; const n = Math.max(1, Math.round((len - 1) / 5.2)), w = (len - 1) / n; for (let i = 0; i < n; i++) { const { i: at } = BRANDS[(i * 3 + side * 5 + (e > 0 ? 4 : 0)) % BRANDS.length]!; sf.box(k.S('frame'), 0.5 + i * w + 0.2, 4.35, 0, 0.5 + (i + 1) * w - 0.2, 5.0, 0.14, DARK, 'flrtd'); sf.quad(k.S('sign'), [0.5 + i * w + 0.3, 4.4, 0.15], [0.5 + (i + 1) * w - 0.3, 4.4, 0.15], [0.5 + (i + 1) * w - 0.3, 4.95, 0.15], [0.5 + i * w + 0.3, 4.95, 0.15], signUV(at), [1, 1, 1], 2); }
      // Upper storeys: a ribbon of glass behind upright blades of stone
      sf.quad(k.S('curtainSheer'), [1.2, 7.4, 0.05], [len - 1.2, 7.4, 0.05], [len - 1.2, 14.4, 0.05], [1.2, 14.4, 0.05], [0, 0, Math.round(len / 1.5), 2], GLASS, 1.2); for (let x = 1.2, i = 0; x < len - 1; x += 1.05, i++) sf.box(k.S('paintB'), x - 0.11, 7, 0, x + 0.11, 14.8, 0.35 + 0.4 * (0.5 + 0.5 * Math.sin(i * 0.5 + side)), WHITE, 'flr');
    });
    // Large screen beside the entrance
    const c = f.sub(e * 26, 0, F + 0.4); c.box(k.S('frame'), -9, 6.9, 0, 9, 15.2, 0.7, DARK, 'flrtd'); c.quad(k.S('advert'), [-8.7, 7.2, 0.72], [8.7, 7.2, 0.72], [8.7, 11.6, 0.72], [-8.7, 11.6, 0.72], screenUV(e < 0 ? 0 : 1), [1, 1, 1], 2); for (const x of [-1, 1]) c.quad(k.S('advert'), [x * 4.4 - 1.65, 11.75, 0.72], [x * 4.4 + 1.65, 11.75, 0.72], [x * 4.4 + 1.65, 15.05, 0.72], [x * 4.4 - 1.65, 15.05, 0.72], screenUV(x * e > 0 ? 2 : 3), [1, 1, 1], 2);
    k.solid(e * (W + A - 1) / 2, 0, H + 0.8, (F + B + 1) / 2, (W - 1 - A) / 2, (F - B - 1) / 2);
    // Garden on the roof
    const x0 = e < 0 ? -W + 3 : A + 3, x1 = e < 0 ? -A - 3 : W - 3; for (let i = 0; i < 4; i++) { const z = B + 9 + i * 19; f.box(k.S('grass'), x0, H + 0.8, z, x1, H + 1.35, z + 11, [1, 1, 1], 'fblrt'); for (let j = 0; j < 3; j++) k.prop(j % 2 ? 'bush_2' : 'tree_small', x0 + 4 + j * 8.5, z + 5.5, i + j, { y: H + 1.3 }); }
    f.box(k.S('metalB'), e * 27 - 7, H + 0.8, B + 3, e * 27 + 7, H + 3.8, B + 8, [0.5, 0.52, 0.54], 'fblrt');
  }
  // Hall: glazed front and barrel roof on steel ribs, floor and galleries seen through the glass
  const n = 12, R = (i: number): XZ => { const t = Math.PI * (1 - i / n); return [Math.cos(t) * A, S + Math.sin(t) * 7]; }, z1 = F + 9, z0 = B + 1, m = 12;
  for (let j = 0; j < m; j++) { const a = z0 + ((z1 - z0) * j) / m, c = z0 + ((z1 - z0) * (j + 1)) / m; for (let i = 0; i < n; i++) { const p = R(i), q = R(i + 1); f.face(k.S('curtainSheer'), [[p[0], p[1], c], [q[0], q[1], c], [q[0], q[1], a], [p[0], p[1], a]], GLASS, 1.2, [[i * 2, j * 2], [i * 2 + 2, j * 2], [i * 2 + 2, j * 2 + 2], [i * 2, j * 2 + 2]]); } k.tube(k.S('steel'), f, Array.from({ length: n + 1 }, (_, i): P3 => [R(i)[0] * 1.02, R(i)[1] + 0.12, a]), () => 0.16, 5, STEEL); }
  const front = Array.from({ length: n + 1 }, (_, i): P3 => [R(i)[0], R(i)[1], z1]); f.face(k.S('curtainSheer'), [[-A, 6, z1], [A, 6, z1], ...[...front].reverse()], GLASS, 2, [[-A, 6], [A, 6], ...[...front].reverse().map((q): XZ => [q[0], q[1]])].map(([x, y]) => [x! / 1.5 + 20, (y! - 6) / 3.5])); k.tube(k.S('paintB'), f, front.map((q): P3 => [q[0] * 1.03, q[1] + 0.2, z1 + 0.1]), () => 0.42, 6, WHITE);
  for (const x of [-A, A]) { f.sub(x, 0, 0, (Math.sign(x) * Math.PI) / 2).quad(k.S('curtainSheer'), x > 0 ? [-z1, 0.1, 0] : [F, 0.1, 0], x > 0 ? [-F, 0.1, 0] : [z1, 0.1, 0], x > 0 ? [-F, S, 0] : [z1, S, 0], x > 0 ? [-z1, S, 0] : [F, S, 0], [0, 0, 6, 4], GLASS, 1.2); f.box(k.S('paintB'), x - 0.45, 0, z1 - 0.5, x + 0.45, S, z1 + 0.45, WHITE, 'fblr'); }
  // Doors, canopy with the name
  for (let i = 0; i < 4; i++) f.sub(-9 + i * 6, 0, z1).quad(k.S('shopGlass'), [-2.8, 0.05, 0], [2.8, 0.05, 0], [2.8, 5.2, 0], [-2.8, 5.2, 0], [((i * 2) % 8) / 16 + 0.002, 0.03, ((i * 2) % 8) / 16 + 0.06, 0.24], [0.9, 0.94, 0.96], 2); for (let i = 0; i <= 8; i++) f.box(k.S('steel'), -A + i * 3 - 0.07, 0, z1, -A + i * 3 + 0.07, 5.2, z1 + 0.12, STEEL, 'flr');
  f.box(k.S('paintB'), -A - 2.4, 5.2, z1 - 0.2, A + 2.4, 6.1, Math.min(z1 + 2.8, 45), WHITE, 'fblrtd'); f.box(k.S('lampPanel'), -A, 5.16, z1 + 0.4, A, 5.2, z1 + 2, [1, 0.94, 0.84], 'd', 1, 2); k.board(f, 'ERGUVAN AVM', 0, 6.3, 11, z1 + 0.6);
  k.solid(0, 0, S + 5, (z1 + z0) / 2, A, (z1 - z0) / 2); k.ring(rect(-A, z0, A, z0 + 0.2), [[0, 0], [0, S]], 'tiles', mul(LIME, 0.9)); f.box(k.S('shutter'), -8, 0, z0 - 0.06, 8, 4.4, z0, [0.6, 0.62, 0.64], 'b'); { const R0 = f.sub(0, 0, z0, Math.PI); k.board(R0, 'ERGUVAN AVM', 0, 9, 13); } k.steps(-W + 4, W - 4, 45, 0, k.g(0, 47), [0.66, 0.66, 0.65], { mat: 'granite' }); for (const x of [-30, 30]) k.flag(x, 43.4, 13, 0); k.poi(l.id, l.name, 48);
};
/** For the far city: wings, vault and screens. */
export const farGalleria = (k: Kit): void => {
  for (const e of [-1, 1]) { const p = e < 0 ? rect(-W + 1, B + 1, -A, F) : rect(A, B + 1, W - 1, F); k.ring(p, [[0, k.low - 1], [0, H + 0.8]], 'farRoof', mul(LIME, 0.75)); k.cap(p, H + 0.8, 'farRoof', [0.16, 0.2, 0.1]); }
  for (let i = 0; i < 6; i++) { const q = (j: number): XZ => { const t = Math.PI * (1 - j / 6); return [Math.cos(t) * A, S + Math.sin(t) * 7]; }, a = q(i), c = q(i + 1); k.f.face(k.S('curtainSheer'), [[a[0], a[1], F + 9], [c[0], c[1], F + 9], [c[0], c[1], B + 1], [a[0], a[1], B + 1]], GLASS, 1.2, [[i * 4, 0], [i * 4 + 4, 0], [i * 4 + 4, 24], [i * 4, 24]]); } k.ring(rect(-A, F, A, F + 9), [[0, 0], [0, S]], 'curtainSheer', GLASS, { ext: 1.2 });
};
