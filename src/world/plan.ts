/** Plan of the playable city, from Pendik over the Bosphorus and Galata bridges to Sultanahmet, up to Taksim and Maslak and back over the northern bridge: roads, land, terrain, areas. +X east, +Z south, metres. No three.js. */
import { ANATOLIA_AREAS, ANATOLIA_BUS, ANATOLIA_COAST, ANATOLIA_DRIVES, ANATOLIA_LANDMARKS, ANATOLIA_REGIONS, ANATOLIA_ROADS, ANATOLIA_SIGNALS, ANATOLIA_VIEWS, ANATOLIA_WALL } from './plan/anatolia';
import { EUROPE_AREAS, EUROPE_BUS, EUROPE_COAST, EUROPE_DRIVES, EUROPE_LANDMARKS, EUROPE_REGIONS, EUROPE_ROADS, EUROPE_SIGNALS, EUROPE_VIEWS, EUROPE_WALL, ISLET } from './plan/europe';
import { EMINONU_AREAS, EMINONU_BUS, EMINONU_DRIVES, EMINONU_LANDMARKS, EMINONU_REGIONS, EMINONU_ROADS, EMINONU_SIGNALS, EMINONU_VIEWS, EMINONU_WALL, PENINSULA } from './plan/eminonu';
import { KUZEY_AREAS, KUZEY_BUS, KUZEY_COAST, KUZEY_COAST_EUROPE, KUZEY_LANDMARKS, KUZEY_LEVELS, KUZEY_PLAYABLE, KUZEY_REGIONS, KUZEY_ROADS, KUZEY_SCENERY, KUZEY_VIEWS, KUZEY_WALL_EU, KUZEY_WALL_HILL, KUZEY_WALL_IN, KUZEY_WALL_OUT } from './plan/kuzey';
import { LEVENT_AREAS, LEVENT_BLOCK_EAST, LEVENT_BLOCK_WEST, LEVENT_BUS, LEVENT_LANDMARKS, LEVENT_LEVELS, LEVENT_REGIONS, RAMPS, LEVENT_ROADS, LEVENT_SIGNALS, LEVENT_VIEWS, LEVENT_WALL } from './plan/levent';
import { PENDIK_AREAS, PENDIK_BUS, PENDIK_DRIVES, PENDIK_LANDMARKS, PENDIK_REGION, PENDIK_ROADS, PENDIK_SIGNALS, RAIL_Z, V1_COAST } from './plan/pendik';
import { TAKSIM_AREAS, TAKSIM_BLOCK, TAKSIM_BUS, TAKSIM_LANDMARKS, TAKSIM_LEVELS, TAKSIM_REGIONS, TAKSIM_ROADS, TAKSIM_SIGNALS, TAKSIM_VIEWS, TAKSIM_WALL } from './plan/taksim';
import { TUNEL_AREAS, TUNNEL_SIGNS, TUNEL_CUTS, TUNEL_LEVELS, TUNEL_PLAYABLE, TUNEL_REGIONS, TUNEL_ROADS, TUNEL_VIEWS, TUNEL_WALL } from './plan/tunel';
import { GRID } from './plan/terrain-grid';
import type { Area, BusStop, Drive, Landmark, RegionDef, RoadDef, V2, Viewpoint } from './plan/types';
import { ISLANDS } from './plan/islands';

export type { Area, AreaMat, BusStop, Drive, Landmark, RegionDef, RoadDef, Style, V2, Viewpoint } from './plan/types';
export { RAIL_Z, TUNNEL_SIGNS };
export const CURB = 0.14, SEA_LEVEL = 0;
/** Extent of all generated ground, edge at multiples of 128 so that chunks line up with V1. */
export const TERRAIN = { x0: -3072, x1: 384, z0: -3072, z1: 208 };

