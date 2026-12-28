/** Places building lots along every road edge and validates them against roads, areas and each other. */
import { Rng } from '../core/rng';
import { AREAS, CHUNK, CURB, CUTS, LANDMARKS, OLDER_AREAS, OLDER_PARTS, PLAYABLE, areaBox, areaField, coastField, hasChunk, heightAt, playDist, polySdf, type Style, type V2 } from './plan';
import { KUZEY_ROWS } from './plan/kuzey';
import { along, cumulative, offsetPose, type Edge, type RoadNetwork } from './roads';

export type { Style } from './plan';
export interface Lot {
  id: number; x: number; z: number; yaw: number; w: number; d: number; floors: number; style: Style; seed: number; shop: boolean;
  /** Ground-floor level and lowest terrain under the footprint. */
  y0: number; yMin: number; blindL: boolean; blindR: boolean; /** Another house stands so close behind that the back is bare wall (Beyoğlu, where three streets run side by side). */ blindB?: boolean; roadId: string; region: string;
  /** Far behind the limits of the playable area: one plain block will do. */ back?: boolean;
}
export const lotCorners = (l: { x: number; z: number; yaw: number; w: number; d: number }, grow = 0): V2[] => {
  const c = Math.cos(l.yaw), s = Math.sin(l.yaw), hw = l.w / 2 + grow, hd = l.d / 2 + grow;
  return ([[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]] as const).map(([a, b]) => [l.x + a * c + b * s, l.z - a * s + b * c] as V2);
};
/** Separating-axis overlap of two rotated rectangles. */
export function overlap(a: V2[], b: V2[]): boolean {
  for (const p of [a, b]) for (let i = 0; i < 2; i++) {
    const nx = p[i + 1]![1] - p[i]![1], nz = p[i]![0] - p[i + 1]![0];
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const v of a) { const t = v[0] * nx + v[1] * nz; a0 = Math.min(a0, t); a1 = Math.max(a1, t); }
    for (const v of b) { const t = v[0] * nx + v[1] * nz; b0 = Math.min(b0, t); b1 = Math.max(b1, t); }
    if (a1 <= b0 || b1 <= a0) return false;
  }
  return true;
}
const FLOORS: Record<Style, readonly [number, number]> = { old: [4, 6], renovated: [5, 7], modern: [7, 10], commercial: [4, 6], seaside: [2, 3], workshop: [1, 2], pera: [4, 7] };

/** Sides of a road that get buildings: +1 right, -1 left of the point order. */
export const fronts = (f: string | undefined): (1 | -1)[] => (f === 'none' ? [] : f === 'left' ? [-1] : f === 'right' ? [1] : [1, -1]);

/** Regions between groves: share of the places behind the first row that get a house, and a low one. */
const GREEN: Readonly<Record<string, number>> = { 'kuzey-kopru': 0.34, anadoluhisari: 0.34, kavacik: 0.42 };

