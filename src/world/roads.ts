/** Road graph + distance fields derived from the plan. Pure data, no three.js. */
import { AREAS, CURB, OLDER_ROADS, ROADS, areaField, catmull, coastField, heightAt, type RoadDef, type V2 } from './plan';

export interface Edge {
  id: number; road: RoadDef; a: string; b: string;
  /** Centreline samples (~2 m) with cumulative length. */
  pts: V2[]; cum: number[]; len: number; hw: number;
  /** Distance from each end where the junction area stops. */
  trimA: number; trimB: number;
  /** Carriageway height at every sample of a road that leaves the ground (bridge, viaduct); absent on the ground. */
  y?: number[];
}
export interface Node { id: string; x: number; z: number; edges: Edge[]; }
export interface Pose2 { x: number; z: number; tx: number; tz: number; }

/** Half of the carriageway; 0 for a pedestrian street. */
export const halfWidth = (r: RoadDef): number => (r.lanes * r.laneW + r.median) / 2 + r.park;

/** Position + unit tangent at arc length s. */
export function along(e: { pts: V2[]; cum: number[]; len: number }, s: number): Pose2 {
  const c = e.cum;
  let lo = 0, hi = c.length - 2;
  const v = Math.max(0, Math.min(e.len, s));
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (c[m]! <= v) lo = m; else hi = m - 1; }
  const p = e.pts[lo]!, q = e.pts[lo + 1]!, l = c[lo + 1]! - c[lo]! || 1, t = (v - c[lo]!) / l;
  return { x: p[0] + (q[0] - p[0]) * t, z: p[1] + (q[1] - p[1]) * t, tx: (q[0] - p[0]) / l, tz: (q[1] - p[1]) / l };
}
/** Point offset to the right (+) of the travel direction. */
export const offsetPose = (p: Pose2, off: number): V2 => [p.x - p.tz * off, p.z + p.tx * off];

/** Height of the carriageway at arc length s; (x, z) is the actual point, which may lie off the centreline. */
export function roadY(e: Pick<Edge, 'cum' | 'len' | 'y'>, s: number, x: number, z: number): number {
  if (!e.y) return heightAt(x, z);
  const c = e.cum; let lo = 0, hi = c.length - 2; const v = Math.max(0, Math.min(e.len, s));
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (c[m]! <= v) lo = m; else hi = m - 1; }
  return e.y[lo]! + (e.y[lo + 1]! - e.y[lo]!) * ((v - c[lo]!) / (c[lo + 1]! - c[lo]! || 1));
}

export function cumulative(pts: V2[]): { pts: V2[]; cum: number[]; len: number } {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]));
  return { pts, cum, len: cum[cum.length - 1]! };
}

/** Place in the tunnel or on one of its ramps. `off`: metres to the right of the middle between the tubes, `h` above the road, `deep` metres behind the nearer portal, negative under the open sky. */
export interface InTunnel { edge: Edge; s: number; off: number; h: number; deep: number }
/** Half width of the tunnel road up to the outer walls, and height of the vault above it with some room. */
const TUBE_W = 10.4, TUBE_H = 7.4;

interface Seg { road: number; ax: number; az: number; ex: number; ez: number; il: number; }
const CELL = 16, REACH = 34, FAR = 40, CAR_FREE = AREAS.filter((a) => a.mat === 'granite');

/** Short street stub beyond the playable area: closed with barriers, no traffic. */
export const isClosed = (net: RoadNetwork, e: Edge): boolean => e.pts[0]![0] < -400 && (net.nodes.get(e.a)!.edges.length === 1 || net.nodes.get(e.b)!.edges.length === 1);

