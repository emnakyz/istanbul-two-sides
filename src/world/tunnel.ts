/**
 * The road tunnel under the Bosphorus. One cross-section for everything: what is seen inside (tubeMesh, with a material of its own), what cars, people and cameras
 * touch (solids in the chunks, buildTunnel) and where a free camera may be (keepInside). The open ramps with their walls, slats and portals are built like the rest of the city.
 */
import { CHUNK, CURB, TUNNEL_SIGNS, heightAt } from './plan';
import { along, offsetPose, roadY, type Edge, type RoadNetwork } from './roads';
import { bar, face, type BridgeOut } from './bridge';
import type { ChunkedBuilder, P3, RGB, Soup } from './meshBuilder';
import { boardUV } from './signs';

/** Surfaces of the tube, told apart by its shader (rendering/tunnelView.ts). */
export const KIND = { road: 0, kerb: 1, walk: 2, base: 3, panel: 4, band: 5, vault: 6, lamp: 7, sign: 8, metal: 9, retro: 10, niche: 11 } as const;
type Kind = (typeof KIND)[keyof typeof KIND];

/** Section of one tube: middle of the tube from the middle of the road, half width at its widest, height of that place, height of the vault above and depth of the curve below it, shape between ellipse and box. */
export const TUBE = { mid: 5.32, wide: 4.97, at: 2, rise: 4.75, dip: 5.5, pow: 2.3, crown: 6.75, shell: 0.55 } as const;
/** Outer edge of the walkway, half width of the wall between the tubes at its foot. */
const WALK = 10, FOOT = 0.62;
/** Half width of the tube at a height above the road. */
export const widthAt = (h: number): number => TUBE.wide * Math.max(0, 1 - (Math.abs(h - TUBE.at) / (h > TUBE.at ? TUBE.rise : TUBE.dip)) ** TUBE.pow) ** (1 / TUBE.pow);
/** Height of the vault at a distance from the middle of the tube. */
export const vaultAt = (x: number): number => TUBE.at + TUBE.rise * Math.max(0, 1 - (Math.abs(x) / TUBE.wide) ** TUBE.pow) ** (1 / TUBE.pow);
/** Rows of lamps: distance from the middle of the tube, height of their underside, metres from lamp to lamp, length of one. */
export const LAMPS = { x: 2.55, h: 5.98, step: 4, len: 1.6 } as const;

interface Side { x0: number; h0: number; x1: number; h1: number; kind: Kind; /** Normals at both ends, towards the inside: x away from the middle of the road, h up. */ n: readonly [number, number, number, number]; outer: boolean }
/** The section as short straight pieces, x from the middle of the road outwards, in the right-hand tube; the other one is its mirror image. */
const SECTION: readonly Side[] = ((): Side[] => {
  const out: Side[] = [], flat = (x0: number, h0: number, x1: number, h1: number, kind: Kind, outer = false): void => { let a = h0 - h1, b = x1 - x0; const l = Math.hypot(a, b); a /= l; b /= l; if (a * (TUBE.mid - (x0 + x1) / 2) + b * (2.8 - (h0 + h1) / 2) < 0) { a = -a; b = -b; } out.push({ x0, h0, x1, h1, kind, n: [a, b, a, b], outer }); };
  flat(FOOT, 0, 8.9, 0, KIND.road); flat(8.9, 0, 8.9, CURB, KIND.kerb); flat(8.9, CURB, WALK, CURB, KIND.walk);
  for (const outer of [true, false]) { const q = (h: number, inset = 0): number => TUBE.mid + (outer ? 1 : -1) * (widthAt(h) - inset), foot = outer ? WALK : FOOT; flat(foot, outer ? CURB : 0, q(0.9), 0.9, KIND.base, outer); flat(q(0.9), 0.9, q(2), 2, KIND.panel, outer); flat(q(2), 2, q(3), 3, KIND.panel, outer); flat(q(3), 3, q(3.05, 0.16), 3.05, KIND.band, outer); flat(q(3.05, 0.16), 3.05, q(3.25, 0.16), 3.25, KIND.band, outer); flat(q(3.25, 0.16), 3.25, q(3.27), 3.27, KIND.band, outer); }
  const n = 14, p0 = Math.asin(((3.27 - TUBE.at) / TUBE.rise) ** (TUBE.pow / 2)), at = (i: number): [number, number, number, number] => { const p = p0 + ((Math.PI - 2 * p0) * i) / n, c = Math.cos(p), s = Math.sin(p), e = 2 / TUBE.pow, x = TUBE.wide * Math.sign(c) * Math.abs(c) ** e, h = TUBE.rise * s ** e, a = -Math.sign(x) * (Math.abs(x) / TUBE.wide) ** (TUBE.pow - 1) / TUBE.wide, b = -((h / TUBE.rise) ** (TUBE.pow - 1)) / TUBE.rise, l = Math.hypot(a, b); return [TUBE.mid + x, TUBE.at + h, a / l, b / l]; };
  for (let i = 0; i < n; i++) { const a = at(i), b = at(i + 1); out.push({ x0: a[0], h0: a[1], x1: b[0], h1: b[1], kind: KIND.vault, n: [a[2], a[3], b[2], b[3]], outer: i < n / 2 }); }
  return out;
})();

const road = (net: RoadNetwork): Edge | undefined => net.edges.find((e) => e.road.tube);
/** Point of the tunnel: metres along it, to the right of its middle, above the road. */
const place = (e: Edge) => (s: number, off: number, h: number): P3 => { const q = offsetPose(along(e, s), off); return [q[0], roadY(e, s, 0, 0) + h, q[1]]; };
/** Recesses in the outer walls, by turns with an emergency phone and with a door to the escape way. */
const NICHE = { w: 2.6, h: 2.45, deep: 0.9, step: 116 } as const;
const niches = (e: Edge): { s: number; door: boolean }[] => { const [a, b] = e.road.tube!, n = Math.floor((b - a - 70) / NICHE.step); return Array.from({ length: n + 1 }, (_, i) => ({ s: (a + b) / 2 + (i - n / 2) * NICHE.step, door: i % 2 === 1 })); };
/** Ends of the pieces the tube is made of: 5 m or shorter, with a joint at both sides of every recess. */
const joints = (e: Edge): number[] => { const [a, b] = e.road.tube!, n = Math.ceil((b - a) / 5), l = niches(e).flatMap((q) => [q.s - NICHE.w / 2, q.s + NICHE.w / 2]), out = [...Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n).filter((s) => !l.some((v) => Math.abs(v - s) < 0.8)), ...l]; return out.sort((p, q) => p - q); };
const inNiche = (list: readonly { s: number }[], m: number): boolean => list.some((q) => Math.abs(q.s - m) < NICHE.w / 2);

