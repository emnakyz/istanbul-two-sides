/** Kartal, Maltepe, Bostancı, Kadıköy, Üsküdar, Beylerbeyi. Point order follows the drive: west along the Marmara, then north along the Bosphorus, so "right" is the inland side of every shore road. */
import type { Area, BusStop, Drive, Landmark, RegionDef, RoadDef, V2 } from './types';

export const ANATOLIA_REGIONS: readonly RegionDef[] = [
  { id: 'kartal', name: 'Kartal', box: [-880, -300, -384, 200], character: 'Wide boulevards with planted medians, new residential towers around a plaza, older apartment blocks towards the shore, small ferry pier', pedDensity: 0.8, trafficDensity: 1.2 },
  { id: 'maltepe', name: 'Maltepe', box: [-1254, -400, -880, 200], character: 'Five-hectare coastal park with cycle loop, football and basketball courts, running track and event lawn; calm residential grid behind it', pedDensity: 0.9, trafficDensity: 0.9 },
  { id: 'bostanci', name: 'Bostancı', box: [-1568, -480, -1254, -50], character: 'Ferry pier and dolmuş square, one very busy junction, market street, mid-rise apartments', pedDensity: 1.2, trafficDensity: 1.3 },
  { id: 'kadikoy', name: 'Kadıköy', box: [-2010, -640, -1568, -160], character: 'Ferry square, Altıyol junction with the statue, narrow cobbled çarşı, Moda shore with tea garden, Haydarpaşa station on its quay', pedDensity: 1.8, trafficDensity: 1.1 },
  { id: 'uskudar', name: 'Üsküdar', box: [-2110, -1260, -1568, -640], character: 'Harem shore road with view of the Maiden\'s Tower, large square with mosque and pier, slopes with old houses, groves', pedDensity: 1.3, trafficDensity: 1 },
  { id: 'beylerbeyi', name: 'Beylerbeyi', box: [-1890, -1870, -1420, -1260], character: 'Yalı houses between shore road and water, palace garden beside the bridge, sloping cobbled streets, bridge access on the ridge', pedDensity: 0.7, trafficDensity: 0.9 },
];

// Cross sections. Half widths: SHORE 6.6, BLVD 8.0, WIDE 8.8, MAIN 5.3, SIDE 5.0, LANE 3.0
const SHORE = { lanes: 4, laneW: 3.3, median: 0, park: 0, walk: 3.4, speed: 13.5, rank: 0 } as const;
const BLVD = { lanes: 4, laneW: 3.4, median: 2.4, park: 0, walk: 3.4, speed: 14.5, rank: 0 } as const;
const WIDE = { lanes: 4, laneW: 3.4, median: 4, park: 0, walk: 4.6, speed: 13, rank: 1 } as const;
const MAIN = { lanes: 2, laneW: 3.2, median: 0, park: 2.1, walk: 4.4, speed: 9.5, rank: 1 } as const;
const SIDE = { lanes: 2, laneW: 3.0, median: 0, park: 2.0, walk: 2.5, speed: 8, rank: 2 } as const;
const LANE = { lanes: 2, laneW: 2.8, median: 0, park: 0.2, walk: 2.2, speed: 6.5, rank: 3 } as const;
const PLANE = ['tree_plane', 'tree_plane', 'tree_small'] as const, PALM = ['palm', 'palm', 'tree_plane'] as const, SMALL = ['tree_small'] as const;

