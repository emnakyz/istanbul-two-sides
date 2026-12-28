/**
 * Office and apartment towers of Levent and Maslak. The glass is a surface of the city shader ("curtain": panes, storeys, rooms and lights are drawn there), so a tower needs few triangles:
 * this file gives each one its shape, ribs, crown, lobby and machines on the roof. All designs are our own. The far city uses the same shapes with fewer parts.
 */
import type { P3, RGB, Soup } from '../meshBuilder';
import type { NAMES } from '../signs';
import { chamfer, grow, Kit, mul, ngon, rect, TAU, unit, type Skin, type XZ } from './kit';
import type { Generator } from './index';

const WHITE: RGB = [0.86, 0.87, 0.87], STEEL: RGB = [0.62, 0.65, 0.68], DARK: RGB = [0.075, 0.085, 0.1], CONC: RGB = [0.62, 0.61, 0.58], RED: RGB = [1, 0.12, 0.08], LIME: RGB = [0.78, 0.73, 0.64], COPPER: RGB = [0.52, 0.25, 0.12];
const shift = (p: readonly XZ[], x: number, z: number): XZ[] => p.map(([a, c]) => [a + x, c + z]);
const turned = (p: readonly XZ[], a: number, k = 1): XZ[] => { const c = Math.cos(a) * k, s = Math.sin(a) * k; return p.map(([x, z]) => [x * c + z * s, z * c - x * s]); };
/** Polar outline, seen in the order of the kit. */
const polar = (n: number, r: (a: number) => number): XZ[] => Array.from({ length: n }, (_, i) => { const a = ((i - 0.5) / n) * TAU; return [Math.sin(a) * r(a), Math.cos(a) * r(a)]; });
const oval = (n: number, a: number, b: number): XZ[] => polar(n, (t) => (a * b) / Math.hypot(b * Math.sin(t), a * Math.cos(t)));

interface Glass { mat?: 'curtain' | 'curtainBand' | 'curtainSheer'; tint: RGB; /** Share of lit offices. */ lamp?: number; pane?: number; floor?: number; round?: boolean }
let serial = 0;
/** Walls of glass around an outline that may change with the height but keeps its number of corners. */
class Shell {
  readonly n: number[]; private readonly u: number[] = [0]; private readonly u0 = (serial++ % 40) * 200; readonly floor: number;
  constructor(readonly k: Kit, readonly plan: (y: number) => readonly XZ[], readonly y0: number, readonly y1: number, readonly g: Glass, readonly far: boolean) {
    const p = plan(y0); this.floor = g.floor ?? 3.9; this.n = p.map((a, i) => { const b = p[(i + 1) % p.length]!; return Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / (g.pane ?? 1.5))); }); for (const v of this.n) this.u.push(this.u.at(-1)! + v);
  }
  /** Point on side i, `out` metres in front of the glass. */
  at(i: number, t: number, y: number, out = 0): P3 { const p = this.plan(y), a = p[i]!, b = p[(i + 1) % p.length]!, x = b[0] - a[0], z = b[1] - a[1], l = Math.hypot(x, z) || 1; return [a[0] + x * t - (z / l) * out, y, a[1] + z * t + (x / l) * out]; }
  private normal(i: number, y: number): P3 { const p = this.plan(y), m = p.length, a = p[(i + m) % m]!, b = p[(i + 1 + m) % m]!; return unit([-(b[1] - a[1]), 0, b[0] - a[0]]); }
  /** The glass from y0 to y1 in slices of `step` storeys (0 = one piece: the outline does not change). */
  skin(step = 0, only?: (i: number) => boolean): this {
    const { k, g } = this, o = k.S(g.mat ?? 'curtain'), h = this.y1 - this.y0, m = step ? Math.max(1, Math.ceil(h / (this.floor * step) - 0.01)) : 1, e = g.lamp ?? 0.4, sides = this.n.length;
    for (let j = 0; j < m; j++) { const a = this.y0 + (h * j) / m, b = this.y0 + (h * (j + 1)) / m, v = (y: number): number => (y - this.y0) / this.floor;
      for (let i = 0; i < sides; i++) { if (only && !only(i)) continue; const u = this.u0 + this.u[i]!, w = this.n[i]!, q = [this.at(i, 0, a), this.at(i, 1, a), this.at(i, 1, b), this.at(i, 0, b)] as const, uv = [[u, v(a)], [u + w, v(a)], [u + w, v(b)], [u, v(b)]] as const;
        if (!g.round) { k.f.face(o, q, g.tint, e, uv); continue; }
        const M = this.normal(i, a), L = this.normal(i - 1, a), R = this.normal(i + 1, a), nl = unit([L[0] + M[0], 0, L[2] + M[2]]), nr = unit([R[0] + M[0], 0, R[2] + M[2]]); for (const c of [0, 1, 2, 0, 2, 3]) { const P = k.f.at(q[c]!), N = k.f.dir(q[c]!, c === 1 || c === 2 ? nr : nl); o.vert(P[0], P[1], P[2], N[0], N[1], N[2], uv[c]![0], uv[c]![1], ...g.tint, e); } } }
    return this;
  }
  /** Upright ribs on every n-th joint of the panes. `depth` may change along the building; `step` storeys per piece. */
  ribs(every: number, depth: number | ((x: number, y: number) => number), w: number, mat: string, col: RGB, o: { step?: number; y0?: number; y1?: number; ends?: boolean; near?: boolean; only?: (i: number) => boolean; skip?: (j: number) => boolean } = {}): this {
    const a = o.y0 ?? this.y0, h = (o.y1 ?? this.y1) - a, m = o.step ? Math.max(1, Math.round(h / (this.floor * o.step * (this.far ? 2 : 1)))) : 1, s = o.near ? this.k.D(mat) : this.k.S(mat), d = typeof depth === 'number' ? () => depth : depth;
    for (let i = 0; i < this.n.length; i++) { if (o.only && !o.only(i)) continue; const n = this.n[i]!; for (let j = o.ends === false ? every : 0; j <= n - (o.ends === false ? 1 : 0); j += every) { if (o.skip?.(j)) continue; this.post(s, i, j / n, a, h, m, d, w, col); } }
    return this;
  }
  private post(s: Soup, i: number, t: number, a: number, h: number, m: number, d: (x: number, y: number) => number, w: number, col: RGB): void {
    const f = this.k.f; for (let j = 0; j < m; j++) {
      const v = [a + (h * j) / m, a + (h * (j + 1)) / m] as const, X = this.u[i]! + t * this.n[i]!, r = v.map((y) => { const q = this.at(i, 0, y), e = this.at(i, 1, y), l = Math.hypot(e[0] - q[0], e[2] - q[2]) || 1, dt = w / 2 / l, dd = d(X, y); return [this.at(i, t - dt, y), this.at(i, t - dt, y, dd), this.at(i, t + dt, y, dd), this.at(i, t + dt, y)] as const; }), [p, q] = r as [typeof r[0], typeof r[0]];
      f.face(s, [p[1]!, p[2]!, q[2]!, q[1]!], col); f.face(s, [p[0]!, p[1]!, q[1]!, q[0]!], mul(col, 0.86)); f.face(s, [p[2]!, p[3]!, q[3]!, q[2]!], mul(col, 0.86)); if (!j) f.face(s, [p[3]!, p[2]!, p[1]!, p[0]!], mul(col, 0.7));
    }
  }
  /** Horizontal blades, one per `every` storeys: front, underside and top. */
  blades(every: number, depth: number, h: number, mat: string, col: RGB, o: { y0?: number; y1?: number; lift?: number; glow?: number } = {}): this {
    const n = every * (this.far ? 2 : 1); for (let y = (o.y0 ?? this.y0) + (o.lift ?? 0); y < (o.y1 ?? this.y1) + 0.1; y += this.floor * n) this.k.ring(this.plan(y), [[0, y], [depth, y], [depth, y + h], [0, y + h]], mat, col, { ext: o.glow }); return this;
  }
  roof(y = this.y1, col: RGB = [0.36, 0.36, 0.35]): this { this.k.cap(this.plan(y), y, 'concreteB', col); return this; }
}

