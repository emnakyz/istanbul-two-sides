/** Owns every car that is not AI traffic: parked fleet cars, promotion to simulated vehicles, and demotion back to cheap instances. */
import * as THREE from 'three';
import { GROUP, RAPIER, groups, type Physics } from '../physics/physics';
import { heightAt } from '../world/plan';
import type { RoadNetwork } from '../world/roads';
import type { World } from '../world/world';
import type { ParkingBay } from '../world/dress';
import { chunkKey, chunkOf } from '../world/gen';
import { Rng } from '../core/rng';
import type { FleetCar, VehicleLibrary } from './library';
import { Vehicle } from './vehicle';

/** `stray`: left behind by the player, possibly in a lane, so traffic has to see it. */
export interface Parked { car: FleetCar; collider: RAPIER.Collider; x: number; z: number; yaw: number; stray?: boolean; /** Seconds it has stood in a driving lane, far away and out of sight. */ idle?: number }
const UP = new THREE.Vector3(0, 1, 0), N = new THREE.Vector3(), Q = new THREE.Quaternion(), Y = new THREE.Quaternion(), TILT = new THREE.Euler();
/** Orientation of a car standing on the slope. */
export function groundPose(x: number, z: number, yaw: number, out: THREE.Quaternion): THREE.Quaternion {
  const e = 1.4; N.set(-(heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), 1, -(heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e)).normalize(); return out.setFromUnitVectors(UP, N).multiply(Y.setFromAxisAngle(UP, yaw));
}

/** The same for a car at a known height: on a bridge, a viaduct or in a tunnel it follows the slope of the road there. */
export function roadPose(net: RoadNetwork, x: number, z: number, y: number | undefined, yaw: number, out: THREE.Quaternion): THREE.Quaternion {
  const deck = y === undefined ? null : net.deckAt(x, z); if (deck === null || Math.abs(deck - y!) > 1.5) return groundPose(x, z, yaw, out);
  const s = Math.sin(yaw) * 1.4, c = Math.cos(yaw) * 1.4, a = net.deckAt(x + s, z + c) ?? deck, b = net.deckAt(x - s, z - c) ?? deck; return out.setFromEuler(TILT.set(-Math.atan2(a - b, 2.8), yaw, 0, 'YXZ'));
}

export class Garage {
  readonly parked: Parked[] = []; readonly active: Vehicle[] = []; private readonly bays = new Map<string, ParkingBay[]>();
  /** Cars of chunks the player has left: they are where they were when the player returns. */
  private readonly kept = new Map<string, { id: string; color: THREE.Color; x: number; z: number; y: number; yaw: number; stray?: boolean }[]>(); private readonly bay = new WeakMap<Vehicle, Parked>();
  onSpawn: (v: Vehicle) => void = () => undefined;
  constructor(private readonly physics: Physics, private readonly world: World, readonly lib: VehicleLibrary, private readonly scene: THREE.Object3D) {}

