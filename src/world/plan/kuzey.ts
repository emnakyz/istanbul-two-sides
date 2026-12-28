/** The second bridge over the Bosphorus (own design and name) with its motorway: from Maslak over the hills to the strait, on the Asian side along the ridge by Kavacık to the first bridge, and the shore road from Çengelköy to Anadoluhisarı below it. */
import type { Area, BusStop, Landmark, RegionDef, RoadDef, Style, V2 } from './types';

export const KUZEY_REGIONS: readonly RegionDef[] = [
  { id: 'kuzey-kopru', name: 'Kuzey Köprüsü', box: [-2429, -2870, -1532, -2680], character: 'Suspension bridge 50 m above the water between green slopes, two lanes and an emergency lane per direction; no pedestrians', pedDensity: 0, trafficDensity: 1.4 },
  { id: 'anadoluhisari', name: 'Kandilli – Anadoluhisarı', box: [-1720, -2960, -1405, -1862], character: 'Yalı houses between shore road and water, plane trees, a small harbour, the quay with an old fortress ruin below the bridge', pedDensity: 0.8, trafficDensity: 0.7 },
  { id: 'kavacik', name: 'Kavacık', box: [-1425, -2960, -1130, -1440], character: 'Ridge above the strait: motorway between the two bridges, apartment houses around the junction', pedDensity: 0.7, trafficDensity: 1.3 },
];

/** Motorway with emergency lanes (`park`), as wide as the six lanes of the other bridge. */
const MOTOR = { lanes: 4, laneW: 3.5, median: 1.6, park: 3.2, walk: 1.2, speed: 19, rank: 0, fronts: 'none', trees: [] } as const;
const SHORE = { lanes: 2, laneW: 3.3, median: 0, park: 2.0, walk: 2.8, speed: 9.5, rank: 1, trees: ['tree_plane'] } as const;
const YALI = { fronts: 'both', mix: [['seaside', 1]], floors: [2, 3], shops: 0, garden: 1.2 } as const;
const SLOPE = { lanes: 2, laneW: 3.7, median: 0, park: 0.5, walk: 2.6, speed: 11, rank: 1 } as const;

/** Axis of the bridge: 21 control points at equal distance from the European to the Asian landing, height of the deck at each. */
const KE: V2 = [-2300, -2788], KA: V2 = [-1317.8, -2714.5], ENDS = [50.38, 45.9] as const;
const DECK = Array.from({ length: 21 }, (_, i) => { const t = i / 20; return ENDS[0] + (ENDS[1] - ENDS[0]) * t + 14.4 * t * (1 - t); });

