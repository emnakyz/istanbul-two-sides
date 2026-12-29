/** Walkable graph for pedestrians: pavements on both sides of every road, corners, crossings, square, park and promenade paths. */
import { AREAS, CURB, areaBox, areaField, coastField, inCut, playable, type V2 } from '../world/plan';
import { TAKSIM_WALKS } from '../world/plan/taksim';
import { along, cumulative, offsetPose, roadY, type Edge, type RoadNetwork } from '../world/roads';
import { CROSS_AT, hasCrossing } from '../world/markings';

/** A point people walk through. Links through walls or over the carriageway are sorted out on first use: most of the city is never visited. */
export class PedNode {
  /** Every link as built, before the check. */
  readonly all: PedLink[] = []; private ok: PedLink[] | null = null;
  constructor(readonly id: number, readonly x: number, readonly z: number, private readonly usable: (a: PedNode, l: PedLink) => boolean, /** 0..1: how much foot traffic the place has; the avenue and the big square have 5, their side lanes 3, see Pedestrians. */ public busy = 1, /** Height on a bridge. */ readonly y?: number) {}
  get links(): PedLink[] { return (this.ok ??= this.all.filter((l) => this.usable(this, l))); }
  get spawn(): boolean { return this.links.length > 0; }
}
export interface PedLink { to: PedNode; len: number; /** Set on zebra crossings. */ cross: { node: string; edge: number; hw: number } | null }

/** Hand-placed walking routes off the pavements. */
const ROUTES: readonly (readonly V2[])[] = [
  [[-252, 163], [-226, 158], [-206, 147], [-180, 146], [-140, 146], [-108, 147], [-88, 160], [-64, 165], [-46, 158], [-41, 138], [0, 131], [41, 134], [54, 160], [92, 165], [130, 165], [180, 164], [230, 162], [254, 161]],
  [[-74, 124], [-66, 140], [-60, 156], [-64, 165]],
  [[12, 126], [0, 131]], [[58, 128], [62, 142], [54, 160]], [[128, 124], [132, 142], [130, 165]],
  [[-12, 1], [-2, 9], [10, 22], [20, 34], [12, 50]], [[34, 0], [22, 10], [10, 22]], [[42, 24], [28, 26], [20, 34]],
  [[-66, 22], [-49, 20], [-40, 28], [-28, 21], [-14, 26], [10, 22]], [[-50, -8], [-46, 6], [-49, 20]], [[-40, 28], [-43, 44], [-44, 52]], [[-26, -1], [-32, 8], [-28, 21]], ...TAKSIM_WALKS,
];
/** Line people follow. They keep up to 0.55 m to either side of it and are 0.25 m wide; houses start 0.12 m behind the pavement. */
export const pavementOffset = (e: Edge): number => !e.road.lanes ? e.road.walk * 0.55 : e.hw + Math.max(0.6, Math.min(e.road.walk * 0.5 + 0.62, e.road.walk - 0.7));

const key32 = (x: number, z: number): number => Math.floor(x / 32) * 4096 + Math.floor(z / 32);

