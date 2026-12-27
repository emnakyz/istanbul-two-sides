/** Beyoğlu on the hill above Galata: Tünel, İstiklal Avenue and Taksim Square, with the car roads that climb to the square. */
import type { Area, BusStop, Landmark, RegionDef, RoadDef, V2 } from './types';

export const TAKSIM_REGIONS: readonly RegionDef[] = [
  { id: 'istiklal', name: 'İstiklal Caddesi', box: [-3072, -1500, -2904, -1000], character: 'Pedestrian avenue with the rails of the old tram, stone fronts of the 19th century, shops on every ground floor, narrow side lanes', pedDensity: 2.2, trafficDensity: 0.5 },
  { id: 'taksim', name: 'Taksim', box: [-3072, -1800, -2780, -1480], character: 'Wide stone square around the Republic Monument, opera house, new mosque, raised park with plane trees', pedDensity: 2.2, trafficDensity: 1.1 },
];

const MAIN = { lanes: 2, laneW: 3.2, median: 0, park: 2.1, walk: 3.6, speed: 9.5, rank: 1 } as const;
const SIDE = { lanes: 2, laneW: 3.0, median: 0, park: 2.0, walk: 2.5, speed: 8, rank: 2 } as const;
/** Pedestrian lane beside the avenue; `walk` is half of its width. */
const ALLEY = { lanes: 0, laneW: 0, median: 0, park: 0, walk: 3.4, speed: 0, rank: 3, region: 'istiklal', mix: [['pera', 5], ['old', 3]], floors: [4, 6], shops: 0.85, trees: [] } as const;
const PLANE = ['tree_plane', 'tree_small', 'tree_small'] as const, SMALL = ['tree_small'] as const;

/** Middle of the avenue from Tünel to the mouth of the square: the tram runs on it. */
const AVENUE: RoadDef['pts'] = [[-3000, -1112, 'Is0'], [-3008, -1148], [-3012, -1182, 'Is1'], [-3009, -1240], [-2996, -1298, 'Is2'], [-2981, -1358], [-2971, -1420, 'Is3'], [-2969, -1466, 'Is4'], [-2976, -1524, 'Is5']];

