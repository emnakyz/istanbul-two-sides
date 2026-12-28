/** The business district on the hill north of Beşiktaş: Şişli, Levent and Maslak along Büyükdere Avenue, the elevated road from the bridge and the start of the TEM motorway. */
import type { Area, BusStop, Landmark, Ramp, RegionDef, RoadDef, V2 } from './types';

export const LEVENT_REGIONS: readonly RegionDef[] = [
  { id: 'sisli', name: 'Şişli', box: [-2960, -2110, -2790, -1770], character: 'Straight street of tall apartment houses between Taksim and the towers, shops on every ground floor', pedDensity: 1.5, trafficDensity: 1.2 },
  { id: 'levent', name: 'Levent', box: [-2900, -2560, -2400, -1780], character: 'Glass towers over plazas and a shopping centre; a quarter of small houses in gardens right behind them', pedDensity: 1.6, trafficDensity: 1.4 },
  { id: 'maslak', name: 'Maslak', box: [-2900, -2960, -2400, -2560], character: 'The highest towers of the city around the junction of Büyükdere Avenue and the TEM motorway', pedDensity: 1.3, trafficDensity: 1.4 },
];

const SPINE = { lanes: 6, laneW: 3.3, median: 3.2, park: 0, walk: 5, speed: 14, rank: 0 } as const;
const BLVD = { lanes: 4, laneW: 3.4, median: 2.4, park: 0, walk: 3.8, speed: 14, rank: 0 } as const;
const MAIN = { lanes: 2, laneW: 3.2, median: 0, park: 2.1, walk: 3.6, speed: 9.5, rank: 1 } as const;
const SIDE = { lanes: 2, laneW: 3.0, median: 0, park: 2.0, walk: 2.5, speed: 8, rank: 2 } as const;
/** Motorway: a pavement narrower than 1.5 m is a hard shoulder, nobody walks there and no zebra is painted (see hasCrossing). */
const TEM = { lanes: 4, laneW: 3.5, median: 1.6, park: 0, walk: 1.2, speed: 18, rank: 0, fronts: 'none', trees: [] } as const;
const PLANE = ['tree_plane', 'tree_plane', 'tree_small'] as const, SMALL = ['tree_small'] as const;
const VILLAS = { mix: [['seaside', 1]], floors: [2, 3], shops: 0, garden: 4.2, trees: ['tree_small', 'tree_small', 'tree_plane'] } as const;

