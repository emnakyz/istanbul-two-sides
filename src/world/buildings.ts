/** Turkish apartment generator: modular façades with recessed windows, balconies, cumba projections, shopfronts and roofs. */
import * as THREE from 'three';
import { Rng } from '../core/rng';
import { ChunkedBuilder, Frame, type RGB, type Soup } from './meshBuilder';
import type { Lot } from './lots';
import { APTS, BLADES, PERA, SHOPS, aptUV, bladeUV, darkUV, houseUV, interiorUV, peraUV, signUV, streetUV, windowUV } from './signs';

/** Shop names step through the list from lot to lot, so that neighbours never share one and a chunk looks the same whenever it is built. */
let turn = 0;
const fresh = (r: Rng, lot: number, n = SHOPS.length): number => (lot * 11 + turn++ * 4 + r.int(0, 3)) % n;

/** Shops that suit the avenue: its own ones, no garages, hardware or butchers. */
const AVENUE = [...PERA, ...SHOPS.filter((q) => !/hardware|office|clinic|butcher|cleaner|green|florist/.test(q.kind))].map((q) => ({ q, uv: PERA.includes(q) ? peraUV(PERA.indexOf(q)) : signUV(SHOPS.indexOf(q)) }));

/** Instanced extras requested by the generator. */
export interface Placement { id: string; x: number; y: number; z: number; yaw: number; scale?: number; pitch?: number; }
export interface BoxCollider { x: number; y: number; z: number; hx: number; hy: number; hz: number; yaw: number; tag?: string; }

const lin = (hex: number): RGB => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const mul = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
const WALLS: Record<string, number[]> = {
  old: [0xe3d3b0, 0xd9b89a, 0xc9c3b4, 0xd8c08a, 0xb9c4b2, 0xcfa58c, 0xd7d0c2, 0xb5b9bd, 0xe0c9a6, 0xc7b299],
  renovated: [0xe8e4da, 0xd8d3c6, 0xc4c7c8, 0xe5dcc6, 0xb8a78f, 0xd3c4b0], modern: [0xe9e8e4, 0xcfd0cf, 0xd9d4ca, 0xb7b2a8], commercial: [0xd5d2c9, 0xbfc3c4, 0xe1dccf, 0xa9a6a0], seaside: [0xf0ede4, 0xe4eaea, 0xe8d9bb], workshop: [0xb9b4a8, 0xa7aaa6],
  pera: [0xe6dcc6, 0xcfc6b4, 0xd9c49e, 0xc9b49a, 0xdfe0da, 0xc7a28a, 0xb9bdb6, 0xe2cfae, 0xa9b3b0, 0xd6b7a4, 0xece6d8, 0xb8a890],
};
/** Painted timber houses along the water below the northern bridge. */
const YALI = [0xf4f0e6, 0xf1e6cf, 0xd8bd92, 0xa06454, 0xcfdcdc, 0xe9d7c6, 0xb98474, 0xf3efe9];
const isYali = (l: Lot): boolean => l.style === 'seaside' && /^(anadoluhisari|kuzey-kopru)$/.test(l.region);
const ACCENT = [0x8c4a35, 0x5f6b66, 0x9a7a4e, 0x4d5a68, 0x7b3f3a, 0x6d6a5e, 0xa88f67];
const FRAMES = [0xf2f1ec, 0xf2f1ec, 0x4a3524, 0x2c2e31, 0xe9e6dc];

/** `arch`: rise above y1 as a share of the width. */
interface Opening { x0: number; x1: number; y0: number; y1: number; arch?: number }
/** What tells the stone fronts of the avenue apart; neighbours have consecutive numbers and so never share it. */
interface Pera { arch: number; bay: 0 | 1 | 2; crown: 0 | 1 | 2 | 3; balcony: number; order: boolean; hood: boolean; trim: RGB }
interface Ctx { L: Lot; r: Rng; base: ChunkedBuilder; mid: ChunkedBuilder; det: ChunkedBuilder; wall: string; col: RGB; acc: RGB; frame: RGB; props: Placement[]; floorH: number; groundH: number; top: number; pera?: Pera }

const PLAIN: Record<string, readonly [RGB, string]> = { old: [[0.62, 0.55, 0.45], 'facade_old_1'], renovated: [[0.7, 0.62, 0.5], 'facade_old_2'], modern: [[0.66, 0.64, 0.6], 'facade_modern_1'], commercial: [[0.55, 0.53, 0.5], 'facade_modern_2'], seaside: [[0.72, 0.66, 0.56], 'facade_old_1'], workshop: [[0.5, 0.48, 0.45], 'facade_old_2'], pera: [[0.66, 0.6, 0.5], 'facade_old_1'] };
/** One block per house: the far city, and houses that stand so far behind the limits of the playable area that nobody comes near them. */
export function plainHouse(l: Lot, S: (mat: string) => Soup): void {
  const f = new Frame(l.x, l.yMin, l.z, l.yaw), h = l.y0 - l.yMin + (l.style === 'pera' ? 1.6 + l.floors * 3.4 : l.floors * 3.05) + 0.6, r = new Rng(l.seed), t = r.range(0.85, 1.1), [c, mat] = PLAIN[l.style]!, gable = l.floors < 7 && r.chance(0.5), roof = S('farRoof'), w = l.w / 2, d = l.d / 2;
  f.box(S(mat), -w, 0, -d, w, h, d, mul(c, t * 1.35), 'fblr', 1, r.chance(0.6) ? r.range(0.05, 0.6) : 0); if (!gable) { f.box(roof, -w, h - 0.01, -d, w, h, d, [0.3, 0.29, 0.27], 't'); return; }
  const rc: RGB = [0.36, 0.15, 0.09]; f.quad(roof, [-w, h, d], [w, h, d], [w, h + 2.4, 0], [-w, h + 2.4, 0], [0, 0, 1, 1], rc); f.quad(roof, [w, h, -d], [-w, h, -d], [-w, h + 2.4, 0], [w, h + 2.4, 0], [0, 0, 1, 1], rc); for (const s of [1, -1]) f.quad(roof, [s * w, h, s * d], [s * w, h, -s * d], [s * w, h + 2.4, 0], [s * w, h + 2.4, 0], [0, 0, 1, 1], c);
}

export function buildBuildings(lots: Lot[], base: ChunkedBuilder, mid: ChunkedBuilder, det: ChunkedBuilder): { props: Placement[]; colliders: BoxCollider[] } {
  const props: Placement[] = [], colliders: BoxCollider[] = [];
  for (const L of lots) building(L, base, mid, det, props, colliders);
  return { props, colliders };
}