export const REGIONS: readonly RegionDef[] = [PENDIK_REGION, ...ANATOLIA_REGIONS, ...EUROPE_REGIONS, ...EMINONU_REGIONS, ...TAKSIM_REGIONS, ...LEVENT_REGIONS, ...KUZEY_REGIONS, ...TUNEL_REGIONS];
/** Pendik first: its edge ids stay those of V1. */
export const ROADS: readonly RoadDef[] = [...PENDIK_ROADS, ...ANATOLIA_ROADS, ...EUROPE_ROADS, ...EMINONU_ROADS, ...TAKSIM_ROADS, ...LEVENT_ROADS, ...KUZEY_ROADS, ...TUNEL_ROADS];
/** Roads and areas without the newest district: dice, plots and street furniture of the older ones are worked out on them and stay what they were. */
export const OLDER_ROADS = ROADS.slice(0, ROADS.length - TUNEL_ROADS.length);
export const SIGNALS: readonly string[] = [...PENDIK_SIGNALS, ...ANATOLIA_SIGNALS, ...EUROPE_SIGNALS, ...EMINONU_SIGNALS, ...TAKSIM_SIGNALS, ...LEVENT_SIGNALS];
export const AREAS: readonly Area[] = [...PENDIK_AREAS, ...ANATOLIA_AREAS, ...EUROPE_AREAS, ...EMINONU_AREAS, ...TAKSIM_AREAS, ...LEVENT_AREAS, ...KUZEY_AREAS, ...TUNEL_AREAS];
export const OLDER_AREAS = AREAS.slice(0, AREAS.length - TUNEL_AREAS.length);
/** Open ramps of the tunnel: no ground, pavement or road at all between their walls. */
export const CUTS: readonly Area[] = TUNEL_CUTS;
/** Inside such a ramp, or less than `m` metres from its edge. */
export const inCut = (x: number, z: number, m = 0): boolean => CUTS.some((a, i) => { const b = CUT_BOX[i]!; return x > b[0] - m && x < b[2] + m && z > b[1] - m && z < b[3] + m && areaField(a, x, z) < m; });
export const LANDMARKS: readonly Landmark[] = [...PENDIK_LANDMARKS, ...ANATOLIA_LANDMARKS, ...EUROPE_LANDMARKS, ...EMINONU_LANDMARKS, ...TAKSIM_LANDMARKS, ...LEVENT_LANDMARKS, ...KUZEY_LANDMARKS];
export const DRIVES: readonly Drive[] = [...PENDIK_DRIVES, ...ANATOLIA_DRIVES, ...EUROPE_DRIVES, ...EMINONU_DRIVES];
export const BUS_STOPS: readonly BusStop[] = [...PENDIK_BUS, ...ANATOLIA_BUS, ...EUROPE_BUS, ...EMINONU_BUS, ...TAKSIM_BUS, ...LEVENT_BUS, ...KUZEY_BUS];
export const VIEWS: readonly Viewpoint[] = [...ANATOLIA_VIEWS, ...EUROPE_VIEWS, ...EMINONU_VIEWS, ...TAKSIM_VIEWS, ...LEVENT_VIEWS, ...KUZEY_VIEWS, ...TUNEL_VIEWS];
export const onDrive = (x: number, z: number, r = 0): boolean => DRIVES.some(({ a, b, hw }) => {
  const ex = b[0] - a[0], ez = b[1] - a[1], l = Math.hypot(ex, ez), s = ((x - a[0]) * ex + (z - a[1]) * ez) / l, d = ((x - a[0]) * -ez + (z - a[1]) * ex) / l;
  return Math.abs(d) < hw + r && s > -r && s < l + r;
});

/** The two joints and the towers: metres along the axis from landing BA. `gap` to the terrain is only guaranteed between the towers. */
export const BRIDGE = { road: 'kopru', from: 'BA', to: 'BE', towers: [187, 683], girder: 2.2, halfWidth: 12.6 } as const;
/** The northern bridge: metres from its European landing. */
export const BRIDGE2 = { road: 'kuzey-kopru', from: 'KE', to: 'KA', towers: [291, 804], girder: 2.1, halfWidth: 12.4 } as const;

