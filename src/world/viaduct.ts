/** Elevated roads on concrete piers: every road with a deck that is not one of the three bridges or the tunnel. */
import { BRIDGE, BRIDGE2, CHUNK, CURB, heightAt } from './plan';
import { along, offsetPose, roadY, type Edge, type RoadNetwork } from './roads';
import type { ChunkedBuilder, P3, RGB, Soup } from './meshBuilder';
import { bar, face, type BridgeOut } from './bridge';
import { boardUV } from './signs';

const CONC: RGB = [0.74, 0.73, 0.7], SOFFIT: RGB = [0.55, 0.545, 0.53], STEEL: RGB = [0.62, 0.65, 0.68], DARK: RGB = [0.2, 0.22, 0.24], STEP = 4;
/** Depth of the box girder, height above the ground from which the road stands on piers instead of between retaining walls, distance of the piers. */
const GIRDER = 1.55, OPEN = 2.7, SPAN = 32;
/** Boards over the road, for both directions of travel: metres from the end one arrives at, texts. */
const GANTRIES: Readonly<Record<string, readonly [forward: readonly string[], back: readonly string[]]>> = { 'levent-viyaduk': [['Maslak', 'TEM'], ['Boğaz Köprüsü']], 'maslak-viyaduk': [['TEM'], ['Maslak', 'Boğaz Köprüsü']] };

export function buildViaducts(net: RoadNetwork, b: ChunkedBuilder, near: ChunkedBuilder): BridgeOut {
  const out: BridgeOut = { colliders: [], props: [], lamps: [], deck: new Map() };
  for (const e of net.edges) if (e.y && !e.road.tube && e.road.id !== BRIDGE.road && e.road.id !== BRIDGE2.road && e.road.id !== 'galata-kopru') viaduct(net, e, b, near, out);
  return out;
}