function building(L: Lot, base: ChunkedBuilder, mid: ChunkedBuilder, det: ChunkedBuilder, props: Placement[], colliders: BoxCollider[]): void {
  if (L.back) { plainHouse(L, (m) => base.soup(L.x, L.z, m)); colliders.push({ x: L.x, y: L.y0 + L.floors * 1.5, z: L.z, hx: L.w / 2, hy: L.floors * 1.5 + 1, hz: L.d / 2, yaw: L.yaw, tag: 'building' }); return; }
  const r = new Rng(L.seed), st = L.style; turn = 0;
  const floorH = st === 'pera' ? 3.4 : st === 'modern' ? 3.1 : st === 'commercial' ? 3.3 : 2.95, groundH = st === 'pera' ? 4.9 : L.shop || st === 'commercial' ? 3.9 : 3.2;
  const top = groundH + (L.floors - 1) * floorH;
  const yali = isYali(L);
  const wall = st === 'modern' ? r.pick(['tiles', 'plaster', 'plaster']) : st === 'old' && r.chance(0.16) ? 'brick' : st === 'old' && r.chance(0.25) ? 'plasterDirty' : 'plaster';
  const c: Ctx = { L, r, base, mid, det, wall, col: wall === 'brick' ? [0.9, 0.82, 0.78] : lin(r.pick(yali ? YALI : WALLS[st]!)), acc: lin(r.pick(ACCENT)), frame: lin(r.pick(st === 'modern' || st === 'commercial' ? [0x2c2e31, 0x3a3d40, 0xd9d9d6] : FRAMES)), props, floorH, groundH, top };
  if (st === 'pera') {
    const n = L.id; c.pera = { arch: [0.5, 0, 0.16][n % 3]!, bay: ([1, 0, 2, 0, 1] as const)[n % 5]!, crown: ([0, 1, 2, 0, 3, 1, 2] as const)[n % 7]!, balcony: n % 4, order: (n >> 1) % 2 === 0, hood: n % 3 !== 1, trim: lin([0xf1ebdc, 0xd9cfbb, 0xe8e6df][n % 3]!) };
    c.wall = n % 9 === 4 ? 'brick' : n % 4 === 1 ? 'stone' : 'plaster'; c.col = c.wall === 'brick' ? [0.95, 0.7, 0.58] : lin(WALLS.pera![(n * 5) % WALLS.pera!.length]!); c.frame = lin([0xf0ede2, 0x33261b, 0x24352f, 0x5a1f1a][n % 4]!);
  }
  const F = new Frame(L.x, L.y0, L.z, L.yaw), hw = L.w / 2, hd = L.d / 2;
  const S = (m: string): Soup => base.soup(L.x, L.z, m);

  // Plinth down to the lowest terrain point
  F.box(S('concreteB'), -hw - 0.04, L.yMin - L.y0, -hd - 0.04, hw + 0.04, 0.0, hd + 0.04, [0.62, 0.6, 0.57], 'fblrt', 1);
  const proj = (st === 'old' && r.chance(0.72)) || (st === 'renovated' && r.chance(0.55)) || (st === 'commercial' && r.chance(0.4)) || (yali && r.chance(0.75)) ? r.pick([0.8, 1.0, 1.15]) : 0;
  const sides: [number, number, number, boolean, boolean][] = [[0, L.w, hd, true, false], [Math.PI, L.w, hd, false, L.blindB ?? false], [Math.PI / 2, L.d, hw, false, L.blindR], [-Math.PI / 2, L.d, hw, false, L.blindL]];
  for (const [a, len, off, front, blind] of sides) {
    const sf = new Frame(...F.p(Math.sin(a) * off, 0, Math.cos(a) * off), L.yaw + a);
    if (blind) party(c, sf, len); else if (front && c.pera) pera(c, c.pera, sf, len); else facade(c, sf, len, front, proj);
  }
  if (c.pera) crown(c, c.pera, F, hw, hd); if (c.pera?.crown !== 1) roof(c, F, hw, hd, proj);
  colliders.push({ x: L.x, y: L.y0 + (top + L.yMin - L.y0) / 2 + 0.5, z: L.z, hx: hw, hy: (top - (L.yMin - L.y0)) / 2 + 0.5, hz: hd, yaw: L.yaw, tag: 'building' });
  if (proj) { const p = F.p(0, (groundH + top) / 2 + 0.2, hd + proj / 2); colliders.push({ x: p[0], y: p[1], z: p[2], hx: hw, hy: (top - groundH) / 2, hz: proj / 2, yaw: L.yaw, tag: 'overhang' }); }
}

/** Blind party wall: exposed frame with brick infill or bare render, as seen between neighbouring heights. */
function party(c: Ctx, f: Frame, len: number): void {
  const { r, L, top, floorH, groundH } = c, h = len / 2, raw = L.style === 'old' && r.chance(0.4);
  const o = c.base.soup(L.x, L.z, raw ? 'brick' : 'plasterDirty'), col: RGB = raw ? [0.95, 0.72, 0.6] : mul(c.col, 0.86);
  f.quad(o, [-h, L.yMin - L.y0, 0], [h, L.yMin - L.y0, 0], [h, top, 0], [-h, top, 0], [0, 0, len, top], mul(col, 0.8), 0, col);
  if (raw) {
    const k = c.base.soup(L.x, L.z, 'concreteB'), g: RGB = [0.74, 0.72, 0.68];
    for (let i = 0; i <= 3; i++) { const x = -h + (len * i) / 3; f.box(k, x - 0.18, 0, 0, x + 0.18, top, 0.03, g, 'flr'); }
    for (let i = 0; i < L.floors; i++) { const y = groundH + i * floorH; f.box(k, -h, y - 0.28, 0, h, y, 0.035, g, 'ftd'); }
  }
}

function wallCell(c: Ctx, f: Frame, x0: number, x1: number, y0: number, y1: number, z: number, op: Opening | null, col: RGB): void {
  const o = c.base.soup(c.L.x, c.L.z, c.wall), q = (a: number, b: number, d: number, e: number): void => {
    if (b - a < 1e-3 || e - d < 1e-3) return;
    const k0 = ao(c, d), k1 = ao(c, e); f.quad(o, [a, d, z], [b, d, z], [b, e, z], [a, e, z], [a, d, b, e], mul(col, k0), 0, mul(col, k1));
  };
  if (!op) { q(x0, x1, y0, y1); return; }
  q(x0, op.x0, y0, y1); q(op.x1, x1, y0, y1); q(op.x0, op.x1, y0, op.y0); if (!op.arch) { q(op.x0, op.x1, op.y1, y1); return; }
  const A = arc(op), Y = op.y1 + op.arch * (op.x1 - op.x0), k = ao(c, Y); q(op.x0, op.x1, Y, y1); for (let i = 0; i + 1 < A.length; i++) { const a = A[i]!, b = A[i + 1]!; f.quad(o, [a[0], a[1], z], [b[0], b[1], z], [b[0], Y, z], [a[0], Y, z], [a[0], a[1], b[0], Y], mul(col, k)); }
}
/** Points of the arch of an opening from left to right. */
const arc = (w: Opening, grow = 0): [number, number][] => { const m = (w.x0 + w.x1) / 2, h = (w.x1 - w.x0) / 2 + grow, r = (w.arch ?? 0) * (w.x1 - w.x0) + (w.arch ? grow : 0), n = 6; return Array.from({ length: n + 1 }, (_, i) => { const t = Math.PI * (1 - i / n); return [m + Math.cos(t) * h, w.y1 + Math.sin(t) * r]; }); };
/** Cheap baked occlusion: streets are darker near the ground, brighter under open sky. */
const ao = (c: Ctx, y: number): number => 0.7 + 0.3 * Math.min(1, Math.max(0, (y + 1) / Math.min(14, c.top)));

