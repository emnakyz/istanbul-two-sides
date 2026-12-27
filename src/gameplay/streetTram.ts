/** The red tram of İstiklal Avenue: one car to and fro between Tünel and Taksim. It keeps to the rails, gives way to people, opens its doors at the stops and takes the player along. */
import * as THREE from 'three';
import { asset } from '../assets/loader';
import { CharacterView } from '../characters/characterView';
import type { Player } from '../characters/player';
import { clamp, damp, dampAngle, smoothstep } from '../core/rng';
import { GROUP, RAPIER, STEP, groups, type Physics } from '../physics/physics';
import type { Mover } from '../ai/pedestrians';
import { CURB, ISTIKLAL_TRAM, heightAt, tramStop, type V2 } from '../world/plan';
import { cumulative } from '../world/roads';

/** Slow enough for a street full of people (m/s, m/s²). */
const CRUISE = 3.4, PULL = 0.55, BRAKE = 0.75, HARD = 2.6;
/** Shape of the car: half length and width, distance of the axles from the middle, floor above the rails, middle of the door openings. */
export const CAR = { half: 4.35, wide: 1.12, axle: 1.3, floor: 0.72, door: 3.02 } as const;
const DOORS = 1.6, STAY = [16, 10, 16] as const;
export interface Person { x: number; z: number }

