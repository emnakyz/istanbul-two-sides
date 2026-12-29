/** City generator: everything that can be computed from the plan, one chunk at a time. Deterministic and worker-safe. */
import { Rng, smoothstep } from '../core/rng';
import { AREAS, BED, CHUNK, CUTS, areaBox, areaField, CURB, DESTINATIONS, ISLANDS, TERRAIN, coastField, hasChunk, heightAt } from './plan';
import { RoadNetwork } from './roads';
import { buildGround } from './ground';
import { buildMarkings } from './markings';
import { placeLots, rectDist, type Lot } from './lots';
import { buildBuildings, plainHouse, type BoxCollider, type Placement } from './buildings';
import { buildLandmarks, type LandmarkOut } from './landmarks';
import { dressStreets, type Dressing } from './dress';
import { ChunkedBuilder, Frame, type RGB, type Soup } from './meshBuilder';
import { familyOf, packSoups, weld, type GeoData } from './pack';
import { boardUV, roadSignUV } from './signs';
import { buildAvenue } from './avenue';
import { NORTHERN, buildBridge, farBridge } from './bridge';
import { buildGalata } from './galataBridge';
import { buildTunnel } from './tunnel';
import { buildViaducts } from './viaduct';
import { buildBusiness } from './business';
import { buildFarLandmarks, buildLandmarks2 } from './landmarks2';
import { mound } from './backdrop';
import { along, offsetPose } from './roads';

export const chunkOf = (v: number): number => Math.floor(v / CHUNK);
export const chunkKey = (cx: number, cz: number): string => `${cx},${cz}`;
/** Ground + building shells: visible from afar. */
export interface BaseChunk { cx: number; cz: number; ground: GeoData[]; walls: GeoData[]; collision: { v: Float32Array; i: Uint32Array }[]; boxes: BoxCollider[]; props: Placement[] }
/** Window frames, railings, awnings: only worth drawing up close. */
export interface NearChunk { cx: number; cz: number; detail: GeoData[] }
/** Data the game needs for the whole map at once. */
export interface Statics { lots: Lot[]; land: LandmarkOut; dress: Dressing; medians: BoxCollider[] }

const blank = (): LandmarkOut => ({ props: [], colliders: [], flags: [], fountains: [], pois: [], clocks: [] });

export class CityGen {
  readonly net = new RoadNetwork();
  readonly lots: Lot[];
  private readonly lotsBy = new Map<string, Lot[]>();
  private readonly shadeGrid = new Map<number, Lot[]>();
  private readonly fixed = new ChunkedBuilder(CHUNK); private readonly fixedNear = new ChunkedBuilder(CHUNK);
  /** Structures that the far city shows in a simpler form of its own. */
  private readonly heavy = new ChunkedBuilder(CHUNK); private readonly byChunkHeavy = new Map<string, [string, Soup][]>();
  private readonly byChunk = new Map<string, [string, Soup][]>(); private readonly byChunkNear = new Map<string, [string, Soup][]>();
  private readonly deck: Map<string, number[]>; private readonly land: LandmarkOut; private readonly medians: BoxCollider[]; private dress: Dressing | null = null;

