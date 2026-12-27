/** Building kit of the landmarks: plans as polygons, walls with real openings, mouldings, turned and lofted shapes. Worker-safe. */
import * as THREE from 'three';
import { Rng } from '../../core/rng';
import { CURB, coastField, heightAt, type Landmark } from '../plan';
import { Frame, type ChunkedBuilder, type P3, type RGB, type Soup } from '../meshBuilder';
import type { LandmarkOut } from '../landmarks';
import { boardUV, darkUV, interiorUV, windowUV, type NAMES, type ShopKind } from '../signs';

/** Point of a plan. Outlines run front left → front right → back right → back left: the outside is on the +z side of every edge. */
export type XZ = readonly [number, number];
export type Col = RGB | ((p: P3) => RGB);
export const TAU = Math.PI * 2;
export const mul = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
export const LEAD: RGB = [0.31, 0.35, 0.39], GOLD: RGB = [0.9, 0.68, 0.25], IRON: RGB = [0.05, 0.055, 0.06], BRONZE: RGB = [0.3, 0.19, 0.1], GLASS: RGB = [0.75, 0.8, 0.85];

/** Local frame whose faces take their UVs from local metres, so that neighbouring faces continue each other's texture. */
export class Fr extends Frame {
  /** Longest face along x; curved frames need short ones. */
  step = Infinity;
  at(q: P3): P3 { return this.p(q[0], q[1], q[2]); }
  dir(_q: P3, n: P3): P3 { return this.n(n[0], n[1], n[2]); }
  sub(x: number, y: number, z: number, yaw = 0): Fr { const p = this.at([x, y, z]); return new Fr(p[0], p[1], p[2], this.yaw + yaw); }
  /** Convex polygon, counter-clockwise from outside. */
  face(o: Soup, v: readonly P3[], col: Col, ext = 0, uv?: readonly XZ[]): void {
    let nx = 0, ny = 0, nz = 0; v.forEach((a, i) => { const b = v[(i + 1) % v.length]!; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); });
    const l = Math.hypot(nx, ny, nz); if (l < 1e-7) return; const n: P3 = [nx / l, ny / l, nz / l], ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
    const V = v.map((q, i) => ({ P: this.at(q), N: this.dir(q, n), c: typeof col === 'function' ? col(q) : col, t: uv ? uv[i]! : ay > ax && ay > az ? [q[0], -q[2]] : ax > az ? [q[2], q[1]] : [q[0], q[1]] }));
    const same = (a: P3, b: P3): boolean => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 1e-6;
    for (let i = 1; i + 1 < v.length; i++) { if (same(v[0]!, v[i]!) || same(v[i]!, v[i + 1]!) || same(v[0]!, v[i + 1]!)) continue; for (const j of [0, i, i + 1]) { const { P, N, c, t } = V[j]!; o.vert(P[0], P[1], P[2], N[0], N[1], N[2], t[0]!, t[1]!, c[0], c[1], c[2], ext); } }
  }
  override quad(o: Soup, a: P3, b: P3, c: P3, d: P3, uv: readonly [number, number, number, number], col: RGB = [1, 1, 1], ext = 0): void { this.face(o, [a, b, c, d], col, ext, [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]]); }
  /** Upright rectangle in the plane z, slightly oversized so that no light shows through the joints. */
  panel(o: Soup, x0: number, y0: number, x1: number, y1: number, col: Col, z = 0, ext = 0): void {
    if (x1 - x0 < 1e-4 || y1 - y0 < 1e-4) return; const n = Math.max(1, Math.ceil((x1 - x0) / this.step - 0.01)), e = 0.003;
    for (let i = 0; i < n; i++) { const a = x0 + ((x1 - x0) * i) / n - e, c = x0 + ((x1 - x0) * (i + 1)) / n + e; this.face(o, [[a, y0 - e, z], [c, y0 - e, z], [c, y1 + e, z], [a, y1 + e, z]], col, ext); }
  }
}
/** Frame wrapped around a vertical axis: x runs along the circumference, z points away from the axis. */
export class Bent extends Fr {
  constructor(private readonly base: Fr, private readonly r0: number, private readonly rad: (y: number) => number, step: number) { super(base.ox, base.oy, base.oz, base.yaw); this.step = step; }
  override at(q: P3): P3 { const a = q[0] / this.r0, r = this.rad(q[1]) + q[2]; return this.base.at([Math.sin(a) * r, q[1], Math.cos(a) * r]); }
  override dir(q: P3, n: P3): P3 { const a = q[0] / this.r0, c = Math.cos(a), s = Math.sin(a); return this.base.dir(q, [n[0] * c + n[2] * s, n[1], n[2] * c - n[0] * s]); }
}

/** Frame at a point of another one whose y axis points along the other's z: turned bodies lie down. */
export class Lay extends Fr {
  constructor(private readonly base: Fr, private readonly o: P3) { super(base.ox, base.oy, base.oz, base.yaw); }
  override at(q: P3): P3 { return this.base.at([this.o[0] + q[0], this.o[1] - q[2], this.o[2] + q[1]]); }
  override dir(q: P3, n: P3): P3 { return this.base.dir(q, [n[0], -n[2], n[1]]); }
}

export type Arch = 'flat' | 'seg' | 'round' | 'pointed';
const RISE: Record<Arch, number> = { flat: 0, seg: 0.16, round: 0.5, pointed: 0.64 };
/** Height of the arch over the springing line at x (−w/2 … w/2). */
const archY = (k: Arch, w: number, x: number): number => {
  const a = Math.min(w / 2, Math.abs(x)); if (k === 'flat') return 0; if (k === 'round') return Math.sqrt(Math.max(0, w * w / 4 - a * a));
  if (k === 'pointed') { const R = 0.66 * w, c = R - w / 2; return Math.sqrt(Math.max(0, R * R - (a + c) * (a + c))); }
  const s = 0.16 * w, R = (w * w / 4 + s * s) / (2 * s); return Math.sqrt(R * R - a * a) - (R - s);
};
const archLine = (k: Arch, w: number, n = w < 0.8 ? 4 : w < 2.2 ? 6 : 8): XZ[] => k === 'flat' ? [[-w / 2, 0], [w / 2, 0]] : Array.from({ length: n + 1 }, (_, i) => { const x = -Math.cos((Math.PI * i) / n) * w / 2; return [x, archY(k, w, x)] as XZ; });