function windowUnit(c: Ctx, f: Frame, w: Opening, z: number, door: boolean, grill = false): void {
  const { r, L } = c, depth = 0.17, k = ao(c, w.y0), rev = mul(c.col, 0.72 * k);
  const o = c.base.soup(L.x, L.z, 'plaster');
  // reveals
  f.quad(o, [w.x0, w.y0, z], [w.x0, w.y0, z - depth], [w.x0, w.y1, z - depth], [w.x0, w.y1, z], [0, 0, depth, w.y1 - w.y0], rev);
  f.quad(o, [w.x1, w.y0, z - depth], [w.x1, w.y0, z], [w.x1, w.y1, z], [w.x1, w.y1, z - depth], [0, 0, depth, w.y1 - w.y0], rev);
  if (w.arch) { const A = arc(w); for (let i = 0; i + 1 < A.length; i++) { const a = A[i]!, b = A[i + 1]!; f.quad(o, [a[0], a[1], z - depth], [b[0], b[1], z - depth], [b[0], b[1], z], [a[0], a[1], z], [0, 0, 0.3, depth], mul(rev, 0.8)); } }
  else f.quad(o, [w.x0, w.y1, z - depth], [w.x1, w.y1, z - depth], [w.x1, w.y1, z], [w.x0, w.y1, z], [0, 0, w.x1 - w.x0, depth], mul(rev, 0.7));
  f.quad(o, [w.x0, w.y0, z], [w.x1, w.y0, z], [w.x1, w.y0, z - depth], [w.x0, w.y0, z - depth], [0, 0, w.x1 - w.x0, depth], mul(c.col, k));
  const g = c.base.soup(L.x, L.z, 'glassWin'), uv = windowUV(r.int(0, 15)), lit = r.chance(0.55) ? r.range(0.04, 0.6) : 0, zg = z - depth + 0.03;
  f.quad(g, [w.x0, w.y0, zg], [w.x1, w.y0, zg], [w.x1, w.y1, zg], [w.x0, w.y1, zg], r.chance(0.5) ? uv : [uv[2], uv[1], uv[0], uv[3]], [k, k, k], lit);
  if (w.arch) { const A = arc(w), d = darkUV; for (let i = 0; i + 1 < A.length; i++) { const a = A[i]!, b = A[i + 1]!; f.quad(g, [a[0], w.y1, zg], [b[0], w.y1, zg], [b[0], b[1], zg], [a[0], a[1], zg], [d[0], d[1], d[2], d[3]], [k, k, k], lit); } }
  // frame + mullions
  const fr = c.mid.soup(L.x, L.z, 'frame'), zf = zg + 0.035, t = 0.065, fc = mul(c.frame, k), W = w.x1 - w.x0;
  const strip = (a: number, b: number, d: number, e: number): void => f.quad(fr, [a, d, zf], [b, d, zf], [b, e, zf], [a, e, zf], [a, d, b, e], fc);
  strip(w.x0, w.x1, w.y1 - t, w.y1); strip(w.x0, w.x1, w.y0, w.y0 + t); strip(w.x0, w.x0 + t, w.y0 + t, w.y1 - t); strip(w.x1 - t, w.x1, w.y0 + t, w.y1 - t);
  const n = W > 2.1 ? 3 : W > 1.1 ? 2 : 1; for (let i = 1; i < n; i++) { const x = w.x0 + (W * i) / n; strip(x - 0.045, x + 0.045, w.y0 + t, w.y1 - t); }
  if (door) strip(w.x0 + t, w.x1 - t, w.y0 + t, w.y0 + 0.42);
  else f.box(c.mid.soup(L.x, L.z, 'marbleB'), w.x0 - 0.07, w.y0 - 0.05, z - 0.02, w.x1 + 0.07, w.y0, z + 0.075, mul([0.88, 0.87, 0.84], k), 'ftdlr');
  if (grill) { const m = c.det.soup(L.x, L.z, 'iron'); for (let x = w.x0 + 0.06; x < w.x1; x += 0.13) f.box(m, x, w.y0, z + 0.02, x + 0.018, w.y1, z + 0.038, [0.1, 0.1, 0.1], 'flr'); for (const y of [w.y0 + 0.1, (w.y0 + w.y1) / 2, w.y1 - 0.1]) f.box(m, w.x0 - 0.04, y, z + 0.02, w.x1 + 0.04, y + 0.03, z + 0.04, [0.1, 0.1, 0.1], 'ftd'); }
}

type Rail = 'bars' | 'glass' | 'solid' | 'closed';
function balcony(c: Ctx, f: Frame, x0: number, x1: number, y: number, z: number, depth: number, rail: Rail, last: boolean): void {
  const { L, r } = c, k = ao(c, y), z1 = z + depth, slab = mul(L.style === 'modern' ? [0.86, 0.86, 0.84] : mul(c.col, 1.02), k);
  f.box(c.base.soup(L.x, L.z, 'plaster'), x0, y - 0.16, z, x1, y, z1, slab, 'flrtd');
  if (last) f.box(c.base.soup(L.x, L.z, 'plaster'), x0 - 0.05, y + c.floorH - 0.16, z, x1 + 0.05, y + c.floorH - 0.02, z1 + 0.08, slab, 'flrtd');
  const iron = c.det.soup(L.x, L.z, 'iron'), hc: RGB = L.style === 'renovated' || L.style === 'modern' ? [0.42, 0.43, 0.44] : r.chance(0.5) || c.pera ? [0.05, 0.05, 0.05] : [0.6, 0.6, 0.58];
  if (rail === 'closed') {
    const o = c.base.soup(L.x, L.z, 'plaster'), g = c.base.soup(L.x, L.z, 'glassWin'), fr = c.base.soup(L.x, L.z, 'frame'), sill = y + 0.95, hi = y + c.floorH - 0.18, fc = mul(lin(0xeeece6), k);
    f.box(o, x0, y, z, x1, sill, z1, mul(c.col, k * 0.96), 'flr');
    const lit = r.chance(0.4) ? r.range(0.05, 0.6) : 0, n = Math.max(2, Math.round((x1 - x0) / 0.8));
    for (let i = 0; i < n; i++) { const a = x0 + ((x1 - x0) * i) / n, b = x0 + ((x1 - x0) * (i + 1)) / n; f.quad(g, [a, sill, z1 - 0.03], [b, sill, z1 - 0.03], [b, hi, z1 - 0.03], [a, hi, z1 - 0.03], windowUV(r.int(0, 15)), [k, k, k], lit); f.box(fr, a - 0.03, sill, z1 - 0.05, a + 0.03, hi, z1, fc, 'flr'); }
    for (const s of [0, 1]) { const x = s ? x1 - 0.02 : x0 + 0.02; if (s) f.quad(g, [x, sill, z1], [x, sill, z], [x, hi, z], [x, hi, z1], windowUV(3), [k, k, k], lit); else f.quad(g, [x, sill, z], [x, sill, z1], [x, hi, z1], [x, hi, z], windowUV(3), [k, k, k], lit); }
    f.box(fr, x0, sill - 0.02, z1 - 0.06, x1, sill + 0.05, z1 + 0.02, fc, 'ftd'); f.box(fr, x0, hi - 0.05, z1 - 0.06, x1, hi + 0.04, z1 + 0.02, fc, 'ftd'); f.box(o, x0, hi + 0.02, z, x1, hi + 0.18, z1, slab, 'flrtd');
    return;
  }
  const top = y + 1.0;
  if (rail === 'solid') { const o = c.base.soup(L.x, L.z, 'plaster'), pc = mul(c.acc, k); f.box(o, x0, y, z1 - 0.1, x1, y + 0.72, z1, pc, 'fbtlr'); f.box(o, x0, y, z, x0 + 0.1, y + 0.72, z1 - 0.1, pc, 'lrt'); f.box(o, x1 - 0.1, y, z, x1, y + 0.72, z1 - 0.1, pc, 'lrt'); }
  else if (rail === 'glass') { const g = c.det.soup(L.x, L.z, 'glassRail'); f.quad(g, [x0, y + 0.06, z1 - 0.03], [x1, y + 0.06, z1 - 0.03], [x1, top - 0.03, z1 - 0.03], [x0, top - 0.03, z1 - 0.03], [0, 0, 1, 1]); f.quad(g, [x0 + 0.03, y + 0.06, z], [x0 + 0.03, y + 0.06, z1], [x0 + 0.03, top, z1], [x0 + 0.03, top, z], [0, 0, 1, 1]); f.quad(g, [x1 - 0.03, y + 0.06, z1], [x1 - 0.03, y + 0.06, z], [x1 - 0.03, top, z], [x1 - 0.03, top, z1], [0, 0, 1, 1]); }
  else {
    const gap = c.pera ? 0.2 : 0.125; for (let x = x0 + 0.05; x < x1; x += gap) f.box(iron, x, y, z1 - 0.045, x + 0.016, top, z1 - 0.029, hc, 'flr');
    for (let q = z + 0.12; q < z1 - 0.06; q += gap) { f.box(iron, x0 + 0.03, y, q, x0 + 0.046, top, q + 0.016, hc, 'lfr'); f.box(iron, x1 - 0.046, y, q, x1 - 0.03, top, q + 0.016, hc, 'rfl'); }
    f.box(iron, x0 + 0.02, y + 0.08, z1 - 0.05, x1 - 0.02, y + 0.11, z1 - 0.02, hc, 'ft');
  }
  // Hand rail stays in the base mesh so distant balconies keep their silhouette.
  const h = c.base.soup(L.x, L.z, 'frame'); f.box(h, x0, top - 0.02, z1 - 0.07, x1, top + 0.03, z1 - 0.01, hc, 'ftdb'); f.box(h, x0, top - 0.02, z, x0 + 0.06, top + 0.03, z1 - 0.07, hc, 'lrt'); f.box(h, x1 - 0.06, top - 0.02, z, x1, top + 0.03, z1 - 0.07, hc, 'lrt');
  if (r.chance(0.16) && rail === 'bars' && !c.pera) { // laundry
    const cl = c.det.soup(L.x, L.z, 'cloth'); let x = x0 + 0.2; while (x < x1 - 0.5) { const w = r.range(0.3, 0.6), h2 = r.range(0.45, 0.9), kc = lin(r.pick([0xf2f2ee, 0x4a6fa5, 0xb5453a, 0xe2d6b8, 0x51725a, 0x2b2f3a])); f.quad(cl, [x, top - h2, z1 + 0.1], [x + w, top - h2, z1 + 0.1], [x + w, top + 0.02, z1 + 0.08], [x, top + 0.02, z1 + 0.08], [0, 0, w, h2], mul(kc, k)); x += w + 0.08; }
  }
}

