/** Road tunnel under the Bosphorus (own design and name): two tubes side by side from the shore road south of Sultanahmet to the shore road between Kadıköy and Bostancı, with the ramps and the streets that lead to them. */
import type { Area, RegionDef, RoadDef, V2 } from './types';

export const TUNEL_REGIONS: readonly RegionDef[] = [
  { id: 'cankurtaran', name: 'Cankurtaran', box: [-3010, 40, -2690, 260], character: 'Shore road below the old city: loop and ramp down to the tunnel, promenade beside it', pedDensity: 0.5, trafficDensity: 1.1 },
  { id: 'tunel', name: 'Boğaz Tüneli', box: [-2680, -330, -1930, -100], character: 'Two tubes with two lanes each, 20 m below the water; no pedestrians', pedDensity: 0, trafficDensity: 1.4 },
];

type Bend = readonly [len: number, from: number, to: number];
/** Bend of `deg` degrees (positive: to the left) with radius `r`; the curvature grows and fades over `t` metres. */
const bend = (deg: number, r: number, t: number): Bend[] => { const k = Math.sign(deg) / r, arc = (Math.abs(deg) * Math.PI * r) / 180 - t; return [[t, 0, k], [arc, k, k], [t, k, 0]]; };
/** Points at equal distances of about `step` metres along straights and bends (length, curvature at the start and at the end). */
function trace([x, z, yaw]: readonly [number, number, number], way: readonly Bend[], step: number): { pts: V2[]; yaw: number; len: number } {
  const len = way.reduce((s, b) => s + b[0], 0), n = Math.round(len / step), pts: V2[] = [[x, z]], H = 0.25; let s = 0, next = len / n;
  for (const [l, from, to] of way) { const m = Math.ceil(l / H), d = l / m; for (let i = 0; i < m; i++) {
    const k = from + ((to - from) * (i + 0.5)) / m, a = yaw + (k * d) / 2, u = Math.sin(a), v = Math.cos(a); while (s + d >= next - 1e-6 && pts.length <= n) { pts.push([x + u * (next - s), z + v * (next - s)]); next = (len / n) * pts.length; } x += u * d; z += v * d; yaw += k * d; s += d; } }
  pts[n] = [x, z]; return { pts, yaw, len };
}
const RAD = Math.PI / 180;
/** Kennedy Caddesi goes on along the shore and turns back to the right in a wide loop; the ramp begins behind it. */
const LOOP = trace([-2812, 62, Math.atan2(-38, 68)], [[8, 0, 0], ...bend(-13, 140, 10), [56, 0, 0], ...bend(-10, 120, 10), [14, 0, 0], ...bend(-168, 28, 12), [6, 0, 0]], 12), TE = LOOP.pts.at(-1)!;
/** From the crossing at Bo3 towards the sea, then beside the shore road. */
const LINK = trace([-1510, -198, -19.8 * RAD], [[2, 0, 0], ...bend(-90.2, 17.5, 7), [5, 0, 0]], 7), TA = LINK.pts.at(-1)!;
/** Laid out from the Asian ramp; the two straights that are no round numbers make it end at the European one. */
export const AXIS = { from: [TA[0], TA[1], LINK.yaw] as const, to: [TE[0], TE[1], LOOP.yaw + Math.PI] as const, way: (l0: number, l1: number): Bend[] => { const all = (LOOP.yaw + Math.PI - LINK.yaw) / RAD, a = 28; return [[345, 0, 0], ...bend(a, 430, 60), [l0, 0, 0], ...bend(all - a, 340, 60), [l1, 0, 0]]; }, trace };
const MAIN = trace(AXIS.from, AXIS.way(330.4875, 351.3636), 10), WAY = [...MAIN.pts].reverse(); WAY[0] = TE;
/** Length of the tunnel road with both ramps, and the steepest gradient. */
const LEN = MAIN.len, GRADE = 0.0575;
/** Height of the road: from street level down to the bed of the strait and up again, rounded at the top and at the foot of each ramp. */
const TOP = [2.8, 2.37] as const, CREST = 20, fall = (d: number): number => (d < CREST ? (GRADE * d * d) / (2 * CREST) : GRADE * (d - CREST / 2));
const level = (s: number): number => { const a = Math.max(TOP[0] - fall(s), TOP[1] - fall(LEN - s)), b = -19.3 - 0.003 * Math.min(s, LEN - s), k = 2.4, h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + (h * h * k) / 4; };
const named = (p: readonly V2[], a: string, b: string): RoadDef['pts'] => p.map(([x, z], i) => (i === 0 ? [x, z, a] : i === p.length - 1 ? [x, z, b] : [x, z]));