export class PedGraph {
  readonly nodes: PedNode[] = [];
  private readonly cells = new Map<number, PedNode[]>(); private busy = 1;
  constructor(readonly net: RoadNetwork, readonly blocked: (x: number, z: number) => boolean = () => false) {
    const ends = new Map<string, PedNode>(), key = (e: Edge, atA: boolean, sd: number): string => `${e.id}:${atA ? 'a' : 'b'}:${sd}`;
    for (const e of net.edges) {
      if (e.road.walk < 1.5 || (e.y && e.road.speed > 15)) continue; // no walking on motorways and their bridges
      this.busy = !e.road.lanes ? (e.road.walk > 5 ? 5 : 3) : e.road.rank === 0 && e.road.speed >= 14 ? 0.15 : Math.max(0.25, Math.min(1, (e.road.walk - 0.8) / 2.4)); // few people beside fast roads
      const off = pavementOffset(e), wider = (id: string): number => Math.max(0, ...net.nodes.get(id)!.edges.map((q) => (q.hw > e.hw + 0.5 ? q.hw + 1 : 0))), s0 = hasCrossing(net, e.a) ? e.trimA + CROSS_AT : Math.max(1, e.trimA, wider(e.a)), s1 = e.len - (hasCrossing(net, e.b) ? e.trimB + CROSS_AT : Math.max(1, e.trimB, wider(e.b))), n = Math.max(1, Math.round((s1 - s0) / 11));
      const other: (PedNode | null)[] = [];
      for (const sd of [1, -1]) {
        let prev: PedNode | null = null;
        for (let i = 0; i <= n; i++) {
          const q = offsetPose(along(e, s0 + ((s1 - s0) * i) / n), sd * off); if (!playable(q[0], q[1], 3)) { prev = null; other.push(null); continue; }
          const c = this.node(q[0], q[1], e.y ? roadY(e, s0 + ((s1 - s0) * i) / n, 0, 0) + CURB : undefined); if (prev) this.link(prev, c); if (!e.road.lanes) { const o = sd < 0 ? other[i] : null; if (o && i % 2 === 0) this.link(o, c); other.push(c); } /* people change sides where no car drives */ if (i === 0) ends.set(key(e, true, sd), c); if (i === n) ends.set(key(e, false, sd), c); prev = c;
        }
      }
      for (const atA of [true, false]) if (e.road.lanes && hasCrossing(net, atA ? e.a : e.b)) { const l = ends.get(key(e, atA, 1)), r = ends.get(key(e, atA, -1)); if (l && r) this.link(l, r, { node: atA ? e.a : e.b, edge: e.id, hw: e.hw }); }
    }
    // Corners: neighbouring arms around a junction share the pavement between them
    for (const nd of net.nodes.values()) {
      const arms = nd.edges.map((e) => { const atA = e.a === nd.id, p = along(e, atA ? e.trimA : e.len - e.trimB), sg = atA ? 1 : -1, dx = p.tx * sg, dz = p.tz * sg; return { e, atA, dx, dz, sg, ang: Math.atan2(dz, dx) }; }).sort((a, b) => a.ang - b.ang);
      arms.forEach((a, i) => {
        const b = arms[(i + 1) % arms.length]!; if (a === b) return;
        // Clockwise side of `a` meets the counter-clockwise side of `b` (outward directions)
        const na = ends.get(key(a.e, a.atA, a.sg)), nb = ends.get(key(b.e, b.atA, -b.sg)); if (!na || !nb) return;
        const cr = a.dx * b.dz - a.dz * b.dx; if (Math.abs(cr) < 0.35) { this.link(na, nb); return; }
        const t = ((nb.x - na.x) * b.dz - (nb.z - na.z) * b.dx) / cr, c = this.node(na.x + a.dx * t, na.z + a.dz * t); this.link(na, c); this.link(c, nb);
      });
    }
    this.busy = 1;
    // Free routes, joined to each other and to the closest pavement node
    const walks = [...this.nodes], first = walks.length;
    for (const r of ROUTES) {
      let prev: PedNode | null = null; this.busy = TAKSIM_WALKS.includes(r) ? 5 : 1;
      r.forEach(([x, z], i) => {
        let c = this.nodes.find((o) => o.id >= first && Math.hypot(o.x - x, o.z - z) < 0.5) ?? null; const fresh = !c; c ??= this.node(x, z); if (prev) this.link(prev, c);
        if (fresh && (i === 0 || i === r.length - 1)) { let best: PedNode | null = null, bd = 17; for (const w of walks) { const d = Math.hypot(w.x - x, w.z - z); if (d < bd) { bd = d; best = w; } } if (best) this.link(best, c); }
        prev = c;
      });
    }
    this.busy = 1; this.districts(walks);
    for (const n of this.nodes) { const k = key32(n.x, n.z), a = this.cells.get(k); if (a) a.push(n); else this.cells.set(k, [n]); }
  }
  /** Nodes within `r` metres. */
  near(x: number, z: number, r: number): PedNode[] {
    const o: PedNode[] = [];
    for (let i = Math.floor((x - r) / 32); i <= Math.floor((x + r) / 32); i++) for (let j = Math.floor((z - r) / 32); j <= Math.floor((z + r) / 32); j++) for (const n of this.cells.get(i * 4096 + j) ?? []) if (Math.hypot(n.x - x, n.z - z) < r) o.push(n);
    return o;
  }
  /** Same answer from both ends: the samples always run from the older node. */
  private readonly usable = (from: PedNode, l: PedLink): boolean => {
    const [a, b] = from.id < l.to.id ? [from, l.to] : [l.to, from], k = Math.ceil(l.len / 0.5);
    for (let i = 1; i < k; i++) { const t = i / k, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t; if (this.blocked(x, z) || inCut(x, z, 0.8) || (!l.cross && i % 3 === 0 && this.net.fields(x, z)[0] < -0.3)) return false; }
    return true;
  };
  /** Promenades and park paths west of Pendik every 14 m, squares through their middle; joined to the pavements close by. */
  private districts(walks: readonly PedNode[]): void {
    const cells = new Map<number, PedNode[]>(), key = (x: number, z: number): number => Math.floor(x / 32) * 4096 + Math.floor(z / 32); for (const w of walks) { const k = key(w.x, w.z), a = cells.get(k); if (a) a.push(w); else cells.set(k, [w]); }
    const near = (x: number, z: number, r: number): PedNode[] => { const o: PedNode[] = [], n = Math.ceil(r / 32); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) o.push(...(cells.get(key(x + i * 32, z + j * 32)) ?? [])); return o.map((w) => ({ w, d: Math.hypot(w.x - x, w.z - z) })).filter((q) => q.d < r).sort((a, b) => a.d - b.d).map((q) => q.w); };
    for (const a of AREAS) {
      if (a.mat === 'grass' || a.mat === 'asphalt2' || a.mat === 'cycle' || a.mat === 'soil' || a.mat === 'void') continue; const box = areaBox(a); if (box[2] > -384 || a.id === 'kizkulesi') continue;
      if (a.path) { const c = cumulative([...a.path] as V2[]), n = Math.max(1, Math.round(c.len / 14)); let prev: PedNode | null = null, joined = -99; for (let i = 0; i <= n; i++) { const p = along(c, (i * c.len) / n); if (!playable(p.x, p.z, 2) || inCut(p.x, p.z, 1.2) || coastField(p.x, p.z) > -2 || this.net.fields(p.x, p.z)[0] < 1) { prev = null; continue; } const q = this.node(p.x, p.z); if (prev) this.link(prev, q); prev = q; if (i - joined > 4 || i === n) { const w = near(p.x, p.z, 26)[0]; if (w) { this.link(w, q); joined = i; } } } }
      else { const x = (box[0] + box[2]) / 2, z = (box[1] + box[3]) / 2; if (areaField(a, x, z) > -4 || !playable(x, z, 3)) continue; const m = this.node(x, z); let last = m; near(x, z, 85).filter((_, i) => i % 3 === 0).slice(0, 6).forEach((w) => { const h = this.node((x * 2 + w.x) / 3, (z * 2 + w.z) / 3); this.link(m, h); this.link(h, w); if (last !== m) this.link(last, h); last = h; }); }
    }
  }
  private node(x: number, z: number, y?: number): PedNode {
    // At skewed junctions the line of one arm can cut the other carriageway: step back onto the pavement
    for (let i = 0; i < 4 && y === undefined; i++) { const f = (a: number, b: number): number => this.net.fields(a, b)[0], d = f(x, z); if (d >= 0.3) break; const gx = f(x + 0.2, z) - f(x - 0.2, z), gz = f(x, z + 0.2) - f(x, z - 0.2), l = Math.hypot(gx, gz) || 1; x += (gx / l) * (0.35 - d); z += (gz / l) * (0.35 - d); }
    const n = new PedNode(this.nodes.length, x, z, this.usable, this.busy, y); this.nodes.push(n); return n; }
  private link(a: PedNode, b: PedNode, cross: PedLink['cross'] = null): void { if (a === b || a.all.some((l) => l.to === b)) return; const len = Math.hypot(a.x - b.x, a.z - b.z); a.all.push({ to: b, len, cross }); b.all.push({ to: a, len, cross }); }
}
