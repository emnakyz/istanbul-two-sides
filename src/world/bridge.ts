/** The Bosphorus suspension bridge: drivable deck, barriers, box girder, portal towers, main cables, inclined hangers, lamps. */
import { BRIDGE, CHUNK, CURB, heightAt } from './plan';
import { along, offsetPose, roadY, type Edge, type RoadNetwork } from './roads';
import { ChunkedBuilder, type P3, type RGB, type Soup } from './meshBuilder';
import { boardUV } from './signs';
import type { BoxCollider, Placement } from './buildings';

/** `deck`: triangles to drive on, per chunk. */
export interface BridgeOut { colliders: BoxCollider[]; props: Placement[]; lamps: { x: number; y: number; z: number }[]; deck: Map<string, number[]> }
const STEEL: RGB = [0.6, 0.63, 0.66], DARK: RGB = [0.33, 0.35, 0.37], CONC: RGB = [0.72, 0.71, 0.68], GLOW = 1.9;
/** Offset of cables and tower legs from the axis, height of the saddles, main cable height above the deck at mid-span. */
const CABLE = 14.6, TOP = 92, SAG = 4;

const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: P3): P3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, dot = (a: P3, b: P3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Quad facing `out`; UVs in metres along its own edges. */
export function face(o: Soup, a: P3, b: P3, c: P3, d: P3, out: P3, col: RGB, ext = 0, uv?: readonly [number, number, number, number]): void {
  let n = unit(cross(sub(b, a), sub(d, a))); let q = [a, b, c, d]; const w = Math.hypot(...sub(b, a)), h = Math.hypot(...sub(d, a)), t = uv ?? [0, 0, w, h]; let T: [number, number][] = [[t[0], t[1]], [t[2], t[1]], [t[2], t[3]], [t[0], t[3]]];
  if (dot(n, out) < 0) { n = [-n[0], -n[1], -n[2]]; q = [a, d, c, b]; T = [T[0]!, T[3]!, T[2]!, T[1]!]; }
  for (const k of [0, 1, 2, 0, 2, 3]) { const p = q[k]!; o.vert(p[0], p[1], p[2], n[0], n[1], n[2], T[k]![0], T[k]![1], col[0], col[1], col[2], ext); }
}
/** Round bar with smooth normals. */
export function bar(o: Soup, a: P3, b: P3, r: number, n: number, col: RGB): void {
  const d = unit(sub(b, a)), u = unit(cross(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d)), v = cross(d, u), l = Math.hypot(...sub(b, a));
  const N = (i: number): P3 => { const t = (i / n) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); return [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s]; };
  for (let i = 0; i < n; i++) { const p = N(i), q = N(i + 1), V: [P3, P3, number, number][] = [[a, p, i, 0], [a, q, i + 1, 0], [b, q, i + 1, l], [b, p, i, l]]; for (const k of [0, 1, 2, 0, 2, 3]) { const [e, m, uu, vv] = V[k]!; o.vert(e[0] + m[0] * r, e[1] + m[1] * r, e[2] + m[2] * r, m[0], m[1], m[2], uu * 0.3, vv, col[0], col[1], col[2]); } }
}

