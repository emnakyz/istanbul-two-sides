/** Lane-following traffic: IDM car following, signals, junction reservations, obstacle braking, spawning out of sight, crash hand-over. */
import * as THREE from 'three';
import { GROUP, RAPIER, STEP, groups, type Physics } from '../physics/physics';
import { buried, heightAt, playable } from '../world/plan';
import { G } from '../rendering/materials';
import { crowdShare, eyes, hitsBody, jamStep, laneChangeSafe, shiftAt } from './rules';
import { along } from '../world/roads';
import { tramLine } from '../world/tram';
import { Rng, clamp, damp, wrapAngle } from '../core/rng';
import type { FleetCar, VehicleLibrary } from '../vehicles/library';
import type { Garage } from '../vehicles/garage';
import type { Vehicle } from '../vehicles/vehicle';
import { groundPose } from '../vehicles/garage';
import type { Connector, Lane, LaneGraph, Path, Signals } from './lanes';

export interface Obstacle { x: number; z: number; r: number; vx: number; vz: number; ped?: boolean; /** Height, to tell the road on a viaduct from the one below; without it the obstacle counts everywhere. */ y?: number }
/** What the right of way needs to know about a car. */
type Rival = Pick<TrafficCar, 'path' | 's' | 'v' | 'yaw' | 'next' | 'uid'>;
export interface TrafficCar { uid: number; car: FleetCar; path: Lane | Connector; s: number; v: number; next: Connector | null; body: RAPIER.RigidBody; yaw: number; ox: number; oz: number; oy: number; wait: number; desire: number; acc: number; honk: number; reserved: Connector | null; odo: number; move: { a: number; from: number; len: number; hold: number } | null; other: Lane | null; think: number; back: number; seen: number; /** Last thing that held the car up, for diagnosis. */ why: string }
const Q = new THREE.Quaternion(), TILT = new THREE.Euler(0, 0, 0, 'YXZ'); let uid = 1;
/** Height on a bridge at arc length s; undefined on the ground. */
const rise = (p: Path, s: number): number | undefined => { if (!p.y) return undefined; const n = p.cum.length - 1, t = clamp(s, 0, p.len); let i = 0, j = n - 1; while (i < j) { const m = (i + j + 1) >> 1; if (p.cum[m]! <= t) i = m; else j = m - 1; } return p.y[i]! + (p.y[i + 1]! - p.y[i]!) * ((t - p.cum[i]!) / (p.cum[i + 1]! - p.cum[i]! || 1)); };

export class Traffic {
  readonly cars: TrafficCar[] = []; max = 14; private readonly rng = new Rng(7788); private readonly held = new Map<string, Map<number, Connector>>(); private spawnT = 0; private readonly ids: string[];
  readonly crashed = new Map<Vehicle, number>(); recoveries = 0; onHonk: (x: number, z: number) => void = () => undefined;
  constructor(private readonly physics: Physics, readonly graph: LaneGraph, readonly signals: Signals, private readonly lib: VehicleLibrary, private readonly garage: Garage) {
    this.line = tramLine(graph);
    const w: Record<string, number> = { sedan: 6, hatchback: 10, suv: 6, taxi: 10, van: 4, bus: 4, oldsedan: 4, pickup: 4, minibus: 4, police: 2 }; this.ids = Object.keys(lib.info).flatMap((i) => Array<string>(w[i] ?? 0).fill(i));
  }

