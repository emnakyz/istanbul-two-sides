/** Police: witnesses offences, sends patrol cars that drive the road graph, searches the last known place and arrests without violence. */
import * as THREE from 'three';
import { GROUP, RAPIER, STEP, groups, type Physics } from '../physics/physics';
import { heightAt, type V2 } from '../world/plan';
import { along, type RoadNetwork } from '../world/roads';
import { World } from '../world/world';
import { Rng, clamp, damp, wrapAngle } from '../core/rng';
import type { VehicleLibrary, VehicleRig } from '../vehicles/library';
import { roadPose, type Garage } from '../vehicles/garage';
import type { Vehicle } from '../vehicles/vehicle';
import { LEVEL, levelAt, type Lane, type LaneGraph, type Signals } from './lanes';
import type { Traffic, Obstacle } from './traffic';
import type { Pedestrians } from './pedestrians';
import { ARREST_SECONDS, OFFENCE_TEXT, arrestTick, carsFor, escapeAfter, fineFor, raise, spawnAllowed, speeding, type Offence } from './wanted';

export interface Suspect { pos: THREE.Vector3; yaw: number; /** Where the player looks. */ look: number; speed: number; car: Vehicle | null }
export interface Patrol { rig: VehicleRig; body: RAPIER.RigidBody; pos: THREE.Vector3; yaw: number; v: number; path: V2[]; i: number; plan: number; blocked: number; swerve: number; spin: number; goal: V2; lamps: THREE.MeshStandardMaterial[]; leaving: boolean }
const SIGHT = 65, Q = new THREE.Quaternion();

export class Police {
  level = 0; readonly cars: Patrol[] = []; readonly last = new THREE.Vector3(); seen = false;
  private unseen = 0; private arrest = 0; private spawnT = 0; private blink = 0; private readonly rng = new Rng(911);
  private readonly cool = new Map<Offence, number>(); private fast = 0; private wrong = 0; private lane: Lane | null = null; private readonly struck = new Set<Vehicle>(); private lookT = 0;
  /** Distance and view test of the latest appearance, for verification. */
  lastSpawn: { d: number; visible: boolean } | null = null;
  onMessage: (s: string) => void = () => undefined; onArrest: (fine: number) => void = () => undefined; onSiren: (gain: number) => void = () => undefined;

  constructor(private readonly physics: Physics, private readonly lib: VehicleLibrary, private readonly traffic: Traffic, private readonly peds: Pedestrians, private readonly signals: Signals, private readonly garage: Garage, private readonly net: RoadNetwork, private readonly scene: THREE.Object3D) {}
  private get graph(): LaneGraph { return this.traffic.graph; }
  private siblings: Map<number, Lane[]> | null = null;
  private get beside(): Map<number, Lane[]> { if (!this.siblings) { this.siblings = new Map(); for (const l of this.graph.lanes) { const k = l.edge.id * 2 + (l.dir > 0 ? 1 : 0), a = this.siblings.get(k); if (a) a.push(l); else this.siblings.set(k, [l]); } } return this.siblings; }

  /** Forgets everything (new game, load, arrest). */
  clear(): void { this.level = 0; this.unseen = this.arrest = this.fast = this.wrong = 0; this.lane = null; this.struck.clear(); for (const p of [...this.cars]) this.remove(p); this.onSiren(0); }

