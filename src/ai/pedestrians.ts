/** Pedestrians: walk the pavement graph alone or in pairs, wait at crossings, bus stops and benches, avoid people, furniture and cars. */
import * as THREE from 'three';
import { GROUP, RAPIER, STEP, groups, type Physics } from '../physics/physics';
import { CharacterView } from '../characters/characterView';
import { Rng, clamp, damp, dampAngle } from '../core/rng';
import { G } from '../rendering/materials';
import { BUS_STOPS, regionAt } from '../world/plan';
import { along, offsetPose } from '../world/roads';
import { crowdShare, eyes } from './rules';
import { World } from '../world/world';
import { buildBuildings, type BoxCollider } from '../world/buildings';
import { ChunkedBuilder } from '../world/meshBuilder';
import type { Lot } from '../world/lots';
import type { RoadNetwork } from '../world/roads';
import type { PedGraph, PedLink, PedNode } from './pedgraph';
import type { Signals } from './lanes';
import type { Obstacle } from './traffic';

export interface Mover { x: number; z: number; vx: number; vz: number; r: number; half: number; /** Heading of a tram: people walk round it and step off its track without a fright. */ yaw?: number }
interface Ped { view: CharacterView; body: RAPIER.RigidBody; x: number; z: number; y: number; vx: number; vz: number; yaw: number; at: PedNode; link: PedLink | null; pref: number; side: number; wait: number; stuck: number; pause: number; dodge: number; dx: number; dz: number; live: boolean; anim: number; idle: string | null; old: boolean; /** In a suit: met most often among the office towers. */ office: boolean; mate: Ped | null; seat: boolean; avoid: number; avoidT: number; tick: number; /** Way to face while stopped at a shop window. */ face: number | null }
interface Spot { x: number; z: number; yaw: number; seat: boolean }
const RAD = 0.27;

export interface ShopWindow { x: number; z: number; /** Out of the glass, towards the street. */ nx: number; nz: number }
/** The glass of the shop fronts of one house, taken from the generator that draws them: no shop or a lowered shutter, no window. */
export function shopWindows(lot: Lot): ShopWindow[] {
  if (!lot.shop || lot.back) return [];
  const b = new ChunkedBuilder(1e9), out: ShopWindow[] = [], nx = Math.sin(lot.yaw), nz = Math.cos(lot.yaw); buildBuildings([lot], b, b, b);
  for (const [k, s] of b.soups) if (k.endsWith('|shopGlass')) for (let i = 0; i < s.pos.length; i += 18) out.push({ x: (s.pos[i]! + s.pos[i + 6]!) / 2, z: (s.pos[i + 2]! + s.pos[i + 8]!) / 2, nx, nz }); // two triangles a pane: first and third corner are opposite
  return out;
}
export class ShopFronts {
  private readonly cells = new Map<number, Lot[]>(); private readonly panes = new Map<Lot, ShopWindow[]>();
  constructor(lots: readonly Lot[]) { for (const l of lots) if (l.shop && !l.back) { const k = Math.floor(l.x / 32) * 4096 + Math.floor(l.z / 32), a = this.cells.get(k); if (a) a.push(l); else this.cells.set(k, [l]); } }
  /** Heading to the middle of a window that lies straight ahead of whoever turns to it (within 20 degrees), at most 5 m away, or null. */
  gaze(x: number, z: number): number | null {
    const i = Math.floor(x / 32), j = Math.floor(z / 32); let best: number | null = null, near = 5, built = false;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const l of this.cells.get((i + a) * 4096 + j + b) ?? []) {
      if (Math.hypot(l.x - x, l.z - z) > Math.hypot(l.w, l.d) / 2 + 5) continue;
      let panes = this.panes.get(l); if (!panes) { if (built) continue; built = true; this.panes.set(l, (panes = shopWindows(l))); } // up to 9 ms for a house: one at a time, the others wait for the next stop
      for (const w of panes) { const dx = w.x - x, dz = w.z - z, d = Math.hypot(dx, dz); if (d < near && d > 0.6 && -(dx * w.nx + dz * w.nz) > d * Math.cos(Math.PI / 9)) { near = d; best = Math.atan2(dx, dz); } }
    }
    return best;
  }
}

