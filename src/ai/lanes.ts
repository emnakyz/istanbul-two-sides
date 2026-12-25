/** Lane graph for traffic: lanes per direction, Bézier connectors through junctions, conflicts and signal phases. */
import type { V2 } from '../world/plan';
import { SIGNALS, heightAt } from '../world/plan';
import { along, cumulative, isClosed, offsetPose, roadY, type Edge, type RoadNetwork } from '../world/roads';
import { STOP_AT, hasCrossing } from '../world/markings';

export interface Path { pts: V2[]; cum: number[]; len: number; /** Surface height per point on bridges; absent on the ground. */ y?: number[]; }
export interface Lane extends Path { kind: 'lane'; id: number; edge: Edge; from: string; to: string; dir: 1 | -1; index: number; out: Connector[]; speed: number; }
export interface Connector extends Path { kind: 'conn'; id: number; node: string; a: Lane; b: Lane; turn: 'S' | 'L' | 'R' | 'U'; conflicts: Set<number>; speed: number; }
export type LightState = 'red' | 'yellow' | 'green';

/** Lanes stop this far before a dead end, so that the turning loop stays on the road. */
const LOOP = 10, CELL = 16;

export class LaneGraph {
  /** Segments by the 16 m cell of their first point, built on the first query. */
  private cells: Map<number, { p: Lane | Connector; i: number; o: number }[]> | null = null;
  readonly lanes: Lane[] = []; readonly connectors: Connector[] = [];
  constructor(readonly net: RoadNetwork) {
    for (const e of net.edges) if (!isClosed(net, e)) for (const dir of [1, -1] as const) {
      const from = dir > 0 ? e.a : e.b, to = dir > 0 ? e.b : e.a, tf = dir > 0 ? e.trimA : e.trimB, tt = dir > 0 ? e.trimB : e.trimA;
      const dead = (id: string): number => (net.nodes.get(id)!.edges.length === 1 && e.len > 3 * LOOP ? LOOP : 0);
      const s0 = tf + dead(from), s1 = e.len - tt - (hasCrossing(net, to) ? STOP_AT + 0.4 : dead(to)), n = Math.max(2, Math.ceil((s1 - s0) / 2)), r = e.road;
      for (let i = 0; i < r.lanes / 2; i++) {
        const off = r.median / 2 + r.laneW * (i + 0.5), pts: V2[] = [], ys: number[] = [];
        for (let k = 0; k <= n; k++) { const s = s0 + ((s1 - s0) * k) / n; const p = along(e, dir > 0 ? s : e.len - s); pts.push(offsetPose(p, dir * off)); if (e.y) ys.push(roadY(e, dir > 0 ? s : e.len - s, 0, 0)); }
        this.lanes.push({ kind: 'lane', id: this.lanes.length, edge: e, from, to, dir, index: i, out: [], speed: e.y && r.speed > 15 ? Math.max(r.speed, 21) : r.speed, ...cumulative(pts), ...(e.y ? { y: ys } : {}) });
      }
    }
    for (const node of net.nodes.values()) {
      const ins = this.lanes.filter((l) => l.to === node.id), outs = this.lanes.filter((l) => l.from === node.id), here: Connector[] = [];
      const join = (a: Lane, b: Lane, any: boolean): void => {
        const d0 = heading(a, true), d1 = heading(b, false), cross = d0[0] * d1[1] - d0[1] * d1[0], dot = d0[0] * d1[0] + d0[1] * d1[1], u = a.edge === b.edge, turn = u ? 'U' : dot > 0.72 ? 'S' : cross > 0 ? 'R' : 'L';
        const na = a.edge.road.lanes / 2, nb = b.edge.road.lanes / 2;
        // Where the road widens the outer lane may also go straight into the new lanes
        if (any || turn === 'U' ? b.index !== Math.min(a.index, nb - 1) : turn === 'S' ? b.index !== Math.min(a.index, nb - 1) && !(a.index === na - 1 && b.index >= na) : turn === 'L' ? a.index !== 0 || b.index > Math.max(0, nb - na) : a.index !== na - 1 || b.index < Math.min(na, nb) - 1) return;
        const p0 = a.pts[a.pts.length - 1]!, p3 = b.pts[0]!, gap = Math.hypot(p3[0] - p0[0], p3[1] - p0[1]) || 1, D = u ? 8 : gap * (turn === 'S' ? 0.35 : 0.5), flare = u ? 2.4 / gap : 0, ox = (p0[0] - p3[0]) * flare, oz = (p0[1] - p3[1]) * flare, pts: V2[] = [], n = Math.max(6, Math.ceil(D * 2));
        const c1: V2 = [p0[0] + d0[0] * D + ox, p0[1] + d0[1] * D + oz], c2: V2 = [p3[0] - d1[0] * D - ox, p3[1] - d1[1] * D - oz];
        for (let k = 0; k <= n; k++) { const t = k / n, w = 1 - t, q = (i: 0 | 1): number => w * w * w * p0[i] + 3 * w * w * t * c1[i] + 3 * w * t * t * c2[i] + t * t * t * p3[i]; pts.push([q(0), q(1)]); }
        const c: Connector = { kind: 'conn', id: this.connectors.length, node: node.id, a, b, turn, conflicts: new Set(), speed: turn === 'S' ? Math.min(a.speed, b.speed) : turn === 'R' ? 4.6 : u ? 3.5 : 5.6, ...cumulative(pts) };
        if (a.y || b.y) { const y0 = a.y ? a.y[a.y.length - 1]! : heightAt(p0[0], p0[1]), y1 = b.y ? b.y[0]! : heightAt(p3[0], p3[1]); c.y = c.cum.map((s) => y0 + (y1 - y0) * (s / c.len)); }
        this.connectors.push(c); a.out.push(c); here.push(c);
      };
      for (const a of ins) for (const b of outs) if (a.edge !== b.edge || node.edges.length === 1) join(a, b, false);
      // A lane without a turn of its own (outer lane where the road only bends or merges) takes the way of its neighbour
      for (const a of ins) if (!a.out.length) for (const b of outs) if (a.edge !== b.edge) join(a, b, true);
      const box = here.map((c) => { const X = c.pts.map((p) => p[0]), Z = c.pts.map((p) => p[1]); return [Math.min(...X) - 2.5, Math.min(...Z) - 2.5, Math.max(...X) + 2.5, Math.max(...Z) + 2.5] as const; });
      for (let i = 0; i < here.length; i++) for (let j = i + 1; j < here.length; j++) {
        const a = here[i]!, b = here[j]!, p = box[i]!, q = box[j]!; if (a.a === b.a || p[0] > q[2] - 2.5 || q[0] > p[2] - 2.5 || p[1] > q[3] - 2.5 || q[1] > p[3] - 2.5) continue;
        if (a.pts.some((m) => m[0] > q[0] && m[0] < q[2] && m[1] > q[1] && m[1] < q[3] && b.pts.some((o) => (m[0] - o[0]) ** 2 + (m[1] - o[1]) ** 2 < 6.25))) { a.conflicts.add(b.id); b.conflicts.add(a.id); }
      }
    }
  }
  /** Nearest lane or junction path whose direction matches a heading. With a height, paths on another level (bridge above, street below) are ignored. */
  nearest(x: number, z: number, yaw: number, y?: number): { path: Lane | Connector; s: number; d: number } | null {
    let best: { path: Lane | Connector; s: number; d: number } | null = null, order = Infinity; const hx = Math.sin(yaw), hz = Math.cos(yaw);
    const cells = this.cells ?? this.index();
    for (let cx = Math.floor((x - 12) / CELL); cx <= Math.floor((x + 12) / CELL); cx++) for (let cz = Math.floor((z - 12) / CELL); cz <= Math.floor((z + 12) / CELL); cz++) for (const { p: l, i, o } of cells.get(cx * 4096 + cz) ?? []) {
      const p = l.pts[i]!, q = l.pts[i + 1]!, ex = q[0] - p[0], ez = q[1] - p[1], L = l.cum[i + 1]! - l.cum[i]!; if (Math.abs(p[0] - x) > 12 || Math.abs(p[1] - z) > 12 || (ex * hx + ez * hz) / L < 0.6) continue;
      const t = Math.max(0, Math.min(1, ((x - p[0]) * ex + (z - p[1]) * ez) / (L * L))), d = Math.hypot(x - p[0] - ex * t, z - p[1] - ez * t); if ((!best || d < best.d || (d === best.d && o < order)) && (y === undefined || Math.abs(levelAt(l, i) - y) < LEVEL)) { best = { path: l, s: l.cum[i]! + t * L, d }; order = o; }
    }
    return best;
  }
  private index(): NonNullable<LaneGraph['cells']> {
    const m: NonNullable<LaneGraph['cells']> = new Map(); let o = 0; this.cells = m;
    for (const p of [...this.lanes, ...this.connectors]) for (let i = 0; i + 1 < p.pts.length; i++) { const k = Math.floor(p.pts[i]![0] / CELL) * 4096 + Math.floor(p.pts[i]![1] / CELL), a = m.get(k), v = { p, i, o: o++ }; if (a) a.push(v); else m.set(k, [v]); }
    return m;
  }
}
/** Height of point `i` of a path, and how far apart two levels of road are at least. */
export const levelAt = (p: Path, i: number): number => (p.y ? p.y[i]! : heightAt(p.pts[i]![0], p.pts[i]![1])), LEVEL = 5;
const heading = (p: Path, end: boolean): V2 => { const n = p.pts.length, a = p.pts[end ? n - 2 : 0]!, b = p.pts[end ? n - 1 : 1]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };

