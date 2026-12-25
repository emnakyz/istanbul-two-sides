/** Pendik: the V1 district. Everything named V1_* is copied verbatim from game/src/world/plan.ts; validate.ts compares it with the game source. */
import type { Area, BusStop, Drive, Landmark, RegionDef, RoadDef, Style, V2 } from './types';

export const PENDIK_REGION: RegionDef = { id: 'pendik', name: 'Pendik', box: [-384, -320, 384, 208], character: 'V1 district: Marmara promenade, marina, ferry quay, çarşı, park square, railway station', pedDensity: 1, trafficDensity: 1 };

const V1_ROADS: readonly Omit<RoadDef, 'region'>[] = [
  { id: 'sahil', name: 'Sahil Yolu', lanes: 4, laneW: 3.3, median: 0, park: 0, walk: 3.4, speed: 13.5, rank: 0,
    pts: [[-390, 100, 'W0'], [-280, 101], [-170, 106, 'A1'], [-62, 114, 'A2'], [48, 118, 'A3'], [158, 110, 'A4'], [280, 99], [390, 96, 'E0']] },
  { id: 'ankara', name: 'Ankara Caddesi', lanes: 4, laneW: 3.4, median: 2.4, park: 0, walk: 3.4, speed: 14.5, rank: 0,
    pts: [[-390, -176, 'W1'], [-280, -172], [-172, -166, 'B1'], [-58, -158, 'B2'], [56, -152, 'B3'], [166, -158, 'B4'], [280, -170], [390, -178, 'E1']] },
  { id: 'carsi', name: 'Çarşı Caddesi', lanes: 2, laneW: 3.2, median: 0, park: 2.1, walk: 4.6, speed: 9, rank: 1,
    pts: [[-176, -26, 'C1'], [-120, -16], [-66, -18, 'C2'], [-12, -8], [44, -14, 'C3'], [104, -28], [160, -24, 'C4'], [260, -30], [390, -36, 'E2']] },
  { id: 'istasyon', name: 'İstasyon Caddesi', lanes: 2, laneW: 3.3, median: 0, park: 2.1, walk: 3.2, speed: 10, rank: 1,
    pts: [[-170, 106, 'A1'], [-183, 40], [-176, -26, 'C1'], [-168, -95, 'H1'], [-172, -166, 'B1']] },
  { id: 'cinar', name: 'Çınar Sokak', lanes: 2, laneW: 3.0, median: 0, park: 2.0, walk: 2.5, speed: 8, rank: 2,
    pts: [[-62, 114, 'A2'], [-74, 50, 'J1'], [-66, -18, 'C2'], [-52, -90, 'H2'], [-58, -158, 'B2']] },
  { id: 'gazi', name: 'Gazi Caddesi', lanes: 2, laneW: 3.3, median: 0, park: 2.1, walk: 3.2, speed: 10, rank: 1,
    pts: [[48, 118, 'A3'], [57, 54, 'J2'], [44, -14, 'C3'], [53, -84], [56, -152, 'B3']] },
  { id: 'fener', name: 'Fener Sokak', lanes: 2, laneW: 3.0, median: 0, park: 2.0, walk: 2.5, speed: 8, rank: 2,
    pts: [[158, 110, 'A4'], [171, 44, 'I2'], [160, -24, 'C4'], [154, -92], [166, -158, 'B4']] },
  { id: 'firin', name: 'Fırın Sokak', lanes: 2, laneW: 2.8, median: 0, park: 0.2, walk: 1.9, speed: 6.5, rank: 3,
    pts: [[-168, -95, 'H1'], [-112, -103], [-52, -90, 'H2']] },
  { id: 'balikci', name: 'Balıkçı Sokak', lanes: 2, laneW: 2.8, median: 0, park: 0.2, walk: 2.4, speed: 6.5, rank: 3,
    pts: [[-74, 50, 'J1'], [-8, 63], [57, 54, 'J2'], [114, 40], [171, 44, 'I2']] },
];