  private sight(from: THREE.Vector3, to: THREE.Vector3): boolean {
    const a = new THREE.Vector3(from.x, from.y + 1.5, from.z), d = new THREE.Vector3(to.x - a.x, to.y + 1.1 - a.y, to.z - a.z), len = d.length(); if (len > SIGHT) return false;
    return len < 3 || this.physics.ray(a, d.divideScalar(len), len, GROUP.ground | GROUP.solid) > len - 2;
  }
  /** Any patrol car in the streets or officer's car at the kerb that has the player in view. */
  private witnessed(s: Suspect): boolean {
    return this.cars.some((p) => !p.leaving && this.sight(p.pos, s.pos)) || this.traffic.cars.some((c) => c.car.id === 'police' && this.sight(c.car.pos, s.pos)) || this.garage.parked.some((c) => c.car.id === 'police' && this.sight(c.car.pos, s.pos)) || this.kerbside(s);
  }
  /** A kerbside patrol car turns into a simulated one when a car comes near it: it still counts. */
  private kerbside(s: Suspect): boolean {
    return this.garage.active.some((v) => v.id === 'police' && v !== s.car && this.sight(v.pos, s.pos));
  }
  private offence(kind: Offence, s: Suspect): void {
    if ((this.cool.get(kind) ?? 0) > 0) return; this.cool.set(kind, 10);
    if (!this.witnessed(s)) return;
    const before = this.level; this.level = raise(before, kind, Math.abs(s.speed)); this.last.copy(s.pos); this.unseen = 0;
    this.onMessage(this.level === before && before === 0 ? `${OFFENCE_TEXT[kind]}: polis uyardı, dikkatli sür` : OFFENCE_TEXT[kind]);
  }
  private offences(s: Suspect): void {
    for (const [k, t] of this.cool) this.cool.set(k, t - STEP);
    const v = s.car; if (!v) { this.lane = null; this.fast = this.wrong = 0; return; }
    const speed = Math.abs(v.speed), x = v.pos.x, z = v.pos.z;
    for (const c of this.traffic.crashed.keys()) if (!this.struck.has(c)) { this.struck.add(c); if (Math.hypot(c.pos.x - x, c.pos.z - z) < 9) this.offence('car', s); }
    if (speed > 3) for (const p of this.peds.peds) if (p.live && Math.abs(p.y - v.pos.y) < 2.5) { const dx = p.x - x, dz = p.z - z; if (Math.abs(dx * v.fwd.x + dz * v.fwd.z) < v.info.length / 2 + 0.3 && Math.abs(dx * v.fwd.z - dz * v.fwd.x) < v.info.width / 2 + 0.3) this.offence('person', s); }
    if (--this.lookT > 0) return; this.lookT = 6; const dt = 6 * STEP;
    const yaw = v.speed >= 0 ? v.yaw : v.yaw + Math.PI, on = this.graph.nearest(x, z, yaw, v.pos.y), against = this.graph.nearest(x, z, yaw + Math.PI, v.pos.y), here = on && on.d < 2.2 ? on : null;
    // Ran a light: the car has just left a signalled lane that shows red
    const l = this.lane; if (l && here?.path !== l && speed > 2 && this.signals.has(l.to) && Math.hypot(x - l.pts[l.pts.length - 1]![0], z - l.pts[l.pts.length - 1]![1]) < 9 && this.signals.state(l.to, l.edge.id).light === 'red') this.offence('red', s);
    this.lane = here?.path.kind === 'lane' && here.path.len - here.s < 14 ? here.path : here ? null : this.lane;
    this.fast = here && speeding(speed, here.path.speed) ? this.fast + dt : 0; if (this.fast > 2) this.offence('speed', s);
    this.wrong = speed > 4 && (!on || on.d > 2.4) && against && against.d < 1.4 && against.path.kind === 'lane' ? this.wrong + dt : 0; if (this.wrong > 2) this.offence('wrong', s);
  }

  /** Shortest way over the lanes from a car to a point, as a line to follow. */
  private route({ x, y, z }: THREE.Vector3, yaw: number, [gx, gz]: V2, gy: number): V2[] {
    const from = this.graph.nearest(x, z, yaw, y) ?? this.graph.nearest(x, z, yaw + Math.PI, y); 
    if (!from) { const n = this.net.nearest(x, z, y, true), a = along(n.edge, n.s); return [[a.x, a.z]]; } // strayed into a park: back to the road first
    const start = from.path.kind === 'lane' ? from.path : from.path.b;
    const prev = new Map<Lane, { l: Lane; pts: V2[] }>(), cost = new Map<Lane, number>([[start, 0]]), open = [start]; let best = start, bd = Infinity;
    while (open.length) {
      // Nearest to the goal first, so that only a corridor of the city is searched
      let m = 0, least = Infinity; for (let i = 0; i < open.length; i++) { const o = open[i]!, e = o.pts[o.pts.length - 1]!, f = cost.get(o)! + Math.hypot(e[0] - gx, e[1] - gz); if (f < least) { least = f; m = i; } } const l = open.splice(m, 1)[0]!;
      for (const [i, p] of l.pts.entries()) { const d = Math.hypot(p[0] - gx, p[1] - gz); if (d < bd && Math.abs(levelAt(l, i) - gy) < LEVEL) { bd = d; best = l; } }
      if (bd < 6) break;
      for (const k of l.out) { const c = cost.get(l)! + l.len + k.len, old = cost.get(k.b); if (old === undefined || c < old) { if (old === undefined) open.push(k.b); cost.set(k.b, c); prev.set(k.b, { l, pts: k.pts }); } }
      // A patrol with its siren on may also change lanes where it likes
      for (const q of this.beside.get(l.edge.id * 2 + (l.dir > 0 ? 1 : 0))!) if (!cost.has(q)) { cost.set(q, cost.get(l)! + 4); const back = prev.get(l); if (back) prev.set(q, back); open.push(q); }
    }
    let path: V2[] = [...best.pts]; for (let l = best, step = prev.get(l); step && l !== start; l = step.l, step = prev.get(l)) path = [...step.l.pts, ...step.pts, ...path];
    // Cut the part behind the car and the part beyond the goal
    const near = (px: number, pz: number): number => path.reduce((m, p, i) => (Math.hypot(p[0] - px, p[1] - pz) < Math.hypot(path[m]![0] - px, path[m]![1] - pz) ? i : m), 0);
    const a = near(x, z); path = path.slice(a); const b = near(gx, gz); path = path.slice(0, b + 1); const e = path[path.length - 1]!; if (Math.hypot(e[0] - gx, e[1] - gz) < 14) path.push([gx, gz]); return path; // the last leg is a straight line: only from the kerb, never across a block or the sea
  }