/** One row of openings in a wall; heights are measured in the wall's own frame. */
export interface Open {
  y: number; w: number; /** Up to the springing line. */ h: number; arch?: Arch; /** Depth of the reveal. */ d?: number;
  fill?: 'win' | 'shop' | 'door' | 'open'; /** Curtains by number; −1 is dark glass. */ panes?: readonly number[]; kind?: ShopKind; /** 2 = always lit at night, undefined = some. */ lit?: number;
  /** Bays that have this opening. */ at?: (i: number) => boolean;
  /** Width of the surround, 0 = none. */ trim?: number; sill?: boolean; key?: boolean; /** Upright and horizontal glazing bars. */ bars?: readonly [number, number]; hood?: 'gable' | 'flat';
}
/** `far`: surrounds stay visible from a distance. */
export interface Skin { mat: string; col: RGB; trim: RGB; trimMat?: string; frame: RGB; far?: boolean }
/** One storey of a block: its openings with sills above its own floor, the order between the bays and the string course on top. */
export interface Floor { h: number; o?: Open | readonly Open[]; order?: 'half' | 'pil' | ((edge: number) => 'half' | 'pil' | undefined); r?: number; ledge?: number }
export interface Block {
  floors: readonly Floor[]; skin: Skin; /** Wanted width of a bay. */ bay: number; /** Blank wall at both ends of every side. */ margin?: number; y?: number; f?: Fr; plinth?: number; /** Projection and height. */ cor?: readonly [number, number];
  /** Height of the balustrade. */ bal?: number; urns?: boolean; /** Sides without balustrade. */ bare?: readonly number[]; roof?: boolean; /** Leaves out openings (o) and columns (o = null). */ keep?: (edge: number, bay: number, bays: number, floor: number, o: Open | null) => boolean;
}
export const rect = (x0: number, z0: number, x1: number, z1: number): XZ[] => [[x0, z1], [x1, z1], [x1, z0], [x0, z0]];
export const chamfer = (hw: number, hd: number, c: number): XZ[] => [[-hw + c, hd], [hw - c, hd], [hw, hd - c], [hw, -hd + c], [hw - c, -hd], [-hw + c, -hd], [-hw, -hd + c], [-hw, hd - c]];
export const ngon = (r: number, n: number, turn = 0): XZ[] => Array.from({ length: n }, (_, i) => { const a = ((i - 0.5) / n) * TAU + turn; return [Math.sin(a) * r, Math.cos(a) * r] as XZ; });
/** Outline moved outwards by d with mitred corners. */
export const grow = (p: readonly XZ[], d: number): XZ[] => {
  const n = p.length, N = p.map((a, i) => { const b = p[(i + 1) % n]!, x = b[0] - a[0], z = b[1] - a[1], l = Math.hypot(x, z); return [-z / l, x / l] as XZ; });
  return p.map((a, i) => { const u = N[(i + n - 1) % n]!, v = N[i]!, k = d / (1 + u[0] * v[0] + u[1] * v[1]); return [a[0] + (u[0] + v[0]) * k, a[1] + (u[1] + v[1]) * k]; });
};
/** Moulding profiles: [offset from the wall, height] from bottom to top. */
export type Prof = readonly XZ[];
export const cornice = (y: number, out: number, h: number): Prof => [[0, y], [out * 0.3, y + h * 0.12], [out * 0.35, y + h * 0.42], [out * 0.85, y + h * 0.58], [out, y + h * 0.66], [out, y + h * 0.9], [out * 0.92, y + h], [0, y + h * 1.04]];
export const band = (y: number, out: number, h: number): Prof => [[0, y], [out, y + h * 0.15], [out, y + h * 0.85], [0, y + h]];

