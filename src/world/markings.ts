/** Painted road markings, patches, manholes and the raised planted median. Also yields crossing data for AI. */
import { Rng } from '../core/rng';
import { heightAt, type V2 } from './plan';
import { along, offsetPose, roadY, type Edge, type RoadNetwork } from './roads';
import { ChunkedBuilder, type RGB, type Soup } from './meshBuilder';
import { roadSignUV, type UV } from './signs';
import type { BoxCollider } from './buildings';

/** Distances from the junction area to crossing centre and stop line. */
export const CROSS_AT = 2.4, CROSS_W = 3.2, STOP_AT = 5.2;
/** Zebras at every junction, except where a motorway forks: its edge is a hard shoulder of less than 1.5 m. */
export const hasCrossing = (net: RoadNetwork, node: string): boolean => { const e = net.nodes.get(node)!.edges; return e.length >= 3 && e.every((q) => !q.road.lanes || q.road.walk >= 1.5); };

const LIFT = 0.016;
function strip(B: ChunkedBuilder, e: Edge, s0: number, s1: number, off: number, w: number, lift = LIFT, col: RGB = [1, 1, 1]): void {
  const n = Math.max(1, Math.ceil((s1 - s0) / 1.5));
  for (let i = 0; i < n; i++) {
    const a = s0 + ((s1 - s0) * i) / n, b = s0 + ((s1 - s0) * (i + 1)) / n, pa = along(e, a), pb = along(e, b);
    const q = [offsetPose(pa, off + w / 2), offsetPose(pb, off + w / 2), offsetPose(pb, off - w / 2), offsetPose(pa, off - w / 2)];
    const V = q.map(([x, z]) => [x, roadY(e, a, x, z) + lift, z] as const), o = B.soup(pa.x, pa.z, 'paint'); if (e.y) for (const j of [1, 2]) (V[j] as unknown as number[])[1] = roadY(e, b, 0, 0) + lift;
    for (const k of [0, 1, 2, 0, 2, 3]) { const v = V[k]!; o.vert(v[0], v[1], v[2], 0, 1, 0, v[0], v[2], ...col); }
  }
}
/** Flat decal rotated to `yaw`, its +v edge pointing along the yaw direction. */
function decal(o: Soup, x: number, z: number, yaw: number, w: number, l: number, uv: UV, lift: number, col: RGB = [1, 1, 1]): void {
  const s = Math.sin(yaw), c = Math.cos(yaw), P = (a: number, b: number): [number, number] => [x - c * a + s * b, z + s * a + c * b];
  const q = [P(-w / 2, -l / 2), P(w / 2, -l / 2), P(w / 2, l / 2), P(-w / 2, l / 2)], t = [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]];
  for (const k of [0, 1, 2, 0, 2, 3]) { const [vx, vz] = q[k]!; o.vert(vx, heightAt(vx, vz) + lift, vz, 0, 1, 0, t[k]![0]!, t[k]![1]!, ...col); }
}