export const KUZEY_ROADS: readonly RoadDef[] = [
  { id: 'tem-dogu', name: 'TEM Otoyolu', region: 'kuzey-kopru', ...MOTOR, pts: [[-2430, -2795, 'XTEM'], [-2386, -2793.4], [-2342, -2791.1], [-2300, -2788, 'KE']] },
  { id: 'kuzey-kopru', name: 'Kuzey Köprüsü', region: 'kuzey-kopru', ...MOTOR, walk: 1.4, deck: DECK, pts: DECK.map((_, i): readonly [number, number, string?] => { const x = KE[0] + ((KA[0] - KE[0]) * i) / 20, z = KE[1] + ((KA[1] - KE[1]) * i) / 20; return i === 0 ? [x, z, 'KE'] : i === 20 ? [x, z, 'KA'] : [x, z]; }) },
  { id: 'kuzey-cevre', name: 'Kuzey Çevre Yolu', region: 'kavacik', ...MOTOR,
    pts: [[KA[0], KA[1], 'KA'], [-1278, -2711.5], [-1243, -2702.5], [-1213, -2682], [-1191.5, -2653], [-1181.5, -2618], [-1182.5, -2588], [-1194, -2520], [-1213, -2435], [-1236, -2344, 'KJ']] },
  { id: 'kuzey-cevre-guney', name: 'Kuzey Çevre Yolu', region: 'kavacik', lanes: 6, laneW: 3.4, median: 1.6, park: 0, walk: 1.2, speed: 17, rank: 0, fronts: 'none', trees: [],
    pts: [[-1236, -2344, 'KJ'], [-1262, -2240], [-1284, -2130], [-1300, -2010], [-1312, -1890], [-1322, -1770], [-1331, -1660], [-1338, -1575], [-1345, -1514], [-1366, -1486.5], [-1397, -1470.5], [-1440, -1471.5, 'XA']] },
  // ------------------------------------------------------------------ Along the water, and up again behind the bridge
  // Begins as narrow as the street of Beylerbeyi it continues
  { id: 'cengelkoy', name: 'Kandilli Caddesi', region: 'anadoluhisari', ...SHORE, laneW: 3, ...YALI, pts: [[-1622, -1862, 'XC'], [-1609.8, -1887.2], [-1600.5, -1922], [-1594, -1965], [-1576, -2030], [-1546, -2092], [-1524, -2156, 'Ck1']] },
  { id: 'kandilli', name: 'Kandilli Caddesi', region: 'anadoluhisari', ...SHORE, ...YALI,
    pts: [[-1524, -2156, 'Ck1'], [-1521, -2216], [-1536, -2272], [-1554, -2318], [-1559, -2362], [-1548, -2408], [-1522, -2460], [-1503, -2520, 'Kn1']] },
  { id: 'goksu', name: 'Göksu Caddesi', region: 'anadoluhisari', ...SHORE, fronts: 'right', mix: [['seaside', 3], ['old', 2]], floors: [2, 3], shops: 0.6,
    pts: [[-1503, -2520, 'Kn1'], [-1490, -2590], [-1481, -2660], [-1476, -2725], [-1474, -2790], [-1473, -2840], [-1472, -2872, 'Kn3']] },
  { id: 'kavacik-yokus', name: 'Kavacık Yokuşu', region: 'anadoluhisari', ...SLOPE, fronts: 'none', trees: ['tree_small', 'tree_plane'],
    pts: [[-1472, -2872, 'Kn3'], [-1462.6, -2894.6], [-1440, -2904], [-1417.4, -2894.6], [-1408, -2872], [-1402, -2830], [-1393, -2770], [-1381, -2700], [-1368, -2630], [-1355, -2560, 'Kv1']] },
  { id: 'kavacik', name: 'Kavacık Caddesi', region: 'kavacik', ...SHORE, rank: 1, walk: 3, fronts: 'both', mix: [['renovated', 4], ['modern', 2], ['old', 2]], floors: [4, 6], shops: 0.7, trees: ['tree_small', 'tree_plane'],
    pts: [[-1355, -2560, 'Kv1'], [-1348, -2486], [-1331, -2416], [-1294, -2369], [-1236, -2344, 'KJ']] },
];

/** Heights the ground is drawn to, as in LEVENT_LEVELS: the ridge of the Asian side and the terraces of the roads. */
export const KUZEY_LEVELS: readonly { line: readonly (readonly [number, number, number])[]; r: number; fall: number; pull?: number }[] = [
  { line: [[-1230, -3280, 45], [-1220, -2960, 46], [-1205, -2640, 44], [-1240, -2340, 38], [-1290, -2100, 35], [-1312, -1890, 33]], r: 45, fall: 150 },
  { line: [[-1040, -3280, 40], [-1050, -2640, 41], [-1080, -2300, 38], [-1110, -2050, 36]], r: 70, fall: 140 },
  { line: [[KA[0] - 8, KA[1] - 0.6, 46.8], [-1278, -2711.5, 46.3]], r: 19, fall: 22, pull: 900 },
  { line: [[-1278, -2711.5, 46.3], [-1243, -2702.5, 45.8], [-1213, -2682, 45], [-1191.5, -2653, 44.4], [-1181.5, -2618, 43.6], [-1182.5, -2588, 43], [-1194, -2520, 41.4], [-1213, -2435, 39.4], [-1236, -2344, 37.2], [-1262, -2240, 35.8], [-1284, -2130, 34.8], [-1300, -2010, 34], [-1312, -1890, 33.4], [-1322, -1770, 33], [-1331, -1660, 32.4], [-1338, -1575, 31.2], [-1345, -1514, 29.4], [-1366, -1486.5, 28], [-1397, -1470.5, 26.7]], r: 19, fall: 40, pull: 60 },
  { line: [[-1622, -1862, 3], [-1594, -1965, 3], [-1546, -2092, 3.2], [-1522, -2190, 3.2], [-1554, -2318, 3.2], [-1559, -2362, 3.2], [-1522, -2460, 3.2], [-1490, -2590, 3.2], [-1476, -2725, 3.4], [-1473, -2850, 3.8]], r: 22, fall: 36, pull: 900 },
  { line: [[-1473, -2850, 3.8], [-1472, -2872, 4.4], [-1462.6, -2894.6, 5.4], [-1440, -2904, 6.6], [-1417.4, -2894.6, 7.8], [-1408, -2872, 9], [-1402, -2830, 11.2], [-1393, -2770, 14.4], [-1381, -2700, 18.2], [-1368, -2630, 22], [-1355, -2560, 25.8], [-1348, -2486, 29.8], [-1331, -2416, 33.4], [-1294, -2369, 36.2], [-1236, -2344, 37.2]], r: 26, fall: 26, pull: 900 },
  { line: [[-2440, -2795.4, 53], [-2386, -2793.4, 52.2], [-2342, -2791.1, 51.3], [KE[0] + 1, KE[1] + 0.1, 50.6]], r: 17, fall: 34, pull: 14 },
  { line: [[-2268, -2785.6, 46.4], [-2250, -2784.2, 44.6]], r: 14, fall: 14, pull: 14 }, // the hill draws back below the first span
];