export const ANATOLIA_ROADS: readonly RoadDef[] = [
  // ------------------------------------------------------------------ Kartal
  { id: 'sahil-kartal', name: 'Sahil Yolu', region: 'kartal', ...SHORE, fronts: 'right', mix: [['modern', 4], ['renovated', 3], ['commercial', 1]], floors: [7, 12], shops: 0.6, trees: PALM,
    pts: [[-390, 100, 'W0'], [-480, 97.5, 'Ka1'], [-521, 96], [-562, 92, 'Ka2'], [-630, 84], [-694, 73, 'Ka3'], [-760, 59], [-822, 42, 'Ka4'], [-880, 24, 'X1']] },
  { id: 'ankara-kartal', name: 'Ankara Caddesi', region: 'kartal', ...BLVD, mix: [['commercial', 4], ['modern', 4], ['renovated', 1]], shops: 0.85, trees: PLANE,
    pts: [[-390, -176, 'W1'], [-482, -181, 'Ka5'], [-526, -184], [-570, -188, 'Ka6'], [-636, -196], [-702, -206, 'Ka7'], [-768, -219], [-834, -235, 'Ka8'], [-896, -252, 'X2']] },
  { id: 'kartal-bulvar', name: 'Kartal Bulvarı', region: 'kartal', ...WIDE, mix: [['modern', 5], ['commercial', 2]], floors: [9, 16], shops: 0.8, trees: PLANE,
    pts: [[-486, -44, 'Ka9'], [-526, -46.5], [-566, -50, 'Ka10'], [-632, -57], [-698, -67, 'Ka11'], [-764, -80], [-828, -96, 'Ka12'], [-888, -112, 'X3']] },
  { id: 'dolayoba', name: 'Dolayoba Caddesi', region: 'kartal', ...MAIN, mix: [['renovated', 4], ['old', 3], ['commercial', 1]], shops: 0.6, trees: PLANE,
    pts: [[-480, 97.5, 'Ka1'], [-483, 27.5, 'Ka13'], [-486, -44, 'Ka9'], [-485, -112, 'Ka17'], [-482, -181, 'Ka5']] },
  { id: 'cumhuriyet', name: 'Cumhuriyet Bulvarı', region: 'kartal', ...WIDE, mix: [['commercial', 3], ['modern', 3], ['renovated', 2]], floors: [6, 10], shops: 0.95, trees: PLANE,
    pts: [[-562, 92, 'Ka2'], [-563, 22, 'Ka14'], [-566, -50, 'Ka10'], [-568, -120, 'Ka18'], [-570, -188, 'Ka6']] },
  { id: 'belediye', name: 'Belediye Caddesi', region: 'kartal', ...MAIN, mix: [['renovated', 3], ['old', 3], ['modern', 2]], shops: 0.7, trees: PLANE,
    pts: [[-694, 73, 'Ka3'], [-696, 4, 'Ka15'], [-698, -67, 'Ka11'], [-700, -137, 'Ka19'], [-702, -206, 'Ka7']] },
  { id: 'hurriyet', name: 'Hürriyet Caddesi', region: 'kartal', ...SIDE, mix: [['renovated', 4], ['old', 3]], shops: 0.4, trees: SMALL,
    pts: [[-822, 42, 'Ka4'], [-825, -28, 'Ka16'], [-828, -96, 'Ka12'], [-831, -166, 'Ka20'], [-834, -235, 'Ka8']] },
  { id: 'yali-kartal', name: 'Yalı Caddesi', region: 'kartal', ...SIDE, mix: [['old', 5], ['renovated', 3]], shops: 0.6, trees: SMALL,
    pts: [[-483, 27.5, 'Ka13'], [-523, 25.5], [-563, 22, 'Ka14'], [-630, 14], [-696, 4, 'Ka15'], [-760, -11], [-825, -28, 'Ka16'], [-888, -46, 'X4']] },
  { id: 'karlik', name: 'Karlıktepe Sokak', region: 'kartal', ...SIDE, mix: [['old', 4], ['renovated', 4]], shops: 0.2, trees: SMALL,
    pts: [[-485, -112, 'Ka17'], [-526, -115.5], [-568, -120, 'Ka18']] },
  { id: 'petrolis', name: 'Petrol Sokak', region: 'kartal', ...SIDE, mix: [['old', 3], ['renovated', 4], ['modern', 1]], shops: 0.2, trees: SMALL,
    pts: [[-700, -137, 'Ka19'], [-765, -150], [-831, -166, 'Ka20']] },

  // ------------------------------------------------------------------ Maltepe
  { id: 'sahil-maltepe', name: 'Sahil Yolu', region: 'maltepe', ...SHORE, fronts: 'right', mix: [['modern', 4], ['renovated', 4]], floors: [6, 10], shops: 0.5, trees: PALM,
    pts: [[-880, 24, 'X1'], [-946, 2, 'Ma1'], [-1006, -15], [-1066, -34, 'Ma2'], [-1126, -53], [-1186, -73, 'Ma3'], [-1246, -94, 'X5']] },
  { id: 'ankara-maltepe', name: 'Ankara Asfaltı', region: 'maltepe', ...BLVD, mix: [['commercial', 4], ['modern', 3], ['workshop', 1]], shops: 0.8, trees: PLANE,
    pts: [[-896, -252, 'X2'], [-962, -270, 'Ma7'], [-1024, -286], [-1088, -303, 'Ma8'], [-1150, -320], [-1212, -338, 'Ma9'], [-1274, -356, 'X6']] },
  { id: 'bagdat-maltepe', name: 'Bağdat Caddesi', region: 'maltepe', ...MAIN, mix: [['commercial', 4], ['renovated', 4], ['modern', 2]], shops: 1, trees: PLANE,
    pts: [[-888, -112, 'X3'], [-952, -130, 'Ma4'], [-1014, -147], [-1076, -165, 'Ma5'], [-1138, -184], [-1200, -204, 'Ma6'], [-1262, -224, 'X7']] },
  { id: 'aydinevler', name: 'Aydınevler Sokak', region: 'maltepe', ...SIDE, mix: [['renovated', 5], ['old', 3]], shops: 0.25, trees: SMALL,
    pts: [[-888, -46, 'X4'], [-948, -64, 'Ma10'], [-1010, -82], [-1071, -100, 'Ma11'], [-1132, -119], [-1193, -138, 'Ma12'], [-1256, -160, 'X8']] },
  { id: 'feyzullah', name: 'Feyzullah Caddesi', region: 'maltepe', ...MAIN, mix: [['renovated', 4], ['old', 3]], shops: 0.5, trees: PLANE,
    pts: [[-946, 2, 'Ma1'], [-948, -64, 'Ma10'], [-952, -130, 'Ma4'], [-957, -200, 'Ma13'], [-962, -270, 'Ma7']] },
  { id: 'maltepe-carsi', name: 'Maltepe Çarşı Caddesi', region: 'maltepe', ...MAIN, mix: [['commercial', 4], ['old', 3], ['renovated', 2]], shops: 1, trees: PLANE,
    pts: [[-1066, -34, 'Ma2'], [-1071, -100, 'Ma11'], [-1076, -165, 'Ma5'], [-1082, -234, 'Ma14'], [-1088, -303, 'Ma8']] },
  { id: 'girne', name: 'Girne Caddesi', region: 'maltepe', ...SIDE, mix: [['renovated', 4], ['old', 4]], shops: 0.35, trees: SMALL,
    pts: [[-1186, -73, 'Ma3'], [-1193, -138, 'Ma12'], [-1200, -204, 'Ma6'], [-1206, -271, 'Ma15'], [-1212, -338, 'Ma9']] },
  { id: 'baglarbasi', name: 'Bağlarbaşı Sokak', region: 'maltepe', ...SIDE, mix: [['old', 5], ['renovated', 4]], shops: 0.2, trees: SMALL,
    pts: [[-957, -200, 'Ma13'], [-1020, -217], [-1082, -234, 'Ma14'], [-1144, -253], [-1206, -271, 'Ma15']] },

  // ------------------------------------------------------------------ Bostancı
  { id: 'sahil-bostanci', name: 'Sahil Yolu', region: 'bostanci', ...SHORE, fronts: 'right', mix: [['modern', 3], ['renovated', 4], ['commercial', 2]], floors: [6, 9], shops: 0.8, trees: PALM,
    pts: [[-1246, -94, 'X5'], [-1312, -118, 'Bo1'], [-1370, -141], [-1428, -166, 'Bo2'], [-1510, -198, 'Bo3'], [-1560, -216, 'X9']] },
  { id: 'bagdat-bostanci', name: 'Bağdat Caddesi', region: 'bostanci', ...MAIN, mix: [['commercial', 4], ['renovated', 3], ['modern', 3]], shops: 1, trees: PLANE,
    pts: [[-1262, -224, 'X7'], [-1326, -246, 'Bo4'], [-1386, -266], [-1446, -288, 'Bo5'], [-1532, -319, 'Bo6'], [-1576, -335, 'X10']] },
  { id: 'ankara-bostanci', name: 'Ankara Asfaltı', region: 'bostanci', ...BLVD, mix: [['commercial', 5], ['modern', 3]], shops: 0.85, trees: PLANE,
    pts: [[-1274, -356, 'X6'], [-1340, -376, 'Bo7'], [-1402, -396], [-1464, -417, 'Bo8'], [-1546, -447, 'Bo9'], [-1592, -464, 'X11']] },
  { id: 'bostanci-carsi', name: 'Bostancı Çarşı Sokağı', region: 'bostanci', ...LANE, walk: 2.6, mix: [['old', 5], ['commercial', 2], ['seaside', 1]], shops: 0.95, trees: SMALL,
    pts: [[-1256, -160, 'X8'], [-1319, -182, 'Bo10'], [-1378, -204], [-1437, -227, 'Bo11'], [-1521, -258, 'Bo12']] },
  { id: 'cinardere', name: 'Çınardere Sokak', region: 'bostanci', ...SIDE, mix: [['old', 4], ['renovated', 4]], shops: 0.35, trees: SMALL,
    pts: [[-1312, -118, 'Bo1'], [-1319, -182, 'Bo10'], [-1326, -246, 'Bo4'], [-1333, -311], [-1340, -376, 'Bo7']] },
  { id: 'iskele-bostanci', name: 'Bostancı İskele Caddesi', region: 'bostanci', ...WIDE, median: 2.4, mix: [['commercial', 5], ['modern', 2], ['renovated', 2]], shops: 1, trees: PLANE,
    pts: [[-1428, -166, 'Bo2'], [-1437, -227, 'Bo11'], [-1446, -288, 'Bo5'], [-1455, -352], [-1464, -417, 'Bo8']] },
  { id: 'suadiye', name: 'Suadiye Sokak', region: 'bostanci', ...SIDE, mix: [['renovated', 5], ['modern', 2]], shops: 0.4, trees: SMALL,
    pts: [[-1510, -198, 'Bo3'], [-1521, -258, 'Bo12'], [-1532, -319, 'Bo6'], [-1539, -383], [-1546, -447, 'Bo9']] },

  // ------------------------------------------------------------------ Kadıköy
  { id: 'moda-sahil', name: 'Moda Sahil Yolu', region: 'kadikoy', ...MAIN, walk: 3.6, fronts: 'right', mix: [['renovated', 4], ['modern', 3]], floors: [5, 8], shops: 0.7, trees: PLANE,
    pts: [[-1560, -216, 'X9'], [-1614, -238], [-1668, -254, 'Kd1'], [-1730, -250, 'Kd2'], [-1778, -262, 'Kd3'], [-1822, -292, 'X12']] },
  { id: 'rihtim', name: 'Rıhtım Caddesi', region: 'kadikoy', ...SHORE, walk: 4.2, fronts: 'right', mix: [['commercial', 6], ['old', 2]], floors: [5, 7], shops: 1, trees: PLANE,
    pts: [[-1822, -292, 'X12'], [-1846, -322], [-1860, -362, 'Kd4'], [-1870, -440, 'Kd5'], [-1876, -506, 'Kd6'], [-1878, -572, 'Kd7'], [-1882, -634, 'X13']] },
  { id: 'sogutlucesme', name: 'Söğütlüçeşme Caddesi', region: 'kadikoy', ...MAIN, mix: [['commercial', 5], ['old', 3], ['renovated', 2]], shops: 1, trees: PLANE,
    pts: [[-1576, -335, 'X10'], [-1652, -362, 'Kd8'], [-1730, -391, 'Kd9'], [-1798, -416, 'Kd10'], [-1870, -440, 'Kd5']] },
  { id: 'kurbagalidere', name: 'Kurbağalıdere Caddesi', region: 'kadikoy', ...SHORE, mix: [['commercial', 4], ['renovated', 3], ['old', 2]], shops: 0.85, trees: PLANE,
    pts: [[-1592, -464, 'X11'], [-1640, -484, 'Kd11'], [-1692, -503, 'Kd12'], [-1742, -522, 'Kd13'], [-1808, -548, 'Kd14'], [-1878, -572, 'Kd7']] },
  { id: 'feneryolu', name: 'Feneryolu Sokak', region: 'kadikoy', ...SIDE, mix: [['renovated', 5], ['old', 2]], shops: 0.4, trees: SMALL,
    pts: [[-1668, -254, 'Kd1'], [-1660, -308], [-1652, -362, 'Kd8'], [-1646, -424], [-1640, -484, 'Kd11']] },
  { id: 'moda', name: 'Moda Caddesi', region: 'kadikoy', ...MAIN, mix: [['old', 4], ['renovated', 4], ['commercial', 1]], shops: 0.95, trees: PLANE,
    pts: [[-1730, -250, 'Kd2'], [-1732, -318, 'Kd15'], [-1730, -391, 'Kd9'], [-1736, -455, 'Kd16'], [-1742, -522, 'Kd13']] },
  { id: 'muhurdar', name: 'Mühürdar Sokak', region: 'kadikoy', ...LANE, surface: 'cobble', walk: 2.6, mix: [['old', 6], ['seaside', 1]], shops: 0.95, trees: [],
    pts: [[-1778, -262, 'Kd3'], [-1790, -336, 'Kd17'], [-1798, -416, 'Kd10'], [-1802, -480, 'Kd18'], [-1808, -548, 'Kd14']] },
  { id: 'kadife', name: 'Kadife Sokak', region: 'kadikoy', ...LANE, surface: 'cobble', mix: [['old', 6], ['seaside', 2]], shops: 0.9, trees: [],
    pts: [[-1732, -318, 'Kd15'], [-1790, -336, 'Kd17'], [-1860, -362, 'Kd4']] },
  { id: 'gunesli', name: 'Güneşlibahçe Sokak', region: 'kadikoy', ...LANE, surface: 'cobble', walk: 2.6, mix: [['old', 5], ['commercial', 2]], shops: 1, trees: [],
    pts: [[-1736, -455, 'Kd16'], [-1802, -480, 'Kd18'], [-1876, -506, 'Kd6']] },

  // ------------------------------------------------------------------ Harem and Üsküdar
  { id: 'harem-sahil', name: 'Harem Sahil Yolu', region: 'uskudar', ...SHORE, fronts: 'right', mix: [['old', 3], ['renovated', 3], ['commercial', 2]], floors: [4, 6], shops: 0.6, trees: PLANE,
    pts: [[-1882, -634, 'X13'], [-1894, -706, 'Us1'], [-1912, -780], [-1928, -852, 'Us2'], [-1940, -924], [-1940, -996, 'Us3'], [-1926, -1085, 'Us4'], [-1897, -1163, 'Us5'], [-1881, -1207, 'X14']] },
  { id: 'tibbiye', name: 'Tıbbiye Caddesi', region: 'uskudar', ...MAIN, mix: [['old', 4], ['renovated', 4], ['commercial', 1]], shops: 0.5, trees: PLANE,
    pts: [[-1692, -503, 'Kd12'], [-1704, -570], [-1718, -640, 'Us6'], [-1732, -712], [-1748, -784, 'Us7'], [-1768, -856], [-1790, -925, 'Us8'], [-1822, -995], [-1846, -1067, 'Us9']] },
  { id: 'ayrilik', name: 'Ayrılık Çeşmesi Sokak', region: 'uskudar', ...SIDE, mix: [['old', 5], ['renovated', 2]], shops: 0.25, trees: SMALL,
    pts: [[-1718, -640, 'Us6'], [-1776, -661], [-1836, -684], [-1894, -706, 'Us1']] },
  { id: 'kisla', name: 'Kışla Caddesi', region: 'uskudar', ...SIDE, mix: [['old', 4], ['renovated', 3]], shops: 0.3, trees: SMALL,
    pts: [[-1748, -784, 'Us7'], [-1808, -806], [-1868, -829], [-1928, -852, 'Us2']] },
  { id: 'salacak', name: 'Salacak Yokuşu', region: 'uskudar', ...SIDE, surface: 'cobble', mix: [['old', 5], ['seaside', 3]], shops: 0.3, trees: SMALL,
    pts: [[-1790, -925, 'Us8'], [-1842, -940], [-1892, -968], [-1940, -996, 'Us3']] },
  { id: 'kopruyolu', name: 'Boğaz Köprüsü Yolu', region: 'uskudar', ...BLVD, mix: [['commercial', 3], ['modern', 3], ['renovated', 3]], shops: 0.7, trees: PLANE,
    pts: [[-1926, -1085, 'Us4'], [-1846, -1067, 'Us9'], [-1770, -1055, 'Us10'], [-1690, -1064], [-1640, -1112], [-1610, -1180, 'Us11'], [-1588, -1252, 'X15']] },
  { id: 'selmanipak', name: 'Selmani Pak Caddesi', region: 'uskudar', ...MAIN, mix: [['old', 5], ['commercial', 2], ['renovated', 2]], shops: 0.8, trees: PLANE,
    pts: [[-1897, -1163, 'Us5'], [-1832, -1149], [-1766, -1143, 'Us12'], [-1688, -1158], [-1610, -1180, 'Us11']] },
  { id: 'pasalimani', name: 'Paşalimanı Yokuşu', region: 'uskudar', ...SIDE, surface: 'cobble', mix: [['old', 4], ['seaside', 3]], shops: 0.3, trees: SMALL,
    pts: [[-1866, -1250, 'Us13'], [-1808, -1238], [-1750, -1230, 'Us14']] },

  // ------------------------------------------------------------------ Kuzguncuk and Beylerbeyi
  { id: 'yaliboyu', name: 'Yalıboyu Caddesi', region: 'beylerbeyi', ...SIDE, speed: 9.5, rank: 1, walk: 2.8, fronts: 'both', mix: [['seaside', 1]], floors: [2, 3], shops: 0.3, trees: ['tree_plane'],
    pts: [[-1881, -1207, 'X14'], [-1866, -1250, 'Us13'], [-1838, -1322, 'By1'], [-1806, -1400], [-1770, -1478, 'By2'], [-1742, -1560], [-1716, -1640, 'By3'], [-1676, -1748, 'By4'], [-1650, -1804], [-1622, -1862, 'XC']] },
  { id: 'abdullahaga', name: 'Abdullahağa Caddesi', region: 'beylerbeyi', ...SIDE, mix: [['old', 3], ['seaside', 3], ['renovated', 2]], floors: [3, 5], shops: 0.35, trees: SMALL,
    pts: [[-1770, -1055, 'Us10'], [-1766, -1143, 'Us12'], [-1750, -1230, 'Us14'], [-1738, -1322, 'By5'], [-1715, -1394], [-1688, -1462, 'By6'], [-1676, -1546], [-1640, -1632, 'By7'], [-1616, -1692], [-1590, -1748, 'By11']] },
  { id: 'icadiye', name: 'İcadiye Caddesi', region: 'beylerbeyi', ...LANE, surface: 'cobble', walk: 2.6, mix: [['old', 3], ['seaside', 4]], floors: [3, 4], shops: 0.6, trees: SMALL,
    pts: [[-1838, -1322, 'By1'], [-1788, -1324], [-1738, -1322, 'By5'], [-1654, -1322], [-1570, -1326, 'By8']] },
  { id: 'beylerbeyi-yokus', name: 'Beylerbeyi Yokuşu', region: 'beylerbeyi', ...LANE, surface: 'cobble', mix: [['seaside', 4], ['old', 3]], floors: [2, 4], shops: 0.3, trees: SMALL,
    pts: [[-1770, -1478, 'By2'], [-1729, -1471], [-1688, -1462, 'By6'], [-1620, -1438], [-1552, -1414, 'By9']] },
  { id: 'kupluce', name: 'Küplüce Yokuşu', region: 'beylerbeyi', ...LANE, surface: 'cobble', mix: [['seaside', 4], ['old', 3]], floors: [2, 4], shops: 0.2, trees: SMALL,
    pts: [[-1716, -1640, 'By3'], [-1678, -1637], [-1640, -1632, 'By7'], [-1580, -1612], [-1520, -1590, 'By10']] },
  { id: 'altunizade', name: 'Boğaz Köprüsü Yolu', region: 'beylerbeyi', ...BLVD, mix: [['modern', 3], ['renovated', 3], ['commercial', 1]], floors: [4, 7], shops: 0.4, trees: PLANE,
    pts: [[-1588, -1252, 'X15'], [-1570, -1326, 'By8'], [-1552, -1414, 'By9'], [-1535.5, -1499.4, 'By12'], [-1520, -1590, 'By10'], [-1524, -1656], [-1548, -1712], [-1590, -1748, 'By11'], [-1632, -1754], [-1676, -1748, 'By4']] },
  { id: 'kopru-asya', name: 'Köprü Bağlantı Yolu', region: 'beylerbeyi', lanes: 6, laneW: 3.4, median: 1.6, park: 0, walk: 1.6, speed: 16, rank: 0, fronts: 'none', trees: [],
    pts: [[-1596, -1517, 'BA'], [-1535.5, -1499.4, 'By12'], [-1488, -1485.5], [-1440, -1471.5, 'XA']] },
];

