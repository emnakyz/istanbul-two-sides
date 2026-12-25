/** The bridge and the European side. Point order of the shore road: from the north-east (Kuruçeşme) south-west to the Golden Horn, so "right" is the inland side. */
import type { Area, BusStop, Drive, Landmark, RegionDef, RoadDef, V2 } from './types';

export const EUROPE_REGIONS: readonly RegionDef[] = [
  { id: 'kopru', name: 'Boğaz Köprüsü', box: [-2433, -1762, -1596, -1516], character: 'Suspension bridge, 3 lanes per direction, 32 m above the water; no pedestrians', pedDensity: 0, trafficDensity: 1.4 },
  { id: 'ortakoy', name: 'Ortaköy', box: [-2620, -2060, -2140, -1470], character: 'Square on the water with the small baroque mosque, food stalls, narrow cobbled streets, view of the bridge overhead', pedDensity: 1.5, trafficDensity: 0.8 },
  { id: 'besiktas', name: 'Beşiktaş', box: [-2800, -1470, -2400, -1225], character: 'Pier square, dense çarşı grid, Barbaros Bulvarı climbing to the bridge, small park between apartment rows', pedDensity: 1.7, trafficDensity: 1.2 },
  { id: 'dolmabahce', name: 'Dolmabahçe – Kabataş', box: [-2920, -1225, -2520, -930], character: 'Palace front and clock tower behind plane trees, stadium, ferry and funicular hub', pedDensity: 0.9, trafficDensity: 1.2 },
  { id: 'karakoy', name: 'Karaköy', box: [-3060, -930, -2620, -600], character: 'Port quay, bank buildings, narrow workshop streets with cafés, bridgehead of the Golden Horn', pedDensity: 1.5, trafficDensity: 1 },
  { id: 'galata', name: 'Galata', box: [-3010, -990, -2790, -740], character: 'Steep cobbled streets around the stone tower, tall narrow houses', pedDensity: 1.4, trafficDensity: 0.5 },
];

const SHORE = { lanes: 4, laneW: 3.3, median: 0, park: 0, walk: 3.6, speed: 13.5, rank: 0 } as const;
const BLVD = { lanes: 4, laneW: 3.4, median: 2.4, park: 0, walk: 3.8, speed: 14, rank: 0 } as const;
const MAIN = { lanes: 2, laneW: 3.2, median: 0, park: 2.1, walk: 3.6, speed: 9.5, rank: 1 } as const;
const SIDE = { lanes: 2, laneW: 3.0, median: 0, park: 2.0, walk: 2.5, speed: 8, rank: 2 } as const;
const LANE = { lanes: 2, laneW: 2.8, median: 0, park: 0.2, walk: 2.2, speed: 6.5, rank: 3 } as const;
const PLANE = ['tree_plane', 'tree_plane', 'tree_small'] as const, SMALL = ['tree_small'] as const;

/** Bridge axis: 21 control points at equal distance from landing BA to landing BE. */
const BA: V2 = [-1596, -1517], BE: V2 = [-2433, -1761];
const DECK = [25, 25.8, 26.9, 28.1, 29.2, 30.1, 30.9, 31.5, 31.9, 32.1, 32.2, 32.1, 31.9, 31.5, 30.9, 30.1, 29.2, 28.1, 26.9, 25.8, 25];
const deckPts = DECK.map((_, i): readonly [number, number, string?] => {
  const t = i / (DECK.length - 1), x = BA[0] + (BE[0] - BA[0]) * t, z = BA[1] + (BE[1] - BA[1]) * t;
  return i === 0 ? [x, z, 'BA'] : i === DECK.length - 1 ? [x, z, 'BE'] : [x, z];
});