function facade(c: Ctx, f: Frame, len: number, front: boolean, proj: number): void {
  const { L, r, floorH, groundH, top } = c, st = L.style, h = len / 2, y00 = L.yMin - L.y0;
  // Column layout: symmetric rhythm of windows and balcony bays.
  const colW = st === 'commercial' ? 2.5 : st === 'modern' ? 3.5 : 3.1, n = Math.max(2, Math.round((len - 0.6) / colW)), cw = len / n;
  type Kind = 'win' | 'wide' | 'balc' | 'small' | 'none'; const kinds: Kind[] = [];
  const balcCols = front ? (st === 'commercial' ? 0 : r.pick(n >= 5 ? [2, 2, 1] : [1, 1, 2, 0])) : (len === L.w && !c.pera ? 2 : 0);
  for (let i = 0; i < n; i++) kinds.push(front || len === L.w ? (st === 'commercial' || st === 'modern' ? 'wide' : r.chance(0.35) ? 'wide' : 'win') : r.chance(0.55) ? 'win' : r.chance(0.5) ? 'small' : 'none');
  if (balcCols === 1) kinds[r.int(0, 1) ? 0 : Math.floor(n / 2)] = 'balc'; else if (balcCols === 2) { kinds[0] = 'balc'; kinds[n - 1] = 'balc'; if (n < 4) kinds[0] = 'win'; }
  for (let i = 0; i < Math.floor(n / 2); i++) if (kinds[i] !== 'balc' && kinds[n - 1 - i] !== 'balc') kinds[n - 1 - i] = kinds[i]!;
  const out = kinds.map((k) => (front && proj && k !== 'balc' ? proj : 0));
  const railBase: Rail = st === 'modern' ? 'glass' : st === 'renovated' ? r.pick(['glass', 'bars', 'solid'] as const) : r.pick(['bars', 'bars', 'solid'] as const);
  const band = st === 'renovated' || (st === 'old' && r.chance(0.4)), winTop = 2.35, winH = st === 'commercial' ? 1.75 : 1.45;
  const accentCol = st === 'renovated' || st === 'modern' ? r.int(0, n - 1) : -1;

  // Ground floor
  if (front) groundFloor(c, f, len, proj); else {
    for (let i = 0; i < n; i++) { const x0 = -h + i * cw, w: Opening = { x0: x0 + cw / 2 - 0.5, x1: x0 + cw / 2 + 0.5, y0: 1.1, y1: 2.3 }, has = kinds[i] !== 'none' && r.chance(0.6); wallCell(c, f, x0, x0 + cw, 0, groundH, 0, has ? w : null, c.col); if (has) windowUnit(c, f, w, 0, false, true); }
  }
  for (let fl = 1; fl < L.floors; fl++) {
    const y = groundH + (fl - 1) * floorH;
    for (let i = 0; i < n; i++) {
      const x0 = -h + i * cw, x1 = x0 + cw, z = out[i]!, k = kinds[i]!, m = (x0 + x1) / 2, col = i === accentCol || (accentCol >= 0 && i === n - 1 - accentCol) ? c.acc : c.col;
      let op: Opening | null = null;
      if (k === 'balc') op = { x0: m - Math.min(1.05, cw * 0.36), x1: m + Math.min(1.05, cw * 0.36), y0: y + 0.03, y1: y + 2.3 };
      else if (k === 'wide') op = { x0: m - cw * 0.36, x1: m + cw * 0.36, y0: y + winTop - winH, y1: y + winTop };
      else if (k === 'win') op = { x0: m - 0.65, x1: m + 0.65, y0: y + winTop - winH, y1: y + winTop };
      else if (k === 'small') op = { x0: m - 0.32, x1: m + 0.32, y0: y + 1.45, y1: y + winTop };
      wallCell(c, f, x0, x1, y, y + floorH, z, op, col);
      if (op) windowUnit(c, f, op, z, k === 'balc');
      if (k === 'balc') { const rail: Rail = st === 'old' && r.chance(0.3) ? 'closed' : railBase; balcony(c, f, x0 + 0.12, x1 - 0.12, y, 0, front ? Math.max(proj, 1.15) : 1.1, rail, fl === L.floors - 1); }
      else if (st !== 'modern' && op && r.chance(0.2)) { const p = f.p(op.x1 + 0.12 < x1 - 0.5 ? m : m, y + 0.42, z + 0.02); c.props.push({ id: 'ac_unit', x: p[0], y: p[1], z: p[2], yaw: f.yaw }); }
      if (k === 'balc' && r.chance(0.18)) { const p = f.p(x1 - 0.35, y + 1.0, 1.15); c.props.push({ id: 'satellite_dish', x: p[0], y: p[1], z: p[2], yaw: Math.PI * -0.12 + r.range(-0.1, 0.1), scale: 0.8 }); }
    }
    if (band) for (let i = 0; i < n; i++) { const x0 = -h + i * cw, z = out[i]!; if (kinds[i] !== 'balc') f.box(c.base.soup(L.x, L.z, 'plaster'), x0, y - 0.13, z, x0 + cw, y + 0.05, z + 0.05, mul(st === 'renovated' ? c.acc : [0.9, 0.88, 0.83], ao(c, y)), 'ftd'); }
  }
  // Cheeks and soffit of projecting columns
  const o = c.base.soup(L.x, L.z, c.wall);
  if (front && proj) for (let i = 0; i < n; i++) if (out[i]) {
    const x0 = -h + i * cw, x1 = x0 + cw, cc = mul(c.col, 0.9);
    if (i === 0 || !out[i - 1]) f.quad(o, [x0, groundH, 0], [x0, groundH, proj], [x0, top, proj], [x0, top, 0], [0, groundH, proj, top], cc);
    if (i === n - 1 || !out[i + 1]) f.quad(o, [x1, groundH, proj], [x1, groundH, 0], [x1, top, 0], [x1, top, proj], [0, groundH, proj, top], cc);
    f.quad(o, [x0, groundH, 0], [x1, groundH, 0], [x1, groundH, proj], [x0, groundH, proj], [0, 0, cw, proj], mul(c.col, 0.55));
  }
  if (y00 < 0 && !front) f.quad(c.base.soup(L.x, L.z, 'plasterDirty'), [-h, y00, 0.01], [h, y00, 0.01], [h, 0, 0.01], [-h, 0, 0.01], [0, 0, len, -y00], mul(c.col, 0.6));
  // Rain pipe and façade cable
  const px = r.chance(0.5) ? -h + 0.16 : h - 0.16, dt = c.det.soup(L.x, L.z, 'iron');
  if (!front || !proj) f.box(dt, px - 0.05, 0.1, 0.02, px + 0.05, top - 0.1, 0.12, mul(c.col, 0.75), 'flr');
}