  /** `free`: places where nobody parks. */
  fill(free: readonly { x: number; z: number }[] = []): void { for (const b of this.world.dress.bays) { if (!b.id && free.some((p) => Math.hypot(p.x - b.x, p.z - b.z) < 13)) continue; const k = chunkKey(chunkOf(b.x), chunkOf(b.z)), a = this.bays.get(k); if (a) a.push(b); else this.bays.set(k, [b]); } }
  /** The chunk can carry cars now: bring back its old ones or fill its bays for the first time. */
  enter(key: string): void {
    const old = this.kept.get(key); this.kept.delete(key); for (const v of this.active) if (chunkKey(chunkOf(v.pos.x), chunkOf(v.pos.z)) === key) v.asleep = false;
    if (old) { for (const c of old) this.park(c.id, c.color, c.x, c.z, c.yaw, c.y).stray = c.stray; return; }
    const [cx, cz] = key.split(',').map(Number) as [number, number], r = new Rng(3434 + cx * 7919 + cz * 104729), ids = Object.keys(this.lib.info), plain = ids.filter((i) => !['taxi', 'police', 'bus', 'van', 'minibus', 'tram'].includes(i)), has = (i: string): boolean => ids.includes(i);
    for (const b of this.bays.get(key) ?? []) { if (b.id) { if (has(b.id)) this.park(b.id, this.lib.color(b.id, b.id === 'taxi' ? 0 : r.next()), b.x, b.z, b.yaw); continue; } let id = r.pick(plain); if (has('van') && r.chance(0.07)) id = 'van'; if (r.chance(0.5) && b.x > 145 && b.z > 120) id = r.pick(plain); this.park(id, this.lib.color(id, r.next()), b.x, b.z, b.yaw + (r.chance(0.2) ? Math.PI : 0) + r.range(-0.03, 0.03)); }
  }
  /** The ground under the chunk is about to go: remember its cars. */
  leave(key: string, keep: ReadonlySet<Vehicle>): void {
    const here = (x: number, z: number): boolean => chunkKey(chunkOf(x), chunkOf(z)) === key;
    for (const v of [...this.active]) if (here(v.pos.x, v.pos.z)) { if (v.driver || keep.has(v)) v.asleep = true; else this.demote(v); }
    const cars = this.parked.filter((p) => here(p.x, p.z)); this.kept.set(key, cars.filter((p) => !p.stray || !this.inLane(p)).map((p) => ({ id: p.car.id, color: p.car.color, x: p.x, z: p.z, y: p.car.pos.y, yaw: p.yaw, stray: p.stray }))); for (const p of cars) this.unpark(p);
  }
  park(id: string, color: THREE.Color, x: number, z: number, yaw: number, y?: number): Parked {
    const car = this.lib.addCar(id, color), g = y ?? heightAt(x, z) + (this.world.net.fields(x, z)[0] > 0 ? 0.14 : 0); car.pos.set(x, g, z); roadPose(this.world.net, x, z, y, yaw, car.quat); this.lib.place(car);
    const h = car.info.height / 2, c = this.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(car.info.width / 2 - 0.08, h - 0.05, car.info.length / 2).setTranslation(car.pos.x, car.pos.y + h, car.pos.z).setRotation(car.quat).setFriction(0.3).setCollisionGroups(groups(GROUP.vehicle, 0xffff)));
    const p = { car, collider: c, x, z, yaw }; this.parked.push(p); return p;
  }
  unpark(p: Parked): void { this.parked.splice(this.parked.indexOf(p), 1); this.physics.world.removeCollider(p.collider, false); this.lib.removeCar(p.car); }
  /** Swap an instanced car for a simulated one at the same pose. */
  promote(p: Parked): Vehicle {
    this.parked.splice(this.parked.indexOf(p), 1); this.physics.world.removeCollider(p.collider, false); const y = p.car.pos.y; this.lib.removeCar(p.car);
    const v = this.spawn(p.car.id, p.car.color, p.x, p.z, p.yaw, y); this.bay.set(v, p); return v;
  }
  spawn(id: string, color: THREE.Color, x: number, z: number, yaw: number, y?: number): Vehicle {
    const v = new Vehicle(this.physics, this.world.net, this.lib, this.scene, id, color, x, z, yaw, y); v.quat.copy(roadPose(this.world.net, x, z, y, yaw, Q)); v.body.setRotation(v.quat, true); this.active.push(v); this.onSpawn(v); return v;
  }
  remove(v: Vehicle): void { const i = this.active.indexOf(v); if (i >= 0) this.active.splice(i, 1); v.dispose(); }
  demote(v: Vehicle): void { const { id, color } = v, x = v.pos.x, z = v.pos.z, yaw = v.yaw, b = this.bay.get(v), deck = this.world.net.deckAt(x, z), y = deck !== null && Math.abs(deck - v.pos.y) < 2 ? deck : undefined; this.remove(v); this.park(id, color, x, z, yaw, y).stray = !b || !!b.stray || Math.hypot(b.x - x, b.z - z) > 1; }

  private inLane(p: Parked): boolean { const n = this.world.net.nearest(p.x, p.z, p.car.pos.y); return n.d < n.edge.hw - n.edge.road.park - 0.3; }
  /** A car left standing in a driving lane is towed after a while, once nobody can see it. */
  tow(dt: number, focus: THREE.Vector3, seen: (x: number, z: number) => boolean): void {
    for (const p of [...this.parked]) { if (!p.stray) continue; if (Math.hypot(p.x - focus.x, p.z - focus.z) < 60 || seen(p.x, p.z) || !this.inLane(p)) p.idle = 0; else if ((p.idle = (p.idle ?? 0) + dt) > 45) this.unpark(p); }
  }
  /** Wakes parked cars the player is about to hit and puts distant idle ones back to sleep. `keep` and `wrecks` are never demoted. */
  update(focus: THREE.Vector3, mover: Vehicle | null, keep: ReadonlySet<Vehicle>, wrecks: ReadonlyMap<Vehicle, number>): void {
    if (mover && Math.abs(mover.speed) > 2.5 && this.active.length < 9) {
      const reach = mover.info.length / 2 + 3 + Math.abs(mover.speed) * 0.22, s = Math.sign(mover.speed), cx = mover.pos.x + mover.fwd.x * s * reach * 0.55, cz = mover.pos.z + mover.fwd.z * s * reach * 0.55;
      const p = this.parked.find((q) => Math.hypot(q.x - cx, q.z - cz) < reach * 0.55 + 1.6 && Math.abs(q.car.pos.y - mover.pos.y) < 4); if (p) { const v = this.promote(p); v.input.hand = true; }
    }
    for (const v of [...this.active]) { if (keep.has(v) || wrecks.has(v) || v.driver) continue; const far = Math.hypot(v.pos.x - focus.x, v.pos.z - focus.z); if (far > 45 && Math.abs(v.speed) < 0.4 && v.contacts === 4) { this.demote(v); break; } }
  }
  /** Nearest enterable car: simulated or parked, measured to its body. A car in `first` (the mission's) wins over its neighbours in the car park. */
  nearest(p: THREE.Vector3, max = 3, first?: ReadonlySet<Vehicle>): { v?: Vehicle; parked?: Parked; d: number } | null {
    let best: { v?: Vehicle; parked?: Parked; d: number } | null = null; const door = (info: { width: number; length: number }, x: number, z: number, yaw: number): number => { const c = Math.cos(yaw), s = Math.sin(yaw), dx = p.x - x, dz = p.z - z, lx = Math.abs(dx * c - dz * s) - info.width / 2, lz = Math.abs(dx * s + dz * c) - info.length / 2; return Math.hypot(Math.max(0, lx), Math.max(0, lz)); };
    for (const v of this.active) { if (Math.abs(v.pos.y - p.y) > 2 || Math.abs(v.speed) > 1.5) continue; const d = door(v.info, v.pos.x, v.pos.z, v.yaw); if (d < max && first?.has(v)) return { v, d }; if (d < max && (!best || d < best.d)) best = { v, d }; }
    for (const q of this.parked) { if (Math.abs(q.x - p.x) > 9 || Math.abs(q.z - p.z) > 9 || Math.abs(q.car.pos.y - p.y) > 2) continue; const d = door(q.car.info, q.x, q.z, q.yaw); if (d < max && (!best || d < best.d)) best = { parked: q, d }; }
    return best;
  }
}