export const EUROPE_ROADS: readonly RoadDef[] = [
  { id: 'kopru', name: '15 Temmuz Şehitler Köprüsü', region: 'kopru', lanes: 6, laneW: 3.4, median: 1.6, park: 0, walk: 1.6, speed: 19, rank: 0, fronts: 'none', trees: [], deck: DECK, pts: deckPts },
  { id: 'kopru-avrupa', name: 'Köprü Bağlantı Yolu', region: 'ortakoy', lanes: 6, laneW: 3.4, median: 1.6, park: 0, walk: 1.6, speed: 16, rank: 0, fronts: 'none', trees: [],
    pts: [[-2433, -1761, 'BE'], [-2493.5, -1778.6, 'Or1'], [-2543, -1793], [-2592, -1807.3, 'XE']] },
  // ------------------------------------------------------------------ Ortaköy
  { id: 'muallimnaci', name: 'Muallim Naci Caddesi', region: 'ortakoy', ...MAIN, fronts: 'both', mix: [['seaside', 5], ['old', 2]], floors: [3, 4], shops: 0.6, trees: PLANE,
    pts: [[-2148, -2042, 'XK'], [-2186, -1970], [-2222, -1902, 'Or2'], [-2252, -1812, 'Or3'], [-2282, -1722], [-2318, -1632, 'Or4'], [-2362, -1564, 'Or5'], [-2394, -1516, 'X16']] },
  { id: 'portakal', name: 'Portakal Yokuşu', region: 'ortakoy', ...SIDE, mix: [['renovated', 3], ['seaside', 3], ['modern', 1]], floors: [3, 5], shops: 0.15, trees: SMALL,
    pts: [[-2222, -1902, 'Or2'], [-2262, -1938], [-2316, -1962, 'Or6'], [-2364, -1946], [-2396, -1892], [-2430, -1850], [-2474, -1838, 'Or7']] },
  { id: 'kopruustu', name: 'Ortaköy Köprü Sokak', region: 'ortakoy', ...LANE, surface: 'cobble', mix: [['old', 5], ['seaside', 2]], floors: [3, 5], shops: 0.3, trees: SMALL,
    pts: [[-2316, -1962, 'Or6'], [-2320, -1890], [-2326, -1822, 'Or8'], [-2344, -1738], [-2370, -1682], [-2390, -1624, 'Or9']] },
  { id: 'vapur', name: 'Vapur Sokak', region: 'ortakoy', ...LANE, surface: 'cobble', mix: [['old', 5], ['seaside', 3]], floors: [3, 4], shops: 0.6, trees: [],
    pts: [[-2252, -1812, 'Or3'], [-2290, -1818], [-2326, -1822, 'Or8']] },
  { id: 'dereboyu', name: 'Dereboyu Caddesi', region: 'ortakoy', ...MAIN, mix: [['old', 4], ['renovated', 4], ['commercial', 1]], floors: [4, 6], shops: 0.8, trees: PLANE,
    pts: [[-2318, -1632, 'Or4'], [-2390, -1624, 'Or9'], [-2474, -1606, 'Or10'], [-2553, -1590, 'Or11']] },
  { id: 'tasbasamak', name: 'Taşbasamak Sokak', region: 'ortakoy', ...LANE, surface: 'cobble', mix: [['old', 5], ['seaside', 2]], floors: [3, 5], shops: 0.4, trees: [],
    pts: [[-2362, -1564, 'Or5'], [-2416, -1560], [-2458, -1572], [-2474, -1606, 'Or10']] },
  // ------------------------------------------------------------------ Beşiktaş
  { id: 'barbaros', name: 'Barbaros Bulvarı', region: 'besiktas', ...BLVD, mix: [['commercial', 4], ['modern', 3], ['renovated', 2]], floors: [6, 9], shops: 0.85, trees: PLANE,
    pts: [[-2505, -1345, 'Be1'], [-2535, -1424, 'Be2'], [-2557, -1512, 'Be3'], [-2553, -1590, 'Or11'], [-2526, -1690], [-2493.5, -1778.6, 'Or1'], [-2474, -1838, 'Or7'], [-2446, -1924], [-2426, -2010, 'XL']] },
  { id: 'ciragan', name: 'Çırağan Caddesi', region: 'besiktas', ...SHORE, fronts: 'right', mix: [['renovated', 3], ['old', 2]], floors: [4, 6], shops: 0.5, trees: PLANE,
    pts: [[-2394, -1516, 'X16'], [-2440, -1448], [-2505, -1345, 'Be1'], [-2543, -1282, 'Be4'], [-2580, -1215, 'Be5'], [-2600, -1172, 'X17']] },
  { id: 'koyici', name: 'Köyiçi Caddesi', region: 'besiktas', ...LANE, walk: 2.8, surface: 'cobble', mix: [['old', 5], ['commercial', 3]], floors: [4, 6], shops: 1, trees: SMALL,
    pts: [[-2535, -1424, 'Be2'], [-2563, -1377, 'Be6'], [-2600, -1315, 'Be7'], [-2637, -1248, 'Be8']] },
  { id: 'ihlamurdere', name: 'Ihlamurdere Caddesi', region: 'besiktas', ...MAIN, mix: [['old', 4], ['renovated', 3], ['commercial', 2]], shops: 0.9, trees: PLANE,
    pts: [[-2557, -1512, 'Be3'], [-2600, -1492], [-2620, -1452], [-2617, -1408, 'Be9'], [-2654, -1347, 'Be10'], [-2691, -1280, 'Be11'], [-2716, -1226, 'X18']] },
  { id: 'ortabahce', name: 'Ortabahçe Caddesi', region: 'besiktas', ...LANE, walk: 2.8, mix: [['old', 5], ['commercial', 3]], floors: [4, 6], shops: 0.95, trees: SMALL,
    pts: [[-2543, -1282, 'Be4'], [-2600, -1315, 'Be7'], [-2654, -1347, 'Be10'], [-2709, -1379, 'Be12']] },
  { id: 'sinanpasa', name: 'Mumcu Sokak', region: 'besiktas', ...LANE, mix: [['old', 6], ['renovated', 1]], shops: 0.7, trees: [],
    pts: [[-2563, -1377, 'Be6'], [-2617, -1408, 'Be9']] },
  { id: 'spor', name: 'Spor Caddesi', region: 'besiktas', ...SIDE, mix: [['renovated', 4], ['old', 3], ['commercial', 1]], shops: 0.6, trees: SMALL,
    pts: [[-2580, -1215, 'Be5'], [-2637, -1248, 'Be8'], [-2691, -1280, 'Be11']] },
  { id: 'abbasaga', name: 'Abbasağa Sokak', region: 'besiktas', ...SIDE, mix: [['old', 4], ['renovated', 4]], shops: 0.2, trees: SMALL,
    pts: [[-2617, -1408, 'Be9'], [-2650, -1430], [-2682, -1420], [-2709, -1379, 'Be12'], [-2738, -1334], [-2734, -1302], [-2691, -1280, 'Be11']] },
  // ------------------------------------------------------------------ Dolmabahçe, Kabataş
  { id: 'dolmabahce', name: 'Dolmabahçe Caddesi', region: 'dolmabahce', ...SHORE, walk: 4.6, fronts: 'right', mix: [['commercial', 3], ['renovated', 2]], floors: [5, 7], shops: 0.5, trees: ['tree_plane'],
    pts: [[-2600, -1172, 'X17'], [-2622, -1122], [-2642, -1070, 'Do1'], [-2668, -986, 'Do2'], [-2688, -926, 'X19']] },
  { id: 'macka', name: 'Maçka Caddesi', region: 'dolmabahce', ...MAIN, mix: [['renovated', 4], ['old', 3], ['modern', 1]], floors: [5, 7], shops: 0.4, trees: PLANE,
    pts: [[-2716, -1226, 'X18'], [-2738, -1160], [-2762, -1088, 'Do3'], [-2782, -1000, 'Do4'], [-2798, -936, 'X20']] },
  { id: 'inonu', name: 'İnönü Caddesi', region: 'dolmabahce', ...MAIN, mix: [['renovated', 4], ['old', 3]], floors: [5, 7], shops: 0.5, trees: PLANE,
    pts: [[-2642, -1070, 'Do1'], [-2702, -1080], [-2762, -1088, 'Do3'], [-2832, -1098], [-2900, -1112, 'XT']] },
  { id: 'setustu', name: 'Setüstü Yokuşu', region: 'dolmabahce', ...SIDE, mix: [['old', 4], ['renovated', 3]], floors: [4, 6], shops: 0.4, trees: SMALL,
    pts: [[-2668, -986, 'Do2'], [-2726, -996], [-2782, -1000, 'Do4']] },
  // ------------------------------------------------------------------ Karaköy, Galata
  { id: 'kemeralti', name: 'Kemeraltı Caddesi', region: 'karakoy', ...SHORE, fronts: 'both', mix: [['commercial', 6], ['old', 3]], floors: [5, 7], shops: 1, trees: PLANE,
    pts: [[-2688, -926, 'X19'], [-2716, -846, 'Kr1'], [-2746, -776, 'Kr2'], [-2788, -714, 'Kr3'], [-2842, -690], [-2904, -682, 'Kr4'], [-2970, -672, 'Kr5'], [-3044, -660, 'XH']] },
  { id: 'mumhane', name: 'Mumhane Caddesi', region: 'karakoy', ...LANE, surface: 'cobble', mix: [['old', 5], ['workshop', 2], ['commercial', 2]], floors: [3, 5], shops: 0.9, trees: [],
    pts: [[-2746, -776, 'Kr2'], [-2706, -750], [-2682, -772], [-2674, -816], [-2716, -846, 'Kr1'], [-2766, -838], [-2812, -828], [-2850, -850, 'Ga1']] },
  { id: 'cihangir', name: 'Serdar-ı Ekrem Caddesi', region: 'galata', ...SIDE, surface: 'cobble', mix: [['old', 6], ['renovated', 2]], floors: [5, 7], shops: 0.7, trees: SMALL,
    pts: [[-2798, -936, 'X20'], [-2818, -892], [-2850, -850, 'Ga1'], [-2908, -842, 'Ga2'], [-2932, -896, 'Ga3'], [-2938, -970, 'XI']] },
  { id: 'yuksekkaldirim', name: 'Yüksek Kaldırım', region: 'galata', ...LANE, surface: 'cobble', mix: [['old', 7]], floors: [4, 6], shops: 0.85, trees: [],
    pts: [[-2788, -714, 'Kr3'], [-2818, -760, 'Ga4'], [-2845, -802], [-2850, -850, 'Ga1']] },
  { id: 'bankalar', name: 'Bankalar Caddesi', region: 'karakoy', ...SIDE, mix: [['commercial', 7], ['old', 2]], floors: [5, 7], shops: 0.8, trees: [],
    pts: [[-2746, -776, 'Kr2'], [-2818, -760, 'Ga4'], [-2888, -752, 'Ga5'], [-2946, -762], [-2984, -792, 'Ga6'], [-2984, -850], [-2932, -896, 'Ga3']] },
  { id: 'kulesokak', name: 'Galata Kulesi Sokak', region: 'galata', ...LANE, surface: 'cobble', mix: [['old', 7]], floors: [4, 6], shops: 0.95, trees: [],
    pts: [[-2904, -682, 'Kr4'], [-2888, -752, 'Ga5'], [-2894, -800], [-2908, -842, 'Ga2']] },
  { id: 'okcumusa', name: 'Okçu Musa Caddesi', region: 'karakoy', ...SIDE, mix: [['old', 5], ['workshop', 2], ['commercial', 2]], floors: [4, 6], shops: 0.7, trees: [],
    pts: [[-2970, -672, 'Kr5'], [-3000, -722], [-3010, -768], [-2984, -792, 'Ga6']] },
];