/** Street front of the avenue: tall windows with surrounds, pilasters, bay windows on consoles, iron balconies, string courses. */
function pera(c: Ctx, v: Pera, f: Frame, len: number): void {
  const { L, r, floorH: H, groundH, top } = c, h = len / 2, n = Math.max(3, Math.round(len / 2.55)), cw = len / n, last = L.floors - 1, P = c.base.soup(L.x, L.z, 'plaster'), M = c.mid.soup(L.x, L.z, 'plaster'), T = (y: number): RGB => mul(v.trim, ao(c, y));
  const mid = n % 2 ? (n > 4 ? 3 : 1) : 2, bayed = (i: number): boolean => (v.bay === 1 ? i >= (n - mid) / 2 && i < (n + mid) / 2 : v.bay === 2 && n > 3 ? i === 0 || i === n - 1 : false), deep = 0.75, upTo = last > 2 ? last - 1 : last, out = (i: number, fl: number): number => (fl >= 1 && fl <= upTo && bayed(i) ? deep : 0);
  groundFloor(c, f, len, 0);
  for (let i = 0; i <= n; i += n) f.box(P, Math.max(-h, -h + i * cw - 0.32), 0, 0, Math.min(h, -h + i * cw + 0.32), groundH - 0.3, 0.13, T(2), 'flr'); f.box(P, -h, groundH - 0.32, 0, h, groundH - 0.08, 0.26, T(4), 'flrtd'); f.box(P, -h, groundH - 0.08, 0, h, groundH + 0.06, 0.36, T(4), 'flrtd');
  for (let fl = 1; fl <= last; fl++) {
    const y = groundH + (fl - 1) * H, grand = fl === 1, attic = fl === last && last > 1, french = v.balcony === 0 ? grand : v.balcony === 1 ? grand || attic : v.balcony === 2 ? fl % 2 === 1 : false;
    for (let i = 0; i < n; i++) {
      const x0 = -h + i * cw, x1 = x0 + cw, m = (x0 + x1) / 2, z = out(i, fl), w = Math.min(cw * (z ? 0.68 : 0.46), z ? 1.9 : 1.2), arch = attic ? 0.16 * +(v.arch === 0) : grand && v.arch ? v.arch : v.arch === 0.5 ? 0.16 : v.arch, hw = attic ? 1.65 : grand ? 2.25 : 2.0, door = french && !z, op: Opening = { x0: m - w / 2, x1: m + w / 2, y0: y + (door ? 0.05 : 0.72), y1: y + 0.72 + hw - arch * w - (grand ? 0 : 0.1), arch };
      wallCell(c, f, x0, x1, y, y + H, z, op, c.col); windowUnit(c, f, op, z, door);
      // Surround with keystone, on the main floor a little gable or a flat hood over it
      const t = 0.15, p = z + 0.07, k = T(y), y0 = op.y0; f.box(M, op.x0 - t, y0, z, op.x0, op.y1, p, k, 'fl'); f.box(M, op.x1, y0, z, op.x1 + t, op.y1, p, k, 'fr'); const Y = op.y1 + arch * w;
      if (arch) { const a = arc(op), b = arc(op, t); for (let j = 0; j + 1 < a.length; j++) { f.quad(M, [a[j]![0], a[j]![1], p], [a[j + 1]![0], a[j + 1]![1], p], [b[j + 1]![0], b[j + 1]![1], p], [b[j]![0], b[j]![1], p], [0, 0, 0.3, t], k); f.quad(M, [b[j]![0], b[j]![1], p], [b[j + 1]![0], b[j + 1]![1], p], [b[j + 1]![0], b[j + 1]![1], z], [b[j]![0], b[j]![1], z], [0, 0, 0.3, t], k); } } else f.box(M, op.x0 - t, op.y1, z, op.x1 + t, op.y1 + t, p, k, 'flrt');
      if (grand || (fl === 2 && v.arch)) f.box(M, m - 0.1, Y - 0.02, z, m + 0.1, Y + 0.26, p + 0.06, k, 'flrt');
      if (v.hood && grand && !z) { const q = Y + 0.3, e = w / 2 + 0.28; f.box(P, m - e, q, 0, m + e, q + 0.1, 0.3, k, 'flrtd'); if (i % 2 === 0 || v.arch === 0.5) { const o: [number, number][] = [[m - e, q + 0.1], [m + e, q + 0.1], [m, q + 0.42]]; f.quad(P, [o[0]![0], o[0]![1], 0.24], [o[1]![0], o[1]![1], 0.24], [o[2]![0], o[2]![1], 0.24], [o[2]![0], o[2]![1], 0.24], [0, 0, 1, 1], k); for (const sd of [0, 1]) { const a = o[sd]!, b = o[2]!; if (sd) f.quad(P, [a[0], a[1], 0.27], [a[0], a[1], 0], [b[0], b[1], 0], [b[0], b[1], 0.27], [0, 0, 0.3, 1], k); else f.quad(P, [a[0], a[1], 0], [a[0], a[1], 0.27], [b[0], b[1], 0.27], [b[0], b[1], 0], [0, 0, 0.3, 1], k); } } }
      if (door && v.balcony === 2) { balcony(c, f, m - w / 2 - 0.35, m + w / 2 + 0.35, y, 0, 0.6, 'bars', false); for (const sd of [-1, 1]) f.box(M, m + sd * (w / 2 + 0.1) - 0.07, y - 0.5, 0, m + sd * (w / 2 + 0.1) + 0.07, y - 0.16, 0.42, k, 'flrd'); }
      // Pilasters between the windows, one order over all floors
      if (v.order && !z && i > 0 && !out(i - 1, fl)) f.box(P, x0 - 0.17, y, 0, x0 + 0.17, y + H, 0.1, k, 'flr');
      // String course under the floor above, cheeks and soffit of the bay
      f.box(P, x0, y + H - 0.12, z, x1, y + H + 0.08, z + 0.12, k, z || attic ? 'flrtd' : 'ftd');
      if (z) {
        const o = c.base.soup(L.x, L.z, c.wall), cc = mul(c.col, 0.88 * ao(c, y)); if (!out(i - 1, fl) || i === 0) f.quad(o, [x0, y, 0], [x0, y, z], [x0, y + H, z], [x0, y + H, 0], [0, y, z, y + H], cc); if (i === n - 1 || !out(i + 1, fl)) f.quad(o, [x1, y, z], [x1, y, 0], [x1, y + H, 0], [x1, y + H, z], [0, y, z, y + H], cc);
        if (grand) { f.box(P, x0, y - 0.02, 0, x1, y + 0.14, z + 0.08, k, 'flrd'); for (const e of [x0 + 0.22, x1 - 0.22]) for (const [q, d] of [[0.3, 0.62], [0.62, 0.36]] as const) f.box(P, e - 0.11, y - q, 0, e + 0.11, y - q + 0.32, z * d, k, 'flrd'); }
        if (fl === upTo) { f.box(P, x0, y + H + 0.08, 0, x1, y + H + 0.2, z + 0.1, k, 'flrt'); if (fl < last) for (let q = x0 + 0.1; q < x1; q += 0.24) f.box(c.det.soup(L.x, L.z, 'iron'), q, y + H + 0.2, z - 0.02, q + 0.02, y + H + 1.05, z, [0.05, 0.05, 0.05], 'flr'); if (fl < last) f.box(c.base.soup(L.x, L.z, 'iron'), x0, y + H + 1.02, z - 0.04, x1, y + H + 1.07, z + 0.02, [0.05, 0.05, 0.05], 'ftd'); }
      }
    }
    if (french && v.balcony !== 2) for (let a = 0; a < n; a++) if (!out(a, fl)) { let b = a; while (b + 1 < n && !out(b + 1, fl)) b++; balcony(c, f, -h + a * cw + 0.15, -h + (b + 1) * cw - 0.15, y, 0, 0.72, 'bars', false); for (let q = a; q <= b + 1; q++) { const x = Math.max(-h + 0.3, Math.min(h - 0.3, -h + q * cw)); f.box(M, x - 0.09, y - 0.55, 0, x + 0.09, y - 0.16, 0.5, T(y), 'flrd'); f.box(M, x - 0.09, y - 0.85, 0, x + 0.09, y - 0.55, 0.24, T(y), 'flrd'); } a = b; } // one long balcony on consoles
  }
  // Main cornice with dentils
  for (const [y0, y1, z] of [[-0.42, -0.2, 0.16], [-0.2, 0.02, 0.46], [0.02, 0.2, 0.62]] as const) f.box(P, -h, top + y0, 0, h, top + y1, z, T(top), 'flrtd'); for (let x = -h + 0.2; x < h - 0.2; x += 0.56) f.box(M, x, top - 0.38, 0.16, x + 0.26, top - 0.2, 0.38, T(top), 'flrd');
  if (r.chance(0.3)) f.box(c.det.soup(L.x, L.z, 'iron'), h - 0.2, 0.1, 0.02, h - 0.1, top - 0.5, 0.12, mul(c.col, 0.6), 'flr');
}
/** Above the cornice of the avenue's fronts: 0 parapet, 1 steep lead roof with dormers, 2 curved gable, 3 set-back attic. */
function crown(c: Ctx, v: Pera, F: Frame, hw: number, d0: number): void {
  const { L, r, top } = c, S = (m: string): Soup => c.base.soup(L.x, L.z, m), P = S('plaster'), t = v.trim, hd = v.crown === 2 ? d0 + 0.03 : d0; // just before the parapet
  if (v.crown === 1) {
    const h = 2.9, d = 1.35, y = top + 0.2, lead: RGB = [0.3, 0.33, 0.37], o = S('lead'), a = hw, b = hd; F.quad(o, [-a, y, b], [a, y, b], [a, y + h, b - d], [-a, y + h, b - d], [0, 0, 2 * a, 3], lead); F.quad(o, [a, y, -b], [-a, y, -b], [-a, y + h, -b + d], [a, y + h, -b + d], [0, 0, 2 * a, 3], lead);
    F.quad(o, [-a, y + h, b - d], [a, y + h, b - d], [a, y + h, -b + d], [-a, y + h, -b + d], [0, 0, 1, 1], mul(lead, 0.8)); for (const q of [-1, 1]) { const V = [[q * a, top - 0.2, b], [q * a, top - 0.2, -b], [q * a, y + h, -b + d], [q * a, y + h, b - d]] as const; const [A, B, C, D] = q > 0 ? V : [V[1], V[0], V[3], V[2]]; F.quad(S('plasterDirty'), A, B, C, D, [0, 0, 2 * b, h], mul(c.col, 0.8)); F.box(P, q > 0 ? a - 0.35 : -a, y, -b + 0.4, q > 0 ? a : -a + 0.35, y + h + 0.35, b - d * 0.7, mul(c.col, 0.85), 'fblrt'); } F.quad(P, [a, top, -b], [-a, top, -b], [-a, y, -b], [a, y, -b], [0, 0, 1, 1], c.col);
    const n = Math.max(2, Math.round((2 * a) / 4.4)); for (let i = 0; i < n; i++) { const x = -a + ((i + 0.5) * 2 * a) / n, z = b - 0.22, w = 0.72, y0 = y + 0.25, y1 = y + 1.9; F.box(S(c.wall === 'brick' ? 'plaster' : c.wall), x - w, y0, z - 1.3, x + w, y1, z, mul(c.col, 0.95), 'flr'); F.quad(S('glassWin'), [x - 0.45, y0 + 0.3, z + 0.02], [x + 0.45, y0 + 0.3, z + 0.02], [x + 0.45, y1 - 0.2, z + 0.02], [x - 0.45, y1 - 0.2, z + 0.02], windowUV(r.int(0, 15)), [1, 1, 1], r.chance(0.5) ? r.range(0.05, 0.6) : 0); const fr = c.mid.soup(L.x, L.z, 'frame'); for (const q of [-0.45, 0, 0.45]) F.box(fr, x + q - 0.035, y0 + 0.3, z + 0.02, x + q + 0.035, y1 - 0.2, z + 0.06, c.frame, 'f'); F.box(P, x - w - 0.12, y1, z - 1.4, x + w + 0.12, y1 + 0.14, z + 0.18, t, 'flrd'); F.quad(o, [x - w - 0.12, y1 + 0.14, z + 0.18], [x + w + 0.12, y1 + 0.14, z + 0.18], [x + 0.2, y1 + 0.6, z - 0.4], [x - 0.2, y1 + 0.6, z - 0.4], [0, 0, 1, 1], lead); F.quad(o, [x + w + 0.12, y1 + 0.14, z + 0.18], [x + w + 0.12, y1 + 0.14, z - 1.7], [x + 0.2, y1 + 0.6, z - 1.7], [x + 0.2, y1 + 0.6, z - 0.4], [0, 0, 1, 1], lead); F.quad(o, [x - w - 0.12, y1 + 0.14, z - 1.7], [x - w - 0.12, y1 + 0.14, z + 0.18], [x - 0.2, y1 + 0.6, z - 0.4], [x - 0.2, y1 + 0.6, z - 1.7], [0, 0, 1, 1], lead); }
  } else if (v.crown === 2) { // curved gable over the middle with a round window
    const w = Math.min(hw * 0.62, 3.4), y = top + 0.2, H = w * 0.62 + 0.7, N = 10, at = (i: number, k = 1): [number, number] => { const a = Math.PI * (1 - i / N); return [Math.cos(a) * w * k, y + 0.7 + Math.sin(a) * (H - 0.7) * k]; }, W = S(c.wall); F.quad(W, [-w, y, hd], [w, y, hd], [w, y + 0.7, hd], [-w, y + 0.7, hd], [-w, 0, w, 0.7], c.col); F.quad(W, [w, y, hd - 0.4], [-w, y, hd - 0.4], [-w, y + 0.7, hd - 0.4], [w, y + 0.7, hd - 0.4], [-w, 0, w, 0.7], mul(c.col, 0.8));
    for (let i = 0; i < N; i++) { const a = at(i), b = at(i + 1), A = at(i, 1.09), B = at(i + 1, 1.09), m = y + 0.7; F.quad(W, [a[0], m, hd], [b[0], m, hd], [b[0], b[1], hd], [a[0], a[1], hd], [a[0], m, b[0], b[1]], c.col); F.quad(W, [b[0], m, hd - 0.4], [a[0], m, hd - 0.4], [a[0], a[1], hd - 0.4], [b[0], b[1], hd - 0.4], [0, 0, 1, 1], mul(c.col, 0.8)); F.quad(P, [a[0], a[1], hd + 0.16], [b[0], b[1], hd + 0.16], [B[0], B[1], hd + 0.16], [A[0], A[1], hd + 0.16], [0, 0, 0.5, 0.2], t); F.quad(P, [A[0], A[1], hd + 0.16], [B[0], B[1], hd + 0.16], [B[0], B[1], hd - 0.45], [A[0], A[1], hd - 0.45], [0, 0, 0.5, 0.6], t); F.quad(P, [b[0], b[1], hd + 0.16], [a[0], a[1], hd + 0.16], [a[0], a[1], hd], [b[0], b[1], hd], [0, 0, 0.5, 0.2], mul(t, 0.7)); }
    const g = S('glassWin'), cy = y + 0.35 + H * 0.36, R = Math.min(0.62, H * 0.24); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832, b = ((i + 1) / 12) * 6.2832, q = (k: number, e: number, z: number): [number, number, number] => [Math.sin(k) * e, cy + Math.cos(k) * e, hd + z], u = darkUV; F.quad(g, [0, cy, hd + 0.04], q(b, R, 0.04), q(a, R, 0.04), q(a, R, 0.04), u, [1, 1, 1], 0.3); F.quad(P, q(b, R, 0.1), q(b, R * 1.3, 0.1), q(a, R * 1.3, 0.1), q(a, R, 0.1), [0, 0, 0.3, 0.2], t); }
  } else if (v.crown === 3) { // attic behind a terrace
    const y = top + 0.05, z = hd - 1.8, a = hw - 0.5, H = 2.7, W = S('plaster'); F.box(W, -a, y, -hd + 0.6, a, y + H, z, mul(c.col, 1.02), 'fblr'); F.box(P, -a - 0.3, y + H, -hd + 0.3, a + 0.3, y + H + 0.2, z + 0.5, t); const n = Math.max(3, Math.round((2 * a) / 2.4)); for (let i = 0; i < n; i++) { const x = -a + ((i + 0.5) * 2 * a) / n; F.quad(S('glassWin'), [x - 0.6, y + 0.15, z + 0.03], [x + 0.6, y + 0.15, z + 0.03], [x + 0.6, y + 2.3, z + 0.03], [x - 0.6, y + 2.3, z + 0.03], windowUV(r.int(0, 15)), [1, 1, 1], r.chance(0.6) ? r.range(0.05, 0.6) : 0); for (const q of [-0.6, 0, 0.6]) F.box(c.mid.soup(L.x, L.z, 'frame'), x + q - 0.04, y + 0.15, z + 0.03, x + q + 0.04, y + 2.3, z + 0.08, c.frame, 'f'); }
  }
}