/** Stretches where water and sea bed, two endless planes, would be seen inside a ramp or a tube: from, to (x, z). */
export function dryGaps(net: RoadNetwork): { sea: readonly [number, number, number, number]; bed: readonly [number, number, number, number] }[] {
  const e = road(net); if (!e) return []; const low = (k: number, y: number): number => { let u = 0; while (roadY(e, k ? e.len - u : u, 0, 0) > y) u += 2; return u; }, at = (k: number, u: number): readonly [number, number] => { const p = along(e, k ? e.len - u : u); return [p.x, p.z]; };
  return [0, 1].map((k) => ({ sea: [...at(k, 0), ...at(k, low(k, -TUBE.crown - 0.4))] as const, bed: [...at(k, low(k, -3.4)), ...at(k, low(k, -TUBE.crown - 4.4))] as const }));
}
/** Puts a point of a free camera back between the walls if it is in the covered part. */
export function keepInside(net: RoadNetwork, p: { x: number; y: number; z: number }): void {
  const q = net.tunnelAt(p.x, p.z, p.y, 2); if (!q || q.deep < 0) return;
  const h = Math.max(0.25, Math.min(TUBE.crown - 0.4, q.h)), w = widthAt(h) - 0.4, x = Math.max(-w, Math.min(w, Math.abs(q.off) - TUBE.mid)), [a, b, c] = place(q.edge)(q.s, (q.off < 0 ? -1 : 1) * (TUBE.mid + x), h); p.x = a; p.y = b; p.z = c;
}

// ------------------------------------------------------------------ Solids of the tube, open ramps, portals
const CONC: RGB = [0.72, 0.71, 0.68], FAIR: RGB = [0.66, 0.66, 0.64], KERB: RGB = [0.5, 0.5, 0.49], PALE: RGB = [0.84, 0.83, 0.79], DARK: RGB = [0.16, 0.18, 0.2], STEEL: RGB = [0.6, 0.63, 0.66], SEA: RGB = [0.1, 0.42, 0.5], LIGHT: RGB = [0.9, 0.95, 1], GLOW = 1.9;
/** Thickness of the ramp walls and their height above the ground; metres of slats before a portal. */
const WALL = 0.55, RAIL = 0.95, SLATS = 32, SPREAD = 14;