export const EUROPE_SIGNALS: readonly string[] = ['Or1', 'Or4', 'Or11', 'Be1', 'Be3', 'Be5', 'Do1', 'Do2', 'Do3', 'Kr1', 'Kr3', 'Kr4'];

/** Shore of Europe from the north-east down the Bosphorus and into the Golden Horn; closed inland. */
export const EUROPE_COAST: readonly V2[] = [
  [-2060, -2300], [-2092, -2130], [-2114, -2050], [-2152, -1974], [-2184, -1902], [-2212, -1814], [-2246, -1716],
  // Ortaköy quay with the mosque
  [-2238, -1690], [-2230, -1664], [-2232, -1630], [-2262, -1602], [-2310, -1558], [-2350, -1500], [-2404, -1420],
  // Beşiktaş pier square, palace quay, Kabataş
  [-2422, -1388], [-2442, -1332], [-2476, -1262], [-2506, -1196], [-2536, -1130], [-2566, -1066], [-2590, -1010], [-2606, -962],
  // Port quay, Karaköy, Golden Horn
  [-2622, -900], [-2632, -826], [-2640, -764], [-2672, -716], [-2726, -676], [-2784, -654], [-2850, -642], [-2920, -634], [-2990, -622], [-3060, -608], [-3500, -540], [-3500, -2300],
];
/** Quay of the Maiden's Tower. */
export const ISLET: readonly V2[] = [[-2068, -958], [-2068, -972], [-2078, -982], [-2094, -982], [-2104, -972], [-2104, -958], [-2094, -948], [-2078, -948]];