  constructor() {
    this.lots = placeLots(this.net);
    for (const l of this.lots) {
      const k = chunkKey(chunkOf(l.x), chunkOf(l.z)), a = this.lotsBy.get(k); if (a) a.push(l); else this.lotsBy.set(k, [l]);
      for (let i = Math.floor((l.x - 26) / 32); i <= Math.floor((l.x + 26) / 32); i++) for (let j = Math.floor((l.z - 26) / 32); j <= Math.floor((l.z + 26) / 32); j++) { const q = i * 4096 + j, c = this.shadeGrid.get(q); if (c) c.push(l); else this.shadeGrid.set(q, [l]); }
    }
    // Hand-made structures and road paint are cheap to build once and are then handed out per chunk
    this.medians = buildMarkings(this.net, this.fixed, this.heavy); this.land = buildLandmarks(this.fixed, this.fixedNear); buildLandmarks2(null, null, this.land); // their geometry is made with the chunk that needs it
    const br = buildBridge(this.net, this.fixed), nb = buildBridge(this.net, this.heavy, NORTHERN), low = buildGalata(this.net, this.fixed, this.fixedNear), via = buildViaducts(this.net, this.fixed, this.fixedNear), biz = buildBusiness(this.net, this.lots, this.fixed, this.fixedNear), tun = buildTunnel(this.net, this.heavy); this.deck = new Map([...br.deck, ...nb.deck, ...low.deck, ...via.deck]); /* bridges and viaducts share no chunk */ for (const q of [biz, tun]) for (const [c, t] of q.deck) { const d = this.deck.get(c); this.deck.set(c, d ? d.concat(t) : t); } this.land.colliders.push(...br.colliders, ...low.colliders, ...via.colliders, ...biz.colliders, ...nb.colliders, ...tun.colliders); this.land.props.push(...br.props, ...low.props, ...via.props, ...biz.props, ...nb.props, ...tun.props); this.bridgeLamps = [...br.lamps, ...low.lamps, ...via.lamps, ...biz.lamps, ...nb.lamps, ...tun.lamps]; this.land.colliders.push(...buildAvenue(this.net, this.lots, this.fixed, this.fixedNear)); this.beds(); this.directions(); this.signPosts();
    for (const [b, m] of [[this.fixed, this.byChunk], [this.heavy, this.byChunkHeavy], [this.fixedNear, this.byChunkNear]] as const) for (const [k, s] of b.soups) { const i = k.indexOf('|'), c = k.slice(0, i), a = m.get(c), e: [string, Soup] = [k.slice(i + 1), s]; if (a) a.push(e); else m.set(c, [e]); }
  }
  private readonly bridgeLamps: Dressing['lamps'];
  statics(): Statics { if (!this.dress) { this.dress = dressStreets(this.net, this.lots, [...this.medians, ...this.land.colliders]); this.dress.lamps.push(...this.bridgeLamps); } return { lots: this.lots, land: this.land, dress: this.dress, medians: this.medians }; }

  /** Baked street occlusion from building proximity. */
  private readonly shade = (x: number, z: number): number => {
    let k = 1; for (const l of this.shadeGrid.get(Math.floor(x / 32) * 4096 + Math.floor(z / 32)) ?? []) k = Math.min(k, 0.6 + 0.4 * smoothstep(-0.5, 7, rectDist(l, x, z))); return k;
  };

  base(cx: number, cz: number): BaseChunk {
    const x0 = cx * CHUNK, z0 = cz * CHUNK, k = chunkKey(cx, cz), g = buildGround(this.net, this.shade, { x0, z0, x1: x0 + CHUNK, z1: z0 + CHUNK });
    const strip = (o: ChunkedBuilder): [string, Soup][] => [...o.soups].map(([n, s]) => [n.slice(n.indexOf('|') + 1), s]);
    const walls = new ChunkedBuilder(1e6), none = new ChunkedBuilder(1e6), marks = new ChunkedBuilder(1e6); buildLandmarks2(marks, null, blank(), [cx, cz]); const b = buildBuildings(this.lotsBy.get(k) ?? [], walls, none, none);
    this.underlay(x0, z0, g.builder); const flat = new Set(['paint', 'roadDecal', 'asphaltPatch', 'trackbed', 'rail', 'grass', 'curb']), fixed = [...(this.byChunk.get(k) ?? []), ...(this.byChunkHeavy.get(k) ?? []), ...strip(marks)];
    return { cx, cz, ground: packSoups([...strip(g.builder), ...fixed.filter(([m]) => flat.has(m))]), walls: packSoups([...strip(walls), ...fixed.filter(([m]) => !flat.has(m))]), collision: [...[...g.collision.values()].map((c) => c.v), ...[k, `${k}|2`].flatMap((q) => { const d = this.deck.get(q); return d ? [d] : []; })].map(weld).filter((c) => c.i.length > 0), boxes: b.colliders, props: b.props };
  }
  near(cx: number, cz: number): NearChunk {
    const k = chunkKey(cx, cz), none = new ChunkedBuilder(1e6), det = new ChunkedBuilder(1e6); buildBuildings(this.lotsBy.get(k) ?? [], none, det, det); buildLandmarks2(null, det, blank(), [cx, cz]);
    return { cx, cz, detail: packSoups([...[...det.soups].map(([n, s]) => [n.slice(n.indexOf('|') + 1), s] as [string, Soup]), ...(this.byChunkNear.get(k) ?? [])]) };
  }

