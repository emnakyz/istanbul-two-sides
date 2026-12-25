/** The historic peninsula: Eminönü, Sirkeci, Sultanahmet, and the Galata bridge that leads there. Shore order: from the Golden Horn in the west round the point to the Marmara. */
import type { Area, BusStop, Drive, Landmark, RegionDef, RoadDef, V2 } from './types';

export const EMINONU_REGIONS: readonly RegionDef[] = [
  { id: 'galata-kopru', name: 'Galata Köprüsü', box: [-2926, -642, -2888, -446], character: 'Low bridge over the Golden Horn: wide pavements with anglers, fish restaurants on the lower floor', pedDensity: 1.3, trafficDensity: 1 },
  { id: 'eminonu', name: 'Eminönü', box: [-3060, -470, -2700, -300], character: 'Ferry quay with fish boats, New Mosque and spice market behind the square, crowded wholesale streets', pedDensity: 1.8, trafficDensity: 1.1 },
  { id: 'sultanahmet', name: 'Sultanahmet', box: [-3060, -300, -2690, 90], character: 'Hill of the old city: two great mosques facing each other over a garden, the hippodrome with its obelisks, palace walls above the coast road', pedDensity: 1.4, trafficDensity: 0.6 },
];

const SHORE = { lanes: 4, laneW: 3.3, median: 0, park: 0, walk: 3.6, speed: 13.5, rank: 0 } as const;
const MAIN = { lanes: 2, laneW: 3.2, median: 0, park: 2.1, walk: 3.4, speed: 9, rank: 1 } as const;
const SIDE = { lanes: 2, laneW: 3.0, median: 0, park: 2.0, walk: 2.6, speed: 8, rank: 2 } as const;
const LANE = { lanes: 2, laneW: 2.8, median: 0, park: 0.2, walk: 2.4, speed: 6.5, rank: 3 } as const;
const PLANE = ['tree_plane', 'tree_plane', 'tree_small'] as const, SMALL = ['tree_small'] as const;

/** Deck of the Galata bridge: 11 control points at equal distance from the quay of Karaköy to the quay of Eminönü. */
const GA: V2 = [-2905.3, -640], GE: V2 = [-2911.1, -446], DECK = [3.1, 4.0, 4.9, 5.7, 6.3, 6.5, 6.3, 5.7, 4.9, 4.0, 3.1];
const deckPts = DECK.map((_, i): readonly [number, number, string?] => { const t = i / (DECK.length - 1), x = GA[0] + (GE[0] - GA[0]) * t, z = GA[1] + (GE[1] - GA[1]) * t; return i === 0 ? [x, z, 'GA'] : i === DECK.length - 1 ? [x, z, 'GE'] : [x, z]; });