/** The plots of the older districts are placed without the newest one and keep their numbers; then those in its way are taken out, and houses are added behind it. */
export function placeLots(now: RoadNetwork): Lot[] {
  let net = now.older, keep = OLDER_AREAS.filter((a) => a.keepOut).map((a) => ({ a, b: areaBox(a) })), parts = OLDER_PARTS;
  let rng = new Rng(34034); const lots: Lot[] = [], grid = new Map<number, Lot[]>();
  const near = (x: number, z: number): Lot[] => { const o: Lot[] = [], i = Math.floor(x / 64), j = Math.floor(z / 64); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) o.push(...(grid.get((i + a) * 4096 + j + b) ?? [])); return o; };
  const room: Record<string, number> = { galata: 7, stadium: 8, barracks: 8, port: 6 }; // open ground around buildings with stairs or a forecourt
  const solid = LANDMARKS.filter((l) => !l.on).map((l) => lotCorners({ x: l.x, z: l.z, yaw: l.yaw, w: l.foot[0], d: l.foot[1] }, room[l.kind] ?? 1));
  const free = (c: V2[], onGrass = false): boolean => {
    // Corners and middles first: they reject most candidates
    for (const k of [0, 3, 1, 5, 2, 4]) {
      for (let i = 0; i < 4; i++) {
        const a = c[i]!, b = c[(i + 1) % 4]!;
        const x = a[0] + ((b[0] - a[0]) * k) / 6, z = a[1] + ((b[1] - a[1]) * k) / 6;
        if (coastField(x, z) > -6 || net.fields(x, z)[1] < 0.02) return false;
        for (const { a: q, b: o } of keep) if (!(onGrass && q.mat === 'grass') && x > o[0] - 1 && x < o[2] + 1 && z > o[1] - 1 && z < o[3] + 1 && areaField(q, x, z) < 0.6) return false;
      }
    }
    return !solid.some((s) => overlap(s, c));
  };
  // Rank order: main streets get their fronts first, side streets fill in.
  // Pendik comes first with one sequence, as in V1; elsewhere every street side has its own, so that a change stays local. Later districts come last: the lots of the older ones keep their numbers.
  const later = (e: Edge): number => (e.road.region === 'pendik' ? 0 : /^(istiklal|taksim)$/.test(e.road.region) ? 2 : /^(sisli|levent|maslak)$/.test(e.road.region) ? 3 : GREEN[e.road.region] ? 4 : 1);
  for (const e of [...net.edges].sort((a, b) => later(a) - later(b) || a.road.rank - b.road.rank || a.id - b.id)) for (const side of fronts(e.road.fronts)) {
    if (later(e)) rng = new Rng(e.id * 2 + (side > 0 ? 1 : 0) + 7100);
    const r = e.road, mix = r.mix ?? [['old', 1] as const];
    let s = 1, last = 0, end = !r.lanes && side > 0 && net.nodes.get(e.b)!.edges.length === 1 && r.fronts !== 'left'; // a blind alley ends at the front of a house
    while (end || s < e.len - 8) {
      const total = mix.reduce((n, m) => n + m[1], 0); let pick = rng.next() * total, style: Style = 'old';
      for (const [st, w] of mix) { pick -= w; if (pick <= 0) { style = st; break; } }
      const w = style === 'modern' ? rng.range(17, 23) : style === 'commercial' ? rng.range(15, 22) : r.garden ? rng.range(10.5, 13.5) : rng.range(11, 17), d = rng.range(11.5, 14.5);
      let placed = false;
      for (const ww of [w, 13, 10.5]) {
        const p = along(e, s + ww / 2);
        const setback = r.garden ?? (style === 'modern' && r.rank === 0 && r.fronts ? 2.4 : r.rank >= 2 || !r.lanes ? 0.35 : 0.12);
        const q = end ? along(e, e.len) : null, o = e.hw + r.walk + setback + d / 2, c: V2 = q ? [q.x + q.tx * o, q.z + q.tz * o] : offsetPose(p, side * o);
        const nx = q ? -q.tx : side * p.tz, nz = q ? -q.tz : -side * p.tx; // towards the road
        const lot: Lot = { id: lots.length, x: c[0], z: c[1], yaw: Math.atan2(nx, nz), w: ww, d, floors: rng.int(...(r.floors ?? FLOORS[style])), style, seed: rng.int(1, 1e9), shop: rng.chance(r.shops ?? 0.3), y0: 0, yMin: 0, blindL: false, blindR: false, roadId: r.id, region: r.region };
        const cs = lotCorners(lot), slim = lotCorners(lot, -0.35);
        if (style === 'pera' && lot.floors === last) lot.floors += last < 6 ? 1 : -1; // neighbours never end at the same height
        if (near(c[0], c[1]).some((o) => Math.hypot(o.x - lot.x, o.z - lot.z) < 34 && overlap(slim, lotCorners(o, -0.35))) || !free(cs)) continue;
        const hs = cs.map((q) => heightAt(q[0], q[1]) + CURB);
        lot.y0 = Math.max(hs[2]!, hs[3]!) + 0.06; lot.yMin = Math.min(...hs) - 0.6;
        // A back side higher than the floor level would let the slope poke inside.
        if (Math.max(hs[0]!, hs[1]!) > lot.y0 + 1.4) lot.y0 = Math.max(hs[0]!, hs[1]!) - 1.2;
        lots.push(lot); const k = Math.floor(c[0] / 64) * 4096 + Math.floor(c[1] / 64), g = grid.get(k); if (g) g.push(lot); else grid.set(k, [lot]); placed = true; last = lot.floors; if (end) break;
        s += ww + (r.garden ? rng.range(4, 7.5) : rng.chance(!r.lanes ? 0 : r.rank >= 2 ? 0.3 : 0.16) ? rng.range(2.5, 5) : 0.04);
        break;
      }
      if (end) end = false; else if (!placed) s += 1.5;
    }
  }
  // Loose rows on the slopes and along the water where no road leads: they may stand on the lawns of a grove, not below the bridge
  KUZEY_ROWS.forEach(({ line, side, gap, floors, style, region }, n) => {
    rng = new Rng(91000 + n); const c = cumulative(line.map((p): V2 => [p[0], p[1]]));
    for (let s = 6; s < c.len - 4;) {
      const p = along(c, s), w = rng.range(11, 15), d = rng.range(11, 13), t = rng.range(-0.12, 0.12), lot: Lot = { id: 0, x: p.x + rng.range(-2, 2), z: p.z, yaw: Math.atan2(-p.tz * side, p.tx * side) + t, w, d, floors: rng.int(...floors), style: rng.pick(style), seed: rng.int(1, 1e9), shop: false, y0: 0, yMin: 0, blindL: false, blindR: false, roadId: 'yamac', region }, cs = lotCorners(lot); s += w + rng.range(...gap);
      if (cs.some(([x, z]) => net.deckAt(x, z) !== null) || near(lot.x, lot.z).some((o) => overlap(lotCorners(lot, 1), lotCorners(o))) || !free(cs, true)) continue;
      const hs = cs.map((q) => heightAt(q[0], q[1]) + CURB); lot.y0 = Math.max(hs[2]!, hs[3]!) + 0.06; lot.yMin = Math.min(...hs) - 0.6; if (Math.max(hs[0]!, hs[1]!) > lot.y0 + 1.4) lot.y0 = Math.max(hs[0]!, hs[1]!) - 1.2; if (style.length > 1 && playDist(lot.x, lot.z) > 200) lot.back = true;
      lots.push(lot); const k = Math.floor(lot.x / 64) * 4096 + Math.floor(lot.z / 64), g = grid.get(k); if (g) g.push(lot); else grid.set(k, [lot]);
    }
  });
  /** Houses behind the limits of the playable area, on a loose grid. */
  const backdrop = (here: (cx: number, cz: number) => boolean): void => { for (let gx = -3060; gx < -384; gx += 21) for (let gz = -3069; gz < 200; gz += 21) {
    if (!here(Math.floor(gx / CHUNK), Math.floor(gz / CHUNK))) continue; rng = new Rng(90210 + gx * 4096 + gz); /* dice per cell: a new district does not reshuffle the others */ const x = gx + rng.range(-3, 3), z = gz + rng.range(-3, 3), out = playDist(x, z, parts); if (out < 5 || net.fields(x, z)[1] < 7 || coastField(x, z) > -14) continue;
    const n = net.nearest(x, z), p = along(n.edge, n.s), side = (x - p.x) * -p.tz + (z - p.z) * p.tx > 0 ? 1 : -1, green = GREEN[n.edge.road.region]; if (green && !rng.chance(green * (n.edge.road.id === 'kavacik' ? 2 : 1))) continue;
    const style: Style = rng.pick(green ? (['seaside', 'renovated', 'old'] as const) : (['old', 'renovated', 'modern', 'old'] as const)), [f0, f1] = green ? [2, 4] : FLOORS[style];
    const lot: Lot = { id: lots.length, x, z, yaw: Math.atan2(side * p.tz, -side * p.tx), w: rng.range(12, 18), d: rng.range(11, 13.5), floors: rng.int(f0, Math.min(8, f1)), style, seed: rng.int(1, 1e9), shop: false, y0: 0, yMin: 0, blindL: false, blindR: false, roadId: n.edge.road.id, region: n.edge.road.region, ...(out > (green ? 130 : 20) && PLAYABLE.slice(4, parts).some((p) => polySdf(p, x, z) <= out) ? { back: true } : {}) }, cs = lotCorners(lot), slim = lotCorners(lot, 0.6);
    if (near(x, z).some((o) => Math.hypot(o.x - x, o.z - z) < 34 && overlap(slim, lotCorners(o))) || !free(cs)) continue;
    const hs = cs.map((q) => heightAt(q[0], q[1]) + CURB); lot.y0 = Math.max(hs[2]!, hs[3]!) + 0.06; lot.yMin = Math.min(...hs) - 0.6; if (Math.max(hs[0]!, hs[1]!) > lot.y0 + 1.4) lot.y0 = Math.max(hs[0]!, hs[1]!) - 1.2;
    lots.push(lot); const k = Math.floor(x / 64) * 4096 + Math.floor(z / 64), g = grid.get(k); if (g) g.push(lot); else grid.set(k, [lot]);
  } };
  backdrop((cx, cz) => hasChunk(cx, cz, true));
  // The older districts keep their numbers
  lots.sort((a, b) => (GREEN[a.region] ? 1 : 0) - (GREEN[b.region] ? 1 : 0)); lots.forEach((l, i) => { l.id = i; });
  // Room for the newest district: its streets, ramps and squares, and whatever stood behind the old limits where one can go now
  const fresh = PLAYABLE.slice(parts), news = [...AREAS.slice(OLDER_AREAS.length).filter((a) => a.keepOut), ...CUTS], next = lots.length;
  const sites = [...news.map(areaBox), ...now.edges.slice(net.edges.length).filter((e) => !e.y).map((e) => areaBox({ id: '', mat: 'void', path: e.pts, width: 2 * (e.hw + e.road.walk) })), ...fresh.map((p) => areaBox({ id: '', mat: 'void', poly: p }))];
  const stays = (l: Lot): boolean => !sites.some((b) => l.x > b[0] - 16 && l.x < b[2] + 16 && l.z > b[1] - 16 && l.z < b[3] + 16) || !(playDist(l.x, l.z, parts) > 0 && fresh.some((p) => polySdf(p, l.x, l.z) < 5)) && lotCorners(l).every((a, i, c) => { const b = c[(i + 1) % 4]!; return [0, 1, 2].every((k) => { const x = a[0] + ((b[0] - a[0]) * k) / 3, z = a[1] + ((b[1] - a[1]) * k) / 3; return (now.fields(x, z)[1] > 0.02 || net.fields(x, z)[1] <= 0.02) && news.every((q) => areaField(q, x, z) > 0.6); }); });
  { const kept = new Set(lots.filter(stays)); lots.length = 0; lots.push(...kept); for (const [k, g] of grid) grid.set(k, g.filter((l) => kept.has(l))); }
  net = now; keep = AREAS.filter((a) => a.keepOut).map((a) => ({ a, b: areaBox(a) })); parts = PLAYABLE.length;
  { const from = lots.length; backdrop((cx, cz) => hasChunk(cx, cz) && !hasChunk(cx, cz, true)); lots.slice(from).forEach((l, i) => { l.id = next + i; }); }
  for (const l of lots) for (const sd of [-1, 1]) {
    const c = Math.cos(l.yaw), s = Math.sin(l.yaw), a = sd * (l.w / 2 + 1.1);
    const hit = [-0.3, 0, 0.3].filter((k) => { const b = k * l.d, x = l.x + a * c + b * s, z = l.z - a * s + b * c; return near(x, z).some((o) => o !== l && inside(o, x, z)); }).length >= 2;
    if (hit) { if (sd < 0) l.blindL = true; else l.blindR = true; }
  }
  for (const l of lots) if (/^(istiklal|taksim)$/.test(l.region)) { const c = Math.cos(l.yaw), s = Math.sin(l.yaw); l.blindB = [-0.3, 0, 0.3].filter((k) => [1.5, 4, 6.5, 9].some((q) => { const a = k * l.w, b = -l.d / 2 - q, x = l.x + a * c + b * s, z = l.z - a * s + b * c; return near(x, z).some((o) => o !== l && inside(o, x, z)); })).length >= 2; }
  return lots;
}
export function inside(l: { x: number; z: number; yaw: number; w: number; d: number }, x: number, z: number, grow = 0): boolean {
  const c = Math.cos(l.yaw), s = Math.sin(l.yaw), dx = x - l.x, dz = z - l.z;
  return Math.abs(dx * c - dz * s) < l.w / 2 + grow && Math.abs(dx * s + dz * c) < l.d / 2 + grow;
}
/** Distance to a rotated rectangle (0 inside). */
export function rectDist(l: { x: number; z: number; yaw: number; w: number; d: number }, x: number, z: number): number {
  const c = Math.cos(l.yaw), s = Math.sin(l.yaw), dx = x - l.x, dz = z - l.z;
  return Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - l.w / 2), Math.max(0, Math.abs(dx * s + dz * c) - l.d / 2));
}