/** Not used by the game any more (ShopFronts took over); tests/unit/cats.test.ts still imports it: delete both together. */
export function windowYaw(blocked: (x: number, z: number) => boolean, x: number, z: number, ux: number, uz: number): number | null {
  for (const d of [1.2, 2, 2.8]) for (const s of [1, -1]) if (blocked(x - uz * s * d, z + ux * s * d)) return Math.atan2(-uz * s, ux * s);
  return null;
}

export class Pedestrians {
  readonly peds: Ped[] = []; max = 0; private readonly rng = new Rng(4141); private spawnT = 0; private readonly grid = new Map<number, { x: number; z: number; r: number }[]>(); dodges = 0; readonly root = new THREE.Group();
  /** Benches to sit on and bus stops to wait at. */
  private readonly spots: Spot[] = [];
  private readonly fronts: ShopFronts;
  constructor(private readonly physics: Physics, readonly graph: PedGraph, private readonly net: RoadNetwork, private readonly signals: Signals, colliders: readonly BoxCollider[], lots: readonly Lot[] = []) {
    this.fronts = new ShopFronts(lots);
    for (const c of colliders) { const r = Math.max(c.hx, c.hz); if (r > 1.6 || c.tag === 'median' || c.tag === 'platform' || c.tag === 'invisible') continue; const k = cell(c.x, c.z), a = this.grid.get(k), o = { x: c.x, z: c.z, r }; if (a) a.push(o); else this.grid.set(k, [o]); }
    for (const c of colliders) if (c.hx === 0.85 && c.hz === 0.3 && Math.abs(c.y - c.hy - World.surface(c.x, c.z, net)) < 0.3) this.spots.push({ x: c.x, z: c.z, yaw: c.yaw, seat: true });
    for (const b of BUS_STOPS) {
      const e = net.edges.find((q) => (q.a === b.a && q.b === b.b) || (q.a === b.b && q.b === b.a)); if (!e) continue;
      const fwd = e.a === b.a, p = along(e, e.len * (fwd ? b.t : 1 - b.t)), sd = fwd ? b.side : -b.side, off = sd * (e.hw + Math.min(2.3, e.road.walk - 0.9) - 0.3), yaw = Math.atan2(p.tz * sd, -p.tx * sd);
      for (const k of [-1.1, -0.1, 1]) { const q = offsetPose({ ...p, x: p.x + p.tx * k, z: p.z + p.tz * k }, off); this.spots.push({ x: q[0], z: q[1], yaw, seat: false }); }
    }
    // Café chairs of the pedestrian streets: two to a table, facing each other
    for (const c of colliders) if (c.hx === 0.35 && c.hy === 0.38 && net.fields(c.x, c.z)[3] < 0) for (const k of [1, -1]) this.spots.push({ x: c.x + Math.sin(c.yaw) * 0.78 * k, z: c.z + Math.cos(c.yaw) * 0.78 * k, yaw: c.yaw + (k > 0 ? Math.PI : 0), seat: true });
    this.anglers();
  }
  /** Anglers at the railing of the low bridge. */
  private anglers(): void { for (const e of this.net.edges) if (e.y && e.road.speed <= 15) for (let s = 16; s < e.len - 12; s += 6.5) for (const sd of [1, -1]) { const p = along(e, s + sd * 1.6), q = offsetPose(p, sd * (e.hw + e.road.walk - 0.62)); this.spots.push({ x: q[0], z: q[1], yaw: Math.atan2(-p.tz * sd, p.tx * sd), seat: false }); } }
  async load(ids: string[], count: number, add: (v: CharacterView) => void): Promise<void> {
    for (let i = 0; i < count; i++) {
      const view = await CharacterView.create(ids[i % ids.length]!); add(view); view.root.visible = false; const id = ids[i % ids.length]!, old = id === 'ped_03' || id === 'ped_11'; view.root.scale.setScalar(old ? this.rng.range(0.93, 0.98) : this.rng.range(0.94, 1.06));
      const body = this.physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -50, 0)); this.physics.world.createCollider(RAPIER.ColliderDesc.capsule(0.6, 0.25).setTranslation(0, 0.86, 0).setCollisionGroups(groups(GROUP.npc, GROUP.player)), body);
      this.peds.push({ view, body, x: 0, z: 0, y: -50, vx: 0, vz: 0, yaw: 0, at: this.graph.nodes[0]!, link: null, pref: 1.3, side: 0, wait: 0, stuck: 0, pause: 0, dodge: 0, dx: 0, dz: 0, live: false, anim: 0, idle: null, old, office: id === 'ped_04' || id === 'ped_11', mate: null, seat: false, avoid: 0, avoidT: 0, tick: i, face: null });
    }
  }
  get active(): number { return this.peds.reduce((n, p) => n + (p.live ? 1 : 0), 0); }
  private hide(p: Ped): void { p.live = false; p.mate = null; p.view.root.visible = false; p.body.setNextKinematicTranslation({ x: p.x, y: -50, z: p.z }); }

  private readonly last = new THREE.Vector3(Infinity, 0, 0); private burst = 0; private readonly eye = new THREE.Vector3(); private readonly from = new THREE.Vector3(); private readonly dir = new THREE.Vector3();
  /** A building or wall stands between the camera and this point. */
  private hidden(x: number, y: number, z: number): boolean {
    return eyes(this.eye.x, this.eye.z, x, z).every(([ex, ez]) => { this.from.set(ex, this.eye.y, ez); // a camera spot inside a house is none at all
      this.dir.set(this.eye.x - ex, 0, this.eye.z - ez); const back = this.dir.length(); if (back > 0.1 && this.physics.ray(this.from, this.dir.divideScalar(back), back, GROUP.ground | GROUP.solid) < back) return true;
      this.dir.set(x - ex, y - this.eye.y, z - ez); const d = this.dir.length(); this.dir.divideScalar(d || 1); return this.physics.ray(this.from, this.dir, d, GROUP.ground | GROUP.solid) < d - 1; });
  }
  /** How good a place to appear: 0 would be noticed, higher is seen sooner. */
  private rate(x: number, z: number, focus: THREE.Vector3, visible: (x: number, z: number) => boolean): number {
    const d = Math.hypot(x - focus.x, z - focus.z); if (d > 93 || d < (this.burst > 0 ? 9 : 14)) return 0;
    const v = visible(x, z); if (this.burst > 0) return v ? 3 : 1;
    if (!v) return d < 45 ? 1.5 : 0.5;
    if (d > 66) return 3;
    const y = World.surface(x, z, this.net, focus.y); return this.hidden(x, y + 1.7, z) && this.hidden(x, y + 0.5, z) ? 4 : 0;
  }
  /** 0…1: in or beside the pedestrian streets and squares in the heart of the city (region density 2 and more) more people are out, as many as the cars leave time for: all with 6 cars within 90 m, none with 12. They also stay closer to the player, so that the street looks full. */
  private throng = 0;
  private populate(focus: THREE.Vector3, visible: (x: number, z: number) => boolean, cars: number): void {
    this.throng = regionAt(focus.x, focus.z).pedDensity >= 2 && (this.net.fields(focus.x, focus.z)[3] < 4 || this.net.carFree(focus.x, focus.z)) ? clamp((12 - cars) / 6, 0, 1) : 0;
    if (Math.hypot(focus.x - this.last.x, focus.z - this.last.z) > 40) this.burst = 1; this.last.copy(focus); this.eye.set(focus.x, focus.y + 2.2, focus.z);
    const t = this.throng, max = Math.round(Math.min(this.max * (1 + t), this.peds.length) * crowdShare(G.uNight.value, G.uWet.value, 0.5 + 0.35 * t, 0.5 + 0.2 * t));
    let live = 0, shown = 0, spare: Ped | null = null, far = 25;
    for (const p of this.peds) if (p.live) {
      const d = Math.hypot(p.x - focus.x, p.z - focus.z), v = visible(p.x, p.z); if (d > 108 - 24 * t || (!v && d > 40 && live >= max)) { this.hide(p); continue; }
      live++; if (v && d < 95) shown++; else if (!v && d > far) { far = d; spare = p; }
    }
    // Whoever is behind the player moves on to where he is looking
    if (live >= max && shown < max * (t ? 0.5 : 0.7) && spare) { this.hide(spare); live--; }
    for (let n = this.burst > 0 ? max : 1; n > 0 && live < max; n--) {
      const idle = this.peds.filter((q) => !q.live), suits = /^(levent|maslak)$/.test(regionAt(focus.x, focus.z).id) && this.rng.chance(0.6) ? idle.filter((q) => q.office) : [], free = suits.length ? suits : idle; const p = free[this.rng.int(0, Math.max(0, free.length - 1))]; if (!p) return;
      if (!this.spawn(p, focus, visible)) continue; live++;
      const q = free.find((o) => o !== p && !o.live);
      if (q && live < max && p.pause <= 0 && this.rate(p.x, p.z, focus, visible) > 0 && this.rng.chance(t ? 0.5 : 0.28)) { // two walking together
        this.place(q, p.at, p.x, p.z); q.link = p.link; q.mate = p; q.pref = p.pref; p.side = -0.3; q.side = 0.32; const l = p.link; if (l) { const L = l.len || 1; q.x -= ((l.to.z - p.at.z) / L) * 0.62; q.z += ((l.to.x - p.at.x) / L) * 0.62; } if (this.graph.blocked(q.x, q.z)) { q.x = p.x; q.z = p.z; } q.yaw = p.yaw; q.body.setTranslation({ x: q.x, y: q.y, z: q.z }, true); live++;
        // Where the street is for walking, now and then three: the third on the other side of the first
        const u = t && l && live < max && this.rng.chance(0.3) ? free.find((o) => !o.live) : undefined;
        if (u && l) { const L = l.len || 1; this.place(u, p.at, p.x + ((l.to.z - p.at.z) / L) * 0.62, p.z - ((l.to.x - p.at.x) / L) * 0.62); u.link = l; u.mate = p; u.pref = p.pref; u.side = -0.95; u.yaw = p.yaw; if (this.graph.blocked(u.x, u.z)) { u.x = p.x; u.z = p.z; } u.body.setTranslation({ x: u.x, y: u.y, z: u.z }, true); live++; }
      }
    }
  }
  private place(p: Ped, n: PedNode, x: number, z: number): void {
    p.live = true; p.at = n; p.x = x; p.z = z; p.y = World.surface(x, z, this.net, n.y); p.vx = p.vz = 0; p.wait = p.stuck = p.dodge = p.pause = p.avoidT = 0; p.idle = null; p.face = null; p.seat = false; p.mate = null; p.view.setState(null); p.view.root.visible = true;
  }
  private spawn(p: Ped, focus: THREE.Vector3, visible: (x: number, z: number) => boolean): boolean {
    const taken = (x: number, z: number, r: number): boolean => this.peds.some((o) => o.live && Math.hypot(o.x - x, o.z - z) < r);
    // Now and then somebody who is waiting for a bus or resting on a bench
    if (this.rng.chance(this.throng ? 0.3 : 0.14) && (!this.throng || this.peds.reduce((n, o) => n + (o.live && o.seat ? 1 : 0), 0) < 7)) {
      const near = this.spots.filter((s) => Math.abs(s.x - focus.x) < 90 && Math.abs(s.z - focus.z) < 90 && !taken(s.x, s.z, 0.8));
      for (let k = 0; k < 6 && near.length; k++) { // rate() casts rays: a few random places, not every bench in reach
        const s = near.splice(this.rng.int(0, near.length - 1), 1)[0]!; if (this.rate(s.x, s.z, focus, visible) <= 0) continue; const n = this.graph.near(s.x, s.z, 14).filter((q) => q.spawn).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0];
        if (n) { this.place(p, n, s.x, s.z); p.link = null; p.pause = this.rng.range(30, 90); p.yaw = s.yaw; p.seat = s.seat && p.view.has('sit'); p.idle = p.seat ? 'sit' : 'idle'; p.view.setState(p.idle, { fade: 0.01 }); p.body.setTranslation({ x: p.x, y: p.y, z: p.z }, true); return true; }
      }
    }
    const list = this.graph.near(focus.x, focus.z, 93 - 17 * this.throng); if (!list.length) return false;
    let best: PedNode | null = null, score = 0;
    for (let k = 0; k < 24 && score < 4; k++) {
      const n = this.rng.pick(list); if (this.throng ? n.busy < 5 && (n.busy < 3 || this.rng.next() > 0.12) : this.rng.next() > n.busy) continue; if (!n.spawn) continue; /* the crowd stays where no cars are, most of it on the avenue itself */
      const r = this.rate(n.x, n.z, focus, visible); if (r > score && !taken(n.x, n.z, 2)) { best = n; score = r; }
    }
    if (!best) return false;
    let x = best.x + this.rng.range(-0.4, 0.4), z = best.z + this.rng.range(-0.4, 0.4); if (this.graph.blocked(x, z)) { x = best.x; z = best.z; }
    this.place(p, best, x, z); p.pref = p.old ? this.rng.range(0.9, 1.15) : this.rng.range(1.15, 1.65); p.side = this.rng.range(0.05, 0.5); p.pause = this.rng.chance(0.1) ? this.rng.range(6, 20) : 0; this.choose(p, null);
    // Most of those who appear head the player's way, so that they stay in sight
    if (this.rng.chance(0.65)) { const t = best.links.reduce<PedLink | null>((m, l) => (!m || Math.hypot(l.to.x - focus.x, l.to.z - focus.z) < Math.hypot(m.to.x - focus.x, m.to.z - focus.z) ? l : m), null); if (t) p.link = t; }
    p.yaw = p.link ? Math.atan2(p.link.to.x - p.x, p.link.to.z - p.z) : 0; p.body.setTranslation({ x: p.x, y: p.y, z: p.z }, true); return true;
  }
  private choose(p: Ped, from: PedNode | null): void {
    const m = p.mate; if (m?.live && m.at === p.at && m.link) { p.link = m.link; p.wait = 0; return; }
    const all = p.at.links.filter((l) => l.to.links.length > 0), o = all.filter((l) => l.to !== from), list = o.length ? o : all; if (!list.length) { p.link = null; return; }
    // Prefer going straight on; crossings are taken less often than corners
    const w = list.map((l) => { const L = l.len || 1, dx = (l.to.x - p.at.x) / L, dz = (l.to.z - p.at.z) / L, f = from ? (dx * (p.at.x - from.x) + dz * (p.at.z - from.z)) / (Math.hypot(p.at.x - from.x, p.at.z - from.z) || 1) : 0; return (0.35 + Math.max(0, f + 0.2)) * (l.cross ? 0.55 : 1) * Math.max(1, l.to.busy); }), sum = w.reduce((a, b) => a + b, 0);
    let t = this.rng.next() * sum, i = 0; while (i < list.length - 1 && (t -= w[i]!) > 0) i++; p.link = list[i]!; p.wait = 0;
  }
  private mayCross(p: Ped, l: PedLink, cars: readonly Mover[]): boolean {
    const c = l.cross!, need = l.len / p.pref + 1; if (this.signals.has(c.node)) { const s = this.signals.state(c.node, c.edge); return s.light === 'red' && s.left > need; }
    return !cars.some((m) => { const v = Math.hypot(m.vx, m.vz); if (v < 0.6) return false; const mx = (p.at.x + l.to.x) / 2 - m.x, mz = (p.at.z + l.to.z) / 2 - m.z, d = Math.hypot(mx, mz); return d < 5 + v * 3.2 && (mx * m.vx + mz * m.vz) / (d * v) > 0.6; });
  }

  /** Inside a house or garden wall, or further out on the road than before (crossings aside). */
  private barred(p: Ped, x: number, z: number): boolean {
    if (this.graph.blocked(x, z) && !this.graph.blocked(p.x, p.z)) return true;
    if (p.link?.cross || p.dodge > 0) return false;
    const f = this.net.fields(x, z)[0]; return f < 0.02 && f < this.net.fields(p.x, p.z)[0];
  }
  private move(p: Ped, dx: number, dz: number): void {
    if (!this.barred(p, p.x + dx, p.z + dz)) { p.x += dx; p.z += dz; } else if (!this.barred(p, p.x + dx, p.z)) p.x += dx; else if (!this.barred(p, p.x, p.z + dz)) p.z += dz;
  }
  step(focus: THREE.Vector3, player: { x: number; z: number } | null, cars: readonly Mover[], visible: (x: number, z: number) => boolean, extra: readonly { x: number; z: number }[]): void {
    this.spawnT -= STEP; this.burst -= STEP; if (this.spawnT <= 0) { this.spawnT = 0.12; this.populate(focus, visible, cars.reduce((n, c) => n + (Math.hypot(c.x - focus.x, c.z - focus.z) < 90 ? 1 : 0), 0)); }
    for (const p of this.peds) {
      if (!p.live) continue; const l = p.link; let gx = 0, gz = 0, speed = 0; p.tick++;
      if (p.mate && (!p.mate.live || Math.hypot(p.mate.x - p.x, p.mate.z - p.z) > 6)) p.mate = null;
      if (p.pause > 0) {
        p.pause -= STEP; if (!p.idle) { const m = p.mate ?? this.peds.find((o) => o.mate === p); p.idle = m ? 'talk' : this.rng.pick(['phone', 'phone', 'listen']); if (!p.view.has(p.idle)) p.idle = 'idle'; p.view.setState(p.idle, { fade: 0.35 }); if (m) p.yaw = Math.atan2(m.x - p.x, m.z - p.z); }
        if (p.pause <= 0) { p.idle = null; p.face = null; p.view.setState(null, { fade: 0.35 }); if (p.seat) { p.seat = false; p.x += Math.sin(p.yaw) * 0.55; p.z += Math.cos(p.yaw) * 0.55; } if (!p.link) this.choose(p, null); }
        else if (p.seat) { p.body.setNextKinematicTranslation({ x: p.x, y: p.y, z: p.z }); continue; }
      } else if (l) {
        // Keep to the right of the link so that opposite flows pass each other
        const L = l.len || 1, ux = (l.to.x - p.at.x) / L, uz = (l.to.z - p.at.z) / L, tx = l.to.x - uz * p.side, tz = l.to.z + ux * p.side, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz), done = (p.x - p.at.x) * ux + (p.z - p.at.z) * uz;
        if (d < 0.7 || done > l.len - 0.2) { const from = p.at; p.at = l.to; this.choose(p, from); if ((!p.mate || this.throng) && !p.link?.cross && this.rng.chance(this.throng ? 0.05 : 0.015)) p.pause = this.rng.range(5, 16); continue; }
        // Somebody alone stops at a shop window now and then
        if (p.tick % 15 === 0 && !p.mate && !l.cross && this.rng.chance(0.02) && !this.peds.some((o) => o.mate === p)) { const yaw = this.fronts.gaze(p.x + p.vx / 5, p.z + p.vz / 5); /* where the last step ends */ if (yaw !== null) { p.face = yaw; p.pause = this.rng.range(4, 11); p.idle = p.view.has('idle_look') ? 'idle_look' : 'idle'; p.view.setState(p.idle, { fade: 0.35 }); continue; } }
        speed = p.pref; const m = p.mate; if (m && m.link === l) speed = m.pause > 0 ? 0 : p.pref * clamp(1 + ((m.x - p.x) * ux + (m.z - p.z) * uz) * 0.5, 0.6, 1.35);
        if (l.cross && done < 1) {
          if (!this.mayCross(p, l, cars)) { speed = 0; p.wait += STEP; if (p.wait > 40) { this.choose(p, null); continue; } if (p.view.has('idle_look')) p.view.setState('idle_look', { fade: 0.4 }); } // looks at the lights and the traffic
          else if (p.view.current === 'idle_look') p.view.setState(null, { fade: 0.25 });
        } else if (l.cross) speed = p.pref * 1.12;
        // Aim at a point a little ahead on the offset line, not straight at the far node
        const ahead = clamp(done + 2.2, 0, l.len), ax = p.at.x + ux * ahead - uz * p.side - p.x, az = p.at.z + uz * ahead + ux * p.side - p.z, al = Math.hypot(ax, az) || 1; gx = ax / al; gz = az / al;
      }
      let wx = gx * speed, wz = gz * speed;
      if (speed > 0) {
        const push = (ox: number, oz: number, r: number, k: number): void => { const dx = p.x - ox, dz = p.z - oz, d = Math.hypot(dx, dz) || 0.01, m = r + RAD; if (d > m + 1.5) return; const front = -(dx * gx + dz * gz) / d; if (d > m && front < 0.15) return; const s = dx * -gz + dz * gx >= 0 ? 1 : -1, a = clamp((m + 1.5 - d) / 1.5, 0, 1) * k; wx += -gz * s * a * speed; wz += gx * s * a * speed; if (d < m + 0.12) { wx += (dx / d) * 0.9; wz += (dz / d) * 0.9; } };
        const cx = Math.floor(p.x / 4), cz = Math.floor(p.z / 4); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of this.grid.get((cx + i) * 4096 + cz + j) ?? []) push(o.x, o.z, o.r, 1);
        for (const o of this.peds) if (o !== p && o !== p.mate && o.mate !== p && o.live) push(o.x, o.z, RAD, 0.75); if (player) push(player.x, player.z, 0.3, 0.9); for (const o of extra) push(o.x, o.z, 0.3, 0.9);
        for (const c of cars) if (c.yaw !== undefined && Math.abs(c.x - p.x) < 9 && Math.abs(c.z - p.z) < 9) for (let k = -2; k <= 2; k++) push(c.x + Math.sin(c.yaw) * k * 1.7, c.z + Math.cos(c.yaw) * k * 1.7, c.r + 0.1, 1);
        const m = Math.hypot(wx, wz), cap = speed * 1.1; if (m > cap) { wx *= cap / m; wz *= cap / m; }
        // Parked cars and street furniture right ahead: step round them
        if (p.tick % 10 === 0 && !l?.cross && !this.physics.capsuleFree(p.x + gx * 0.7, p.y, p.z + gz * 0.7, 0.24, 0.5, p.body)) { p.avoidT = 0.8; p.avoid = this.physics.capsuleFree(p.x + gx * 0.5 - gz * 0.7, p.y, p.z + gz * 0.5 + gx * 0.7, 0.24, 0.5, p.body) && !this.graph.blocked(p.x - gz * 0.7, p.z + gx * 0.7) ? 1 : -1; }
        if (p.avoidT > 0) { p.avoidT -= STEP; wx = wx * 0.4 - gz * p.avoid * speed; wz = wz * 0.4 + gx * p.avoid * speed; }
      }
      // A car bearing down on us: jump aside, perpendicular to its path
      for (const c of cars) { const v = Math.hypot(c.vx, c.vz); if (v < 2.5 || c.yaw !== undefined) continue; const rx = p.x - c.x, rz = p.z - c.z, f = (rx * c.vx + rz * c.vz) / v, lat = (rx * -c.vz + rz * c.vx) / v; if (f > -c.half && f < c.half + v * 1.05 && Math.abs(lat) < c.r + 0.75) { if (p.dodge <= 0) this.dodges++; const s = lat >= 0 ? 1 : -1; p.dodge = 0.55; p.dx = (-c.vz / v) * s; p.dz = (c.vx / v) * s; if (f < c.half + 0.6 && Math.abs(lat) < c.r + 0.3) this.move(p, p.dx * 0.09, p.dz * 0.09); } }
      for (const c of cars) if (c.yaw !== undefined) {
        const s = Math.sin(c.yaw), k = Math.cos(c.yaw), rx = p.x - c.x, rz = p.z - c.z, f = rx * s + rz * k, lat = rx * k - rz * s, v = c.vx * s + c.vz * k;
        if (Math.abs(lat) < c.r + 0.5 && (Math.abs(f) < c.half + 0.3 || (Math.abs(v) > 0.3 && f * v > 0 && Math.abs(f) < c.half + 3 + Math.abs(v) * 2.4))) { const e = lat >= 0 ? 1.5 : -1.5; wx = k * e; wz = -s * e; if (p.pause > 0) p.pause = 0.01; }
      }
      if (p.dodge > 0) { p.dodge -= STEP; wx = p.dx * 4.4; wz = p.dz * 4.4; if (p.pause > 0) p.pause = 0.01; }
      p.vx = damp(p.vx, wx, p.dodge > 0 ? 12 : 5, STEP); p.vz = damp(p.vz, wz, p.dodge > 0 ? 12 : 5, STEP); this.move(p, p.vx * STEP, p.vz * STEP);
      // Nobody stands inside anybody else
      for (const o of this.peds) if (o !== p && o.live && !o.seat) { const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz); if (d < 0.5) { const k = (0.5 - d) * 0.5; this.move(p, (d > 0.01 ? dx / d : 1) * k, (d > 0.01 ? dz / d : 0) * k); } }
      // The player is solid: a walker gives way instead of shoving him along, and turns back if he stays in the way
      if (player) { const dx = p.x - player.x, dz = p.z - player.z, d = Math.hypot(dx, dz); if (d < 0.62 && d > 0.01) { this.move(p, (dx / d) * (0.62 - d), (dz / d) * (0.62 - d)); p.stuck += STEP * 3; } }
      const v = Math.hypot(p.vx, p.vz); if (v > 0.15) p.yaw = dampAngle(p.yaw, Math.atan2(p.vx, p.vz), 7, STEP); else if (p.face !== null) p.yaw = dampAngle(p.yaw, p.face, 4, STEP); else if (l?.cross && speed === 0) p.yaw = dampAngle(p.yaw, Math.atan2(gx, gz), 4, STEP);
      p.y = damp(p.y, World.surface(p.x, p.z, this.net, p.y), 14, STEP); p.stuck = speed > 0 && v < 0.25 ? p.stuck + STEP : Math.max(0, p.stuck - STEP * 2);
      if (p.stuck > 2.5) { p.stuck = 0; p.mate = null; const a = p.at; p.at = p.link?.to ?? a; p.link = p.at.links.find((q) => q.to === a) ?? null; if (!p.link) this.choose(p, null); p.side = this.rng.range(-0.2, 0.55); }
      p.body.setNextKinematicTranslation({ x: p.x, y: p.y, z: p.z });
    }
  }
  /** People currently on a carriageway, for traffic braking. */
  obstacles(out: Obstacle[]): void { for (const p of this.peds) if (p.live && (p.link?.cross || p.dodge > 0) && this.net.fields(p.x, p.z)[0] < 0.4) out.push({ x: p.x, z: p.z, r: 0.35, vx: p.vx, vz: p.vz, ped: true }); }
  frame(dt: number, cam: THREE.Vector3, visible: (x: number, z: number) => boolean): void {
    for (const p of this.peds) {
      if (!p.live) continue; const r = p.view.root, d = Math.hypot(p.x - cam.x, p.z - cam.z); r.visible = d < 95 && (d < 18 || visible(p.x, p.z)); r.position.set(p.x, p.y, p.z); r.rotation.set(0, p.yaw, 0); p.view.speed = Math.hypot(p.vx, p.vz);
      // Distant walkers animate at a third of the frame rate
      p.anim += dt; if (r.visible && (d < 32 || p.anim > 0.05)) { p.view.update(p.anim); p.anim = 0; } else if (!r.visible) p.anim = 0;
    }
  }
}
const cell = (x: number, z: number): number => Math.floor(x / 4) * 4096 + Math.floor(z / 4);