const at = (id: string): V2[] => KUZEY_ROADS.find((r) => r.id === id)!.pts.map((p) => [p[0], p[1]]);
/** Line beside a road, `d` metres to the right of its control points. */
const beside = (p: readonly V2[], d: number): V2[] => p.map((q, i) => { const a = p[Math.max(0, i - 1)]!, b = p[Math.min(p.length - 1, i + 1)]!, x = b[0] - a[0], z = b[1] - a[1], l = Math.hypot(x, z); return [q[0] - (z / l) * d, q[1] + (x / l) * d]; });
const SHORE_LINE = [...at('cengelkoy'), ...at('kandilli').slice(1), ...at('goksu').slice(1)], CLIMB = [...at('kavacik-yokus'), ...at('kavacik').slice(1)], NORTH = at('kuzey-cevre'), SOUTH = at('kuzey-cevre-guney'), EAST = at('tem-dogu');

/** Shore of Anatolia north of Beylerbeyi: bay of Çengelköy, cape of Kandilli, harbour of Göksu, quay below the bridge. */
export const KUZEY_COAST: readonly V2[] = [
  [-1612, -2050], [-1582, -2104], [-1560, -2160], [-1557, -2215], [-1574, -2272], [-1596, -2318], [-1602, -2362], [-1588, -2412], [-1560, -2462], [-1540, -2520], [-1530, -2576],
  [-1528, -2590], [-1497, -2594], [-1497, -2616], [-1525, -2620], [-1520, -2680], [-1514, -2720], [-1513, -2764], [-1524, -2790], [-1526, -2846], [-1508, -2864],
];
/** The European shore opposite, from south to north. */
export const KUZEY_COAST_EUROPE: readonly V2[] = [[-2052, -2400], [-2030, -2500], [-2032, -2580], [-2008, -2660], [-2004, -2740], [-1992, -2800], [-1994, -2850]];

/** The same without the ends: control points `from` up to but not `to`. */
const off = (p: readonly V2[], d: number, from = 1, to = p.length - 1): V2[] => beside(p, d).slice(from, to);
/** Motorway from the first bridge to the new one: its outside (east, north) and its inside. Slope road below the bridge and around the bend, from the bridge down. */
const ALONG = (d: number): V2[] => [...off(SOUTH, d).reverse(), ...off(NORTH, d).reverse()], BEND = off(CLIMB, -13, 1, 7).reverse(), OUTSIDE = ALONG(-17.5), INSIDE = ALONG(17.5), PORTAL_N: V2 = [-1319, -2728.6], PORTAL_S: V2 = [-1317, -2701.2];
/** Limits of the new part. None of them passes below the deck: a wall reaches high above it. Both walls of the European road and the outer one of the Asian side end at the abutments. */
export const KUZEY_WALL_EU: { north: readonly V2[]; south: readonly V2[] } = { north: [[-2470, -2814], [-2430, -2813], ...off(EAST, -17.5), [-2312, -2806.4], [-2298, -2801.8]], south: [[-2470, -2780], [-2430, -2777], ...off(EAST, 17.5), [-2312, -2771.6], [-2300, -2774.2]] };
/** From the ground before the first bridge along the outside of the motorway to the abutment, down beside the slope road and round its bend to the sea. */
export const KUZEY_WALL_OUT: readonly V2[] = [[-1460, -1452], ...OUTSIDE, [-1306, -2733], PORTAL_N, [-1328, -2737], ...BEND, [-1474, -2907], [-1560, -2912]];
/** Hillside between shore road, slope road and motorway; closed by the old wall of Beylerbeyi between the two ends. */
export const KUZEY_WALL_IN: readonly V2[] = [[-1450, -1500], ...off(SOUTH, 17.5).reverse(), [-1262, -2334], ...off(CLIMB, 13, 8).reverse(), ...off(SHORE_LINE, 14, 1, 15).reverse(), [-1604, -1842]];
/** Hillside between slope road and motorway, south of the bridge. */
export const KUZEY_WALL_HILL: readonly V2[] = [[-1250, -2368], ...off(CLIMB, -13, 8).reverse(), [-1368, -2694], [-1330, -2694], PORTAL_S, [-1300, -2696], ...off(NORTH, 17.5), [-1250, -2368]];