export const ANATOLIA_SIGNALS: readonly string[] = ['Ka1', 'Ka2', 'Ka3', 'Ka4', 'Ka5', 'Ka6', 'Ka7', 'Ka8', 'Ka10', 'Ka11', 'Ka12', 'Ma1', 'Ma2', 'Ma3', 'Ma5', 'Ma7', 'Ma8', 'Ma9', 'Bo1', 'Bo2', 'Bo3', 'Bo5', 'Bo7', 'Bo8', 'Bo9',
  'Kd2', 'Kd5', 'Kd7', 'Kd9', 'Kd11', 'Kd12', 'Kd13', 'Us1', 'Us2', 'Us4', 'Us9', 'Us11', 'By8', 'By9', 'By12'];

/** Shore of Anatolia west of Pendik, from (-420, 172) westwards and then north up the Bosphorus. plan-v2.ts joins it to V1_COAST. */
export const ANATOLIA_COAST: readonly V2[] = [
  // Kartal with its small pier
  [-480, 170], [-532, 166], [-538, 188], [-586, 186], [-588, 162], [-660, 149], [-740, 131], [-812, 113], [-850, 113],
  // Maltepe fill park
  [-882, 142], [-922, 172], [-985, 185], [-1055, 177], [-1112, 150], [-1158, 108], [-1192, 58], [-1216, 8], [-1242, -28], [-1290, -52], [-1360, -78],
  // Bostancı pier
  [-1400, -92], [-1392, -64], [-1452, -78], [-1464, -112], [-1512, -138], [-1566, -160],
  // Kalamış bay, Moda
  [-1604, -182], [-1640, -200], [-1676, -203], [-1706, -192], [-1748, -182], [-1798, -198], [-1846, -236], [-1882, -288], [-1904, -340], [-1914, -388],
  // Kadıköy ferry square, Haydarpaşa quay
  [-1944, -400], [-1950, -496], [-1922, -516], [-1924, -556], [-1996, -564], [-2006, -650], [-1936, -664],
  // Harem, Salacak
  [-1936, -716], [-1954, -788], [-1970, -860], [-1984, -930], [-1990, -1000],
  // Üsküdar square, Paşalimanı, Kuzguncuk
  [-1998, -1036], [-2004, -1116], [-1966, -1148], [-1938, -1190], [-1910, -1250], [-1880, -1332], [-1846, -1412], [-1812, -1490], [-1788, -1548], [-1778, -1572],
  // Beylerbeyi palace quay
  [-1800, -1588], [-1806, -1652], [-1758, -1674], [-1722, -1738], [-1700, -1794], [-1668, -1872], [-1630, -1980], [-1570, -2200],
];