/** Listed after all older roads, so that the edge ids of the other districts stay what they are. */
export const TAKSIM_ROADS: readonly RoadDef[] = [
  { id: 'inonu-ust', name: 'İnönü Caddesi', region: 'taksim', ...MAIN, mix: [['renovated', 4], ['old', 3]], floors: [4, 6], shops: 0.5, trees: PLANE,
    pts: [[-2900, -1112, 'XT'], [-2913, -1116.5], [-2920.5, -1129], [-2921, -1150], [-2914, -1200], [-2903, -1262], [-2891, -1328], [-2882, -1395], [-2884, -1452, 'Tk4'], [-2890, -1506, 'Tk1']] },
  { id: 'siraselviler', name: 'Sıraselviler Caddesi', region: 'taksim', ...SIDE, mix: [['old', 5], ['renovated', 3], ['commercial', 1]], floors: [4, 5], shops: 0.7, trees: SMALL,
    pts: [[-2938, -970, 'XI'], [-2941, -1005], [-2946, -1040, 'Tn0'], [-2954, -1110], [-2958, -1180, 'Sr1'], [-2952, -1250], [-2941, -1310, 'Sr2'], [-2934, -1370], [-2930, -1425, 'Sr3'], [-2928, -1470], [-2918, -1497], [-2890, -1506, 'Tk1']] },
  { id: 'mete', name: 'Mete Caddesi', region: 'taksim', ...MAIN, fronts: 'none', trees: PLANE, pts: [[-2890, -1506, 'Tk1'], [-2890, -1568], [-2892, -1632, 'Tk3']] },
  { id: 'miralay', name: 'Miralay Şefik Bey Sokak', region: 'taksim', ...SIDE, mix: [['renovated', 4], ['modern', 2]], floors: [5, 7], shops: 0.3, trees: SMALL,
    pts: [[-2892, -1632, 'Tk3'], [-2866, -1640], [-2836, -1630], [-2826, -1590], [-2828, -1530], [-2844, -1482], [-2884, -1452, 'Tk4']] },
  // Goes on to Harbiye, Levent and Maslak one day
  { id: 'harbiye', name: 'Cumhuriyet Caddesi', region: 'taksim', ...MAIN, fronts: 'right', mix: [['modern', 3], ['renovated', 3]], floors: [6, 8], shops: 0.6, trees: PLANE, pts: [[-2892, -1632, 'Tk3'], [-2896, -1700], [-2900, -1790, 'XG']] },
  // ------------------------------------------------------------------ Without cars
  { id: 'istiklal', name: 'İstiklal Caddesi', region: 'istiklal', lanes: 0, laneW: 0, median: 0, park: 0, walk: 7, speed: 0, rank: 1, mix: [['pera', 1]], floors: [4, 7], shops: 1, trees: [], pts: AVENUE },
  { id: 'galipdede', name: 'Galip Dede Caddesi', ...ALLEY, walk: 3.8, pts: [[-2946, -1040, 'Tn0'], [-2966, -1064], [-2986, -1088], [-3000, -1112, 'Is0']] },
  { id: 'asmalimescit', name: 'Asmalı Mescit Sokak', ...ALLEY, pts: [[-3012, -1182, 'Is1'], [-3032, -1179], [-3047, -1182, 'XAs']] },
  { id: 'kumbaraci', name: 'Kumbaracı Yokuşu', ...ALLEY, pts: [[-3012, -1182, 'Is1'], [-2985, -1187], [-2958, -1180, 'Sr1']] },
  { id: 'sahne', name: 'Sahne Sokak', ...ALLEY, pts: [[-2996, -1298, 'Is2'], [-3022, -1306], [-3047, -1303, 'XSa']] },
  { id: 'yenicarsi', name: 'Yeni Çarşı Caddesi', ...ALLEY, walk: 3.8, pts: [[-2996, -1298, 'Is2'], [-2968, -1303], [-2941, -1310, 'Sr2']] },
  { id: 'parmakkapi', name: 'Büyükparmakkapı Sokak', ...ALLEY, pts: [[-2971, -1420, 'Is3'], [-2950, -1424], [-2930, -1425, 'Sr3']] },
  { id: 'zambak', name: 'Zambak Sokak', ...ALLEY, pts: [[-2969, -1466, 'Is4'], [-3008, -1471], [-3046, -1467, 'XZa']] },
  // West side of the square: only there to give it a row of houses with shops
  { id: 'meydan', name: 'Taksim Meydanı', ...ALLEY, region: 'taksim', walk: 5, fronts: 'left', mix: [['commercial', 3], ['pera', 2]], floors: [5, 7], shops: 1, pts: [[-3034, -1590, 'XMa'], [-3034, -1660], [-3034, -1742, 'XMb']] },
];
export const TAKSIM_SIGNALS: readonly string[] = ['Tk1'];