const beacon = (k: Kit, x: number, y: number, z: number): void => k.turn(k.S('lampPanel'), x, y, z, [[0.12, 0], [0.32, 0.2], [0.12, 0.55]], 6, RED, { ext: 2 });
const mast = (k: Kit, x: number, y: number, z: number, h: number): void => { k.rod(k.S('steel'), k.f, [x, y, z], [x, y + h, z], 0.32, STEEL, 6, 0.09); beacon(k, x, y + h, z); };
/** Everything a flat roof carries: parapet, plant room with louvres, cooling towers, crane for the window cleaners. */
function plant(k: Kit, p: readonly XZ[], y: number, far: boolean, o: { w?: number; d?: number; x?: number; z?: number; h?: number; col?: RGB; rim?: number; crane?: boolean } = {}): void {
  const w = o.w ?? 8, d = o.d ?? 6, h = o.h ?? 4.2, x = o.x ?? 0, z = o.z ?? 0, c = o.col ?? [0.42, 0.44, 0.46], q = shift(rect(-w / 2, -d / 2, w / 2, d / 2), x, z), rim = o.rim ?? 1.3; k.cap(p, y, 'concreteB', [0.36, 0.36, 0.35]); if (rim) k.ring(p, [[0, y - 0.1], [0.06, y - 0.1], [0.06, y + rim], [-0.3, y + rim], [-0.3, y]], 'metalB', c);
  k.ring(q, [[0, y], [0, y + h], [0.12, y + h], [0.12, y + h + 0.2], [-0.4, y + h + 0.2]], 'metalB', mul(c, 0.9)); k.cap(q, y + h + 0.15, 'concreteB', [0.34, 0.34, 0.33]); if (far) return;
  for (const { sf, len } of k.edges(q)) for (let i = 0; i < 9; i++) sf.box(k.D('metalB'), 0.5, y + 0.6 + i * 0.36, 0, len - 0.5, y + 0.72 + i * 0.36, 0.07, DARK, 'ftd');
  for (const s of [-1, 1]) { const X = x + s * (w / 2 + 1.7), g = k.S('metalB'); k.turn(g, X, y, z, [[1.05, 0], [1.05, 1.7], [0.8, 1.75], [0.8, 1.4], [0, 1.4]], 12, [0.58, 0.6, 0.61]); }
  if (o.crane !== false) { const f = k.f.sub(x + w * 0.2, y + h + 0.2, z, k.r.range(-0.5, 0.5)); f.box(k.S('metalB'), -0.7, 0, -0.9, 0.7, 1.4, 0.9, [0.7, 0.68, 0.62]); k.rod(k.S('steel'), f, [0, 1.2, 0], [0, 2.6, Math.max(w, d) * 0.75], 0.17, [0.78, 0.76, 0.7], 6, 0.1); }
}
function helipad(k: Kit, x: number, y: number, z: number, r: number, far: boolean): void {
  k.turn(k.S('concreteB'), x, y, z, [[r * 0.35, -2.6], [r * 0.4, -1.2], [r, -0.35], [r, 0], [0, 0]], 24, [0.3, 0.32, 0.33]); const o = k.S('frame'), f = k.f, arc = (r0: number, r1: number, c: RGB): void => { for (let i = 0; i < 28; i++) { const p = (a: number, q: number): P3 => [x + Math.sin(a) * q, y + 0.03, z + Math.cos(a) * q], a0 = (i / 28) * TAU, a1 = ((i + 1) / 28) * TAU; f.face(o, [p(a0, r1), p(a1, r1), p(a1, r0), p(a0, r0)], c); } };
  arc(r * 0.84, r * 0.9, [0.85, 0.72, 0.1]); if (!far) k.rail(Array.from({ length: 24 }, (_, i): P3 => [x + Math.sin((i / 24) * TAU) * (r + 0.4), y - 0.3, z + Math.cos((i / 24) * TAU) * (r + 0.4)]), 0.5, STEEL, { closed: true, gap: 1.2 }); for (const [a, b, c, d] of [[-0.34, -0.45, -0.2, 0.45], [0.2, -0.45, 0.34, 0.45], [-0.2, -0.08, 0.2, 0.08]] as const) f.box(o, x + a * r, y, z + b * r, x + c * r, y + 0.03, z + d * r, WHITE, 't');
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; k.turn(k.S('lampPanel'), x + Math.sin(a) * r * 0.96, y, z + Math.cos(a) * r * 0.96, [[0.14, 0], [0.1, 0.16], [0, 0.18]], 5, i % 2 ? [0.3, 1, 0.5] : [1, 0.9, 0.6], { ext: 2 }); }
}