export const EMINONU_ROADS: readonly RoadDef[] = [
  { id: 'galata-kopru', name: 'Galata Köprüsü', region: 'galata-kopru', lanes: 4, laneW: 3.2, median: 0, park: 0, walk: 5, speed: 11, rank: 1, fronts: 'none', trees: [], deck: DECK, pts: deckPts },
  { id: 'kopru-karakoy', name: 'Köprü Başı', region: 'karakoy', lanes: 4, laneW: 3.2, median: 0, park: 0, walk: 4.2, speed: 10, rank: 1, fronts: 'none', trees: [], pts: [[-2904, -682, 'Kr4'], [-2905.3, -640, 'GA']] },
  { id: 'kopru-eminonu', name: 'Köprü Başı', region: 'eminonu', lanes: 4, laneW: 3.2, median: 0, park: 0, walk: 4.2, speed: 10, rank: 1, fronts: 'none', trees: [], pts: [[-2911.1, -446, 'GE'], [-2912, -412, 'Em1']] },
  { id: 'resadiye', name: 'Reşadiye Caddesi', region: 'eminonu', ...SHORE, walk: 4.4, fronts: 'right', mix: [['commercial', 5], ['old', 3]], floors: [4, 6], shops: 1, trees: ['tree_plane'],
    pts: [[-3052, -410, 'EW'], [-2984, -413, 'Em2'], [-2912, -412, 'Em1'], [-2846, -406, 'Em3'], [-2792, -388, 'X21']] },
  { id: 'kennedy', name: 'Kennedy Caddesi', region: 'sultanahmet', ...SHORE, fronts: 'none', trees: PLANE,
    pts: [[-2792, -388, 'X21'], [-2752, -354], [-2731, -302], [-2723, -234], [-2731, -152], [-2749, -72], [-2774, -6, 'Ca1'], [-2812, 62, 'XS']] },
  { id: 'ankara-cad', name: 'Ankara Caddesi', region: 'eminonu', ...MAIN, mix: [['commercial', 4], ['old', 4]], floors: [4, 6], shops: 0.95, trees: PLANE,
    pts: [[-2846, -406, 'Em3'], [-2850, -350, 'Si1'], [-2872, -286, 'Si2'], [-2890, -230], [-2896, -174, 'Di1']] },
  { id: 'alemdar', name: 'Alemdar Caddesi', region: 'sultanahmet', ...SIDE, fronts: 'right', mix: [['old', 5], ['renovated', 2]], floors: [3, 5], shops: 0.8, trees: PLANE,
    pts: [[-2850, -350, 'Si1'], [-2822, -316], [-2814, -260, 'Gu1'], [-2826, -206], [-2846, -170, 'Ay1']] },
  { id: 'divanyolu', name: 'Divan Yolu Caddesi', region: 'sultanahmet', ...SIDE, park: 0, walk: 3.6, fronts: 'right', surface: 'cobble', mix: [['old', 5], ['commercial', 2]], floors: [3, 5], shops: 1, trees: SMALL,
    pts: [[-2846, -170, 'Ay1'], [-2896, -174, 'Di1'], [-2976, -188, 'Di2'], [-3052, -202, 'XD']] },
  { id: 'hamidiye', name: 'Hamidiye Caddesi', region: 'eminonu', ...SIDE, mix: [['commercial', 5], ['old', 4]], floors: [4, 6], shops: 1, trees: [],
    pts: [[-2850, -350, 'Si1'], [-2916, -340], [-2982, -338, 'Ha2']] },
  { id: 'mahmutpasa', name: 'Mahmutpaşa Yokuşu', region: 'eminonu', ...LANE, surface: 'cobble', mix: [['old', 6], ['commercial', 2]], floors: [3, 5], shops: 1, trees: [],
    pts: [[-2984, -413, 'Em2'], [-2982, -338, 'Ha2'], [-2974, -266, 'Cg2'], [-2976, -188, 'Di2']] },
  { id: 'ebussuud', name: 'Ebussuud Caddesi', region: 'eminonu', ...SIDE, mix: [['old', 5], ['renovated', 2], ['commercial', 2]], floors: [4, 6], shops: 0.8, trees: SMALL,
    pts: [[-2814, -260, 'Gu1'], [-2872, -286, 'Si2'], [-2924, -280], [-2974, -266, 'Cg2']] },
  { id: 'atmeydani', name: 'At Meydanı Caddesi', region: 'sultanahmet', ...LANE, walk: 3, surface: 'cobble', fronts: 'right', mix: [['old', 6], ['seaside', 2]], floors: [3, 4], shops: 0.7, trees: SMALL,
    pts: [[-2896, -174, 'Di1'], [-2910, -112], [-2900, -44], [-2856, 0], [-2812, 6], [-2774, -6, 'Ca1']] },
];
export const EMINONU_SIGNALS: readonly string[] = ['Em1', 'Em3', 'Si1'];

/** Land south of the Golden Horn; closed inland in the west. */
export const PENINSULA: readonly V2[] = [
  [-3500, -392], [-3260, -426], [-3140, -441], [-3050, -447], [-2975, -449], [-2900, -447], [-2835, -443], [-2785, -430], [-2742, -404], [-2710, -362], [-2694, -304], [-2690, -236], [-2698, -156], [-2716, -76], [-2744, 4], [-2788, 84],
  [-2850, 152], [-2930, 215], [-3040, 262], [-3200, 300], [-3500, 330],
];