const circle = (x: number, z: number, r: number): readonly [number, number, number] => [x, z, r];
export const EUROPE_AREAS: readonly Area[] = [
  { id: 'kizkulesi', mat: 'marble', poly: ISLET, keepOut: true },
  // ---- Ortaköy
  { id: 'or-cami', mat: 'marble', poly: [[-2234, -1634], [-2262, -1628], [-2266, -1660], [-2234, -1666]], keepOut: true },
  { id: 'or-meydan', mat: 'promenade', poly: [[-2290, -1674], [-2222, -1684], [-2222, -1626], [-2262, -1594], [-2306, -1556], [-2338, -1580], [-2306, -1636]], keepOut: true },
  { id: 'or-kopru-alti', mat: 'grass', path: [[-2433, -1761], [-2240, -1704.7]], width: 36, keepOut: true },
  { id: 'or-prom', mat: 'promenade', path: [[-2324, -1548], [-2358, -1500], [-2408, -1426]], width: 14 },
  // ---- Yıldız park and Çırağan palace
  { id: 'yildiz-havuz', mat: 'marble', circle: circle(-2492, -1500, 11) },
  { id: 'yildiz-yol', mat: 'paving', path: [[-2446, -1462], [-2470, -1482], [-2492, -1500], [-2520, -1528], [-2508, -1560]], width: 3.4 },
  { id: 'yildiz-yol2', mat: 'paving', path: [[-2492, -1500], [-2460, -1530], [-2436, -1540]], width: 3 },
  { id: 'yildiz-park', mat: 'grass', poly: [[-2428, -1540], [-2404, -1528], [-2450, -1458], [-2494, -1390], [-2514, -1400], [-2526, -1452], [-2540, -1512], [-2538, -1572], [-2494, -1584], [-2474, -1560]], keepOut: true },
  { id: 'ciragan-bahce', mat: 'promenade', poly: [[-2364, -1522], [-2388, -1510], [-2436, -1436], [-2440, -1400], [-2408, -1412], [-2354, -1492]], keepOut: true },
  // ---- Beşiktaş
  { id: 'be-iskele', mat: 'promenade', poly: [[-2482, -1364], [-2414, -1392], [-2438, -1326], [-2470, -1264], [-2516, -1290]], keepOut: true },
  { id: 'be-kartal', mat: 'promenade', poly: [[-2607, -1311], [-2645, -1333], [-2654, -1315], [-2616, -1293]], keepOut: true },
  { id: 'be-park', mat: 'grass', poly: [[-2634, -1405], [-2660, -1362], [-2698, -1385], [-2676, -1412], [-2652, -1420]], keepOut: true },
  // ---- Dolmabahçe
  { id: 'do-saray', mat: 'marble', poly: [[-2564, -1202], [-2528, -1184], [-2570, -1088], [-2606, -1106]], keepOut: true },
  { id: 'do-saat', mat: 'promenade', poly: [[-2564, -1064], [-2612, -1086], [-2628, -1048], [-2580, -1026]], keepOut: true },
  { id: 'do-bahce', mat: 'grass', poly: [[-2528, -1282], [-2474, -1258], [-2534, -1126], [-2570, -1050], [-2632, -1070], [-2590, -1170]], keepOut: true },
  { id: 'do-stad-yol', mat: 'asphalt2', poly: [[-2599.5, -1170], [-2604.5, -1158.5], [-2636.5, -1172], [-2631.5, -1183.5]], keepOut: true },
  { id: 'do-stad', mat: 'concrete', poly: [[-2626, -1200], [-2700, -1230], [-2736, -1108], [-2654, -1086]], keepOut: true },
  { id: 'kb-otobus', mat: 'asphalt2', poly: [[-2632, -1010], [-2648, -976], [-2632, -968], [-2616, -1005]], keepOut: true },
  { id: 'kb-iskele', mat: 'promenade', poly: [[-2640, -1046], [-2578, -1030], [-2604, -956], [-2664, -968]], keepOut: true },
  // ---- Karaköy
  { id: 'kr-cinar', mat: 'promenade', poly: [[-2672, -946], [-2600, -960], [-2618, -896], [-2690, -884]], keepOut: true },
  { id: 'kr-liman', mat: 'promenade', path: [[-2626, -890], [-2643, -826], [-2651, -768], [-2680, -726], [-2730, -687], [-2786, -665]], width: 22, keepOut: true },
  { id: 'kr-meydan', mat: 'promenade', poly: [[-2738, -750], [-2776, -700], [-2792, -654], [-2728, -674], [-2700, -716]], keepOut: true },
  { id: 'kr-halic', mat: 'promenade', path: [[-2786, -663], [-2850, -652], [-2922, -644], [-2990, -632], [-3060, -618]], width: 20 },
  // ---- Galata
  { id: 'ga-kule', mat: 'cobble', circle: circle(-2870, -803, 17), keepOut: true },
];