export class RoadNetwork {
  readonly edges: Edge[] = [];
  readonly nodes = new Map<string, Node>();
  private readonly buckets = new Map<number, Seg[]>();
  private readonly hw: number[];
  /** Scratch: centreline distance per road, valid only for the roads listed in `near`. */
  private readonly dist: Float64Array; private readonly near: number[] = [];
  /** Streets that continue each other at a two-arm node form one group: no smooth-union bulge where only the name changes. */
  private readonly group: number[]; private readonly gA: Float64Array; private readonly gB: Float64Array;
  /** Edges by 64 m cell, for nearest(). */
  private readonly cells = new Map<number, Edge[]>();
  /** Bounds of every edge by id. */
  private readonly boxes: [number, number, number, number][] = [];
  /** Decks by 64 m cell, with the samples that can be the nearest ones there. */
  private readonly decks = new Map<number, { e: Edge; from: number; to: number }[]>();
  private prior: RoadNetwork | null = null;
  /** The same network without the newest district, see OLDER_ROADS. */
  get older(): RoadNetwork { return (this.prior ??= new RoadNetwork(OLDER_ROADS)); }

  constructor(readonly roads: readonly RoadDef[] = ROADS) {
    this.hw = roads.map(halfWidth);
    this.dist = new Float64Array(roads.length).fill(FAR);
    const node = (id: string, x: number, z: number): Node => {
      let n = this.nodes.get(id);
      if (!n) this.nodes.set(id, (n = { id, x, z, edges: [] }));
      else if (Math.hypot(n.x - x, n.z - z) > 0.01) throw new Error(`node ${id} defined at two positions`);
      return n;
    };
    const lines: V2[][] = [];
    roads.forEach((r, ri) => {
      const cp = r.pts.map((p) => [p[0], p[1]] as V2), dk = r.deck?.map((h) => [h, 0] as V2);
      let cur: V2[] = [], ys: number[] = [], from = '';
      const all: V2[] = [];
      for (let i = 0; i < cp.length; i++) {
        const name = r.pts[i]![2];
        if (cur.length === 0) { cur.push(cp[i]!); if (dk) ys.push(dk[i]![0]); }
        if (name) {
          node(name, cp[i]![0], cp[i]![1]);
          if (from) {
            const e: Edge = { id: this.edges.length, road: r, a: from, b: name, ...cumulative(cur), hw: this.hw[ri]!, trimA: 0, trimB: 0, ...(dk ? { y: ys } : {}) };
            this.edges.push(e); this.nodes.get(from)!.edges.push(e); this.nodes.get(name)!.edges.push(e);
          }
          from = name; cur = [cp[i]!]; ys = dk ? [dk[i]![0]] : [];
        }
        if (i + 1 < cp.length) {
          const n = Math.max(2, Math.ceil(Math.hypot(cp[i + 1]![0] - cp[i]![0], cp[i + 1]![1] - cp[i]![1]) / 2));
          for (let k = 1; k <= n; k++) { const q = k === n ? cp[i + 1]! : catmull(cp, i, k / n); cur.push(q); all.push(q); if (dk) ys.push(k === n ? dk[i + 1]![0] : catmull(dk, i, k / n)[0]); }
        }
      }
      all.unshift(cp[0]!);
      lines.push(all);
    });
    this.gA = new Float64Array(roads.length); this.gB = new Float64Array(roads.length); this.group = roads.map((_, i) => i);
    const root = (i: number): number => { while (this.group[i] !== i) i = this.group[i]!; return i; };
    for (const n of this.nodes.values()) if (n.edges.length === 2) { const [a, c] = n.edges.map((e) => root(roads.indexOf(e.road))) as [number, number]; this.group[Math.max(a, c)] = Math.min(a, c); }
    this.group = roads.map((_, i) => root(i));
    // Roads on a deck are built by the bridge generator and leave no trace on the ground
    roads.forEach((r, ri) => { if (!r.deck) this.index(ri, this.pullBack(r, lines[ri]!)); });
    for (const e of this.edges) { const X = e.pts.map((p) => p[0]), Z = e.pts.map((p) => p[1]); this.boxes[e.id] = [Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z)]; }
    for (const e of this.edges) for (let i = 0; i < e.pts.length; i++) { const r = e.y ? e.hw + e.road.walk + 0.6 : 0; /* deckAt() looks into one cell only: a deck belongs to every cell it covers */ for (const [dx, dz] of r ? [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]] : [[0, 0]]) { const p = e.pts[i]!, k = Math.floor((p[0] + dx!) / 64) * 4096 + Math.floor((p[1] + dz!) / 64), a = this.cells.get(k); if (!a) this.cells.set(k, [e]); else if (!a.includes(e)) a.push(e); } }
    for (const e of this.edges) if (e.y) e.pts.forEach((p, i) => { const r = e.hw + e.road.walk + 0.6; for (const a of [-r, 0, r]) for (const b of [-r, 0, r]) { const k = Math.floor((p[0] + a) / 64) * 4096 + Math.floor((p[1] + b) / 64), l = this.decks.get(k), q = l?.find((d) => d.e === e); if (q) q.to = Math.min(e.pts.length - 1, i + 8); else { const d = { e, from: Math.max(0, i - 8), to: Math.min(e.pts.length - 1, i + 8) }; if (l) l.push(d); else this.decks.set(k, [d]); } } });
    for (const e of this.edges) { e.trimA = this.trim(e, true); e.trimB = this.trim(e, false); }
  }

  /** A side road ending on a through road stops short of its centreline, otherwise the smooth union bulges the far kerb. */
  private pullBack(r: RoadDef, pts: V2[]): V2[] {
    let out = pts;
    for (const end of [0, 1]) {
      const n = this.nodes.get(r.pts[end ? r.pts.length - 1 : 0]![2]!)!;
      const through = n.edges.filter((e) => e.road !== r);
      if (through.length < 2) continue;
      const c = cumulative(out), cut = through[0]!.hw * 0.9;
      const p = along(c, end ? c.len - cut : cut);
      out = end ? [...out.filter((_, i) => c.cum[i]! < c.len - cut), [p.x, p.z]] : [[p.x, p.z], ...out.filter((_, i) => c.cum[i]! > cut)];
    }
    return out;
  }

  private index(road: number, pts: V2[]): void {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az] = pts[i]!, [bx, bz] = pts[i + 1]!;
      const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez;
      if (l2 < 1e-9) continue;
      const s: Seg = { road, ax, az, ex, ez, il: 1 / l2 };
      for (let cx = Math.floor((Math.min(ax, bx) - REACH) / CELL); cx <= Math.floor((Math.max(ax, bx) + REACH) / CELL); cx++)
        for (let cz = Math.floor((Math.min(az, bz) - REACH) / CELL); cz <= Math.floor((Math.max(az, bz) + REACH) / CELL); cz++) {
          const k = cx * 4096 + cz; const b = this.buckets.get(k);
          if (b) b.push(s); else this.buckets.set(k, [s]);
        }
    }
  }

  /** Fills this.dist with centreline distances of the roads close to the point; returns their indices. */
  private measure(x: number, z: number): number[] {
    const d = this.dist, near = this.near; for (const i of near) d[i] = FAR; near.length = 0;
    for (const s of this.buckets.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)) ?? []) {
      const wx = x - s.ax, wz = z - s.az;
      let t = (wx * s.ex + wz * s.ez) * s.il; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dd = Math.hypot(wx - s.ex * t, wz - s.ez * t);
      if (dd < d[s.road]!) { if (d[s.road] === FAR) near.push(s.road); d[s.road] = dd; }
    }
    return near.sort((a, b) => a - b);
  }

  /** [carriageway field, outer pavement field, asphalt-only carriageway field, field of the pedestrian streets]; negative inside. Junction corners are rounded by the smooth union. */
  fields(x: number, z: number): [number, number, number, number] {
    const near = this.measure(x, z), d = this.dist, A = this.gA, B = this.gB, G = this.group; let f = FAR, w = FAR, h = FAR, p = FAR;
    for (const i of near) A[G[i]!] = B[G[i]!] = FAR;
    for (const i of near) { const r = this.roads[i]!, g = G[i]!, a = d[i]! - this.hw[i]!, b = a - r.walk; if (b < B[g]!) B[g] = b; if (!r.lanes) { if (b < p) p = b; continue; } if (a < A[g]!) A[g] = a; if (r.surface !== 'cobble' && a < h) h = a; }
    for (const i of near) { const g = G[i]!; if (A[g] === FAR && B[g] === FAR) continue; if (A[g] !== FAR) f = smin(f, A[g]!, 7); w = smin(w, B[g]!, 4); A[g] = B[g] = FAR; }
    return [f, w, h, p];
  }
  /** Pedestrian streets and the squares behind bollards: no car is driven there by the game. */
  carFree(x: number, z: number): boolean { const f = this.fields(x, z); return f[0] > 0 && (f[3] < 0 || (CAR_FREE.some((a) => areaField(a, x, z) < 0) && this.deckAt(x, z) === null)); }
  /** Distance outside the carriageway of every road except `skip`. */
  private others(skip: RoadDef, x: number, z: number): number {
    const near = this.measure(x, z), d = this.dist;
    let m = FAR;
    for (const i of near) if (this.roads[i] !== skip) m = Math.min(m, d[i]! - this.hw[i]!);
    return m;
  }
  private trim(e: Edge, fromA: boolean): number {
    const at = this.nodes.get(fromA ? e.a : e.b)!.edges, arms = at.length; if (arms < 2) return 0;
    if (arms === 2) return at.some((q) => q.road.tube) ? 12 : 1; // only the name or the width changes here; before the tunnel the lanes also spread for the wall between the tubes
    for (let s = 1; s < Math.min(34, e.len / 2); s += 0.5) {
      const p = along(e, fromA ? s : e.len - s);
      if ([-e.hw, 0, e.hw].every((o) => { const q = offsetPose(p, o); return this.others(e.road, q[0], q[1]) > 1.6; })) return s;
    }
    // Through road meeting only itself (never happens in the plan) still needs a small junction area.
    return 6;
  }
  /** Height of the bridge deck above or below this point, or null. */
  deckAt(x: number, z: number): number | null {
    for (const q of this.decks.get(Math.floor(x / 64) * 4096 + Math.floor(z / 64)) ?? []) { const { e } = q, n = this.onDeck(q, x, z); if (n.d < e.hw + e.road.walk + 0.6) return roadY(e, n.s, x, z) + (n.d > e.hw ? CURB : 0); }
    return null;
  }
  private onDeck({ e, from, to }: { e: Edge; from: number; to: number }, x: number, z: number): { s: number; d: number; i: number } {
    let best = Infinity, s = 0, at = from; for (let i = from; i < to; i++) { const [ax, az] = e.pts[i]!, [bx, bz] = e.pts[i + 1]!, ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2)), d = (x - ax - ex * t) ** 2 + (z - az - ez * t) ** 2; if (d < best) { best = d; s = e.cum[i]! + t * Math.sqrt(l2); at = i; } }
    return { s, d: Math.sqrt(best), i: at };
  }
  /** Where in the tunnel something is, or null: beside, above and below it is not in it; `room` metres further away still count. */
  tunnelAt(x: number, z: number, y: number, room = 0): InTunnel | null {
    for (const q of this.decks.get(Math.floor(x / 64) * 4096 + Math.floor(z / 64)) ?? []) {
      const { e } = q, [p0, p1] = e.road.tube ?? [0, 0]; if (!p1) continue; const n = this.onDeck(q, x, z), h = y - roadY(e, n.s, x, z); if (n.d > TUBE_W + room || h < -1.5 - room || h > TUBE_H + room || n.s < 0.01 || n.s > e.len - 0.01 /* in the street before it */) continue;
      const a = e.pts[n.i]!, b = e.pts[n.i + 1]!; return { edge: e, s: n.s, off: (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]) < 0 ? -n.d : n.d, h, deep: Math.min(n.s - p0, p1 - n.s) };
    }
    return null;
  }
  /** Nearest edge and arc length: used for routing and AI. With a height, roads on another level (bridge above, street below) are ignored, without one the tunnel is only found from the open sea; `cars` leaves out pedestrian streets. */
  nearest(x: number, z: number, y?: number, cars = false): { edge: Edge; s: number; d: number } {
    const cx = Math.floor(x / 64), cz = Math.floor(z / 64), seen = new Set<Edge>(); let best = { edge: this.edges[0]!, s: 0, d: Infinity };
    for (let R = 1; R <= 2; R++) { // two rings of cells, then the whole map
      for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) for (const e of this.cells.get((cx + i) * 4096 + cz + j) ?? []) seen.add(e);
      if (seen.size) best = this.closest(seen, x, z, y, cars);
      if (best.d < R * 64) return best;
    }
    const all = this.closest(this.edges, x, z, y, cars); return all.d < Infinity ? all : this.closest(this.edges, x, z, undefined, cars);
  }
  private closest(list: Iterable<Edge>, x: number, z: number, y?: number, cars = false): { edge: Edge; s: number; d: number } {
    let best = { edge: this.edges[0]!, s: 0, d: Infinity };
    for (const e of list) {
      const q = this.boxes[e.id]!, [c0, c1] = y === undefined && e.road.tube && coastField(x, z) <= 0 ? e.road.tube : [Infinity, 0]; if ((cars && !e.road.lanes) || Math.hypot(Math.max(0, q[0] - x, x - q[2]), Math.max(0, q[1] - z, z - q[3])) >= best.d) continue;
      for (let i = 0; i + 1 < e.pts.length; i++) {
      if (e.cum[i]! > c0 && e.cum[i]! < c1) continue;
      const [ax, az] = e.pts[i]!, [bx, bz] = e.pts[i + 1]!;
      const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez;
      const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2));
      const d = Math.hypot(x - ax - ex * t, z - az - ez * t);
      if (d < best.d && (y === undefined || Math.abs((e.y ? e.y[i]! : heightAt(ax, az)) - y) <= 5)) best = { edge: e, s: e.cum[i]! + t * Math.sqrt(l2), d };
      }
    }
    return best;
  }
  /** Shortest route along the road graph as a polyline. By car, pedestrian streets are the last resort: only where the start or the goal lies in one. The heights tell the tunnel from the street above it. */
  route(from: V2, to: V2, foot = false, y0?: number, y1?: number): V2[] {
    const s = this.nearest(from[0], from[1], y0), g = this.nearest(to[0], to[1], y1), cost = (e: Edge): number => (foot ? (e.road.tube ? 25 : 1) : e.road.lanes ? 1 : 25);
    const part = (e: Edge, s0: number, s1: number): V2[] => {
      const n = Math.max(1, Math.ceil(Math.abs(s1 - s0) / 6)); const out: V2[] = [];
      for (let i = 0; i <= n; i++) { const p = along(e, s0 + ((s1 - s0) * i) / n); out.push([p.x, p.z]); }
      return out;
    };
    if (s.edge === g.edge) return [from, ...part(s.edge, s.s, g.s), to];
    const dist = new Map<string, number>([[s.edge.a, s.s * cost(s.edge)], [s.edge.b, (s.edge.len - s.s) * cost(s.edge)]]);
    const prev = new Map<string, Edge>(), done = new Set<string>();
    for (;;) {
      let u = '', best = Infinity;
      for (const [k, v] of dist) if (!done.has(k) && v < best) { u = k; best = v; }
      if (!u) return [from, to];
      done.add(u);
      if (done.has(g.edge.a) && done.has(g.edge.b)) break;
      for (const e of this.nodes.get(u)!.edges) {
        const v = e.a === u ? e.b : e.a, nd = best + e.len * cost(e);
        if (nd < (dist.get(v) ?? Infinity)) { dist.set(v, nd); prev.set(v, e); }
      }
    }
    let n = dist.get(g.edge.a)! + g.s * cost(g.edge) <= dist.get(g.edge.b)! + (g.edge.len - g.s) * cost(g.edge) ? g.edge.a : g.edge.b;
    let tail = part(g.edge, n === g.edge.a ? 0 : g.edge.len, g.s);
    while (prev.has(n)) {
      const e = prev.get(n)!; const p = e.b === n ? e.a : e.b;
      tail = [...part(e, p === e.a ? 0 : e.len, p === e.a ? e.len : 0), ...tail]; n = p;
    }
    return [from, ...part(s.edge, s.s, n === s.edge.a ? 0 : s.edge.len), ...tail, to];
  }
}

function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
}