const circle = (x: number, z: number, r: number): readonly [number, number, number] => [x, z, r];
export const ANATOLIA_AREAS: readonly Area[] = [
  // ---- Kartal shore
  { id: 'ka-iskele', mat: 'promenade', poly: [[-592, 106], [-534, 109], [-534, 190], [-590, 188]], keepOut: true },
  { id: 'ka-cycle', mat: 'cycle', path: [[-418, 137], [-480, 135], [-534, 130]], width: 2.6 },
  { id: 'ka-cycle2', mat: 'cycle', path: [[-592, 122], [-690, 106], [-780, 84], [-842, 66], [-880, 60]], width: 2.6 },
  { id: 'ka-prom', mat: 'promenade', path: [[-428, 161], [-480, 159], [-534, 155]], width: 24 },
  { id: 'ka-prom2', mat: 'promenade', path: [[-592, 150], [-658, 138], [-738, 120], [-812, 102], [-852, 101]], width: 22 },
  { id: 'ka-otopark', mat: 'asphalt2', poly: [[-518, 109], [-440, 112], [-440, 130], [-518, 127]], keepOut: true },
  { id: 'ka-cay', mat: 'promenade', poly: [[-700, 92], [-650, 100], [-654, 120], [-704, 112]], keepOut: true },
  // ---- Kartal inland
  { id: 'ka-meydan', mat: 'promenade', poly: [[-614, 28], [-576, 33], [-576, 78], [-614, 73]], keepOut: true },
  { id: 'ka-kuleler', mat: 'promenade', poly: [[-688, -80], [-582, -65], [-585, -173], [-688, -188]], keepOut: true },
  { id: 'ka-park-yol', mat: 'paving', path: [[-462, -20], [-440, -28], [-420, -52], [-416, -96], [-424, -132]], width: 3 },
  { id: 'ka-park-yol2', mat: 'paving', path: [[-440, -28], [-416, 4], [-418, 48]], width: 3 },
  { id: 'ka-oyun', mat: 'cycle', circle: circle(-432, -76, 9) },
  { id: 'ka-park', mat: 'grass', poly: [[-458, -142], [-392, -142], [-392, 66], [-452, 66], [-458, -20]], keepOut: true },
  // ---- Maltepe park (earlier entries win: courts, then paths, then lawn)
  { id: 'ma-otopark', mat: 'asphalt2', poly: [[-968, 28], [-898, 48], [-903, 68], [-973, 48]], keepOut: true },
  { id: 'ma-basket', mat: 'cycle', poly: [[-1130, 2], [-1100, 12], [-1106, 31], [-1136, 21]], keepOut: true },
  { id: 'ma-basket2', mat: 'cycle', poly: [[-1140, 34], [-1110, 44], [-1116, 63], [-1146, 53]], keepOut: true },
  { id: 'ma-meydan', mat: 'promenade', poly: [[-1052, 2], [-1012, 14], [-1026, 60], [-1066, 48]], keepOut: true },
  { id: 'ma-pist', mat: 'cycle', path: [[-934, 90], [-912, 96], [-905, 118], [-917, 136], [-974, 153], [-996, 146], [-1003, 124], [-991, 107], [-934, 90]], width: 5 },
  { id: 'ma-kaykay', mat: 'concrete', circle: circle(-1088, 88, 17) },
  { id: 'ma-cycle', mat: 'cycle', path: [[-880, 60], [-892, 96], [-900, 136], [-932, 160], [-985, 171], [-1048, 164], [-1100, 139], [-1144, 100], [-1176, 52], [-1200, 4], [-1226, -38], [-1246, -62]], width: 2.6 },
  { id: 'ma-yol1', mat: 'paving', path: [[-1040, 48], [-1052, 100], [-1064, 158]], width: 5 },
  { id: 'ma-yol2', mat: 'paving', path: [[-935, 62], [-960, 78], [-1052, 100], [-1088, 88], [-1144, 100]], width: 3.4 },
  { id: 'ma-prom', mat: 'promenade', path: [[-856, 101], [-880, 128], [-924, 160], [-985, 173.5], [-1052, 166], [-1106, 140], [-1149, 101], [-1182, 53], [-1206, 4], [-1234, -38], [-1288, -64]], width: 20 },
  { id: 'ma-park', mat: 'grass', poly: [[-884, 40], [-946, 18], [-1066, -18], [-1186, -57], [-1246, -78], [-1290, -62], [-1236, -30], [-1186, 56], [-1108, 146], [-985, 181], [-922, 168], [-852, 108]], keepOut: true },
  // ---- Bostancı
  { id: 'bo-iskele', mat: 'promenade', poly: [[-1390, -128], [-1470, -160], [-1478, -120], [-1458, -70], [-1386, -58]], keepOut: true },
  { id: 'bo-dolmus', mat: 'asphalt2', poly: [[-1318, -96], [-1372, -118], [-1366, -100], [-1318, -82]], keepOut: true },
  { id: 'bo-prom', mat: 'promenade', path: [[-1288, -64], [-1358, -90], [-1400, -104]], width: 16 },
  { id: 'bo-prom2', mat: 'promenade', path: [[-1466, -124], [-1508, -150], [-1562, -172], [-1602, -193], [-1640, -211], [-1678, -214]], width: 20 },
  { id: 'bo-park', mat: 'grass', poly: [[-1480, -154], [-1512, -168], [-1558, -186], [-1602, -206], [-1640, -222], [-1668, -238], [-1600, -218], [-1512, -184], [-1476, -168]], keepOut: true },
  // ---- Kadıköy: Moda
  { id: 'kd-cay', mat: 'promenade', poly: [[-1756, -196], [-1800, -210], [-1792, -240], [-1752, -230]], keepOut: true },
  { id: 'kd-moda-prom', mat: 'promenade', path: [[-1678, -214], [-1708, -203], [-1748, -193], [-1794, -208], [-1838, -244], [-1872, -293], [-1893, -343], [-1903, -390]], width: 18 },
  { id: 'kd-moda-park', mat: 'grass', poly: [[-1680, -240], [-1700, -206], [-1748, -190], [-1796, -204], [-1842, -240], [-1878, -290], [-1900, -345], [-1880, -350], [-1862, -310], [-1832, -276], [-1784, -246], [-1730, -236]], keepOut: true },
  { id: 'kd-altiyol', mat: 'promenade', poly: [[-1720, -381], [-1700, -373], [-1701, -357], [-1721, -361]], keepOut: true },
  { id: 'kd-meydan', mat: 'promenade', poly: [[-1880, -388], [-1950, -394], [-1956, -500], [-1888, -520]], keepOut: true },
  { id: 'kd-otobus', mat: 'asphalt2', poly: [[-1890, -526], [-1920, -518], [-1922, -554], [-1892, -562]], keepOut: true },
  { id: 'kd-gar', mat: 'promenade', poly: [[-1890, -566], [-2010, -558], [-2012, -656], [-1894, -668]], keepOut: true },
  { id: 'kd-yogurtcu', mat: 'grass', poly: [[-1562, -350], [-1636, -376], [-1630, -466], [-1604, -454], [-1564, -438]], keepOut: true },
  // ---- Harem, Selimiye, Salacak
  { id: 'us-otogar', mat: 'asphalt2', poly: [[-1904, -676], [-1934, -676], [-1934, -714], [-1908, -714]], keepOut: true },
  { id: 'us-kisla-yol', mat: 'asphalt2', poly: [[-1834.5, -684], [-1821.5, -684], [-1819.5, -730], [-1832.5, -730]], keepOut: true },
  { id: 'us-kisla', mat: 'grass', poly: [[-1758, -696], [-1882, -742], [-1902, -818], [-1770, -770]], keepOut: true },
  { id: 'us-salacak', mat: 'promenade', path: [[-1928, -722], [-1944, -790], [-1959, -862], [-1973, -932], [-1979, -1002]], width: 20 },
  // ---- Üsküdar
  { id: 'us-meydan', mat: 'promenade', poly: [[-1950, -1010], [-1998, -1010], [-2010, -1120], [-1966, -1156], [-1922, -1134], [-1940, -1080]], keepOut: true },
  { id: 'us-cami', mat: 'marble', poly: [[-1900, -1092], [-1850, -1081], [-1842, -1133], [-1882, -1142]], keepOut: true },
  { id: 'us-koru', mat: 'grass', poly: [[-1838, -1262], [-1770, -1250], [-1758, -1304], [-1812, -1308]], keepOut: true },
  { id: 'us-prom', mat: 'promenade', path: [[-1958, -1150], [-1928, -1192], [-1902, -1246]], width: 16 },
  // ---- Beylerbeyi
  { id: 'by-iskele', mat: 'promenade', poly: [[-1782, -1464], [-1830, -1458], [-1808, -1504], [-1772, -1494]], keepOut: true },
  { id: 'by-saray', mat: 'marble', poly: [[-1752, -1598], [-1792, -1594], [-1798, -1646], [-1740, -1650]], keepOut: true },
  { id: 'by-bahce', mat: 'grass', poly: [[-1732, -1572], [-1782, -1572], [-1806, -1588], [-1812, -1656], [-1756, -1680], [-1716, -1676], [-1730, -1644], [-1744, -1610]], keepOut: true },
  { id: 'by-kopru-alti', mat: 'grass', path: [[-1596, -1517], [-1790, -1573.6]], width: 36, keepOut: true },
  // ---- Railway: V1 tracks at z = -218 continue behind the Ankara road and enter a tunnel at Ayrılık Çeşmesi
  { id: 'rail-w', mat: 'soil', path: [[-384, -218], [-440, -223], [-570, -235], [-702, -254], [-834, -283], [-962, -318], [-1088, -351], [-1212, -386], [-1340, -425], [-1464, -466], [-1546, -496], [-1606, -520]], width: 14, keepOut: true },
];