/** Listed after all older roads, so that the edge ids of the other districts stay what they are. */
export const LEVENT_ROADS: readonly RoadDef[] = [
  { id: 'halaskargazi', name: 'Halaskargazi Caddesi', region: 'sisli', ...MAIN, mix: [['renovated', 4], ['modern', 2], ['old', 2]], floors: [6, 8], shops: 0.85, trees: PLANE,
    pts: [[-2900, -1790, 'XG'], [-2903, -1840], [-2904, -1900], [-2896, -1960, 'Ss1'], [-2876, -2020], [-2846, -2076], [-2806, -2128], [-2756, -2160, 'Zs2'], [-2700, -2174, 'Zs']] },
  { id: 'zincirlikuyu', name: 'Büyükdere Caddesi', region: 'levent', ...BLVD, fronts: 'none', trees: PLANE, pts: [[-2700, -2174, 'Zs'], [-2640, -2176, 'Zk'], [-2586, -2168, 'Zb']] },
  { id: 'barbaros-ust', name: 'Barbaros Bulvarı', region: 'levent', ...BLVD, fronts: 'none', trees: PLANE,
    pts: [[-2426, -2010, 'XL'], [-2419, -2050], [-2424, -2092], [-2448, -2128], [-2490, -2148, 'Bb1'], [-2540, -2160], [-2586, -2168, 'Zb']] },
  { id: 'buyukdere', name: 'Büyükdere Caddesi', region: 'levent', ...SPINE, fronts: 'none', trees: PLANE,
    pts: [[-2650, -2110, 'Zg'], [-2640, -2176, 'Zk'], [-2644, -2236], [-2654, -2296, 'L1'], [-2664, -2366], [-2672, -2440, 'L2'], [-2678, -2500], [-2682, -2560, 'L3'], [-2684, -2622], [-2684, -2686, 'Ms'], [-2686, -2750], [-2690, -2812], [-2696, -2872, 'Mk'], [-2701, -2920, 'XB']] },
  // ------------------------------------------------------------------ From the bridge: motorway on stilts to Maslak, exit to Zincirlikuyu
  { id: 'kopru-levent', name: 'Köprü Bağlantı Yolu', region: 'levent', lanes: 6, laneW: 3.4, median: 1.6, park: 0, walk: 1.2, speed: 16, rank: 0, fronts: 'none', trees: [],
    pts: [[-2592, -1807.3, 'XE'], [-2640, -1822], [-2680, -1848], [-2706, -1888], [-2718, -1936, 'K0']] },
  { id: 'levent-cikisi', name: 'Köprü Bağlantı Yolu', region: 'levent', lanes: 4, laneW: 3.3, median: 0, park: 0, walk: 2.4, speed: 12, rank: 1, fronts: 'none', trees: SMALL, pts: [[-2718, -1936, 'K0'], [-2700, -1990], [-2672, -2050], [-2650, -2110, 'Zg']] },
  { id: 'tem-guney', name: 'TEM Bağlantı Yolu', region: 'levent', ...TEM, pts: [[-2718, -1936, 'K0'], [-2738, -1978, 'V0']] },
  { id: 'levent-viyaduk', name: 'Levent Viyadüğü', region: 'levent', ...TEM, deck: [41.42, 45.9, 50.8, 54.6, 56.6, 57.6, 58.2, 58.2, 56.4, 53.4],
    pts: [[-2738, -1978, 'V0'], [-2768, -2046], [-2796, -2118], [-2814, -2190], [-2824, -2270], [-2830, -2350], [-2832, -2430], [-2830, -2510], [-2826, -2580], [-2818, -2640, 'V1']] },
  { id: 'tem-orta', name: 'TEM Bağlantı Yolu', region: 'maslak', ...TEM, pts: [[-2818, -2640, 'V1'], [-2808, -2690, 'M1'], [-2800, -2736, 'V2']] },
  { id: 'maslak-viyaduk', name: 'Maslak Viyadüğü', region: 'maslak', ...TEM, speed: 16.5, deck: [54.55, 57.2, 60.5, 62.6, 61.3, 58.2, 55.87],
    pts: [[-2800, -2736, 'V2'], [-2782, -2780], [-2740, -2806], [-2690, -2812], [-2640, -2808], [-2596, -2802], [-2560, -2800, 'V3']] },
  // Goes on to the second bridge over the Bosphorus one day
  { id: 'tem', name: 'TEM Otoyolu', region: 'maslak', ...TEM, pts: [[-2560, -2800, 'V3'], [-2516, -2798, 'M2'], [-2430, -2795, 'XTEM']] },
  // ------------------------------------------------------------------ Side streets
  { id: 'levent-caddesi', name: 'Levent Caddesi', region: 'levent', ...MAIN, fronts: 'right', mix: [['renovated', 3], ['old', 2]], floors: [3, 4], shops: 0.9, trees: PLANE,
    pts: [[-2490, -2148, 'Bb1'], [-2458, -2186], [-2452, -2230], [-2466, -2276, 'Le2'], [-2510, -2300], [-2560, -2306, 'Le1'], [-2606, -2302], [-2654, -2296, 'L1']] },
  { id: 'sulun', name: 'Sülün Sokak', region: 'levent', ...SIDE, ...VILLAS, pts: [[-2560, -2306, 'Le1'], [-2562, -2372], [-2560, -2436, 'Le4']] },
  { id: 'menekse', name: 'Menekşe Sokak', region: 'levent', ...SIDE, ...VILLAS, pts: [[-2466, -2276, 'Le2'], [-2452, -2346], [-2462, -2416], [-2506, -2434], [-2560, -2436, 'Le4']] },
  { id: 'gonca', name: 'Gonca Sokak', region: 'levent', ...SIDE, fronts: 'none', trees: SMALL, pts: [[-2560, -2436, 'Le4'], [-2616, -2440], [-2672, -2440, 'L2']] },
  { id: 'talatpasa', name: 'Talatpaşa Caddesi', region: 'levent', ...SIDE, fronts: 'left', mix: [['modern', 4], ['commercial', 2]], floors: [5, 7], shops: 0.75, trees: SMALL,
    pts: [[-2756, -2160, 'Zs2'], [-2750, -2230], [-2752, -2304, 'Lw1'], [-2758, -2370], [-2760, -2440, 'Lw2'], [-2758, -2505], [-2752, -2566, 'Lw3']] },
  { id: 'yesilpinar', name: 'Yeşilpınar Sokak', region: 'levent', ...SIDE, fronts: 'none', trees: SMALL, pts: [[-2654, -2296, 'L1'], [-2700, -2300], [-2752, -2304, 'Lw1']] },
  { id: 'akcaagac', name: 'Akçaağaç Sokak', region: 'levent', ...SIDE, fronts: 'none', trees: SMALL, pts: [[-2672, -2440, 'L2'], [-2716, -2442], [-2760, -2440, 'Lw2']] },
  { id: 'eskibuyukdere', name: 'Eski Büyükdere Caddesi', region: 'maslak', ...SIDE, fronts: 'none', trees: SMALL, pts: [[-2752, -2566, 'Lw3'], [-2716, -2563], [-2682, -2560, 'L3']] },
  { id: 'ahievran', name: 'Ahi Evran Caddesi', region: 'maslak', ...MAIN, fronts: 'right', mix: [['modern', 4], ['commercial', 2]], floors: [6, 8], shops: 0.6, trees: PLANE,
    pts: [[-2560, -2436, 'Le4'], [-2566, -2500], [-2572, -2569, 'Le6'], [-2576, -2636], [-2580, -2700, 'Me'], [-2546, -2742], [-2516, -2798, 'M2']] },
  { id: 'meydan-sokak', name: 'Maslak Meydan Sokak', region: 'maslak', ...SIDE, fronts: 'none', trees: SMALL, pts: [[-2682, -2560, 'L3'], [-2628, -2565], [-2572, -2569, 'Le6']] },
  { id: 'maslak-bati', name: 'TEM Bağlantı Yolu', region: 'maslak', lanes: 4, laneW: 3.3, median: 0, park: 0, walk: 2.4, speed: 11, rank: 1, fronts: 'none', trees: SMALL, pts: [[-2808, -2690, 'M1'], [-2746, -2688], [-2684, -2686, 'Ms']] },
  { id: 'maslak-dogu', name: 'Bilim Sokak', region: 'maslak', ...MAIN, fronts: 'none', trees: SMALL, pts: [[-2684, -2686, 'Ms'], [-2630, -2691], [-2580, -2700, 'Me']] },
  { id: 'kuzey', name: 'Dereboyu Yolu', region: 'maslak', ...MAIN, fronts: 'none', trees: PLANE, pts: [[-2696, -2872, 'Mk'], [-2640, -2882], [-2580, -2876], [-2532, -2848], [-2516, -2798, 'M2']] },
];
export const LEVENT_SIGNALS: readonly string[] = ['Zk', 'L1', 'L2', 'L3', 'Ms'];