/** `late` takes what belongs to the roads of the northern bridge. */
export function buildMarkings(net: RoadNetwork, first: ChunkedBuilder, late = first): BoxCollider[] {
  const r = new Rng(88), colliders: BoxCollider[] = [];
  for (const e of net.edges) {
    if (!e.road.lanes || e.road.tube) continue; // the tunnel paints its own road
    const b = /^(kuzey-kopru|anadoluhisari|kavacik)$/.test(e.road.region) ? late : first, P = b, road = e.road, D = (q: V2): Soup => b.soup(q[0], q[1], 'roadDecal');
    const cA = hasCrossing(net, e.a), cB = hasCrossing(net, e.b), run = e.hw - road.park;
    const s0 = cA ? e.trimA + STOP_AT + 0.4 : 0, s1 = e.len - (cB ? e.trimB + STOP_AT + 0.4 : 0);
    // Centre / lane lines
    const dash = (off: number, w: number, on: number, gap: number): void => { for (let s = s0; s < s1 - 1; s += on + gap) strip(P, e, s, Math.min(s1, s + on), off, w); };
    if (road.lanes === 2) {
      if (road.rank < 3) { const solid = Math.min(14, (s1 - s0) / 4); strip(P, e, s0, s0 + solid, 0, 0.12); strip(P, e, s1 - solid, s1, 0, 0.12); for (let s = s0 + solid + 2; s < s1 - solid - 2; s += 6) strip(P, e, s, Math.min(s1 - solid, s + 3), 0, 0.12); }
    } else {
      if (road.median === 0) { strip(P, e, s0, s1, 0.13, 0.12); strip(P, e, s0, s1, -0.13, 0.12); }
      for (let l = 1; l < road.lanes / 2; l++) { const o = road.median / 2 + road.laneW * l; dash(o, 0.12, 3, 5); dash(-o, 0.12, 3, 5); }
      if (road.median) { strip(P, e, s0, s1, road.median / 2 + 0.25, 0.12); strip(P, e, s0, s1, -road.median / 2 - 0.25, 0.12); } strip(P, e, s0, s1, run - 0.22, 0.12); strip(P, e, s0, s1, -run + 0.22, 0.12); }
    if (road.park > 1 && road.walk >= 1.5) for (const sd of [1, -1]) for (let s = s0 + 5; s < s1 - 5; s += 5.8) strip(P, e, s, s + 0.1, sd * (run + road.park / 2), road.park - 0.2);
    // Crossings and stop lines
    for (const [has, sg] of [[cA, 1], [cB, -1]] as const) if (has) {
      const j = sg > 0 ? e.trimA : e.len - e.trimB, c = j + sg * CROSS_AT, a = Math.min(c - CROSS_W / 2, c + CROSS_W / 2);
      for (let o = -e.hw + 0.5; o < e.hw - 0.2; o += 1.0) strip(P, e, a, a + CROSS_W, o + 0.05, 0.5);
      const st = j + sg * STOP_AT, inner = road.median / 2 + 0.15; // incoming side only: right of the travel direction towards the node
      strip(P, e, st - 0.17, st + 0.17, -sg * (inner + run) / 2, run - inner - 0.1);
      if (road.lanes >= 4) for (let l = 0; l < road.lanes / 2; l++) { const p = along(e, j + sg * 13), q = offsetPose(p, -sg * (road.median / 2 + road.laneW * (l + 0.5))); decal(D(q), q[0], q[1], Math.atan2(-sg * p.tx, -sg * p.tz), 1.3, 3.6, roadSignUV(l === 0 ? 'arrowL' : l === road.lanes / 2 - 1 ? 'arrowSR' : 'arrowS'), LIFT + 0.002); }
    }
    // Repairs, manholes: placed as if the newest district were not there, so that those of the older ones stay
    const was = net.older.edges[e.id], p0 = was ? (hasCrossing(net.older, was.a) ? was.trimA + STOP_AT + 0.4 : 0) : s0, p1 = was ? was.len - (hasCrossing(net.older, was.b) ? was.trimB + STOP_AT + 0.4 : 0) : s1;
    if (!e.y) for (let s = p0 + 4; s < p1 - 6; s += r.range(9, 24)) {
      const p = along(e, s), q = offsetPose(p, r.range(-run + 1, run - 1)), yaw = Math.atan2(p.tx, p.tz);
      if (road.median && Math.abs((q[0] - p.x) * -p.tz + (q[1] - p.z) * p.tx) < road.median / 2 + 1) continue;
      if (r.chance(0.42)) decal(D(q), q[0], q[1], yaw, 0.72, 0.72, roadSignUV('manhole'), 0.01);
      else { const w = r.range(0.9, 2.2), l = r.range(1.6, 6), k = r.range(0.84, 1), o = b.soup(q[0], q[1], 'asphaltPatch'); decal(o, q[0], q[1], yaw, w, l, [0, 0, w, l], 0.007, [k, k, k]); }
    }
    // The strip leaves room for every turn: behind a stop line, where a slip road leaves without a crossing, and for the loop at a dead end
    const clear = (id: string, crossing: boolean, trim: number): number => (crossing ? trim + STOP_AT + 3.4 : net.nodes.get(id)!.edges.length < 2 ? 12 : Math.max(1, trim));
    if (road.median > 1 && !e.y) median(e, clear(e.a, cA, e.trimA), e.len - clear(e.b, cB, e.trimB), b, colliders, road.median / 2 - 0.25);
  }
  return colliders;
}

function median(e: Edge, s0: number, s1: number, b: ChunkedBuilder, col: BoxCollider[], h: number): void {
  const H = 0.2, n = Math.ceil((s1 - s0) / 2);
  const P = (s: number, off: number, y: number): readonly [number, number, number] => { const q = offsetPose(along(e, s), off); return [q[0], heightAt(q[0], q[1]) + y, q[1]]; };
  for (let i = 0; i < n; i++) {
    const a = s0 + ((s1 - s0) * i) / n, c = s0 + ((s1 - s0) * (i + 1)) / n, m = along(e, (a + c) / 2), G = b.soup(m.x, m.z, 'grass'), K = b.soup(m.x, m.z, 'curb');
    const face = (o: Soup, v: readonly (readonly [number, number, number])[], nx: number, ny: number, nz: number, k: number): void => { for (const j of [0, 1, 2, 0, 2, 3]) { const p = v[j]!; o.vert(p[0], p[1], p[2], nx, ny, nz, p[0], ny ? p[2] : p[1] + p[0] * 0, k, k, k); } };
    face(G, [P(a, h - 0.15, H + 0.02), P(c, h - 0.15, H + 0.02), P(c, -h + 0.15, H + 0.02), P(a, -h + 0.15, H + 0.02)], 0, 1, 0, 0.95);
    for (const sd of [1, -1]) {
      const rx = -m.tz * sd, rz = m.tx * sd, out = sd * h, inn = sd * (h - 0.15);
      const top = [P(a, out, H), P(c, out, H), P(c, inn, H + 0.01), P(a, inn, H + 0.01)], side = [P(a, out, 0), P(c, out, 0), P(c, out, H), P(a, out, H)];
      face(K, sd > 0 ? top : [...top].reverse(), 0, 1, 0, 1); face(K, sd > 0 ? [...side].reverse() : side, rx, 0, rz, 0.9);
    }
    if (i === 0 || i === n - 1) { const s = i ? s1 : s0, sg = i ? 1 : -1, v = [P(s, -h, 0), P(s, h, 0), P(s, h, H), P(s, -h, H)]; face(K, sg > 0 ? [...v].reverse() : v, m.tx * sg, 0, m.tz * sg, 0.9); }
    const y = heightAt(m.x, m.z); col.push({ x: m.x, y: y + 0.05, z: m.z, hx: h, hy: 0.15, hz: (c - a) / 2 + 0.05, yaw: Math.atan2(m.tx, m.tz), tag: 'median' });
  }
}