interface Shape { /** Outline of the lobby. */ foot: readonly XZ[]; /** Outline of the slab over it, as wide as the glass above; 1.4 m wider than the lobby if left out. */ slab?: readonly XZ[]; /** Height of the lobby. */ hall: number; col: RGB; board?: (typeof NAMES)[number]; /** Solids: half sizes, offsets, height. */ solids: readonly (readonly [hx: number, hz: number, x: number, z: number, h: number, yaw?: number])[]; build: (k: Kit, far: boolean) => void }
const H = (k: Kit): number => k.l.height;

const SHAPES: Record<string, Shape> = {
  // Oval in sun blades that go on as an open screen above the roof
  'kule-lodos': { foot: oval(28, 18.6, 14.6), hall: 9.5, col: WHITE, board: 'LODOS KULESİ', solids: [[13.5, 13, 0, 0, 172], [18, 8.5, 0, 0, 172]], build: (k, far) => {
    const p = oval(far ? 20 : 36, 20, 16), y1 = H(k) - 10, s = new Shell(k, () => p, 9.5, y1, { mat: 'curtainSheer', tint: [0.5, 0.68, 0.78], round: true, lamp: 0.42, pane: far ? 1.7 : 1.5 }, far).skin(); s.blades(1, 0.75, 0.16, 'paintB', WHITE); plant(k, p, y1, far, { w: 14, d: 9, h: 6, rim: 0 });
    for (let i = 0; i < 3; i++) k.ring(p, [[0.1, y1 + 2 + i * 2.6], [0.8, y1 + 2 + i * 2.6], [0.8, y1 + 2.5 + i * 2.6], [0.1, y1 + 2.5 + i * 2.6], [0.1, y1 + 2 + i * 2.6]], 'paintB', WHITE); s.ribs(far ? 3 : 2, 0.7, 0.18, 'steel', STEEL, { y0: y1, y1: y1 + 7.8 }); mast(k, 3, y1 + 6, 0, 13); } },
  // Two thin slabs, a dark slot, roofs that slant against each other
  'kule-karayel': { foot: rect(-19, -9.6, 19, 9.6), slab: rect(-21, -11, 21, 11), hall: 8, col: LIME, board: 'KARAYEL PLAZA', solids: [[21, 11, 0, 0, 104]], build: (k, far) => {
    const top = H(k); for (const e of [1, -1]) {
      const a = e > 0 ? 2.2 : -11, b = e > 0 ? 11 : -2.2, p = rect(-21, a, 21, b), y1 = top - 15, s = new Shell(k, () => p, 8, y1, { tint: [0.42, 0.55, 0.6], lamp: 0.45 }, far); s.skin(0, (i) => i % 2 === 0).ribs(2, 0.55, 0.22, 'paintB', LIME, { only: (i) => i % 2 === 0 });
      for (const x of [-1, 1]) { const f = k.f.sub(x * 21, 0, 0, (x * Math.PI) / 2); f.panel(k.S('plaster'), Math.min(-x * a, -x * b), 8, Math.max(-x * a, -x * b), y1, LIME); }
      const l = e > 0 ? 15 : 3, r = e > 0 ? 3 : 15, f = k.f, o = k.S('curtain'), v: P3[] = [[-21, y1, b], [21, y1, b], [21, y1 + r, b], [-21, y1 + l, b]]; f.face(o, v, [0.42, 0.55, 0.6], 0.3, v.map((q): XZ => [q[0] / 1.5, (q[1] - 8) / 3.9])); const w = v.map((q): P3 => [q[0], q[1], a]).reverse(); f.face(o, w, [0.42, 0.55, 0.6], 0.3, w.map((q): XZ => [q[0] / 1.5, (q[1] - 8) / 3.9]));
      for (const [x, h] of [[-21, l], [21, r]] as const) f.face(k.S('plaster'), x < 0 ? [[x, y1, a], [x, y1, b], [x, y1 + h, b], [x, y1 + h, a]] : [[x, y1, b], [x, y1, a], [x, y1 + h, a], [x, y1 + h, b]], LIME); f.face(k.S('metalB'), [[-21, y1 + l, b], [21, y1 + r, b], [21, y1 + r, a], [-21, y1 + l, a]], [0.5, 0.52, 0.54]);
    }
    const q = rect(-18, -2.3, 18, 2.3); new Shell(k, () => q, 8, top - 17, { tint: [0.16, 0.2, 0.24], lamp: 0.7 }, far).skin(); k.cap(q, top - 17, 'concreteB', CONC); for (const x of [-18.05, 18.05]) k.f.sub(x, 0, 0, x < 0 ? -Math.PI / 2 : Math.PI / 2).box(k.S('lampPanel'), -0.12, 9, 0, 0.12, top - 18, 0.12, [0.75, 0.88, 1], 'flr', 1, 2); beacon(k, -20, top, 6.6); beacon(k, 20, top, -6.6); } },
  // Square that turns by 90° on its way up
  'kule-poyraz': { foot: chamfer(16.4, 16.4, 3), slab: chamfer(18.7, 18.7, 3), hall: 12, col: [0.7, 0.72, 0.74], board: 'POYRAZ KULESİ', solids: [[17, 13, 0, 0, 214], [13, 17, 0, 0, 214]], build: (k, far) => {
    const y1 = H(k) - 6, base = ((): XZ[] => { const c = chamfer(18.6, 18.6, 3), o: XZ[] = []; c.forEach((a, i) => { const b = c[(i + 1) % c.length]!, n = i % 2 ? 1 : 4; for (let j = 0; j < n; j++) o.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]); }); return o; })();
    const plan = (y: number): XZ[] => { const t = Math.min(1, Math.max(0, (y - 12) / (y1 - 12))); return turned(base, (t * t * (3 - 2 * t) * Math.PI) / 2, 1 - 0.22 * t); }; const s = new Shell(k, plan, 12, y1, { mat: 'curtainSheer', tint: [0.6, 0.72, 0.8], lamp: 0.38 }, far); s.skin(far ? 3 : 1).blades(far ? 2 : 1, 0.28, 0.34, 'steel', [0.74, 0.77, 0.8]);
    const top = plan(y1); plant(k, top, y1, far, { w: 9, d: 9, h: 4, rim: 3.2, col: [0.6, 0.63, 0.66] }); helipad(k, 0, y1 + 6.6, 0, 7.4, far); for (const i of [2, 7, 12, 17]) for (let y = 14; y < y1 - 6; y += far ? 23.4 : 7.8) { const a = s.at(i, 0.5, y, 0.35), b = s.at(i, 0.5, Math.min(y1, y + (far ? 23.4 : 7.8)), 0.35); k.rod(k.S('lampPanel'), k.f, a, b, 0.1, [0.55, 0.8, 1], 4); } } },
  // Rounded triangle behind a net of steel
  'kule-kesisleme': { foot: polar(30, (a) => 14.6 + 1.9 * Math.cos(3 * a)), slab: polar(36, (a) => 17.1 + 2.2 * Math.cos(3 * a)), hall: 10, col: DARK, board: 'KEŞİŞLEME PLAZA', solids: [[15.5, 11, 0, 0, 146], [10, 16, 0, 0, 146], [13, 13, 0, 0, 146, 0.785]], build: (k, far) => {
    const n = far ? 24 : 36, R = (a: number): number => 17 + 2.2 * Math.cos(3 * a), p = polar(n, R), y1 = H(k) - 8; new Shell(k, () => p, 10, y1, { tint: [0.24, 0.36, 0.42], round: true, lamp: 0.5, pane: 1.55 }, far).skin(); const o = k.S('paintB'), P = (a: number, y: number): P3 => { const r = R(a) + 0.7; return [Math.sin(a) * r, y, Math.cos(a) * r]; }, m = 12, rise = (y1 + 6) / 4;
    for (let j = 0; j < 4; j++) for (let i = 0; i < m; i++) for (const e of [1, -1]) { const c = far ? 2 : 3; for (let q = 0; q < c; q++) { const at = (t: number): P3 => P(((i + (j % 2) * 0.5 + e * 0.5 * t) / m) * TAU, j * rise + rise * t); k.rod(o, k.f, at(q / c), at((q + 1) / c), 0.36, WHITE, far ? 4 : 6); } }
    for (let j = 0; j <= 4; j++) k.ring(polar(n, (a) => R(a) + 0.45), [[0, j * rise - 0.3], [0.5, j * rise - 0.3], [0.5, j * rise + 0.3], [0, j * rise + 0.3]].map(([a, b]) => [a!, Math.max(0.02, b!)] as XZ), 'paintB', WHITE); plant(k, p, y1, far, { w: 11, d: 8, h: 5, rim: 0.6 }); k.ring(polar(n, (a) => R(a) + 0.95), [[0, y1 + 6.3], [0, y1 + 6.5]], 'lampPanel', [0.6, 0.85, 1], { ext: 2 }); } },
  // Stone piers and four setbacks, a lantern on top
  'kule-yildiz': { foot: rect(-19, -17, 19, 17), hall: 11, col: LIME, board: 'YILDIZ KULESİ', solids: [[20, 18, 0, 0, 84], [16.6, 14.8, 0, 0, 132], [13, 11.4, 0, 0, 166], [9, 8, 0, 0, 188]], build: (k, far) => {
    const T = [[20, 18, 11, 84], [16.6, 14.8, 84, 131], [13, 11.4, 131, 160], [9, 8, 160, 174]] as const; T.forEach(([w, d, a, b], j) => { const p = chamfer(w, d, j ? 2.4 : 2.8), s = new Shell(k, () => p, a, b, { tint: [0.34, 0.42, 0.44], lamp: 0.46, pane: 1.45, floor: 3.95 }, far); s.skin().ribs(2, 0.85, 0.6, 'plaster', LIME, { y1: b + (j < 3 ? 2.4 : 5) }).blades(j ? 4 : 6, 0.5, 0.7, 'plaster', mul(LIME, 0.95)); k.cap(p, b, 'concreteB', [0.42, 0.42, 0.4]);
      k.ring(p, [[0, b - 0.4], [0.95, b - 0.2], [0.95, b + 0.8], [-0.3, b + 0.8], [-0.3, b]], 'plaster', LIME); });
    const c = chamfer(6, 5.4, 1.6); k.ring(c, [[0, 174], [0, 182]], 'lampPanel', [1, 0.86, 0.62], { ext: 2 }); for (const q of c) k.rod(k.S('marbleB'), k.f, [q[0] * 1.06, 174, q[1] * 1.06], [q[0] * 1.06, 183, q[1] * 1.06], 0.42, LIME, 5); k.ring(c, [[0.7, 182], [0.9, 182.4], [0.9, 183.4], [-5.2, 188]], 'metalB', [0.44, 0.47, 0.5]); mast(k, 0, 186, 0, 17); if (!far) k.rail(grow(chamfer(20, 18, 2.8), -0.6).map((q): P3 => [q[0], 84, q[1]]), 1.1, STEEL, { closed: true, gap: 0.9 }); } },
  // Fins of copper whose depth runs in waves over the front
  'kule-tan': { foot: rect(-19.4, -13, 19.4, 13), hall: 7.5, col: COPPER, solids: [[20.5, 14.5, 0, 0, 90]], build: (k, far) => {
    const p = rect(-20.4, -14.4, 20.4, 14.4), y1 = H(k) - 6, s = new Shell(k, () => p, 7.5, y1, { mat: 'curtainSheer', tint: [0.5, 0.52, 0.48], lamp: 0.52 }, far); s.skin().ribs(1, (x, y) => 0.35 + 1.05 * (0.5 + 0.5 * Math.sin(x * 0.42 + y * 0.075)), 0.13, 'steel', COPPER, { step: 2 }).blades(2, 0.3, 0.3, 'steel', mul(COPPER, 0.7)); plant(k, p, y1, far, { w: 16, d: 9, h: 4, rim: 1.6, col: [0.4, 0.25, 0.17] }); } },
  // Five boxes, each pushed out over the one below
  'kule-samyeli': { foot: rect(-15.5, -12.5, 15.5, 12.5), hall: 8, col: WHITE, board: 'SAMYELİ PLAZA', solids: [[18, 15, 0, 0, 122]], build: (k, far) => {
    const S = [[-3, 2, 0.4], [3.4, -1.8, 0.5], [-2, -2.4, 0.38], [2.6, 2.6, 0.55], [-1, 0, 0.45]] as const, h = (H(k) - 8 - 8) / 5; S.forEach(([x, z, lamp], j) => {
      const a = 8 + j * h + (j ? 1.8 : 0), b = 8 + (j + 1) * h, p = shift(rect(-18, -14.5, 18, 14.5), x, z), s = new Shell(k, () => p, a, b, { mat: j % 2 ? 'curtain' : 'curtainSheer', tint: j % 2 ? [0.3, 0.4, 0.46] : [0.62, 0.72, 0.78], lamp, floor: (b - a) / 5 }, far); s.skin().ribs(4, 0.3, 0.12, 'steel', STEEL);
      k.cap(p, a, 'paintB', [0.8, 0.8, 0.79], { down: true }); k.cap(p, b, 'concreteB', [0.44, 0.45, 0.45]); for (const y of [a - 0.05, b - 0.75]) k.ring(p, [[0, y], [0.65, y], [0.65, y + 0.8], [0, y + 0.8]], 'paintB', WHITE); for (const q of p) k.f.box(k.S('paintB'), q[0] - 0.65, a, q[1] - 0.65, q[0] + 0.65, b, q[1] + 0.65, WHITE, 'fblr');
      if (j) { const m = shift(rect(-14, -11, 14, 11), (x + S[j - 1]![0]) / 2, (z + S[j - 1]![1]) / 2); new Shell(k, () => m, a - 1.8, a, { tint: [0.2, 0.24, 0.28], lamp: 2, floor: 1.8 }, far).skin(); k.ring(grow(p, -1.2), [[0, a - 0.06], [-0.3, a - 0.06]], 'lampPanel', [1, 0.93, 0.8], { ext: 2 }); } });
    const p = shift(rect(-18, -14.5, 18, 14.5), -1, 0); plant(k, p, H(k) - 8, far, { w: 13, d: 8, h: 4.4, x: -2, rim: 1.2 }); } },
  // Twins with cut corners, a bridge between them
  'kule-imbat': { foot: rect(-36, -13, 36, 13), hall: 9, col: [0.8, 0.8, 0.78], board: 'İMBAT KULELERİ', solids: [[14.8, 14.8, -21, 0, 150], [14.8, 14.8, 21, 0, 138]], build: (k, far) => {
    for (const [e, top] of [[-1, H(k)], [1, H(k) - 12]] as const) {
      const x = e * 21, p = shift(chamfer(15, 15, 4.6), x, 0), y1 = top - 9, s = new Shell(k, () => p, 9, y1, { mat: 'curtainBand', tint: [0.4, 0.56, 0.66], lamp: 0.44 }, far); s.skin().ribs(5, 0.5, 0.36, 'paintB', WHITE, { only: (i) => i % 2 === 0, y1: y1 + 3 }); for (const i of [1, 3, 5, 7]) { const a = s.at(i, 0.5, 9, 0.12), b = s.at(i, 0.5, y1, 0.12); k.rod(k.S('lampPanel'), k.f, a, b, 0.13, [1, 0.9, 0.7], 4); }
      k.cap(p, y1, 'concreteB', [0.4, 0.4, 0.39]); const f = k.f, r = (q: XZ): P3 => [q[0], y1 + 1.5 + ((q[0] - x) * -e + 15) * 0.25, q[1]]; for (let i = 0; i < p.length; i++) { const a = p[i]!, b = p[(i + 1) % p.length]!; f.face(k.S('metalB'), [[a[0], y1, a[1]], [b[0], y1, b[1]], r(b), r(a)], [0.7, 0.72, 0.73]); } f.face(k.S('metalB'), p.map(r), [0.5, 0.52, 0.54]); beacon(k, x - e * 14, y1 + 9, 0);
    }
    const y = 84, b = rect(-7, -4.4, 7, 4.4); k.ring(b, [[0.3, y - 0.8], [0.3, y]], 'paintB', WHITE); k.cap(grow(b, 0.3), y - 0.8, 'paintB', [0.7, 0.7, 0.69], { down: true }); new Shell(k, () => b, y, y + 8, { mat: 'curtainSheer', tint: [0.5, 0.66, 0.74], lamp: 2, floor: 4 }, far).skin(0, (i) => i % 2 === 0); k.ring(b, [[0.3, y + 8], [0.3, y + 9], [-4, y + 9]], 'paintB', WHITE); } },
  // Tapering shaft that splits into two blades; the highest of the city
  'kule-gunbatisi': { foot: chamfer(17.6, 17.6, 4.4), slab: chamfer(20.05, 20.05, 4.8), hall: 13, col: STEEL, board: 'GÜNBATISI KULESİ', solids: [[19.4, 15.4, 0, 0, 80], [15.4, 19.4, 0, 0, 80], [16.5, 14, 0, 0, 185], [13.5, 5, 0, 6.6, 238], [13.5, 5, 0, -6.6, 222]], build: (k, far) => {
    const top = H(k), split = 178, r = (y: number): number => 20 - 7.4 * Math.pow(Math.max(0, y - 13) / (top - 13), 1.25), plan = (y: number): XZ[] => chamfer(r(y), r(y), r(y) * 0.24), s = new Shell(k, plan, 13, split, { mat: 'curtainSheer', tint: [0.64, 0.7, 0.72], lamp: 0.4 }, far); s.skin(far ? 9 : 5).ribs(3, 0.42, 0.2, 'steel', [0.78, 0.8, 0.82], { step: 5, only: (i) => i % 2 === 0 }); k.cap(plan(split), split, 'concreteB', CONC);
    for (const [e, y1] of [[1, top - 3], [-1, top - 19]] as const) { const q = (y: number): XZ[] => { const w = r(y), c = w * 0.24, z0 = 1.7 + (y - split) * 0.02; return e > 0 ? [[-w + c, w], [w - c, w], [w, w - c], [w, z0], [-w, z0], [-w, w - c]] : [[-w, -z0], [w, -z0], [w, -w + c], [w - c, -w], [-w + c, -w], [-w, -w + c]]; }, b = new Shell(k, q, split, y1, { mat: 'curtainSheer', tint: [0.64, 0.7, 0.72], lamp: 0.34 }, far); b.skin(far ? 6 : 3).ribs(3, 0.42, 0.2, 'steel', [0.78, 0.8, 0.82], { step: 3, y1: y1 + 3 }); plant(k, q(y1), y1, far, { w: 9, d: 3.4, h: 2.4, z: e * 6.6, rim: 3, col: [0.66, 0.69, 0.72], crane: false }); beacon(k, 0, y1 + 3, e * 7); }
    for (const i of [1, 3, 5, 7]) for (let y = 13; y < split; y += far ? 55 : 27.5) k.rod(k.S('lampPanel'), k.f, s.at(i, 0.5, y, 0.15), s.at(i, 0.5, Math.min(split, y + (far ? 55 : 27.5)), 0.15), 0.12, [1, 0.72, 0.42], 4); mast(k, 0, split, 0, 30); } },
  // Three round lobes around a core
  'kule-gundogusu': { foot: polar(36, (a) => 14.5 + 3 * Math.cos(3 * a)), hall: 8.5, col: [0.72, 0.74, 0.72], solids: [[14, 12, 0, 0, 138], [9, 9, 0, 8.6, 128], [9, 9, 8, -5, 128], [9, 9, -8, -5, 128]], build: (k, far) => {
    for (let i = 0; i < 3; i++) { const a = (i * TAU) / 3, x = Math.sin(a) * 9.4, z = Math.cos(a) * 9.4, y1 = H(k) - 8 - i * 8, p = shift(oval(far ? 16 : 24, 9.6, 9.6), x, z), s = new Shell(k, () => p, 8.5, y1, { mat: 'curtainBand', tint: [0.36, 0.55, 0.52], round: true, lamp: 0.42, pane: far ? 1.9 : 1.26 }, far); s.skin().ribs(4, 0.35, 0.16, 'paintB', WHITE, { y1: y1 + 2.4 }); k.cap(p, 8.5, 'paintB', [0.75, 0.75, 0.74], { down: true }); k.cap(p, y1, 'concreteB', [0.4, 0.4, 0.39]); k.ring(p, [[0.35, y1 + 2.2], [0.6, y1 + 2.2], [0.6, y1 + 2.9], [0, y1 + 2.9]], 'paintB', WHITE); if (!i) plant(k, p, y1, far, { w: 7, d: 5, x, z, h: 3.4, rim: 0 }); }
    const c = ngon(5.4, 12); new Shell(k, () => c, 8.5, H(k) - 2, { tint: [0.2, 0.25, 0.28], lamp: 0.8 }, far).skin(); k.cap(c, H(k) - 2, 'concreteB', CONC); mast(k, 0, H(k) - 2, 0, 11); } },
  // Homes: balconies run around the house like waves
  'kule-meltem': { foot: rect(-15, -12, 15, 12), slab: chamfer(18.4, 15, 5), hall: 6.5, col: [0.86, 0.84, 0.79], solids: [[18, 14.6, 0, 0, 116]], build: (k, far) => {
    const M = far ? 20 : 44, p = polar(M, (a) => 14.6 / Math.pow(Math.pow(Math.abs(Math.sin(a) * 0.86), 4) + Math.pow(Math.abs(Math.cos(a) * 1.06), 4), 0.25)), y1 = H(k) - 6, fh = 3.3, n = Math.round((y1 - 6.5) / fh), s = new Shell(k, () => p, 6.5, y1, { mat: 'curtain', tint: [0.46, 0.5, 0.5], lamp: 0.62, pane: 2.2, floor: (y1 - 6.5) / n }, far).skin(); const c: RGB = [0.87, 0.86, 0.82];
    for (let j = 0; j <= n; j += far ? 2 : 1) { const y = 6.5 + ((y1 - 6.5) * j) / n, out = p.map((q, i): XZ => { const a = (i / M) * TAU, l = Math.hypot(q[0], q[1]), e = 1.5 + 0.9 * Math.sin(2 * a + j * 0.26) + 0.35 * Math.sin(3 * a - j * 0.2); return [q[0] * (1 + e / l), q[1] * (1 + e / l)]; }), f = k.f;
      for (let i = 0; i < M; i++) { const a = out[i]!, b = out[(i + 1) % M]!, q = p[i]!, r = p[(i + 1) % M]!; f.face(k.S('paintB'), [[a[0], y - 0.14, a[1]], [b[0], y - 0.14, b[1]], [b[0], y + 0.26, b[1]], [a[0], y + 0.26, a[1]]], c); f.face(k.S('concreteB'), [[q[0], y - 0.14, q[1]], [r[0], y - 0.14, r[1]], [b[0], y - 0.14, b[1]], [a[0], y - 0.14, a[1]]], mul(c, 0.85)); f.face(k.S('concreteB'), [[a[0], y + 0.26, a[1]], [b[0], y + 0.26, b[1]], [r[0], y + 0.26, r[1]], [q[0], y + 0.26, q[1]]], mul(c, 0.7)); if (!far && j < n) { const g = (v: XZ, h: number): P3 => [v[0] * 0.992, y + h, v[1] * 0.992]; f.face(k.D('glassRail'), [g(a, 0.3), g(b, 0.3), g(b, 1.3), g(a, 1.3)], [1, 1, 1]); f.face(k.D('steel'), [g(a, 1.3), g(b, 1.3), g(b, 1.36), g(a, 1.36)], STEEL); } } }
    s.roof(); plant(k, p, y1 + 0.3, far, { w: 11, d: 7, h: 4.2, rim: 1.1, col: [0.8, 0.79, 0.76], crane: false }); } },
  // Deep white grid of frames
  'kule-alize': { foot: rect(-17, -15, 17, 15), hall: 8, col: WHITE, solids: [[19.4, 17.4, 0, 0, 100]], build: (k, far) => {
    const p = rect(-18.3, -16.3, 18.3, 16.3), y1 = H(k) - 5, s = new Shell(k, () => p, 8, y1, { mat: 'curtainSheer', tint: [0.36, 0.44, 0.48], lamp: 0.5, pane: 1.53, floor: (y1 - 8) / 23 }, far); s.skin().ribs(2, 1.05, 0.46, 'plaster', [0.93, 0.92, 0.89], { y1: y1 + 1.6, y0: 7.4 }); for (let y = 7.6; y < y1 + 1; y += s.floor) k.ring(p, [[0, y - 0.24], [0.98, y - 0.24], [0.98, y + 0.24], [0, y + 0.24]], 'plaster', [0.93, 0.92, 0.89]); plant(k, p, y1, far, { w: 15, d: 11, h: 3.8, rim: 0 }); } },
  // Hexagon with giant braces outside the glass
  'kule-bora': { foot: ngon(16.6, 6), slab: ngon(20.05, 6), hall: 11, col: DARK, board: 'BORA KULESİ', solids: [[18.6, 9, 0, 0, 172, 0], [18.6, 9, 0, 0, 172, 1.0472], [18.6, 9, 0, 0, 172, 2.0944]], build: (k, far) => {
    const R = 20, p = ngon(R, 6), y1 = H(k) - 9, s = new Shell(k, () => p, 11, y1, { tint: [0.3, 0.4, 0.5], lamp: 0.46 }, far); s.skin(); const o = k.S('steel'), c: RGB = [0.2, 0.22, 0.25], m = 4, h = (y1 + 3) / m, V = ngon(R + 0.9, 6), at = (i: number, y: number): P3 => [V[i % 6]![0], y, V[i % 6]![1]], beam = (a: P3, b: P3, r: number): void => k.rod(o, k.f, a, b, r, c, far ? 4 : 6);
    for (let i = 0; i < 6; i++) { beam(at(i, 0), at(i, y1 + 6), 0.75); for (let j = 0; j < m; j++) { const y = j * h, e = (i + j) % 2; beam(at(i, e ? y : y + h), at(i + 1, e ? y + h : y), 0.52); beam(at(i, y + h), at(i + 1, y + h), 0.42); } } s.blades(1, 0.16, 0.14, 'steel', STEEL); k.ring(ngon(R + 0.2, 6), [[0, y1 + 5.2], [0.9, y1 + 5.2], [0.9, y1 + 6.4], [0, y1 + 6.4], [0, y1 + 5.2]], 'steel', c); k.ring(ngon(R + 1.15, 6), [[0, y1 + 5.6], [0, y1 + 5.9]], 'lampPanel', [0.5, 0.75, 1], { ext: 2 }); plant(k, p, y1, far, { w: 13, d: 10, h: 5, rim: 0 }); helipad(k, 0, y1 + 9, 0, 8, far); } },
  // Curved sail with a sharp edge towards the city
  'kule-kuzey': { foot: polar(26, (a) => (Math.cos(a) > 0 ? 16.5 / Math.max(1, Math.abs(Math.sin(a)) * 1.02) * (1 - 0.32 * Math.cos(a) ** 2) : 15.5 / Math.max(0.94, 1 + 0.42 * Math.cos(a) ** 2))), hall: 9, col: WHITE, solids: [[19, 9.6, 0, 0, 92], [12, 9.6, 7, 0, 132], [5, 9.6, 15, 0, 160]], build: (k, far) => {
    const n = far ? 10 : 18, W = 21, top = H(k), f = k.f, rise = (x: number): number => { const t = (x + W) / (2 * W); return 62 + (top - 62) * (1 - Math.sqrt(Math.max(0, 1 - t * t))) ** 0.62; }, front = (x: number): number => 9.4 - 0.004 * (x - W) ** 2 * 1.4, back = (x: number): number => -11.6 * Math.sqrt(Math.max(0.02, 1 - ((x - 4) / 26) ** 2)), o = k.S('curtainSheer'), tint: RGB = [0.56, 0.72, 0.82], uv = (x: number, y: number, u = 0): XZ => [4000 + u + (x + W) / 1.5, (y - 9) / 3.9];
    const N = (g: (x: number) => number, x: number, s: number): P3 => unit([-s * (g(x + 0.2) - g(x - 0.2)) / 0.4, 0, s]);
    for (let i = 0; i < n; i++) { const a = -W + (2 * W * i) / n, b = -W + (2 * W * (i + 1)) / n, ya = rise(a), yb = rise(b);
      for (const [g, s, u] of [[front, 1, 0], [back, -1, 60]] as const) { const q: [number, number][] = s > 0 ? [[a, 9], [b, 9], [b, yb], [a, ya]] : [[b, 9], [a, 9], [a, ya], [b, yb]]; for (const c of [0, 1, 2, 0, 2, 3]) { const [x, y] = q[c]!, P = f.at([x, y, g(x)]), M = f.dir([x, y, 0], N(g, x, s)), t = uv(x, y, u); o.vert(P[0], P[1], P[2], M[0], M[1], M[2], t[0], t[1], ...tint, 0.4); } }
      f.face(k.S('metalB'), [[a, ya, front(a) + 0.5], [b, yb, front(b) + 0.5], [b, yb, back(b) - 0.5], [a, ya, back(a) - 0.5]], [0.72, 0.74, 0.76]); for (const [g, s] of [[front, 1], [back, -1]] as const) { const e = s * 0.5; f.face(k.S('paintB'), s > 0 ? [[a, ya - 1.4, g(a) + e], [b, yb - 1.4, g(b) + e], [b, yb, g(b) + e], [a, ya, g(a) + e]] : [[b, yb - 1.4, g(b) + e], [a, ya - 1.4, g(a) + e], [a, ya, g(a) + e], [b, yb, g(b) + e]], WHITE); }
      if (i % 2 === 0 || !far) for (const [g, s] of [[front, 1], [back, -1]] as const) k.rod(k.S('steel'), f, [a, 9, g(a) + s * 0.22], [a, ya, g(a) + s * 0.22], 0.12, STEEL, 4); f.face(k.S('paintB'), [[a, 9, back(a)], [b, 9, back(b)], [b, 9, front(b)], [a, 9, front(a)]], [0.74, 0.74, 0.73]); }
    for (const x of [-W, W]) { const y = rise(x), a = front(x) + 0.5, c = back(x) - 0.5, v: P3[] = [[x, 9, a], [x, 9, c], [x, y, c], [x, y, a]], t = v.map((q): XZ => [4120 + (a - q[2]) / 1.5, (q[1] - 9) / 3.9]); f.face(o, x > 0 ? v : [...v].reverse(), tint, 0.4, x > 0 ? t : [...t].reverse()); for (const z of [a - 0.3, c + 0.3]) f.box(k.S('paintB'), x - 0.35, 9, z - 0.35, x + 0.35, y, z + 0.35, WHITE, 'fblr'); } k.rod(k.S('lampPanel'), f, [W + 0.2, 9, front(W) + 0.4], [W + 0.2, top, front(W) + 0.4], 0.2, [0.7, 0.88, 1], 4); beacon(k, W - 0.6, top, 0); } },
  // Dark cylinder in front of a light slab
  'kule-ayaz': { foot: rect(-19, -15, 19, 15), hall: 8.5, col: WHITE, solids: [[21, 6.6, 0, -11, 128], [12.6, 11, 0, 5.4, 114]], build: (k, far) => {
    const p = rect(-21, -17.4, 21, -4.6), y1 = H(k) - 6, s = new Shell(k, () => p, 8.5, y1, { mat: 'curtainBand', tint: [0.5, 0.58, 0.6], lamp: 0.4 }, far); s.skin().ribs(1, 0.24, 0.09, 'paintB', WHITE, { only: (i) => i === 2 }); for (const x of [-21, 21]) k.f.box(k.S('plaster'), x - 0.5, 7.8, -17.9, x + 0.5, y1 + 2, -4.1, [0.92, 0.91, 0.88]); k.ring(p, [[0, y1 - 0.2], [0.5, y1], [0.5, y1 + 2], [-0.3, y1 + 2], [-0.3, y1]], 'plaster', [0.92, 0.91, 0.88]); plant(k, p, y1, far, { w: 18, d: 6, z: -11, h: 3.6, rim: 0 }); k.cap(p, 8.5, 'paintB', [0.75, 0.75, 0.74], { down: true });
    const c = shift(oval(far ? 18 : 32, 13, 13), 0, 4.4), h = H(k) - 20, d = new Shell(k, () => c, 8.5, h, { tint: [0.17, 0.24, 0.3], round: true, lamp: 0.52, pane: far ? 2.2 : 1.27 }, far); d.skin().blades(1, 0.2, 0.22, 'steel', [0.24, 0.26, 0.29]); k.cap(c, h, 'concreteB', [0.36, 0.36, 0.35]); k.cap(c, 8.5, 'paintB', [0.7, 0.7, 0.69], { down: true }); d.ribs(2, 0.3, 0.12, 'steel', [0.26, 0.28, 0.31], { y0: h, y1: h + 5 }); k.ring(c, [[0.1, h + 4.6], [0.5, h + 4.6], [0.5, h + 5.1], [0, h + 5.1]], 'steel', [0.26, 0.28, 0.31]); k.ring(c, [[0.52, h + 4.75], [0.52, h + 4.95]], 'lampPanel', [1, 0.82, 0.55], { ext: 2 }); } },
};