/** Heights the ground is drawn to, as in TAKSIM_LEVELS; `pull` lets a road win over the wide shapes around it. */
export const LEVENT_LEVELS: readonly { line: readonly (readonly [number, number, number])[]; r: number; fall: number; pull?: number }[] = [
  { line: [[-2650, -2200, 47.4], [-2672, -2440, 51], [-2684, -2686, 54], [-2702, -2940, 57]], r: 90, fall: 70 },
  { line: [[-2800, -2210, 47.6], [-2812, -2400, 50.4], [-2806, -2640, 53.2], [-2790, -2920, 57]], r: 50, fall: 70 },
  { line: [[-2520, -2250, 46], [-2520, -2430, 49.5], [-2540, -2560, 52], [-2540, -2720, 54.4], [-2560, -2890, 56]], r: 58, fall: 90 },
  { line: [[-3160, -2090, 38], [-2980, -2090, 41]], r: 60, fall: 70 }, { line: [[-3160, -2190, 41], [-2930, -2190, 45]], r: 50, fall: 60 },
  { line: [[-2900, -1790, 45.4], [-2903, -1840, 45.6], [-2904, -1900, 45.6], [-2896, -1960, 45], [-2876, -2020, 44], [-2846, -2076, 43.2], [-2806, -2128, 43], [-2756, -2160, 44.4], [-2700, -2174, 46.2], [-2640, -2176, 47]], r: 16, fall: 34, pull: 12 },
  { line: [[-2426, -2010, 24.9], [-2419, -2050, 26.4], [-2424, -2092, 29.4], [-2448, -2128, 32.7], [-2490, -2148, 36.2], [-2540, -2160, 40], [-2586, -2168, 43.6], [-2640, -2176, 47]], r: 15, fall: 34, pull: 12 },
  { line: [[-2490, -2148, 36.2], [-2458, -2186, 38.4], [-2452, -2230, 41.6], [-2466, -2276, 45], [-2510, -2300, 46.8], [-2560, -2306, 48], [-2654, -2296, 49]], r: 12, fall: 28, pull: 12 },
  { line: [[-2592, -1807, 25.6], [-2640, -1822, 28.4], [-2680, -1848, 31.8], [-2706, -1888, 35.4], [-2718, -1936, 39.2], [-2738, -1978, 41.9]], r: 17, fall: 40, pull: 12 }, { line: [[-2748, -2000, 41.7], [-2772, -2050, 41.8], [-2794, -2106, 42.4]], r: 24, fall: 40, pull: 4 }, { line: [[-2712, -2050, 43], [-2716, -2130, 44.6]], r: 44, fall: 50 },
  { line: [[-2718, -1936, 39.2], [-2700, -1990, 42], [-2672, -2050, 44.8], [-2650, -2110, 46.4], [-2640, -2176, 47]], r: 15, fall: 40, pull: 12 },
  { line: [[-2818, -2640, 53.4], [-2808, -2690, 54], [-2800, -2736, 54.6]], r: 14, fall: 30, pull: 12 }, { line: [[-2560, -2800, 56], [-2516, -2798, 55.4], [-2430, -2795, 52.5]], r: 14, fall: 34, pull: 12 },
];