export const EUROPE_DRIVES: readonly Drive[] = [
  { a: [-2602, -1167], b: [-2580, -1157], hw: 4 }, { a: [-2658, -1016], b: [-2630, -1004], hw: 5 }, { a: [-2604, -1165], b: [-2632, -1177], hw: 5 },
];
export const EUROPE_BUS: readonly BusStop[] = [
  { name: 'Köprü Çıkışı', a: 'Or1', b: 'Or7', t: 0.5, side: 1 }, { name: 'Ortaköy', a: 'Or3', b: 'Or4', t: 0.35, side: 1 }, { name: 'Dereboyu', a: 'Or9', b: 'Or10', t: 0.5, side: 1 }, { name: 'Çırağan', a: 'X16', b: 'Be1', t: 0.45, side: -1 },
  { name: 'Beşiktaş İskele', a: 'Be1', b: 'Be4', t: 0.5, side: -1 }, { name: 'Barbaros Bulvarı', a: 'Be3', b: 'Or11', t: 0.5, side: 1 }, { name: 'Ihlamurdere', a: 'Be9', b: 'Be10', t: 0.5, side: 1 },
  { name: 'Dolmabahçe', a: 'X17', b: 'Do1', t: 0.4, side: -1 }, { name: 'Kabataş', a: 'Do1', b: 'Do2', t: 0.5, side: -1 }, { name: 'Maçka', a: 'X18', b: 'Do3', t: 0.5, side: 1 },
  { name: 'Fındıklı', a: 'X19', b: 'Kr1', t: 0.4, side: 1 }, { name: 'Karaköy', a: 'Kr2', b: 'Kr3', t: 0.5, side: 1 },
];