  /** Whole playable city in low detail: coloured ground and one block per building, with the index range of every chunk. */
  farCity(): { geo: GeoData; ranges: Record<string, [number, number]> } {
    const list: [string, Soup][] = [], sizes: [string, number][] = [], keys = new Set<string>(this.lotsBy.keys()), S = 16; for (let cx = Math.floor(TERRAIN.x0 / CHUNK); cx < TERRAIN.x1 / CHUNK; cx++) for (let cz = Math.floor(TERRAIN.z0 / CHUNK); cz * CHUNK < TERRAIN.z1; cz++) if (hasChunk(cx, cz)) keys.add(chunkKey(cx, cz));
    // Streets as ribbons, lifted a little: the ground grid is too coarse to show them
    const ribbon = new ChunkedBuilder(CHUNK), roads = new Map<string, [string, Soup][]>(); for (const e of this.net.edges) { if (e.y) continue; for (const [w, up, c] of [[e.hw + e.road.walk, 0.45, 0.42], [e.hw, 0.75, 0.8]] as const) { if (!w) continue; const n = Math.max(1, Math.round(e.len / 16)); for (let i = 0; i < n; i++) { const p = along(e, (i * e.len) / n), q = along(e, ((i + 1) * e.len) / n), o = ribbon.soup((p.x + q.x) / 2, (p.z + q.z) / 2, c > 0.5 ? 'asphalt' : 'farLand'), V = [offsetPose(p, w), offsetPose(q, w), offsetPose(q, -w), offsetPose(p, -w)] as const; for (const j of [0, 1, 2, 0, 2, 3]) { const [x, z] = V[j]!; o.vert(x, heightAt(x, z) + up, z, 0, 1, 0, x, z, c, c * 0.98, c * 0.94); } } } }
    for (const [k, s] of ribbon.soups) { const i = k.indexOf('|'), c = k.slice(0, i), a = roads.get(c); if (a) a.push([k.slice(i + 1), s]); else roads.set(c, [[k.slice(i + 1), s]]); }
    const marks = new ChunkedBuilder(CHUNK); buildFarLandmarks(marks); farBridge(this.net, marks); this.groves(marks); for (const [k, s] of marks.soups) { const i = k.indexOf('|'), c = k.slice(0, i), a = roads.get(c); if (a) a.push([k.slice(i + 1), s]); else roads.set(c, [[k.slice(i + 1), s]]); }
    for (const k of keys) {
      const [cx, cz] = k.split(',').map(Number) as [number, number], b = new ChunkedBuilder(1e6), g = b.soup(0, 0, 'farLand'), x0 = cx * CHUNK, z0 = cz * CHUNK;
      const tone = (x: number, z: number): RGB => { const [f, w] = this.net.fields(x, z); return f < 0 ? [0.075, 0.077, 0.08] : w < 0 ? [0.2, 0.19, 0.18] : coastField(x, z) > -30 ? [0.13, 0.17, 0.08] : [0.16, 0.165, 0.12]; };
      for (let x = x0; x < x0 + CHUNK; x += S) for (let z = z0; z < z0 + CHUNK; z += S) {
        const P = [[x, z], [x, z + S], [x + S, z + S], [x + S, z]] as const; if (P.every(([a, c]) => coastField(a, c) > 0)) continue;
        for (const j of [0, 1, 2, 0, 2, 3]) { const [a, c] = P[j]!, h = coastField(a, c) > 1 ? -2.5 : heightAt(a, c) - 0.1, nx = heightAt(a - 6, c) - heightAt(a + 6, c), nz = heightAt(a, c - 6) - heightAt(a, c + 6), l = Math.hypot(nx, 12, nz); g.vert(a, h, c, nx / l, 12 / l, nz / l, a, c, ...tone(a, c)); }
      }
      for (const l of this.lotsBy.get(k) ?? []) plainHouse(l, (m) => b.soup(0, 0, m));
      let n = 0; for (const [m, q] of [...[...b.soups].map(([m, q]) => [m.slice(m.indexOf('|') + 1), q] as [string, Soup]), ...(roads.get(k) ?? []), ...(this.byChunk.get(k) ?? []).filter(([m]) => familyOf(m) === 'city' && m !== 'curb' && m !== 'grass' /* medians: flat strips nobody sees from here */)]) { list.push([m, q]); n += q.pos.length / 3; } sizes.push([k, n]);
    }
    const geo = packSoups(list)[0]!, ranges: Record<string, [number, number]> = {}; let at = 0; for (const [k, n] of sizes) { ranges[k] = [at, n]; at += n; } return { geo, ranges };
  }