const E = Math.PI / 2, W = -Math.PI / 2;
/** Entrances of the underground car parks. The ground is left out there (areas of 'void'), business.ts builds the slope. */
export const RAMPS: readonly Ramp[] = [{ x: -2463.5, z: -2234, yaw: W, len: 15, w: 6.4, depth: 2.2 }, { x: -2749.5, z: -2376, yaw: E, len: 15, w: 6.4, depth: 2.2 }, { x: -2577.5, z: -2530, yaw: W, len: 15, w: 6.4, depth: 2.2 }];
const pit = ({ x, z, yaw, len, w }: Ramp): V2[] => { const s = Math.sin(yaw), c = Math.cos(yaw); return [[-w / 2, 0], [w / 2, 0], [w / 2, len], [-w / 2, len]].map(([a, b]) => [x + a! * c + b! * s, z - a! * s + b! * c]); };
/** Long water basins: middle, yaw, half length along local x, half width. */
export const WATER: readonly (readonly [x: number, z: number, yaw: number, hx: number, hz: number])[] = [[-2622, -2374, 0, 11, 2.2], [-2628, -2628, 0, 10, 2], [-2682, -2210, E, 9, 3]];
/** Lawns cut into the stone of the plazas: middle and half sizes. */
const LAWNS: readonly (readonly [x: number, z: number, hx: number, hz: number])[] = [[-2614, -2229, 4, 9], [-2558, -2186, 20, 3.4], [-2496, -2262, 5, 13], [-2496, -2206, 5, 13], [-2718, -2188, 17, 3.4], [-2728, -2262, 6, 17], [-2742, -2344, 3.6, 15], [-2716, -2542, 17, 7], [-2714, -2462, 15, 5.5], [-2588, -2492, 6, 17], [-2726, -2667, 17, 7], [-2720, -2584, 16, 8], [-2594, -2622, 5.5, 20], [-2726, -2777, 14, 6], [-2602, -2746, 5.5, 18], [-2598, -2846, 8, 10], [-2776, -2860, 7, 16]];