function groundFloor(c: Ctx, f: Frame, len: number, proj: number): void {
  const { L, r, groundH } = c, h = len / 2, S = (m: string): Soup => c.base.soup(L.x, L.z, m), wallC = L.shop ? mul(c.col, 0.9) : c.col;
  const doorAt = L.shop ? (r.chance(0.5) ? 0 : 1) : 0.5, dw = 2.1, dx0 = doorAt === 0 ? -h : doorAt === 1 ? h - dw : -dw / 2;
  // Entrance: recessed door with canopy, steps and name plate
  const d: Opening = { x0: dx0 + 0.4, x1: dx0 + dw - 0.4, y0: 0, y1: 2.35 };
  wallCell(c, f, dx0, dx0 + dw, 0, groundH, 0, d, wallC);
  const dp = 0.45, dark: RGB = [0.45, 0.43, 0.4], o = S('plaster'), fr = S('frame'), dc = lin(r.pick([0x3a2a1c, 0x2a2d30, 0x55402c, 0x6b6f72]));
  f.quad(o, [d.x0, 0, 0], [d.x0, 0, -dp], [d.x0, d.y1, -dp], [d.x0, d.y1, 0], [0, 0, dp, d.y1], dark); f.quad(o, [d.x1, 0, -dp], [d.x1, 0, 0], [d.x1, d.y1, 0], [d.x1, d.y1, -dp], [0, 0, dp, d.y1], dark); f.quad(o, [d.x0, d.y1, -dp], [d.x1, d.y1, -dp], [d.x1, d.y1, 0], [d.x0, d.y1, 0], [0, 0, 1, dp], dark);
  f.quad(S('marbleB'), [d.x0, 0.01, 0], [d.x1, 0.01, 0], [d.x1, 0.01, -dp], [d.x0, 0.01, -dp], [0, 0, 1, dp], [0.7, 0.7, 0.68]);
  f.quad(fr, [d.x0, 0, -dp], [d.x1, 0, -dp], [d.x1, d.y1, -dp], [d.x0, d.y1, -dp], [0, 0, 1, 2], dc);
  const gw = S('glassWin'), u = windowUV(3), mid = (d.x0 + d.x1) / 2; f.quad(gw, [d.x0 + 0.12, 0.35, -dp + 0.02], [mid - 0.05, 0.35, -dp + 0.02], [mid - 0.05, 2.2, -dp + 0.02], [d.x0 + 0.12, 2.2, -dp + 0.02], u, [0.7, 0.7, 0.7], 2); f.quad(gw, [mid + 0.05, 0.35, -dp + 0.02], [d.x1 - 0.12, 0.35, -dp + 0.02], [d.x1 - 0.12, 2.2, -dp + 0.02], [mid + 0.05, 2.2, -dp + 0.02], u, [0.7, 0.7, 0.7], 2);
  if (!proj) f.box(o, d.x0 - 0.25, 2.5, 0, d.x1 + 0.25, 2.64, 0.85, [0.8, 0.79, 0.76], 'flrtd');
  f.box(S('marbleB'), d.x0 - 0.2, -0.14, 0, d.x1 + 0.2, 0.0, 0.42, [0.75, 0.74, 0.71], 'flrt');
  f.quad(S('sign'), [d.x0 + 0.05, 2.72, 0.03], [d.x1 - 0.05, 2.72, 0.03], [d.x1 - 0.05, 2.92, 0.03], [d.x0 + 0.05, 2.92, 0.03], aptUV(L.id % APTS.length));
  f.quad(S('board'), [d.x1 + 0.07, 1.86, 0.03], [d.x1 + 0.33, 1.86, 0.03], [d.x1 + 0.33, 2.03, 0.03], [d.x1 + 0.07, 2.03, 0.03], houseUV(L.id));
  if (!L.blindL || !L.blindR || L.id % 3 === 0) f.quad(S('board'), [mid - 0.5, 2.99, 0.03], [mid + 0.5, 2.99, 0.03], [mid + 0.5, 3.155, 0.03], [mid - 0.5, 3.155, 0.03], streetUV(L.roadId));

  const spans: [number, number][] = doorAt === 0.5 ? [[-h, dx0], [dx0 + dw, h]] : doorAt === 0 ? [[dx0 + dw, h]] : [[-h, dx0]];
  for (const [a, b] of spans) {
    if (b - a < 1.6) { wallCell(c, f, a, b, 0, groundH, 0, null, wallC); continue; }
    if (!L.shop) {
      const n = Math.max(1, Math.round((b - a) / 3)), w = (b - a) / n;
      for (let i = 0; i < n; i++) { const m = a + (i + 0.5) * w, op: Opening = { x0: m - 0.7, x1: m + 0.7, y0: 0.95, y1: 2.35 }; wallCell(c, f, a + i * w, a + (i + 1) * w, 0, groundH, 0, op, c.col); windowUnit(c, f, op, 0, false, r.chance(0.8)); }
      continue;
    }
    const n = Math.max(1, Math.round((b - a) / 5.6)), w = (b - a) / n;
    for (let i = 0; i < n; i++) shop(c, f, a + i * w, a + (i + 1) * w, wallC, proj);
  }
}