export function buildTunnel(net: RoadNetwork, b: ChunkedBuilder): BridgeOut {
  const out: BridgeOut = { colliders: [], props: [], lamps: [], deck: new Map() }, e = road(net); if (!e) return out;
  const L = e.len, [p0, p1] = e.road.tube!, W = WALK, H = e.hw, P = place(e), list = niches(e);
  const dir = (s: number, side: number, up: number, fwd = 0): P3 => { const p = along(e, s); return [-p.tz * side + p.tx * fwd, up, p.tx * side + p.tz * fwd]; };
  const S = (s: number, mat: string): Soup => { const p = along(e, Math.max(0, Math.min(L, s))); return b.soup(p.x, p.z, mat); };
  /** Two triangles to drive on or bump into, facing `to`; a plain surface as long as the car stays on that side. */
  const solid = (s: number, q: readonly [P3, P3, P3, P3], to: P3, part = ''): void => {
    const [a, c, , d] = q, u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const, v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]] as const, n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] as const, w = n[0] * to[0] + n[1] * to[1] + n[2] * to[2] < 0 ? [q[0], q[3], q[2], q[1]] : q;
    const p = along(e, Math.max(0, Math.min(L, s))), k = `${Math.floor(p.x / CHUNK)},${Math.floor(p.z / CHUNK)}${part}`; let t = out.deck.get(k); if (!t) out.deck.set(k, (t = [])); for (const i of [0, 1, 2, 0, 2, 3]) t.push(...w[i]!);
  };
  const box = (s: number, off: number, len: number, half: number, y0: number, y1: number, tag: string): void => { const p = along(e, s), q = offsetPose(p, off); out.colliders.push({ x: q[0], y: (y0 + y1) / 2, z: q[1], hx: half, hy: (y1 - y0) / 2, hz: len / 2, yaw: Math.atan2(p.tx, p.tz), tag }); };

  // ---- Covered part: the section itself, and a second line of thick boxes behind the walls
  const J = joints(e);
  for (let i = 0; i + 1 < J.length; i++) {
    const s0 = J[i]!, s1 = J[i + 1]!, m = (s0 + s1) / 2, open = inNiche(list, m), y = roadY(e, m, 0, 0);
    for (const sd of [1, -1]) { // each tube has its own collider: half the work at a time while driving
      for (const q of SECTION) if (!(open && q.outer && (q.kind === KIND.base || q.kind === KIND.panel))) solid(m, [P(s0, sd * q.x0, q.h0), P(s1, sd * q.x0, q.h0), P(s1, sd * q.x1, q.h1), P(s0, sd * q.x1, q.h1)], dir(m, sd * (q.n[0] + q.n[2]), q.n[1] + q.n[3]), sd > 0 ? '' : '|2');
      box(m, sd * (WALK + (open ? NICHE.deep : 0) + 0.62), s1 - s0 + 0.1, 0.4, y - 0.3, y + 4, 'invisible');
    }
    box(m, 0, s1 - s0 + 0.1, 0.3, y - 0.3, y + 4, 'invisible');
  }
  for (const q of list) for (const sd of [1, -1]) for (const [a, c, d, f, to] of pocket(q.s)) solid(q.s, [P(a[0], sd * a[1], a[2]), P(c[0], sd * c[1], c[2]), P(d[0], sd * d[1], d[2]), P(f[0], sd * f[1], f[2])], dir(q.s, sd * to[1], to[2], to[0]), sd > 0 ? '' : '|2');

  // ---- Both ramps, `u` metres from the street
  for (const k of [0, 1] as const) {
    const U = k ? L - p1 : p0, f = k ? -1 : 1, at = (u: number): number => (k ? L - u : u), n = Math.round(U / 3), Y = (u: number): number => roadY(e, at(u), 0, 0), G = (u: number, off: number): number => heightAt(...offsetPose(along(e, at(u)), off)) + CURB, ease = (v: number): number => { const t = Math.max(0, Math.min(1, v)); return t * t * (3 - 2 * t); };
    const mix = (a: number, c: number, u: number): number => a + (c - a) * ease(u / SPREAD), half = (u: number): number => mix(6.6, H, u);
    /** On the first metres the road takes over the slope of the ground across it. */
    const R = (u: number, off: number, h: number): P3 => { const p = P(at(u), off, h), t = Math.min(1, u / 5); return t < 1 ? [p[0], (heightAt(p[0], p[2]) + h) * (1 - t) + p[1] * t, p[2]] : p; };
    const Z = (u: number, off: number, y: number): P3 => { const q = offsetPose(along(e, at(u)), off); return [q[0], y, q[1]]; };
    const roof = (u: number): number => Math.max(G(u, -W), G(u, 0), G(u, W), Y(u) + 6) + 0.2, cover = (u: number): boolean => u > U - SLATS - 1.5, top = (u: number, sd: number): number => Math.max(G(u, sd * (W + WALL)) + RAIL, cover(u) ? roof(u) + 0.75 : -99), shade = (u: number): number => 1 - 0.72 * ease((u - (U - SLATS)) / SLATS);
    const tint = (c: RGB, q: number): RGB => [c[0] * q, c[1] * q, c[2] * q];
    for (let i = 0; i < n; i++) {
      const u0 = (i * U) / n, u1 = ((i + 1) * U) / n, m = (u0 + u1) / 2, s = at(m), dk = shade(m), up: P3 = [0, 1, 0], asphalt = S(s, 'asphalt'), fair = S(s, 'plaster'), c = fair, st = S(s, 'metalB');
      { const q: [P3, P3, P3, P3] = [R(u0, -half(u0), 0), R(u1, -half(u1), 0), R(u1, half(u1), 0), R(u0, half(u0), 0)], mid = [R(u0, 0, 0), R(u1, 0, 0)] as const; for (const [a, d, g, h] of [[q[0], q[1], mid[1], mid[0]], [mid[0], mid[1], q[2], q[3]]] as const) { face(asphalt, a, d, g, h, up, [dk, dk, dk]); solid(s, [a, d, g, h], up); } }
      for (const sd of [1, -1]) {
        const a = R(u0, sd * half(u0), CURB), d = R(u1, sd * half(u1), CURB), g = R(u1, sd * W, CURB), h = R(u0, sd * W, CURB), k0 = R(u0, sd * half(u0), 0), k1 = R(u1, sd * half(u1), 0), ins = dir(s, -sd, 0), t0 = top(u0, sd), t1 = top(u1, sd);
        face(c, a, d, g, h, up, tint(KERB, dk)); solid(s, [a, d, g, h], up); face(c, k0, k1, d, a, ins, tint(KERB, dk)); solid(s, [k0, k1, d, a], ins);
        // Retaining wall: fair-faced concrete with joints, coping, and the back of the parapet above the ground
        const w0 = Z(u0, sd * W, t0), w1 = Z(u1, sd * W, t1), o0 = Z(u0, sd * (W + WALL), t0), o1 = Z(u1, sd * (W + WALL), t1), g0 = Z(u0, sd * (W + WALL), G(u0, sd * (W + WALL)) - 0.5), g1 = Z(u1, sd * (W + WALL), G(u1, sd * (W + WALL)) - 0.5);
        face(fair, h, g, w1, w0, ins, tint(FAIR, dk)); solid(s, [h, g, w1, w0], ins); face(fair, w0, w1, o1, o0, up, PALE); face(fair, g0, g1, o1, o0, dir(s, sd, 0), FAIR);
        if (t0 - Y(u0) > 1.8) face(st, Z(u0 + 0.02, sd * (W - 0.01), Y(u0) + CURB), Z(u0 + 0.08, sd * (W - 0.01), Y(u0) + CURB), Z(u0 + 0.08, sd * (W - 0.01), t0 - 0.12), Z(u0 + 0.02, sd * (W - 0.01), t0 - 0.12), ins, tint(DARK, dk));
        // A wave in blue steel runs along the wall into the tunnel
        const lift = (x: number): number => Math.min(1, x / 22); if (u0 > 10) for (const [h0, w0, col] of [[0, 0.13, SEA], [0.34, 0.06, STEEL]] as const) for (let j = 0; j < 3; j++) { const v = (x: number): number => Y(x) + 0.55 + lift(x) * 0.95 + h0 + lift(x) * 0.32 * Math.sin(x * 0.42 + h0 * 2), a0 = u0 + ((u1 - u0) * j) / 3, a1 = u0 + ((u1 - u0) * (j + 1)) / 3, w = (x: number): number => w0 * Math.max(0.05, Math.min(1, (x - 10) / 9)); face(st, Z(a0, sd * (W - 0.03), v(a0)), Z(a1, sd * (W - 0.03), v(a1)), Z(a1, sd * (W - 0.03), v(a1) + w(a1)), Z(a0, sd * (W - 0.03), v(a0) + w(a0)), ins, tint(col, dk)); }
        if (!cover(m)) { bar(st, Z(u0, sd * (W + WALL / 2), t0 + 0.24), Z(u1, sd * (W + WALL / 2), t1 + 0.24), 0.035, 5, STEEL); bar(st, Z(u0, sd * (W + WALL / 2), t0), Z(u0, sd * (W + WALL / 2), t0 + 0.24), 0.028, 4, STEEL); }
        box(s, sd * (W + WALL / 2), u1 - u0 + 0.1, WALL / 2, Math.min(Y(u0), Y(u1)) - 0.5, Math.max(t0, t1), 'prop');
      }
      // Between the directions: a concrete barrier, then the beginning of the wall between the tubes
      if (u0 >= SPREAD - 0.5) { const pier = u0 > U - SLATS - 2, F = pier ? [[FOOT, 0, FOOT - 0.12, 0.9], [FOOT - 0.12, 0.9, 0.4, 2]] as const : [[0.42, 0, 0.3, 0.12], [0.3, 0.12, 0.16, 0.4], [0.16, 0.4, 0.1, 0.92]] as const; for (const sd of [1, -1]) { for (const [x0, h0, x1, h1] of F) { const q: [P3, P3, P3, P3] = [R(u0, sd * x0, h0), R(u1, sd * x0, h0), R(u1, sd * x1, h1), R(u0, sd * x1, h1)]; face(c, ...q, dir(s, sd, 0.2), tint(CONC, dk)); solid(s, q, dir(s, sd, 0.2)); } if (pier) { const q: [P3, P3, P3, P3] = [R(u0, sd * 0.4, 2), R(u1, sd * 0.4, 2), Z(u1, sd * 0.4, roof(u1)), Z(u0, sd * 0.4, roof(u0))]; face(c, ...q, dir(s, sd, 0), tint(CONC, dk)); solid(s, q, dir(s, sd, 0)); } } if (!pier) face(c, R(u0, -0.1, 0.92), R(u1, -0.1, 0.92), R(u1, 0.1, 0.92), R(u0, 0.1, 0.92), up, CONC); }
    }
    // Wall ends at the street, impact cushion in front of the barrier, head of the wall between the tubes
    for (const sd of [1, -1]) { const g = G(0, sd * W) - 0.3, t = top(0, sd); face(S(at(0), 'plaster'), Z(0, sd * W, g), Z(0, sd * (W + WALL), g), Z(0, sd * (W + WALL), t), Z(0, sd * W, t), dir(at(0), 0, 0, -f), PALE); }
    const first = (Math.ceil(((SPREAD - 0.5) * n) / U - 1e-6) * U) / n; { const F = [[0.42, 0], [0.3, 0.12], [0.16, 0.4], [0.1, 0.92]] as const; for (let j = 0; j < 3; j++) { const [x0, h0] = F[j]!, [x1, h1] = F[j + 1]!; face(S(at(first), 'plaster'), R(first, -x0, h0), R(first, x0, h0), R(first, x1, h1), R(first, -x1, h1), dir(at(first), 0, 0, -f), CONC); } }
    const nose = (u: number, w: number, h: number): void => { const o = S(at(u), 'frame'), out0 = dir(at(u), 0, 0, -f); for (let j = 0; j < 6; j++) face(o, R(u, -w, (j * h) / 6), R(u, w, (j * h) / 6), R(u, w, ((j + 1) * h) / 6), R(u, -w, ((j + 1) * h) / 6), out0, j % 2 ? [0.92, 0.7, 0.04] : [0.04, 0.04, 0.045]); solid(at(u), [R(u, -w, 0), R(u, w, 0), R(u, w, h), R(u, -w, h)], out0); };
    { const c0 = first - 2.2, YELLOW: RGB = [0.92, 0.7, 0.04]; nose(c0, 0.42, 1); const q = [R(c0, -0.42, 1), R(c0, 0.42, 1), R(first, 0.42, 1), R(first, -0.42, 1)] as [P3, P3, P3, P3]; face(S(at(first), 'frame'), ...q, [0, 1, 0], YELLOW); solid(at(first), q, [0, 1, 0]); for (const sd of [1, -1]) for (let j = 0; j < 4; j++) { const a = c0 + j * 0.55, v = [R(a, sd * 0.42, 0), R(a + 0.55, sd * 0.42, 0), R(a + 0.55, sd * 0.42, 1), R(a, sd * 0.42, 1)] as [P3, P3, P3, P3]; face(S(at(first), 'frame'), ...v, dir(at(first), sd, 0), j % 2 ? [0.05, 0.05, 0.055] : YELLOW); solid(at(first), v, dir(at(first), sd, 0)); } }
    { let u = 0; for (let i = 0; i < n; i++) if ((i * U) / n > U - SLATS - 2) { u = (i * U) / n; break; } nose(u, FOOT, 1.8); face(S(at(u), 'plaster'), Z(u, -0.4, Y(u) + 1.8), Z(u, 0.4, Y(u) + 1.8), Z(u, 0.4, roof(u)), Z(u, -0.4, roof(u)), dir(at(u), 0, 0, -f), CONC); }

    // Slats over the last metres, closer and closer: the daylight fades step by step, their undersides carry a line of light at night
    for (let d = 0.7; d < SLATS; d += 0.85 + d * 0.05) {
      const u = U - d, s = at(u), o = S(s, 'plaster'), y0 = roof(u), y1 = y0 + 0.7, w = 0.13, q = (off: number, h: number, ds: number): P3 => Z(u + ds, off, h), X = W + WALL * 0.6;
      for (const g of [1, -1]) face(o, q(-X, y0, g * w), q(X, y0, g * w), q(X, y1, g * w), q(-X, y1, g * w), dir(s, 0, 0, g * f), PALE); face(o, q(-X, y0, -w), q(X, y0, -w), q(X, y0, w), q(-X, y0, w), [0, -1, 0], PALE); face(o, q(-X, y1, -w), q(X, y1, -w), q(X, y1, w), q(-X, y1, w), [0, 1, 0], PALE);
      for (const sd of [1, -1]) face(S(s, 'lampPanel'), q(sd * 1.6, y0 - 0.01, -0.05), q(sd * 9.2, y0 - 0.01, -0.05), q(sd * 9.2, y0 - 0.01, 0.05), q(sd * 1.6, y0 - 0.01, 0.05), [0, -1, 0], LIGHT, GLOW);
    }

    // The first beam is a broad one and carries the name
    { const u = U - SLATS - 0.2, s = at(u), o = S(s, 'plaster'), y0 = roof(u) - 0.1, y1 = y0 + 2.15, X = W + WALL, q = (off: number, h: number, ds: number): P3 => Z(u + ds, off * f, h), front = dir(s, 0, 0, -f); face(o, q(-X, y0, -0.25), q(X, y0, -0.25), q(X, y1, -0.25), q(-X, y1, -0.25), front, PALE); face(o, q(-X, y0, 0.25), q(X, y0, 0.25), q(X, y1, 0.25), q(-X, y1, 0.25), dir(s, 0, 0, f), PALE); face(o, q(-X, y0, -0.25), q(X, y0, -0.25), q(X, y0, 0.25), q(-X, y0, 0.25), [0, -1, 0], PALE); face(o, q(-X, y1, -0.25), q(X, y1, -0.25), q(X, y1, 0.25), q(-X, y1, 0.25), [0, 1, 0], PALE);
      for (const sd of [1, -1]) face(o, q(sd * X, y0, -0.25), q(sd * X, y0, 0.25), q(sd * X, y1, 0.25), q(sd * X, y1, -0.25), dir(s, sd * f, 0), PALE); const plate = (x0: number, x1: number, h0: number, h1: number, ds: number, mat: string, col: RGB, ext = 0, uv?: readonly [number, number, number, number]): void => face(S(s, mat), q(x0, h0, ds), q(x1, h0, ds), q(x1, h1, ds), q(x0, h1, ds), front, col, ext, uv); plate(-3.8, 3.8, y0 + 0.06, y1 - 0.06, -0.28, 'metalB', DARK); plate(-3.7, 3.7, y0 + 0.12, y1 - 0.12, -0.32, 'board', [1, 1, 1], GLOW, boardUV(TUNNEL_SIGNS.portal)); plate(-X, X, y1 - 0.02, y1 + 0.06, -0.27, 'lampPanel', LIGHT, GLOW); for (const sd of [1, -1]) plate(Math.min(sd * 4.1, sd * X), Math.max(sd * 4.1, sd * X), y0 + 0.1, y0 + 0.24, -0.27, 'metalB', SEA); }

    // Portal: a wall across both tubes with their openings, a rim of light around each
    { const u = U, s = at(u), o = S(s - f * 0.5, 'plaster'), y = Y(u), hi = Math.max(roof(u) + 1.7, y + 8.6) - y, front = dir(s, 0, 0, -f), X = W + WALL, Q = (off: number, h: number, ds = 0): P3 => P(s - f * (0.02 + ds), off, h), put = (a: P3, c: P3, d: P3, g: P3, col: RGB = PALE): void => { face(o, a, c, d, g, front, col); solid(s, [a, c, d, g], front); };
      for (const sd of [1, -1]) {
        for (const q of SECTION) { if (q.kind === KIND.road || q.kind === KIND.kerb || q.kind === KIND.walk) continue; if (q.kind === KIND.vault) put(Q(sd * q.x0, q.h0), Q(sd * q.x1, q.h1), Q(sd * q.x1, hi), Q(sd * q.x0, hi)); else { const edge = q.outer ? X : 0; put(Q(sd * edge, q.h0), Q(sd * q.x0, q.h0), Q(sd * q.x1, q.h1), Q(sd * edge, q.h1)); } }
        for (const outer of [true, false]) { const x = TUBE.mid + (outer ? 1 : -1) * widthAt(3.27), edge = outer ? X : 0; put(Q(sd * edge, 3.27), Q(sd * x, 3.27), Q(sd * x, hi), Q(sd * edge, hi)); }
        for (const q of SECTION) if (q.kind === KIND.vault || q.kind === KIND.panel) { const out1 = (x: number, h: number, nx: number, nh: number, r: number): P3 => Q(sd * (x - nx * r), h - nh * r, 0.03); face(S(s - f * 0.5, 'lampPanel'), out1(q.x0, q.h0, q.n[0], q.n[1], 0.1), out1(q.x1, q.h1, q.n[2], q.n[3], 0.1), out1(q.x1, q.h1, q.n[2], q.n[3], 0.24), out1(q.x0, q.h0, q.n[0], q.n[1], 0.24), front, LIGHT, GLOW); face(S(s - f * 0.5, 'metalB'), out1(q.x0, q.h0, q.n[0], q.n[1], 0.3), out1(q.x1, q.h1, q.n[2], q.n[3], 0.3), out1(q.x1, q.h1, q.n[2], q.n[3], 0.52), out1(q.x0, q.h0, q.n[0], q.n[1], 0.52), front, SEA); }
      }
      // Its back and coping, where it stands above the ground behind it
      const back = P(s + f * 0.6, 0, hi), g = Math.min(G(u, -W), G(u, W)) - 0.6; face(o, Z(u + 0.6, -X, g), Z(u + 0.6, X, g), Z(u + 0.6, X, back[1]), Z(u + 0.6, -X, back[1]), dir(s, 0, 0, f), CONC); face(o, Q(-X, hi), Q(X, hi), [Z(u + 0.6, X, 0)[0], back[1], Z(u + 0.6, X, 0)[2]], [Z(u + 0.6, -X, 0)[0], back[1], Z(u + 0.6, -X, 0)[2]], [0, 1, 0], PALE); for (const sd of [1, -1]) face(o, Z(u, sd * X, g), Z(u + 0.6, sd * X, g), Z(u + 0.6, sd * X, back[1]), Z(u, sd * X, y + hi), dir(s, sd, 0), PALE);
      { const p = along(e, s), q = [p.x + p.tx * f * 0.3, p.z + p.tz * f * 0.3] as const; out.colliders.push({ x: q[0], y: (g + 0.4 + back[1]) / 2, z: q[1], hx: X, hy: (back[1] - g - 0.4) / 2, hz: 0.3, yaw: Math.atan2(p.tx, p.tz), tag: 'building' }); }
    }

    // Boards over the road and lamps on the walls
    const board = (u: number, g: 1 | -1, rows: readonly (string | readonly [string, string])[]): void => { // g: seen by those who drive with the metres (1) or against them
      const s = at(u), o = S(s, 'metalB'), y = Y(u), q = (off: number, h: number, ds: number): P3 => P(s + ds * g, off * g, h), base = G(u, g * (W + WALL)) + RAIL - y; bar(o, q(W + WALL / 2, base - 0.3, 0), q(W + WALL / 2, 7.5, 0), 0.15, 8, STEEL); for (const h of [6.2, 7.4]) bar(o, q(1, h, 0), q(W + WALL / 2, h, 0), 0.09, 6, STEEL);
      rows.forEach((t, j) => { const c0 = 2.9 + j * 3.9, w = 1.75, arrow = typeof t === 'string' ? null : t[0], text = typeof t === 'string' ? t : t[1], l = arrow ? 0.62 : 0; face(o, q(c0 - w - 0.08, 6.17, -0.12), q(c0 + w + 0.08, 6.17, -0.12), q(c0 + w + 0.08, 7.38, -0.12), q(c0 - w - 0.08, 7.38, -0.12), dir(s, 0, 0, g), DARK); face(o, q(c0 - w - 0.08, 6.17, -0.14), q(c0 + w + 0.08, 6.17, -0.14), q(c0 + w + 0.08, 7.38, -0.14), q(c0 - w - 0.08, 7.38, -0.14), dir(s, 0, 0, -g), [0.8, 0.82, 0.8]);
        const put = (x0: number, x1: number, h0: number, h1: number, uv: readonly [number, number, number, number]): void => face(S(s, 'board'), q(x0, h0, -0.17), q(x1, h0, -0.17), q(x1, h1, -0.17), q(x0, h1, -0.17), dir(s, 0, 0, -g), [1, 1, 1], GLOW, uv); put(c0 - w + l, c0 + w, 6.25, 7.3, boardUV(text)); if (arrow) { const a = boardUV(arrow), m = (a[0] + a[2]) / 2, r = (a[2] - a[0]) * 0.1; put(c0 - w, c0 - w + l, 6.25, 7.3, [m - r, a[1], m + r, a[3]]); } });
    };
    board(k ? 40 : 30, f, TUNNEL_SIGNS.ramps[k].in); board(k ? 66 : 58, f === 1 ? -1 : 1, TUNNEL_SIGNS.ramps[k].out);
    for (let u = 9, sd = 1; u < U - SLATS - 4; u += 24, sd = -sd) { const s = at(u), p = along(e, s), q = offsetPose(p, sd * (W + WALL / 2)), h = offsetPose(p, sd * 6.5); out.props.push({ id: 'street_lamp', x: q[0], y: top(u, sd) - 0.05, z: q[1], yaw: Math.atan2(p.tz * sd, -p.tx * sd) }); out.lamps.push({ x: h[0], y: Y(u) + 5.4, z: h[1] }); }

    // Paint: the lines of the street spread to those of the tunnel; hatching where the directions part
    const line = (u0: number, u1: number, x: (u: number) => number, w: number): void => { for (let i = 0, c = Math.max(1, Math.ceil((u1 - u0) / 2)); i < c; i++) { const a = u0 + ((u1 - u0) * i) / c, d = u0 + ((u1 - u0) * (i + 1)) / c; face(S(at((a + d) / 2), 'paint'), R(a, x(a) - w / 2, 0.016), R(d, x(d) - w / 2, 0.016), R(d, x(d) + w / 2, 0.016), R(a, x(a) + w / 2, 0.016), [0, 1, 0], [1, 1, 1]); } };
    for (const sd of [1, -1]) { line(0, U, (u) => sd * mix(6.38, 8.3, u), 0.14); line(0, U, (u) => sd * mix(0.13, 1.25, u), 0.14); for (let u = 2; u < U - 4; u += 8) line(u, u + 3, (v) => sd * mix(3.3, 4.9, v), 0.12); }
    for (let u = 5; u < SPREAD - 3; u += 1.6) { const x = mix(0.13, 1.25, u); for (const sd of [1, -1]) face(S(at(u), 'paint'), R(u, 0, 0.016), R(u + 0.35, 0, 0.016), R(u + 0.95, sd * x, 0.016), R(u + 0.6, sd * x, 0.016), [0, 1, 0], [1, 1, 1]); }
  }
  return out;
}
/** The wall above a recess in the outer wall of the right-hand tube, then its back, floor, ceiling and sides: corners as [metres along, from the middle, height], way out of the surface as [along, outwards, up]. */
function pocket(s: number): [P3, P3, P3, P3, P3][] {
  const a = s - NICHE.w / 2, b = s + NICHE.w / 2, x0 = WALK, x1 = WALK + NICHE.deep, lo = CURB, hi = NICHE.h, x = (h: number): number => (h === lo ? x0 : h >= 2 ? edge(h) : TUBE.mid + widthAt(h)), edge = (h: number): number => TUBE.mid + widthAt(2) + (widthAt(3) - widthAt(2)) * (h - 2), lip = x(hi), sides: [P3, P3, P3, P3, P3][] = [];
  // The side walls end on the line of the wall they are cut into
  const H = [lo, 0.9, 2, hi]; for (let i = 0; i < 3; i++) for (const [t, n] of [[a, 1], [b, -1]] as const) sides.push([[t, x(H[i]!), H[i]!], [t, x1, H[i]!], [t, x1, H[i + 1]!], [t, x(H[i + 1]!), H[i + 1]!], [n, 0, 0]]);
  return [[[a, lip, hi], [b, lip, hi], [b, TUBE.mid + widthAt(3), 3], [a, TUBE.mid + widthAt(3), 3], [0, -1, 0]], [[a, x1, lo], [b, x1, lo], [b, x1, hi], [a, x1, hi], [0, -1, 0]], [[a, x0, lo], [b, x0, lo], [b, x1, lo], [a, x1, lo], [0, 0, 1]], [[a, lip, hi], [b, lip, hi], [b, x1, hi], [a, x1, hi], [0, 0, -1]], ...sides];
}