const deckOf = (id: string): V2[] => LEVENT_ROADS.find((r) => r.id === id)!.pts.map((p) => [p[0], p[1]]);
export const LEVENT_AREAS: readonly Area[] = [
  ...RAMPS.map((r, i): Area => ({ id: `otopark-${i}`, mat: 'void', poly: pit(r), keepOut: true })),
  { id: 'lv-kopru-alti', mat: 'paving', path: deckOf('levent-viyaduk'), width: 21, keepOut: true },
  { id: 'ms-kopru-alti', mat: 'paving', path: deckOf('maslak-viyaduk'), width: 21, keepOut: true },
  { id: 'lv-bahceler', mat: 'grass', path: [[-2560, -2318], [-2562, -2372], [-2560, -2436], [-2506, -2434], [-2462, -2416], [-2452, -2346], [-2464, -2286]], width: 58 },
  ...LAWNS.map(([x, z, a, b], i): Area => ({ id: `cim-${i}`, mat: 'grass', poly: [[x - a, z - b], [x + a, z - b], [x + a, z + b], [x - a, z + b]] })),
  // ---- Blocks between the streets, drawn to the middle of the roads: road and pavement win
  { id: 'lv-avm', mat: 'granite', poly: [[-2640, -2176], [-2654, -2296], [-2606, -2302], [-2560, -2306], [-2510, -2300], [-2484, -2286], [-2484, -2152], [-2540, -2160], [-2586, -2168]], keepOut: true },
  { id: 'lv-avm-yan', mat: 'grass', poly: [[-2484, -2286], [-2466, -2276], [-2452, -2230], [-2458, -2186], [-2484, -2152]], keepOut: true },
  { id: 'lv-meydan', mat: 'granite', poly: [[-2640, -2176], [-2700, -2174], [-2756, -2160], [-2750, -2230], [-2752, -2304], [-2700, -2300], [-2654, -2296], [-2644, -2236]], keepOut: true },
  { id: 'lv-bati', mat: 'granite', poly: [[-2654, -2296], [-2700, -2300], [-2752, -2304], [-2758, -2370], [-2760, -2440], [-2716, -2442], [-2672, -2440], [-2664, -2366]], keepOut: true },
  { id: 'lv-dogu', mat: 'granite', poly: [[-2654, -2296], [-2664, -2366], [-2672, -2440], [-2616, -2440], [-2588, -2438], [-2588, -2304], [-2606, -2302]], keepOut: true },
  { id: 'lv-kuzeybati', mat: 'granite', poly: [[-2672, -2440], [-2716, -2442], [-2760, -2440], [-2758, -2505], [-2752, -2566], [-2716, -2563], [-2682, -2560], [-2678, -2500]], keepOut: true },
  { id: 'lv-kuzeydogu', mat: 'granite', poly: [[-2672, -2440], [-2678, -2500], [-2682, -2560], [-2628, -2565], [-2572, -2569], [-2566, -2500], [-2560, -2436], [-2616, -2440]], keepOut: true },
  { id: 'ms-guneybati', mat: 'granite', poly: [[-2682, -2560], [-2716, -2563], [-2752, -2566], [-2752, -2688], [-2684, -2686], [-2684, -2622]], keepOut: true },
  { id: 'ms-bahce', mat: 'grass', poly: [[-2752, -2566], [-2806, -2566], [-2808, -2690], [-2752, -2688]], keepOut: true },
  { id: 'ms-guneydogu', mat: 'granite', poly: [[-2682, -2560], [-2684, -2622], [-2684, -2686], [-2630, -2691], [-2580, -2700], [-2576, -2636], [-2572, -2569], [-2628, -2565]], keepOut: true },
  { id: 'ms-kuzeybati', mat: 'granite', poly: [[-2684, -2686], [-2746, -2688], [-2764, -2689], [-2764, -2792], [-2690, -2812], [-2686, -2750]], keepOut: true },
  { id: 'ms-sev', mat: 'grass', poly: [[-2764, -2689], [-2808, -2690], [-2800, -2736], [-2764, -2792]], keepOut: true },
  { id: 'ms-kuzeydogu', mat: 'granite', poly: [[-2684, -2686], [-2686, -2750], [-2690, -2812], [-2640, -2808], [-2592, -2802], [-2592, -2698], [-2630, -2691]], keepOut: true },
  { id: 'ms-park', mat: 'grass', poly: [[-2592, -2698], [-2592, -2802], [-2516, -2798], [-2546, -2742], [-2580, -2700]], keepOut: true },
  { id: 'ms-uc-bati', mat: 'granite', poly: [[-2690, -2812], [-2696, -2872], [-2701, -2920], [-2790, -2920], [-2790, -2800], [-2740, -2806]], keepOut: true },
  { id: 'ms-uc-dogu', mat: 'granite', poly: [[-2690, -2812], [-2696, -2872], [-2640, -2882], [-2580, -2876], [-2580, -2801], [-2640, -2808]], keepOut: true },
  { id: 'ms-uc-park', mat: 'grass', poly: [[-2580, -2801], [-2580, -2876], [-2532, -2848], [-2516, -2798]], keepOut: true },
  { id: 'lv-yol-ici', mat: 'grass', poly: [[-2718, -1936], [-2738, -1978], [-2768, -2046], [-2796, -2118], [-2756, -2160], [-2700, -2174], [-2640, -2176], [-2650, -2110], [-2672, -2050], [-2700, -1990]], keepOut: true },
];