function shop(c: Ctx, f: Frame, a: number, b: number, wallC: RGB, proj: number): void {
  const { L, r, groundH } = c, S = (m: string): Soup => c.base.soup(L.x, L.z, m), si = fresh(r, L.id, c.pera ? AVENUE.length : undefined), own = c.pera ? AVENUE[si]! : null, info = own?.q ?? SHOPS[si]!, z = -0.32, x0 = a + 0.22, x1 = b - 0.22, y1 = 2.85;
  wallCell(c, f, a, b, 0, groundH, 0, { x0, x1, y0: 0, y1 }, wallC);
  const o = S('plaster'), dk = mul(wallC, 0.5);
  f.quad(o, [x0, 0, 0], [x0, 0, z], [x0, y1, z], [x0, y1, 0], [0, 0, 0.3, y1], dk); f.quad(o, [x1, 0, z], [x1, 0, 0], [x1, y1, 0], [x1, y1, z], [0, 0, 0.3, y1], dk); f.quad(o, [x0, y1, z], [x1, y1, z], [x1, y1, 0], [x0, y1, 0], [0, 0, x1 - x0, 0.3], mul(dk, 0.6));
  f.quad(S('marbleB'), [x0, 0.012, 0], [x1, 0.012, 0], [x1, 0.012, z], [x0, 0.012, z], [0, 0, x1 - x0, 0.3], [0.62, 0.6, 0.57]);
  const fc = lin(r.pick([0x2a2b2d, 0x6d6f70, 0x4a2f1b, 0xe4e3df, 0x7c1f1a])), fr = S('frame'), zf = z + 0.05;
  if (r.chance(0.1)) f.quad(S('shutter'), [x0, 0, z + 0.06], [x1, 0, z + 0.06], [x1, y1, z + 0.06], [x0, y1, z + 0.06], [x0, 0, x1, y1], lin(r.pick([0xb9bcbe, 0x8a9094, 0x6f7f86])));
  else {
    const at = r.next() * 2, [u0, v0, u1, v1] = interiorUV(info.kind, x1 - x0, y1, at % 1), door = r.chance(0.5) ? x0 + 0.1 : x1 - 1.1;
    f.quad(S('shopGlass'), [x0, 0.02, z], [x1, 0.02, z], [x1, y1, z], [x0, y1, z], [at < 1 ? u0 : u1, v0, at < 1 ? u1 : u0, v1], [1, 1, 1], 2); // half of the rooms are mirrored
    const strip = (p: number, q: number, s: number, t: number): void => f.quad(fr, [p, s, zf], [q, s, zf], [q, t, zf], [p, t, zf], [p, s, q, t], fc);
    strip(x0, x1, y1 - 0.1, y1); strip(x0, x0 + 0.08, 0, y1 - 0.1); strip(x1 - 0.08, x1, 0, y1 - 0.1); strip(door, door + 0.07, 0, 2.3); strip(door + 0.93, door + 1.0, 0, 2.3); strip(x0, x1, 2.25, 2.33);
    if (door > x0 + 0.5) strip(x0, door, 0, 0.42); else strip(door + 1, x1, 0, 0.42);
    for (let x = x0 + 1.7; x < x1 - 0.8; x += 1.7) if (x < door - 0.2 || x > door + 1.2) strip(x - 0.03, x + 0.03, 0.42, 2.25);
  }
  // Signboard box; pushed out below projecting floors so that it stays readable
  const sz = 0.16, sy0 = 2.98, sh = Math.min(groundH - 3.08, (b - a) / 7.4 + 0.12);
  const sc = lin(parseInt(info.bg.slice(1), 16));
  f.box(S('frame'), a + 0.12, sy0, 0, b - 0.12, sy0 + sh, sz, mul(sc, 0.75), 'lrtd');
  f.quad(S('sign'), [a + 0.12, sy0, sz], [b - 0.12, sy0, sz], [b - 0.12, sy0 + sh, sz], [a + 0.12, sy0 + sh, sz], own?.uv ?? signUV(si), [1, 1, 1], 2);
  if (r.chance(proj ? 0.35 : 0.5)) { // striped awning with valance
    const aw = S('cloth'), ac = mul(sc, 0.95), wc: RGB = [0.86, 0.84, 0.78], d = r.range(1.1, 1.6), ya = 2.94, yb = 2.42, ns = Math.max(4, Math.round((b - a) / 0.42)), striped = r.chance(0.6);
    for (let i = 0; i < ns; i++) { const p = a + 0.15 + ((b - a - 0.3) * i) / ns, q = a + 0.15 + ((b - a - 0.3) * (i + 1)) / ns, k = striped && i % 2 ? wc : ac; f.quad(aw, [p, yb, d], [q, yb, d], [q, ya, 0.17], [p, ya, 0.17], [0, 0, 0.4, 1], k); f.quad(aw, [p, yb - 0.2, d], [q, yb - 0.2, d], [q, yb, d], [p, yb, d], [0, 0, 0.4, 0.2], mul(k, 0.92)); f.quad(aw, [q, yb - 0.01, d], [p, yb - 0.01, d], [p, ya - 0.01, 0.17], [q, ya - 0.01, 0.17], [0, 0, 0.4, 1], mul(k, 0.5)); }
  }
  if (r.chance(0.28)) { const bi = r.int(0, BLADES.length - 1), bx = r.chance(0.5) ? a + 0.12 : b - 0.12, uv = bladeUV(bi), y0 = groundH + 0.25 - (proj ? 0 : 0), zz = proj + 0.12, m = c.base.soup(L.x, L.z, 'blade'); f.quad(m, [bx + 0.04, y0, zz + 0.62], [bx + 0.04, y0, zz], [bx + 0.04, y0 + 1.86, zz], [bx + 0.04, y0 + 1.86, zz + 0.62], uv, [1, 1, 1], 2); f.quad(m, [bx - 0.04, y0, zz], [bx - 0.04, y0, zz + 0.62], [bx - 0.04, y0 + 1.86, zz + 0.62], [bx - 0.04, y0 + 1.86, zz], uv, [1, 1, 1], 2); }
}