export function buildBridge(net: RoadNetwork, b: ChunkedBuilder): BridgeOut {
  const out: BridgeOut = { colliders: [], props: [], lamps: [], deck: new Map() }, e = net.edges.find((q) => q.road.id === BRIDGE.road) as Edge | undefined; if (!e) return out;
  const L = e.len, H = e.hw, W = H + e.road.walk, [T0, T1] = BRIDGE.towers, mid = (T0 + T1) / 2;
  const y = (s: number): number => roadY(e, s, 0, 0), P = (s: number, off: number, dy: number): P3 => { const q = offsetPose(along(e, s), off); return [q[0], y(s) + dy, q[1]]; }, abs = (s: number, off: number, h: number): P3 => { const q = offsetPose(along(e, s), off); return [q[0], h, q[1]]; };
  const dir = (s: number, side: number, up: number, fwd = 0): P3 => { const p = along(e, s); return [-p.tz * side + p.tx * fwd, up, p.tx * side + p.tz * fwd]; };
  const S = (s: number, mat: string): Soup => { const p = along(e, s); return b.soup(p.x, p.z, mat); };
  const wall = (s: number, off: number, len: number, half: number, base: number, top: number, tag = 'prop'): void => { const p = along(e, s), q = offsetPose(p, off); out.colliders.push({ x: q[0], y: y(s) + (base + top) / 2, z: q[1], hx: half, hy: (top - base) / 2, hz: len / 2, yaw: Math.atan2(p.tx, p.tz), tag }); };
  const atTower = (s: number, m: number): boolean => Math.abs(s - T0) < m || Math.abs(s - T1) < m;

  // Deck in 4 m steps: carriageway, raised edges, median and side barriers, box girder
  const STEP = 4, n = Math.round(L / STEP);
  for (let i = 0; i < n; i++) {
    const s0 = (i * L) / n, s1 = ((i + 1) * L) / n, m = (s0 + s1) / 2, col: number[] = [], up: P3 = [0, 1, 0], road = S(m, 'asphalt'), edge = S(m, 'concreteB'), st = S(m, 'metalB');
    const top = (o: Soup, a: number, c: number, dy: number, k: RGB, solid = true): void => { const v = [P(s0, a, dy), P(s0, c, dy), P(s1, c, dy), P(s1, a, dy)] as const; const nrm = up; for (const j of [0, 1, 2, 0, 2, 3]) { const p = v[j]!; o.vert(p[0], p[1], p[2], nrm[0], nrm[1], nrm[2], p[0], p[2], ...k); if (solid) col.push(...p); } };
    // +off is right of the travel direction: from left to right with s growing faces up
    top(road, -H, H, 0, [1, 1, 1]); for (const sd of [1, -1]) { const a = sd > 0 ? H : -W, c = sd > 0 ? W : -H; top(edge, a, c, CURB, CONC); face(edge, P(s0, sd * H, 0), P(s1, sd * H, 0), P(s1, sd * H, CURB), P(s0, sd * H, CURB), dir(m, -sd, 0), CONC); }
    const k = col, key = `${Math.floor(along(e, m).x / CHUNK)},${Math.floor(along(e, m).z / CHUNK)}`, d = out.deck.get(key); if (d) d.push(...k); else out.deck.set(key, [...k]);
    // Median: concrete safety barrier with a sloped foot
    for (const sd of [1, -1]) { for (const [x0, h0, x1, h1] of [[0.42, 0, 0.3, 0.12], [0.3, 0.12, 0.16, 0.4], [0.16, 0.4, 0.1, 0.92]] as const) face(edge, P(s0, sd * x0, h0), P(s1, sd * x0, h0), P(s1, sd * x1, h1), P(s0, sd * x1, h1), dir(m, sd, 0.3), CONC); }
    face(edge, P(s0, -0.1, 0.92), P(s1, -0.1, 0.92), P(s1, 0.1, 0.92), P(s0, 0.1, 0.92), up, CONC);
    for (const sd of [1, -1]) {
      // Crash barrier between carriageway and service strip, railing on the outside
      for (const [h0, h1] of [[0.42, 0.72], [0.86, 1.02]] as const) { face(st, P(s0, sd * (H + 0.18), h0), P(s1, sd * (H + 0.18), h0), P(s1, sd * (H + 0.18), h1), P(s0, sd * (H + 0.18), h1), dir(m, -sd, 0), STEEL); face(st, P(s0, sd * (H + 0.26), h0), P(s1, sd * (H + 0.26), h0), P(s1, sd * (H + 0.26), h1), P(s0, sd * (H + 0.26), h1), dir(m, sd, 0), STEEL); face(st, P(s0, sd * (H + 0.18), h1), P(s1, sd * (H + 0.18), h1), P(s1, sd * (H + 0.26), h1), P(s0, sd * (H + 0.26), h1), up, STEEL); }
      bar(st, P(s0, sd * (H + 0.22), 0), P(s0, sd * (H + 0.22), 1), 0.06, 4, DARK); bar(st, P(s0, sd * (W - 0.08), CURB), P(s0, sd * (W - 0.08), 1.45), 0.05, 4, STEEL); bar(st, P(s0 + STEP / 2, sd * (W - 0.08), CURB), P(s0 + STEP / 2, sd * (W - 0.08), 1.45), 0.05, 4, STEEL);
      for (const h of [0.5, 0.8, 1.1, 1.45]) bar(st, P(s0, sd * (W - 0.08), h), P(s1, sd * (W - 0.08), h), h > 1.4 ? 0.055 : 0.03, 4, STEEL);
      // Streamlined girder: nose, sloped underside
      const nose = atTower(m, 4.5) ? W + 0.05 : 14.1; face(st, P(s0, sd * W, CURB), P(s1, sd * W, CURB), P(s1, sd * nose, -0.7), P(s0, sd * nose, -0.7), dir(m, sd * 0.6, 0.6), STEEL); face(st, P(s0, sd * nose, -0.7), P(s1, sd * nose, -0.7), P(s1, sd * 8.6, -BRIDGE.girder), P(s0, sd * 8.6, -BRIDGE.girder), dir(m, sd * 0.4, -0.8), STEEL);
      if (i % 3 === 0) face(st, P(s0, sd * (nose + 0.01), -0.7), P(s0 + 0.18, sd * (nose + 0.01), -0.7), P(s0 + 0.18, sd * 8.6, -BRIDGE.girder - 0.02), P(s0, sd * 8.6, -BRIDGE.girder - 0.02), dir(m, sd * 0.4, -0.8), DARK);
    }
    face(st, P(s0, -8.6, -BRIDGE.girder), P(s1, -8.6, -BRIDGE.girder), P(s1, 8.6, -BRIDGE.girder), P(s0, 8.6, -BRIDGE.girder), [0, -1, 0], STEEL);
  }
  for (let s = 6; s < L; s += 12) { const len = Math.min(12, (L - s) * 2) + 0.3; wall(s, 0, len, 0.25, -0.3, 0.95); for (const sd of [1, -1]) { wall(s, sd * (H + 0.24), len, 0.1, -0.3, 1.05); wall(s, sd * (W + 0.05), len, 0.12, -0.3, 1.5); } }

  // Towers: tapered legs from the ground, three cross beams
  for (const t of [T0, T1]) {
    const o = S(t, 'metalB'), low = (sd: number): number => heightAt(...offsetPose(along(e, t), sd * CABLE)) - 4, leg = (h: number): [number, number] => { const k = Math.max(0, Math.min(1, h / TOP)); return [2.1 - 0.55 * k, 3.4 - 1.0 * k]; };
    const box = (a0: number, a1: number, h0: number, h1: number, d0: number, d1: number, c: RGB, soup = o): void => { // off range, height range, half depth below and above
      const q = (off: number, h: number, ds: number): P3 => abs(t + ds, off, h);
      for (const sd of [1, -1]) face(soup, q(a0, h0, sd * d0), q(a1, h0, sd * d0), q(a1, h1, sd * d1), q(a0, h1, sd * d1), dir(t, 0, 0, sd), c); face(soup, q(a0, h0, -d0), q(a0, h0, d0), q(a0, h1, d1), q(a0, h1, -d1), dir(t, -1, 0), c); face(soup, q(a1, h0, -d0), q(a1, h0, d0), q(a1, h1, d1), q(a1, h1, -d1), dir(t, 1, 0), c); face(soup, q(a0, h1, -d1), q(a1, h1, -d1), q(a1, h1, d1), q(a0, h1, d1), [0, 1, 0], c); face(soup, q(a0, h0, -d0), q(a1, h0, -d0), q(a1, h0, d0), q(a0, h0, d0), [0, -1, 0], c);
    };
    for (const sd of [1, -1]) {
      const g = low(sd); let h0 = g; box(sd * CABLE - 5, sd * CABLE + 5, g - 2, Math.max(g + 4.4, 1.9), 6.5, 6, CONC, S(t, 'concreteB'));
      for (let h1 = Math.ceil((g + 6) / 6) * 6; h0 < TOP; h1 += 6) { const hh = Math.min(TOP, h1), [w0, d0] = leg(h0), [w1, d1] = leg(hh), q = (off: number, h: number, ds: number): P3 => abs(t + ds, sd * CABLE + off, h);
        for (const f of [1, -1]) { face(o, q(-w0, h0, f * d0), q(w0, h0, f * d0), q(w1, hh, f * d1), q(-w1, hh, f * d1), dir(t, 0, 0, f), STEEL); face(o, q(f * w0, h0, -d0), q(f * w0, h0, d0), q(f * w1, hh, d1), q(f * w1, hh, -d1), dir(t, f, 0), STEEL); }
        box(sd * CABLE - w1 - 0.05, sd * CABLE + w1 + 0.05, hh - 0.14, hh, d1 + 0.05, d1 + 0.05, DARK); h0 = hh; }
      box(sd * CABLE - 1.9, sd * CABLE + 1.9, TOP, TOP + 1.5, 2.9, 2.2, DARK); box(sd * CABLE - 0.25, sd * CABLE + 0.25, TOP + 1.5, TOP + 2.4, 0.25, 0.25, [1, 0.1, 0.06], S(t, 'lampPanel'));
      { const p = along(e, t), q = offsetPose(p, sd * CABLE); out.colliders.push({ x: q[0], y: (g + TOP) / 2, z: q[1], hx: 2, hy: (TOP - g) / 2, hz: 3.3, yaw: Math.atan2(p.tx, p.tz), tag: 'building' }, { x: q[0], y: g + 2, z: q[1], hx: 5, hy: 2.4, hz: 6.3, yaw: Math.atan2(p.tx, p.tz), tag: 'building' }); }
    }
    for (const [h, hh] of [[TOP - 8, TOP - 2.6], [60, 65], [y(t) - 8.2, y(t) - 3.2]] as const) { box(-CABLE + 1.4, CABLE - 1.4, h, hh, 2.1, 2.1, STEEL); for (const sd of [1, -1]) box(-CABLE + 1.4, CABLE - 1.4, sd > 0 ? hh - 0.3 : h, sd > 0 ? hh : h + 0.3, 2.2, 2.2, DARK); }
  }

  // Main cables: straight backstays, parabola between the towers; pairs of inclined hangers every 12 m
  const cableY = (s: number): number => { if (s < T0) return y(0) + 0.6 + (TOP + 0.6 - y(0)) * Math.pow(s / T0, 1.06); if (s > T1) return y(L) + 0.6 + (TOP + 0.6 - y(L)) * Math.pow((L - s) / (L - T1), 1.06); const u = (s - mid) / (T1 - mid), low = y(mid) + SAG; return low + (TOP + 1.2 - low) * u * u; };
  for (const sd of [1, -1]) {
    const C = (s: number): P3 => abs(s, sd * CABLE, cableY(s)); const at = [0, ...Array.from({ length: Math.floor(L / 8) }, (_, i) => (i + 1) * 8).filter((s) => !atTower(s, 4) && s < L - 3), T0, T1, L].sort((a, c) => a - c);
    for (let i = 0; i + 1 < at.length; i++) { const a = at[i]!, c = at[i + 1]!; bar(S((a + c) / 2, 'metalB'), C(a), C(c), 0.34, 8, STEEL); const m = (a + c) / 2, q = C(m); led(S(m, 'lampPanel'), q, 0.2); }
    for (let s = T0 + 14; s < T1 - 8; s += 12) for (const k of [-5.2, 5.2]) bar(S(s, 'metalB'), C(s), P(s + k, sd * 14.05, -0.6), 0.055, 4, [0.5, 0.52, 0.55]);
    // Anchor blocks
    for (const s of [0, L]) { const c: RGB = CONC, o = S(s ? L - 1 : 1, 'concreteB'), g = heightAt(...offsetPose(along(e, s), sd * CABLE)) - 3, f = s ? -1 : 1; const q = (off: number, h: number, ds: number): P3 => abs2(e, s, sd * CABLE + off, h, ds * f); const h0 = y(s) + 3.2, h1 = y(s) + 1.2;
      for (const j of [1, -1]) face(o, q(j * 1.75, g, -9), q(j * 1.75, g, 4), q(j * 1.75, h1, 4), q(j * 1.75, h0, -9), dir(s, j, 0), c); face(o, q(-1.75, h0, -9), q(1.75, h0, -9), q(1.75, h1, 4), q(-1.75, h1, 4), [0, 1, 0], c); face(o, q(-1.75, g, 4), q(1.75, g, 4), q(1.75, h1, 4), q(-1.75, h1, 4), dir(s, 0, 0, f), c); face(o, q(-1.75, g, -9), q(1.75, g, -9), q(1.75, h0, -9), q(-1.75, h0, -9), dir(s, 0, 0, -f), c);
      const p = along(e, s), z = offsetPose(p, sd * CABLE); out.colliders.push({ x: z[0] - p.tx * 2.5 * f, y: y(s) - 2, z: z[1] - p.tz * 2.5 * f, hx: 1.75, hy: 5, hz: 6.5, yaw: Math.atan2(p.tx, p.tz), tag: 'building' }); }
  }
  // Abutments and the piers of the approach spans
  for (const s of [0, L]) { const f = s ? -1 : 1, o = S(s ? L - 1 : 1, 'concreteB'), Q = (off: number, h: number, ds: number): P3 => P(s + ds * f, off, h); for (const j of [1, -1]) face(o, Q(j * (W - 0.1), -14, 0), Q(j * (W - 0.1), -14, 9), Q(j * (W - 0.1), 0.05, 9), Q(j * (W - 0.1), 0.05, 0), dir(s, j, 0), CONC); face(o, Q(-W, -14, 9), Q(W, -14, 9), Q(W, -BRIDGE.girder, 9), Q(-W, -BRIDGE.girder, 9), dir(s, 0, 0, f), CONC); }
  for (const s of [T0 - 140, T0 - 94, T0 - 47, T1 + 44, T1 + 88, T1 + 132]) {
    if (s < 14 || s > L - 14) continue; const p = along(e, s), yaw = Math.atan2(p.tx, p.tz), o = S(s, 'concreteB');
    for (const off of [-6.5, 6.5]) { const q = offsetPose(p, off), g = heightAt(...q); if (net.fields(...q)[1] < 1) continue; bar(o, [q[0], g - 2, q[1]], [q[0], y(s) - BRIDGE.girder - 1.2, q[1]], 1.25, 16, CONC); out.colliders.push({ x: q[0], y: g + 4, z: q[1], hx: 1.15, hy: 6, hz: 1.15, yaw, tag: 'building' }); }
    const c = (off: number, dy: number, ds: number): P3 => P(s + ds, off, dy), h1 = -BRIDGE.girder, h0 = h1 - 1.6; for (const f of [1, -1]) { face(o, c(-9, h0, f * 1.5), c(9, h0, f * 1.5), c(9, h1, f * 1.5), c(-9, h1, f * 1.5), dir(s, 0, 0, f), CONC); face(o, c(f * 9, h0, -1.5), c(f * 9, h0, 1.5), c(f * 9, h1, 1.5), c(f * 9, h1, -1.5), dir(s, f, 0), CONC); } face(o, c(-9, h0, -1.5), c(9, h0, -1.5), c(9, h0, 1.5), c(-9, h0, 1.5), [0, -1, 0], CONC);
  }
  // Double lamps on the median
  for (let s = 16; s < L - 8; s += 31) for (const sd of [1, -1]) { const p = along(e, s), q = offsetPose(p, sd * 0.05), h = offsetPose(p, sd * 2.2); out.props.push({ id: 'street_lamp', x: q[0], y: y(s) + 0.85, z: q[1], yaw: Math.atan2(-p.tz * sd, p.tx * sd) }); out.lamps.push({ x: h[0], y: y(s) + 8.4, z: h[1] }); }
  // Name board over each approach
  for (const [s, f] of [[24, 1], [L - 24, -1]] as const) {
    const o = S(s, 'metalB'); for (const off of [-W + 0.4, W - 0.4]) bar(o, P(s, off, 0), P(s, off, 7.6), 0.17, 8, STEEL); for (const h of [6.2, 7.5]) bar(o, P(s, -W + 0.4, h), P(s, W - 0.4, h), 0.12, 6, STEEL);
    const q = (off: number, h: number, ds: number): P3 => P(s + ds * f, off * f, h), uv = boardUV('15 TEMMUZ ŞEHİTLER KÖPRÜSÜ'); for (const c of [-5.8, 5.8]) face(o, q(c + 4.3, 5.7, -0.15), q(c - 4.3, 5.7, -0.15), q(c - 4.3, 7.9, -0.15), q(c + 4.3, 7.9, -0.15), dir(s, 0, 0, f), DARK);
    for (const [text, h0, h1] of [['15 TEMMUZ ŞEHİTLER KÖPRÜSÜ', 6.85, 7.75], [f > 0 ? 'AVRUPA' : 'ASYA', 5.85, 6.75]] as const) { const c = 5.8, t = text === '15 TEMMUZ ŞEHİTLER KÖPRÜSÜ' ? uv : boardUV(text); face(S(s, 'board'), q(c - 4.1, h0, -0.2), q(c + 4.1, h0, -0.2), q(c + 4.1, h1, -0.2), q(c - 4.1, h1, -0.2), dir(s, 0, 0, -f), [1, 1, 1], GLOW, t); }
    for (const off of [-W + 0.4, W - 0.4]) wall(s, off, 0.4, 0.2, 0, 7);
  }
  return out;
}
/** Point beside the end of the edge, `ds` metres beyond it. */
function abs2(e: Edge, s: number, off: number, h: number, ds: number): P3 { const p = along(e, s), q = offsetPose(p, off); return [q[0] + p.tx * ds, h, q[1] + p.tz * ds]; }
/** Small light on the cable, visible from every side. */
function led(o: Soup, c: P3, r: number): void {
  const V: P3[] = [[r, 0, 0], [0, 0, r], [-r, 0, 0], [0, 0, -r]], t: P3 = [c[0], c[1] - 0.45 - r, c[2]], u: P3 = [c[0], c[1] - 0.45 + r, c[2]];
  for (let i = 0; i < 4; i++) { const a = V[i]!, b = V[(i + 1) % 4]!, A: P3 = [c[0] + a[0], c[1] - 0.45, c[2] + a[2]], B: P3 = [c[0] + b[0], c[1] - 0.45, c[2] + b[2]]; for (const [p, q, w, up] of [[A, u, B, 1], [B, t, A, -1]] as const) for (const v of [p, q, w]) o.vert(v[0], v[1], v[2], (a[0] + b[0]) / r / 2, up * 0.5, (a[2] + b[2]) / r / 2, 0, 0, 1, 0.95, 0.85, GLOW); }
}