/** Direction boards: junction → neighbour junction → what lies that way. On each approach print the texts of the other arms. */
export const DESTINATIONS: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  A1: { A2: ['Pendik İskele'], W0: ['Kartal', 'Kadıköy'], C1: ['Çarşı', 'İstasyon'] },
  B1: { W1: ['Kartal', 'Boğaz Köprüsü'], B2: ['Pendik İstasyon'], H1: ['Sahil'] },
  Ka2: { Ka1: ['Pendik'], Ka3: ['Maltepe', 'Kadıköy'], Ka14: ['Kartal Meydan'] },
  Ka6: { Ka5: ['Pendik'], Ka7: ['Maltepe', 'Boğaz Köprüsü'], Ka18: ['Kartal Meydan', 'Sahil'] },
  Ma2: { Ma1: ['Kartal', 'Pendik'], Ma3: ['Bostancı', 'Kadıköy'], Ma11: ['Maltepe Çarşı'] },
  Ma8: { Ma7: ['Kartal', 'Pendik'], Ma9: ['Bostancı', 'Boğaz Köprüsü'], Ma14: ['Maltepe Çarşı', 'Sahil'] },
  Bo2: { Bo1: ['Maltepe', 'Pendik'], Bo3: ['Moda', 'Kadıköy'], Bo11: ['Bağdat Caddesi', 'Boğaz Köprüsü'] },
  Bo5: { Bo4: ['Maltepe'], Bo6: ['Kadıköy'], Bo11: ['Bostancı İskele'], Bo8: ['Boğaz Köprüsü'] },
  Bo8: { Bo7: ['Maltepe', 'Pendik'], Bo9: ['Kadıköy', 'Üsküdar', 'Boğaz Köprüsü'], Bo5: ['Bostancı İskele'] },
  Kd9: { Kd8: ['Bostancı'], Kd10: ['Rıhtım', 'İskele'], Kd15: ['Moda'], Kd16: ['Üsküdar', 'Boğaz Köprüsü'] },
  Kd5: { Kd4: ['Moda', 'Boğaz Tüneli'], Kd10: ['Altıyol', 'Bostancı'], Kd6: ['Haydarpaşa', 'Üsküdar'] },
  Kd12: { Kd11: ['Bostancı', 'Pendik'], Kd13: ['Kadıköy'], Us6: ['Üsküdar', 'Boğaz Köprüsü'] },
  Kd7: { Kd6: ['Kadıköy'], Kd14: ['Bostancı'], X13: ['Harem', 'Üsküdar'] },
  Us4: { Us3: ['Harem', 'Kadıköy'], Us5: ['Kuzguncuk', 'Beylerbeyi'], Us9: ['Boğaz Köprüsü'] },
  Us9: { Us4: ['Üsküdar İskele'], Us10: ['Boğaz Köprüsü'], Us8: ['Kadıköy'] },
  Us11: { Us10: ['Üsküdar', 'Kadıköy'], X15: ['Boğaz Köprüsü', 'Beylerbeyi'], Us12: ['Üsküdar İskele'] },
  By12: { BA: ['Avrupa Yakası', 'Ortaköy', 'Beşiktaş'], By9: ['Üsküdar', 'Kadıköy'], By10: ['Beylerbeyi'], XA: ['Kuzey Köprüsü', 'Kavacık'] },
  By2: { By1: ['Üsküdar'], By3: ['Çengelköy'], By6: ['Boğaz Köprüsü'] },
  Or1: { BE: ['Anadolu Yakası', 'Üsküdar', 'Kadıköy'], Or11: ['Beşiktaş', 'Karaköy'], Or7: ['Ortaköy'], XE: ['Levent'] },
  Or11: { Or1: ['Boğaz Köprüsü', 'Levent'], Be3: ['Beşiktaş', 'Karaköy'], Or10: ['Ortaköy'] },
  Or4: { Or3: ['Kuruçeşme'], Or5: ['Beşiktaş', 'Karaköy'], Or9: ['Boğaz Köprüsü'] },
  Be1: { X16: ['Ortaköy'], Be4: ['Dolmabahçe', 'Karaköy'], Be2: ['Boğaz Köprüsü', 'Levent'] },
  Do1: { X17: ['Beşiktaş', 'Ortaköy'], Do2: ['Kabataş', 'Karaköy'], Do3: ['Taksim'] },
  Kr1: { X19: ['Kabataş', 'Beşiktaş'], Kr2: ['Karaköy', 'Haliç'], Ga1: ['Galata Kulesi'] },
  Kr3: { Kr2: ['Kabataş', 'Beşiktaş'], Kr4: ['Eminönü', 'Sultanahmet'], Ga4: ['Galata Kulesi'] },
  Kr4: { Kr3: ['Karaköy', 'Beşiktaş'], GA: ['Eminönü', 'Sultanahmet'], Kr5: ['Haliç'], Ga5: ['Galata Kulesi'] },
  Em1: { GE: ['Karaköy', 'Beşiktaş'], Em3: ['Sirkeci', 'Sultanahmet'], Em2: ['Haliç'] },
  Em3: { Em1: ['Galata Köprüsü'], X21: ['Sarayburnu', 'Boğaz Tüneli'], Si1: ['Sultanahmet'] },
  Di1: { Ay1: ['Ayasofya', 'Gülhane'], Si2: ['Sirkeci', 'Eminönü'], Di2: ['Beyazıt'] },
  Do3: { XT: ['Taksim'], Do1: ['Dolmabahçe', 'Kabataş'], X18: ['Beşiktaş'], Do4: ['Galata Kulesi'] },
  Ga3: { XI: ['Tünel', 'Taksim'], Ga2: ['Galata Kulesi'], Ga6: ['Karaköy'] },
  Tk1: { Tk4: ['Dolmabahçe', 'Beşiktaş'], Tk3: ['Levent'], Sr3: ['Galata Kulesi', 'Karaköy'] },
  K0: { XE: ['Boğaz Köprüsü'], V0: ['Maslak', 'TEM'], Zg: ['Levent', 'Şişli'] },
  Bb1: { XL: ['Beşiktaş'], Zb: ['Levent', 'Boğaz Köprüsü'], Le2: ['Levent Çarşı'] },
  Zk: { Zb: ['Beşiktaş'], Zs: ['Şişli', 'Taksim'], L1: ['Levent', 'Maslak'], Zg: ['Boğaz Köprüsü'] },
  L1: { Zk: ['Zincirlikuyu', 'Beşiktaş'], L2: ['Maslak', 'TEM'], Le1: ['Levent Çarşı'] },
  L3: { L2: ['Levent', 'Zincirlikuyu'], Ms: ['Maslak', 'TEM'] },
  Ms: { L3: ['Levent', 'Zincirlikuyu'], Mk: ['Maslak'], M1: ['TEM', 'Boğaz Köprüsü'] },
  M1: { V1: ['Boğaz Köprüsü'], V2: ['TEM', 'Kuzey Köprüsü'], Ms: ['Maslak', 'Levent'] },
  M2: { XTEM: ['Kuzey Köprüsü', 'Anadolu Yakası'], V3: ['Boğaz Köprüsü'], Me: ['Levent'], Mk: ['Maslak'] },
  KJ: { KA: ['Kuzey Köprüsü', 'Levent', 'Maslak'], XA: ['Boğaz Köprüsü', 'Beylerbeyi', 'Üsküdar'], Kv1: ['Kavacık', 'Anadoluhisarı'] },
  By4: { By3: ['Beylerbeyi', 'Üsküdar'], XC: ['Kandilli', 'Anadoluhisarı'], By11: ['Boğaz Köprüsü'] },
  Ca1: { X21: ['Eminönü'], XS: ['Boğaz Tüneli', 'Anadolu Yakası'], Di1: ['Sultanahmet'] },
  Bo3: { Bo2: ['Bostancı', 'Pendik'], X9: ['Moda', 'Kadıköy'], Bo12: ['Bağdat Caddesi'], TA: ['Boğaz Tüneli', 'Avrupa Yakası'] },
};

