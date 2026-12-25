/** City ferries: two lines across the Bosphorus, one vessel each. They call at every pier in turn; the player can ride on the stern deck. */
import * as THREE from 'three';
import { asset } from '../assets/loader';
import { clamp, damp, dampAngle } from '../core/rng';
import type { Player } from '../characters/player';
import { GROUP, RAPIER, STEP, groups, type Physics } from '../physics/physics';
import { G } from '../rendering/materials';
import { LINES, N, course, findPier, gate, type Line, type Pier } from '../world/ferryLines';

const CRUISE = 10, PULL = 0.35, WAIT = 28;
/** Open stern deck in ship coordinates: floor height and walking area. */
export const DECK = { y: 5.3, x: 3.4, z0: -27, z1: -21 };

class Vessel {
  readonly root = new THREE.Object3D(); readonly path; readonly body: RAPIER.RigidBody; s: number; v = 0; /** Pier the ship lies at, or the next one. */ stop: 0 | 1 = 0; wait = WAIT; hold = false; x = 0; z = 0; yaw = 0; turn = 0;
  constructor(readonly line: Line, physics: Physics) {
    this.path = course(line); this.s = this.path.dock[0]; this.body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    physics.world.createCollider(RAPIER.ColliderDesc.cuboid(5.6, 5, 29).setTranslation(0, 2.5, 0).setCollisionGroups(groups(GROUP.solid, 0xffff)), this.body); this.place(); this.body.setTranslation({ x: this.x, y: 0, z: this.z }, true);
  }
  get docked(): boolean { return this.wait > 0; }
  /** Seconds until the ship lies at the pier. */
  eta(i: 0 | 1): number { if (this.docked && this.stop === i) return 0; const { len, dock } = this.path, d = ((dock[i] - this.s + len) % len) / CRUISE; return d + (this.docked ? 26 + this.wait : this.stop === i ? 13 : 39 + WAIT); }
  berth(i: 0 | 1): void { this.stop = i; this.s = this.path.dock[i]; this.v = 0; this.wait = WAIT; this.place(); this.body.setTranslation({ x: this.x, y: 0, z: this.z }, true); }
  step(): void {
    const { len, dock } = this.path;
    if (this.wait > 0) { if (!this.hold) this.wait -= STEP; if (this.wait <= 0) this.stop = this.stop ? 0 : 1; }
    else { const left = (dock[this.stop] - this.s + len) % len; this.v = Math.min(CRUISE, this.v + PULL * STEP, Math.sqrt(2 * PULL * left) + 0.15); if (left < 0.15) this.berth(this.stop); else this.s = (this.s + this.v * STEP) % len; }
    this.place(); const h = this.yaw / 2; this.body.setNextKinematicTranslation({ x: this.x, y: 0, z: this.z }); this.body.setNextKinematicRotation({ x: 0, y: Math.sin(h), z: 0, w: Math.cos(h) });
  }
  private place(): void { const { p, len } = this.path, f = (this.s / len) * N, i = Math.floor(f) % N, j = (i + 1) % N, k = f - Math.floor(f), da = Math.atan2(Math.sin(p[j * 3 + 2]! - p[i * 3 + 2]!), Math.cos(p[j * 3 + 2]! - p[i * 3 + 2]!)); this.x = p[i * 3]! + (p[j * 3]! - p[i * 3]!) * k; this.z = p[i * 3 + 1]! + (p[j * 3 + 1]! - p[i * 3 + 1]!) * k; this.yaw = p[i * 3 + 2]! + da * k; this.turn = da / (len / N); }
}
const V = new THREE.Vector3();
export class Ferries {
  readonly fleet: Vessel[]; /** Ship the player is on. */ aboard: Vessel | null = null; private readonly spot = new THREE.Vector3(); private going = false;
  /** Pier the player has just left the ship at; read once by the mission rules. */ arrived: string | null = null;
  onArrive: (p: Pier) => void = () => undefined; onHorn: (x: number, z: number) => void = () => undefined;
  constructor(physics: Physics, private readonly player: Player) { this.fleet = LINES.map((l) => new Vessel(l, physics)); this.fleet[1]!.berth(1); }
  async load(add: (o: THREE.Object3D) => void): Promise<void> { const m = (await asset.gltf('models/props/ferry.glb')).scene; for (const f of this.fleet) { f.root.add(m.clone(true)); f.root.traverse((o) => { o.castShadow = o.receiveShadow = true; }); add(f.root); } }
  /** Puts the ship to the pier and keeps it there until the player is aboard (missions, behind a faded screen). */
  callTo(id: string | null): void { for (const f of this.fleet) f.hold = false; if (id === null) return; const [i, k] = findPier(id), f = this.fleet[i]!; if (f === this.aboard) return; if (!(f.docked && f.stop === k)) f.berth(k); f.hold = true; }
  /** Pier next to the player, its ship, and the seconds until it comes. */
  near(x: number, z: number): { from: Pier; to: Pier; ship: Vessel; k: 0 | 1; eta: number } | null {
    for (const f of this.fleet) for (const k of [0, 1] as const) { const from = f.line.stops[k], g = gate(from.id); if (Math.hypot(g.x - x, g.z - z) < 13) return { from, to: f.line.stops[k ? 0 : 1], ship: f, k, eta: f.eta(k) }; } return null;
  }
  board(): boolean {
    const n = this.near(this.player.pos.x, this.player.pos.z); if (this.aboard || !n || n.eta > 0) return false; const p = this.player; this.aboard = n.ship; n.ship.hold = false; n.ship.wait = Math.min(n.ship.wait, 4); this.going = false;
    p.frozen = true; p.setCollision(false); p.view.setState(null); this.spot.set(0, DECK.y, (DECK.z0 + DECK.z1) / 2); p.yaw = n.ship.yaw + Math.PI; this.ride(); this.onHorn(n.ship.x, n.ship.z); return true;
  }
  /** Pier the player left with the ship: the place a save returns to. */
  get refuge(): { x: number; z: number; yaw: number } | null { const f = this.aboard; return f ? gate(f.line.stops[f.docked ? f.stop : f.stop ? 0 : 1].id) : null; }
  /** Off the ship without a landing (loading a save, restarting). */
  leave(): void { if (!this.aboard) return; this.aboard = null; const p = this.player; p.frozen = false; p.setCollision(true); }
  /** Walking on the stern deck: `mx`, `mz` are the keys, `cam` the view direction. */
  walk(mx: number, mz: number, cam: number, run: boolean): void {
    const f = this.aboard; if (!f) return; const p = this.player, l = Math.hypot(mx, mz), sp = l ? (run ? 3.2 : 1.5) : 0;
    if (l) { const a = cam + Math.atan2(-mx, mz), r = a - f.yaw; p.yaw = dampAngle(p.yaw, a, 10, STEP); const x = clamp(this.spot.x + Math.sin(r) * sp * STEP, -DECK.x, DECK.x), z = clamp(this.spot.z + Math.cos(r) * sp * STEP, DECK.z0, DECK.z1); this.going = Math.hypot(x - this.spot.x, z - this.spot.z) > 0.3 * sp * STEP; this.spot.x = x; this.spot.z = z; } else this.going = false;
    p.view.speed = damp(p.view.speed, this.going ? sp : 0, 10, STEP);
  }
  step(): void { for (const f of this.fleet) { const was = f.docked, y = f.yaw; f.step(); if (was && !f.docked) this.onHorn(f.x, f.z); if (f === this.aboard) { this.player.yaw += Math.atan2(Math.sin(f.yaw - y), Math.cos(f.yaw - y)); if (!was && f.docked) { const s = f.line.stops[f.stop]; this.leave(); this.arrived = s.id; this.onArrive(s); } } } }
  private ride(): void { const f = this.aboard!; f.root.updateMatrixWorld(); V.copy(this.spot).applyMatrix4(f.root.matrixWorld); const p = this.player; p.pos.copy(V); p.render.copy(V); p.view.root.position.copy(V); p.view.root.rotation.set(0, p.yaw, 0); }
  /** Ships, their wake and the passenger, once per drawn frame. */
  frame(time: number, cam: THREE.Vector3): void {
    for (const [i, f] of this.fleet.entries()) { const r = f.root, k = f.docked ? 0.4 : 1; r.visible = Math.hypot(f.x - cam.x, f.z - cam.z) < 3000; r.position.set(f.x, Math.sin(time * 0.7 + i) * 0.05 * k, f.z); r.rotation.set(Math.sin(time * 0.55 + i) * 0.004 * k, f.yaw, Math.sin(time * 0.8 + i * 2) * 0.011 * k + f.turn * f.v * -0.35, 'YXZ'); G.uBoats.value[i]!.set(f.x, f.z, f.yaw, f.turn); G.uBoatV.value.setComponent(i, f.v / CRUISE); }
    if (this.aboard) this.ride();
  }
}