/** Lobby behind a row of columns, canopy with the name, steps and planters around the platform. */
function ground(k: Kit, q: Shape): void {
  const { foot: p, hall: h, col } = q, f = k.f, s: Skin = { mat: 'plaster', col: mul(col, 0.8), trim: col, frame: DARK, far: true }, W = Math.max(...p.map((v) => v[0])), D = Math.max(...p.map((v) => v[1])), inner = grow(p, -1.9), [fw, fd] = [k.l.foot[0] / 2, k.l.foot[1] / 2];
  k.ring(rect(-fw, -fd, fw, fd), [[0, k.low - 0.8], [0, 0], [-4, 0]], 'granite', [0.8, 0.8, 0.8]); k.cap(rect(-fw + 1, -fd + 1, fw - 1, fd - 1), -0.004, 'marbleB', [0.6, 0.6, 0.6]); k.solid(0, k.low - 0.8, 0, 0, fw, fd, 0, 'platform');
  k.block(inner, { floors: [{ h, o: { y: 0.05, w: 2.75, h: h - 1.5, d: 0.16, fill: 'shop', kind: 'office', lit: 2, bars: [1, 2] } }], bay: 3.05, skin: s, roof: false }); const slab = q.slab ?? grow(p, 1.4); k.cap(slab, h - 0.02, 'paintB', [0.72, 0.72, 0.71], { down: true }); k.cap(slab, h + 0.01, 'concreteB', [0.42, 0.42, 0.41]); k.ring(grow(p, -0.9), [[0.12, h - 0.05], [-0.12, h - 0.05]], 'lampPanel', [1, 0.93, 0.82], { ext: 2 });
  // Columns every six metres along the outline
  let run = 0; for (const { sf, len } of k.edges(p)) { for (let x = run; x < len - 0.4; x += 6) { const at = sf.sub(x, 0, -0.55); k.turn(k.S('paintB'), 0, 0, 0, [[0.52, 0], [0.52, h]], 14, mul(col, 0.85), { f: at }); k.solid(0, 0, h, 0, 0.48, 0.48, 0, 'pole', at); } run = (((run - len) % 6) + 6) % 6; }
  // Canopy and revolving door
  const c = f.sub(0, 0, D - 1.9); c.box(k.S('metalB'), -5.2, 4.3, -0.4, 5.2, 4.72, Math.min(6.4, fd - D + 6), DARK, 'flrtd'); c.box(k.S('lampPanel'), -4.6, 4.27, 0.6, 4.6, 4.3, 4.6, [1, 0.94, 0.84], 'd', 1, 2); k.turn(k.S('shopGlass'), 0, 0, 0.7, [[1.45, 0.05], [1.45, 2.9]], 16, [0.8, 0.86, 0.9], { f: c }); k.turn(k.S('steel'), 0, 2.9, 0.7, [[1.55, 0], [1.55, 0.34], [0, 0.34]], 16, STEEL, { f: c }); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; k.rod(k.S('steel'), c, [Math.sin(a) * 1.48, 0, 0.7 + Math.cos(a) * 1.48], [Math.sin(a) * 1.48, 2.9, 0.7 + Math.cos(a) * 1.48], 0.045, STEEL, 4); }
  if (q.board) k.board(c, q.board, 0, 4.76, 5.4, Math.min(6.4, fd - D + 6) - 0.14); k.solid(0, k.low, h, 0, Math.max(1, W - 3), Math.max(1, D - 3)); k.round(0, D - 1.2, 1.5, 0, 3); const out = fd - 0.02; k.steps(-6, 6, out, 0, k.g(0, out + 1), [0.66, 0.66, 0.65], { mat: 'granite' }); k.steps(-6, 6, out, 0, k.g(0, -out - 1), [0.66, 0.66, 0.65], { mat: 'granite', f: f.sub(0, 0, 0, Math.PI) });
}

export const skyscraper: Generator = (l, b, det, out) => {
  const k = new Kit(l, b, det, out, (_lo, hi) => hi + 0.12), q = SHAPES[l.id]; if (!q) throw new Error(`no shape for ${l.id}`); serial = Object.keys(SHAPES).indexOf(l.id) * 4; ground(k, q); q.build(k, false); for (const [hx, hz, x, z, h, yaw] of q.solids) k.solid(x, q.hall, Math.min(h, l.height), z, hx, hz, yaw ?? 0); k.poi();
};
export const farTower = (k: Kit): void => { const q = SHAPES[k.l.id]; if (!q) return; serial = Object.keys(SHAPES).indexOf(k.l.id) * 4; k.ring(grow(q.foot, -1), [[0, k.low - 1], [0, q.hall]], 'farRoof', [0.2, 0.22, 0.24]); q.build(k, true); };