// ------------------------------------------------------------------ Land outline
/** Land polygons, each closed far inland. V1_COAST[0..11] is the unchanged Pendik shore. */
export const ANATOLIA: readonly V2[] = [...V1_COAST.slice(0, -2), [520, 168], [520, -3400], [-1450, -3400], [-1500, -2900], ...[...KUZEY_COAST].reverse(), ...[...ANATOLIA_COAST].slice(0, -1).reverse()];
export const EUROPE: readonly V2[] = [[-1930, -3400], [-1980, -2900], ...[...KUZEY_COAST_EUROPE].reverse(), ...EUROPE_COAST.slice(0, -1), [-3500, -3400]];
export { ISLET, PENINSULA };
export const LAND: readonly { id: string; poly: readonly V2[] }[] = [{ id: 'anatolia', poly: ANATOLIA }, { id: 'europe', poly: EUROPE }, { id: 'islet', poly: ISLET }, { id: 'yarimada', poly: PENINSULA }];

export function polySdf(p: readonly V2[], x: number, z: number): number {
  let d = Infinity, inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[i]!, b = p[j]!, ax = a[0], az = a[1], bx = b[0], bz = b[1];
    const ex = bx - ax, ez = bz - az, wx = x - ax, wz = z - az;
    const t = Math.max(0, Math.min(1, (wx * ex + wz * ez) / (ex * ex + ez * ez))), dx = wx - ex * t, dz = wz - ez * t, q = dx * dx + dz * dz;
    if (q < d) d = q; // squared until the end: Math.hypot took most of the city generator's time
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  }
  d = Math.sqrt(d); return inside ? -d : d;
}
export function pathDist(p: readonly V2[], x: number, z: number): number {
  let d = Infinity;
  for (let i = 0; i + 1 < p.length; i++) {
    const a = p[i]!, b = p[i + 1]!, ex = b[0] - a[0], ez = b[1] - a[1], wx = x - a[0], wz = z - a[1];
    const t = Math.max(0, Math.min(1, (wx * ex + wz * ez) / (ex * ex + ez * ez || 1))), dx = wx - ex * t, dz = wz - ez * t, q = dx * dx + dz * dz;
    if (q < d) d = q;
  }
  return Math.sqrt(d);
}
export function areaField(a: Area, x: number, z: number): number {
  if (a.poly) return polySdf(a.poly, x, z);
  if (a.circle) return Math.hypot(x - a.circle[0], z - a.circle[1]) - a.circle[2];
  return pathDist(a.path!, x, z) - a.width! / 2;
}

const CUT_BOX = CUTS.map((a) => areaBox(a));
interface CoastCell { cx: number; cz: number; inside: boolean; segs: readonly (readonly [number, number, number, number])[] }
const COAST_CELL = 32, COAST_CLAMP = 40, coastCells = new Map<number, number | CoastCell>();
/** Exact signed distance, negative on land, clamped to ±40. A 32 m cell is either far from every shore (constant) or holds the few shore segments in reach. */
export function coastField(x: number, z: number): number {
  const i = Math.floor(x / COAST_CELL), j = Math.floor(z / COAST_CELL), k = i * 4096 + j;
  let c = coastCells.get(k);
  if (c === undefined) {
    const cx = (i + 0.5) * COAST_CELL + 0.137, cz = (j + 0.5) * COAST_CELL + 0.071; // off the round coordinates of the plan, so that the reference point never lies on the shore line
    const reach = COAST_CLAMP + 23, segs: [number, number, number, number][] = []; let inside = false;
    for (const { poly } of LAND) { if (polySdf(poly, cx, cz) < 0) inside = true; poly.forEach((a, n) => { const b = poly[(n + 1) % poly.length]!; if (pathDist([a, b], cx, cz) < reach) segs.push([a[0], a[1], b[0], b[1]]); }); }
    c = segs.length ? { cx, cz, inside, segs } : inside ? -COAST_CLAMP : COAST_CLAMP;
    coastCells.set(k, c);
  }
  if (typeof c === 'number') return c;
  // The side is the side of the cell centre, flipped for every shore segment between the centre and the point
  const { cx, cz } = c, dx = x - cx, dz = z - cz; let best = COAST_CLAMP * COAST_CLAMP, inside = c.inside;
  for (const [ax, az, bx, bz] of c.segs) {
    const ex = bx - ax, ez = bz - az, wx = x - ax, wz = z - az; let t = (wx * ex + wz * ez) / (ex * ex + ez * ez); t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = wx - ex * t, pz = wz - ez * t, d2 = px * px + pz * pz; if (d2 < best) best = d2;
    if (dx * (az - cz) - dz * (ax - cx) > 0 !== dx * (bz - cz) - dz * (bx - cx) > 0 && ex * wz - ez * wx > 0 !== ex * (cz - az) - ez * (cx - ax) > 0) inside = !inside;
  }
  return inside ? -Math.sqrt(best) : Math.sqrt(best);
}