export const ANATOLIA_DRIVES: readonly Drive[] = [
  { a: [-500, 97], b: [-500, 118], hw: 5 }, { a: [-930, 7], b: [-934, 44], hw: 5 }, { a: [-1345, -131], b: [-1340, -108], hw: 5 },
  { a: [-1878, -540], b: [-1902, -540], hw: 6 }, { a: [-1896, -692], b: [-1918, -692], hw: 6 }, { a: [-1828, -686], b: [-1826, -724], hw: 5 },
];

export const ANATOLIA_BUS: readonly BusStop[] = [
  { name: 'Kartal Sahil', a: 'Ka1', b: 'Ka2', t: 0.5, side: 1 }, { name: 'Kartal Meydan', a: 'Ka14', b: 'Ka10', t: 0.5, side: 1 }, { name: 'Kartal Kuleleri', a: 'Ka6', b: 'Ka7', t: 0.5, side: 1 },
  { name: 'Maltepe Parkı', a: 'Ma1', b: 'Ma2', t: 0.55, side: -1 }, { name: 'Maltepe Çarşı', a: 'Ma5', b: 'Ma6', t: 0.45, side: 1 }, { name: 'Maltepe Ankara Asfaltı', a: 'Ma7', b: 'Ma8', t: 0.5, side: 1 },
  { name: 'Bostancı İskele', a: 'Bo1', b: 'Bo2', t: 0.5, side: -1 }, { name: 'Bostancı Köprüsü', a: 'Bo5', b: 'Bo8', t: 0.5, side: 1 }, { name: 'Suadiye', a: 'Bo5', b: 'Bo6', t: 0.5, side: 1 },
  { name: 'Moda', a: 'Kd1', b: 'Kd2', t: 0.5, side: 1 }, { name: 'Altıyol', a: 'Kd8', b: 'Kd9', t: 0.5, side: 1 }, { name: 'Kadıköy Rıhtım', a: 'Kd5', b: 'Kd6', t: 0.5, side: -1 }, { name: 'Haydarpaşa', a: 'Kd7', b: 'X13', t: 0.5, side: -1 },
  { name: 'Harem', a: 'X13', b: 'Us1', t: 0.4, side: -1 }, { name: 'Selimiye', a: 'Us6', b: 'Us7', t: 0.5, side: 1 }, { name: 'Salacak', a: 'Us2', b: 'Us3', t: 0.5, side: -1 }, { name: 'Üsküdar Meydanı', a: 'Us3', b: 'Us4', t: 0.5, side: -1 }, { name: 'Bağlarbaşı', a: 'Us10', b: 'Us11', t: 0.5, side: 1 },
  { name: 'Köprü Girişi', a: 'By8', b: 'By9', t: 0.5, side: 1 },
];