export const LEVENT_BUS: readonly BusStop[] = [
  { name: 'Osmanbey', a: 'XG', b: 'Ss1', t: 0.55, side: 1 }, { name: 'Şişli', a: 'Ss1', b: 'Zs2', t: 0.3, side: -1 }, { name: 'Zincirlikuyu', a: 'Bb1', b: 'Zb', t: 0.6, side: 1 }, { name: 'Levent', a: 'Zk', b: 'L1', t: 0.55, side: 1 }, { name: 'Levent', a: 'L1', b: 'L2', t: 0.4, side: -1 },
  { name: 'Levent Çarşı', a: 'Le1', b: 'L1', t: 0.45, side: 1 }, { name: '4. Levent', a: 'L2', b: 'L3', t: 0.5, side: 1 }, { name: 'Maslak', a: 'L3', b: 'Ms', t: 0.45, side: 1 }, { name: 'Maslak', a: 'L3', b: 'Ms', t: 0.55, side: -1 }, { name: 'Maslak Kuzey', a: 'Mk', b: 'M2', t: 0.35, side: 1 },
];

/** Towers carry the names of winds; none of them copies a building that exists. Their shapes are in landmarks2/skyline.ts under the same id. */
export const LEVENT_LANDMARKS: readonly Landmark[] = [
  { id: 'avm-erguvan', kind: 'galleria', name: 'Erguvan AVM', region: 'levent', x: -2553, z: -2238, yaw: W, foot: [84, 90], height: 26, note: 'Shopping centre with a glass entrance hall, screens and a roof garden' },
  { id: 'kule-lodos', kind: 'skyscraper', name: 'Lodos Kulesi', region: 'levent', x: -2692, z: -2262, yaw: E, foot: [44, 38], height: 172, note: 'Oval tower wrapped in horizontal sun blades' },
  { id: 'kule-karayel', kind: 'skyscraper', name: 'Karayel Plaza', region: 'levent', x: -2718, z: -2208, yaw: 0, foot: [42, 24], height: 118, note: 'Two thin slabs with a dark slot between them, slanting roofs' },
  { id: 'kule-poyraz', kind: 'skyscraper', name: 'Poyraz Kulesi', region: 'levent', x: -2712, z: -2346, yaw: E, foot: [42, 42], height: 214, note: 'Square tower that turns by a quarter on its way up' },
  { id: 'kule-kesisleme', kind: 'skyscraper', name: 'Keşişleme Plaza', region: 'levent', x: -2718, z: -2406, yaw: E, foot: [40, 40], height: 146, note: 'Rounded triangle behind a net of diagonal steel' },
  { id: 'kule-yildiz', kind: 'skyscraper', name: 'Yıldız Kulesi', region: 'levent', x: -2617, z: -2344, yaw: W, foot: [44, 40], height: 188, note: 'Stone piers, four setbacks, lantern crown' },
  { id: 'kule-tan', kind: 'skyscraper', name: 'Tan Plaza', region: 'levent', x: -2622, z: -2404, yaw: W, foot: [44, 32], height: 96, note: 'Copper coloured fins of changing depth' },
  { id: 'kule-samyeli', kind: 'skyscraper', name: 'Samyeli Plaza', region: 'levent', x: -2718, z: -2500, yaw: E, foot: [48, 40], height: 124, note: 'Five glass boxes, each pushed out over the one below' },
  { id: 'kule-imbat', kind: 'skyscraper', name: 'İmbat Kuleleri', region: 'levent', x: -2620, z: -2502, yaw: W, foot: [76, 36], height: 150, note: 'Twin towers with cut corners joined by a bridge' },
  { id: 'kule-gunbatisi', kind: 'skyscraper', name: 'Günbatısı Kulesi', region: 'maslak', x: -2728, z: -2626, yaw: E, foot: [46, 46], height: 238, note: 'Highest of the city: tapering shaft that splits into two blades' },
  { id: 'kule-gundogusu', kind: 'skyscraper', name: 'Gündoğusu Plaza', region: 'maslak', x: -2632, z: -2600, yaw: W, foot: [42, 40], height: 138, note: 'Three round lobes around a core' },
  { id: 'kule-meltem', kind: 'skyscraper', name: 'Meltem Rezidans', region: 'maslak', x: -2624, z: -2655, yaw: W, foot: [40, 34], height: 122, note: 'Homes behind balconies that run around the house like waves' },
  { id: 'kule-alize', kind: 'skyscraper', name: 'Alize Plaza', region: 'maslak', x: -2728, z: -2736, yaw: E, foot: [40, 36], height: 104, note: 'Deep white grid of stone frames' },
  { id: 'kule-bora', kind: 'skyscraper', name: 'Bora Kulesi', region: 'maslak', x: -2636, z: -2748, yaw: W, foot: [44, 40], height: 178, note: 'Hexagon with giant braces outside the glass' },
  { id: 'kule-kuzey', kind: 'skyscraper', name: 'Kuzey Yelkeni', region: 'maslak', x: -2634, z: -2846, yaw: Math.PI, foot: [44, 28], height: 164, note: 'Curved sail with a sharp edge towards the city' },
  { id: 'kule-ayaz', kind: 'skyscraper', name: 'Ayaz Plaza', region: 'maslak', x: -2742, z: -2860, yaw: E, foot: [44, 38], height: 132, note: 'Dark cylinder in front of a light slab' },
  { id: 'levent-tezgah', kind: 'stalls', name: 'Levent Meydan Tezgâhları', region: 'levent', x: -2609, z: -2266, yaw: W, foot: [26, 5], height: 3, note: 'Row of food stalls for the lunch break of the offices' },
  { id: 'levent-metro', kind: 'metro', name: 'Levent Metro', region: 'levent', x: -2611, z: -2200, yaw: W, foot: [4.4, 9], height: 5, note: 'Glass roof over the stairs of the metro' },
  { id: 'levent-metro-2', kind: 'metro', name: 'Levent Metro', region: 'levent', x: -2690, z: -2376, yaw: E, foot: [4.4, 9], height: 5, note: 'Second entrance' },
  { id: 'maslak-metro', kind: 'metro', name: 'Maslak Metro', region: 'maslak', x: -2654, z: -2672, yaw: W, foot: [4.4, 9], height: 5, note: 'Entrance beside the towers of Maslak' },
];