  private add(x: number, z: number, yaw: number, y: number): Patrol {
    const rig = this.lib.rig('police', this.lib.color('police', 0)), i = this.lib.info.police!, body = this.physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y + i.height / 2, z));
    this.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(i.width / 2 - 0.06, i.height / 2 - 0.05, i.length / 2).setFriction(0.3).setCollisionGroups(groups(GROUP.vehicle, GROUP.player | GROUP.vehicle | GROUP.camera)), body);
    const lamps: THREE.MeshStandardMaterial[] = []; rig.root.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m?.name?.startsWith('beacon') && !lamps.includes(m)) { m.emissive.set(m.name === 'beacon_blue' ? 0x1540ff : 0xff1508); lamps.push(m); } });
    this.scene.add(rig.root); const p: Patrol = { rig, body, pos: new THREE.Vector3(x, y, z), yaw, v: 8, path: [], i: 0, plan: 0, blocked: 0, swerve: 0, spin: 0, goal: [x, z], lamps, leaving: false }; this.cars.push(p); this.pose(p); return p;
  }
  private remove(p: Patrol): void { for (const m of p.lamps) m.emissiveIntensity = 0; this.physics.world.removeRigidBody(p.body); p.rig.dispose(); this.cars.splice(this.cars.indexOf(p), 1); }
  private pose(p: Patrol): void {
    const h = this.lib.info.police!.height / 2; p.rig.root.position.copy(p.pos); p.rig.root.quaternion.copy(roadPose(this.net, p.pos.x, p.pos.z, p.pos.y, p.yaw, Q));
    p.body.setNextKinematicTranslation({ x: p.pos.x, y: p.pos.y + h, z: p.pos.z }); p.body.setNextKinematicRotation(p.rig.root.quaternion);
  }
  /** Lanes with a point within `r` metres on the same level: someone on the bridge is followed on the bridge. */
  private lanes(o: THREE.Vector3, r: number): Lane[] { const deck = this.net.deckAt(o.x, o.z), up = deck !== null && Math.abs(deck - o.y) < 2 ? 6 : 14; /* streets run 8 m below a viaduct */ return this.graph.lanes.filter((l) => l.len >= 20 && l.pts.some((q, i) => Math.hypot(q[0] - o.x, q[1] - o.z) < r && Math.abs(levelAt(l, i) - o.y) < (l.edge.road.tube ? 6 : up))); }
  /** Some place on the road near a point. */
  private around(o: THREE.Vector3, r: number): V2 { const a = this.lanes(o, r); if (!a.length) return [o.x, o.z]; const q = this.rng.pick(a).pts.filter((p) => Math.hypot(p[0] - o.x, p[1] - o.z) < r); return q.length ? this.rng.pick(q) : [o.x, o.z]; }
  /** One patrol appears on a lane, far away and unseen, and drives in. */
  private send(s: Suspect, visible: (x: number, z: number) => boolean): void {
    const near = this.lanes(s.pos, 230);
    for (let k = 0; k < 60 && near.length; k++) {
      const l = this.rng.pick(near), j = this.rng.int(0, l.pts.length - 2), [x, z] = l.pts[j]!, q = l.pts[j + 1]!;
      if (!spawnAllowed(x - s.pos.x, z - s.pos.z, s.look, visible(x, z)) || this.cars.some((c) => Math.hypot(c.pos.x - x, c.pos.z - z) < 20) || this.traffic.cars.some((c) => Math.hypot(c.car.pos.x - x, c.car.pos.z - z) < 10)) continue;
      this.lastSpawn = { d: Math.hypot(x - s.pos.x, z - s.pos.z), visible: visible(x, z) };
      this.add(x, z, Math.atan2(q[0] - x, q[1] - z), l.y ? l.y[j]! : heightAt(x, z)); return;
    }
  }

  private drive(p: Patrol, s: Suspect, blockers: readonly Obstacle[]): void {
    const dp = Math.hypot(s.pos.x - p.pos.x, s.pos.z - p.pos.z), hunt = !p.leaving && this.seen && dp < 28 && this.sight(p.pos, s.pos);
    // Where to: the player while seen, otherwise round about where he was last
    const [gx, gz] = p.goal;
    if (!p.leaving && this.seen) p.goal = [s.pos.x, s.pos.z]; else if (!p.leaving && Math.hypot(gx - p.pos.x, gz - p.pos.z) < 8) p.goal = this.around(this.last, 75);
    p.plan -= STEP; if (p.plan <= 0 && !hunt) { p.plan = 1.5 + this.rng.next() * 0.3; p.path = this.route(p.pos, p.yaw, p.goal, this.last.y); p.i = 0; }
    while (p.i < p.path.length - 1 && Math.hypot(p.path[p.i]![0] - p.pos.x, p.path[p.i]![1] - p.pos.z) < 3 + p.v * 0.35) p.i++;
    // Close by it leaves the lanes and comes straight to the player
    const t: V2 = hunt ? [s.pos.x, s.pos.z] : p.path[p.i] ?? p.goal;
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), sx = -fz * p.swerve * 3, sz = fx * p.swerve * 3;
    const err = wrapAngle(Math.atan2(t[0] + sx - p.pos.x, t[1] + sz - p.pos.z) - p.yaw);
    let want = p.leaving ? 10 : this.level >= 3 ? 21 : 16; want = Math.min(want, 4 + 22 * Math.max(0, 1 - Math.abs(err) * 1.4));
    const stop = hunt ? 5 : 0; if (stop && dp < 30) want = Math.min(want, Math.max(0, (dp - stop) * 0.9));
    let held = false; for (const o of blockers) { if (Math.abs((o.y ?? p.pos.y) - p.pos.y) > 3) continue; const dx = o.x - p.pos.x, dz = o.z - p.pos.z, f = dx * fx + dz * fz; if (f < 1 || f > 5 + p.v * 1.1 || Math.abs(dx * fz - dz * fx) > 1.1 + o.r) continue; want = Math.min(want, Math.max(0, (f - 4.2 - o.r) * 1.2)); held ||= f < 7; }
    p.blocked = held && p.v < 1 ? p.blocked + STEP : Math.max(0, p.blocked - STEP * 0.3); if (p.blocked > 2.5) { p.blocked = 0; p.swerve = p.swerve ? 0 : 1; }
    if (!held && p.swerve) p.swerve = Math.max(0, p.swerve - STEP * 0.3);
    p.v = want > p.v ? Math.min(want, p.v + 5 * STEP) : Math.max(want, p.v - 9 * STEP);
    const turn = clamp(err, -1, 1) * Math.min(2.4, 0.35 + p.v * 0.28) * STEP * (p.v > 0.2 ? 1 : 0); p.yaw = wrapAngle(p.yaw + (Math.abs(err) < Math.abs(turn) ? err : turn));
    const nx = p.pos.x + Math.sin(p.yaw) * p.v * STEP, nz = p.pos.z + Math.cos(p.yaw) * p.v * STEP;
    if (this.net.deckAt(nx, nz) === null && this.net.deckAt(p.pos.x, p.pos.z) !== null && p.pos.y > heightAt(nx, nz) + 2) { p.v = 0; p.plan = 0; p.yaw = wrapAngle(p.yaw + turn); return; } // never over the edge of a bridge
    { const t = this.net.tunnelAt(p.pos.x, p.pos.z, p.pos.y), n = t && t.deep > -60 ? this.net.tunnelAt(nx, nz, p.pos.y) : t, a = Math.abs(t?.off ?? 0), b = Math.abs(n?.off ?? 99); if (t && ((b < 1.7 && b < a) || (b > 8.9 && b > a))) { p.v = Math.min(p.v, 1); p.plan = Math.min(p.plan, 0.3); p.yaw = wrapAngle(p.yaw + turn); this.pose(p); return; } } // nor through the wall of a tunnel
    if (this.net.carFree(nx, nz) && !this.net.carFree(p.pos.x, p.pos.z)) { p.v = 0; p.yaw = wrapAngle(p.yaw + turn); this.pose(p); return; } // waits at the bollards of a pedestrian street
    p.pos.set(nx, damp(p.pos.y, World.surface(nx, nz, this.net, p.pos.y), 20, STEP), nz);
    p.spin = (p.spin + (p.v * STEP) / this.lib.info.police!.wheelRadius) % (Math.PI * 2);
    p.rig.wheels.forEach((w, i) => w.rotation.set(p.spin, i < 2 ? clamp(err, -0.5, 0.5) : 0, 0, 'YXZ'));
    this.pose(p);
  }

  step(s: Suspect, visible: (x: number, z: number) => boolean): void {
    this.offences(s);
    if (this.level > 0) {
      this.seen = this.witnessed(s);
      if (this.seen) { this.last.copy(s.pos); this.unseen = 0; } else this.unseen += STEP;
      if (this.unseen > escapeAfter(this.level)) { this.level--; this.unseen = 0; if (!this.level) this.onMessage('Polisi atlattın'); }
    } else this.seen = false;
    const active = this.cars.filter((p) => !p.leaving).length, need = carsFor(this.level);
    this.spawnT -= STEP; if (active < need && this.spawnT <= 0) { this.spawnT = 2.5; const back = this.cars.find((p) => p.leaving); if (back) { back.leaving = false; back.goal = [this.last.x, this.last.z]; back.plan = 0; } else this.send(s, visible); }
    let surplus = active - need; for (const p of this.cars) if (surplus > 0 && !p.leaving) { p.leaving = true; surplus--; p.goal = [p.pos.x + (p.pos.x - s.pos.x) * 3, p.pos.z + (p.pos.z - s.pos.z) * 3]; p.plan = 0; }
    const blockers: Obstacle[] = [];
    if (this.cars.length) {
      for (const c of this.traffic.cars) blockers.push({ x: c.car.pos.x, y: c.car.pos.y, z: c.car.pos.z, r: 0.9, vx: 0, vz: 0 });
      for (const p of this.peds.peds) if (p.live) blockers.push({ x: p.x, y: p.y, z: p.z, r: 0.35, vx: 0, vz: 0, ped: true });
      blockers.push({ x: s.pos.x, y: s.pos.y, z: s.pos.z, r: s.car ? 1 : 0.4, vx: 0, vz: 0, ped: !s.car });
      for (const c of this.cars) blockers.push({ x: c.pos.x, y: c.pos.y, z: c.pos.z, r: 0.9, vx: 0, vz: 0 });
    }
    for (const p of [...this.cars]) {
      this.drive(p, s, blockers);
      if (p.leaving && Math.hypot(p.pos.x - s.pos.x, p.pos.z - s.pos.z) > 60 && !visible(p.pos.x, p.pos.z)) this.remove(p);
    }
    // Lights flash and the siren sounds while the hunt is on
    this.blink += STEP; let near = Infinity; for (const p of this.cars) { const on = !p.leaving; for (const m of p.lamps) m.emissiveIntensity = on && (Math.floor(this.blink * 4) % 2 === 0) === (m.name === 'beacon_blue') ? 6 : 0; if (on) near = Math.min(near, p.pos.distanceTo(s.pos)); }
    this.onSiren(near < 140 ? clamp(1 - near / 140, 0.05, 1) : 0);
    this.arrest = arrestTick(this.arrest, this.level > 0 && this.seen && this.cars.some((p) => !p.leaving && p.pos.distanceTo(s.pos) < 8), Math.abs(s.speed), STEP);
    if (this.arrest >= ARREST_SECONDS) { const fine = fineFor(this.level); this.clear(); this.onArrest(fine); }
  }
}