// ------------------------------------------------------------------ Terrain
const ease = (v: number): number => { const k = v < 0 ? 0 : v > 1 ? 1 : v; return k * k * (3 - 2 * k); };
/** V1 formula: valid for x >= -384. */
const RAIL_BED = 21.5;
function pendikHeight(x: number, z: number): number {
  let t = (112 - z) / 420; t = t < 0 ? 0 : t > 1 ? 1 : t; t = t * t * (3 - 2 * t);
  let h = 1.7 + t * (24 + 3.2 * Math.sin(x / 88 + 0.7) + 1.6 * Math.sin(x / 47 - z / 61));
  if (z < -194 && z > -234) { // level yard behind the station, then the cutting (or bank) that carries the railway
    const yard = ease((-194 - z) / 5) * (1 - ease((Math.abs(x) - 60) / 9)); h += (22.42 - h) * yard;
    h = RAIL_BED + (h - RAIL_BED) * ease((Math.abs(z - RAIL_Z + 2.5) - 7.2) / 6.3);
  }
  return h;
}
/** Rows added north of the baked ones: the hill of Levent and Maslak, falling to the Bosphorus in the east. */
const NORTH = 56, { x0: GX, step: GS, nx: GN } = GRID, GZ = GRID.z0 - NORTH * GS, GM = GRID.nz + NORTH;
const gridH = Float32Array.from({ length: GN * GM }, (_, k) => {
  const i = k % GN, j = Math.floor(k / GN) - NORTH, at = (GRID.cm[Math.max(0, j) * GN + i] ?? 0) / 100; if (j >= 0) return at;
  const x = GX + i * GS, z = GRID.z0 + j * GS, coast = -1540 < x ? 0 : ease((-2075 - (z + 2300) * 0.14 - x) / 330), hill = 2 + coast * (47 + 4 * Math.sin(x / 190 + 1) + 3 * Math.sin(z / 150)); return at + (Math.max(at, hill) - at) * ease(-j / 9);
});
/** Uniform cubic B-spline over the baked control points (C2: no visible creases, smooth normals). */
export function gridHeight(x: number, z: number): number {
  let u = (x - GX) / GS, v = (z - GZ) / GS;
  u = u < 1 ? 1 : u > GN - 2.0001 ? GN - 2.0001 : u; v = v < 1 ? 1 : v > GM - 2.0001 ? GM - 2.0001 : v;
  const i = u | 0, j = v | 0, s = u - i, t = v - j, s2 = s * s, t2 = t * t, s3 = s2 * s, t3 = t2 * t;
  const a0 = (1 - 3 * s + 3 * s2 - s3) / 6, a1 = (4 - 6 * s2 + 3 * s3) / 6, a2 = (1 + 3 * s + 3 * s2 - 3 * s3) / 6, a3 = s3 / 6;
  const b0 = (1 - 3 * t + 3 * t2 - t3) / 6, b1 = (4 - 6 * t2 + 3 * t3) / 6, b2 = (1 + 3 * t + 3 * t2 - 3 * t3) / 6, b3 = t3 / 6;
  const H = gridH, p = (j - 1) * GN + i - 1, q = p + GN, r = q + GN, w = r + GN;
  return b0 * (a0 * H[p]! + a1 * H[p + 1]! + a2 * H[p + 2]! + a3 * H[p + 3]!) + b1 * (a0 * H[q]! + a1 * H[q + 1]! + a2 * H[q + 2]! + a3 * H[q + 3]!)
    + b2 * (a0 * H[r]! + a1 * H[r + 1]! + a2 * H[r + 2]! + a3 * H[r + 3]!) + b3 * (a0 * H[w]! + a1 * H[w + 1]! + a2 * H[w + 2]! + a3 * H[w + 3]!);
}
const BLEND = 88;
/** Terrain height everywhere. x >= -384 is exactly V1; west of it the baked surface takes over within 88 m. */
export function heightAt(x: number, z: number): number {
  if (x >= -384) return pendikHeight(x, z);
  if (x <= -384 - BLEND) return gridHeight(x, z);
  let t = (x + 384 + BLEND) / BLEND; t = t * t * (3 - 2 * t);
  return gridHeight(x, z) * (1 - t) + pendikHeight(x, z) * t;
}