export const EMINONU_AREAS: readonly Area[] = [
  { id: 'em-iskele', mat: 'promenade', poly: [[-2900, -422], [-2901, -446], [-2835, -442], [-2790, -429], [-2770, -419], [-2796, -400], [-2846, -417]], keepOut: true },
  { id: 'em-halic', mat: 'promenade', path: [[-3052, -434], [-2975, -437], [-2922, -436]], width: 21, keepOut: true },
  { id: 'em-meydan', mat: 'promenade', poly: [[-2966, -401], [-2857, -396], [-2860, -357], [-2918, -350], [-2972, -347]], keepOut: true },
  { id: 'si-gar', mat: 'promenade', poly: [[-2838, -395], [-2796, -380], [-2766, -352], [-2786, -334], [-2816, -340], [-2838, -354]], keepOut: true },
  { id: 'ke-prom', mat: 'promenade', path: [[-2776, -412], [-2738, -382], [-2716, -340], [-2706, -296], [-2701, -236], [-2709, -156], [-2727, -74], [-2754, 0], [-2790, 62]], width: 13 },
  { id: 'gu-yol', mat: 'paving', path: [[-2800, -322], [-2780, -300], [-2770, -272], [-2786, -254], [-2804, -262]], width: 3.6 },
  { id: 'gulhane', mat: 'grass', poly: [[-2812, -326], [-2786, -330], [-2758, -326], [-2744, -290], [-2738, -232], [-2744, -170], [-2762, -168], [-2768, -200], [-2816, -200], [-2804, -256]], keepOut: true },
  { id: 'to-avlu', mat: 'cobble', poly: [[-2810, -252], [-2752, -252], [-2752, -186], [-2808, -186]], keepOut: true },
  { id: 'su-havuz', mat: 'marble', circle: [-2851, -128, 9] },
  { id: 'su-yol', mat: 'paving', path: [[-2872, -160], [-2851, -128], [-2832, -108], [-2826, -126]], width: 4 },
  { id: 'su-yol2', mat: 'paving', path: [[-2832, -160], [-2851, -128], [-2872, -112]], width: 4 },
  { id: 'ay-meydan', mat: 'marble', poly: [[-2834, -160], [-2768, -164], [-2764, -104], [-2828, -104]], keepOut: true },
  { id: 'su-park', mat: 'grass', poly: [[-2874, -164], [-2834, -161], [-2828, -108], [-2850, -100], [-2874, -112]], keepOut: true },
  { id: 'at-meydani', mat: 'promenade', poly: [[-2890, -166], [-2874, -164], [-2874, -104], [-2880, -70], [-2890, -44], [-2899, -60], [-2902, -112]], keepOut: true },
  { id: 'su-cami', mat: 'marble', poly: [[-2878, -72], [-2856, -104], [-2790, -78], [-2784, -50], [-2806, -26], [-2838, -28]], keepOut: true },
  { id: 'ke-yamac', mat: 'grass', poly: [[-2764, -166], [-2743, -168], [-2748, -120], [-2766, -62], [-2788, -18], [-2806, -24], [-2784, -52], [-2788, -80], [-2766, -104]], keepOut: true },
];

export const EMINONU_DRIVES: readonly Drive[] = [];
export const EMINONU_BUS: readonly BusStop[] = [
  { name: 'Eminönü', a: 'Em1', b: 'Em3', t: 0.5, side: -1 }, { name: 'Sirkeci', a: 'Em3', b: 'Si1', t: 0.5, side: 1 }, { name: 'Gülhane', a: 'Si1', b: 'Gu1', t: 0.6, side: 1 }, { name: 'Sultanahmet', a: 'Di1', b: 'Di2', t: 0.45, side: 1 }, { name: 'Sarayburnu', a: 'X21', b: 'Ca1', t: 0.2, side: -1 },
];