export const EUROPE_LANDMARKS: readonly Landmark[] = [
  { id: 'kule-avrupa', kind: 'bridge-tower', name: 'Köprü Avrupa Kulesi', region: 'ortakoy', x: -2252, z: -1708.2, yaw: -1.855, foot: [32, 7], height: 92, on: 'air', note: 'Same portal tower as on the Asian side' },
  { id: 'kopru-kablo', kind: 'bridge-cables', name: 'Köprü Taşıyıcı Halatları', region: 'kopru', x: -2014.5, z: -1639, yaw: -1.855, foot: [30, 872], height: 92, on: 'air', note: 'Two main cables (±14.6 m) from anchor blocks at both landings over the tower tops, sag to 4 m above the deck at mid-span, slightly inclined hangers every 12 m, LED lighting at night; box girder 2.2 m deep' },
  { id: 'ortakoy-cami', kind: 'mosque-small', name: 'Ortaköy Camii', region: 'ortakoy', x: -2250, z: -1647, yaw: 1.2, foot: [20, 24], height: 32, note: 'Single-dome neo-baroque mosque on the quay: tall arched windows in two tiers, two slender minarets, sultan\'s pavilion wing on the land side; own proportions' },
  { id: 'ortakoy-tezgah', kind: 'stalls', name: 'Ortaköy Kumpir Tezgâhları', region: 'ortakoy', x: -2300, z: -1600, yaw: 0.9, foot: [26, 5], height: 3, note: 'Row of eight food stalls with awnings' },
  { id: 'ciragan', kind: 'palace', name: 'Çırağan Sarayı', region: 'besiktas', x: -2398, z: -1468, yaw: 0.98, foot: [62, 20], height: 17, note: 'Long marble palace, three storeys, front to the water, gate to the street' },
  { id: 'besiktas-iskele', kind: 'pier', name: 'Beşiktaş İskelesi', region: 'besiktas', x: -2443, z: -1348, yaw: 1.23, foot: [34, 11], height: 9, note: 'Ferry terminal with pointed arches and tiles, two berths' },
  { id: 'besiktas-anit', kind: 'monument', name: 'Denizciler Anıtı', region: 'besiktas', x: -2486, z: -1322, yaw: 1.2, foot: [9, 6], height: 9, note: 'Sailor group on a stepped base in the square (own design), flag poles' },
  { id: 'carsi-kartal', kind: 'statue', name: 'Çarşı Meydanı Heykeli', region: 'besiktas', x: -2630, z: -1313, yaw: 0.5, foot: [4, 4], height: 6, note: 'Bronze eagle with spread wings on a column (no club emblem)' },
  { id: 'dolmabahce-saray', kind: 'palace-front', name: 'Dolmabahçe Sarayı', region: 'dolmabahce', x: -2567, z: -1146, yaw: 1.159, foot: [94, 24], height: 21, note: 'White palace: taller ceremonial hall in the middle, two long wings with engaged columns; ornate sea gates along the quay, monumental land gate at the street' },
  { id: 'dolmabahce-saat', kind: 'clocktower', name: 'Dolmabahçe Saat Kulesi', region: 'dolmabahce', x: -2598, z: -1056, yaw: 1.159, foot: [8, 8], height: 27, note: 'Four-tier neo-baroque clock tower, clock faces on all sides' },
  { id: 'stadyum', kind: 'stadium', name: 'Boğaz Stadyumu', region: 'dolmabahce', x: -2680, z: -1156, yaw: -0.33, foot: [74, 96], height: 27, note: 'Fictional stadium name: rounded bowl with light ribbed roof ring, glass front to the sea' },
  { id: 'kabatas-iskele', kind: 'pier', name: 'Kabataş İskelesi', region: 'dolmabahce', x: -2602, z: -998, yaw: 1.2, foot: [40, 12], height: 8, note: 'Long low terminal with glass front, three berths' },
  { id: 'kabatas-funikuler', kind: 'funicular', name: 'Kabataş Füniküler', region: 'dolmabahce', x: -2629, z: -1032, yaw: -1.9, foot: [12, 8], height: 5, note: 'Glass entrance pavilion of the funicular' },
  { id: 'liman-terminal', kind: 'port', name: 'Karaköy Limanı', region: 'karakoy', x: -2644, z: -850, yaw: 1.44, foot: [48, 13], height: 11, note: 'Low quay building with wavy roof, ticket hall for cruise ships; ship berth in front' },
  { id: 'karakoy-iskele', kind: 'pier', name: 'Karaköy İskelesi', region: 'karakoy', x: -2752, z: -680, yaw: 0.36, foot: [30, 9], height: 6, note: 'Floating pier building with canopy' },
  { id: 'galata-kulesi', kind: 'galata', name: 'Galata Kulesi', region: 'galata', x: -2870, z: -803, yaw: 0, foot: [17, 17], height: 63, note: 'Cylindrical rubble-stone tower, 8.4 m radius, walls narrowing upwards, two arcaded upper floors with gallery, steep grey cone roof with finial; entrance on the south' },
];

