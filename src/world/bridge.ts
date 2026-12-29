/** The two suspension bridges over the Bosphorus: drivable deck, barriers, box girder, towers, main cables, hangers, lamps. One generator, two designs. */
import { BRIDGE, BRIDGE2, CHUNK, CURB, heightAt } from './plan';
import { along, offsetPose, roadY, type Edge, type RoadNetwork } from './roads';
import { ChunkedBuilder, type P3, type RGB, type Soup } from './meshBuilder';
import { boardUV } from './signs';
import type { BoxCollider, Placement } from './buildings';

/** `deck`: triangles to drive on, per chunk; what stands behind "|" in a key is a part with a collider of its own. */
export interface BridgeOut { colliders: BoxCollider[]; props: Placement[]; lamps: { x: number; y: number; z: number }[]; deck: Map<string, number[]> }
const GLOW = 1.9; /** Glow whose tint in the city shader is a calm warm white. */ const WARM = 1.584;
export interface BridgeDesign {
  plan: typeof BRIDGE | typeof BRIDGE2; name: string; /** What lies beyond the end one drives to, and beyond the start. */ ends: readonly [string, string];
  steel: RGB; /** Fairing and underside of the deck. */ girder: RGB; dark: RGB; conc: RGB;
  /** Offset of cables and tower legs from the axis, height of the saddles, main cable height above the deck at mid-span; metres along the axis where the cables end, measured from both landings. */
  cable: number; top: number; sag: number; rope: number; anchors: readonly [number, number];
  /** Fairing: half width at the widest point, its depth below the deck, half width of the flat underside, metres over which it draws in beside towers and anchor blocks (0: a step). */
  nose: readonly [number, number, number, number];
  /** Pairs of hangers: distance between the pairs, half distance at the cable and at the deck, offset and depth of their feet, radius, colour. */
  hangers: { step: number; at: readonly [cable: number, deck: number]; foot: readonly [number, number]; r: number; col: RGB };
  /** Metres from the nearer tower to the piers of the approach spans: before the first, after the second. */
  piers: readonly [readonly number[], readonly number[]];
  /** Portal of three beams with lamps on the median, or gate with a pointed arch, floodlit, lamps on both edges. */
  gate: boolean;
}
export const FIRST: BridgeDesign = {
  plan: BRIDGE, name: '15 TEMMUZ ŞEHİTLER KÖPRÜSÜ', ends: ['AVRUPA', 'ASYA'], steel: [0.6, 0.63, 0.66], girder: [0.6, 0.63, 0.66], dark: [0.33, 0.35, 0.37], conc: [0.72, 0.71, 0.68], cable: 14.6, top: 92, sag: 4, rope: 0.34, anchors: [0, 0],
  nose: [14.1, 0.7, 8.6, 0], hangers: { step: 12, at: [0, 5.2], foot: [14.05, 0.6], r: 0.055, col: [0.5, 0.52, 0.55] }, piers: [[140, 94, 47], [44, 88, 132]], gate: false,
};
/** Own design: white towers whose legs lean in below the deck and close to a pointed arch above it, broad thin deck with sharp edges, upright hangers. */
export const NORTHERN: BridgeDesign = {
  plan: BRIDGE2, name: 'KUZEY KÖPRÜSÜ', ends: ['ASYA', 'AVRUPA'], steel: [0.82, 0.8, 0.75], girder: [0.5, 0.56, 0.59], dark: [0.2, 0.25, 0.28], conc: [0.74, 0.72, 0.67], cable: 17.6, top: 108, sag: 5, rope: 0.4, anchors: [96, 0],
  nose: [17.3, 0.85, 9.6, 9], hangers: { step: 16, at: [0.55, 0.55], foot: [17.2, 0.8], r: 0.085, col: [0.7, 0.69, 0.66] }, piers: [[240, 192, 144, 96, 48], [45, 90, 135]], gate: true,
};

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