/** How far the way down to a car park lies below the ground here; 0 nearly everywhere. */
export function rampDrop(x: number, z: number): number {
  for (const r of RAMPS) { const dx = x - r.x, dz = z - r.z; if (dx > 17 || dx < -17 || dz > 17 || dz < -17) continue; const s = Math.sin(r.yaw), c = Math.cos(r.yaw), f = dx * s + dz * c; if (f > 0 && f < r.len && Math.abs(dx * c - dz * s) < r.w / 2) return (r.depth * f) / r.len; }
  return 0;
}

// ------------------------------------------------------------------ Playable limits
/** The wall of the European side opens at the two streets that lead up to Taksim. */
const gap = (end: V2 | undefined, wall = EUROPE_WALL): number => { const i = wall.findIndex((p) => p[0] === end?.[0] && p[1] === end[1]); if (i < 0) throw new Error(`the walls do not meet at ${end?.join()}`); return i; };
const [G0, G1] = [gap(TAKSIM_WALL[0]), gap(TAKSIM_WALL.at(-1))], [B0, B1] = [gap(TAKSIM_BLOCK.at(-1)), gap(TAKSIM_BLOCK[0])];
/** … and at the three stubs that lead on to Levent: Barbaros Boulevard, the road from the bridge, Cumhuriyet Avenue. */
const [L0, L1, L2, L3] = [gap(LEVENT_WALL[0]), gap(LEVENT_BLOCK_EAST.at(-1)), gap(LEVENT_BLOCK_EAST[0]), gap(LEVENT_BLOCK_WEST.at(-1))], [T0, T1] = [gap(LEVENT_BLOCK_WEST[0], TAKSIM_WALL), gap(LEVENT_WALL.at(-1), TAKSIM_WALL)];
/** … at the two streets of Beylerbeyi that lead north, and at the end of the TEM motorway. */
const [N0, N1, N2] = [gap(KUZEY_WALL_OUT[0], ANATOLIA_WALL), gap(KUZEY_WALL_IN[0], ANATOLIA_WALL), gap(KUZEY_WALL_IN.at(-1), ANATOLIA_WALL)], N3 = gap(KUZEY_WALL_EU.south[0], LEVENT_WALL);
/** Invisible walls on the land side (polylines). The sea needs none: falling in triggers the water recovery. */
export const WALLS: readonly (readonly V2[])[] = [[...ANATOLIA_WALL.slice(0, N0), ...KUZEY_WALL_OUT], [...KUZEY_WALL_IN, ...ANATOLIA_WALL.slice(N1, N2).reverse()], KUZEY_WALL_HILL, [...EUROPE_WALL.slice(0, L0), ...LEVENT_WALL.slice(0, N3), ...KUZEY_WALL_EU.south], [...[...KUZEY_WALL_EU.north].reverse(), ...LEVENT_WALL.slice(N3 + 1), ...TAKSIM_WALL.slice(T1 + 1), ...EUROPE_WALL.slice(G1 + 1)], [...EUROPE_WALL.slice(L1, L2), ...LEVENT_BLOCK_EAST], [...EUROPE_WALL.slice(L3, G0), ...TAKSIM_WALL.slice(0, T0), ...LEVENT_BLOCK_WEST], [...EUROPE_WALL.slice(B0, B1), ...TAKSIM_BLOCK], [...EMINONU_WALL.slice(0, gap(TUNEL_WALL[0], EMINONU_WALL)), ...TUNEL_WALL]];
/** Same limits as closed polygons (land plus a strip of water), for `inPlay` and the "henüz kapalı" message. */
export const PLAYABLE: readonly (readonly V2[])[] = [
  [...ANATOLIA_WALL, [-1860, -1640], [-1846, -1560], [-1900, -1420], [-1990, -1200], [-2050, -1130], [-2140, -1010], [-2140, -920], [-2040, -880], [-2060, -540], [-2000, -380], [-1930, -230], [-1800, -140], [-1560, -110], [-1440, -30], [-1300, 0], [-1240, 60], [-1140, 180], [-985, 236], [-850, 200], [-600, 236], [-420, 230]],
  [...EUROPE_WALL, [-2780, -600], [-2680, -650], [-2590, -760], [-2570, -930], [-2490, -1110], [-2390, -1330], [-2240, -1540], [-2180, -1640], [-2170, -1760], [-2130, -1900]],
  [...EMINONU_WALL, [-2676, -80], [-2652, -200], [-2656, -320], [-2690, -420], [-2770, -478], [-2860, -492]],
  [...TAKSIM_WALL, [-2966, -950], ...TAKSIM_BLOCK, [-2870, -1090], [-2870, -1140]],
  [...LEVENT_WALL, [-2926, -1738], [-2872, -1738], ...LEVENT_BLOCK_WEST, [-2574, -1783], [-2567, -1824], ...LEVENT_BLOCK_EAST, [-2450, -1970], [-2404, -1970]],
  ...KUZEY_PLAYABLE, TUNEL_PLAYABLE,
];
/** Number of parts without the newest district. */
export const OLDER_PARTS = PLAYABLE.length - 1;
const PLAY_BOX = PLAYABLE.map((p) => [Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1]))] as const);
/** Distance to the edge of the playable area, negative inside. A part whose box lies further away than the nearest edge so far is not looked at. */
export function playDist(x: number, z: number, parts = PLAYABLE.length): number {
  let d = Infinity; for (let i = 0; i < parts; i++) { const b = PLAY_BOX[i]!, dx = Math.max(0, b[0] - x, x - b[2]), dz = Math.max(0, b[1] - z, z - b[3]), q = Math.sqrt(dx * dx + dz * dz); if (q > 0 && q >= d) continue; d = Math.min(d, polySdf(PLAYABLE[i]!, x, z)); }
  return d;
}
/** Lifts control points near the streets and squares of a new district. A point reaches 40 m along both axes: those that touch an `older` district stay. */
const lift = (levels: readonly { line: readonly (readonly [number, number, number])[]; r: number; fall: number; pull?: number }[], older: readonly (readonly V2[])[], [x0, z0, x1, z1]: readonly [number, number, number, number]): void => { for (let j = 0; j < GM; j++) for (let i = 0; i < GN; i++) {
  const x = GX + i * GS, z = GZ + j * GS; let most = 0, sum = 0, h = 0; if (x < x0 || x > x1 || z < z0 || z > z1) continue;
  for (const { line, r, fall, pull = 1 } of levels) {
    let d = Infinity, y = 0; for (let k = 0; k + 1 < line.length; k++) { const a = line[k]!, b = line[k + 1]!, ex = b[0] - a[0], ez = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez))), q = Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t); if (q < d) { d = q; y = a[2] + (b[2] - a[2]) * t; } }
    const w = ease((r + fall - d) / fall); most = Math.max(most, w); sum += w * w * pull; h += w * w * pull * y;
  }
  if (!sum) continue; let free = Infinity; for (const a of [-40, 0, 40]) for (const b of [-40, 0, 40]) free = Math.min(free, ...older.map((p) => polySdf(p, x + a, z + b)));
  gridH[j * GN + i]! += most * ease(free / 26) * (h / sum - gridH[j * GN + i]!);
} };
lift(TAKSIM_LEVELS, [PLAYABLE[1]!], [-3200, -1860, -2750, -1000]); lift(LEVENT_LEVELS, [PLAYABLE[1]!, PLAYABLE[3]!], [-3200, -3280, -2300, -1750]); lift(KUZEY_LEVELS, [PLAYABLE[0]!, PLAYABLE[4]!], [-2440, -3280, -900, -1460]); lift(TUNEL_LEVELS, [PLAYABLE[2]!], [-3060, 40, -2740, 300]);
export const inPlay = (x: number, z: number): boolean => playDist(x, z) < 0;
/** Well below the ground (or the bed of the sea): in the tunnel or low on one of its ramps. What is up there and what is down here do not concern each other. */
export const buried = (x: number, z: number, y: number): boolean => y < heightAt(x, z) - 3;