// ------------------------------------------------------------------ What one sees inside
/** Part of one tube, about 60 m long. `at`: metres along the tunnel, distance from the middle of the tube (positive to the right of the metres), height above the road; the fourth byte of the normal is the kind of surface. `dir`: way of the metres (x, z) and the side again. */
export interface TubePiece { side: 1 | -1; from: number; to: number; pos: Float32Array; nor: Int8Array; at: Float32Array; uv: Float32Array; dir: Int8Array; idx: Uint32Array; sphere: readonly [number, number, number, number] }
/** Cells of the sign picture (drawn by rendering/tunnelView.ts): left, bottom, right, top of the unit square. */
const cell = (x: number, y: number, w: number, h: number): readonly [number, number, number, number] => [(x + 2) / 1024, 1 - (y + h - 2) / 1024, (x + w - 2) / 1024, 1 - (y + 2) / 1024];
export const TUBE_SIGNS = {
  exitL: cell(0, 0, 256, 128), exitR: cell(256, 0, 256, 128), sos: cell(512, 0, 128, 128), go: cell(640, 0, 128, 128), limit: cell(768, 0, 128, 128), fire: cell(896, 0, 128, 128),
  phone: cell(0, 128, 272, 256), door: cell(272, 128, 272, 256), man: cell(544, 128, 128, 128), half0: cell(0, 384, 640, 128), half1: cell(0, 512, 640, 128), out0: cell(0, 640, 640, 128), out1: cell(0, 768, 640, 128), radio: cell(0, 896, 640, 128),
} as const;
type Sign = keyof typeof TUBE_SIGNS;