  /** The tram keeps to its line: no lane changes, no way round an obstacle, no reversing. */
  private readonly line; private runTram(focus: THREE.Vector3, visible: (x: number, z: number) => boolean): void {
    if (!this.lib.info.tram || this.cars.some((c) => c.car.id === 'tram')) return;
    for (const l of this.line.lanes) { const s = l.len / 2, p = along(l, s), d = Math.hypot(p.x - focus.x, p.z - focus.z); if (d > 90 && d < 235 && !visible(p.x, p.z) && !this.cars.some((o) => Math.hypot(o.car.pos.x - p.x, o.car.pos.z - p.z) < 16)) { this.add('tram', l, s, 3); return; } }
  }
  /** Lanes of the same road and direction, by index. */
  private sib(l: Lane): Lane[] { let m = this.siblings; if (!m) { m = this.siblings = new Map(); for (const q of this.graph.lanes) { const k = q.edge.id * 2 + (q.dir > 0 ? 1 : 0), a = m.get(k); if (a) a[q.index] = q; else { const n: Lane[] = []; n[q.index] = q; m.set(k, n); } } } return m.get(l.edge.id * 2 + (l.dir > 0 ? 1 : 0))!; }
  private siblings: Map<number, Lane[]> | null = null;
  /** Lanes within reach of the player. */
  private close: Lane[] = []; private readonly around = { x: Infinity, z: Infinity };
  private place(c: TrafficCar, snap: boolean): void {
    const L = c.car.info.length, rear = this.point(c, c.s - L * 0.3), front = this.point(c, c.s + L * 0.3), x = (rear[0] + front[0]) / 2 + c.ox, z = (rear[1] + front[1]) / 2 + c.oz, yaw = Math.atan2(front[0] - rear[0], front[1] - rear[1]) + c.oy, deck = rear[2] !== undefined || front[2] !== undefined, y0 = rear[2] ?? (deck ? heightAt(rear[0], rear[1]) : 0), y1 = front[2] ?? (deck ? heightAt(front[0], front[1]) : 0);
    const turn = wrapAngle(yaw - c.yaw); c.yaw = yaw; if (!snap && c.v > 0.4) c.car.steer = damp(c.car.steer, clamp((turn / (c.v * STEP)) * 2.6, -0.55, 0.55), 8, STEP);
    if (deck) { c.car.pos.set(x, (y0 + y1) / 2, z); c.car.quat.setFromEuler(TILT.set(-Math.atan2(y1 - y0, L * 0.6), yaw, 0)); } else { c.car.pos.set(x, heightAt(x, z), z); c.car.quat.copy(groundPose(x, z, yaw, Q)); } c.car.spin = (c.car.spin + (c.v * STEP) / c.car.info.wheelRadius) % (Math.PI * 2);
    const y = c.car.pos.y + c.car.info.height / 2; if (snap) { c.body.setTranslation({ x, y, z }, true); c.body.setRotation(c.car.quat, true); } c.body.setNextKinematicTranslation({ x, y, z }); c.body.setNextKinematicRotation(c.car.quat);
  }
  /** Position at s, continuing into the previous/next path when s leaves the current one. */
  private point(c: TrafficCar, s: number, shift = c.move ? shiftAt(c.move, c.odo + s - c.s) : 0): readonly [number, number, number?] {
    const q = this.centre(c, s); if (!shift) return q;
    const r = this.centre(c, s + 1), dx = r[0] - q[0], dz = r[1] - q[1], l = Math.hypot(dx, dz) || 1; return [q[0] - (dz / l) * shift, q[1] + (dx / l) * shift, q[2]];
  }
  private centre(c: TrafficCar, s: number): readonly [number, number, number?] {
    let p: Lane | Connector = c.path; if (s > p.len) { const n = p.kind === 'conn' ? p.b : c.next; if (n) { s -= p.len; p = n; } } else if (s < 0) { if (p.kind === 'conn') { p = p.a; s += p.len; } else { const q = along(p, 0); return [q.x + q.tx * s, q.z + q.tz * s, rise(p, 0)]; } }
    const q = along(p, s), over = s - p.len; return over > 0 ? [q.x + q.tx * over, q.z + q.tz * over, rise(p, s)] : [q.x, q.z, rise(p, s)];
  }
  add(id: string, lane: Lane | Connector, s: number, v: number, color?: THREE.Color): TrafficCar {
    const car = this.lib.addCar(id, color ?? this.lib.color(id, this.rng.next())), i = car.info; this.lib.setDriver(car, true); const body = this.physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    this.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(i.width / 2 - 0.06, i.height / 2 - 0.05, i.length / 2).setFriction(0.3).setCollisionGroups(groups(GROUP.vehicle, GROUP.player | GROUP.vehicle | GROUP.camera)), body);
    const c: TrafficCar = { uid: uid++, car, path: lane, s, v, next: null, body, yaw: 0, ox: 0, oz: 0, oy: 0, wait: 0, desire: this.rng.range(0.82, 1.08), acc: 0, honk: 0, reserved: null, odo: 0, move: null, other: null, think: this.rng.next(), back: 0, seen: 0, why: "" }; this.pickNext(c); if (lane.kind === 'conn') this.hold(c, lane); this.place(c, true); this.lib.place(car); this.cars.push(c); return c;
  }
  remove(c: TrafficCar): void { this.release(c); this.cars.splice(this.cars.indexOf(c), 1); this.physics.world.removeRigidBody(c.body); this.lib.removeCar(c.car); }
  private hold(c: TrafficCar, k: Connector): void { let node = this.held.get(k.node); if (!node) this.held.set(k.node, (node = new Map())); node.set(c.uid, k); c.reserved = k; }
  private release(c: TrafficCar): void { if (c.reserved) { this.held.get(c.reserved.node)?.delete(c.uid); c.reserved = null; } }
  /** The way on from this lane; with several lanes the car first picks a turn and then moves over for it. */
  private pickNext(c: TrafficCar, own = false): void {
    const p = c.path; if (p.kind === 'conn') { c.next = null; return; }
    if (c.car.id === 'tram') { c.next = this.line.links.get(p) ?? null; return; }
    let o = !own && p.len > 60 && p.edge.road.lanes >= 4 ? this.sib(p).flatMap((l) => l.out) : p.out;
    if (c.car.id === 'bus' || c.car.id === 'minibus') { const st = o.filter((k) => k.turn === 'S'); if (st.length) o = st; }
    c.next = o.length ? this.rng.pick(o) : null;
  }

  private readonly last = new THREE.Vector3(Infinity, 0, 0); private readonly vel = new THREE.Vector2(); private readonly eye = new THREE.Vector3(); private readonly from = new THREE.Vector3(); private readonly dir = new THREE.Vector3();
  /** A building or wall stands between the camera and this point. */
  private hidden(x: number, y: number, z: number): boolean {
    return eyes(this.eye.x, this.eye.z, x, z).every(([ex, ez]) => { this.from.set(ex, this.eye.y, ez); // a camera spot inside a house is none at all
      this.dir.set(this.eye.x - ex, 0, this.eye.z - ez); const back = this.dir.length(); if (back > 0.1 && this.physics.ray(this.from, this.dir.divideScalar(back), back, GROUP.ground | GROUP.solid) < back) return true;
      this.dir.set(x - ex, y - this.eye.y, z - ez); const d = this.dir.length(); this.dir.divideScalar(d || 1); return this.physics.ray(this.from, this.dir, d, GROUP.ground | GROUP.solid) < d - 2; });
  }
  /** Metres behind the portal of a tunnel; negative on its ramps and everywhere else. */
  private depth(x: number, z: number, y: number | undefined): number { return y === undefined ? -999 : this.graph.net.tunnelAt(x, z, y)?.deep ?? -999; }
  /** Spawns and despawns around the player: appearing far away or out of sight, filling what is looked at first. */
  private populate(focus: THREE.Vector3, visible: (x: number, z: number) => boolean, dt: number): void {
    const moved = Math.hypot(focus.x - this.last.x, focus.z - this.last.z), jumped = moved > 60; if (jumped) this.vel.set(0, 0); else this.vel.lerp(new THREE.Vector2((focus.x - this.last.x) / dt, (focus.z - this.last.z) / dt), 0.3); this.last.copy(focus); this.eye.set(focus.x, focus.y + 2.2, focus.z);
    const max = Math.round(this.max * crowdShare(G.uNight.value, G.uWet.value, 0.65, 0.75)), fast = this.vel.length() > 6;
    // From inside a tunnel nobody sees the streets above, and from there nobody sees far into it
    const deep = this.depth(focus.x, focus.z, focus.y), sees = (x: number, z: number, y: number | undefined): boolean => { const q = this.depth(x, z, y); return !(deep > 36 && q < 0) && !(deep <= 0 && q > 12) && visible(x, z); };
    let shown = 0, spare: TrafficCar | null = null, far = 0;
    for (const c of [...this.cars]) {
      const x = c.car.pos.x, z = c.car.pos.z, d = Math.hypot(x - focus.x, z - focus.z), v = sees(x, z, c.path.y && c.car.pos.y), behind = fast && (x - focus.x) * this.vel.x + (z - focus.z) * this.vel.y < 0;
      if (c.car.id === 'tram') { if (d > 260) this.remove(c); continue; }
      if (c.path.y || deep > 80) { const q = this.depth(x, z, c.path.y && c.car.pos.y); if (deep > 80 ? q < -200 : deep <= 0 && q > 120) { this.remove(c); continue; } } // on the other level: makes room for one the player can meet
      if (d > 250 || (!v && d > 60 && (this.cars.length > max || (behind && d > 90)))) { this.remove(c); continue; }
      if (v && d < 170) shown++; else if (!v && d > 55 && d + (behind ? 100 : 0) > far) { far = d + (behind ? 100 : 0); spare = c; }
    }
    this.runTram(focus, visible); const want = shown < max * 0.75; if (!this.ids.length || (this.cars.length >= max && !(want && spare))) return;
    if (jumped || Math.hypot(focus.x - this.around.x, focus.z - this.around.z) > 40) { this.around.x = focus.x; this.around.z = focus.z; this.close = this.graph.lanes.filter((l) => l.len >= 26 && l.pts.some((p) => Math.hypot(p[0] - focus.x, p[1] - focus.z) < 250)); }
    const lanes = deep > 80 ? this.close.filter((l) => l.edge.road.tube) : this.close; if (!lanes.length) return;
    if (jumped) this.burst = 8; // after a teleport everything is new to the eye anyway
    for (let n = this.burst > 0 ? 8 : 1; n > 0; n--) {
      let best: { l: Lane; s: number; score: number } | null = null;
      for (let k = 0; k < 30 && (!best || best.score < 4); k++) {
        const l = this.rng.pick(lanes); if (this.rng.next() > (l.edge.road.lanes >= 4 ? 1 : l.edge.road.rank === 1 ? 0.75 : 0.35)) continue;
        const s = this.rng.range(6, l.len - 14), p = along(l, s), d = Math.hypot(p.x - focus.x, p.z - focus.z); if (d > 215 || d < (this.burst > 0 ? 18 : 40) || !playable(p.x, p.z, -112)) continue;
        const at = rise(l, s); if (deep <= 0 && this.depth(p.x, p.z, at) > 80) continue; // the way through starts at the portal, not in the middle
        const v = sees(p.x, p.z, at), y = (at ?? heightAt(p.x, p.z)) + 1.2; let score: number;
        if (this.burst > 0) score = v ? 3 : 1;
        else if (v) score = d > (deep > 0 ? 160 : 110) ? 3 : d < 90 && this.hidden(p.x, y, p.z) ? 4 : 0;
        else score = d > 60 ? 1 : 0;
        if (!score) continue; if ((p.x - focus.x) * p.tx + (p.z - focus.z) * p.tz < 0) score += 0.5; if (fast && (p.x - focus.x) * this.vel.x + (p.z - focus.z) * this.vel.y > 0) score += 1;
        if (best && score <= best.score) continue;
        if (this.cars.some((o) => Math.hypot(o.car.pos.x - p.x, o.car.pos.z - p.z) < (l.y ? 30 : 14)) || this.garage.active.some((o) => Math.hypot(o.pos.x - p.x, o.pos.z - p.z) < 14) || this.garage.parked.some((o) => o.stray && Math.hypot(o.x - p.x, o.z - p.z) < 14)) continue;
        best = { l, s, score };
      }
      if (!best || (this.cars.length >= max && best.score < 3)) continue;
      if (this.cars.length >= max) { if (!spare) return; this.remove(spare); spare = null; }
      let { l } = best; let id = this.rng.pick(this.ids); const bus = id === 'bus' || id === 'minibus';
      if (bus && (l.edge.road.lanes < 4 || (id === 'bus' && this.cars.filter((c) => c.car.id === 'bus').length > 1))) id = 'hatchback';
      else if (bus) { const out = this.sib(l); l = out[out.length - 1]!; }
      this.add(id, l, Math.min(best.s, l.len - 14), l.speed * (l.y ? 0.95 : 0.6)); // traffic on the bridge is already at speed
    }
  }
  private burst = 0; private refused = ''; private me: Vehicle | null = null; private rival: Rival | null | undefined;

  step(focus: THREE.Vector3, obstacles: readonly Obstacle[], visible: (x: number, z: number) => boolean, hot: Vehicle | null): void {
    this.me = hot; this.rival = undefined;
    this.signals.update(STEP); this.spawnT -= STEP; this.burst -= STEP * 6; if (this.spawnT <= 0) { this.spawnT = 0.15; this.populate(focus, visible, 0.15); }
    const on = new Map<Lane | Connector, TrafficCar[]>(), put = (p: Lane | Connector, c: TrafficCar): void => { const a = on.get(p); if (a) a.push(c); else on.set(p, [c]); };
    for (const c of this.cars) { put(c.path, c); if (c.other) put(c.other, c); }
    for (const c of [...this.cars]) {
      const p = c.path, half = c.car.info.length / 2; let gap = Infinity, lv = 0, by: Obstacle | null = null; const see = (g: number, v: number, o: Obstacle | null = null, why = 'lane'): void => { if (g < gap) { gap = g; lv = v; by = o; if (v < 0.2) c.why = why; } };
      for (const o of on.get(p)!) if (o !== c && o.s > c.s) see(o.s - c.s - half - o.car.info.length / 2, o.v);
      const nxt: Lane | Connector | null = p.kind === 'conn' ? p.b : c.next?.a === p ? c.next : null, rest = p.len - c.s;
      if (nxt && rest < 55) { for (const o of on.get(nxt) ?? []) see(rest + o.s - half - o.car.info.length / 2, o.v, null, 'next:' + o.uid); if (nxt.kind === 'conn' && rest + nxt.len < 55) for (const o of on.get(nxt.b) ?? []) see(rest + nxt.len + o.s - half - o.car.info.length / 2, o.v, null, 'beyond:' + o.uid); }
      let vmax = c.car.id === 'tram' ? 6 : p.speed * (p.y ? clamp(c.desire, 0.93, 1.05) : c.desire);
      if (p.kind === 'lane') {
        c.think -= STEP; if (c.think <= 0) { c.think = 0.5; this.changeLane(c, on, gap, lv, vmax); }
        if (c.path !== p) continue;
        if (c.next && c.next.a !== p && rest < 38) this.pickNext(c, true); // no room left to move over
        if (c.next && c.next.a === p) {
          if (c.next.turn !== 'S' || p.edge.road.tube) vmax = Math.min(vmax, Math.sqrt(c.next.speed ** 2 + 2 * 1.9 * Math.max(0, rest)));
          // A light that turns red before the car is in takes the right of way back
          if (c.reserved && this.signals.has(c.reserved.node) && this.signals.state(c.reserved.node, p.edge.id).light === 'red' && rest - half > (c.v * c.v) / 10 + 0.5) this.release(c);
          if (c.reserved && c.wait > 4) this.release(c); // blocked before the line: let the others go
          if (rest < Math.max(32, (c.v * c.v) / 4) && !c.reserved && !this.mayEnter(c, c.next, rest, on)) see(Math.max(0.05, rest - half - 0.2), 0, null, 'junction:' + this.refused);
        } else if (!c.next && rest < 3) { if (!visible(c.car.pos.x, c.car.pos.z)) { this.remove(c); continue; } see(0.05, 0, null, 'end'); }
      }
      // Anything standing or moving across the path ahead
      const look = Math.min(40, 5 + c.v * 1.7), hw = c.car.info.width / 2 + 0.28;
      for (const o of obstacles) { if (Math.abs(o.x - c.car.pos.x) > look + 6 || Math.abs(o.z - c.car.pos.z) > look + 6 || Math.abs((o.y ?? c.car.pos.y) - c.car.pos.y) > 3) continue; const slow = Math.hypot(o.vx, o.vz) < 3.4; for (let d = half * 0.6; d < half + look; d += 1.3) { const q = this.point(c, c.s + d), t = slow ? Math.min(1, (d / Math.max(2, c.v)) * 0.7) : 0; if (Math.hypot(o.x + o.vx * t - q[0], o.z + o.vz * t - q[1]) < hw + o.r || Math.hypot(o.x - q[0], o.z - q[1]) < hw + o.r) { const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw); see(Math.max(0.02, d - half - 0.5), Math.max(0, o.vx * fx + o.vz * fz), o, o.ped ? 'person' : 'obstacle'); if (!o.ped || Math.hypot(o.vx, o.vz) < 0.3) c.honk += STEP; /* nobody honks at people who are crossing */ break; } } }
      // Other traffic that is not ahead in the same lane: merging, crossing or passing
      c.seen = 0;
      for (const o of this.cars) {
        if (o === c || (o.path === p && !o.move && !c.move)) continue; const dx = o.car.pos.x - c.car.pos.x, dz = o.car.pos.z - c.car.pos.z, reach = look + o.car.info.length; if (Math.abs(dx) > reach || Math.abs(dz) > reach || Math.abs(o.car.pos.y - c.car.pos.y) > 3) continue;
        const fx = Math.sin(o.yaw), fz = Math.cos(o.yaw), n = o.car.info.length / 2 - 0.8, r = o.car.info.width / 2 - 0.25;
        scan: for (let d = half + 0.4; d < half + Math.min(look, 16); d += 1.2) { const q = this.point(c, c.s + d); for (let k = -1; k <= 1; k++) if (Math.hypot(o.car.pos.x + fx * n * k - q[0], o.car.pos.z + fz * n * k - q[1]) < hw - 0.15 + r) {
          // Two cars that see each other would stand for ever: the older one goes
          if (o.seen === c.uid && c.uid < o.uid && d > half + 1.5) break scan;
          c.seen = o.uid; see(Math.max(0.02, d - half - 0.6), Math.max(0, o.v * (fx * Math.sin(c.yaw) + fz * Math.cos(c.yaw))), null, 'car:' + o.uid); break scan; } }
      }
      // Intelligent driver model
      const T = 1.25, s0 = 1.9, a = c.car.id === 'bus' ? 1.1 : 1.9, b = 2.6; let acc = a * (1 - (c.v / Math.max(0.5, vmax)) ** 4); if (gap < Infinity) { const ss = s0 + Math.max(0, c.v * T + (c.v * (c.v - lv)) / (2 * Math.sqrt(a * b))); acc -= a * (ss / Math.max(0.25, gap)) ** 2; }
      c.acc = clamp(acc, -8.5, a); c.v = Math.max(0, c.v + c.acc * STEP); if (gap < 0.35) c.v = 0;
      let go = c.v * STEP; if (c.back > 0) { go = -1.6 * STEP; c.back += go; c.v = 0; if (c.s + go < half + 0.5) c.back = go = 0; }
      if (go < 0 && c.move?.hold && c.odo + go <= c.move.from) { c.move = null; c.back = 0; }
      c.s += go; c.odo += go; this.lib.setBrake(c.car, c.acc < -0.7 || c.v < 0.15, !!c.path.y && buried(c.car.pos.x, c.car.pos.z, c.car.pos.y));
      if (c.move && c.odo > c.move.from + c.move.len * (c.move.hold ? 2 : 1) + c.move.hold) { c.move = null; c.other = null; }
      // Standing at a red light or in the queue for it is no jam, something in the lane is
      const red = !/^(obstacle|person|car)/.test(c.why) && c.path.kind === 'lane' && this.signals.has(c.path.to) && this.signals.state(c.path.to, c.path.edge.id).light !== 'green' && c.path.len - c.s < 60;
      c.wait = c.v >= 0.2 ? (c.v > 1.5 ? 0 : c.wait) : red ? 0 : c.wait + STEP;
      if (c.honk > 2.6 && c.wait > 2) { c.honk = -9; this.onHonk(c.car.pos.x, c.car.pos.z); } if (c.v > 1) c.honk = 0;
      const k = Math.exp(-c.v * 0.28 * STEP * 1.6); c.ox *= k; c.oz *= k; c.oy *= k;
      if (c.s >= c.path.len) {
        if (c.path.kind === 'lane') { if (c.next?.a !== c.path) this.pickNext(c, true); if (!c.next) { c.s = c.path.len; c.v = 0; } else { c.s -= c.path.len; c.path = c.next; c.next = null; c.other = null; } } else { c.s -= c.path.len; c.path = c.path.b; this.pickNext(c); }
      }
      if (c.reserved && c.path === c.reserved.b && c.s > half + 1) this.release(c);
      this.place(c, false);
      // Nobody stands for long without a reason: drive round, back off, and as a last resort leave while unseen
      if (c.wait > 7 && c.back <= 0 && (Math.floor(c.wait * 60) % 45 === 0)) {
        const how = jamStep(c.wait, gap, visible(c.car.pos.x, c.car.pos.z)), o = by as Obstacle | null;
        if (how === 'recycle') { this.recoveries++; this.remove(c); continue; }
        if (c.car.id === 'tram') { if (how === 'push') this.release(c); continue; }
        // Stopped half way into a lane that is blocked: stays in the old one after all
        if (c.move && !c.move.hold && c.other) { this.stayInLane(c); continue; }
        // People who are walking will be gone in a moment
        if (o?.ped && Math.hypot(o.vx, o.vz) > 0.3) continue;
        if (c.move?.hold && c.odo > c.move.from) { if (this.clearBehind(c, obstacles)) c.back = Math.min(8, c.odo - c.move.from); continue; }
        if (!c.move && (gap < 8 || c.seen) && !this.driveRound(c, obstacles, how === 'push') && how === 'back' && this.clearBehind(c, obstacles)) c.back = 4;
        if (how === 'push') this.release(c);
      }
    }
    this.crashes(hot, visible);
  }
  private changeLane(c: TrafficCar, on: Map<Lane | Connector, TrafficCar[]>, gap: number, lv: number, vmax: number): void {
    const p = c.path as Lane; if (c.move || c.car.id === 'tram' || p.edge.road.lanes < 4 || c.s < 4 || p.len - c.s < 40) return;
    const all = this.sib(p), bus = c.car.id === 'bus' || c.car.id === 'minibus', slow = gap < 25 && lv < vmax * 0.65;
    const goal = c.next && c.next.a !== p ? c.next.a.index : slow ? -1 : bus ? all.length - 1 : p.index;
    if (goal === p.index) return;
    for (const i of goal < 0 ? [p.index - 1, p.index + 1] : [p.index + Math.sign(goal - p.index)]) {
      const t = all[i]; if (!t) continue; const s = (c.s * t.len) / p.len, half = c.car.info.length / 2; let ahead = Infinity, behind = Infinity, vb = 0;
      for (const o of on.get(t) ?? []) { if (o === c) continue; const os = o.path === t ? o.s : (o.s * t.len) / o.path.len, g = Math.abs(os - s) - half - o.car.info.length / 2; if (os >= s) ahead = Math.min(ahead, g); else if (g < behind) { behind = g; vb = o.v; } }
      if (!laneChangeSafe(ahead, behind, c.v, vb) || (goal < 0 && ahead < gap + 10)) continue;
      c.move = { a: (p.index - i) * p.edge.road.laneW, from: c.odo, len: Math.max(16, c.v * 2.4), hold: 0 }; c.other = p; c.path = t; c.s = s;
      if (c.next && c.next.a !== t && (goal < 0 || c.next.a === p)) this.pickNext(c, true);
      return;
    }
  }
  /** Gives up a lane change on the spot; the sideways offset fades as the car drives on. */
  private stayInLane(c: TrafficCar): void {
    const o = c.other!, x = c.car.pos.x, z = c.car.pos.z, yaw = c.yaw; c.s = (c.s * o.len) / c.path.len; c.path = o; c.other = null; c.move = null; c.ox = c.oz = c.oy = 0; this.pickNext(c, true);
    const L = c.car.info.length, rear = this.point(c, c.s - L * 0.3), front = this.point(c, c.s + L * 0.3); c.ox = x - (rear[0] + front[0]) / 2; c.oz = z - (rear[1] + front[1]) / 2; c.oy = wrapAngle(yaw - Math.atan2(front[0] - rear[0], front[1] - rear[1])); c.wait = 0; c.think = 6;
  }
  /** Pulls out around whatever stands in the way, if the other side is free. */
  private driveRound(c: TrafficCar, obstacles: readonly Obstacle[], tight: boolean): boolean {
    const half = c.car.info.length / 2, hw = c.car.info.width / 2, L = 7, hold = 9 + half;
    const y = c.car.pos.y, room = c.path.kind === 'lane' && c.path.edge.road.tube ? c.path.edge : null, mine = room ? room.road.median / 2 + room.road.laneW * ((c.path as Lane).index + 0.5) : 0;
    for (const a of [-3.1, -2.3, 3.1]) {
      if (room && (mine + a < hw + 1 || mine + a > room.hw - hw)) continue; // there is a wall
      const m = { a, from: c.odo, len: L, hold }; let ok = true;
      for (let d = 1; d <= 2 * L + hold + (tight ? 4 : 16) && ok; d += 1.4) {
        const shift = shiftAt(m, c.odo + d), q = this.point(c, c.s + half + d - 1, d > 2 * L + hold ? a : shift), path = d <= 2 * L + hold;
        if (path && (this.graph.net.fields(q[0], q[1])[0] > -hw * 0.6 && q[2] === undefined)) ok = false;
        if (path && d > 2) for (const o of obstacles) if (Math.hypot(o.x - q[0], o.z - q[1]) < hw + o.r + 0.05 && Math.abs((o.y ?? y) - y) < 3) { ok = false; break; }
        for (const o of this.cars) if (o !== c && Math.abs(o.car.pos.y - y) < 3 && hitsBody(q[0], q[1], hw + 0.3 + (path ? 0 : 1), o.car.pos.x, o.car.pos.z, o.yaw, o.car.info.length, o.car.info.width)) { ok = false; break; }
      }
      if (ok) { c.move = m; c.wait = 0; return true; }
    }
    return false;
  }
  private clearBehind(c: TrafficCar, obstacles: readonly Obstacle[]): boolean {
    const half = c.car.info.length / 2, y = c.car.pos.y;
    for (let d = half + 1; d < half + 6; d += 1) { const q = this.point(c, c.s - d); if (obstacles.some((o) => Math.hypot(o.x - q[0], o.z - q[1]) < 1 + o.r && Math.abs((o.y ?? y) - y) < 3) || this.cars.some((o) => o !== c && Math.abs(o.car.pos.y - y) < 3 && Math.hypot(o.car.pos.x - q[0], o.car.pos.z - q[1]) < 1 + o.car.info.length / 2)) return false; }
    return true;
  }
  private mayEnter(c: TrafficCar, k: Connector, rest: number, on: Map<Lane | Connector, TrafficCar[]>): boolean {
    const half = c.car.info.length / 2, lit = this.signals.has(k.node); this.refused = 'light';
    if (lit) { const st = this.signals.state(k.node, k.a.edge.id); if (st.light === 'red') return false; if (st.light === 'yellow' && (rest - half > (c.v * c.v) / 5.5 || ((rest - half) / Math.max(1, c.v) > st.left && rest - half > (c.v * c.v) / 12))) return false; if (st.light === 'green' && st.left < 1 && rest > 14) return false; }
    if (rest - half > Math.max(3, c.v * 1.5)) return rest - half > 12 || c.v < 4; // decide close to the line
    // Leave room behind the junction so that nobody stops on it
    const tail = (on.get(k.b) ?? []).reduce((m, o) => Math.min(m, o.s - o.car.info.length / 2 - (o.v > 3 ? -4 : 0)), Infinity); if (tail < c.car.info.length + 1.5) { this.refused = 'exit full'; return false; }
    for (const h of this.held.get(k.node)?.values() ?? []) if (k.conflicts.has(h.id)) { this.refused = 'held'; return false; }
    // Yield: side roads to the main road, left turns to oncoming traffic, equal roads to the car from the right
    const hx = Math.sin(c.yaw), hz = Math.cos(c.yaw);
    const first = (o: Rival): boolean => {
      if (o.path.kind !== 'lane' || !o.next || o.path.to !== k.node || !k.conflicts.has(o.next.id) || o.v < 1.5) return false; const eta = (o.path.len - o.s) / Math.max(1, o.v), rank = o.path.edge.road.rank - k.a.edge.road.rank;
      const prio = lit ? k.turn === 'L' && o.next.turn !== 'L' && this.signals.state(k.node, o.path.edge.id).light !== 'red' : rank < 0 || (rank === 0 && ((k.turn === 'L' && o.next.turn === 'S') || Math.sin(o.yaw) * -hz + Math.cos(o.yaw) * hx < -0.5));
      return prio && eta < 3.2 && c.wait < 9;
    };
    for (const o of this.cars) if (o !== c && first(o)) { this.refused = 'yield:' + o.uid; return false; }
    if (this.rival === undefined) this.rival = this.player(); const me = this.rival, p = me?.path;
    // Nobody knows which way he will take: all of them count, a turn to the left only where there is nothing else
    if (me && p && (p.kind === 'conn' ? p.node === k.node && k.conflicts.has(p.id) : p.out.some((next) => (next.turn === 'S' || next.turn === 'R' || p.out.every((q) => q.turn === 'L' || q.turn === 'U')) && first({ ...me, next })))) { this.refused = 'yield:player'; return false; }
    this.hold(c, k); return true;
  }
  /** The player at the wheel as one more car on its way to a junction. */
  private player(): Rival | null {
    const v = this.me; if (!v || v.speed < 1.5) return null; const at = this.graph.nearest(v.pos.x, v.pos.z, v.yaw, v.pos.y); if (!at || at.d > 4) return null;
    return { path: at.path, s: at.s, v: v.speed, yaw: v.yaw, next: null, uid: 0 };
  }

  /** A fast simulated car about to touch traffic turns that car into a simulated one, so both react physically. */
  private crashes(hot: Vehicle | null, visible: (x: number, z: number) => boolean): void {
    if (hot && Math.abs(hot.speed) > 2.2) for (const c of [...this.cars]) {
      const dx = c.car.pos.x - hot.pos.x, dz = c.car.pos.z - hot.pos.z, d = Math.hypot(dx, dz), reach = (c.car.info.length + hot.info.length) / 2; if (d > reach + 2.5 || c.car.id === 'tram' || Math.abs(c.car.pos.y - hot.pos.y) > 3) continue;
      const s = Math.sign(hot.speed), closing = (hot.fwd.x * hot.speed - Math.sin(c.yaw) * c.v) * (dx / d) + (hot.fwd.z * hot.speed - Math.cos(c.yaw) * c.v) * (dz / d), along_ = (dx * hot.fwd.x + dz * hot.fwd.z) * s, lat = Math.abs(dx * hot.fwd.z - dz * hot.fwd.x), cs = Math.abs(Math.cos(c.yaw - hot.yaw)), sn = Math.abs(Math.sin(c.yaw - hot.yaw)), ex = (c.car.info.width * cs + c.car.info.length * sn) / 2 + hot.info.width / 2, ey = (c.car.info.length * cs + c.car.info.width * sn) / 2 + hot.info.length / 2;
      if (closing < 2 || along_ < 0 || lat > ex + 0.25 || along_ > ey + closing * 0.12 + 0.25 || this.garage.active.length > 10) continue; this.crash(c);
    }
    for (const [v, t] of [...this.crashed]) {
      if (!this.garage.active.includes(v) || v.driver) { this.crashed.delete(v); continue; } const n = t + STEP; this.crashed.set(v, n); v.input = { throttle: 0, brake: n > 0.35 ? 0.7 : 0, steer: 0, hand: n > 1.2 };
      if (n > 5 && Math.abs(v.speed) < 0.3 && v.contacts >= 3) { const q = this.graph.nearest(v.pos.x, v.pos.z, v.yaw, v.pos.y); if (q && q.d < 3.2 && (q.path.kind === 'conn' || q.path.out.length > 0 || q.s < q.path.len - 8)) { const p = along(q.path, q.s), x = v.pos.x, z = v.pos.z, yaw = v.yaw, { id, color } = v; this.crashed.delete(v); this.garage.remove(v); const c = this.add(id, q.path, q.s, 0, color); c.ox = x - p.x; c.oz = z - p.z; c.oy = wrapAngle(yaw - Math.atan2(p.tx, p.tz)); this.place(c, true); continue; } }
      if (n > 9 && !visible(v.pos.x, v.pos.z)) { this.crashed.delete(v); this.garage.remove(v); } // a wreck off any lane is towed once nobody can see it
    }
  }
  crash(c: TrafficCar): Vehicle { const { id, color, pos } = c.car, x = pos.x, z = pos.z, y = pos.y, yaw = c.yaw, v = c.v; this.remove(c); const n = this.garage.spawn(id, color, x, z, yaw, y); n.body.setLinvel({ x: Math.sin(yaw) * v, y: 0, z: Math.cos(yaw) * v }, true); this.crashed.set(n, 0); return n; }
  frame(): void { for (const c of this.cars) this.lib.place(c.car); }
}