/** V1 kept these per road id in lots.ts and dress.ts; now they travel with the road. */
const EXTRA: Record<string, { mix: readonly (readonly [Style, number])[]; shops: number; fronts?: 'left'; trees: string[] }> = {
  sahil: { mix: [['modern', 3], ['renovated', 4], ['commercial', 1]], shops: 0.75, fronts: 'left', trees: ['palm', 'palm', 'tree_plane'] },
  ankara: { mix: [['commercial', 4], ['modern', 3], ['renovated', 2]], shops: 0.9, trees: ['tree_plane', 'tree_plane', 'tree_small'] },
  carsi: { mix: [['old', 4], ['commercial', 3], ['renovated', 2]], shops: 1, trees: ['tree_plane', 'tree_plane', 'tree_small'] },
  istasyon: { mix: [['old', 4], ['renovated', 3], ['modern', 1]], shops: 0.6, trees: ['tree_plane', 'tree_plane', 'tree_small'] },
  cinar: { mix: [['old', 5], ['renovated', 3]], shops: 0.25, trees: ['tree_small'] },
  gazi: { mix: [['renovated', 3], ['old', 3], ['commercial', 2]], shops: 0.75, trees: ['tree_plane', 'tree_plane', 'tree_small'] },
  fener: { mix: [['old', 3], ['renovated', 4], ['modern', 1]], shops: 0.25, trees: ['tree_small'] },
  firin: { mix: [['old', 6], ['renovated', 2]], shops: 0.3, trees: [] },
  balikci: { mix: [['seaside', 2], ['old', 5]], shops: 0.95, trees: ['tree_plane', 'tree_small'] },
};
export const PENDIK_ROADS: readonly RoadDef[] = V1_ROADS.map((r) => ({ ...r, region: 'pendik', ...EXTRA[r.id]! }));

/** Junctions with traffic lights. */
export const PENDIK_SIGNALS: readonly string[] = ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'B4', 'C2', 'C3', 'C4'];

/** Land outline on the sea side (closed far inland). Marina basin in the west, ferry quay in the centre. */
export const V1_COAST: readonly V2[] = [
  [-420, 172], [-214, 176], [-214, 152], [-98, 152], [-98, 178], [-34, 178], [-34, 197], [34, 197], [34, 178],
  [130, 178], [190, 175], [420, 168], [420, -400], [-420, -400],
];