function viaduct(net: RoadNetwork, e: Edge, b: ChunkedBuilder, near: ChunkedBuilder, out: BridgeOut): void {
  const L = e.len, H = e.hw, W = H + e.road.walk, n = Math.round(L / STEP), y = (s: number): number => roadY(e, s, 0, 0) + 0.03;
  const P = (s: number, off: number, dy: number): P3 => { const q = offsetPose(along(e, s), off); return [q[0], y(s) + dy, q[1]]; }, G = (s: number, off: number): number => heightAt(...offsetPose(along(e, s), off));
  const dir = (s: number, side: number, up: number, fwd = 0): P3 => { const p = along(e, s); return [-p.tz * side + p.tx * fwd, up, p.tx * side + p.tz * fwd]; };
  const S = (s: number, mat: string): Soup => { const p = along(e, s); return b.soup(p.x, p.z, mat); }, N = (s: number, mat: string): Soup => { const p = along(e, s); return near.soup(p.x, p.z, mat); };
  const solid = (s: number, off: number, len: number, half: number, y0: number, y1: number, tag = 'prop'): void => { const p = along(e, s), q = offsetPose(p, off); out.colliders.push({ x: q[0], y: (y0 + y1) / 2, z: q[1], hx: half, hy: (y1 - y0) / 2, hz: len / 2, yaw: Math.atan2(p.tx, p.tz), tag }); };
  const free = (s: number): number => y(s) - Math.max(G(s, -W), G(s, 0), G(s, W));

  for (let i = 0; i < n; i++) {
    const s0 = (i * L) / n, s1 = ((i + 1) * L) / n, m = (s0 + s1) / 2, col: number[] = [], up: P3 = [0, 1, 0], c = S(m, 'concreteB'), st = S(m, 'metalB');
    const top = (o: Soup, a: number, d: number, dy: number, k: RGB): void => { const v = [P(s0, a, dy), P(s0, d, dy), P(s1, d, dy), P(s1, a, dy)] as const; for (const j of [0, 1, 2, 0, 2, 3]) { const p = v[j]!; o.vert(p[0], p[1], p[2], 0, 1, 0, p[0], p[2], ...k); col.push(...p); } };
    top(S(m, 'asphalt'), -H, H, 0, [1, 1, 1]);
    for (const sd of [1, -1]) {
      top(c, sd > 0 ? H : -W, sd > 0 ? W : -H, CURB, CONC); face(c, P(s0, sd * H, 0), P(s1, sd * H, 0), P(s1, sd * H, CURB), P(s0, sd * H, CURB), dir(m, -sd, 0), CONC);
      // Parapet with a sloped foot and a steel rail, edge beam below it
      for (const [x0, h0, x1, h1] of [[0.52, CURB, 0.4, 0.4], [0.4, 0.4, 0.32, 0.95]] as const) face(c, P(s0, sd * (W - x0), h0), P(s1, sd * (W - x0), h0), P(s1, sd * (W - x1), h1), P(s0, sd * (W - x1), h1), dir(m, -sd, 0.3), CONC);
      face(c, P(s0, sd * (W - 0.32), 0.95), P(s1, sd * (W - 0.32), 0.95), P(s1, sd * W, 0.95), P(s0, sd * W, 0.95), up, CONC); face(c, P(s0, sd * W, -0.38), P(s1, sd * W, -0.38), P(s1, sd * W, 0.95), P(s0, sd * W, 0.95), dir(m, sd, 0), CONC);
      bar(st, P(s0, sd * (W - 0.16), 1.22), P(s1, sd * (W - 0.16), 1.22), 0.055, 5, STEEL); bar(N(m, 'metalB'), P(m, sd * (W - 0.16), 0.95), P(m, sd * (W - 0.16), 1.22), 0.04, 4, STEEL); if (i % 8 === 0) face(st, P(s0, sd * (W + 0.01), -0.38), P(s0 + 0.12, sd * (W + 0.01), -0.38), P(s0 + 0.12, sd * (W + 0.01), 0.95), P(s0, sd * (W + 0.01), 0.95), dir(m, sd, 0), DARK);
      // Median barrier
      for (const [x0, h0, x1, h1] of [[0.42, 0, 0.3, 0.12], [0.3, 0.12, 0.16, 0.4], [0.16, 0.4, 0.1, 0.92]] as const) face(c, P(s0, sd * x0, h0), P(s1, sd * x0, h0), P(s1, sd * x1, h1), P(s0, sd * x1, h1), dir(m, sd, 0.3), CONC);
      if (free(m) > OPEN) { // cantilever, web of the box girder
        face(c, P(s0, sd * W, -0.38), P(s1, sd * W, -0.38), P(s1, sd * 4.4, -0.62), P(s0, sd * 4.4, -0.62), dir(m, 0, -1), SOFFIT); face(c, P(s0, sd * 4.4, -0.62), P(s1, sd * 4.4, -0.62), P(s1, sd * 3.3, -GIRDER), P(s0, sd * 3.3, -GIRDER), dir(m, sd, -0.4), SOFFIT);
      } else { // ramp between retaining walls of large panels
        const w = S(m, 'stone'), a = P(s0, sd * (W - 0.12), -0.38), d = P(s1, sd * (W - 0.12), -0.38); face(w, [a[0], G(s0, sd * W) - 1, a[2]], [d[0], G(s1, sd * W) - 1, d[2]], d, a, dir(m, sd, 0), [0.8, 0.79, 0.76]);
      }
    }
    face(c, P(s0, -0.1, 0.92), P(s1, -0.1, 0.92), P(s1, 0.1, 0.92), P(s0, 0.1, 0.92), up, CONC);
    if (free(m) > OPEN) face(c, P(s0, -3.3, -GIRDER), P(s1, -3.3, -GIRDER), P(s1, 3.3, -GIRDER), P(s0, 3.3, -GIRDER), [0, -1, 0], SOFFIT);
    else { const g = Math.min(G(m, -W), G(m, W)) - 1.2, t = y(m) - 0.45; if (t - g > 0.5) solid(m, 0, s1 - s0 + 0.1, W - 0.15, g, t); }
    for (const [s, f] of [[s0, 1], [s1, -1]] as const) if (free(m) <= OPEN && free(m - f * STEP) > OPEN && s > 1 && s < L - 1) { const o = S(m, 'stone'), g = Math.min(G(s, -W), G(s, W)) - 1; face(o, [P(s, -W + 0.12, 0)[0], g, P(s, -W + 0.12, 0)[2]], [P(s, W - 0.12, 0)[0], g, P(s, W - 0.12, 0)[2]], P(s, W - 0.12, -0.38), P(s, -W + 0.12, -0.38), dir(s, 0, 0, -f), [0.72, 0.71, 0.68]); } // abutment
    { const p = along(e, m), key = `${Math.floor(p.x / CHUNK)},${Math.floor(p.z / CHUNK)}`, d = out.deck.get(key); if (d) d.push(...col); else out.deck.set(key, col); }
  }
  // Solids of parapets and median: short pieces that follow the bends
  for (let s = 3; s < L; s += 6) { const len = Math.min(6, (L - s) * 2) + 0.3; solid(s, 0, len, 0.22, y(s) - 0.4, y(s) + 0.95); for (const sd of [1, -1]) solid(s, sd * (W - 0.15), len, 0.2, y(s) - 0.4, y(s) + 1.5); }

  // Hammerhead piers, moved along the road where a street passes below
  for (let k = 1; k * SPAN < L - 10; k++) {
    const want = k * SPAN, s = [0, 3, -3, 6, -6, 9, -9, 12, -12].map((d) => want + d).find((v) => free(v) > OPEN + 0.6 && [-3, 0, 3].every((o) => net.fields(...offsetPose(along(e, v), o))[1] > 0.8)); if (s === undefined) continue;
    const o = S(s, 'concreteB'), g = G(s, 0) - 1.5, h = y(s) - GIRDER, q = (off: number, v: number, ds: number): P3 => { const p = P(s + ds, off, 0); return [p[0], v, p[2]]; }, F: [number, number, number][] = [[1.45, g, 0.85], [1.35, h - 2.6, 0.8], [3.2, h - 0.35, 0.95], [3.2, h, 0.95]];
    for (let j = 0; j + 1 < F.length; j++) { const [w0, h0, d0] = F[j]!, [w1, h1, d1] = F[j + 1]!, c0 = w0 - 0.35, c1 = w1 - 0.35; for (const f of [1, -1]) { face(o, q(-c0, h0, f * d0), q(c0, h0, f * d0), q(c1, h1, f * d1), q(-c1, h1, f * d1), dir(s, 0, -0.05, f), CONC); face(o, q(f * w0, h0, -d0 + 0.35), q(f * w0, h0, d0 - 0.35), q(f * w1, h1, d1 - 0.35), q(f * w1, h1, -d1 + 0.35), dir(s, f, -0.05), CONC); for (const v of [1, -1]) face(o, q(f * c0, h0, v * d0), q(f * w0, h0, v * (d0 - 0.35)), q(f * w1, h1, v * (d1 - 0.35)), q(f * c1, h1, v * d1), dir(s, f, 0, v), CONC); } }
    solid(s, 0, 1.7, 1.45, g, h);
  }
  // Double lamps on the median
  for (let s = 18; s < L - 8; s += 30) for (const sd of [1, -1]) { const p = along(e, s), q = offsetPose(p, sd * 0.05), h = offsetPose(p, sd * 2.2); out.props.push({ id: 'street_lamp', x: q[0], y: y(s) + 0.85, z: q[1], yaw: Math.atan2(-p.tz * sd, p.tx * sd) }); out.lamps.push({ x: h[0], y: y(s) + 8.4, z: h[1] }); }
  // Portal with a board for each direction: traffic keeps right, so the board hangs over the right half
  GANTRIES[e.road.id]?.forEach((texts, i) => {
    const s = i ? L - 60 : 60, f = i ? -1 : 1, o = S(s, 'metalB'), q = (off: number, h: number, ds: number): P3 => P(s + ds * f, off * f, h);
    bar(o, q(W - 0.2, 0.9, 0), q(W - 0.2, 7.3, 0), 0.15, 8, STEEL); for (const h of [6.1, 7.2]) bar(o, q(0.6, h, 0), q(W - 0.2, h, 0), 0.09, 6, STEEL); solid(s, f * (W - 0.2), 0.3, 0.15, y(s), y(s) + 7);
    texts.forEach((t, j) => { const c = 2.3 + j * 3.7, w = 1.7; face(o, q(c - w - 0.06, 5.75, -0.12), q(c + w + 0.06, 5.75, -0.12), q(c + w + 0.06, 7.55, -0.12), q(c - w - 0.06, 7.55, -0.12), dir(s, 0, 0, f), DARK); face(S(s, 'board'), q(c - w, 6.2, -0.17), q(c + w, 6.2, -0.17), q(c + w, 7.2, -0.17), q(c - w, 7.2, -0.17), dir(s, 0, 0, -f), [1, 1, 1], 1.9, boardUV(t)); });
  });
}