export const LEVENT_VIEWS = [
  { id: 'v-levent', name: 'Levent Meydanı', x: -2668, z: -2214, yaw: 2.6 }, { id: 'v-maslak', name: 'Maslak', x: -2702, z: -2586, yaw: Math.PI }, { id: 'v-sisli', name: 'Halaskargazi Caddesi', x: -2895, z: -1900, yaw: 3 },
] as const;

/** Land side of the new district, in three pieces: outside, between Şişli and the motorway, between the motorway and Barbaros Boulevard. Their ends lie on the walls of Europe and Taksim. */
export const LEVENT_WALL: readonly V2[] = [
  [-2404, -1984], [-2394, -2040], [-2396, -2096], [-2420, -2146], [-2426, -2190], [-2418, -2240], [-2414, -2350], [-2424, -2436], [-2490, -2468], [-2530, -2474], [-2532, -2570], [-2538, -2690], [-2508, -2730], [-2486, -2776], [-2470, -2780], [-2470, -2814], [-2486, -2820], [-2500, -2870], [-2560, -2906], [-2640, -2912],
  [-2680, -2908], [-2722, -2908], [-2796, -2904], [-2806, -2820], [-2834, -2780], [-2846, -2690], [-2858, -2640], [-2864, -2540], [-2866, -2400], [-2856, -2260], [-2840, -2170], [-2874, -2110], [-2910, -2044], [-2932, -1970], [-2938, -1900], [-2934, -1800], [-2926, -1752],
];
export const LEVENT_BLOCK_WEST: readonly V2[] = [[-2872, -1752], [-2870, -1830], [-2870, -1900], [-2862, -1954], [-2840, -2010], [-2812, -2058], [-2796, -2066], [-2782, -2044], [-2752, -1976], [-2736, -1934], [-2722, -1882], [-2692, -1834], [-2648, -1806], [-2588, -1782]];
export const LEVENT_BLOCK_EAST: readonly V2[] = [[-2580, -1830], [-2632, -1842], [-2666, -1864], [-2688, -1896], [-2694, -1940], [-2678, -1990], [-2652, -2044], [-2630, -2100], [-2614, -2150], [-2590, -2150], [-2544, -2142], [-2496, -2128], [-2466, -2112], [-2444, -2084], [-2438, -2050], [-2450, -1984]];