export function tubeMesh(net: RoadNetwork): TubePiece[] {
  const e = road(net); if (!e) return []; const P = place(e), [p0, p1] = e.road.tube!, J = joints(e), list = niches(e), n = Math.round((p1 - p0) / 60), out: TubePiece[] = [], long = p1 - p0;
  for (const side of [1, -1] as const) for (let k = 0; k < n; k++) {
    const from = p0 + (long * k) / n, to = p0 + (long * (k + 1)) / n, mine = (s: number): boolean => s >= from && s < to, pos: number[] = [], nor: number[] = [], at: number[] = [], uv: number[] = [], dirs: number[] = [], idx: number[] = [];
    /** Corner: metres along, from the middle of the road outwards, height, normal (outwards, up, along), picture. */
    type C = readonly [s: number, x: number, h: number, nx: number, nh: number, ns: number, u: number, v: number];
    const quad = (kind: Kind, q: readonly [C, C, C, C], both = false): void => {
      const i0 = pos.length / 3; let N: P3 = [0, 0, 0];
      for (const [s, x, h, nx, nh, ns, u, v] of q) { const p = P(s, side * x, h), t = along(e, s), w: P3 = [-t.tz * side * nx + t.tx * ns, nh, t.tx * side * nx + t.tz * ns]; N = [N[0] + w[0], N[1] + w[1], N[2] + w[2]]; pos.push(...p); nor.push(Math.round(w[0] * 127), Math.round(w[1] * 127), Math.round(w[2] * 127), kind); at.push(s, side * (x - TUBE.mid), h); uv.push(u, v); dirs.push(Math.round(t.tx * 127), Math.round(t.tz * 127), side * 127, 0); }
      const p = (i: number): P3 => [pos[(i0 + i) * 3]!, pos[(i0 + i) * 3 + 1]!, pos[(i0 + i) * 3 + 2]!], a = p(0), b = p(1), d = p(3), x = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const, y = [d[0] - a[0], d[1] - a[1], d[2] - a[2]] as const, c = (x[1] * y[2] - x[2] * y[1]) * N[0] + (x[2] * y[0] - x[0] * y[2]) * N[1] + (x[0] * y[1] - x[1] * y[0]) * N[2];
      const tri = c >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]; idx.push(...tri.map((i) => i0 + i)); if (both) idx.push(...[...tri].reverse().map((i) => i0 + i));
    };
    // The section, cut at the ends of this part
    const S = [from, ...J.filter((s) => s > from + 0.01 && s < to - 0.01), to];
    for (let i = 0; i + 1 < S.length; i++) { const a = S[i]!, b = S[i + 1]!, open = inNiche(list, (a + b) / 2); let arc = 0; for (const q of SECTION) { const l = Math.hypot(q.x1 - q.x0, q.h1 - q.h0), [n0, m0, n1, m1] = q.n; if (!(open && q.outer && (q.kind === KIND.base || q.kind === KIND.panel))) quad(q.kind, [[a, q.x0, q.h0, n0, m0, 0, a, arc], [b, q.x0, q.h0, n0, m0, 0, b, arc], [b, q.x1, q.h1, n1, m1, 0, b, arc + l], [a, q.x1, q.h1, n1, m1, 0, a, arc + l]]); arc += l; } }
    /** Box along the tunnel; `low` is what its underside is made of. */
    const box = (s0: number, s1: number, x0: number, x1: number, h0: number, h1: number, kind: Kind, low: Kind = kind): void => { const f = (k0: Kind, c: readonly (readonly [number, number, number])[], nx: number, nh: number, ns: number): void => quad(k0, c.map(([s, x, h]) => [s, x, h, nx, nh, ns, s - s0, x - x0] as const) as unknown as [C, C, C, C]); f(low, [[s0, x0, h0], [s1, x0, h0], [s1, x1, h0], [s0, x1, h0]], 0, -1, 0); f(kind, [[s0, x0, h0], [s1, x0, h0], [s1, x0, h1], [s0, x0, h1]], -1, 0, 0); f(kind, [[s0, x1, h0], [s1, x1, h0], [s1, x1, h1], [s0, x1, h1]], 1, 0, 0); f(kind, [[s0, x0, h0], [s0, x1, h0], [s0, x1, h1], [s0, x0, h1]], 0, 0, -1); f(kind, [[s1, x0, h0], [s1, x1, h0], [s1, x1, h1], [s1, x0, h1]], 0, 0, 1); };
    /** Picture across the road towards the traffic, which drives with the metres in the right-hand tube. */
    const across = (name: Sign, s: number, x0: number, x1: number, h0: number, h1: number, d = 0.08): void => { const [u0, v0, u1, v1] = TUBE_SIGNS[name], f = -side; box(Math.min(s, s - f * d), Math.max(s, s - f * d), x0 - 0.05, x1 + 0.05, h0 - 0.05, h1 + 0.05, KIND.metal); const z = s + f * 0.07; quad(KIND.sign, [[z, x0, h0, 0, 0, f, u0, v0], [z, x1, h0, 0, 0, f, u1, v0], [z, x1, h1, 0, 0, f, u1, v1], [z, x0, h1, 0, 0, f, u0, v1]]); };
    /** Picture on the outer wall. Whoever looks at it has the way ahead on his left. */
    const wall = (name: Sign, s: number, w: number, h0: number, h1: number, x = (h: number): number => TUBE.mid + widthAt(h) - 0.08): void => { const [u0, v0, u1, v1] = TUBE_SIGNS[name], a = s + (side * w) / 2, b = s - (side * w) / 2; quad(KIND.sign, [[a, x(h0), h0, -1, 0, 0, u0, v0], [b, x(h0), h0, -1, 0, 0, u1, v0], [b, x(h1), h1, -1, 0, 0, u1, v1], [a, x(h1), h1, -1, 0, 0, u0, v1]]); };

    for (let s = p0 + 1.2 + Math.ceil(Math.max(0, from - p0 - 1.2) / LAMPS.step) * LAMPS.step; s < Math.min(to, p1 - LAMPS.len - 0.5); s += LAMPS.step) for (const x of [-LAMPS.x, LAMPS.x]) { const c = TUBE.mid + x; box(s, s + LAMPS.len, c - 0.19, c + 0.19, LAMPS.h + 0.05, LAMPS.h + 0.13, KIND.metal, KIND.metal); box(s + 0.03, s + LAMPS.len - 0.03, c - 0.15, c + 0.15, LAMPS.h, LAMPS.h + 0.05, KIND.lamp); if (Math.round((s - p0) / LAMPS.step) % 2 === 0) box(s + 0.78, s + 0.83, c - 0.02, c + 0.02, LAMPS.h + 0.13, vaultAt(x), KIND.metal); }
    // Jet fans in pairs under the crown
    for (let i = 0, f = Math.floor((long - 90) / 130); i <= f; i++) { const s = p0 + long / 2 + (i - f / 2) * 130 + 29; if (!mine(s)) continue; for (const x of [-0.78, 0.78]) { const R = 0.42, c = TUBE.mid + x, h = 6.2, m = 12, ring = (j: number, r: number): [number, number, number, number] => { const a = (j / m) * Math.PI * 2, u = Math.cos(a), v = Math.sin(a); return [c + u * r, h + v * r, u, v]; };
      for (let j = 0; j < m; j++) { const a = ring(j, R), b = ring(j + 1, R), a1 = ring(j, R * 0.86), b1 = ring(j + 1, R * 0.86); quad(KIND.metal, [[s - 1.6, a[0], a[1], a[2], a[3], 0, 0, 0], [s + 1.6, a[0], a[1], a[2], a[3], 0, 1, 0], [s + 1.6, b[0], b[1], b[2], b[3], 0, 1, 1], [s - 1.6, b[0], b[1], b[2], b[3], 0, 0, 1]]); for (const g of [-1, 1]) { quad(KIND.metal, [[s + g * 1.6, a[0], a[1], 0, 0, g, 0, 0], [s + g * 1.6, b[0], b[1], 0, 0, g, 0, 0], [s + g * 1.6, b1[0], b1[1], 0, 0, g, 0, 0], [s + g * 1.6, a1[0], a1[1], 0, 0, g, 0, 0]]); quad(KIND.metal, [[s + g * 1.6, a1[0], a1[1], -a[2], -a[3], 0, 9, 0], [s + g * 0.8, a1[0], a1[1], -a[2], -a[3], 0, 9, 0], [s + g * 0.8, b1[0], b1[1], -b[2], -b[3], 0, 9, 0], [s + g * 1.6, b1[0], b1[1], -b[2], -b[3], 0, 9, 0]]); quad(KIND.metal, [[s + g * 0.8, c, h, 0, 0, g, 9, 1], [s + g * 0.8, a1[0], a1[1], 0, 0, g, 9, 1], [s + g * 0.8, b1[0], b1[1], 0, 0, g, 9, 1], [s + g * 0.8, c, h, 0, 0, g, 9, 1]]); } }
      for (const d of [-1.1, 1.1]) box(s + d - 0.04, s + d + 0.04, c - 0.05, c + 0.05, h + 0.36, vaultAt(x), KIND.metal); } }
    // Recesses: phone and extinguisher, or the door to the escape way; signs around them
    for (const q of list) if (mine(q.s)) {
      pocket(q.s).forEach(([a, b, c, d, to], i) => { const f = ([s, x, h]: P3): C => [s, x, h, to[1], to[2], to[0], s, h]; quad(i ? KIND.niche : KIND.panel, [f(a), f(b), f(c), f(d)]); });
      wall(q.door ? 'door' : 'phone', q.s, 2.44, 0.2, 2.4, () => WALK + NICHE.deep - 0.06); across(q.door ? 'man' : 'sos', q.s - side * 1.6, 9.05, 9.75, 3.5, 4.2);
      for (const d of [-29, 29, -58]) { const s = q.s + d; if (s > p0 + 6 && s < p1 - 6) wall(d * side < 0 === q.door ? 'exitL' : 'exitR', s, 0.9, 1.25, 1.7); }
      wall('fire', q.s + side * 2.2, 0.5, 1.7, 2.2);
    }
    // Over the lanes: signals, speed limit on the wall, boards for what comes next
    const way = (d: number): number => (side > 0 ? p0 + d : p1 - d);
    for (let d = 46; d < long - 60; d += 176) { const s = way(d); if (mine(s)) for (const x of [3.2, 6.6]) { across('go', s, x - 0.27, x + 0.27, 5.36, 5.9); box(s - 0.03, s + 0.03, x - 0.03, x + 0.03, 5.95, vaultAt(x - TUBE.mid), KIND.metal); } if (mine(s + side * 14)) across('limit', s + side * 14, 9.0, 9.8, 3.45, 4.25); }
    for (const [d, name] of [[90, 'radio'], [long / 2 - 60, side > 0 ? 'half0' : 'half1'], [long - 330, side > 0 ? 'out0' : 'out1']] as const) { const s = way(d); if (mine(s)) { across(name, s, TUBE.mid - 2.2, TUBE.mid + 2.2, 5.36, 6.24); for (const x of [-1.6, 1.6]) box(s - 0.03, s + 0.03, TUBE.mid + x - 0.03, TUBE.mid + x + 0.03, 6.29, vaultAt(x), KIND.metal); } }
    // Cat's eyes between the lanes and along both edges, reflectors on the walls
    for (let s = p0 + 4 + Math.ceil(Math.max(0, from - p0 - 4) / 8) * 8; s < to; s += 8) for (const [x, h, w, hue] of [[4.9, 0.022, 0.1, 0], [1.25, 0.022, 0.1, 1], [8.3, 0.022, 0.1, 0], [TUBE.mid + widthAt(0.62) - 0.12, 0.62, 0.1, 0], [TUBE.mid - widthAt(0.62) + 0.12, 0.62, 0.1, 1]] as const) { const f = -side, r = h > 0.1 ? 0.06 : 0.022; quad(KIND.retro, [[s, x - w / 2, h - r, 0, 0.2, f, hue, 0], [s, x + w / 2, h - r, 0, 0.2, f, hue, 0], [s, x + w / 2, h + r, 0, 0.2, f, hue, 1], [s, x - w / 2, h + r, 0, 0.2, f, hue, 1]], true); }

    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3]!, pos[i]!); hi[i % 3] = Math.max(hi[i % 3]!, pos[i]!); }
    const c = lo.map((v, i) => (v + hi[i]!) / 2) as [number, number, number]; out.push({ side, from, to, pos: new Float32Array(pos), nor: new Int8Array(nor), at: new Float32Array(at), uv: new Float32Array(uv), dir: new Int8Array(dirs), idx: new Uint32Array(idx), sphere: [...c, Math.hypot(hi[0]! - c[0], hi[1]! - c[1], hi[2]! - c[2])] });
  }
  return out;
}