function roof(c: Ctx, F: Frame, hw: number, hd: number, proj: number): void {
  const { L, r, top } = c, S = (m: string): Soup => c.base.soup(L.x, L.z, m), z1 = hd + proj;
  const tile = L.style === 'old' ? r.chance(0.8) : isYali(L) ? true : L.style === 'renovated' || L.style === 'seaside' ? r.chance(0.5) : false;
  if (tile) {
    const e = 0.5, y = top + 0.12, x0 = -hw - (L.blindL ? 0 : e), x1 = hw + (L.blindR ? 0 : e), zb = -hd - e, zf = z1 + e, W = x1 - x0, D = zf - zb, rise = Math.min(W, D) * 0.2, o = S('roof'), cr: RGB = mul([1, 0.96, 0.92], r.range(0.8, 1.05));
    const mx = (x0 + x1) / 2, mz = (zb + zf) / 2, inset = Math.min(W, D) / 2, a: [number, number, number] = W > D ? [x0 + inset, y + rise, mz] : [mx, y + rise, zb + inset], b: [number, number, number] = W > D ? [x1 - inset, y + rise, mz] : [mx, y + rise, zf - inset];
    const sl = Math.hypot(inset, rise);
    if (W > D) { F.quad(o, [x0, y, zf], [x1, y, zf], b, a, [0, 0, W, sl], cr); F.quad(o, [x1, y, zb], [x0, y, zb], a, b, [0, 0, W, sl], cr); F.quad(o, [x1, y, zf], [x1, y, zb], b, b, [0, 0, D, sl], cr); F.quad(o, [x0, y, zb], [x0, y, zf], a, a, [0, 0, D, sl], cr); }
    else { F.quad(o, [x0, y, zf], [x1, y, zf], b, b, [0, 0, W, sl], cr); F.quad(o, [x1, y, zb], [x0, y, zb], a, a, [0, 0, W, sl], cr); F.quad(o, [x1, y, zf], [x1, y, zb], a, b, [0, 0, D, sl], cr); F.quad(o, [x0, y, zb], [x0, y, zf], b, a, [0, 0, D, sl], cr); }
    F.box(S('plaster'), x0, y - 0.16, zb, x1, y, zf, [0.82, 0.8, 0.75], 'fblrd');
    for (let i = r.int(1, 3); i > 0; i--) { const cx = r.range(-hw * 0.6, hw * 0.6), cz = r.range(-hd * 0.5, hd * 0.5); F.box(S('plasterDirty'), cx - 0.3, y, cz - 0.3, cx + 0.3, y + rise + 0.9, cz + 0.3, [0.75, 0.7, 0.64], 'fblrt'); F.box(S('concreteB'), cx - 0.38, y + rise + 0.9, cz - 0.38, cx + 0.38, y + rise + 0.98, cz + 0.38, [0.7, 0.7, 0.68]); }
    return;
  }
  const o = S('concreteB'), y = top, ph = 0.85, t = 0.18, pc = mul(c.col, 0.98), P = S(c.wall === 'tiles' ? 'plaster' : c.wall);
  F.quad(o, [-hw, y + 0.02, z1], [hw, y + 0.02, z1], [hw, y + 0.02, -hd], [-hw, y + 0.02, -hd], [0, 0, L.w, L.d], [0.66, 0.64, 0.6]);
  F.box(P, -hw, y, z1 - t, hw, y + ph, z1, pc, 'fbt'); F.box(P, -hw, y, -hd, hw, y + ph, -hd + t, pc, 'fbt'); F.box(P, -hw, y, -hd + t, -hw + t, y + ph, z1 - t, pc, 'lrt'); F.box(P, hw - t, y, -hd + t, hw, y + ph, z1 - t, pc, 'lrt');
  F.box(S('marbleB'), -hw - 0.05, y + ph, z1 - t - 0.05, hw + 0.05, y + ph + 0.06, z1 + 0.05, [0.8, 0.79, 0.76], 'fbtd');
  if (c.pera?.crown === 3) return; // the attic stands here
  // Stair head, water tanks, solar heaters and dishes
  const sx = r.range(-hw * 0.4, hw * 0.4), sz = -hd * 0.35; F.box(P, sx - 1.6, y, sz - 2, sx + 1.6, y + 2.5, sz + 2, mul(c.col, 0.92), 'fblr'); F.box(o, sx - 1.8, y + 2.5, sz - 2.2, sx + 1.8, y + 2.66, sz + 2.2, [0.7, 0.68, 0.65]);
  for (let i = r.int(1, 4); i > 0; i--) { const p = F.p(r.range(-hw + 1.2, hw - 1.2), y + 0.02, r.range(0.6, hd - 1.2)); c.props.push({ id: r.chance(0.6) ? 'water_tank' : 'satellite_dish', x: p[0], y: p[1], z: p[2], yaw: 0 }); }
}