/** Heights the ground is drawn to: a line with [x, z, height], full strength within `r` metres of it, none beyond `r + fall`. */
export const TAKSIM_LEVELS: readonly { line: readonly (readonly [number, number, number])[]; r: number; fall: number }[] = [
  { line: [[-2946, -1040, 22.6], [-2966, -1064, 26], [-2986, -1088, 30], [-3000, -1112, 33.5], [-3012, -1182, 35], [-3009, -1240, 36.5], [-2996, -1298, 38], [-2981, -1358, 39.6], [-2971, -1420, 41.1], [-2969, -1466, 42.2], [-2976, -1524, 43.3]], r: 14, fall: 24 },
  { line: [[-2954, -1110, 26.5], [-2958, -1180, 30.5], [-2952, -1250, 33.2], [-2941, -1310, 35.6], [-2934, -1370, 38], [-2930, -1425, 40.2], [-2928, -1470, 41.9], [-2918, -1497, 43]], r: 12, fall: 22 },
  { line: [[-2921, -1150, 21.6], [-2914, -1200, 25.2], [-2903, -1262, 29.5], [-2891, -1328, 33.8], [-2882, -1395, 38], [-2884, -1452, 41], [-2890, -1506, 43]], r: 13, fall: 24 },
  { line: [[-3034, -1575, 43.5], [-2902, -1575, 43.4]], r: 54, fall: 30 }, // the square
  { line: [[-2858, -1524, 43.2], [-2858, -1626, 43.2]], r: 24, fall: 30 }, // opera house
  { line: [[-2836, -1630, 42.5], [-2826, -1590, 41.8], [-2828, -1530, 41.4], [-2844, -1482, 41.2]], r: 12, fall: 24 },
  { line: [[-3018, -1704, 47.2], [-2922, -1704, 47.2]], r: 34, fall: 36 }, // Gezi park
  { line: [[-2892, -1632, 43.6], [-2896, -1700, 45.6], [-2900, -1790, 46]], r: 12, fall: 22 },
];

const circle = (x: number, z: number, r: number): readonly [number, number, number] => [x, z, r];
/** Middle of the Republic Monument. */
export const MONUMENT: V2 = [-2962, -1568];
export const TAKSIM_AREAS: readonly Area[] = [
  { id: 'tk-anit', mat: 'marble', circle: circle(...MONUMENT, 6.4), keepOut: true },
  { id: 'tk-tarh', mat: 'grass', circle: circle(...MONUMENT, 11.5) },
  { id: 'tk-halka', mat: 'cobble', circle: circle(...MONUMENT, 14.5) },
  { id: 'tk-cami', mat: 'cobble', poly: [[-3058, -1572], [-3010, -1572], [-3010, -1524], [-3058, -1524]], keepOut: true },
  { id: 'tk-meydan', mat: 'granite', poly: [[-3034, -1632], [-3034, -1580], [-3058, -1572], [-3058, -1520], [-2990, -1517], [-2934, -1516], [-2897, -1520], [-2897, -1632]], keepOut: true },
  { id: 'tunel-meydan', mat: 'granite', poly: [[-3024, -1122], [-3018, -1094], [-2996, -1090], [-2988, -1110], [-2992, -1126], [-3006, -1132]], keepOut: true },
  { id: 'galatasaray', mat: 'granite', poly: [[-2994, -1312], [-2985, -1311], [-2984, -1286], [-2990, -1277], [-3004, -1280], [-3009, -1296]], keepOut: true },
  { id: 'akm-on', mat: 'granite', poly: [[-2886, -1622], [-2832, -1622], [-2832, -1522], [-2886, -1522]], keepOut: true },
  // ---- Gezi park: paths, the pool in the middle, lawns
  { id: 'gz-havuz', mat: 'granite', circle: circle(-2970, -1698, 13) },
  { id: 'gz-yol1', mat: 'cobble', path: [[-2970, -1630], [-2970, -1698], [-2970, -1744]], width: 7 },
  { id: 'gz-yol2', mat: 'cobble', path: [[-3030, -1672], [-3010, -1676], [-2970, -1698], [-2934, -1676], [-2912, -1668]], width: 4 },
  { id: 'gz-yol3', mat: 'cobble', path: [[-3030, -1730], [-3006, -1724], [-2970, -1698], [-2934, -1722], [-2916, -1730]], width: 4 },
  { id: 'gezi', mat: 'grass', poly: [[-3034, -1750], [-3034, -1632], [-2901, -1632], [-2905, -1700], [-2908, -1750]], keepOut: true },
];
/** Ways over the square, for people. */
export const TAKSIM_WALKS: readonly (readonly V2[])[] = [
  [[-2976, -1522], [-2980, -1546], [-2981, -1568], [-2974, -1590], [-2970, -1612], [-2970, -1634]],
  [[-2976, -1522], [-2958, -1540], [-2942, -1556], [-2920, -1566], [-2900, -1568]], [[-2942, -1556], [-2940, -1580], [-2956, -1592], [-2974, -1590]], [[-2940, -1580], [-2922, -1604], [-2900, -1614]],
  [[-2980, -1546], [-3004, -1552]], [[-2981, -1568], [-3004, -1580], [-3028, -1590]], [[-3004, -1580], [-2996, -1606], [-2970, -1612]], [[-2958, -1540], [-2936, -1530], [-2916, -1514]], [[-2970, -1612], [-2944, -1618], [-2922, -1604]],
  [[-2942, -1556], [-2981, -1568]], [[-3004, -1552], [-3004, -1580]], [[-2920, -1566], [-2922, -1604]], [[-2936, -1530], [-2920, -1566]], [[-2996, -1606], [-3028, -1590]], [[-2974, -1590], [-2996, -1606]], [[-2956, -1592], [-2944, -1618]], [[-3004, -1552], [-2996, -1540], [-2976, -1522]],
];