export const EMINONU_LANDMARKS: readonly Landmark[] = [
  { id: 'galata-koprusu', kind: 'bridge-low', name: 'Galata Köprüsü', region: 'galata-kopru', x: -2908.2, z: -543, yaw: -0.03, foot: [30, 194], height: 14, on: 'air', note: 'Lower floor with restaurants on both sides, open span in the middle between four control towers, floating piers' },
  { id: 'eminonu-iskele', kind: 'pier', name: 'Eminönü İskelesi', region: 'eminonu', x: -2846, z: -434, yaw: 3.08, foot: [34, 11], height: 9, note: 'Ferry terminal' },
  { id: 'yeni-cami', kind: 'imperial', name: 'Yeni Cami', region: 'eminonu', x: -2893, z: -379, yaw: Math.PI, foot: [36, 40], height: 44, note: 'New Mosque: pyramid of domes and half domes, courtyard towards the bridge, two minarets with three balconies' },
  { id: 'misir-carsisi', kind: 'bazaar', name: 'Mısır Çarşısı', region: 'eminonu', x: -2944, z: -374, yaw: Math.PI, foot: [44, 40], height: 14, note: 'Spice market: L-shaped hall of brick and stone with a gate house and rows of small lead domes' },
  { id: 'sirkeci-gari', kind: 'orient-station', name: 'Sirkeci Garı', region: 'eminonu', x: -2806, z: -361, yaw: 2.72, foot: [46, 15], height: 15, note: 'Terminus of brick bands with round windows of coloured glass, clock turrets beside the entrance' },
  { id: 'topkapi', kind: 'topkapi', name: 'Topkapı Sarayı', region: 'sultanahmet', x: -2781, z: -216, yaw: 3.0, foot: [48, 52], height: 34, note: 'Gate with two conical towers, courts with colonnades, Tower of Justice, kitchens with rows of chimneys' },
  { id: 'ayasofya', kind: 'imperial', name: 'Ayasofya', region: 'sultanahmet', x: -2799, z: -134, yaw: -1.9, foot: [50, 56], height: 50, note: 'Broad flat dome on two half domes and heavy buttresses, plaster of faded red, four unequal minarets' },
  { id: 'sultanahmet-cami', kind: 'imperial', name: 'Sultanahmet Camii', region: 'sultanahmet', x: -2832, z: -66, yaw: -2.0, foot: [44, 70], height: 52, note: 'Cascade of grey domes, arcaded courtyard, six minarets' },
  { id: 'alman-cesmesi', kind: 'fountain', name: 'Alman Çeşmesi', region: 'sultanahmet', x: -2884, z: -148, yaw: 1.2, foot: [8, 8], height: 8, note: 'Fountain house at the north end of the hippodrome' },
  { id: 'dikilitas', kind: 'obelisk', name: 'Dikilitaş', region: 'sultanahmet', x: -2887, z: -118, yaw: 0.1, foot: [6, 6], height: 24, note: 'Obelisk of pink granite with hieroglyphs on a carved marble base' },
  { id: 'orme-dikilitas', kind: 'obelisk', name: 'Örme Dikilitaş', region: 'sultanahmet', x: -2889, z: -78, yaw: 0.1, foot: [6, 6], height: 27, note: 'Obelisk walled from cut stone' },
  { id: 'gulhane-kapi', kind: 'garden-gate', name: 'Gülhane Parkı', region: 'sultanahmet', x: -2806, z: -318, yaw: -2.2, foot: [12, 5], height: 9, note: 'Gate in the palace wall' },
];
export const EMINONU_VIEWS = [
  { id: 'v-eminonu', name: 'Eminönü Meydanı', x: -2870, z: -398, yaw: 0.4 }, { id: 'v-sultanahmet', name: 'Sultanahmet Meydanı', x: -2858, z: -118, yaw: 0.6 }, { id: 'v-sarayburnu', name: 'Sarayburnu', x: -2706, z: -300, yaw: 1.4 },
] as const;

/** Land side of the playable part, from the Golden Horn to the Marmara. */
export const EMINONU_WALL: readonly V2[] = [
  [-3036, -500], [-3036, -300], [-3036, -224], [-3040, -204], [-3036, -160], [-2992, -150], [-2950, -122], [-2950, -30], [-2912, 26], [-2856, 40], [-2834, 40], [-2806, 40], [-2776, 34], [-2700, 10],
];
