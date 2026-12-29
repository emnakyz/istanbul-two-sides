/** Canvas-drawn atlases: shop signs, blade signs, windows with curtains, shop interiors, road signs. All original. */
import { INTERIORS, ROOM, ROOM_GRID, type ShopKind } from './interiors';
import * as THREE from 'three';
import { Rng } from '../core/rng';
import { DESTINATIONS, ROADS, TUNNEL_SIGNS } from './plan';

export type UV = readonly [number, number, number, number]; // u0 v0 u1 v1
export type { ShopKind };
interface Shop { name: string; sub: string; bg: string; fg: string; kind: ShopKind; font?: string; }
const F1 = '"Arial Black", "Segoe UI Black", Arial', F2 = 'Georgia, "Times New Roman"', F3 = '"Segoe Script", "Brush Script MT", cursive', F4 = '"Trebuchet MS", "Segoe UI"', F5 = 'Impact, "Arial Narrow"';
export const SHOPS: readonly Shop[] = [
  { name: 'MARMARA MARKET', sub: 'Gıda • Manav • Şarküteri', bg: '#c4161c', fg: '#fff', kind: 'market' }, { name: 'YILDIZ FIRINI', sub: '1974’ten beri taş fırın', bg: '#5b2f14', fg: '#ffd98a', kind: 'bakery', font: F2 },
  { name: 'MARMARA ECZANESİ', sub: 'Ecz. Selin Aktaş', bg: '#f4f6f5', fg: '#c01820', kind: 'pharmacy' }, { name: 'KÖŞE LOKANTASI', sub: 'Ev yemekleri • Çorba • Pilav', bg: '#8c1b12', fg: '#fff3d6', kind: 'food', font: F2 },
  { name: 'ÇINAR KIRAATHANESİ', sub: 'Çay • Oralet • Okey', bg: '#17442d', fg: '#f3e7c3', kind: 'cafe', font: F2 }, { name: 'İSTANBUL OTO', sub: 'Alım • Satım • Kiralama', bg: '#0f2f66', fg: '#fff', kind: 'office', font: F5 },
  { name: 'SAHİL BALIKÇISI', sub: 'Günlük taze balık', bg: '#0d5c86', fg: '#fff', kind: 'fish' }, { name: 'GÜVEN OTO SERVİS', sub: 'Mekanik • Elektrik • Lastik', bg: '#f2b705', fg: '#171717', kind: 'hardware', font: F5 },
  { name: 'Şekerci Nuri Usta', sub: 'Lokum • Baklava • Akide', bg: '#6a1038', fg: '#ffd9a0', kind: 'sweets', font: F3 }, { name: 'KUAFÖR AYŞEGÜL', sub: 'Bayan kuaförü', bg: '#2b2130', fg: '#f3b3cf', kind: 'barber', font: F4 },
  { name: 'ÖZLEM TUHAFİYE', sub: 'İplik • Düğme • Çeyiz', bg: '#e9e2cf', fg: '#7a2349', kind: 'clothes', font: F2 }, { name: 'BEREKET DÖNER', sub: 'Et döner • Tavuk döner', bg: '#d8391b', fg: '#ffe9b0', kind: 'doner' },
  { name: 'GÜNEŞ KIRTASİYE', sub: 'Okul • Ofis • Fotokopi', bg: '#ffce1f', fg: '#173a7a', kind: 'books' }, { name: 'HALK KASABI', sub: 'Günlük kesim dana • kuzu', bg: '#fbfbfb', fg: '#b3131b', kind: 'butcher' },
  { name: 'ÜÇLER NALBURİYE', sub: 'Hırdavat • Boya • Tesisat', bg: '#1f5f3b', fg: '#fff', kind: 'hardware', font: F5 }, { name: 'DENİZ OPTİK', sub: 'Gözlük • Lens', bg: '#10233f', fg: '#8fd0ff', kind: 'optics', font: F4 },
  { name: 'BÜYÜK İSKENDER PİDE', sub: 'Lahmacun • Pide • Kebap', bg: '#3c1410', fg: '#ffb545', kind: 'doner', font: F2 }, { name: 'TELEFONCU CAN', sub: 'Tamir • Kılıf • Aksesuar', bg: '#e8f1f8', fg: '#0b62a8', kind: 'phone', font: F4 },
  { name: 'ERKEK BERBERİ', sub: 'Salon Kemal', bg: '#f6f6f2', fg: '#1b2c63', kind: 'barber' }, { name: 'MODA ŞULE', sub: 'Tesettür • Abiye • Triko', bg: '#26201f', fg: '#e8c79a', kind: 'clothes', font: F2 },
  { name: 'AYDIN AYAKKABI', sub: 'Tamir ve satış', bg: '#74421b', fg: '#fff', kind: 'shoes' }, { name: 'KÖFTECİ YAŞAR', sub: '1968', bg: '#12100e', fg: '#f2ead8', kind: 'food', font: F2 },
  { name: 'ÇİÇEKÇİ GÜL', sub: 'Buket • Aranjman • Çelenk', bg: '#eaf3e3', fg: '#a01e55', kind: 'florist', font: F3 }, { name: 'EMLAK DÜNYASI', sub: 'Satılık • Kiralık', bg: '#0c6b63', fg: '#fff', kind: 'office' },
  { name: 'TEKEL 34', sub: 'Büfe • Kuruyemiş', bg: '#1a3f91', fg: '#fff', kind: 'market' }, { name: 'KURUYEMİŞ DÜNYASI', sub: 'Taze kavrulmuş', bg: '#a55a12', fg: '#fff4d8', kind: 'nuts' },
  { name: 'BEYAZ TEMİZLEME', sub: 'Kuru temizleme • Ütü', bg: '#e6f4fb', fg: '#1c5fa3', kind: 'cleaner', font: F4 }, { name: 'MAVİ KAFE', sub: 'Kahvaltı • Tatlı • Kahve', bg: '#1d3a52', fg: '#f7f1e3', kind: 'cafe', font: F3 },
  { name: 'HACI BABA TATLICISI', sub: 'Künefe • Kadayıf • Sütlaç', bg: '#7e5207', fg: '#fff0c4', kind: 'sweets', font: F2 }, { name: 'AKIN ELEKTRONİK', sub: 'TV • Uydu • Beyaz eşya servisi', bg: '#d9dde2', fg: '#1b1b1b', kind: 'electronics', font: F5 },
  { name: 'SİMİT DURAĞI', sub: 'Simit • Poğaça • Çay', bg: '#f0a81c', fg: '#4a1d05', kind: 'bakery' }, { name: 'ÇARŞI MOBİLYA', sub: 'Koltuk • Yatak odası', bg: '#3a3d42', fg: '#fff', kind: 'home' },
  { name: 'DR. DİŞ KLİNİĞİ', sub: 'Randevu ile', bg: '#fafcfd', fg: '#0a8f9c', kind: 'clinic', font: F4 }, { name: 'KİTAP KÖŞESİ', sub: 'Sahaf • Kitabevi', bg: '#33261c', fg: '#e8d8b9', kind: 'books', font: F2 },
  { name: 'ANADOLU HALI', sub: 'Halı • Kilim • Yıkama', bg: '#8f2320', fg: '#ffe0b3', kind: 'carpet' }, { name: 'KARDEŞLER MANAV', sub: 'Tarladan sofraya', bg: '#2d7a2b', fg: '#fff', kind: 'green' },
];
/** Shops of İstiklal Avenue only: the numbers of the others stay as they are. */
export const PERA: readonly Shop[] = [
  { name: 'PERA KİTABEVİ', sub: 'Kitap • Sahaf • Plak', bg: '#1d2b26', fg: '#e9d9ae', kind: 'books', font: F2 }, { name: 'Tünel Müzikevi', sub: 'Saz • Gitar • Plak', bg: '#5a1f16', fg: '#f6e3b8', kind: 'music', font: F3 },
  { name: 'BEYOĞLU LOKUMCUSU', sub: 'Lokum • Akide • Şerbet', bg: '#7a1f3a', fg: '#ffe2ad', kind: 'sweets', font: F2 }, { name: 'ISLAK HAMBURGER', sub: 'Taksim usulü • 24 saat', bg: '#c4210f', fg: '#fff2c9', kind: 'doner' },
  { name: 'İNCİ PROFİTEROL', sub: 'Pastane • Tatlı salonu', bg: '#f3ead6', fg: '#5a2d12', kind: 'sweets', font: F2 }, { name: 'YILDIZ SİNEMASI', sub: '3 salon • Bugün gösterimde', bg: '#14141c', fg: '#ffcf4a', kind: 'cinema', font: F5 },
  { name: 'CADDE GİYİM', sub: 'Kadın • Erkek • Çocuk', bg: '#ececea', fg: '#151515', kind: 'clothes', font: F4 }, { name: 'Rumeli Meyhanesi', sub: 'Meze • Balık • Canlı müzik', bg: '#123a4a', fg: '#f4ecd6', kind: 'food', font: F3 },
];
export const SPECIAL = ['DENİZ TAKSİ', 'SAHİL BÜFE', 'İSKELE', 'PENDİK İSTASYONU', 'MARMARA PETROL', 'SAHİL CAMİİ', 'BALIKÇI KAHVESİ', 'MARTI RESTORAN'] as const;
export const APTS = ['ÇINAR APT.', 'YILDIZ APT.', 'DENİZ APT.', 'HUZUR APT.', 'GÜNEŞ APT.', 'PAPATYA APT.', 'KARDEŞLER APT.', 'LALE APT.', 'ŞAFAK APT.', 'MARMARA APT.', 'GÜL APT.', 'IŞIK APT.'] as const;
export const BLADES = ['ECZANE', 'KUAFÖR', 'DÖNER', 'OTEL', 'BERBER', 'AVUKAT', 'DİŞÇİ', 'TERZİ', 'ÇAY EVİ', 'SÜRÜCÜ KURSU', 'EMLAK', 'KURS'] as const;