/** Movement and timetable without anything to draw. `dir` +1 runs towards Taksim; the car never turns round, it has a cab at both ends. */
export class TramRun {
  private readonly cum: readonly number[]; readonly len: number; /** Places of the stops along the rails. */ readonly stops: readonly { name: string; s: number }[];
  s: number; v = 0; dir: 1 | -1 = 1; /** Stop it stands at or runs to. */ stop = 0; wait: number = STAY[0]; /** 0 shut, 1 open. */ doors = 1; hold = false; x = 0; z = 0; y = 0; yaw = 0; pitch = 0; /** Somebody is on the track. */ blocked = false; bell = 0;
  onBell: () => void = () => undefined; onStop: (i: number) => void = () => undefined;
  constructor(private readonly pts: readonly V2[] = ISTIKLAL_TRAM.pts, stops: readonly { name: string; i: number }[] = ISTIKLAL_TRAM.stops) {
    const c = cumulative([...pts]); this.cum = c.cum; this.len = c.len; const lo = CAR.half + 0.6;
    this.stops = stops.map((q) => ({ name: q.name, s: clamp(c.cum[q.i]!, lo, c.len - lo) })); this.s = this.stops[0]!.s; this.place();
  }
  get standing(): boolean { return this.wait > 0; }
  get open(): boolean { return this.standing && this.doors > 0.9; }
  /** Side of the car whose doors open, the right one of the direction of travel: -1 is local -x. */
  get side(): 1 | -1 { return this.dir > 0 ? -1 : 1; }
  at(s: number): V2 { const c = this.cum, q = clamp(s, 0, this.len); let lo = 0, hi = c.length - 2; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (c[m]! <= q) lo = m; else hi = m - 1; } const a = this.pts[lo]!, b = this.pts[lo + 1]!, t = (q - c[lo]!) / (c[lo + 1]! - c[lo]! || 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
  private place(): void { const [ax, az] = this.at(this.s + CAR.axle), [bx, bz] = this.at(this.s - CAR.axle), ay = heightAt(ax, az), by = heightAt(bx, bz); this.x = (ax + bx) / 2; this.z = (az + bz) / 2; this.y = (ay + by) / 2 + CURB; this.yaw = Math.atan2(ax - bx, az - bz); this.pitch = -Math.atan2(ay - by, 2 * CAR.axle); }
  /** Free way ahead of the bumper up to the first person on the track, at most `reach`. */
  clear(people: Iterable<Person>, reach: number): number {
    let free = Infinity;
    for (const p of people) { if (Math.hypot(p.x - this.x, p.z - this.z) > reach + CAR.half + 2) continue; for (let d = 0; d <= reach; d += 0.8) { const [x, z] = this.at(this.s + this.dir * (CAR.half + d)); if (Math.hypot(p.x - x, p.z - z) < CAR.wide + 0.3) { free = Math.min(free, d); break; } } }
    return free;
  }
  step(dt: number, people: Iterable<Person>): void {
    this.bell -= dt;
    if (this.wait > 0) {
      this.v = 0; const leave = this.wait <= DOORS && !this.hold; this.doors = clamp(this.doors + (leave ? -dt : dt) / DOORS * 1.15, 0, 1); if (!this.hold || this.wait > DOORS) this.wait -= dt; if (this.hold) this.wait = Math.max(this.wait, DOORS + 0.01);
      if (this.wait <= 0) { this.wait = 0; this.doors = 0; if (this.stop === this.stops.length - 1) this.dir = -1; else if (this.stop === 0) this.dir = 1; this.stop += this.dir; this.ring(); }
      return;
    }
    const goal = this.stops[this.stop]!.s, left = Math.abs(goal - this.s), look = 3 + (this.v * this.v) / (2 * BRAKE) + 5, free = this.clear(people, look); this.blocked = free < Infinity; if (this.blocked) this.ring();
    // Service brake for the stop and for people far ahead, everything it has if somebody steps in front of it
    const room = Math.max(0, free - 1.6), want = Math.min(CRUISE, Math.max(0.03, Math.sqrt(2 * BRAKE * left)), Math.sqrt(2 * BRAKE * room)), hard = room < (this.v * this.v) / (2 * BRAKE) - 0.2;
    this.v = this.v > want ? Math.max(want, this.v - (hard ? HARD : BRAKE * 1.3) * dt) : Math.min(want, this.v + PULL * dt); if (free < 0.7) this.v = 0;
    this.s += this.dir * Math.min(left, this.v * dt); this.place();
    if (left < 0.0005) { this.s = goal; this.v = 0; this.place(); this.wait = STAY[this.stop] ?? 10; this.onStop(this.stop); }
  }
  private ring(): void { if (this.bell <= 0) { this.bell = 3.2; this.onBell(); } }
  /** Stands at stop `i` at once, doors open. */
  berth(i: number): void { this.stop = i; this.s = this.stops[i]!.s; this.v = 0; this.wait = STAY[i] ?? 10; this.doors = 1; this.place(); }
  /** Seconds until the doors open at stop `i`. */
  eta(i: number): number {
    if (this.standing && this.stop === i && this.wait > DOORS * 1.5) return 0; let t = this.standing ? this.wait : 0, s = this.s, dir = this.dir, k = this.stop;
    if (this.standing) { if (k === this.stops.length - 1) dir = -1; else if (k === 0) dir = 1; k += dir; }
    for (let n = 0; n < 6; n++) { t += Math.abs(this.stops[k]!.s - s) / (CRUISE * 0.93) + 5; if (k === i) return t; s = this.stops[k]!.s; t += STAY[k] ?? 10; if (k === this.stops.length - 1) dir = -1; else if (k === 0) dir = 1; k += dir; } return t;
  }
  /** Local place in the car as a world position. */
  world(x: number, z: number): V2 { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return [this.x + x * c + z * s, this.z - x * s + z * c]; }
}

/** Benches along the walls: place of the feet and the way people look. */
const SEATS = [[1, -1.65], [-1, -0.95], [1, 0.1], [-1, 0.75], [1, 1.5]] as const, FOLK = ['ped_03', 'ped_07', 'ped_10', 'ped_05', 'ped_12'], DRIVER = 'ped_04', CAB = 3.55;
const V = new THREE.Vector3(), W = new THREE.Vector3();
type Phase = 'none' | 'in' | 'aboard' | 'out';
export class StreetTram {
  readonly run = new TramRun(); readonly root = new THREE.Object3D(); readonly body: RAPIER.RigidBody; private phase: Phase = 'none'; private t = 0; private readonly spot = new THREE.Vector3(); private readonly from = new THREE.Vector3(); private going = false; private roll = 0;
  private readonly doors: { o: THREE.Object3D; side: number; way: number; z: number }[] = []; private readonly wheels: THREE.Object3D[] = []; private readonly folk: CharacterView[] = []; private driver: CharacterView | null = null; private cab = CAB; private readonly lamps: THREE.MeshStandardMaterial[] = []; /** The car in full detail and from afar. */ private readonly shapes: THREE.Object3D[] = [];
  /** Stop the player has just got off at; read once by the mission rules. */ arrived: string | null = null; message: (s: string) => void = () => undefined;
  constructor(private readonly physics: Physics, private readonly player: Player) {
    this.body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()); physics.world.createCollider(RAPIER.ColliderDesc.cuboid(CAR.wide, 1.5, CAR.half).setTranslation(0, 1.75, 0).setCollisionGroups(groups(GROUP.vehicle, 0xffff)), this.body); this.sync(true);
    this.run.onStop = () => this.change();
  }
  async load(add: (o: THREE.Object3D) => void, person: (v: CharacterView) => void): Promise<void> {
    for (const [i, f] of ['istiklal_tram', 'istiklal_tram_lod1'].entries()) {
      const m = (await asset.gltf(`models/vehicles/${f}.glb`)).scene; this.root.add(m); this.shapes.push(m);
      m.traverse((o) => {
        const d = /^door_([LR])_([FB])$/.exec(o.name); if (d) this.doors.push({ o, side: d[1] === 'L' ? 1 : -1, way: d[2] === 'F' ? -1 : 1, z: o.position.z }); else if (/^wheels_/.test(o.name)) this.wheels.push(o);
        const q = o as THREE.Mesh; if (!q.isMesh) return; const k = q.material as THREE.MeshStandardMaterial; q.castShadow = !k.transparent; q.receiveShadow = true; if (k.map) k.map.anisotropy = 8; if (/lamp|headlight/.test(k.name) && !this.lamps.includes(k)) this.lamps.push(k);
      }); m.visible = !i;
    }
    add(this.root);
    for (const id of FOLK) { const v = await CharacterView.create(id); v.setState('sit', { fade: 0.01 }); v.ground = () => this.run.y + CAR.floor; person(v); this.folk.push(v); } this.driver = await CharacterView.create(DRIVER); this.driver.ground = () => this.run.y + CAR.floor; person(this.driver); this.change(true);
  }
  get aboard(): boolean { return this.phase !== 'none'; }
  /** Past the door, not yet on the way out: the game looks through the player's eyes. */
  get inside(): boolean { return this.phase === 'aboard'; }
  /** Where the ride goes, for the display. */
  get sign(): string { const r = this.run; return r.open ? r.stops[r.stop]!.name : `Sonraki durak: ${r.stops[r.stop]!.name}`; }
  /** Name of the stop next to a place, and the seconds until the doors are open there. */
  near(x: number, z: number): { name: string; eta: number } | null { for (const [i, q] of this.run.stops.entries()) { const [sx, sz] = this.run.at(q.s); if (Math.hypot(sx - x, sz - z) < 13) return { name: q.name, eta: this.run.eta(i) }; } return null; }
  /** Door the player stands at, as local z; null if there is none or it is shut. */
  private doorAt(x: number, z: number): number | null { if (!this.run.open) return null; for (const d of [CAR.door, -CAR.door]) { const [dx, dz] = this.run.world(this.run.side * (CAR.wide + 0.5), d); if (Math.hypot(dx - x, dz - z) < 1.9) return d; } return null; }
  /** What F would do here, as text for the prompt. */
  prompt(x: number, z: number): string | null {
    if (this.phase === 'aboard') return this.run.open ? `${this.run.stops[this.run.stop]!.name} durağında in` : null; if (this.phase !== 'none') return null;
    if (this.doorAt(x, z) !== null) return 'Tramvaya bin'; const n = this.near(x, z); return n ? (n.eta > 0 ? `${n.name}: tramvay ${Math.max(5, Math.ceil(n.eta / 5) * 5)} sn sonra gelir` : `${n.name}: tramvayın açık kapısına git`) : null;
  }
  /** F: in at an open door, out at a stop. */
  use(): boolean {
    const p = this.player, r = this.run;
    if (this.phase === 'aboard') {
      if (!r.open) { this.message('Tramvay durakta durunca inebilirsin'); return true; }
      const door = this.spot.z >= 0 ? CAR.door : -CAR.door, free = [door, -door].find((d) => { const [x, z] = r.world(r.side * (CAR.wide + 0.75), d); return this.physics.capsuleFree(x, heightAt(x, z) + CURB + 0.05, z, 0.25, 0.5, p.body); }); if (free === undefined) { this.message('Kapının önü dolu'); return true; }
      this.from.copy(this.spot); this.spot.set(r.side * (CAR.wide + 0.75), 0, free); this.phase = 'out'; p.view.root.visible = true; this.t = 0; r.hold = true; return true;
    }
    if (this.phase !== 'none') return true; const d = this.doorAt(p.pos.x, p.pos.z); if (d === null) return false;
    p.frozen = true; p.setCollision(false); p.view.setState(null); p.view.ground = () => this.run.y + CAR.floor; this.phase = 'in'; this.t = 0; r.hold = true; this.root.updateMatrixWorld(); this.from.copy(this.root.worldToLocal(V.copy(p.pos))); this.spot.set(r.side * 0.5, CAR.floor, d); return true;
  }
  /** Place a save returns to while the player rides. */
  get refuge(): { x: number; z: number; yaw: number } | null { return this.aboard ? tramStop(this.run.stops[this.run.stop]!.name) : null; }
  /** Lets the tram wait at a stop until the player is in it (missions, behind a faded screen); null: as the timetable says. */
  callTo(name: string | null): void { if (this.aboard) return; const i = name === null ? -1 : this.run.stops.findIndex((q) => q.name === name); this.run.hold = i >= 0; if (i >= 0 && !(this.run.standing && this.run.stop === i)) this.run.berth(i); this.sync(true); }
  /** Off the car without a stop (loading a save, restarting, fainting). */
  leave(): void { if (this.phase === 'none') return; this.phase = 'none'; this.run.hold = false; const p = this.player; p.view.root.visible = true; p.view.ground = null; p.frozen = false; p.setCollision(true); }
  /** Walking inside: an aisle between the benches, a platform at each end. */
  walk(mx: number, mz: number, cam: number): void {
    if (this.phase !== 'aboard') return; const p = this.player, l = Math.hypot(mx, mz), sp = l ? 1.4 : 0, q = this.spot;
    if (l) { const a = cam + Math.atan2(-mx, mz), r = a - this.run.yaw; p.yaw = dampAngle(p.yaw, a, 10, STEP); let x = q.x + Math.sin(r) * sp * STEP; const z = clamp(q.z + Math.cos(r) * sp * STEP, -3.05, 3.05), w = Math.abs(z) > 2.45 ? 0.62 : 0.24; if (Math.abs(x) > w) x = Math.sign(x) * Math.max(w, Math.abs(x) - 2 * STEP); this.going = Math.hypot(x - q.x, z - q.z) > 0.3 * sp * STEP; q.x = x; q.z = z; } else this.going = false;
    p.view.speed = damp(p.view.speed, this.going ? sp : 0, 10, STEP);
  }
  /** One fixed step. While the player is inside: how far the car has turned, and once a direction to look in, along the car. */
  step(people: Iterable<Person>): { turn: number; set?: number } | null {
    const r = this.run, yaw = r.yaw, was = r.s; r.step(STEP, people); this.roll += ((r.s - was) / 0.36); this.sync(false);
    if (this.phase === 'none') return null; const p = this.player, turn = Math.atan2(Math.sin(r.yaw - yaw), Math.cos(r.yaw - yaw)); p.yaw += turn; if (this.phase === 'aboard') return { turn }; this.t = Math.min(1, this.t + STEP / 0.75); p.view.speed = 1.2;
    if (this.t < 1) return { turn }; r.hold = false; if (this.phase === 'in') { this.phase = 'aboard'; p.view.root.visible = false; return { turn, set: r.yaw + (this.spot.z > 0 ? Math.PI : 0) }; }
    const [x, z] = r.world(this.spot.x, this.spot.z), out = p.yaw; this.leave(); p.teleport(x, z, out); this.arrived = r.stops[r.stop]!.name; return { turn: 0, set: out };
  }
  private sync(now: boolean): void { const r = this.run; Q.setFromEuler(E.set(r.pitch, r.yaw, 0, 'YXZ')); if (now) { this.body.setTranslation({ x: r.x, y: r.y, z: r.z }, true); this.body.setRotation(Q, true); } else { this.body.setNextKinematicTranslation({ x: r.x, y: r.y, z: r.z }); this.body.setNextKinematicRotation(Q); } }
  /** For people and for whoever may be run over; a tram that carries the player does not run him over. */
  mover(): Mover { const r = this.run, k = r.v * r.dir; return { x: r.x, z: r.z, vx: Math.sin(r.yaw) * k, vz: Math.cos(r.yaw) * k, r: CAR.wide, half: CAR.half, yaw: r.yaw }; }
  /** Other people get on and off while nobody is looking. */
  private change(first = false): void { if (!first && this.root.visible && this.watched) return; for (const v of this.folk) v.root.userData.rides = Math.random() < 0.7; }
  private watched = false;
  /** Once per drawn frame. `alpha` is not needed: the car is slow and moves with the fixed step. */
  frame(dt: number, night: number, cam: THREE.Vector3): void {
    const r = this.run, d = Math.hypot(r.x - cam.x, r.z - cam.z); this.watched = d < 45; this.root.visible = d < 420; this.shapes.forEach((m, i) => { m.visible = i ? d >= 70 : d < 70; }); this.root.position.set(r.x, r.y, r.z); this.root.rotation.set(r.pitch, r.yaw, 0, 'YXZ'); this.root.updateMatrixWorld();
    for (const q of this.doors) q.o.position.z = q.z + (q.side === r.side ? smoothstep(0, 1, r.doors) * 0.74 * q.way : 0); for (const w of this.wheels) w.rotation.x = this.roll; for (const m of this.lamps) m.emissiveIntensity = 0.25 + night * 2.2;
    const put = (v: CharacterView, x: number, z: number, yaw: number): void => { v.root.position.copy(W.set(x, CAR.floor, z).applyMatrix4(this.root.matrixWorld)); v.root.rotation.set(0, r.yaw + yaw, 0); v.update(dt); };
    for (const [i, v] of this.folk.entries()) { v.root.visible = this.watched && !!v.root.userData.rides; if (v.root.visible) { const [side, z] = SEATS[i]!; put(v, side * 0.42, z, -side * Math.PI / 2); } }
    // The driver walks through the car to the other cab at the end of the line
    if (this.driver) { this.driver.root.visible = this.watched; const next = r.standing && (r.stop === 0 || r.stop === r.stops.length - 1) ? (r.stop === 0 ? CAB : -CAB) : r.dir * CAB, gap = next - this.cab, go = Math.abs(gap) > 0.03; if (go) this.cab += Math.sign(gap) * Math.min(Math.abs(gap), 1.2 * dt); this.driver.speed = damp(this.driver.speed, go ? 1.2 : 0, 10, dt); if (this.watched) put(this.driver, 0, this.cab, go ? (gap > 0 ? 0 : Math.PI) : next > 0 ? 0 : Math.PI); }
    this.ride();
  }
  private ride(): void {
    if (this.phase === 'none') return; const p = this.player; V.copy(this.spot); if (this.phase !== 'aboard') { const k = smoothstep(0, 1, this.t); if (this.phase === 'out') { const [x, z] = this.run.world(this.spot.x, this.spot.z); V.set(this.spot.x, heightAt(x, z) + CURB - this.run.y, this.spot.z); } V.lerpVectors(this.from, V, k); const go = Math.atan2(this.spot.x - this.from.x, this.spot.z - this.from.z) + this.run.yaw; p.yaw = dampAngle(p.yaw, go, 8, STEP); }
    V.applyMatrix4(this.root.matrixWorld); p.pos.copy(V); p.render.copy(V); p.view.root.position.copy(V); p.view.root.rotation.set(0, p.yaw, 0);
  }
}
const Q = new THREE.Quaternion(), E = new THREE.Euler();