/** Rows of houses away from the roads: line through their middles, side of it (as seen along the line) their fronts look to, distance between them. */
export const KUZEY_ROWS: readonly { line: readonly V2[]; side: 1 | -1; gap: readonly [number, number]; floors: readonly [number, number]; style: readonly Style[]; region: string }[] = [
  // European shore: yalı houses at the water, two loose rows on the slope on either side of the bridge
  { line: [[-2047, -2452], [-2046, -2585], [-2023, -2660], [-2019, -2730]], side: 1, gap: [3, 9], floors: [2, 3], style: ['seaside'], region: 'kuzey-kopru' },
  { line: [[-2008, -2806], [-2009, -2856], [-1997, -2925]], side: 1, gap: [3, 9], floors: [2, 3], style: ['seaside'], region: 'kuzey-kopru' },
  { line: [[-2106, -2440], [-2104, -2700]], side: 1, gap: [10, 26], floors: [2, 4], style: ['seaside', 'renovated', 'old'], region: 'kuzey-kopru' }, { line: [[-2164, -2440], [-2166, -2700]], side: 1, gap: [10, 26], floors: [3, 4], style: ['renovated', 'old'], region: 'kuzey-kopru' },
  { line: [[-2090, -2836], [-2086, -2940]], side: 1, gap: [10, 22], floors: [2, 4], style: ['seaside', 'renovated'], region: 'kuzey-kopru' }, { line: [[-2160, -2850], [-2156, -2940]], side: 1, gap: [10, 22], floors: [3, 4], style: ['renovated', 'old'], region: 'kuzey-kopru' },
  // Asian slope: above the shore road, and between slope road and motorway
  { line: [[-1452, -2345], [-1440, -2470], [-1428, -2640]], side: -1, gap: [9, 24], floors: [2, 3], style: ['seaside', 'seaside', 'renovated'], region: 'anadoluhisari' }, { line: [[-1408, -2330], [-1396, -2470], [-1392, -2520]], side: -1, gap: [9, 24], floors: [2, 3], style: ['seaside', 'renovated'], region: 'anadoluhisari' },
  { line: [[-1322, -2560], [-1318, -2672]], side: -1, gap: [12, 28], floors: [2, 4], style: ['seaside', 'renovated'], region: 'kavacik' }, { line: [[-1272, -2470], [-1262, -2660]], side: -1, gap: [12, 28], floors: [2, 4], style: ['renovated', 'old'], region: 'kavacik' },
];
/** Chunks on the European shore that are built in detail only to be looked at, from the bridge and across the water: [cx, cz]. */
export const KUZEY_SCENERY: readonly (readonly [number, number])[] = [[-17, -21], [-16, -21], [-17, -20], [-16, -20], [-18, -21], [-17, -24], [-16, -24]];

/** Playable parts as closed polygons; they overlap where one road leads into another part. */
export const KUZEY_PLAYABLE: readonly (readonly V2[])[] = [
  [[-2492, -2776], [-2492, -2818], ...KUZEY_WALL_EU.north, ...[...KUZEY_WALL_EU.south].reverse()],
  [[-1474, -1500], [-1474, -1456], ...OUTSIDE, [-1306, -2733], [-1330, -2729.6], [-1328, -2702], [-1300, -2696], ...[...INSIDE].reverse()],
  [...off(CLIMB, -13), [-1244, -2366], [-1230, -2340], [-1244, -2330], ...off(CLIMB, 13).reverse()],
  [[-1720, -1890], [-1650, -1810], [-1604, -1828], ...off(SHORE_LINE, 14, 1, 15), [-1368, -2676], [-1322, -2698], [-1322, -2732], [-1328, -2737], ...BEND, [-1474, -2907], [-1560, -2912], [-1575, -2700], [-1586, -2560], [-1650, -2400], [-1652, -2310], [-1606, -2210], [-1660, -2040], [-1684, -1960]],
];