export const ANATOLIA_LANDMARKS: readonly Landmark[] = [
  { id: 'kartal-iskele', kind: 'pier', name: 'Kartal İskelesi', region: 'kartal', x: -562, z: 174, yaw: 0, foot: [30, 11], height: 8, note: 'Small ferry terminal, variant of the V1 terminal; ferry berth on the south side' },
  { id: 'kartal-kule-1', kind: 'tower', name: 'Kartal Kuleleri', region: 'kartal', x: -610, z: -92, yaw: 0.12, foot: [26, 26], height: 96, note: 'Residential tower, 28 floors, glass and light concrete, rounded balcony slabs; visible from the whole Marmara shore' },
  { id: 'kartal-kule-2', kind: 'tower', name: 'Kartal Kuleleri', region: 'kartal', x: -660, z: -110, yaw: 0.12, foot: [26, 26], height: 118, note: 'Second tower, 34 floors' },
  { id: 'kartal-kule-3', kind: 'tower', name: 'Kartal Kuleleri', region: 'kartal', x: -616, z: -148, yaw: 0.12, foot: [26, 26], height: 82, note: 'Third tower, 24 floors' },
  { id: 'kartal-avm', kind: 'mall', name: 'Kartal Çarşı Merkezi', region: 'kartal', x: -662, z: -160, yaw: 0.13, foot: [38, 26], height: 14, note: 'Two-storey shopping podium with glass front to the plaza' },
  { id: 'kartal-anit', kind: 'statue', name: 'Kartal Meydanı Anıtı', region: 'kartal', x: -595, z: 52, yaw: 0, foot: [5, 5], height: 8, note: 'Abstract bronze eagle on a stone plinth, fountain ring, flag poles' },
  { id: 'maltepe-saha', kind: 'pitch', name: 'Maltepe Sahil Sahası', region: 'maltepe', x: -954, z: 121, yaw: 0.29, foot: [74, 44], height: 9, note: 'Football pitch inside the running track (area ma-pist), low stand, four floodlight masts' },
  { id: 'maltepe-sahne', kind: 'stage', name: 'Maltepe Etkinlik Alanı', region: 'maltepe', x: -1039, z: 31, yaw: 0.29, foot: [24, 10], height: 9, note: 'Open stage with steel roof on the event plaza' },
  { id: 'maltepe-kaykay', kind: 'skatepark', name: 'Kaykay Parkı', region: 'maltepe', x: -1088, z: 88, yaw: 0, foot: [26, 26], height: 2.5, note: 'Concrete ramps and rails' },
  { id: 'maltepe-fener', kind: 'lighthouse', name: 'Maltepe Feneri', region: 'maltepe', x: -1008, z: 176, yaw: 0, foot: [5, 5], height: 12, note: 'White harbour light at the outer corner of the fill' },
  { id: 'bostanci-iskele', kind: 'pier', name: 'Bostancı İskelesi', region: 'bostanci', x: -1425, z: -89, yaw: 0.23, foot: [34, 11], height: 9, note: 'Historic-style ferry terminal with tiled panels, two berths' },
  { id: 'haydarpasa', kind: 'station', name: 'Haydarpaşa Garı', region: 'kadikoy', x: -1958, z: -610, yaw: -1.48, foot: [62, 34], height: 34, note: 'Neo-Renaissance station on its own quay: U-shaped plan, steep slate roof, two round corner towers with cones, broad steps to the water; front faces the sea (west)' },
  { id: 'kadikoy-iskele', kind: 'pier', name: 'Kadıköy İskelesi', region: 'kadikoy', x: -1936, z: -448, yaw: -1.52, foot: [40, 12], height: 9, note: 'Low terminal with tiles and wooden eaves along the quay, ferry berths to the west' },
  { id: 'kadikoy-boga', kind: 'statue', name: 'Altıyol Boğası', region: 'kadikoy', x: -1710.5, z: -369, yaw: -2.3, foot: [4, 2.4], height: 3.2, note: 'Own design: bronze bull standing on a low granite block, head raised (not a copy of the real statue)' },
  { id: 'moda-cay', kind: 'teagarden', name: 'Moda Çay Bahçesi', region: 'kadikoy', x: -1775, z: -219, yaw: 0.2, foot: [38, 22], height: 4, note: 'Terrace under pine trees, kiosk, tables with sea view towards the historic peninsula' },
  { id: 'kiz-kulesi', kind: 'maiden', name: 'Kız Kulesi', region: 'uskudar', x: -2086, z: -965, yaw: 1.57, foot: [16, 14], height: 23, on: 'sea', note: 'Small white tower with lantern gallery and lead cone on a walled islet, low battlement building around it, landing stage to the east' },
  { id: 'selimiye', kind: 'barracks', name: 'Selimiye Kışlası', region: 'uskudar', x: -1826, z: -748, yaw: 1.21, foot: [44, 92], height: 30, note: 'Long yellow-stone block of three storeys round a courtyard with four corner towers with spires' },
  { id: 'uskudar-iskele', kind: 'pier', name: 'Üsküdar İskelesi', region: 'uskudar', x: -1990, z: -1076, yaw: -1.5, foot: [36, 11], height: 8, note: 'Ferry terminal on the west side of the square' },
  { id: 'uskudar-cami', kind: 'mosque', name: 'Meydan Camii', region: 'uskudar', x: -1868, z: -1112, yaw: 2.78, foot: [30, 36], height: 38, note: 'V1 mosque generator on a raised terrace, two minarets, porch towards the square; prayer axis to the south-east' },
  { id: 'uskudar-cesme', kind: 'fountain', name: 'Meydan Çeşmesi', region: 'uskudar', x: -1968, z: -1078, yaw: 0, foot: [8, 8], height: 8, note: 'Square Ottoman fountain house with wide eaves' },
  { id: 'beylerbeyi-saray', kind: 'palace', name: 'Beylerbeyi Sarayı', region: 'beylerbeyi', x: -1772, z: -1622, yaw: -1.47, foot: [46, 24], height: 15, note: 'White marble palace, two storeys, high windows, sea stairs; two small tent-roofed kiosks at the quay corners' },
  { id: 'beylerbeyi-iskele', kind: 'pier', name: 'Beylerbeyi İskelesi', region: 'beylerbeyi', x: -1804, z: -1476, yaw: -1.3, foot: [16, 8], height: 7, note: 'Small wooden pier building with plane tree square' },
  { id: 'kule-asya', kind: 'bridge-tower', name: 'Köprü Asya Kulesi', region: 'beylerbeyi', x: -1774.6, z: -1569.5, yaw: -1.855, foot: [32, 7], height: 92, on: 'air', note: 'Portal tower: two tapered steel legs outside the deck (centres ±14.6 m across), two cross beams above and one below the deck' },
];

