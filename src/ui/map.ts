/** City map drawn from the plan: a tile around the player for the minimap, the visible part for the full-screen map. */
import { AREAS, ISLAND_AREAS, LAND, REGIONS, TERRAIN, type V2 } from '../world/plan';
import type { World } from '../world/world';

export const MAP = TERRAIN;
/** Side of the minimap tile in metres and its pixels per metre. */
const TILE_M = 640, SCALE = 2;
export interface Blip { x: number; z: number; kind: 'goal' | 'mission' | 'waypoint' | 'car' | 'poi'; label?: string }
const FILL: Record<string, string> = { promenade: '#8d8a80', grass: '#4d6b45', asphalt2: '#59626a', concrete: '#6d7270', marble: '#a9a499', soil: '#76634c', paving: '#7d8184', cycle: '#8c5a50', cobble: '#7b776d', granite: '#9a9b98', void: '#3c4246' };
type Bounds = readonly [number, number, number, number];
const boundsOf = (p: readonly V2[], m: number): Bounds => [Math.min(...p.map((q) => q[0])) - m, Math.min(...p.map((q) => q[1])) - m, Math.max(...p.map((q) => q[0])) + m, Math.max(...p.map((q) => q[1])) + m];

export class CityMap {
  route: V2[] = [];
  private readonly tile = document.createElement('canvas'); private at: V2 | null = null; private under = false; /** Tunnel road: its ramps and what lies between them. */ private readonly tubes: { name: string; open: V2[][]; covered: V2[]; w: number }[];
  private readonly big = document.createElement('canvas'); private bigKey = '';
  private readonly edges: { e: World['net']['edges'][number]; b: Bounds }[]; private readonly blocks: { x: number; z: number; yaw: number; w: number; d: number; lot: boolean }[]; private readonly regions: { name: string; x: number; z: number }[];
  constructor(world: World) {
    this.tile.width = this.tile.height = TILE_M * SCALE;
    this.tubes = world.net.edges.filter((e) => e.road.tube).map((e) => { const [a, b] = e.road.tube!, part = (s0: number, s1: number): V2[] => e.pts.filter((_, i) => e.cum[i]! >= s0 && e.cum[i]! <= s1); return { name: e.road.name, open: [part(0, a), part(b, e.len)], covered: part(a - 2, b + 2), w: e.hw * 2 }; });
    this.edges = world.net.edges.filter((e) => !e.road.tube).sort((p, q) => (p.y ? 1 : 0) - (q.y ? 1 : 0) || q.road.rank - p.road.rank).map((e) => ({ e, b: boundsOf(e.pts, e.hw + e.road.walk + 4) }));
    const near = new Set<string>(), cell = (x: number, z: number): string => `${Math.round(x / 9)},${Math.round(z / 9)}`; for (const l of world.lots) for (const i of [-9, 0, 9]) for (const j of [-9, 0, 9]) near.add(cell(l.x + i, l.z + j));
    this.blocks = [...world.lots.map((l) => ({ x: l.x, z: l.z, yaw: l.yaw, w: l.w, d: l.d, lot: true })), ...world.colliders.filter((c) => (c.hx > 2.5 || c.hz > 2.5) && !['platform', 'median', 'invisible', 'pole', 'prop'].includes(c.tag ?? '') && !near.has(cell(c.x, c.z))).map((c) => ({ x: c.x, z: c.z, yaw: c.yaw, w: c.hx * 2, d: c.hz * 2, lot: false }))];
    this.regions = REGIONS.map((r) => { const own = world.net.edges.filter((e) => e.road.region === r.id).map((e) => e.pts[e.pts.length >> 1]!), n = own.length || 1; return { name: r.name, x: own.reduce((t, p) => t + p[0], 0) / n, z: own.reduce((t, p) => t + p[1], 0) / n }; });
  }
  /** Street names as pictures, 4 px per metre: turned text makes the frame wait for its letters every time, a turned picture does not. */
  private readonly names = new Map<string, HTMLCanvasElement>();
  private label(name: string): HTMLCanvasElement {
    let c = this.names.get(name); if (c) return c; c = document.createElement('canvas'); const g = c.getContext('2d')!, font = '600 21.6px Bahnschrift, "Segoe UI", sans-serif'; g.font = font; c.width = Math.ceil(g.measureText(name).width) + 12; c.height = 36; // a new size resets the context
    g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 5.6; g.strokeStyle = '#1c2327'; g.strokeText(name, c.width / 2, 18); g.fillStyle = '#f2ead8'; g.fillText(name, c.width / 2, 18); this.names.set(name, c); return c;
  }
  /** Paints what lies inside the bounds; the context is already in metres. */
  private paint(g: CanvasRenderingContext2D, [x0, z0, x1, z1]: Bounds, zoom: number, under = false): void {
    const poly = (p: readonly V2[]): void => { g.beginPath(); p.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); }, sees = (b: Bounds): boolean => b[0] < x1 && b[2] > x0 && b[1] < z1 && b[3] > z0;
    g.fillStyle = '#1d4a58'; g.fillRect(x0, z0, x1 - x0, z1 - z0); g.lineJoin = g.lineCap = 'round';
    const land = new Path2D(); for (const l of LAND) { l.poly.forEach(([x, z], i) => (i ? land.lineTo(x, z) : land.moveTo(x, z))); land.closePath(); }
    const road = (p: readonly V2[], w: number): void => { for (const [col, extra, least] of [['#848b8d', 5.2, 3.4], ['#39444b', 0, 2.2]] as const) { poly(p); g.strokeStyle = col; g.lineWidth = Math.max(w + extra, least / zoom); g.stroke(); } poly(p); g.strokeStyle = '#c9a24a'; g.lineWidth = Math.max(0.5, 0.8 / zoom); g.stroke(); };
    if (under) { // in the tunnel only the tunnel counts: no sea, no streets, the shore as a faint line
      g.fillStyle = '#1a2226'; g.fillRect(x0, z0, x1 - x0, z1 - z0); g.strokeStyle = '#3a4a50'; g.lineWidth = 1.4; g.setLineDash([5, 5]); g.stroke(land); g.setLineDash([]); g.lineCap = 'butt'; for (const t of this.tubes) for (const p of [...t.open, t.covered]) road(p, t.w); return;
    }
    g.fillStyle = '#5b6460'; g.fill(land); g.strokeStyle = '#d8d2c2'; g.lineWidth = Math.max(1.2, 1.4 / zoom); g.stroke(land);
    g.save(); g.clip(land); // quays never cover the basin
    for (const a of [...[...AREAS].reverse(), ...ISLAND_AREAS]) { g.fillStyle = g.strokeStyle = FILL[a.mat]!; if (a.poly) { poly(a.poly); g.closePath(); g.fill(); } else if (a.circle) { g.beginPath(); g.arc(a.circle[0], a.circle[1], a.circle[2], 0, 7); g.fill(); } else { poly(a.path!); g.lineWidth = a.width!; g.stroke(); } }
    g.restore();
    const seen = this.edges.filter((e) => sees(e.b));
    for (const { e } of seen) if (!e.road.lanes) { poly(e.pts); g.strokeStyle = FILL.granite!; g.lineWidth = Math.max(e.road.walk * 2, 2.6 / zoom); g.stroke(); }
    for (const extra of [2.6, 0]) for (const { e } of seen) { if (!e.road.lanes) continue; poly(e.pts); g.strokeStyle = extra ? '#848b8d' : e.road.rank === 0 ? '#39444b' : '#2b3338'; g.lineWidth = Math.max(e.hw * 2 + extra * 2, (extra ? 3.4 : 2.2) / zoom); g.stroke(); }
    for (const { e } of seen) if (e.road.rank === 0) { poly(e.pts); g.strokeStyle = '#c9a24a'; g.lineWidth = Math.max(0.5, 0.8 / zoom); g.stroke(); }
    for (const t of this.tubes) for (const p of t.open) road(p, t.w);
    if (zoom > 0.75) for (const l of this.blocks) { if (l.x < x0 - 30 || l.x > x1 + 30 || l.z < z0 - 30 || l.z > z1 + 30) continue; g.save(); g.translate(l.x, l.z); g.rotate(-l.yaw); g.fillStyle = l.lot ? '#b9b1a1' : '#c9bfa9'; g.fillRect(-l.w / 2, -l.d / 2, l.w, l.d); if (l.lot) { g.strokeStyle = '#857e70'; g.lineWidth = 0.5; g.strokeRect(-l.w / 2, -l.d / 2, l.w, l.d); } g.restore(); }
    // The covered part passes below everything: two dashed lines
    g.lineCap = 'butt'; for (const t of this.tubes) { const w = Math.max(t.w, 5 / zoom), d = Math.max(9, 7 / zoom); poly(t.covered); g.setLineDash([d, d * 0.7]); g.strokeStyle = 'rgba(16,25,30,.55)'; g.lineWidth = w; g.stroke(); g.strokeStyle = '#d9b45c'; g.lineWidth = Math.max(1.6, 1.8 / zoom); g.stroke(); g.setLineDash([]); } g.lineCap = 'round';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (zoom > 1.1) { for (const t of this.tubes) for (const k of [0.3, 0.5, 0.7]) { const i = Math.floor(t.covered.length * k), m = t.covered[i]!, n = t.covered[i + 1]!, c = this.label(t.name); g.save(); g.translate(m[0], m[1]); g.rotate(Math.atan2(n[1] - m[1], n[0] - m[0])); g.drawImage(c, -c.width / 8, -c.height / 8 - 14, c.width / 4, c.height / 4); g.restore(); } const done = new Set<string>(); for (const { e } of [...seen].sort((p, q) => q.e.len - p.e.len)) { if (done.has(e.road.id)) continue; done.add(e.road.id); const k = Math.min(e.pts.length - 2, e.pts.length >> 1), m = e.pts[k]!, n = e.pts[k + 1]!; let t = Math.atan2(n[1] - m[1], n[0] - m[0]); if (Math.abs(t) > Math.PI / 2) t += Math.PI; g.save(); g.translate(m[0], m[1]); g.rotate(t); const c = this.label(e.road.name); g.drawImage(c, -c.width / 8, -c.height / 8, c.width / 4, c.height / 4); g.restore(); } }
    else { g.font = `700 ${17 / zoom}px Bahnschrift, "Segoe UI", sans-serif`; for (const r of this.regions) { g.lineWidth = 4 / zoom; g.strokeStyle = 'rgba(16,25,30,.85)'; g.strokeText(r.name, r.x, r.z); g.fillStyle = '#f4efe6'; g.fillText(r.name, r.x, r.z); } }
  }
  private drawRoute(g: CanvasRenderingContext2D, zoom: number): void { if (this.route.length < 2) return; g.beginPath(); this.route.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.lineJoin = g.lineCap = 'round'; g.strokeStyle = '#f2b441'; g.lineWidth = Math.max(2.6, 4 / zoom); g.stroke(); }
  minimap(c: HTMLCanvasElement, x: number, z: number, heading: number, view: number, blips: readonly Blip[], fast: boolean, under = false): void {
    const g = c.getContext('2d')!, n = c.width, r = n / 2, zoom = (n / 200) * (fast ? 0.95 : 1.35), rot = view - Math.PI; g.clearRect(0, 0, n, n); g.save(); g.beginPath(); g.arc(r, r, r - 2, 0, 7); g.clip(); g.fillStyle = '#1d4a58'; g.fillRect(0, 0, n, n); 
    if (!this.at || this.under !== under || Math.hypot(this.at[0] - x, this.at[1] - z) > 90) { this.at = [x, z]; this.under = under; const t = this.tile.getContext('2d')!, h = TILE_M / 2; t.save(); t.scale(SCALE, SCALE); t.translate(h - x, h - z); this.paint(t, [x - h, z - h, x + h, z + h], SCALE, under); t.restore(); }
    g.save(); g.translate(r, r); g.rotate(rot); g.scale(zoom, zoom); g.translate(-x, -z); g.drawImage(this.tile, this.at[0] - TILE_M / 2, this.at[1] - TILE_M / 2, TILE_M, TILE_M); this.drawRoute(g, zoom); g.restore();
    const cs = Math.cos(rot), sn = Math.sin(rot);
    for (const b of blips) { if (under && b.kind === 'poi') continue; let dx = (b.x - x) * zoom, dy = (b.z - z) * zoom; const px = dx * cs - dy * sn, py = dx * sn + dy * cs, d = Math.hypot(px, py), m = r - 11 * (n / 200), k = d > m ? m / d : 1; if (k < 1 && b.kind === 'poi') continue; dx = r + px * k; dy = r + py * k; blip(g, dx, dy, b, n / 200); }
    g.restore(); arrow(g, r, r, rot - heading + Math.PI, n / 200); const a = rot - Math.PI / 2, nx = r + Math.cos(a) * (r - 11 * (n / 200)), ny = r + Math.sin(a) * (r - 11 * (n / 200)); g.fillStyle = '#10191e'; g.beginPath(); g.arc(nx, ny, 9 * (n / 200), 0, 7); g.fill(); g.fillStyle = '#f4efe6'; g.font = `700 ${12 * (n / 200)}px Bahnschrift, "Segoe UI", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('K', nx, ny + 1);
  }
  full(c: HTMLCanvasElement, view: { x: number; z: number; zoom: number }, me: { x: number; z: number; yaw: number }, blips: readonly Blip[]): void {
    const g = c.getContext('2d')!, w = c.width, h = c.height, key = [w, h, view.x, view.z, view.zoom].join(), into = (t: CanvasRenderingContext2D): void => { t.translate(w / 2, h / 2); t.scale(view.zoom, view.zoom); t.translate(-view.x, -view.z); };
    if (key !== this.bigKey) { this.bigKey = key; this.big.width = w; this.big.height = h; const t = this.big.getContext('2d')!, p = w / 2 / view.zoom, q = h / 2 / view.zoom; into(t); this.paint(t, [view.x - p, view.z - q, view.x + p, view.z + q], view.zoom); }
    g.drawImage(this.big, 0, 0); g.save(); into(g); this.drawRoute(g, view.zoom); g.restore(); const S = (x: number, z: number): [number, number] => [w / 2 + (x - view.x) * view.zoom, h / 2 + (z - view.z) * view.zoom], u = devicePixelRatio;
    for (const b of blips) { const [x, y] = S(b.x, b.z); blip(g, x, y, b, u * 1.3); if (b.label && (b.kind !== 'poi' || view.zoom > 1.1)) { g.font = `600 ${13 * u}px Bahnschrift, "Segoe UI", sans-serif`; g.textAlign = 'center'; g.lineWidth = 4 * u; g.strokeStyle = 'rgba(16,25,30,.85)'; g.strokeText(b.label, x, y - 15 * u); g.fillStyle = b.kind === 'goal' ? '#ffd57a' : '#f4efe6'; g.fillText(b.label, x, y - 15 * u); } }
    const [x, y] = S(me.x, me.z); arrow(g, x, y, Math.PI - me.yaw, u * 1.5);
  }
}
function blip(g: CanvasRenderingContext2D, x: number, y: number, b: Blip, u: number): void {
  const col = { goal: '#f2b441', mission: '#d9482f', waypoint: '#7fd0c8', car: '#f4efe6', poi: '#cfd8d6' }[b.kind], s = (b.kind === 'poi' ? 3.4 : b.kind === 'car' ? 5 : 7) * u; g.fillStyle = col; g.strokeStyle = '#10191e'; g.lineWidth = 2 * u; g.beginPath();
  if (b.kind === 'poi') g.arc(x, y, s, 0, 7); else if (b.kind === 'car') g.rect(x - s * 0.6, y - s, s * 1.2, s * 2); else { g.moveTo(x, y - s); g.lineTo(x + s, y); g.lineTo(x, y + s); g.lineTo(x - s, y); g.closePath(); } g.stroke(); g.fill();
}
function arrow(g: CanvasRenderingContext2D, x: number, y: number, a: number, u: number): void { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, -9 * u); g.lineTo(6.5 * u, 7 * u); g.lineTo(0, 3.5 * u); g.lineTo(-6.5 * u, 7 * u); g.closePath(); g.fillStyle = '#ffffff'; g.strokeStyle = '#10191e'; g.lineWidth = 2 * u; g.stroke(); g.fill(); g.restore(); }