export const TAKSIM_BUS: readonly BusStop[] = [
  { name: 'Taksim', a: 'Tk1', b: 'Tk3', t: 0.32, side: 1 }, { name: 'Taksim Meydanı', a: 'Tk1', b: 'Tk3', t: 0.78, side: -1 }, { name: 'Gümüşsuyu', a: 'XT', b: 'Tk4', t: 0.55, side: 1 }, { name: 'Sıraselviler', a: 'Sr2', b: 'Sr3', t: 0.5, side: 1 },
];
/** Tall lamp masts of the square: a grid of 24 x 22 m that leaves out the buildings, the monument and the ways into the square. */
export const TAKSIM_MASTS: readonly V2[] = [[-2989, -1541], [-2957, -1535], ...[-3006, -2982, -2942, -2918].flatMap((x) => [-1538, -1560, -1582, -1604, -1626].map((z): V2 => [x, z])).filter(([x, z]) => !(x === -3006 && z > -1550) && !(x === -2982 && z === -1538) && !(x === -2918 && (z === -1538 || z === -1626)))];
/** Parking places inside this box are the taxi rank of the square. */
export const TAXI_RANK = [-2900, -1602, -2890, -1540] as const;

export const TAKSIM_LANDMARKS: readonly Landmark[] = [
  { id: 'cumhuriyet-aniti', kind: 'republic', name: 'Cumhuriyet Anıtı', region: 'taksim', x: MONUMENT[0], z: MONUMENT[1], yaw: 0, foot: [12, 12], height: 11, note: 'Stone gate with an arch on every side and groups of bronze figures in them, round steps, flower bed' },
  { id: 'akm', kind: 'opera', name: 'Atatürk Kültür Merkezi', region: 'taksim', x: -2858, z: -1572, yaw: -Math.PI / 2, foot: [78, 38], height: 33, note: 'Wide glass front behind a lattice of light metal, red sphere of the concert hall in the foyer' },
  { id: 'taksim-cami', kind: 'mosque-modern', name: 'Taksim Camii', region: 'taksim', x: -3034, z: -1548, yaw: Math.PI / 2, foot: [36, 34], height: 48, note: 'Mosque of 2021: cube with four great arched windows, one wide dome, two minarets' },
  { id: 'maksem', kind: 'maksem', name: 'Taksim Maksemi', region: 'taksim', x: -2999, z: -1524, yaw: Math.PI, foot: [18, 9], height: 10, note: 'Octagonal water house of 1732 with a pointed lead roof, reservoir wall with fountains' },
  { id: 'gezi-parki', kind: 'park-steps', name: 'Gezi Parkı', region: 'taksim', x: -2970, z: -1645, yaw: 0, foot: [100, 26], height: 3, note: 'Broad steps from the square up to the park, planted walls to both sides' },
  { id: 'gezi-havuz', kind: 'pool', name: 'Gezi Havuzu', region: 'taksim', x: -2970, z: -1698, yaw: 0, foot: [13, 13], height: 3, note: 'Round pool with a fountain of two bowls' },
  { id: 'taksim-metro', kind: 'metro', name: 'Taksim Metro', region: 'taksim', x: -2926, z: -1616, yaw: 0, foot: [4.4, 9], height: 5, note: 'Glass roof over the stairs of the metro' },
  { id: 'taksim-metro-2', kind: 'metro', name: 'Taksim Metro', region: 'taksim', x: -3012, z: -1606, yaw: 0.9, foot: [4.4, 9], height: 5, note: 'Second entrance beside the park' },
  { id: 'taksim-funikuler', kind: 'funicular', name: 'Taksim Füniküler', region: 'taksim', x: -2908, z: -1535, yaw: -Math.PI / 2, foot: [12, 8], height: 5, note: 'Upper end of the funicular from Kabataş' },
  { id: 'taksim-otel', kind: 'hotel', name: 'Taksim Oteli', region: 'taksim', x: -2940.5, z: -1504, yaw: Math.PI, foot: [19, 17], height: 62, note: 'Slender hotel slab on the south side of the square' },
  { id: 'tunel', kind: 'tunel', name: 'Tünel', region: 'istiklal', x: -3021, z: -1106, yaw: 1.86, foot: [16.5, 11], height: 16, note: 'Upper station of the underground funicular of 1875' },
  { id: 'galatasaray-lisesi', kind: 'lycee', name: 'Galatasaray Lisesi', region: 'istiklal', x: -2984.3, z: -1259.5, yaw: -1.79, foot: [30, 26], height: 16, note: 'Iron gate between stone posts, yellow school building in a garden' },
  { id: 'cicek-pasaji', kind: 'arcade', name: 'Çiçek Pasajı', region: 'istiklal', x: -3006, z: -1319, yaw: 1.33, foot: [18, 14], height: 18, note: 'Ornate arcade building with a glazed passage' },
  { id: 'sent-antuan', kind: 'church', name: 'Sent Antuan Kilisesi', region: 'istiklal', x: -2986.8, z: -1219.5, yaw: -1.62, foot: [19, 32], height: 26, note: 'Red brick church in the Gothic manner behind an arcaded gate' },
];