/** Uniform Catmull-Rom through 2D points. */
export function catmull(p: readonly V2[], seg: number, t: number): V2 {
  const a = p[Math.max(0, seg - 1)]!, b = p[seg]!, c = p[seg + 1]!, d = p[Math.min(p.length - 1, seg + 2)]!;
  const f = (i: 0 | 1): number => {
    const m0 = (c[i] - a[i]) / 2, m1 = (d[i] - b[i]) / 2, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * b[i] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * c[i] + (t3 - t2) * m1;
  };
  return [f(0), f(1)];
}
/** Track of the nostalgic tram of İstiklal Avenue, every 4 m or closer, and its stops as indices into it. */
export const ISTIKLAL_TRAM = ((): { pts: readonly V2[]; stops: readonly { name: string; i: number }[] } => {
  const way = TAKSIM_ROADS.find((r) => r.id === 'istiklal')!.pts, cp = way.map((p) => [p[0], p[1]] as V2), pts: V2[] = [cp[0]!], at = new Map<string, number>([[way[0]![2]!, 0]]);
  for (let i = 0; i + 1 < cp.length; i++) { const n = Math.ceil(Math.hypot(cp[i + 1]![0] - cp[i]![0], cp[i + 1]![1] - cp[i]![1]) / 4); for (let k = 1; k <= n; k++) pts.push(k === n ? cp[i + 1]! : catmull(cp, i, k / n)); const name = way[i + 1]![2]; if (name) at.set(name, pts.length - 1); }
  return { pts, stops: [{ name: 'Tünel', i: at.get('Is0')! + 2 }, { name: 'Galatasaray', i: at.get('Is2')! }, { name: 'Taksim', i: at.get('Is5')! }] };
})();
/** Where people wait for the tram: beside the track at a stop, looking along it towards Taksim. */
export function tramStop(name: string): { x: number; z: number; yaw: number } { const { pts, stops } = ISTIKLAL_TRAM, i = stops.find((q) => q.name === name)!.i, a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(pts.length - 1, i + 1)]!, yaw = Math.atan2(b[0] - a[0], b[1] - a[1]); return { x: pts[i]![0] - Math.cos(yaw) * 2.8, z: pts[i]![1] + Math.sin(yaw) * 2.8, yaw }; }
export const lerp2 = (a: V2, b: V2, t: number): V2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
export { ISLANDS };