/** Two-phase signal controller per junction: through road, then side roads. */
export class Signals {
  private readonly groupOf = new Map<string, number>(); private readonly offset = new Map<string, number>(); time = 0;
  static readonly G = [15, 10] as const; static readonly Y = 4; /* 50 km/h needs 2.5 s to stop, the bridge approach 3 s */ static readonly R = 1.6;
  readonly cycle = Signals.G[0] + Signals.G[1] + 2 * (Signals.Y + Signals.R);
  constructor(net: RoadNetwork) {
    SIGNALS.forEach((id, i) => { const n = net.nodes.get(id)!, main = [...n.edges].sort((a, b) => a.road.rank - b.road.rank)[0]!.road; this.offset.set(id, (i * 7.3) % this.cycle); for (const e of n.edges) this.groupOf.set(`${id}:${e.id}`, e.road === main ? 0 : 1); });
  }
  has(node: string): boolean { return this.offset.has(node); }
  update(dt: number): void { this.time += dt; }
  /** Light shown to vehicles on this arm, and seconds until it changes. */
  state(node: string, edge: number): { light: LightState; left: number } {
    const g = this.groupOf.get(`${node}:${edge}`); if (g === undefined) return { light: 'green', left: 99 };
    const [G0, G1] = Signals.G, { Y, R } = Signals; let t = (this.time + this.offset.get(node)!) % this.cycle; if (g === 1) t = (t - (G0 + Y + R) + this.cycle) % this.cycle; const G = g === 0 ? G0 : G1;
    return t < G ? { light: 'green', left: G - t } : t < G + Y ? { light: 'yellow', left: G + Y - t } : { light: 'red', left: this.cycle - t };
  }
}