export const TAKSIM_VIEWS = [
  { id: 'v-tunel', name: 'Tünel Meydanı', x: -3001, z: -1118, yaw: Math.PI }, { id: 'v-galatasaray', name: 'Galatasaray Meydanı', x: -2992, z: -1290, yaw: Math.PI }, { id: 'v-taksim', name: 'Taksim Meydanı', x: -2974, z: -1532, yaw: 2.7 },
] as const;

/** Gaps in the wall of the European side at the ends of the two old stubs, and what now lies behind them. The first and the last point lie on EUROPE_WALL. */
export const TAKSIM_WALL: readonly V2[] = [
  [-2880, -1146], [-2882, -1200], [-2876, -1250], [-2864, -1325], [-2854, -1395], [-2846, -1440], [-2802, -1476], [-2790, -1530], [-2790, -1600], [-2804, -1660], [-2868, -1674], [-2872, -1752], [-2926, -1752],
  [-3049, -1752], [-3049, -1584], [-3061, -1576], [-3061, -1524], [-3004, -1512], [-3004, -1492], [-3062, -1490], [-3062, -1446], [-3036, -1436], [-3036, -1334], [-3062, -1326], [-3062, -1284], [-3040, -1274], [-3040, -1206], [-3062, -1200], [-3062, -1160], [-3034, -1088], [-2990, -1040], [-2970, -1006], [-2966, -962],
];
/** The block between İnönü and Sıraselviler Caddesi, which stays closed: from the first stub round to the second. */
export const TAKSIM_BLOCK: readonly V2[] = [[-2908, -962], [-2916, -1010], [-2922, -1060], [-2922, -1092], [-2888, -1080]];