export const KUZEY_AREAS: readonly Area[] = [
  // ---- Asia: quay, square and ruin below the bridge
  { id: 'gk-seyir', mat: 'cobble', poly: [[-1527, -2814], [-1511, -2814], [-1511, -2791], [-1524, -2789]], keepOut: true },
  { id: 'gk-hisar', mat: 'grass', poly: [[-1521, -2800], [-1484, -2800], [-1483, -2852], [-1521, -2850]], keepOut: true },
  { id: 'gk-meydan', mat: 'promenade', poly: [[-1519, -2624], [-1488, -2622], [-1484, -2690], [-1516, -2696]], keepOut: true },
  { id: 'gk-rihtim', mat: 'promenade', path: [[-1536, -2526], [-1524, -2584]], width: 16, keepOut: true },
  { id: 'gk-kopru-alti', mat: 'grass', path: [[-1322, -2714.8], [-1520, -2729.6]], width: 46, keepOut: true },
  { id: 'gk-yamac', mat: 'grass', poly: [[-1448, -2880], [-1450, -2760], [-1450, -2652], [-1376, -2632], [-1398, -2770], [-1410, -2872], [-1430, -2888]], keepOut: true, per: 70 },
  { id: 'gk-koru', mat: 'grass', poly: [[-1372, -2690], [-1322, -2690], [-1230, -2690], [-1202, -2600], [-1226, -2470], [-1290, -2480], [-1336, -2560]], keepOut: true, per: 95 },
  { id: 'kd-koru', mat: 'grass', poly: [[-1486, -2640], [-1392, -2650], [-1378, -2560], [-1376, -2470], [-1440, -2330], [-1500, -2400], [-1486, -2500]], keepOut: true, per: 95 },
  // ---- Verges of the motorway
  { id: 'ky-serit', mat: 'grass', path: [...NORTH], width: 38, keepOut: true }, { id: 'ky-serit-guney', mat: 'grass', path: [...SOUTH].slice(0, -1), width: 38, keepOut: true }, { id: 'ky-serit-yokus', mat: 'grass', path: at('kavacik-yokus').slice(0, -1), width: 26, keepOut: true }, { id: 'ky-serit-tem', mat: 'grass', path: [[-2424, -2795], ...EAST.slice(1)], width: 38, keepOut: true },
  // ---- Europe: grove on the slope below the motorway
  { id: 'av-kopru-alti', mat: 'grass', path: [[-2292, -2787.4], [-2000, -2765.5]], width: 50, keepOut: true },
  { id: 'av-koru', mat: 'grass', poly: [[-2280, -2930], [-2030, -2930], [-2024, -2700], [-2270, -2700]], keepOut: true, per: 90 },
];

export const KUZEY_BUS: readonly BusStop[] = [
  { name: 'Çengelköy', a: 'XC', b: 'Ck1', t: 0.7, side: 1 }, { name: 'Kandilli', a: 'Ck1', b: 'Kn1', t: 0.55, side: 1 }, { name: 'Anadoluhisarı', a: 'Kn1', b: 'Kn3', t: 0.42, side: -1 }, { name: 'Kavacık', a: 'Kv1', b: 'KJ', t: 0.5, side: 1 },
];
export const KUZEY_LANDMARKS: readonly Landmark[] = [
  { id: 'goksu-hisar', kind: 'fortress', name: 'Göksu Hisarı', region: 'anadoluhisari', x: -1503, z: -2826, yaw: -Math.PI / 2, foot: [34, 26], height: 15, note: 'Ruin of a small fortress on the quay, own design: round keep with a broken crown, two shorter towers, breached walls' },
];
export const KUZEY_VIEWS = [
  { id: 'v-kuzey-kopru', name: 'Kuzey Köprüsü', x: -1512, z: -2676, yaw: -2.2 }, { id: 'v-goksu', name: 'Göksu Rıhtımı', x: -1518, z: -2640, yaw: 3.4 }, { id: 'v-kandilli', name: 'Kandilli Burnu', x: -1560, z: -2340, yaw: 3.0 },
] as const;
