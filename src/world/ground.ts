/**
 * Ground surface: the plan's distance fields are contoured on an adaptive 4 m / 1 m grid, so carriageway, kerb, pavement,
 * squares and quay share exact borders whatever the junction shape. The same triangles feed the physics trimesh.
 */
import { AREAS, CURB, CUTS, ISLAND_AREAS, areaBox, areaField, coastField, heightAt, lawnField, type Area } from './plan';
import type { RoadNetwork } from './roads';
import { ChunkedBuilder } from './meshBuilder';

const MACRO = 4, KERB = 0.17, COPING = 0.55, SEABED = -3.2;
type Vert = number[]; // x, z, coast, road, walk, asphalt, lawn, pedestrian street, area fields…, open cut (only where there is one)
const A0 = 8;

/** Physics cells are small so that building one collider never costs a frame. */
export const COLLISION_CELL = 32;
export interface GroundResult { builder: ChunkedBuilder; collision: Map<string, { v: number[] }>; }
/** Area to generate; limits must be multiples of 4 m. */
export interface Range { x0: number; z0: number; x1: number; z1: number }

export function buildGround(net: RoadNetwork, shade: (x: number, z: number) => number, R: Range): GroundResult {
  const b = new ChunkedBuilder(1e6);
  const collision = new Map<string, { v: number[] }>();
  const nx = Math.ceil((R.x1 - R.x0) / MACRO), nz = Math.ceil((R.z1 - R.z0) / MACRO);
  const here = [...ISLAND_AREAS, ...AREAS].map((a) => ({ a, q: areaBox(a) })).filter(({ q }) => R.x1 > q[0] - 1 && R.x0 < q[2] + 1 && R.z1 > q[1] - 1 && R.z0 < q[3] + 1);
  const open = CUTS.map((a) => ({ a, q: areaBox(a) })).filter(({ q }) => R.x1 > q[0] - 1 && R.x0 < q[2] + 1 && R.z1 > q[1] - 1 && R.z0 < q[3] + 1);

  let areas: Area[] = [], cut: Area | undefined;
  const sample = (x: number, z: number): Vert => {
    const [f, w, h, p] = net.fields(x, z), c = coastField(x, z), v = [x, z, c, f, w, h, w > 0 && c < 3 ? lawnField(x, z, c, w) : 9, p];
    for (const a of areas) v.push(areaField(a, x, z)); if (cut) v.push(areaField(cut, x, z));
    return v;
  };
  const solid = (x: number, z: number): { v: number[] } => {
    const k = `${Math.floor(x / COLLISION_CELL)},${Math.floor(z / COLLISION_CELL)}`;
    let c = collision.get(k);
    if (!c) collision.set(k, (c = { v: [] }));
    return c;
  };
  const poly = (p: Vert[], mat: string, lift: number): void => {
    if (p.length < 3) return;
    const cx = p[0]![0]!, cz = p[0]![1]!, s = b.soup(cx, cz, mat), col = solid(cx, cz);
    for (let i = 1; i + 1 < p.length; i++) {
      let A = p[0]!, B = p[i]!; const C = p[i + 1]!;
      const cr = (B[1]! - A[1]!) * (C[0]! - A[0]!) - (B[0]! - A[0]!) * (C[1]! - A[1]!);
      if (Math.abs(cr) < 1e-5) continue;
      if (cr < 0) [A, B] = [B, A];
      for (const v of [A, B, C]) {
        const x = v[0]!, z = v[1]!, y = heightAt(x, z) + lift, e = 0.5;
        const hx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), hz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e), l = Math.hypot(hx, 1, hz);
        const k = shade(x, z);
        s.vert(x, y, z, -hx / l, 1 / l, -hz / l, x, z, k, k, k);
        col.v.push(x, y, z);
      }
    }
  };
  /** Vertical wall under a contour segment; `low`→`high` side decides the facing. */
  const wall = (seg: [Vert, Vert], mat: string, y0: (x: number, z: number) => number, y1: (x: number, z: number) => number, inside: Vert): void => {
    let [p, q] = seg;
    const dx = q[0]! - p[0]!, dz = q[1]! - p[1]!, l = Math.hypot(dx, dz);
    if (l < 1e-4) return;
    // Normal must point to the `inside` reference vertex (the lower side).
    if ((inside[0]! - p[0]!) * -dz + (inside[1]! - p[1]!) * dx < 0) [p, q] = [q, p];
    const ex = (q[0]! - p[0]!) / l, ez = (q[1]! - p[1]!) / l, N: [number, number] = [-ez, ex];
    const s = b.soup(p[0]!, p[1]!, mat), col = solid(p[0]!, p[1]!);
    const u0 = p[0]! * ex + p[1]! * ez, u1 = u0 + l;
    const A = [p[0]!, y0(p[0]!, p[1]!), p[1]!], B = [q[0]!, y0(q[0]!, q[1]!), q[1]!], C = [q[0]!, y1(q[0]!, q[1]!), q[1]!], D = [p[0]!, y1(p[0]!, p[1]!), p[1]!];
    const o = [A, B, C, A, C, D]; // edge × up = N
    for (const v of o) { s.vert(v[0]!, v[1]!, v[2]!, N[0], 0, N[1], v === A || v === D ? u0 : u1, v[1]!, 0.92, 0.92, 0.92); col.v.push(v[0]!, v[1]!, v[2]!); }
  };

  const classify = (t: Vert[]): void => {
    // Between the walls of a ramp there is nothing, whatever would be here otherwise
    if (cut) { t = clip(t, A0 + areas.length, 0).pos; if (t.length < 3) return; }
    // Sea: everything outside the coast polygon is dropped, leaving a quay wall.
    let c = clip(t, 2, 0);
    if (c.seg && c.neg.length) wall(c.seg, 'quay', () => SEABED, (x, z) => heightAt(x, z) + CURB, farthest(c.pos, 2, 1) ?? t[0]!);
    let rest = c.neg;
    if (rest.length < 3) return;
    c = clip(rest, 3, 0); if (c.neg.length) { const q = clip(c.neg, 5, 1.6); poly(q.neg, 'asphalt', 0); poly(q.pos, 'cobble', 0); }
    if (c.seg && c.pos.length) wall(c.seg, 'curb', heightAt, (x, z) => heightAt(x, z) + CURB, farthest(c.neg, 3, -1) ?? t[0]!);
    rest = c.pos; if (rest.length < 3) return;
    c = clip(rest, 3, KERB); poly(c.neg, 'curb', CURB); rest = c.pos;
    if (rest.length >= 3) { c = clip(rest, 2, -COPING); poly(c.pos, 'coping', CURB); rest = c.neg; }
    if (rest.length >= 3) { c = clip(rest, 4, 0); const q = clip(c.neg, 7, 0); poly(q.neg, 'granite', CURB); poly(q.pos, 'paving', CURB); rest = c.pos; }
    for (let i = 0; i < areas.length && rest.length >= 3; i++) { c = clip(rest, A0 + i, 0); if (areas[i]!.mat !== 'void') poly(c.neg, areas[i]!.mat, CURB); rest = c.pos; }
    if (rest.length >= 3) { c = clip(rest, 6, 0); poly(c.neg, 'grass', CURB); c = clip(c.pos, 4, 7); poly(c.neg, 'paving', CURB); poly(c.pos, 'yard', CURB); } // the pavement goes on to the wall or square beside it
  };

  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x0 = R.x0 + i * MACRO, z0 = R.z0 + j * MACRO;
    areas = here.filter(({ q }) => x0 + MACRO > q[0] - 1 && x0 < q[2] + 1 && z0 + MACRO > q[1] - 1 && z0 < q[3] + 1).map((v) => v.a); cut = open.find(({ q }) => x0 + MACRO > q[0] - 1 && x0 < q[2] + 1 && z0 + MACRO > q[1] - 1 && z0 < q[3] + 1)?.a;
    const c = sample(x0 + 2, z0 + 2), M = 3.6;
    if (c[2]! > M) continue;
    let fine = Math.abs(c[2]!) < M + 0.6 || Math.abs(c[3]!) < M || (c[3]! > 0 && Math.abs(c[4]!) < M) || Math.abs(c[7]!) < M;
    if (!fine && c[4]! > 0) for (let k = A0; k < c.length && !fine; k++) fine = Math.abs(c[k]!) < M;
    const n = fine ? 4 : 1, st = MACRO / n, g: Vert[] = [];
    for (let a = 0; a <= n; a++) for (let e = 0; e <= n; e++) g.push(sample(x0 + a * st, z0 + e * st));
    for (let a = 0; a < n; a++) for (let e = 0; e < n; e++) {
      const A = g[a * (n + 1) + e]!, B = g[a * (n + 1) + e + 1]!, C = g[(a + 1) * (n + 1) + e + 1]!, D = g[(a + 1) * (n + 1) + e]!;
      classify([A, B, C]); classify([A, C, D]);
    }
  }
  return { builder: b, collision };
}

/** Split a convex polygon at field[k] = iso. */
function clip(p: Vert[], k: number, iso: number): { neg: Vert[]; pos: Vert[]; seg: [Vert, Vert] | null } {
  let allNeg = true, allPos = true;
  for (const v of p) if (v[k]! < iso) allPos = false; else allNeg = false;
  if (allNeg) return { neg: p, pos: [], seg: null };
  if (allPos) return { neg: [], pos: p, seg: null };
  const neg: Vert[] = [], pos: Vert[] = [], cut: Vert[] = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[i]!, b = p[(i + 1) % p.length]!, da = a[k]! - iso, db = b[k]! - iso;
    (da < 0 ? neg : pos).push(a);
    if (da < 0 !== db < 0) { const t = da / (da - db), m = a.map((v, q) => v + (b[q]! - v) * t); neg.push(m); pos.push(m); cut.push(m); }
  }
  return { neg, pos, seg: cut.length === 2 ? [cut[0]!, cut[1]!] : null };
}
function farthest(p: Vert[], k: number, sign: number): Vert | undefined {
  let best: Vert | undefined;
  for (const v of p) if (!best || v[k]! * sign > best[k]! * sign) best = v;
  return best;
}