export const ANATOLIA_VIEWS = [
  { id: 'v-maltepe', name: 'Maltepe Feneri', x: -1004, z: 168, yaw: 0 }, { id: 'v-moda', name: 'Moda Burnu', x: -1806, z: -212, yaw: -1.1 }, { id: 'v-salacak', name: 'Kız Kulesi Manzarası', x: -1978, z: -965, yaw: -1.571 },
  { id: 'v-uskudar', name: 'Üsküdar Sahili', x: -1992, z: -1040, yaw: -1.9 }, { id: 'v-beylerbeyi', name: 'Köprü Altı', x: -1796, z: -1520, yaw: -2.4 },
] as const;

/** Land side of the playable area, from the railway in Pendik west, north and up to the Bosphorus. */
export const ANATOLIA_WALL: readonly V2[] = [
  [258, 230], [258, -212], [-384, -212], [-440, -215], [-570, -227], [-702, -246], [-834, -275], [-962, -310], [-1088, -343], [-1212, -378], [-1340, -417], [-1464, -458], [-1546, -488], [-1600, -512], [-1650, -528],
  [-1662, -580], [-1676, -650], [-1690, -722], [-1706, -794], [-1726, -866], [-1742, -920], [-1750, -996], [-1680, -1022], [-1612, -1082], [-1572, -1166], [-1548, -1244], [-1528, -1328], [-1508, -1416], [-1494, -1464], [-1460, -1452], [-1450, -1500], [-1484, -1524],
  [-1478, -1596], [-1484, -1668], [-1516, -1738], [-1574, -1806], [-1636, -1815], [-1604, -1842], [-1630, -1854], [-1720, -1890],
];