const rect = (x0: number, z0: number, x1: number, z1: number): V2[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

export const PENDIK_AREAS: readonly Area[] = [
  // Coast
  { id: 'marina-road', mat: 'asphalt2', path: [[-150, 114], [-150, 141]], width: 8 },
  { id: 'coast-parking', mat: 'asphalt2', poly: rect(146, 126, 214, 150), keepOut: true },
  { id: 'cafe-terrace', mat: 'promenade', poly: rect(66, 127, 128, 152), keepOut: true },
  { id: 'ferry-plaza', mat: 'promenade', poly: rect(-40, 122, 40, 200), keepOut: true },
  { id: 'marina-quay', mat: 'promenade', poly: rect(-222, 138, -90, 182), keepOut: true },
  { id: 'cycle', mat: 'cycle', path: [[-420, 137], [-226, 137], [-160, 134], [-60, 139], [-40, 139]], width: 2.6 },
  { id: 'cycle2', mat: 'cycle', path: [[40, 139], [62, 153.6], [132, 153.6], [220, 153], [420, 150]], width: 2.6 },
  { id: 'prom-w', mat: 'promenade', path: [[-430, 162], [-222, 165]], width: 24 },
  { id: 'prom-mw', mat: 'promenade', path: [[-94, 165], [-40, 165]], width: 28 },
  { id: 'prom-e', mat: 'promenade', path: [[38, 168], [130, 167.5], [230, 166], [430, 160]], width: 24 },
  { id: 'coast-path', mat: 'paving', path: [[-72, 126], [-66, 140], [-60, 156]], width: 3 },
  // Park + square in the central block
  { id: 'fountain', mat: 'marble', circle: [-40, 18, 7.5] },
  { id: 'park-path1', mat: 'cobble', path: [[-66, 22], [-40, 18], [-14, 26]], width: 3.4 },
  { id: 'park-path2', mat: 'cobble', path: [[-50, -14], [-40, 18], [-44, 52]], width: 3.4 },
  { id: 'park-path3', mat: 'cobble', path: [[-26, -8], [-40, 18]], width: 2.6 },
  { id: 'square', mat: 'promenade', poly: [[-14, -12], [34, -12], [40, 20], [44, 48], [-14, 56]], keepOut: true },
  { id: 'park', mat: 'grass', poly: [[-62, -16], [-14, -12], [-14, 58], [-68, 48]], keepOut: true },
  // Mosque
  { id: 'mosque', mat: 'marble', poly: rect(-150, 10, -92, 72), keepOut: true },
  // Gas station on Ankara Caddesi
  { id: 'gas', mat: 'asphalt2', poly: rect(-34, -143, 22, -112), keepOut: true },
  // Industrial + construction between Gazi and Fener
  { id: 'construction', mat: 'soil', poly: rect(92, -142, 146, -96), keepOut: true },
  { id: 'industrial', mat: 'concrete', poly: rect(66, -92, 146, -56), keepOut: true },
  // Inner car park
  { id: 'carpark', mat: 'asphalt2', poly: rect(74, 62, 146, 98), keepOut: true },
  // Station forecourt
  { id: 'station', mat: 'promenade', poly: [[-40, -168], [40, -168], [40, -200], [61, -200], [61, -207.4], [-61, -207.4], [-61, -200], [-40, -200]], keepOut: true },
];

export const RAIL_Z = -218;
/** V1 DRIVES [x, z0, z1, half width] as oriented boxes. */
export const PENDIK_DRIVES: readonly Drive[] = ([[-150, 100, 145, 5], [-6, 112, 137, 6], [158, 104, 128, 6], [196, 104, 128, 5], [22, -176, -154, 6]] as const).map(([x, z0, z1, hw]) => ({ a: [x, z0], b: [x, z1], hw }));

/** The four V1 stops (dress.ts placed them at 0.42 of the edge, right-hand side). */
export const PENDIK_BUS: readonly BusStop[] = [
  { name: 'Pendik Marina', a: 'A1', b: 'A2', t: 0.42, side: 1 }, { name: 'Sahil Parkı', a: 'A3', b: 'A4', t: 0.42, side: 1 },
  { name: 'İstasyon', a: 'B1', b: 'B2', t: 0.42, side: 1 }, { name: 'Sanayi', a: 'B3', b: 'B4', t: 0.42, side: 1 },
];

/** V1 landmarks are modelled at fixed coordinates in landmarks.ts; listed for map labels and streaming. */
export const PENDIK_LANDMARKS: readonly Landmark[] = [
  { id: 'pendik-cami', kind: 'mosque', name: 'Sahil Camii', region: 'pendik', x: -121, z: 40, yaw: -2.635, foot: [30, 36], height: 39, on: 'v1', note: 'V1 mosque, reused as generator for the other mosques' },
  { id: 'pendik-iskele', kind: 'pier', name: 'Pendik İskelesi', region: 'pendik', x: 0, z: 170, yaw: 0, foot: [35, 12], height: 9.6, on: 'v1', note: 'V1 ferry terminal' },
  { id: 'pendik-istasyon', kind: 'station', name: 'Pendik İstasyonu', region: 'pendik', x: 0, z: -192, yaw: 0, foot: [44, 14], height: 11, on: 'v1', note: 'V1 railway station' },
  { id: 'pendik-saat', kind: 'clock', name: 'Çınar Meydanı', region: 'pendik', x: 14, z: 24, yaw: 0.12, foot: [6, 6], height: 14, on: 'v1', note: 'V1 square clock tower' },
  { id: 'pendik-lise', kind: 'school', name: 'Pendik Anadolu Lisesi', region: 'pendik', x: -318, z: -78, yaw: 0, foot: [64, 20], height: 13, note: 'School block, 4 floors, courtyard to the south. Fills the V1 gap between İstasyon Caddesi and Kartal, which used to lie outside BOUNDS' },
  { id: 'pendik-saha', kind: 'pitch', name: 'Okul Spor Sahası', region: 'pendik', x: -318, z: -14, yaw: 1.571, foot: [44, 72], height: 5, note: 'Fenced football pitch with floodlights, small stand, trees around it' },
];