export function buildBridge(net: RoadNetwork, b: ChunkedBuilder, design: BridgeDesign = FIRST): BridgeOut {
  const out: BridgeOut = { colliders: [], props: [], lamps: [], deck: new Map() }, e = net.edges.find((q) => q.road.id === design.plan.road) as Edge | undefined; if (!e) return out;
  const { steel: STEEL, girder: BELLY, dark: DARK, conc: CONC, cable: CABLE, top: TOP, gate } = design, [NOSE, DROP, FLAT] = design.nose, { cableY, noseAt, A0, A1, stops } = shape(e, design), RIB: RGB = [BELLY[0] * 0.62, BELLY[1] * 0.62, BELLY[2] * 0.62];
  const L = e.len, H = e.hw, W = H + e.road.walk, [T0, T1] = design.plan.towers, GIRDER = design.plan.girder;
  const y = (s: number): number => roadY(e, s, 0, 0), P = (s: number, off: number, dy: number): P3 => { const q = offsetPose(along(e, s), off); return [q[0], y(s) + dy, q[1]]; }, abs = (s: number, off: number, h: number): P3 => { const q = offsetPose(along(e, s), off); return [q[0], h, q[1]]; };
  const dir = (s: number, side: number, up: number, fwd = 0): P3 => { const p = along(e, s); return [-p.tz * side + p.tx * fwd, up, p.tx * side + p.tz * fwd]; };
  const S = (s: number, mat: string): Soup => { const p = along(e, s); return b.soup(p.x, p.z, mat); };
  const wall = (s: number, off: number, len: number, half: number, base: number, top: number, tag = 'prop'): void => { const p = along(e, s), q = offsetPose(p, off); out.colliders.push({ x: q[0], y: y(s) + (base + top) / 2, z: q[1], hx: half, hy: (top - base) / 2, hz: len / 2, yaw: Math.atan2(p.tx, p.tz), tag }); };
  const atTower = (s: number, m: number): boolean => Math.abs(s - T0) < m || Math.abs(s - T1) < m;

  /** Box across the axis at `t`: offsets, heights, half depth below and above. */
  const boxAt = (t: number, a0: number, a1: number, h0: number, h1: number, d0: number, d1: number, c: RGB, soup: Soup): void => {
    const q = (off: number, h: number, ds: number): P3 => abs(t + ds, off, h);
    for (const sd of [1, -1]) face(soup, q(a0, h0, sd * d0), q(a1, h0, sd * d0), q(a1, h1, sd * d1), q(a0, h1, sd * d1), dir(t, 0, 0, sd), c); face(soup, q(a0, h0, -d0), q(a0, h0, d0), q(a0, h1, d1), q(a0, h1, -d1), dir(t, -1, 0), c); face(soup, q(a1, h0, -d0), q(a1, h0, d0), q(a1, h1, d1), q(a1, h1, -d1), dir(t, 1, 0), c); face(soup, q(a0, h1, -d1), q(a1, h1, -d1), q(a1, h1, d1), q(a0, h1, d1), [0, 1, 0], c); face(soup, q(a0, h0, -d0), q(a1, h0, -d0), q(a1, h0, d0), q(a0, h0, d0), [0, -1, 0], c);
  };

  // Deck in 4 m steps: carriageway, raised edges, median and side barriers, box girder
  const n = Math.round(L / STEP);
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
      const n0 = gate ? noseAt(s0) : atTower(m, 4.5) ? W + 0.05 : NOSE, n1 = gate ? noseAt(s1) : n0; face(st, P(s0, sd * W, CURB), P(s1, sd * W, CURB), P(s1, sd * n1, -DROP), P(s0, sd * n0, -DROP), dir(m, sd * 0.6, 0.6), BELLY); face(st, P(s0, sd * n0, -DROP), P(s1, sd * n1, -DROP), P(s1, sd * FLAT, -GIRDER), P(s0, sd * FLAT, -GIRDER), dir(m, sd * 0.4, -0.8), BELLY);
      if (i % 3 === 0) face(st, P(s0, sd * (n0 + 0.01), -DROP), P(s0 + 0.18, sd * (n0 + 0.01), -DROP), P(s0 + 0.18, sd * FLAT, -GIRDER - 0.02), P(s0, sd * FLAT, -GIRDER - 0.02), dir(m, sd * 0.4, -0.8), DARK);
      if (gate) face(S(m, 'lampPanel'), P(s0, sd * (W + 0.02), 0.9), P(s1, sd * (W + 0.02), 0.9), P(s1, sd * (W + 0.02), 1.02), P(s0, sd * (W + 0.02), 1.02), dir(m, sd, 0), [0.85, 0.8, 0.7], WARM); // line of light along the railing
      if (gate) { // edge rib and inner rib of the box, crossbeams of the fairing
        for (const x of [FLAT - 0.1, 3.7]) { for (const f of [1, -1]) face(st, P(s0, sd * x + f * 0.09, -GIRDER), P(s1, sd * x + f * 0.09, -GIRDER), P(s1, sd * x + f * 0.09, -GIRDER - 0.42), P(s0, sd * x + f * 0.09, -GIRDER - 0.42), dir(m, f, 0), RIB); face(st, P(s0, sd * x - 0.16, -GIRDER - 0.42), P(s1, sd * x - 0.16, -GIRDER - 0.42), P(s1, sd * x + 0.16, -GIRDER - 0.42), P(s0, sd * x + 0.16, -GIRDER - 0.42), [0, -1, 0], RIB); }
        if (i % 2 === 0) { const q = (ds: number, k: number, low: number): P3 => P(m + ds, sd * (FLAT + (noseAt(m) - FLAT) * k), -GIRDER + (GIRDER - DROP) * k - low); for (const f of [1, -1]) face(st, q(f * 0.12, 0, 0), q(f * 0.12, 0.96, 0), q(f * 0.12, 0.96, 0.12), q(f * 0.12, 0, 0.4), dir(m, 0, 0, f), RIB); face(st, q(-0.2, 0, 0.4), q(-0.2, 0.96, 0.12), q(0.2, 0.96, 0.12), q(0.2, 0, 0.4), dir(m, sd * 0.2, -1), RIB); }
        for (const [y0, y1] of [[0.86, 0.92], [0.4, 0.44]] as const) for (const f of [1, -1]) face(st, P(s0, sd * 0.72, -GIRDER - 1.62 + y0), P(s1, sd * 0.72, -GIRDER - 1.62 + y0), P(s1, sd * 0.72, -GIRDER - 1.62 + y1), P(s0, sd * 0.72, -GIRDER - 1.62 + y1), dir(m, f, 0), DARK); // rails of the walk
        face(st, P(m - 0.05, sd * 0.72, -GIRDER - 1.62), P(m + 0.05, sd * 0.72, -GIRDER - 1.62), P(m + 0.05, sd * 0.72, -GIRDER), P(m - 0.05, sd * 0.72, -GIRDER), dir(m, sd, 0), DARK);
      }
    }
    if (gate) {
      for (const f of [1, -1]) face(st, P(s0, -0.75, -GIRDER - 1.62), P(s1, -0.75, -GIRDER - 1.62), P(s1, 0.75, -GIRDER - 1.62), P(s0, 0.75, -GIRDER - 1.62), [0, f, 0], RIB); // maintenance walk
      if (i % 2 === 0) { for (const f of [1, -1]) face(st, P(m + f * 0.14, -FLAT, -GIRDER), P(m + f * 0.14, FLAT, -GIRDER), P(m + f * 0.14, FLAT, -GIRDER - 0.4), P(m + f * 0.14, -FLAT, -GIRDER - 0.4), dir(m, 0, 0, f), RIB); face(st, P(m - 0.24, -FLAT, -GIRDER - 0.4), P(m + 0.24, -FLAT, -GIRDER - 0.4), P(m + 0.24, FLAT, -GIRDER - 0.4), P(m - 0.24, FLAT, -GIRDER - 0.4), [0, -1, 0], RIB); }
    }
    face(st, P(s0, -FLAT, -GIRDER), P(s1, -FLAT, -GIRDER), P(s1, FLAT, -GIRDER), P(s0, FLAT, -GIRDER), [0, -1, 0], BELLY);
  }
  if (gate) for (const s of [0.5, T0, T1, L - 0.5]) for (const ds of [-0.16, 0.16]) for (const sd of [1, -1]) face(S(s, 'metalB'), P(s + ds - 0.07, sd * 0.45, 0.012), P(s + ds + 0.07, sd * 0.45, 0.012), P(s + ds + 0.07, sd * H, 0.012), P(s + ds - 0.07, sd * H, 0.012), [0, 1, 0], [0.12, 0.13, 0.14]); // expansion joints
  for (let s = 6; s < L; s += 12) { const len = Math.min(12, (L - s) * 2) + 0.3; wall(s, 0, len, 0.25, -0.3, 0.95); for (const sd of [1, -1]) { wall(s, sd * (H + 0.24), len, 0.1, -0.3, 1.05); wall(s, sd * (W + 0.05), len, 0.12, -0.3, 1.5); } }

  // Towers: tapered legs from the ground, three cross beams
  if (gate) for (const t of [T0, T1]) gateTower(t); else for (const t of [T0, T1]) {
    const o = S(t, 'metalB'), low = (sd: number): number => heightAt(...offsetPose(along(e, t), sd * CABLE)) - 4, leg = (h: number): [number, number] => { const k = Math.max(0, Math.min(1, h / TOP)); return [2.1 - 0.55 * k, 3.4 - 1.0 * k]; };
    const box = (a0: number, a1: number, h0: number, h1: number, d0: number, d1: number, c: RGB, soup = o): void => boxAt(t, a0, a1, h0, h1, d0, d1, c, soup);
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

  // Main cables: straight backstays, parabola between the towers; pairs of hangers
  for (const sd of [1, -1]) {
    const C = (s: number): P3 => abs(s, sd * CABLE, cableY(s)), { step, at: [k0, k1], foot, r, col } = design.hangers; const at = stops;
    for (let i = 0; i + 1 < at.length; i++) { const a = at[i]!, c = at[i + 1]!; bar(S((a + c) / 2, 'metalB'), C(a), C(c), design.rope, 8, STEEL); const m = (a + c) / 2, q = C(m); led(S(m, 'lampPanel'), q, 0.2, gate ? WARM : GLOW); }
    for (let s = T0 + 14; s < T1 - 8; s += step) for (const k of [-1, 1]) bar(S(s, 'metalB'), C(s + k * k0), P(s + k * k1, sd * foot[0], -foot[1]), r, 4, col);
    // Anchor blocks
    for (const s of [A0, A1]) { const c: RGB = CONC, o = S(s === A1 ? A1 - 1 : A0 + 1, 'concreteB'), g = heightAt(...offsetPose(along(e, s), sd * CABLE)) - 3, f = s === A1 ? -1 : 1; const q = (off: number, h: number, ds: number): P3 => abs2(e, s, sd * CABLE + off, h, ds * f); const h0 = y(s) + 3.2, h1 = y(s) + 1.2;
      for (const j of [1, -1]) face(o, q(j * 1.75, g, -9), q(j * 1.75, g, 4), q(j * 1.75, h1, 4), q(j * 1.75, h0, -9), dir(s, j, 0), c); face(o, q(-1.75, h0, -9), q(1.75, h0, -9), q(1.75, h1, 4), q(-1.75, h1, 4), [0, 1, 0], c); face(o, q(-1.75, g, 4), q(1.75, g, 4), q(1.75, h1, 4), q(-1.75, h1, 4), dir(s, 0, 0, f), c); face(o, q(-1.75, g, -9), q(1.75, g, -9), q(1.75, h0, -9), q(-1.75, h0, -9), dir(s, 0, 0, -f), c);
      const p = along(e, s), z = offsetPose(p, sd * CABLE); out.colliders.push({ x: z[0] - p.tx * 2.5 * f, y: y(s) - 2, z: z[1] - p.tz * 2.5 * f, hx: 1.75, hy: 5, hz: 6.5, yaw: Math.atan2(p.tx, p.tz), tag: 'building' }); }
  }
  // Abutments and the piers of the approach spans
  for (const s of [0, L]) { const f = s ? -1 : 1, o = S(s ? L - 1 : 1, 'concreteB'), Q = (off: number, h: number, ds: number): P3 => P(s + ds * f, off, h); for (const j of [1, -1]) face(o, Q(j * (W - 0.1), -14, 0), Q(j * (W - 0.1), -14, 9), Q(j * (W - 0.1), 0.05, 9), Q(j * (W - 0.1), 0.05, 0), dir(s, j, 0), CONC); face(o, Q(-W, -14, 9), Q(W, -14, 9), Q(W, -GIRDER, 9), Q(-W, -GIRDER, 9), dir(s, 0, 0, f), CONC);
    if (gate) { const p = along(e, s + 4.5 * f); out.colliders.push({ x: p.x, y: y(s) - 7.4, z: p.z, hx: W - 0.1, hy: 6.9, hz: 4.5, yaw: Math.atan2(p.tx, p.tz), tag: 'invisible' }); } }
  if (gate) for (const [k, list] of design.piers.entries()) for (const d of list) pier(k ? T1 + d : T0 - d);
  else for (const s of [...design.piers[0].map((d) => T0 - d), ...design.piers[1].map((d) => T1 + d)]) {
    if (s < 14 || s > L - 14) continue; const p = along(e, s), yaw = Math.atan2(p.tx, p.tz), o = S(s, 'concreteB');
    for (const off of [-6.5, 6.5]) { const q = offsetPose(p, off), g = heightAt(...q); if (net.fields(...q)[1] < 1) continue; bar(o, [q[0], g - 2, q[1]], [q[0], y(s) - GIRDER - 1.2, q[1]], 1.25, 16, CONC); out.colliders.push({ x: q[0], y: g + 4, z: q[1], hx: 1.15, hy: 6, hz: 1.15, yaw, tag: 'building' }); }
    const c = (off: number, dy: number, ds: number): P3 => P(s + ds, off, dy), h1 = -GIRDER, h0 = h1 - 1.6; for (const f of [1, -1]) { face(o, c(-9, h0, f * 1.5), c(9, h0, f * 1.5), c(9, h1, f * 1.5), c(-9, h1, f * 1.5), dir(s, 0, 0, f), CONC); face(o, c(f * 9, h0, -1.5), c(f * 9, h0, 1.5), c(f * 9, h1, 1.5), c(f * 9, h1, -1.5), dir(s, f, 0), CONC); } face(o, c(-9, h0, -1.5), c(9, h0, -1.5), c(9, h0, 1.5), c(-9, h0, 1.5), [0, -1, 0], CONC);
  }
  // Lamps on both edges, or double ones on the median
  if (gate) for (let s = 14, sd = 1; s < L - 8; s += 17, sd = -sd) { const p = along(e, s), q = offsetPose(p, sd * (H + 0.75)), h = offsetPose(p, sd * (H - 3.6)); out.props.push({ id: 'street_lamp', x: q[0], y: y(s) + CURB, z: q[1], yaw: Math.atan2(p.tz * sd, -p.tx * sd) }); out.lamps.push({ x: h[0], y: y(s) + 7.7, z: h[1] }); }
  else for (let s = 16; s < L - 8; s += 31) for (const sd of [1, -1]) { const p = along(e, s), q = offsetPose(p, sd * 0.05), h = offsetPose(p, sd * 2.2); out.props.push({ id: 'street_lamp', x: q[0], y: y(s) + 0.85, z: q[1], yaw: Math.atan2(-p.tz * sd, p.tx * sd) }); out.lamps.push({ x: h[0], y: y(s) + 8.4, z: h[1] }); }
  // Name board over each approach
  for (const [s, f] of [[24, 1], [L - 24, -1]] as const) {
    const o = S(s, 'metalB'); for (const off of [-W + 0.4, W - 0.4]) bar(o, P(s, off, 0), P(s, off, 7.6), 0.17, 8, STEEL); for (const h of [6.2, 7.5]) bar(o, P(s, -W + 0.4, h), P(s, W - 0.4, h), 0.12, 6, STEEL);
    const q = (off: number, h: number, ds: number): P3 => P(s + ds * f, off * f, h), uv = boardUV(design.name); for (const c of [-5.8, 5.8]) face(o, q(c + 4.3, 5.7, -0.15), q(c - 4.3, 5.7, -0.15), q(c - 4.3, 7.9, -0.15), q(c + 4.3, 7.9, -0.15), dir(s, 0, 0, f), DARK);
    for (const [text, h0, h1] of [[design.name, 6.85, 7.75], [design.ends[f > 0 ? 0 : 1], 5.85, 6.75]] as const) { const c = 5.8, t = text === design.name ? uv : boardUV(text); face(S(s, 'board'), q(c - 4.1, h0, -0.2), q(c + 4.1, h0, -0.2), q(c + 4.1, h1, -0.2), q(c - 4.1, h1, -0.2), dir(s, 0, 0, -f), [1, 1, 1], GLOW, t); }
    for (const off of [-W + 0.4, W - 0.4]) wall(s, off, 0.4, 0.2, 0, 7);
  }
  return out;

  /** Gate of the northern bridge: eight-sided legs that lean in up to the deck, a beam below it, a pointed arch with open spandrels above. */
  function gateTower(t: number): void {
    const o = S(t, 'steelLit'), D = y(t), lean = legs(D, TOP), Q = (off: number, h: number, ds: number): P3 => abs(t + ds, off, h), p = along(e!, t), yaw = Math.atan2(p.tx, p.tz);
    for (const sd of [1, -1]) {
      const g = heightAt(...offsetPose(p, sd * 21)) - 3; boxAt(t, sd * 21 - 5.2, sd * 21 + 5.2, g - 2, Math.max(g + 3 + 1.6, 1.9), 7.4, 6.8, CONC, S(t, 'concreteB'));
      const ring = (h: number): P3[] => { const [c, w, d] = lean(h), k = 0.8; return ([[w - k, d], [w, d - k], [w, k - d], [w - k, -d], [k - w, -d], [-w, k - d], [-w, d - k], [k - w, d]] as const).map(([a, ds]) => Q(sd * c + a, h, ds)); }, H0 = [g, ...Array.from({ length: 12 }, (_, i) => Math.ceil((g + 5) / 9) * 9 + i * 9).filter((h) => h < TOP - 3), TOP];
      for (let i = 0; i + 1 < H0.length; i++) { // sections of 9 m with a dark joint
        const A = ring(H0[i]!), B = ring(H0[i + 1]!), J = ring(H0[i + 1]! - 0.16), axis = Q(sd * lean(H0[i]!)[0], 0, 0);
        for (let k = 0; k < 8; k++) { const j = (k + 1) % 8, a = A[k]!, c = A[j]!, side: P3 = [(a[0] + c[0]) / 2 - axis[0], 0, (a[2] + c[2]) / 2 - axis[2]]; face(o, a, c, J[j]!, J[k]!, side, STEEL, WARM); face(S(t, 'metalB'), J[k]!, J[j]!, B[j]!, B[k]!, side, DARK); }
      }
      boxAt(t, sd * CABLE - 2, sd * CABLE + 2, TOP, TOP + 0.9, 3, 3, DARK, S(t, 'metalB')); boxAt(t, sd * CABLE - 1.3, sd * CABLE + 1.3, TOP + 0.9, TOP + 3.4, 2.2, 1.6, [0.9, 0.84, 0.72], S(t, 'lampPanel')); boxAt(t, sd * CABLE - 1.5, sd * CABLE + 1.5, TOP + 3.4, TOP + 3.9, 2.3, 1.8, STEEL, S(t, 'metalB')); boxAt(t, sd * CABLE - 0.2, sd * CABLE + 0.2, TOP + 3.9, TOP + 6.4, 0.2, 0.06, STEEL, S(t, 'metalB')); boxAt(t, sd * CABLE - 0.25, sd * CABLE + 0.25, TOP + 6.4, TOP + 6.9, 0.25, 0.25, [1, 0.1, 0.06], S(t, 'lampPanel'));
      const low = offsetPose(p, sd * 20), high = offsetPose(p, sd * CABLE); out.colliders.push({ x: low[0], y: (g + D - 4) / 2, z: low[1], hx: 3.2, hy: (D - 4 - g) / 2, hz: 3.9, yaw, tag: 'building' }, { x: high[0], y: (D - 4 + TOP) / 2, z: high[1], hx: 2, hy: (TOP - D + 4) / 2, hz: 3.1, yaw, tag: 'building' }); const c = offsetPose(p, sd * 21); out.colliders.push({ x: c[0], y: g + 1.8, z: c[1], hx: 5.2, hy: 2.8, hz: 7, yaw, tag: 'building' });
    }
    boxAt(t, -CABLE - 0.4, CABLE + 0.4, D - 7.6, D - 3, 2.3, 2.3, STEEL, o); boxAt(t, -CABLE, CABLE, TOP - 4.2, TOP - 1.4, 1.5, 1.5, STEEL, o);
    // Arch rib, and slender posts between it and the beam
    const N = 12, inner = (x: number): number => archAt(x, TOP), V = Array.from({ length: 2 * N + 1 }, (_, i) => { const x = SPAN * Math.sin(((i - N) / N) * (Math.PI / 2)); return [x, inner(x)] as const; }), outer = (x: number, h: number): readonly [number, number] => [x * 1.02, h + 2.3];
    for (let i = 0; i < 2 * N; i++) { const [x0, h0] = V[i]!, [x1, h1] = V[i + 1]!, [X0, G0] = outer(x0, h0), [X1, G1] = outer(x1, h1), m = (x0 + x1) / 2; for (const f of [1, -1]) face(o, Q(x0, h0, f * 1.3), Q(x1, h1, f * 1.3), Q(X1, G1, f * 1.3), Q(X0, G0, f * 1.3), dir(t, 0, 0, f), STEEL, WARM); face(o, Q(x0, h0, -1.3), Q(x1, h1, -1.3), Q(x1, h1, 1.3), Q(x0, h0, 1.3), dir(t, -Math.sign(m) * 0.6, -0.8), STEEL, WARM); face(o, Q(X0, G0, -1.3), Q(X1, G1, -1.3), Q(X1, G1, 1.3), Q(X0, G0, 1.3), dir(t, Math.sign(m) * 0.6, 0.8), STEEL, WARM); }
    for (const x of [3.2, 6.4, 9.6, 12.8]) for (const sd of [1, -1]) boxAt(t, sd * x - 0.28, sd * x + 0.28, inner(x) + 2, TOP - 4.1, 0.7, 0.7, STEEL, o);
  }
  /** Two slender blades and a crossbeam below an approach span. */
  function pier(s: number): void {
    const p = along(e!, s), yaw = Math.atan2(p.tx, p.tz), o = S(s, 'concreteB'), top = y(s) - GIRDER; if ([-7, 7].some((off) => net.fields(...offsetPose(p, off))[1] < 1.5) || top - heightAt(p.x, p.z) < 2.5) return;
    for (const off of [-7, 7]) { const q = offsetPose(p, off), g = heightAt(...q) - 2; boxAt(s, off - 1.5, off + 1.5, g, top - 1.7, 1.25, 0.85, CONC, o); out.colliders.push({ x: q[0], y: (g + top) / 2, z: q[1], hx: 1.5, hy: (top - g) / 2, hz: 1.1, yaw, tag: 'building' }); }
    boxAt(s, -9.4, 9.4, top - 1.8, top, 1.15, 1.3, CONC, o);
  }
}
/** Half width of the opening of the gate. */
const SPAN = 16;
/** Underside of the arch at `x` metres from the axis. */
const archAt = (x: number, top: number): number => { const R = 27.5, a = Math.min(SPAN, Math.abs(x)); return top - 32 + Math.sqrt(Math.max(0, R * R - (a + R - SPAN) ** 2)); };
/** Legs of the gate at a height: offset from the axis, half width, half depth. */
const legs = (deck: number, top: number) => (h: number): [number, number, number] => { const k = Math.max(0, Math.min(1, (h + 4) / deck)), u = Math.max(0, (h - deck) / (top - deck)); return [21 - 3.4 * k, 2.5 - 0.6 * k - 0.3 * u, 4.1 - 0.9 * k - 0.6 * u]; };
/** Length of the pieces the deck is made of. */
const STEP = 4;
/** Lines both the real bridge and its picture in the far city follow; `stops`: ends of the pieces of the main cables. */
function shape(e: Edge, { plan, anchors, top, sag, nose: [wide, , , ease] }: BridgeDesign): { cableY: (s: number) => number; noseAt: (s: number) => number; A0: number; A1: number; stops: number[] } {
  const [T0, T1] = plan.towers, mid = (T0 + T1) / 2, A0 = anchors[0], A1 = e.len - anchors[1], y = (s: number): number => roadY(e, s, 0, 0), W = e.hw + e.road.walk + 0.15;
  return {
    A0, A1, stops: [A0, ...Array.from({ length: Math.floor((A1 - A0) / 8) }, (_, i) => A0 + (i + 1) * 8).filter((s) => !(Math.abs(s - T0) < 4 || Math.abs(s - T1) < 4) && s < A1 - 3), T0, T1, A1].sort((a, c) => a - c),
    cableY: (s) => { if (s < T0) return y(A0) + 0.6 + (top + 0.6 - y(A0)) * Math.pow((s - A0) / (T0 - A0), 1.06); if (s > T1) return y(A1) + 0.6 + (top + 0.6 - y(A1)) * Math.pow((A1 - s) / (A1 - T1), 1.06); const u = (s - mid) / (T1 - mid), low = y(mid) + sag; return low + (top + 1.2 - low) * u * u; },
    noseAt: (s) => { let k = 1; for (const [c, r] of [[T0, 5], [T1, 5], [A0 - 2.5, 8], [A1, 8], [0, 9], [e.len, 9]] as const) k = Math.min(k, Math.max(0, (Math.abs(s - c) - r) / ease)); return W + (wide - W) * k * k * (3 - 2 * k); },
  };
}
/** Joins neighbouring pieces of the real bridge as long as they belong to the same chunk: whatever part of the city is loaded, near and far pieces meet without a gap or an overlap. */
export function runs(e: Edge, stops: readonly number[], most: number): [from: number, to: number, mid: number][] {
  const key = (i: number): string => { const p = along(e, (stops[i]! + stops[i + 1]!) / 2); return `${Math.floor(p.x / CHUNK)},${Math.floor(p.z / CHUNK)}`; }, out: [number, number, number][] = [];
  for (let i = 0; i + 1 < stops.length;) { let j = i + 1; while (j + 1 < stops.length && j - i < most && key(j) === key(i)) j++; out.push([stops[i]!, stops[j]!, (stops[i]! + stops[i + 1]!) / 2]); i = j; }
  return out;
}
export const deckStops = (len: number): number[] => { const n = Math.round(len / STEP); return Array.from({ length: n + 1 }, (_, i) => (i * len) / n); };
/** The northern bridge for the far city: the same lines with a few thick strokes, less than 3000 triangles. */
export function farBridge(net: RoadNetwork, b: ChunkedBuilder, design: BridgeDesign = NORTHERN): void {
  const e = net.edges.find((q) => q.road.id === design.plan.road)!, L = e.len, W = e.hw + e.road.walk, { cable: C, top, nose: [, drop, flat], steel, girder: belly, plan: { towers, girder } } = design, { cableY, noseAt, A0, stops } = shape(e, design), y = (s: number): number => roadY(e, s, 0, 0);
  const P = (s: number, off: number, h: number): P3 => { const q = offsetPose(along(e, s), off); return [q[0], h, q[1]]; }, dir = (s: number, side: number, up: number, fwd = 0): P3 => { const p = along(e, s); return [-p.tz * side + p.tx * fwd, up, p.tx * side + p.tz * fwd]; }, S = (s: number, m: string): Soup => { const p = along(e, s); return b.soup(p.x, p.z, m); }, lamp: RGB = [0.95, 0.86, 0.7];
  for (const [s0, s1, m] of runs(e, deckStops(L), 6)) {
    const o = S(m, 'farRoof'), strip = (a: number, h0: number, c: number, h1: number, a1: number, c1: number, k: RGB, out: P3): void => face(o, P(s0, a, y(s0) + h0), P(s1, a1, y(s1) + h0), P(s1, c1, y(s1) + h1), P(s0, c, y(s0) + h1), out, k), n0 = noseAt(s0), n1 = noseAt(s1);
    strip(-W, 0.2, W, 0.2, -W, W, [0.13, 0.13, 0.135], [0, 1, 0]); strip(-flat, -girder, flat, -girder, -flat, flat, belly, [0, -1, 0]);
    for (const sd of [1, -1]) { strip(sd * W, 0.9, sd * n0, -drop, sd * W, sd * n1, belly, dir(m, sd * 0.6, 0.6)); strip(sd * n0, -drop, sd * flat, -girder, sd * n1, sd * flat, belly, dir(m, sd * 0.4, -0.8)); face(S(m, 'lampPanel'), P(s0, sd * (W + 0.1), y(s0) + 0.4), P(s1, sd * (W + 0.1), y(s1) + 0.4), P(s1, sd * (W + 0.1), y(s1) + 1.7), P(s0, sd * (W + 0.1), y(s0) + 1.7), dir(m, sd, 0), lamp, WARM); }
  }
  for (const sd of [1, -1]) for (const [i, [a, c, m]] of runs(e, stops, 3).entries()) { bar(S(m, 'farRoof'), P(a, sd * C, cableY(a)), P(c, sd * C, cableY(c)), 0.5, 3, steel); if (i % 2 === 0) led(S(m, 'lampPanel'), P(m, sd * C, cableY(m) + 0.8), 0.7, WARM); if (m > towers[0] + 12 && m < towers[1] - 12) for (const f of [1, -1]) face(S(m, 'farRoof'), P(m - 0.12, sd * C, y(m)), P(m + 0.12, sd * C, y(m)), P(m + 0.12, sd * C, cableY(m)), P(m - 0.12, sd * C, cableY(m)), dir(m, f, 0), [0.45, 0.45, 0.43]); }
  // Piers and anchor blocks: four walls each
  const post = (s: number, off: number, w: number, d: number, h1: number): void => { const h0 = heightAt(...offsetPose(along(e, s), off)) - 2, o = S(s, 'farRoof'); for (const f of [1, -1]) { face(o, P(s + f * d, off - w, h0), P(s + f * d, off + w, h0), P(s + f * d, off + w, h1), P(s + f * d, off - w, h1), dir(s, 0, 0, f), design.conc); face(o, P(s - d, off + f * w, h0), P(s + d, off + f * w, h0), P(s + d, off + f * w, h1), P(s - d, off + f * w, h1), dir(s, f, 0), design.conc); } };
  for (const sd of [1, -1]) { for (const [k, list] of design.piers.entries()) for (const q of list) { const s = k ? towers[1] + q : towers[0] - q; post(s, sd * 7, 1.5, 1.1, y(s) - girder); } post(A0 + 1, sd * C, 1.75, 6, y(A0) + 3); }
  for (const t of towers) {
    const o = S(t, 'steelLit'), D = y(t), lean = legs(D, top), box = (a0: number, a1: number, h0: number, h1: number, c0: number, c1: number, d0: number, d1: number, k: RGB = steel, soup = o): void => { const q = (off: number, h: number, ds: number): P3 => P(t + ds, off, h); for (const f of [1, -1]) face(soup, q(a0, h0, f * d0), q(a1, h0, f * d0), q(c1, h1, f * d1), q(c0, h1, f * d1), dir(t, 0, 0, f), k, WARM); face(soup, q(a0, h0, -d0), q(a0, h0, d0), q(c0, h1, d1), q(c0, h1, -d1), dir(t, -1, 0), k, WARM); face(soup, q(a1, h0, -d0), q(a1, h0, d0), q(c1, h1, d1), q(c1, h1, -d1), dir(t, 1, 0), k, WARM); };
    for (const sd of [1, -1]) { for (const [h0, h1] of [[-2, D], [D, top]] as const) { const [c0, w0, d0] = lean(h0), [c1, w1, d1] = lean(h1); box(sd * c0 - w0, sd * c0 + w0, h0, h1, sd * c1 - w1, sd * c1 + w1, d0, d1); } box(sd * C - 1.4, sd * C + 1.4, top, top + 3.6, sd * C - 1.4, sd * C + 1.4, 2, 1.6, lamp, S(t, 'lampPanel')); }
    box(-C, C, D - 7.6, D - 3, -C, C, 2.3, 2.3); box(-C, C, top - 4.2, top - 1.4, -C, C, 1.5, 1.5);
    for (let i = -6; i < 6; i++) { const X = (j: number): number => SPAN * Math.sin((j / 6) * (Math.PI / 2)), a = X(i), c = X(i + 1), h0 = archAt(a, top), h1 = archAt(c, top); for (const f of [1, -1]) face(o, P(t + f * 1.3, a, h0), P(t + f * 1.3, c, h1), P(t + f * 1.3, c, h1 + 2.4), P(t + f * 1.3, a, h0 + 2.4), dir(t, 0, 0, f), steel, WARM); face(o, P(t - 1.3, a, h0), P(t - 1.3, c, h1), P(t + 1.3, c, h1), P(t + 1.3, a, h0), dir(t, -Math.sign(a + c) * 0.6, -0.8), steel, WARM); }
  }
}
/** Point beside the end of the edge, `ds` metres beyond it. */
function abs2(e: Edge, s: number, off: number, h: number, ds: number): P3 { const p = along(e, s), q = offsetPose(p, off); return [q[0] + p.tx * ds, h, q[1] + p.tz * ds]; }
/** Small light on the cable, visible from every side. */
function led(o: Soup, c: P3, r: number, glow: number): void {
  const V: P3[] = [[r, 0, 0], [0, 0, r], [-r, 0, 0], [0, 0, -r]], t: P3 = [c[0], c[1] - 0.45 - r, c[2]], u: P3 = [c[0], c[1] - 0.45 + r, c[2]];
  for (let i = 0; i < 4; i++) { const a = V[i]!, b = V[(i + 1) % 4]!, A: P3 = [c[0] + a[0], c[1] - 0.45, c[2] + a[2]], B: P3 = [c[0] + b[0], c[1] - 0.45, c[2] + b[2]]; for (const [p, q, w, up] of [[A, u, B, 1], [B, t, A, -1]] as const) for (const v of [p, q, w]) o.vert(v[0], v[1], v[2], (a[0] + b[0]) / r / 2, up * 0.5, (a[2] + b[2]) / r / 2, 0, 0, 1, 0.95, 0.85, glow); }
}