const canvas = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!];
};
const texture = (c: HTMLCanvasElement, aniso = 8): THREE.CanvasTexture => {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
};
const cell = (i: number, cols: number, rows: number, pad = 0.004): UV => {
  const c = i % cols, r = Math.floor(i / cols); return [(c + pad) / cols, 1 - (r + 1 - pad * 2) / rows, (c + 1 - pad) / cols, 1 - (r + pad * 2) / rows];
};
function fit(g: CanvasRenderingContext2D, s: string, font: string, size: number, max: number): void {
  let px = size; do { g.font = `${px}px ${font}`; px -= 2; } while (g.measureText(s).width > max && px > 10);
}

export const signUV = (i: number): UV => cell(i, 4, 16);
export const specialUV = (n: (typeof SPECIAL)[number]): UV => cell(SHOPS.length + SPECIAL.indexOf(n), 4, 16);
export const aptUV = (i: number): UV => cell(SHOPS.length + SPECIAL.length + i, 4, 16);
export const peraUV = (i: number): UV => cell(SHOPS.length + SPECIAL.length + APTS.length + i, 4, 16);
function shopSignAtlas(): HTMLCanvasElement {
  const [c, g] = canvas(4096, 2048), W = 1024, H = 128, rng = new Rng(5);
  const put = (i: number, bg: string, fg: string, name: string, sub: string, font: string): void => {
    const x = (i % 4) * W, y = Math.floor(i / 4) * H; g.save(); g.beginPath(); g.rect(x, y, W, H); g.clip();
    const gr = g.createLinearGradient(x, y, x, y + H); gr.addColorStop(0, shade(bg, 1.08)); gr.addColorStop(1, shade(bg, 0.86)); g.fillStyle = gr; g.fillRect(x, y, W, H);
    g.strokeStyle = shade(fg, 0.9); g.globalAlpha = 0.35; g.lineWidth = 3; g.strokeRect(x + 8, y + 8, W - 16, H - 16); g.globalAlpha = 1;
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    fit(g, name, font, sub ? 72 : 88, W - 120); g.fillText(name, x + W / 2, y + (sub ? 50 : 66));
    if (sub) { fit(g, sub, F4, 27, W - 160); g.globalAlpha = 0.85; g.fillText(sub, x + W / 2, y + 103); g.globalAlpha = 1; }
    for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(30,24,16,${rng.range(0.01, 0.05)})`; g.fillRect(x + rng.range(0, W), y, rng.range(1, 5), rng.range(10, H)); }
    g.restore();
  };
  SHOPS.forEach((s, i) => put(i, s.bg, s.fg, s.name, s.sub, s.font ?? F1));
  const sp: Record<(typeof SPECIAL)[number], [string, string, string]> = {
    'DENİZ TAKSİ': ['#f5c400', '#111111', 'Taksi durağı • 7/24'], 'SAHİL BÜFE': ['#0b6e8a', '#ffffff', 'Tost • Ayran • Gazete'], 'İSKELE': ['#0b2f5c', '#ffffff', 'Pendik – Yalova – Adalar'],
    'PENDİK İSTASYONU': ['#10233f', '#ffffff', 'Banliyö hattı'], 'MARMARA PETROL': ['#d61f26', '#ffffff', 'Benzin • Motorin • LPG'], 'SAHİL CAMİİ': ['#2d4a3a', '#f0e2b6', ''], 'BALIKÇI KAHVESİ': ['#254a63', '#f7ecd2', 'Çay bahçesi'], 'MARTI RESTORAN': ['#f3efe6', '#14405f', 'Balık • Meze • Manzara'],
  };
  SPECIAL.forEach((n, i) => put(SHOPS.length + i, sp[n][0], sp[n][1], n, sp[n][2], F1));
  APTS.forEach((n, i) => put(SHOPS.length + SPECIAL.length + i, i % 2 ? '#c9a45a' : '#2a2a2c', i % 2 ? '#2b1c08' : '#e9e3d2', n, '', F2));
  PERA.forEach((s, i) => put(SHOPS.length + SPECIAL.length + APTS.length + i, s.bg, s.fg, s.name, s.sub, s.font ?? F1));
  return c;
}
export const bladeUV = (i: number): UV => { const c = i % 6, r = Math.floor(i / 6); return [(c + 0.02) / 6, 1 - (r + 0.99) / 2, (c + 0.98) / 6, 1 - (r + 0.01) / 2]; };
function bladeAtlas(): HTMLCanvasElement {
  const [c, g] = canvas(1024, 1024), W = 1024 / 6, H = 512;
  const col = [['#ffffff', '#d01820'], ['#371d3b', '#ffc2dd'], ['#c62a16', '#ffe9a8'], ['#0c2b57', '#ffffff'], ['#f7f7f3', '#1c2f73'], ['#23312c', '#e6d9a8']];
  BLADES.forEach((n, i) => {
    const x = (i % 6) * W, y = Math.floor(i / 6) * H, [bg, fg] = col[i % 6]!; g.fillStyle = bg!; g.fillRect(x, y, W, H); g.strokeStyle = fg!; g.lineWidth = 6; g.strokeRect(x + 9, y + 9, W - 18, H - 18);
    g.save(); g.translate(x + W / 2, y + H / 2); g.rotate(-Math.PI / 2); g.fillStyle = fg!; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, n, F1, 92, H - 60); g.fillText(n, 0, 4); g.restore();
  });
  return c;
}
function shade(hex: string, k: number): string { const c = new THREE.Color(hex); c.multiplyScalar(k); return `#${c.getHexString()}`; }

/** 4×4 residential window interiors: tulle, curtains, blinds, dark rooms, plants. */
export const windowUV = (i: number): UV => cell(i % 16, 4, 4, 0.01);
/** The dark gap between the curtains of window 3: glass of public buildings. */
export const darkUV = ((): UV => { const [a, b, c, d] = windowUV(3); return [a + (c - a) * 0.33, b, a + (c - a) * 0.67, d]; })();
function windowAtlas(): HTMLCanvasElement {
  const S = 256, [c, g] = canvas(1024, 1024), r = new Rng(77);
  for (let i = 0; i < 16; i++) {
    const x = (i % 4) * S, y = Math.floor(i / 4) * S; g.save(); g.beginPath(); g.rect(x, y, S, S); g.clip(); g.translate(x, y);
    const warm = r.range(0, 1), gr = g.createLinearGradient(0, 0, 0, S); gr.addColorStop(0, `rgb(${30 + warm * 22},${32 + warm * 12},${38})`); gr.addColorStop(1, '#14161a'); g.fillStyle = gr; g.fillRect(0, 0, S, S);
    // hint of a room: back wall, door, picture
    g.fillStyle = `rgba(${110 + warm * 60},${100 + warm * 40},${90},0.25)`; g.fillRect(20, 60, 216, 130); g.fillStyle = 'rgba(20,14,10,0.5)'; g.fillRect(150, 80, 46, 110);
    const folds = (x0: number, x1: number, col: [number, number, number], a: number): void => { for (let p = x0; p < x1; p += 3) { const k = 0.8 + 0.2 * Math.sin(p * 0.33 + i) + r.range(-0.03, 0.03); g.fillStyle = `rgba(${col[0] * k},${col[1] * k},${col[2] * k},${a})`; g.fillRect(p, 0, 3, S); } };
    const t = i % 8;
    if (t === 0 || t === 5) folds(0, S, [226, 224, 216], 0.88);
    else if (t === 1) { folds(0, S, [222, 220, 212], 0.6); const cc: [number, number, number] = [[150, 60, 50], [90, 110, 90], [150, 130, 95]][i % 3] as [number, number, number]; folds(0, 60, cc, 1); folds(196, S, cc, 1); }
    else if (t === 2) { for (let q = 0; q < S * (i > 8 ? 0.6 : 0.95); q += 9) { g.fillStyle = q % 18 ? '#c9c4b6' : '#b3ae9f'; g.fillRect(0, q, S, 7); } }
    else if (t === 3) { folds(0, 78, [205, 200, 188], 0.95); folds(178, S, [205, 200, 188], 0.95); }
    else if (t === 4) { folds(0, S, [230, 228, 222], 0.42); for (let k = 0; k < 26; k++) { g.fillStyle = `rgba(${40 + r.range(0, 30)},${80 + r.range(0, 50)},40,0.9)`; g.beginPath(); g.ellipse(60 + r.range(-34, 34), 210 + r.range(-40, 20), 12, 5, r.range(0, 3), 0, 7); g.fill(); } }
    else if (t === 6) { g.fillStyle = '#d8d2c2'; g.fillRect(0, 0, S, S * 0.55); g.fillStyle = '#a9a291'; g.fillRect(0, S * 0.55, S, 6); }
    else folds(0, S, [236, 232, 222], 0.3);
    g.restore();
  }
  return c;
}
/** Room behind a window of w × h metres: a narrow window shows a part of it (`at` 0…1: which), behind a high one the whole room is larger. */
export const interiorUV = (k: ShopKind, w: number = ROOM.width, h: number = ROOM.height, at = 0.5): UV => {
  const [a, b, c, d] = cell(INTERIORS.indexOf(k), ...ROOM_GRID, 0.006), f = Math.min(1, w / ROOM.width / Math.max(1, h / ROOM.height)) * (c - a), x = a + (c - a - f) * at; return [x, b, x + f, b + (d - b) * Math.min(1, h / ROOM.height)];
};

/** Road signs, plates and painted markings on one transparent atlas (4×4). */
export const ROADSIGN = { stop: 0, yield: 1, noPark: 2, park: 3, ped: 4, limit50: 5, noEntry: 6, bus: 7, taxi: 8, info: 9, arrowS: 10, arrowSR: 11, arrowL: 12, manhole: 13, flag: 14, kiosk: 15 } as const;
export const roadSignUV = (k: keyof typeof ROADSIGN): UV => cell(ROADSIGN[k], 4, 4, 0.01);
export function roadSignAtlas(): THREE.CanvasTexture {
  const S = 512, [c, g] = canvas(2048, 2048);
  const at = (k: keyof typeof ROADSIGN, f: () => void): void => { const i = ROADSIGN[k]; g.save(); g.translate((i % 4) * S + S / 2, Math.floor(i / 4) * S + S / 2); f(); g.restore(); };
  const disc = (r: number, col: string): void => { g.fillStyle = col; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); };
  const txt = (s: string, px: number, col: string, y = 0, font = F1): void => { g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${px}px ${font}`; g.fillText(s, 0, y); };
  const ngon = (n: number, r: number, rot: number, col: string): void => { g.fillStyle = col; g.beginPath(); for (let i = 0; i < n; i++) { const a = rot + (i / n) * Math.PI * 2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); };
  at('stop', () => { ngon(8, 246, Math.PI / 8, '#fff'); ngon(8, 226, Math.PI / 8, '#c4161c'); txt('DUR', 170, '#fff', 8); });
  at('yield', () => { ngon(3, 250, Math.PI / 2, '#c4161c'); ngon(3, 160, Math.PI / 2, '#fff'); });
  at('noPark', () => { disc(240, '#c4161c'); disc(190, '#1c4fa0'); g.strokeStyle = '#c4161c'; g.lineWidth = 46; g.beginPath(); g.moveTo(-150, -150); g.lineTo(150, 150); g.stroke(); });
  at('park', () => { g.fillStyle = '#fff'; g.fillRect(-236, -236, 472, 472); g.fillStyle = '#1c4fa0'; g.fillRect(-222, -222, 444, 444); txt('P', 380, '#fff', 20); });
  at('ped', () => { g.fillStyle = '#fff'; g.fillRect(-236, -236, 472, 472); g.fillStyle = '#1c4fa0'; g.fillRect(-222, -222, 444, 444); ngon(3, 210, -Math.PI / 2, '#fff'); g.save(); g.translate(0, 30); g.fillStyle = '#111'; g.beginPath(); g.arc(4, -84, 20, 0, 7); g.fill(); g.lineWidth = 24; g.lineCap = 'round'; g.strokeStyle = '#111'; g.beginPath(); g.moveTo(2, -56); g.lineTo(-6, 8); g.lineTo(-40, 66); g.moveTo(-6, 8); g.lineTo(34, 62); g.moveTo(0, -44); g.lineTo(44, -8); g.moveTo(0, -44); g.lineTo(-40, -6); g.stroke(); g.restore(); });
  at('limit50', () => { disc(240, '#c4161c'); disc(186, '#fff'); txt('50', 220, '#111', 12); });
  at('noEntry', () => { disc(240, '#c4161c'); g.fillStyle = '#fff'; g.fillRect(-170, -36, 340, 72); });
  at('bus', () => { g.fillStyle = '#0c3f8c'; g.fillRect(-236, -236, 472, 472); txt('OTOBÜS', 100, '#fff', -140, F4); txt('DURAĞI', 100, '#fff', -20, F4); txt('16D • 17 • 132', 58, '#ffd34d', 130, F4); });
  at('taxi', () => { g.fillStyle = '#f5c400'; g.fillRect(-236, -236, 472, 472); g.fillStyle = '#111'; for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2 === 0) g.fillRect(-236 + i * 39.4, -236 + j * 39.4, 39.4, 39.4); txt('TAKSİ', 150, '#111', 40); });
  at('info', () => { g.fillStyle = '#0b5fae'; g.fillRect(-250, -250, 500, 500); g.strokeStyle = '#fff'; g.lineWidth = 8; g.strokeRect(-238, -238, 476, 476); txt('Sahil ↓', 78, '#fff', -140, F4); txt('İstasyon ↑', 78, '#fff', -20, F4); txt('Kartal ←', 78, '#fff', 100, F4); });
  const paint = 'rgba(236,234,226,0.92)';
  const arrow = (paths: [number, number][][], tips: [number, number, number][]): void => { g.strokeStyle = paint; g.fillStyle = paint; g.lineWidth = 44; for (const p of paths) { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); } for (const [x, y, a] of tips) { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, -90); g.lineTo(70, 30); g.lineTo(-70, 30); g.fill(); g.restore(); } };
  at('arrowS', () => arrow([[[0, 240], [0, -120]]], [[0, -150, 0]]));
  at('arrowSR', () => arrow([[[-40, 240], [-40, -120]], [[-40, 120], [90, 10]]], [[-40, -150, 0], [130, -20, 0.9]]));
  at('arrowL', () => arrow([[[40, 240], [40, 0], [-90, -110]]], [[-120, -136, -0.86]]));
  at('manhole', () => { disc(230, '#2e2d2b'); disc(214, '#4a4844'); g.strokeStyle = '#2c2b29'; g.lineWidth = 9; for (let i = -190; i <= 190; i += 38) { const h = Math.sqrt(214 * 214 - i * i); g.beginPath(); g.moveTo(i, -h); g.lineTo(i, h); g.moveTo(-h, i); g.lineTo(h, i); g.stroke(); } disc(60, '#3b3936'); txt('SU', 56, '#8a867d', 4); });
  at('flag', () => { g.fillStyle = '#e30a17'; g.fillRect(-256, -256, 512, 512); g.save(); g.scale(1, 1.5); g.fillStyle = '#fff'; g.beginPath(); g.arc(-60, 0, 85, 0, 7); g.fill(); g.fillStyle = '#e30a17'; g.beginPath(); g.arc(-40, 0, 68, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = Math.PI + (i * Math.PI) / 5, rr = i % 2 ? 16 : 42; g.lineTo(62 + Math.cos(a) * rr, Math.sin(a) * rr); } g.fill(); g.restore(); });
  at('kiosk', () => { g.fillStyle = '#efe9dc'; g.fillRect(-256, -256, 512, 512); g.fillStyle = '#23415e'; g.fillRect(-256, -256, 512, 90); txt('GAZETE • ÇAY', 62, '#fff', -208, F4); for (let i = 0; i < 12; i++) { g.fillStyle = ['#c0392b', '#e0a020', '#3f8f3a', '#2f6fb0'][i % 4]!; g.fillRect(-236 + (i % 6) * 80, -120 + Math.floor(i / 6) * 160, 66, 120); } });
  return texture(c);
}

/** Every lit sign, shop window and flat window of the city on one 4096² canvas; regions as in layers.ts. */
/** Boards of the new districts: place names on buildings and direction signs. The order is the position in the atlas. */
export const NAMES = ['KARTAL İSKELESİ', 'BOSTANCI İSKELESİ', 'KADIKÖY İSKELESİ', 'ÜSKÜDAR İSKELESİ', 'BEYLERBEYİ İSKELESİ', 'BEŞİKTAŞ İSKELESİ', 'KABATAŞ İSKELESİ', 'KARAKÖY İSKELESİ', 'HAYDARPAŞA', 'KARTAL ÇARŞI', 'KARAKÖY LİMANI', 'KABATAŞ FÜNİKÜLER', 'BOĞAZ STADYUMU', 'MEYDAN CAMİİ', 'ORTAKÖY CAMİİ', 'PENDİK ANADOLU LİSESİ', 'KIZ KULESİ', 'GALATA KULESİ', 'MODA ÇAY BAHÇESİ', 'KUMPİR', 'WAFFLE', 'KARTAL KULELERİ', 'EMİNÖNÜ İSKELESİ', 'MISIR ÇARŞISI', 'SİRKECİ GARI', 'TOPKAPI SARAYI', 'GÜLHANE PARKI', 'BALIK EKMEK', 'GALATA BALIKÇISI', 'HALİÇ LOKANTASI', 'MARTI KAHVE', 'TAKSİM CAMİİ', 'ATATÜRK KÜLTÜR MERKEZİ', 'GEZİ PARKI', 'TAKSİM METRO', 'TAKSİM FÜNİKÜLER', 'TÜNEL', 'GALATASARAY LİSESİ', 'ÇİÇEK PASAJI', 'OTEL',
  'LEVENT METRO', 'MASLAK METRO', 'ERGUVAN AVM', 'OTOPARK', 'LODOS KULESİ', 'KARAYEL PLAZA', 'POYRAZ KULESİ', 'KEŞİŞLEME PLAZA', 'YILDIZ KULESİ', 'SAMYELİ PLAZA', 'İMBAT KULELERİ', 'GÜNBATISI KULESİ', 'BORA KULESİ', 'KUZEY KÖPRÜSÜ', TUNNEL_SIGNS.portal] as const;
const TARGETS = [...new Set(Object.values(DESTINATIONS).flatMap((n) => Object.values(n).flat()))], BOARDS: readonly string[] = [...NAMES, '15 TEMMUZ ŞEHİTLER KÖPRÜSÜ', 'AVRUPA', 'ASYA', '↑', '←', '→', ...TARGETS], BC = 14, BR = 12;
export const boardUV = (n: string): UV => { const i = BOARDS.indexOf(n); if (i < 0) throw new Error(`no board "${n}"`); return cell(i, BC, BR, 0.006); };
/** Enamel plates below the boards, 20 × 7 small cells: street names, then house numbers, four to a cell. */
const STREETS = [...new Set(ROADS.map((r) => r.name))], SC = 20, SR = 7, S0 = 0.75; export const HOUSES = 48;
const small = (i: number, part: number, parts: number): UV => { const c = i % SC, r = Math.floor(i / SC), h = (1 - S0) / SR, v1 = 1 - S0 - r * h; return [(c + part / parts + 0.004) / SC, v1 - h * 0.97, (c + (part + 1) / parts - 0.004) / SC, v1 - h * 0.03]; };
const STREET_OF = new Map(ROADS.map((r) => [r.id, STREETS.indexOf(r.name)]));
export const streetUV = (road: string): UV => small(STREET_OF.get(road) ?? 0, 0, 1);
/** Odd numbers from 1. */
export const houseUV = (n: number): UV => small(STREETS.length + Math.floor((n % HOUSES) / 4), n % 4, 4);
function boardAtlas(): HTMLCanvasElement {
  const [c, g] = canvas(4096, 1024), W = 4096 / BC, H = 1024 / BR; if (BOARDS.length > BC * BR * S0 || STREETS.length + HOUSES / 4 > SC * SR) throw new Error('board atlas is full');
  BOARDS.forEach((n, i) => {
    const x = (i % BC) * W, y = Math.floor(i / BC) * H, place = i < NAMES.length, motorway = /KÖPRÜSÜ|AVRUPA|ASYA|Köprüsü|Yakası|Tüneli/.test(n);
    g.fillStyle = place ? (i % 3 === 0 ? '#0b2f5c' : i % 3 === 1 ? '#12333c' : '#3a1f1c') : motorway ? '#0d6b3c' : '#0d4a94'; g.fillRect(x, y, W, H);
    g.fillStyle = place ? '#f6efdc' : '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, n, place ? F1 : F4, /[↑←→]/.test(n) ? 82 : 58, W - 40); g.fillText(n, x + W / 2, y + H / 2 + 3);
  });
  const plate = (x: number, y: number, w: number, h: number, s: string, px: number): void => { g.fillStyle = '#12356f'; g.fillRect(x, y, w, h); g.strokeStyle = '#eef1f4'; g.lineWidth = 2; g.strokeRect(x + 4, y + 4, w - 8, h - 8); g.fillStyle = '#f7f8fa'; fit(g, s, '"Arial Narrow", Arial, sans-serif', px, w - 20); g.fillText(s, x + w / 2, y + h / 2 + 2); };
  const w = 4096 / SC, h = (1024 * (1 - S0)) / SR, Y = 1024 * S0; STREETS.forEach((s, i) => plate((i % SC) * w, Y + Math.floor(i / SC) * h, w, h, s.toLocaleUpperCase('tr-TR'), 25));
  for (let n = 0; n < HOUSES; n++) { const i = STREETS.length + Math.floor(n / 4); plate((i % SC) * w + ((n % 4) * w) / 4, Y + Math.floor(i / SC) * h, w / 4, h, String(n * 2 + 1), 25); }
  return c;
}
/** Eight tall posters, two wide and two square screens: own designs for things that do not exist. */
export const posterUV = (i: number): UV => { const c = i % 4, r = (i >> 2) % 2; return [c / 8 + 0.002, 1 - (r + 1) / 2 + 0.003, (c + 1) / 8 - 0.002, 1 - r / 2 - 0.003]; };
export const screenUV = (i: number): UV => (i < 2 ? [0.501, 0.753 - i * 0.25, 0.999, 0.997 - i * 0.25] : [0.501 + (i - 2) * 0.25, 0.003, 0.749 + (i - 2) * 0.25, 0.497]);
function advertAtlas(): HTMLCanvasElement {
  const [c, g] = canvas(2048, 1024), r = new Rng(1077);
  const at = (x: number, y: number, w: number, h: number, a: string, b: string, art: () => void, lines: readonly (readonly [string, number, number, string, string])[]): void => {
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); const q = g.createLinearGradient(0, 0, w * 0.3, h); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(0, 0, w, h); art(); g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const [s, at, px, col, font] of lines) { fit(g, s, font, px, w - 24); g.fillStyle = col; g.fillText(s, w / 2, at * h); } g.restore();
  };
  const blob = (x: number, y: number, a: number, b: number, col: string, turn = 0): void => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, a, b, turn, 0, 7); g.fill(); }, wave = (y: number, amp: number, len: number, col: string, w: number, h: number, ph = 0): void => { g.fillStyle = col; g.beginPath(); g.moveTo(0, h); for (let i = 0; i <= w; i += 8) g.lineTo(i, y + Math.sin(i / len + ph) * amp); g.lineTo(w, h); g.fill(); };
  const tulip = (x: number, y: number, s: number, col: string): void => { g.strokeStyle = '#2f7a45'; g.lineWidth = s * 0.12; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + s * 2.6); g.stroke(); for (const t of [-0.34, 0, 0.34]) blob(x + t * s * 0.9, y, s * 0.36, s * 0.86, col, t * 0.7); };
  const city = (w: number, y: number, col: string): void => { g.fillStyle = col; for (let i = 0; i < w; i += r.range(12, 30)) g.fillRect(i, y - r.range(20, 110), r.range(12, 28), 400); };
  const P = [
    ['#0c1c3f', '#7a2a5c', (): void => { blob(180, 90, 38, 38, '#ffe9b0'); city(256, 330, '#141230'); wave(330, 7, 22, '#1d3f7a', 256, 512); wave(372, 9, 30, '#2b62a0', 256, 512, 2); }, [['BOĞAZ’DA', 0.76, 46, '#ffe9b0', F2], ['CAZ GECELERİ', 0.85, 40, '#ffffff', F2], ['her cuma · 21.00', 0.94, 24, '#cfe0ff', F4]]],
    ['#f7efe0', '#efd3c0', (): void => { for (let i = 0; i < 9; i++) tulip(24 + i * 27, 210 + (i % 3) * 46, 30, ['#c8223c', '#e8862a', '#7a2c8a'][i % 3]!); }, [['LALE ZAMANI', 0.1, 40, '#7a1c3a', F2], ['İstanbul bahçelerinde', 0.18, 22, '#40302c', F4]]],
    ['#7a1f12', '#d1641f', (): void => { blob(128, 250, 62, 74, '#a4260e'); blob(128, 182, 62, 16, '#e6d8c0'); blob(128, 182, 52, 11, '#5a1505'); blob(128, 330, 92, 18, '#f0e6d2'); for (let i = 0; i < 3; i++) { g.strokeStyle = 'rgba(255,240,220,.5)'; g.lineWidth = 7; g.beginPath(); g.moveTo(96 + i * 32, 150); g.bezierCurveTo(80 + i * 32, 110, 120 + i * 32, 90, 100 + i * 32, 50); g.stroke(); } }, [['YAYLA ÇAYI', 0.78, 42, '#fff3dc', F1], ['demli bir mola', 0.88, 26, '#ffd9a6', F3]]],
    ['#e9f4f7', '#9fd0de', (): void => { wave(300, 10, 34, '#4fa3bd', 256, 512); g.fillStyle = '#ffffff'; g.fillRect(50, 230, 156, 50); g.fillRect(78, 196, 96, 36); g.fillStyle = '#d23a2a'; g.fillRect(112, 150, 26, 48); wave(330, 12, 40, '#1f6d8c', 256, 512, 1); }, [['VAPURLA', 0.1, 48, '#12465c', F1], ['iki kıta, tek çay', 0.19, 24, '#12465c', F4], ['TWO SIDES HATLARI', 0.92, 22, '#ffffff', F4]]],
    ['#10131a', '#2a3550', (): void => { for (let i = 0; i < 6; i++) { g.strokeStyle = ['#27d3c3', '#f2b441', '#e2506a'][i % 3]!; g.lineWidth = 10; g.beginPath(); g.moveTo(-20, 120 + i * 40); g.bezierCurveTo(90, 60 + i * 44, 150, 250 + i * 18, 280, 100 + i * 50); g.stroke(); } }, [['GECE', 0.78, 62, '#ffffff', F5], ['KOŞUSU', 0.87, 50, '#27d3c3', F5], ['10 km · köprüden köprüye', 0.95, 20, '#c9d4e6', F4]]],
    ['#fbd23c', '#f29b1d', (): void => { blob(128, 220, 88, 88, '#a9581c'); blob(128, 220, 38, 38, '#f6b92e'); for (let i = 0; i < 90; i++) { const a = i * 2.4, d = 46 + (i % 9) * 4.4; blob(128 + Math.cos(a) * d, 220 + Math.sin(a) * d, 4, 2.4, '#fbe7bb', a); } }, [['TAZE SİMİT', 0.76, 44, '#4a1d05', F1], ['köşedeki arabada', 0.86, 26, '#6d300c', F3]]],
    ['#f4f1ea', '#d9d5ca', (): void => { for (let i = 0; i < 11; i++) { g.save(); g.translate(28 + i * 20, 350); g.rotate((i % 4) * 0.03 - 0.04); g.fillStyle = ['#23415e', '#c0392b', '#3f8f3a', '#e0a020', '#6b3f7a'][i % 5]!; g.fillRect(0, -150 - (i % 3) * 26, 17, 150 + (i % 3) * 26); g.restore(); } }, [['KİTAP FUARI', 0.1, 42, '#23415e', F2], ['Maslak · 12 – 20 Ekim', 0.18, 22, '#40464c', F4], ['girişler ücretsiz', 0.9, 24, '#c0392b', F3]]],
    ['#0a3f3a', '#0f7a5a', (): void => { for (let i = 0; i < 26; i++) blob(r.range(10, 246), r.range(60, 330), r.range(16, 44), r.range(8, 18), ['#1fa36e', '#63c27a', '#0d5c48', '#b7dd7a'][i % 4]!, r.range(0, 3)); }, [['NEFES AL', 0.77, 50, '#f2ffe8', F1], ['şehir ormanları', 0.86, 30, '#c9f2b0', F3], ['metroyla 12 dakika', 0.94, 20, '#e2ffe0', F4]]],
  ] as const;
  P.forEach(([a, b, art, l], i) => at((i % 4) * 256, (i >> 2) * 512, 256, 512, a, b, art, l));
  at(1024, 0, 1024, 256, '#1a0f3d', '#c2316a', () => { blob(850, 128, 92, 92, '#ffcf5a'); for (let i = 0; i < 9; i++) { g.fillStyle = 'rgba(26,15,61,.55)'; g.fillRect(740, 60 + i * 20, 220, 7); } city(1024, 270, '#120a2b'); }, [['ERGUVAN’DA YAZ BİTMEZ', 0.36, 74, '#fff6e0', F1], ['konserler · sinema · çatı bahçesi', 0.66, 36, '#ffd6e2', F4]]);
  at(1024, 256, 1024, 256, '#062b45', '#0f8a9c', () => { wave(170, 14, 60, '#0b5d7a', 1024, 256); wave(200, 16, 80, '#0a4560', 1024, 256, 2); }, [['İKİ KITA, BİR ŞEHİR', 0.34, 78, '#ffffff', F2], ['İstanbul seni bekliyor', 0.6, 36, '#bfeaf2', F3]]);
  at(1024, 512, 512, 512, '#ff6a3d', '#ffb03a', () => { for (let i = 0; i < 5; i++) blob(80 + i * 90, 190 + (i % 2) * 50, 54, 54, ['#fff3da', '#c22d5a', '#1d3a52'][i % 3]!); }, [['%50’YE VARAN', 0.66, 56, '#40140a', F1], ['SONBAHAR', 0.78, 84, '#ffffff', F1], ['yalnızca bu hafta sonu', 0.92, 34, '#40140a', F4]]);
  at(1536, 512, 512, 512, '#12151c', '#26314a', () => { g.strokeStyle = '#7fd0c8'; g.lineWidth = 5; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(256, 210, 26 + i * 17, i * 0.5, i * 0.5 + 4.4); g.stroke(); } }, [['YENİ SERGİ', 0.72, 66, '#ffffff', F2], ['IŞIĞIN ŞEHRİ', 0.84, 52, '#7fd0c8', F4]]);
  return c;
}
export function cityAtlas(): HTMLCanvasElement {
  const [c, g] = canvas(4096, 4096); g.drawImage(boardAtlas(), 0, 3072); g.drawImage(shopSignAtlas(), 0, 0); g.drawImage(advertAtlas(), 0, 2048); g.drawImage(windowAtlas(), 2048, 2048); g.drawImage(bladeAtlas(), 3072, 2048); return c;
}