export const EUROPE_VIEWS = [
  { id: 'v-ortakoy', name: 'Ortaköy Rıhtımı', x: -2243, z: -1622, yaw: 2.2 }, { id: 'v-kabatas', name: 'Kabataş Rıhtımı', x: -2614, z: -976, yaw: 1.4 }, { id: 'v-karakoy', name: 'Haliç Ağzı', x: -2790, z: -660, yaw: 0.2 }, { id: 'v-galata', name: 'Galata Kulesi', x: -2872, z: -822, yaw: 0.1 },
] as const;

/** Land side of the playable area, from the Bosphorus in the north to the Golden Horn. */
export const EUROPE_WALL: readonly V2[] = [
  [-2080, -2050], [-2140, -2020], [-2172, -2040], [-2240, -1980], [-2300, -2006], [-2384, -1996], [-2404, -1984], [-2450, -1984], [-2486, -1930], [-2512, -1860], [-2530, -1816], [-2580, -1830], [-2588, -1782], [-2540, -1764],
  [-2566, -1700], [-2604, -1592], [-2606, -1530], [-2642, -1518], [-2658, -1472], [-2706, -1462], [-2750, -1396], [-2782, -1332], [-2774, -1276], [-2750, -1216], [-2784, -1132], [-2880, -1146], [-2888, -1080], [-2806, -1056],
  [-2824, -996], [-2838, -944], [-2862, -912], [-2896, -906], [-2908, -962], [-2966, -962], [-2972, -906], [-3024, -868], [-3044, -790], [-3044, -720], [-3036, -700], [-3036, -560],
];