/** Metres along the tunnel road where the covered part begins and ends. */
export const PORTALS = [98, LEN - 145] as const;
/** Listed after all older roads. */
export const TUNEL_ROADS: readonly RoadDef[] = [
  { id: 'kennedy-guney', name: 'Kennedy Caddesi', region: 'cankurtaran', lanes: 4, laneW: 3.3, median: 0, park: 0, walk: 2.6, speed: 9.5, rank: 0, fronts: 'none', trees: ['tree_plane', 'tree_plane', 'tree_small'], pts: named(LOOP.pts, 'XS', 'TE') },
  { id: 'bogaz-tuneli', name: 'Boğaz Tüneli', region: 'tunel', lanes: 4, laneW: 3.4, median: 3, park: 0.6, walk: 1.1, speed: 19, rank: 0, fronts: 'none', trees: [], tube: PORTALS, deck: WAY.map((_, i) => level((i * LEN) / (WAY.length - 1))), pts: named(WAY, 'TE', 'TA') },
  { id: 'kalamis-tunel', name: 'Kalamış Tünel Yolu', region: 'bostanci', lanes: 4, laneW: 3.3, median: 0, park: 0, walk: 2.4, speed: 8, rank: 1, fronts: 'none', trees: [], pts: named([...LINK.pts].reverse(), 'TA', 'Bo3') },
];
/** Texts of the tunnel: over its portals, on the boards of the ramp at each end (towards the tunnel; for those who come out, with an arrow), and inside for traffic with and against the metres. */
export const TUNNEL_SIGNS = {
  portal: 'BOĞAZ TÜNELİ',
  ramps: [{ in: ['Boğaz Tüneli', 'Anadolu Yakası'], out: [['↑', 'Eminönü'], ['↑', 'Sultanahmet']] }, { in: ['Boğaz Tüneli', 'Avrupa Yakası'], out: [['←', 'Moda'], ['→', 'Bostancı']] }],
  half: ['ASYA', 'AVRUPA'], exits: ['KALAMIŞ  ·  MODA  ·  BOSTANCI', 'SULTANAHMET  ·  EMİNÖNÜ'],
} as const;
/** Line beside a line, `d` metres to its right. */
const beside = (p: readonly V2[], d: number): V2[] => p.map((q, i) => { const a = p[Math.max(0, i - 1)]!, b = p[Math.min(p.length - 1, i + 1)]!, x = b[0] - a[0], z = b[1] - a[1], l = Math.hypot(x, z); return [q[0] - (z / l) * d, q[1] + (x / l) * d]; });
/** Half width of a ramp between the outer faces of its walls. */
const CUT = 10.55, part = (s0: number, s1: number): V2[] => { const n = WAY.length - 1, at = (s: number): V2 => { const u = (s / LEN) * n, i = Math.min(n - 1, Math.floor(u)), t = u - i, a = WAY[i]!, b = WAY[i + 1]!; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }, out: V2[] = [at(s0)]; for (let s = Math.floor(s0 / 10) * 10 + 10; s < s1 - 2; s += 10) if (s > s0 + 2) out.push(at(s)); out.push(at(s1)); return out; };
const band = (p: readonly V2[], w: number): V2[] => [...beside(p, w), ...beside(p, -w).reverse()];
export const TUNEL_CUTS: readonly Area[] = [{ id: 'rampa-avrupa', mat: 'void', poly: band(part(0, PORTALS[0]), CUT) }, { id: 'rampa-asya', mat: 'void', poly: band(part(PORTALS[1], LEN), CUT) }];

const LOOP_LINE = LOOP.pts;
export const TUNEL_AREAS: readonly Area[] = [
  { id: 'tn-ada', mat: 'grass', poly: beside(LOOP_LINE.slice(-9), 11), keepOut: true },
  { id: 'tn-koru', mat: 'grass', poly: [...beside(LOOP_LINE.slice(1, 13), 10), ...beside(part(4, PORTALS[0] + 30), 11.5), [-2838, 34]], keepOut: true },
  { id: 'tn-yamac', mat: 'grass', poly: [...beside(part(8, PORTALS[0] + 22), -11.5), [-2896, 30], [-2920, 36], [-2954, 84], [-2966, 128]], keepOut: true },
  { id: 'tn-sahil', mat: 'promenade', path: [[-2790, 62], [-2797, 85], [-2822, 112], [-2856, 149], [-2894, 178], [-2936, 206]], width: 13, keepOut: true },
  { id: 'tn-kalamis', mat: 'promenade', path: [[-1560, -170], [-1602, -190], [-1640, -205], [-1676, -211]], width: 8, keepOut: true },
  { id: 'tn-serit', mat: 'grass', path: LOOP_LINE.slice(1, -1), width: 44, keepOut: true },
];
/** Terraces for the loop, as in LEVENT_LEVELS. */
export const TUNEL_LEVELS: readonly { line: readonly (readonly [number, number, number])[]; r: number; fall: number; pull?: number }[] = [
  { line: LOOP_LINE.map(([x, z], i) => [x, z, i < 4 ? 3 : TOP[0]] as const), r: 26, fall: 26, pull: 4 },
];
/** Behind the loop from the old wall down to the sea. */
export const TUNEL_WALL: readonly V2[] = [[-2912, 26], [-2958, 84], [-2972, 130], [-2958, 178], [-2928, 222]];
export const TUNEL_PLAYABLE: readonly V2[] = [[-2912, 20], [-2958, 84], [-2972, 130], [-2958, 178], [-2928, 222], [-2900, 236], [-2840, 180], [-2770, 100], [-2700, 10], [-2776, 28]];
export const TUNEL_VIEWS = [{ id: 'v-cankurtaran', name: 'Cankurtaran Sahili', x: -2842, z: 132, yaw: 2.4 }] as const;