export class Kit {
  readonly f: Fr; readonly r: Rng; /** Ground under the footprint, relative to the floor. */ readonly low: number;
  constructor(readonly l: Landmark, readonly b: ChunkedBuilder, readonly det: ChunkedBuilder, readonly out: LandmarkOut, floor?: (lo: number, hi: number) => number) {
    let lo = Infinity, hi = -Infinity, seed = 7; const f = new Frame(l.x, 0, l.z, l.yaw), [w, d] = l.foot; for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) { const p = f.p((i / 8 - 0.5) * w, 0, (j / 8 - 0.5) * d), h = heightAt(p[0], p[2]) + CURB; lo = Math.min(lo, h); hi = Math.max(hi, h); }
    for (const c of l.id) seed = (seed * 31 + c.charCodeAt(0)) >>> 0; this.r = new Rng(seed); const y = floor ? floor(lo, hi) : hi + 0.05; this.f = new Fr(l.x, y, l.z, l.yaw); this.low = lo - y;
  }
  /** Soups of the far and the near layer. */
  readonly S = (m: string): Soup => this.b.soup(this.l.x, this.l.z, this.swap[m] ?? m);
  readonly D = (m: string): Soup => this.det.soup(this.l.x, this.l.z, this.swap[m] ?? m);
  /** Material to use instead of another one: the veins of 'marbleB' turn a large white front grey. */
  readonly swap: Record<string, string> = {};
  /** Ground height at a local point, relative to the floor. */
  g(x: number, z: number): number { const p = this.f.p(x, 0, z); return heightAt(p[0], p[2]) + CURB - this.f.oy; }
  /** Local z of the shore in front of a local point. */
  shore(x: number, z: number): number { for (let k = z; k < z + 60; k += 0.25) { const p = this.f.p(x, 0, k); if (coastField(p[0], p[2]) > -0.1) return k; } return z + 60; }
  solid(x: number, y0: number, y1: number, z: number, hx: number, hz: number, yaw = 0, tag = 'building', f: Frame = this.f): void { if (!y0 && tag === 'building' && f === this.f) y0 = Math.min(0, this.low - 0.5); /* the base under the ground floor is solid too */ const p = f.p(x, (y0 + y1) / 2, z); this.out.colliders.push({ x: p[0], y: p[1], z: p[2], hx, hy: (y1 - y0) / 2, hz, yaw: f.yaw + yaw, tag }); }
  /** Round body: four crossed boxes. */
  round(x: number, z: number, r: number, y0: number, y1: number, tag = 'building'): void { for (let i = 0; i < 4; i++) this.solid(x, y0, y1, z, r * 0.95, r * 0.4, (i * Math.PI) / 4, tag); }
  poi(id = this.l.id, name = this.l.name, z = this.l.foot[1] / 2 + 3): void { const p = this.f.p(0, 0, z); this.out.pois.push({ id, name, x: p[0], z: p[2] }); }
  prop(id: string, x: number, z: number, yaw = 0, o: { y?: number; box?: P3; scale?: number } = {}): void {
    const y = o.y ?? this.g(x, z), p = this.f.p(x, y, z); this.out.props.push({ id, x: p[0], y: p[1], z: p[2], yaw: this.f.yaw + yaw, scale: o.scale }); if (o.box) this.solid(x, y, y + o.box[1] * 2, z, o.box[0], o.box[2], yaw, 'prop');
  }
  flag(x: number, z: number, h: number, y = this.g(x, z)): void { this.turn(this.S('metalB'), x, y, z, [[0.45, -0.6], [0.45, 0.25], [0.3, 0.32], [0.1, 0.36], [0.075, h], [0.12, h + 0.06], [0.1, h + 0.2], [0, h + 0.24]], 10, [0.82, 0.82, 0.82]); const p = this.f.p(x, y + h - 0.1, z); this.out.flags.push({ x: p[0], y: p[1], z: p[2], yaw: 0 }); this.solid(x, y, y + 3, z, 0.12, 0.12, 0, 'pole'); }

  // ---------------------------------------------------------------- Plans
  edges(p: readonly XZ[], f = this.f): { sf: Fr; len: number }[] { return p.map((a, i) => { const b = p[(i + 1) % p.length]!, x = b[0] - a[0], z = b[1] - a[1]; return { sf: f.sub(a[0], 0, a[1], Math.atan2(-z, x)), len: Math.hypot(x, z) }; }); }
  /** Runs a profile around an outline. */
  ring(p: readonly XZ[], prof: Prof, mat: string, col: Col, o: { f?: Fr; near?: boolean; ext?: number; skip?: readonly number[] } = {}): void {
    const f = o.f ?? this.f, s = o.near ? this.D(mat) : this.S(mat), n = p.length; let v = 0;
    for (let k = 0; k + 1 < prof.length; k++) {
      const [d0, y0] = prof[k]!, [d1, y1] = prof[k + 1]!, A = grow(p, d0), B = grow(p, d1), v1 = v + Math.hypot(d1 - d0, y1 - y0);
      for (let i = 0; i < n; i++) { if (o.skip?.includes(i)) continue; const j = (i + 1) % n, a = p[i]!, b = p[j]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = (q: XZ): number => ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / l, q = [A[i]!, A[j]!, B[j]!, B[i]!] as const;
        f.face(s, [[q[0][0], y0, q[0][1]], [q[1][0], y0, q[1][1]], [q[2][0], y1, q[2][1]], [q[3][0], y1, q[3][1]]], col, o.ext ?? 0, [[u(q[0]), v], [u(q[1]), v], [u(q[2]), v1], [u(q[3]), v1]]); }
      v = v1;
    }
  }
  /** Horizontal surface over an outline. */
  cap(p: readonly XZ[], y: number, mat: string, col: Col, o: { f?: Fr; down?: boolean; ext?: number; near?: boolean } = {}): void {
    const f = o.f ?? this.f, s = o.near ? this.D(mat) : this.S(mat), V = p.map((q) => new THREE.Vector2(q[0], q[1]));
    for (const t of THREE.ShapeUtils.triangulateShape(V, [])) { const [a, b, c] = t.map((i) => p[i]!) as [XZ, XZ, XZ], up = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) > 0; f.face(s, (up !== (o.down ?? false) ? [a, b, c] : [a, c, b]).map((q) => [q[0], y, q[1]] as P3), col, o.ext ?? 0); }
  }
  /** Hipped roof with its ridge along the longer side; `gable` closes the ends with walls instead. */
  hip(x0: number, z0: number, x1: number, z1: number, y: number, h: number, mat: string, col: RGB, o: { f?: Fr; gable?: RGB; gableMat?: string } = {}): void {
    const f = o.f ?? this.f, w = x1 - x0, d = z1 - z0, s = this.S(mat); if (d > w) { this.hip(-z1, x0, -z0, x1, y, h, mat, col, { ...o, f: f.sub(0, 0, 0, Math.PI / 2) }); return; }
    const m = (z0 + z1) / 2, e = o.gable ? 0 : Math.min(d / 2, w / 2 - 0.05), sl = Math.hypot(d / 2, h), a = x0 + e, c = x1 - e;
    f.face(s, [[x0, y, z1], [x1, y, z1], [c, y + h, m], [a, y + h, m]], col, 0, [[x0, 0], [x1, 0], [c, sl], [a, sl]]); f.face(s, [[x1, y, z0], [x0, y, z0], [a, y + h, m], [c, y + h, m]], col, 0, [[x1, 0], [x0, 0], [a, sl], [c, sl]]);
    const g = o.gable ? this.S(o.gableMat ?? 'plaster') : s, k = o.gable ?? col, es = Math.hypot(e, h);
    f.face(g, [[x1, y, z1], [x1, y, z0], [c, y + h, m]], k, 0, o.gable ? undefined : [[z1, 0], [z0, 0], [m, es]]); f.face(g, [[x0, y, z0], [x0, y, z1], [a, y + h, m]], k, 0, o.gable ? undefined : [[z0, 0], [z1, 0], [m, es]]);
  }

  // ---------------------------------------------------------------- Walls
  /** Wall from x0 to x1 with n equal bays; every bay holds the openings whose `at` accepts it. */
  wall(sf: Fr, x0: number, x1: number, y0: number, y1: number, n: number, rows: readonly Open[], s: Skin): void {
    const o = this.S(s.mat), w = (x1 - x0) / n, col: Col = (q) => mul(s.col, 0.8 + 0.2 * Math.min(1, Math.max(0, q[1] / 3)));
    for (let i = 0; i < n; i++) {
      const a = x0 + i * w, c = a + w, m = a + w / 2; let top = y0;
      for (const q of rows.filter((e) => !e.at || e.at(i)).sort((e, g) => e.y - g.y)) { const yb = q.y + q.h + RISE[q.arch ?? 'flat'] * q.w; sf.panel(o, a, top, c, q.y, col); sf.panel(o, a, q.y, m - q.w / 2, yb, col); sf.panel(o, m + q.w / 2, q.y, c, yb, col); this.opening(sf, m, q, s, col); top = yb; }
      sf.panel(o, a, top, c, y1, col);
    }
  }
  /** Wall around a drum with radius rad(y); bay n/2 faces the front. */
  drum(f: Fr, rad: (y: number) => number, y0: number, y1: number, n: number, rows: readonly Open[], s: Skin, seg = 40): void { const r = rad(y0), L = TAU * r; this.wall(new Bent(f, r, rad, L / Math.max(seg, n)), -L / 2 - L / n / 2, L / 2 - L / n / 2, y0, y1, n, rows, s); }
  /** Storeys around an outline: openings per bay, orders between the bays, string courses, cornice, balustrade. Returns the height of the roof slab. */
  block(p: readonly XZ[], q: Block): number {
    const y0 = q.y ?? 0, H = q.floors.reduce((a, e) => a + e.h, y0), s = q.skin, T = s.trimMat ?? 'marbleB', E = this.edges(p, q.f); let Y = y0; const rows: { o: Open; e: number }[] = [];
    if (q.plinth !== undefined && y0 <= 0) this.ring(p, [[q.plinth, this.low - 0.8], [q.plinth, y0 - 0.06], [0, y0]], 'stone', mul(s.col, 0.72), { f: q.f });
    q.floors.forEach((e, k) => { if (e.o) for (const o of Array.isArray(e.o) ? e.o as Open[] : [e.o as Open]) rows.push({ o: { ...o, y: o.y + Y }, e: k }); Y += e.h; if (k < q.floors.length - 1 && e.ledge !== 0) this.ring(p, band(Y - 0.14, e.ledge ?? 0.16, 0.3), T, s.trim, { f: q.f }); });
    E.forEach(({ sf, len }, e) => {
      const m = q.margin ?? 0, n = len < q.bay * 0.62 ? 0 : Math.max(1, Math.round((len - 2 * m) / q.bay)), w = n ? (len - 2 * m) / n : 0, ground = (x: number): number => { const a = sf.at([x, 0, 0.3]); return heightAt(a[0], a[2]) + CURB - sf.oy; };
      if (!n) { this.wall(sf, 0, len, y0, H, 1, [], s); return; } if (m) for (const [a, c] of [[0, m], [len - m, len]] as const) this.wall(sf, a, c, y0, H, 1, [], s);
      this.wall(sf, m, len - m, y0, H, n, rows.map(({ o, e: k }) => ({ ...o, at: (i: number) => (!o.at || o.at(i)) && (q.keep?.(e, i, n, k, o) ?? true) && ground(m + (i + 0.5) * w) < o.y + 0.12 })), s); let y = y0;
      q.floors.forEach((g, k) => { const kind = typeof g.order === 'function' ? g.order(e) : g.order; if (kind) for (let j = 0; j <= n; j++) { const x = Math.min(len - 0.45, Math.max(0.45, m + j * w)); if (q.keep && !q.keep(e, Math.min(n - 1, j), n, k, null)) continue; const r = g.r ?? 0.27; if (kind === 'half') this.column(x, y + 0.02, 0.02, g.h - 0.2, r, s.trim, { f: sf, half: true }); else this.pilaster(sf, x, y + 0.02, y + g.h - 0.16, r * 2.4, 0.14, s.trim, T); } y += g.h; });
      if (q.bal && !q.bare?.includes(e)) this.balustrade(sf, 0.5, len - 0.5, H + (q.cor?.[1] ?? 0), q.bal, s.trim, Math.max(1, Math.round(n / 2) * 2), q.urns);
    });
    if (q.cor) this.ring(p, cornice(H - 0.1, q.cor[0], q.cor[1]), T, s.trim, { f: q.f }); const top = H + (q.cor?.[1] ?? 0) - 0.12; if (q.roof !== false) this.cap(p, top, 'lead', mul(LEAD, 0.85), { f: q.f }); return top;
  }
  /** Hole with reveals, filling and surround; the wall around it up to the crown of the arch belongs to it. */
  private opening(sf: Fr, m: number, q: Open, s: Skin, col: Col): void {
    const k = q.arch ?? 'flat', { w, h, y } = q, ys = y + h, yb = ys + RISE[k] * w, line = archLine(k, w), d = q.d ?? 0.25, o = this.S(s.mat), hw = w / 2, dark: Col = (p) => mul(typeof col === 'function' ? col(p) : col, 0.72), fill = q.fill ?? 'win', t = q.trim ?? 0, p = 0.07 + t * 0.12, front = t > 0 ? p : 0;
    const path: XZ[] = [[-hw, -h], ...line, [hw, -h]];
    for (let i = 0; i + 1 < line.length; i++) { const a = line[i]!, c = line[i + 1]!; if (k !== 'flat') sf.face(o, [[m + a[0], ys + a[1], 0], [m + c[0], ys + c[1], 0], [m + c[0], yb, 0], [m + a[0], yb, 0]], col); }
    for (let i = 0; i + 1 < path.length; i++) { const a = path[i]!, c = path[i + 1]!; sf.face(o, [[m + a[0], ys + a[1], -d], [m + c[0], ys + c[1], -d], [m + c[0], ys + c[1], front], [m + a[0], ys + a[1], front]], dark); }
    if (y > 0.02 && !(fill === 'open' && q.sill === false)) sf.face(o, [[m - hw, y, 0], [m + hw, y, 0], [m + hw, y, -d], [m - hw, y, -d]], col);
    const lit = q.lit ?? (this.r.chance(0.7) ? this.r.range(0.05, 0.6) : 0), pane = (mat: string, uv: readonly [number, number, number, number], c: RGB, e: number): void => sf.quad(this.S(mat), [m - hw, y, -d], [m + hw, y, -d], [m + hw, yb, -d], [m - hw, yb, -d], uv, c, e);
    if (fill === 'win') { const n = this.r.pick(q.panes ?? [3, 5, 7, 11, 13]); pane('glassWin', n < 0 ? darkUV : windowUV(n), GLASS, lit); } else if (fill === 'shop') pane('shopGlass', interiorUV(q.kind ?? 'cafe', w, yb - y, Math.abs(m * 0.37) % 1), [0.85, 0.9, 0.95], lit); else if (fill === 'door') this.leaves(sf, m, y, w, yb - y, -d, s.frame);
    if (fill === 'win' || fill === 'shop') { const [v, z] = q.bars ?? [1, 1], F = this.D('frame'), b = 0.035, z0 = -d + 0.005, z1 = -d + 0.07, T = (x: number): number => ys + archY(k, w, x);
      for (let i = 0; i <= v + 1; i++) { const x = -hw + (w * i) / (v + 1), a = Math.max(-hw, x - b), c = Math.min(hw, x + b); sf.box(F, m + a, y, z0, m + c, T(x) - (i % (v + 1) ? 0 : 0.01), z1, s.frame, 'f'); }
      for (let i = 0; i <= z + 1; i++) { const Y = y + (h * i) / (z + 1); sf.box(F, m - hw, Y - (i ? b : 0), z0, m + hw, Y + (i ? b : 2 * b), z1, s.frame, 'f'); } }
    if (t > 0) { // surround standing out from the wall
      const T = s.far && w > 2 ? this.S(s.trimMat ?? 'marbleB') : this.D(s.trimMat ?? 'marbleB'), R = RISE[k] * w, ou = path.map(([a, c]) => [a * (hw + t) / hw, c <= 0 ? (k === 'flat' && c === 0 ? t : c) : c * (R + t) / R] as XZ);
      for (let i = 0; i + 1 < path.length; i++) { const a = path[i]!, c = path[i + 1]!, A = ou[i]!, C = ou[i + 1]!, v = (g: XZ, z: number): P3 => [m + g[0], ys + g[1], z]; sf.face(T, [v(a, p), v(c, p), v(C, p), v(A, p)], s.trim); sf.face(T, [v(A, p), v(C, p), v(C, 0), v(A, 0)], s.trim); }
      if (q.sill !== false && y > 0.3) sf.box(T, m - hw - t * 1.4, y - 0.16, 0, m + hw + t * 1.4, y, p + 0.08, s.trim, 'flrtd');
      if (q.key) { const u = Math.max(0.12, t * 0.7); sf.face(T, [[m - u * 0.8, yb - 0.05, p + 0.06], [m + u * 0.8, yb - 0.05, p + 0.06], [m + u * 1.25, yb + t * 1.5, p + 0.06], [m - u * 1.25, yb + t * 1.5, p + 0.06]], s.trim); sf.box(T, m - u, yb, 0, m + u, yb + t * 1.5, p + 0.05, s.trim, 'lrtd'); }
      if (q.hood) { const Y = yb + t + 0.12, X = hw + t * 1.7, z = p + 0.16; sf.box(T, m - X, Y, 0, m + X, Y + 0.14, z, s.trim, 'flrtd'); if (q.hood === 'gable') { const H = X * 0.42; sf.face(T, [[m - X, Y + 0.14, z - 0.06], [m + X, Y + 0.14, z - 0.06], [m, Y + 0.14 + H, z - 0.06]], s.trim); sf.face(T, [[m, Y + 0.14 + H, z - 0.06], [m + X, Y + 0.14, z - 0.06], [m + X, Y + 0.14, 0], [m, Y + 0.14 + H, 0]], s.trim); sf.face(T, [[m, Y + 0.14 + H, z - 0.06], [m, Y + 0.14 + H, 0], [m - X, Y + 0.14, 0], [m - X, Y + 0.14, z - 0.06]], s.trim); } }
    }
  }
  /** Double door with raised panels. */
  leaves(sf: Fr, m: number, y: number, w: number, h: number, z: number, col: RGB): void {
    sf.quad(this.S('wood'), [m - w / 2, y, z], [m + w / 2, y, z], [m + w / 2, y + h, z], [m - w / 2, y + h, z], [0, 0, w, h], col); const o = this.D('wood'), n = h > 2.6 ? 4 : 3;
    for (const s of [-1, 1]) { const a = m + (s < 0 ? -w / 2 + 0.1 : 0.08), c = m + (s < 0 ? -0.08 : w / 2 - 0.1); for (let i = 0; i < n; i++) sf.box(o, a, y + 0.12 + (i * (h - 0.1)) / n, z, c, y + ((i + 1) * (h - 0.1)) / n, z + 0.045, mul(col, 1.15), 'flrtd'); this.rod(this.D('gold'), sf, [m + s * 0.13, y + 1, z + 0.09], [m + s * 0.13, y + 1.35, z + 0.09], 0.02, GOLD, 5); }
    sf.box(o, m - 0.03, y, z, m + 0.03, y + h, z + 0.06, mul(col, 0.8), 'flr');
  }
  /** Free-standing arcade of thickness t: both faces, open arches. */
  arcade(sf: Fr, x0: number, x1: number, y0: number, y1: number, n: number, q: Open, s: Skin, t: number): void { this.wall(sf, x0, x1, y0, y1, n, [{ ...q, fill: 'open', d: t }], s); const back = sf.sub(0, 0, -t, Math.PI); this.wall(back, -x1, -x0, y0, y1, n, [{ ...q, fill: 'open', d: 0.001, trim: 0 }], s); }
  board(sf: Fr, name: (typeof NAMES)[number], m: number, y: number, w: number, z = 0): void { const h = w / 6; sf.box(this.S('frame'), m - w / 2 - 0.08, y - 0.08, z, m + w / 2 + 0.08, y + h + 0.08, z + 0.1, [0.12, 0.09, 0.05], 'flrtd'); sf.quad(this.S('board'), [m - w / 2, y, z + 0.11], [m + w / 2, y, z + 0.11], [m + w / 2, y + h, z + 0.11], [m - w / 2, y + h, z + 0.11], boardUV(name), [1, 1, 1], 2); }

  // ---------------------------------------------------------------- Round and free shapes
  /** Turned body from a [radius, height] profile; edges sharper than about 30° stay crisp. */
  turn(o: Soup, x: number, y: number, z: number, prof: readonly XZ[], seg: number, col: Col, q: { f?: Fr; a0?: number; a1?: number; ext?: number; seam?: number } = {}): void {
    const f = q.f ?? this.f, a0 = q.a0 ?? 0, a1 = q.a1 ?? TAU, R = Math.max(...prof.map((p) => p[0])), N = prof.slice(1).map((p, i) => { const e = prof[i]!, r = p[0] - e[0], h = p[1] - e[1], l = Math.hypot(r, h) || 1; return [h / l, -r / l] as XZ; }); let v = 0;
    for (let k = 0; k < N.length; k++) {
      const A = prof[k]!, B = prof[k + 1]!, n = N[k]!, near = (m?: XZ): XZ => { if (!m || m[0] * n[0] + m[1] * n[1] < 0.86) return n; const s = Math.hypot(m[0] + n[0], m[1] + n[1]); return [(m[0] + n[0]) / s, (m[1] + n[1]) / s]; }, nA = near(N[k - 1]), nB = near(N[k + 1]), v1 = v + Math.hypot(B[0] - A[0], B[1] - A[1]);
      for (let i = 0; i < seg; i++) {
        const t0 = a0 + ((a1 - a0) * i) / seg, t1 = a0 + ((a1 - a0) * (i + 1)) / seg, m = q.seam && i % 2 ? 1 - q.seam : 1;
        const P = (t: number, p: XZ, nn: XZ, V: number): void => { const s = Math.sin(t), c = Math.cos(t), l: P3 = [x + s * p[0], y + p[1], z + c * p[0]], w = f.at(l), d = f.dir(l, [s * nn[0], nn[1], c * nn[0]]), k2 = typeof col === 'function' ? col(l) : col; o.vert(w[0], w[1], w[2], d[0], d[1], d[2], t * R, V, k2[0] * m, k2[1] * m, k2[2] * m, q.ext ?? 0); };
        if (A[0] > 1e-3) { P(t0, A, nA, v); P(t1, A, nA, v); P(t1, B, nB, v1); } if (B[0] > 1e-3) { P(t0, A, nA, v); P(t1, B, nB, v1); P(t0, B, nB, v1); }
      }
      v = v1;
    }
  }
  /** Smooth surface through a grid of local points; rows are seen from outside with i to the right and j upwards. */
  surf(o: Soup, g: readonly (readonly P3[])[], col: Col, q: { f?: Fr; wrap?: boolean; ext?: number; both?: boolean; /** Texture from above instead of from the side. */ flat?: boolean } = {}): void {
    const f = q.f ?? this.f, n = g.length, m = g[0]!.length, at = (i: number, j: number): P3 => g[q.wrap ? (i + n) % n : Math.max(0, Math.min(n - 1, i))]![Math.max(0, Math.min(m - 1, j))]!;
    const nor = (i: number, j: number): P3 => { const a = at(i - 1, j), b = at(i + 1, j), c = at(i, j - 1), d = at(i, j + 1), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const, v = [d[0] - c[0], d[1] - c[1], d[2] - c[2]] as const, k: P3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...k); if (l > 1e-9) return [k[0] / l, k[1] / l, k[2] / l];
      const w = j ? -1 : 1, p = at(i, j), e = at(i, j + w), h = at(i + 1, j + w), s = [e[0] - p[0], e[1] - p[1], e[2] - p[2]] as const, t = [h[0] - p[0], h[1] - p[1], h[2] - p[2]] as const; return unit([w * (s[2] * t[1] - s[1] * t[2]), w * (s[0] * t[2] - s[2] * t[0]), w * (s[1] * t[0] - s[0] * t[1])]); }; // tip of a closed end
    const NN = Array.from({ length: q.wrap ? n + 1 : n }, (_, i) => Array.from({ length: m }, (_, j) => nor(i, j)));
    const put = (i: number, j: number, s: number): void => { const l = at(i, j), w = f.at(l), d = f.dir(l, NN[i]![j]!), c = typeof col === 'function' ? col(l) : col; o.vert(w[0], w[1], w[2], d[0] * s, d[1] * s, d[2] * s, q.flat ? l[0] : l[0] + l[2], q.flat ? l[2] : l[1], c[0], c[1], c[2], q.ext ?? 0); };
    for (let i = 0; i < (q.wrap ? n : n - 1); i++) for (let j = 0; j + 1 < m; j++) { for (const [a, c] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) put(i + a, j + c, 1); if (q.both) for (const [a, c] of [[0, 0], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1]] as const) put(i + a, j + c, -1); }
  }
  /** Tube along local points with a varying radius (x and y half axes), closed ends. */
  tube(o: Soup, f: Fr, pts: readonly P3[], r: (t: number) => number | XZ, seg: number, col: Col): void {
    const n = pts.length, rings: P3[][] = Array.from({ length: seg }, () => []); let u: P3 = [1, 0, 0];
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(n - 1, i + 1)]!, d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); if (!i) u = Math.abs(d[0]) > 0.9 ? [0, 0, 1] : [1, 0, 0];
      const k = u[0] * d[0] + u[1] * d[1] + u[2] * d[2]; u = unit([u[0] - d[0] * k, u[1] - d[1] * k, u[2] - d[2] * k]); const v: P3 = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]], q = r(n > 1 ? i / (n - 1) : 0), [ra, rb] = typeof q === 'number' ? [q, q] : q;
      for (let s = 0; s < seg; s++) { const t = (s / seg) * TAU, c = Math.cos(t) * ra, e = Math.sin(t) * rb; if (!i) rings[s]!.push(p); rings[s]!.push([p[0] + u[0] * c + v[0] * e, p[1] + u[1] * c + v[1] * e, p[2] + u[2] * c + v[2] * e]); if (i === n - 1) rings[s]!.push(p); }
    });
    this.surf(o, rings, col, { f, wrap: true });
  }
  /** Round bar without ends. */
  rod(o: Soup, f: Fr, a: P3, b: P3, r: number, col: RGB, seg = 6, r1 = r): void {
    const d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), u = unit(Math.abs(d[1]) > 0.9 ? [d[1], -d[0], 0] : [d[2], 0, -d[0]]), v: P3 = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const P = (i: number, e: 0 | 1): void => { const t = (i / seg) * TAU, c = Math.cos(t), s = Math.sin(t), n: P3 = [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s], q = e ? b : a, k = e ? r1 : r, w = f.at([q[0] + n[0] * k, q[1] + n[1] * k, q[2] + n[2] * k]), N = f.dir(q, n); o.vert(w[0], w[1], w[2], N[0], N[1], N[2], i * 0.2, e * l, col[0], col[1], col[2]); };
    for (let i = 0; i < seg; i++) { P(i, 0); P(i + 1, 0); P(i + 1, 1); P(i, 0); P(i + 1, 1); P(i, 1); }
  }

  // ---------------------------------------------------------------- Parts
  /** Column with base and capital; `half` engages it in the wall behind (−z). */
  column(x: number, y: number, z: number, h: number, r: number, col: RGB, o: { f?: Fr; half?: boolean; seg?: number; near?: boolean; mat?: string } = {}): void {
    const s = o.near ? this.D(o.mat ?? 'marbleB') : this.S(o.mat ?? 'marbleB'), f = o.f ?? this.f, k = r * 1.45; f.box(s, x - k, y, o.half ? z : z - k, x + k, y + r * 0.6, z + k, col, o.half ? 'flrt' : 'fblrt'); f.box(s, x - k, y + h - r * 0.55, o.half ? z : z - k, x + k, y + h, z + k, col, o.half ? 'flrtd' : 'fblrtd');
    this.turn(s, x, y, z, o.half || r < 0.3 ? [[r * 1.4, r * 0.6], [r * 1.02, r * 1.2], [r * 0.9, h - r * 2], [r * 1.38, h - r * 0.55]] : [[r * 1.35, r * 0.6], [r * 1.4, r * 0.95], [r * 1.04, r * 1.25], [r * 0.87, h - r * 2.3], [r * 1.35, h - r * 0.9], [r * 1.4, h - r * 0.55]], o.seg ?? (o.half ? 4 : r < 0.3 ? 6 : 10), col, { f, ...(o.half ? { a0: -Math.PI / 2, a1: Math.PI / 2 } : {}) });
  }
  /** Flat pilaster with base and capital on the plane z = 0. */
  pilaster(sf: Fr, m: number, y0: number, y1: number, w: number, p: number, col: RGB, mat = 'marbleB'): void { const o = this.S(mat), h = w / 2; sf.box(o, m - h, y0 + 0.35, 0, m + h, y1 - 0.3, p, col, 'flr'); sf.box(o, m - h - 0.07, y0, 0, m + h + 0.07, y0 + 0.35, p + 0.07, col, 'flrt'); sf.box(o, m - h - 0.13, y1 - 0.3, 0, m + h + 0.13, y1, p + 0.13, col, 'flrtd'); }
  /** Stone balustrade: posts and rails in the far layer, balusters near by. */
  balustrade(sf: Fr, x0: number, x1: number, y: number, h: number, col: RGB, posts: number, urns = false): void {
    const o = this.S('marbleB'), t = 0.15, d = this.D('marbleB'), z0 = -0.5, w = (x1 - x0) / posts; sf.box(o, x0, y, z0 - t, x1, y + 0.18, z0 + t, col, 'fbt'); sf.box(o, x0, y + h - 0.16, z0 - t, x1, y + h, z0 + t, col, 'fbtd');
    for (let i = 0; i <= posts; i++) { const x = x0 + i * w; sf.box(o, x - 0.24, y, z0 - 0.24, x + 0.24, y + h + 0.06, z0 + 0.24, col, 'fblrt'); if (urns) this.turn(o, x, y + h + 0.06, z0, [[0.12, 0], [0.33, 0.62], [0.12, 0.88], [0, 1.12]], 5, col, { f: sf }); }
    for (let i = 0; i < posts; i++) { const n = Math.floor((w - 0.5) / 0.44); for (let j = 0; j < n; j++) { const x = x0 + i * w + 0.25 + ((j + 0.5) * (w - 0.5)) / n; this.turn(d, x, y + 0.18, z0, [[0.05, 0], [0.1, (h - 0.34) * 0.35], [0.05, h - 0.34]], 4, col, { f: sf }); } }
  }
  /** Iron railing along local points: near layer, top rail in the far layer. */
  rail(p: readonly P3[], h: number, col: RGB, o: { f?: Fr; gap?: number; solid?: boolean; closed?: boolean } = {}): void {
    const f = o.f ?? this.f, d = this.D('iron'), pts = o.closed ? [...p, p[0]!] : p;
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i]!, b = pts[i + 1]!, l = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(l / (o.gap ?? 0.16))), at = (t: number, y: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + y, a[2] + (b[2] - a[2]) * t];
      this.rod(this.S('iron'), f, at(0, h), at(1, h), 0.035, col, 5); this.rod(d, f, at(0, 0.12), at(1, 0.12), 0.02, col, 4); this.rod(this.S('iron'), f, at(0, 0), at(0, h), 0.035, col, 5);
      for (let j = 1; j < n; j++) this.rod(d, f, at(j / n, 0.12), at(j / n, h), 0.011, col, 3);
      if (o.solid) { const m = at(0.5, 0); this.solid(m[0], m[1] - 0.2, m[1] + h + 0.3, m[2], l / 2, 0.08, Math.atan2(-(b[2] - a[2]), b[0] - a[0]), 'fence', f); }
    }
  }
  /** Flight of steps going down along +z from floor y0 at z0 to about y1; returns the z of its foot. */
  steps(x0: number, x1: number, z0: number, y0: number, y1: number, col: RGB, o: { f?: Fr; run?: number; mat?: string } = {}): number {
    const f = o.f ?? this.f, run = o.run ?? 0.36, n = Math.max(1, Math.ceil((y0 - y1) / 0.17)), h = (y0 - y1) / n, s = this.S(o.mat ?? 'marbleB');
    for (let i = 0; i < n; i++) { const t = y0 - h * i, z = z0 + i * run; const v = -i * (h + run), W = x1 - x0; f.box(s, x0, y1 - 0.4, z, x1, t, z + run, col, 'lr'); f.quad(s, [x0, t, z + run], [x1, t, z + run], [x1, t, z], [x0, t, z], [0, v - run, W, v], col); f.quad(s, [x0, t - h - 0.02, z + run], [x1, t - h - 0.02, z + run], [x1, t, z + run], [x0, t, z + run], [0, v - run - h, W, v - run], mul(col, 0.9)); this.solid((x0 + x1) / 2, t - 0.6, t, z + run / 2, (x1 - x0) / 2, run / 2, 0, 'platform', f); }
    return z0 + n * run;
  }
  /** Lead dome with seams. */
  dome(x: number, y: number, z: number, r: number, k = 0.9, seg = 28, col: RGB = LEAD, f = this.f): void { const n = seg > 20 ? 6 : 4; this.turn(this.S('lead'), x, y, z, [[r * 1.05, 0], [r * 1.05, r * 0.05], ...Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI / 2; return [Math.cos(a) * r + (i === n ? 0 : 0.001), r * 0.06 + Math.sin(a) * r * k] as XZ; })], seg, col, { f, seam: 0.07 }); }
  /** Gilt finial with balls and a crescent; h ≈ total height. */
  finial(x: number, y: number, z: number, h: number, crescent = true, f = this.f): void {
    const o = this.S('gold'), r = h * 0.1; this.turn(o, x, y, z, [[r * 0.6, 0], [r * 0.25, h * 0.12], [r, h * 0.24], [r * 0.25, h * 0.36], [r * 0.75, h * 0.46], [r * 0.2, h * 0.56], [r * 0.2, h * 0.7]], 6, GOLD, { f }); if (!crescent) { this.turn(o, x, y, z, [[r * 0.2, h * 0.7], [0, h]], 6, GOLD, { f }); return; }
    const R = h * 0.14, c = y + h * 0.7 + R, ring: P3[] = Array.from({ length: 9 }, (_, i) => { const a = 0.55 + ((TAU - 1.1) * i) / 8; return [x + Math.sin(a) * R, c + Math.cos(a) * R, z]; }); this.tube(o, f, ring, (t) => Math.sin(Math.PI * t) * h * 0.035 + 0.004, 4, GOLD);
  }
  /** Curved gable: face, raised rim, lead cover. */
  lunette(sf: Fr, m: number, y: number, w: number, h: number, t: number, s: Skin): void {
    const n = 14, P = (k: number, i: number): XZ => { const a = Math.PI * (1 - i / n); return [m + Math.cos(a) * (w / 2) * k, y + Math.pow(Math.sin(a), 0.8) * h * k]; }, V = (q: XZ, z: number): P3 => [q[0], q[1], z], T = this.S(s.trimMat ?? 'marbleB'), i0 = 1 - 0.55 / Math.max(h, 1.6);
    sf.face(this.S(s.mat), Array.from({ length: n + 1 }, (_, i) => V(P(1, n - i), 0)), s.col); sf.face(this.S(s.mat), Array.from({ length: n + 1 }, (_, i) => V(P(1, i), -t)), s.col);
    for (let i = 0; i < n; i++) { const a = P(1.04, i), c = P(1.04, i + 1), e = P(i0, i), g = P(i0, i + 1); sf.face(T, [V(e, 0.22), V(g, 0.22), V(c, 0.22), V(a, 0.22)], s.trim); sf.face(T, [V(e, 0), V(g, 0), V(g, 0.22), V(e, 0.22)], mul(s.trim, 0.8)); sf.face(this.S('lead'), [V(a, 0.22), V(c, 0.22), V(c, -t), V(a, -t)], LEAD); }
  }
  /** Round plate on a wall; as a window it takes the dark pane of the atlas, metres would hit some curtain or other. */
  disc(sf: Fr, m: number, y: number, r: number, z: number, mat: string, col: RGB, ext = 0, n = 28): void {
    const ang = Array.from({ length: n }, (_, i) => (-i / n) * TAU), [u0, v0, u1, v1] = darkUV;
    sf.face(this.S(mat), ang.map((a) => [m + Math.sin(a) * r, y + Math.cos(a) * r, z] as P3), col, ext, mat === 'glassWin' ? ang.map((a): XZ => [(u0 + u1) / 2 + (Math.sin(a) * (u1 - u0)) / 2.1, (v0 + v1) / 2 + (Math.cos(a) * (v1 - v0)) / 2.1]) : undefined);
  }
  clock(sf: Fr, m: number, y: number, r: number, z: number): void {
    const F = this.S('frame'), ink: RGB = [0.03, 0.03, 0.04]; this.disc(sf, m, y, r * 1.14, z, 'frame', [0.25, 0.18, 0.08]); this.disc(sf, m, y, r, z + 0.03, 'lampPanel', [0.86, 0.84, 0.76], 2);
    const hand = (a: number, l: number, w: number, r0 = -0.12): void => { const c = Math.cos(a), q = Math.sin(a), v = (u: number, t: number): P3 => [m + (q * t + c * u) * r, y + (c * t - q * u) * r, z + 0.05]; sf.face(F, [v(-w, r0), v(w, r0), v(w * 0.5, l), v(-w * 0.5, l)], ink); }; for (let i = 0; i < 12; i++) hand((i / 12) * TAU, 0.92, i % 3 ? 0.025 : 0.045, 0.74); const p = sf.p(m, y, z + 0.055); this.out.clocks.push({ x: p[0], y: p[1], z: p[2], yaw: sf.yaw, r });
  }
  /** Roof window standing on a slope; z = 0 is its front. */
  dormer(sf: Fr, m: number, y: number, w: number, h: number, depth: number, s: Skin, mat = 'lead', col: RGB = LEAD): void {
    const a = m - w / 2, c = m + w / 2, H = y + h, o = this.S(s.mat), g = w * 0.36; this.wall(sf, a, c, y, H, 1, [{ y: y + 0.25, w: w * 0.6, h: h * 0.62, arch: 'seg', d: 0.12, trim: 0.1, panes: [3, 5] }], s); sf.box(o, a, y - 0.5, -depth, c, H, 0, s.col, 'lr'); sf.face(o, [[a, H, 0], [c, H, 0], [m, H + g, 0]], s.col);
    for (const q of [-1, 1]) { const e = m + q * (w / 2 + 0.18), v: P3[] = [[e, H - 0.12, 0.2], [m, H + g + 0.08, 0.2], [m, H + g + 0.08, -depth - w * 0.4], [e, H - 0.12, -depth]]; sf.face(this.S(mat), q > 0 ? [v[0]!, v[3]!, v[2]!, v[1]!] : [v[3]!, v[0]!, v[1]!, v[2]!], col); }
  }
  /** Irregular boulders. */
  rocks(n: number, at: (i: number) => P3, s0: number, s1: number): void {
    const o = this.S('stone'), r = this.r; for (let i = 0; i < n; i++) { const [x, y, z] = at(i), s = r.range(s0, s1), g = new THREE.IcosahedronGeometry(s, 1), a = g.getAttribute('position'), c = r.range(0.42, 0.72), t = r.range(0, 6), V: P3[] = []; for (let j = 0; j < a.count; j++) { const e = Math.sin(a.getX(j) * 91 + a.getY(j) * 47 + a.getZ(j) * 13 + i), px = a.getX(j) * (1 + e * 0.16), pz = a.getZ(j) * (1 - e * 0.16); V.push([x + px * Math.cos(t) + pz * Math.sin(t), y + Math.min(a.getY(j), s * 0.62) * 0.75, z + pz * Math.cos(t) - px * Math.sin(t)]); } g.dispose(); for (let j = 0; j < V.length; j += 3) this.f.face(o, [V[j]!, V[j + 1]!, V[j + 2]!], [c, c * 0.97, c * 0.91]); }
  }
  /** Ottoman minaret on a square or polygonal foot; `h` up to the tip of the finial. */
  minaret(x: number, z: number, y0: number, h: number, r: number, col: RGB, o: { foot?: number; balconies?: number } = {}): void {
    const S = this.S('stone'), foot = o.foot ?? h * 0.18, top = h * 0.78, n = o.balconies ?? 1, q: XZ[] = [[r * 1.45, y0], [r * 1.45, foot], [r * 1.02, foot + r * 1.6]], g = (y: number): void => { q.push([r * 0.94, y - 0.9], [r * 1.1, y - 0.75], [r * 1.1, y - 0.6], [r * 1.35, y - 0.45], [r * 1.35, y - 0.3], [r * 1.72, y - 0.1], [r * 1.72, y], [r * 0.85, y]); };
    for (let i = 0; i < n; i++) g(foot + (top - foot) * (n === 1 ? 0.8 : n === 2 ? 0.5 + 0.36 * i : 0.36 + 0.26 * i)); q.push([r * 0.82, top - 0.2], [r * 1.05, top], [r * 1.05, top + 0.12]);
    this.turn(S, x, 0, z, q, 10, (p) => mul(col, 0.82 + 0.18 * Math.min(1, Math.max(0, p[1] / 4)))); this.turn(this.S('lead'), x, 0, z, [[r * 1.12, top + 0.1], [r * 0.95, top + r * 0.8], [r * 0.06, h * 0.955]], 10, LEAD, { seam: 0.06 }); this.finial(x, h * 0.95, z, h * 0.05 + 0.4);
    for (let i = 0; i < n; i++) { const y = foot + (top - foot) * (n === 1 ? 0.8 : n === 2 ? 0.5 + 0.36 * i : 0.36 + 0.26 * i), R = r * 1.62; this.turn(this.S('marbleB'), x, y, z, [[R, 0], [R, 0.9], [R - 0.09, 0.9], [R - 0.09, 0]], 10, mul(col, 1.05)); const a = this.f.sub(x, y, z); a.quad(this.D('wood'), [-0.32, 0, r * 0.86], [0.32, 0, r * 0.86], [0.32, 1.7, r * 0.84], [-0.32, 1.7, r * 0.84], [0, 0, 0.6, 1.7], [0.2, 0.12, 0.07]); }
    this.round(x, z, r * 1.45, y0, h * 0.8);
  }
}
export const unit = (a: P3): P3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