// ------------------------------------------------------------------ Queries used by the generator and the game
export const CHUNK = 128;
/** Inside the playable area, at least `m` metres from its edge. */
const line = (r: RoadDef): V2[] => r.pts.map((p) => [p[0], p[1]]), DECKS = ROADS.filter((r) => r.deck && !r.tube).map(line), TUBES = ROADS.filter((r) => r.tube).map(line), DECK_PTS = [DECKS.flat(), [...DECKS, ...TUBES].flat()] as const;
export const playable = (x: number, z: number, m = 0): boolean => playDist(x, z) < -m || DECKS.some((d) => pathDist(d, x, z) < 14);
/** Above the tunnel; whether something is in it depends on its height, see RoadNetwork.tunnelAt. */
export const overTunnel = (x: number, z: number): boolean => TUBES.some((d) => pathDist(d, x, z) < 11);
const chunkCache = [new Map<number, boolean>(), new Map<number, boolean>()] as const;
/** True for chunks that are generated in detail: the playable land, a strip around it, the bridges and the tunnel. Everything else is backdrop. `older`: without the newest district. */
export function hasChunk(cx: number, cz: number, older = false): boolean {
  const k = cx * 4096 + cz, cache = chunkCache[older ? 1 : 0]; let v = cache.get(k);
  if (v === undefined) {
    const x0 = cx * CHUNK, z0 = cz * CHUNK; v = false;
    if (x0 >= TERRAIN.x0 && x0 < TERRAIN.x1 && z0 >= TERRAIN.z0 && z0 < TERRAIN.z1) {
      for (let i = 0; i <= 4 && !v; i++) for (let j = 0; j <= 4 && !v; j++) { const x = x0 + i * 32, z = z0 + j * 32; v = coastField(x, z) < 20 && (x > -384 || playDist(x, z, older ? OLDER_PARTS : undefined) < 90); }
      v ||= KUZEY_SCENERY.some(([a, b]) => a === cx && b === cz) || DECK_PTS[older ? 0 : 1].some((p) => p[0] > x0 - 40 && p[0] < x0 + CHUNK + 40 && p[1] > z0 - 40 && p[1] < z0 + CHUNK + 40);
    }
    cache.set(k, v);
  }
  return v;
}

/** Lawn on land without a road, pavement or area: negative = grass. Strips by the sea, land behind the city edge, and gardens behind the buildings. */
export function lawnField(x: number, z: number, coast: number, walk: number): number {
  const shore = x > -384 ? 116 - z : -36 - coast, back = walk < 4 ? 9 : x > -384 ? z + 205 : -4 - playDist(x, z);
  const garden = 14 + 7 * Math.sin(x * 0.083 + Math.sin(z * 0.047) * 2) * Math.sin(z * 0.091 + Math.sin(x * 0.053) * 2) - walk;
  return Math.max(-4, Math.min(shore, back, garden));
}
/** Region whose box holds the point; the smallest one wins where boxes overlap. */
export function regionAt(x: number, z: number): RegionDef {
  let best = REGIONS[0]!, size = Infinity;
  for (const r of REGIONS) { const [x0, z0, x1, z1] = r.box; if (x < x0 || x > x1 || z < z0 || z > z1) continue; const a = (x1 - x0) * (z1 - z0); if (a < size) { size = a; best = r; } }
  return best;
}
export function areaBox(a: Area): [number, number, number, number] {
  if (a.circle) return [a.circle[0] - a.circle[2], a.circle[1] - a.circle[2], a.circle[0] + a.circle[2], a.circle[1] + a.circle[2]];
  const p = a.poly ?? a.path!, w = (a.width ?? 0) / 2;
  return [Math.min(...p.map((q) => q[0])) - w, Math.min(...p.map((q) => q[1])) - w, Math.max(...p.map((q) => q[0])) + w, Math.max(...p.map((q) => q[1])) + w];
}
/** The planted beds of ISLANDS as lawns; they lie on top of AREAS. */
export const BED = { hx: 5, hz: 2.3, rim: 0.32, h: 0.42 } as const;
export const ISLAND_AREAS: readonly Area[] = ISLANDS.filter((i) => i[3] === 0).map(([x, z, yaw], n) => { const c = Math.cos(yaw), s = Math.sin(yaw), at = (u: number, v: number): V2 => [x + u * c + v * s, z - u * s + v * c], { hx, hz } = BED; return { id: `bed-${n}`, mat: 'grass', keepOut: true, poly: [at(-hx, -hz), at(hx, -hz), at(hx, hz), at(-hx, hz)] }; });