  /** Groves beside the northern bridge seen from afar: dark mounds where near by there are trees. */
  private groves(b: ChunkedBuilder): void {
    const r = new Rng(2323); for (const a of AREAS) if (a.per && a.poly) { const q = areaBox(a); for (let i = 0, n = ((q[2] - q[0]) * (q[3] - q[1])) / 620; i < n; i++) { const x = r.range(q[0], q[2]), z = r.range(q[1], q[3]), w = r.range(6, 11); if (areaField(a, x, z) < -w * 0.6 && this.net.deckAt(x, z) === null && !(this.lotsBy.get(chunkKey(chunkOf(x), chunkOf(z))) ?? []).some((l) => rectDist(l, x, z) < w * 0.7)) mound(b, x, heightAt(x, z) - 1, z, w, r.range(6, 9), r, 5); } }
  }
  /** Dark skirt just below the ground: hides hairline cracks between the two ground resolutions. */
  private underlay(x0: number, z0: number, b: ChunkedBuilder): void {
    const s = b.soup(x0, z0, 'farLand'), k = 16, open = [...AREAS.filter((a) => a.mat === 'void'), ...CUTS], low = new Map<number, number>();
    /** In a hollow the straight line between two points of the coarse grid runs above the ground: both ends go down by that much. */
    const y = (x: number, z: number): number => { const id = ((x - x0) / k) * 16 + (z - z0) / k; let v = low.get(id); if (v === undefined) { const h = heightAt(x, z); let up = 0; for (const [a, c] of [[k, 0], [-k, 0], [0, k], [0, -k], [k, k], [-k, -k], [k, -k], [-k, k]] as const) up = Math.max(up, (h + heightAt(x + a, z + c)) / 2 - heightAt(x + a / 2, z + c / 2)); low.set(id, (v = h - 0.3 - 1.25 * up)); } return v; };
    for (let x = x0; x < x0 + CHUNK; x += k) for (let z = z0; z < z0 + CHUNK; z += k) { if ([[0, 0], [k, 0], [0, k], [k, k]].some(([a, c]) => coastField(x + a!, z + c!) > -1) || open.some((a) => areaField(a, x + k / 2, z + k / 2) < 12)) continue; for (const [a, c] of [[0, 0], [0, k], [k, k], [0, 0], [k, k], [k, 0]] as const) s.vert(x + a, y(x + a, z + c), z + c, 0, 1, 0, 0, 0, 0.042, 0.042, 0.044); }
  }
  /** Direction boards on the approaches of the main junctions: one line per destination, arrow by the turn. */
  /** Low granite walls around the planted beds of the squares, wide enough to sit on. */
  private beds(): void {
    const { hx, hz, rim, h } = BED, C: RGB = [0.7, 0.69, 0.67];
    for (const [x, z, yaw, kind] of ISLANDS) {
      if (kind) continue; const lo = Math.min(...[-1, 1].flatMap((a) => [-1, 1].map((b) => heightAt(x + a * 4, z + b * 4)))) + CURB, f = new Frame(x, lo, z, yaw), o = this.fixed.soup(x, z, 'marbleB'), H = h + 0.1;
      f.box(o, -hx, -0.1, hz - rim, hx, H, hz, C, 'fbt', 2); f.box(o, -hx, -0.1, -hz, hx, H, -hz + rim, C, 'fbt', 2); f.box(o, -hx, -0.1, -hz, -hx + rim, H, hz, C, 'lrt', 2); f.box(o, hx - rim, -0.1, -hz, hx, H, hz, C, 'lrt', 2);
      for (const [u, v, a, b] of [[0, hz - rim / 2, hx, rim / 2], [0, -hz + rim / 2, hx, rim / 2], [hx - rim / 2, 0, rim / 2, hz], [-hx + rim / 2, 0, rim / 2, hz]] as const) { const p = f.p(u, H / 2, v); this.land.colliders.push({ x: p[0], y: p[1], z: p[2], hx: a, hy: H / 2, hz: b, yaw, tag: 'prop' }); }
    }
  }
  private directions(): void {
    for (const [id, arms] of Object.entries(DESTINATIONS)) {
      const node = this.net.nodes.get(id); if (!node) throw new Error(`direction board: no junction ${id}`);
      const out = node.edges.map((e) => { const atA = e.a === id, p = along(e, atA ? e.trimA + 4 : e.len - e.trimB - 4), sg = atA ? 1 : -1; return { e, to: atA ? e.b : e.a, dx: p.tx * sg, dz: p.tz * sg, atA }; });
      for (const a of out) {
        if (a.e.y || a.e.len < 60) continue; const lines: [string, string][] = [];
        for (const b of out) if (b !== a) { const c = -a.dx * b.dz + a.dz * b.dx, d = -a.dx * b.dx - a.dz * b.dz; for (const t of arms[b.to] ?? []) lines.push([d > 0.72 ? '↑' : c > 0 ? '→' : '←', t]); }
        if (!lines.length) continue; const list = lines.slice(0, 5), s = a.atA ? a.e.trimA + 26 : a.e.len - a.e.trimB - 26, p = along(a.e, s), sg = a.atA ? -1 : 1, q = offsetPose(p, sg * (a.e.hw + 0.9)), f = new Frame(q[0], heightAt(q[0], q[1]) + CURB, q[1], Math.atan2(-p.tx * sg, -p.tz * sg)), pole = this.fixed.soup(q[0], q[1], 'metalB'), o = this.fixed.soup(q[0], q[1], 'board'), H = 0.46, y0 = 2.5, W = 1.35;
        for (const x of [-1, 1]) f.box(pole, x - 0.05, 0, -0.05, x + 0.05, y0 + list.length * H + 0.1, 0.05, [0.55, 0.56, 0.57], 'fblr'); f.box(pole, -W - 0.04, y0 - 0.04, 0.05, W + 0.04, y0 + list.length * H + 0.04, 0.08, [0.46, 0.48, 0.5], 'fblrtd');
        list.forEach(([arrow, t], i) => { const y = y0 + (list.length - 1 - i) * H; f.quad(o, [-W, y, 0.09], [-W + 0.5, y, 0.09], [-W + 0.5, y + H - 0.02, 0.09], [-W, y + H - 0.02, 0.09], narrow(boardUV(arrow)), [1, 1, 1], 0.3); f.quad(o, [-W + 0.5, y, 0.09], [W, y, 0.09], [W, y + H - 0.02, 0.09], [-W + 0.5, y + H - 0.02, 0.09], boardUV(t), [1, 1, 1], 0.3); });
        this.land.colliders.push(...[-1, 1].map((x) => { const w = f.p(x, 1.4, 0); return { x: w[0], y: w[1], z: w[2], hx: 0.06, hy: 1.4, hz: 0.06, yaw: f.yaw, tag: 'pole' }; }));
      }
    }
  }
  private signPosts(): void {
    for (const s of this.statics().dress.signs) { const f = new Frame(s.x, s.y, s.z, s.yaw), pole = this.fixed.soup(s.x, s.z, 'metalB'), face = this.fixed.soup(s.x, s.z, 'roadDecal'); f.box(pole, -0.03, 0, -0.03, 0.03, 2.75, 0.03, [0.5, 0.5, 0.5], 'fblr'); f.quad(face, [-0.36, 2.05, 0.045], [0.36, 2.05, 0.045], [0.36, 2.77, 0.045], [-0.36, 2.77, 0.045], roadSignUV(s.kind)); f.quad(pole, [0.24, 2.17, 0.035], [-0.24, 2.17, 0.035], [-0.24, 2.65, 0.035], [0.24, 2.65, 0.035], [0, 0, 1, 1], [0.35, 0.35, 0.35]); }
  }
}
/** Middle part of a wide atlas cell: an arrow is as tall as it is wide. */
const narrow = (u: readonly [number, number, number, number]): [number, number, number, number] => { const m = (u[0] + u[2]) / 2, w = (u[2] - u[0]) * 0.1; return [m - w, u[1], m + w, u[3]]; };
