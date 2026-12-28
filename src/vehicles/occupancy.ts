/** Player ⇄ vehicle state machine: walk to the driver's door, open it, sit down, close it, drive; and the same way out. */
import * as THREE from 'three';
import { GROUP, type Physics } from '../physics/physics';
import type { Player } from '../characters/player';
import { World } from '../world/world';
import type { RoadNetwork } from '../world/roads';
import type { Vehicle } from './vehicle';
import { Boarding, EXIT_RATE, onDoor, seated } from './boarding';
import { posture } from './bodyPose';
import { dampAngle } from '../core/rng';

export type Phase = 'foot' | 'approach' | 'entering' | 'driving' | 'exiting';
type P2 = [number, number];
const P = new THREE.Vector3(), Q = new THREE.Quaternion(), DOWN = new THREE.Vector3(0, -1, 0), DEG = Math.PI / 180;
const SHUT = 'Kapı açılamıyor, aracı biraz ilerlet', NEAR = 'Şoför kapısının önü kapalı';
/** Smallest door angle a person still fits through, degrees. */
const MIN_OPEN = 28;

export class Occupancy {
  phase: Phase = 'foot'; vehicle: Vehicle | null = null; private t = 0; private way: Boarding | null = null; private open = 1; private path: P2[] = []; private walked = 0; private readonly at = new THREE.Vector3(); private readonly sit = posture();
  onChange: (p: Phase) => void = () => undefined; message: (s: string) => void = () => undefined;
  constructor(private readonly player: Player, private readonly physics: Physics, private readonly net: RoadNetwork) {}
  private go(p: Phase): void { this.phase = p; this.t = 0; this.onChange(p); }

  enter(v: Vehicle): boolean {
    if (this.phase !== 'foot' || v.driver) return false;
    const open = this.room(v); if (!open) { this.message(NEAR); return false; }
    const path = this.around(v); if (!path) { this.message(NEAR); return false; }
    const pl = this.player; this.open = open; this.path = path; this.walked = 0; this.at.copy(v.pos); this.vehicle = v; v.driver = true; v.input = { throttle: 0, brake: 0, steer: 0, hand: true };
    pl.frozen = true; pl.setCollision(false); pl.view.setState(null); this.go('approach'); return true;
  }
  requestExit(): void {
    const v = this.vehicle; if (this.phase !== 'driving' || !v) return;
    if (Math.abs(v.speed) > 2.5) { this.message('Önce aracı durdur'); return; }
    const open = this.room(v); if (!open) { this.message(SHUT); return; }
    this.way = this.plan(v, open); v.input = { throttle: 0, brake: 1, steer: 0, hand: true }; this.player.view.pose.blend(0.3); this.go('exiting');
  }
  private leave(): void { const v = this.vehicle; if (!v) return; v.driver = false; v.input = { throttle: 0, brake: 0, steer: 0, hand: true }; this.door(v, 0); this.vehicle = null; this.way = null; const pl = this.player; pl.frozen = false; pl.setCollision(true); }
  /** Out of the car immediately, without a clip (loading, restarting). */
  eject(): void { if (!this.vehicle) return; this.vehicle.body.setLinvel({ x: 0, y: 0, z: 0 }, true); /* it would run over whoever was just set down */ this.leave(); this.player.view.setState(null); this.go('foot'); }
  /** Straight into the driver's seat (restored save). */
  instant(v: Vehicle): void { this.eject(); this.vehicle = v; v.driver = true; this.player.frozen = true; this.player.setCollision(false); this.player.view.setState('drive', { fade: 0.01 }); this.go('driving'); }

  private door(v: Vehicle, k: number): void { v.rig.doors.forEach((o, n) => { o.rotation.y = v.info.doors[n]!.open * DEG * k; }); }
  /** 1 when the driver gets in on the left, -1 on the right (bus). */
  private side(v: Vehicle): number { return Math.sign(v.info.doors[0]!.hinge[0]); }
  /** How far the driver's door opens (part of its full angle) with room for a person beside it; 0 = not enough. */
  private room(v: Vehicle): number {
    const i = v.info, d = i.doors[0]!, full = Math.abs(d.open), base = v.toWorld([0, 0, 0], P).y; let ok = 0; if (Q.copy(v.rQuat).normalize() && new THREE.Vector3(0, 1, 0).applyQuaternion(Q).y < 0.8) return 0;
    for (const [x, z] of Boarding.places(i)) {
      v.toWorld([x, 0, z], P); if (!this.physics.capsuleFree(P.x, P.y, P.z, 0.2, 0.55, v.body)) return 0;
      P.y = base + 1.6; if (Math.abs(this.physics.ray(P, DOWN, 4, GROUP.ground, v.body) - 1.6) > 0.55) return 0; // edge, water or a wall top beside the car
    }
    if (i.doors.length > 1) return 1; // folds inwards
    for (let a = 10; ; a += 7) {
      const k = Math.min(1, a / full);
      for (const s of [0.6, 0.8, 1]) { onDoor(d, k, [d.handle[0], 0, d.hinge[2] + (d.rear - d.hinge[2]) * s], P); if (!this.physics.capsuleFree(...v.toWorld([P.x, 0, P.z], P).toArray(), 0.07, 0.45, v.body)) return ok * full >= MIN_OPEN ? ok : 0; }
      ok = k; if (k === 1) return 1;
    }
  }
  private plan(v: Vehicle, open: number): Boarding {
    const q = Q.copy(v.rQuat).invert(), g = Boarding.places(v.info).map(([x, z]) => { v.toWorld([x, 0, z], P); P.y = World.surface(P.x, P.z, this.net, v.pos.y); return P.sub(v.rPos).applyQuaternion(q).y; });
    return new Boarding(v.info, open, g[0], g[1], new THREE.Vector3(0, 1, 0).applyQuaternion(q));
  }

  /** Rendered every frame after the vehicle pose is known. */
  update(dt: number): void {
    const pl = this.player, view = pl.view, v = this.vehicle; if (this.phase === 'foot' || !v) return; this.t += dt;
    if (this.phase === 'approach') {
      if (v.pos.distanceTo(this.at) > 0.6) { const r = view.root.position; this.leave(); pl.teleport(r.x, r.z, pl.yaw, r.y); this.go('foot'); return; } // pushed away or put back on the road meanwhile
      const len = this.path.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - this.path[i]![0], p[1] - this.path[i]![1]), 0), left = len - this.walked, top = len > 3 ? 3.1 : 1.9, sp = left > 0 ? Math.min(top, 0.9 + this.t * 5, 0.8 + left * 3.5) : 0; this.walked = Math.min(len, this.walked + sp * dt);
      const [x, z] = this.along(this.walked), px = view.root.position.x, pz = view.root.position.z, goal = v.yaw - (Math.PI / 2) * this.side(v), mv = Math.hypot(x - px, z - pz);
      pl.yaw = dampAngle(pl.yaw, left > 0.35 && mv > 0.003 ? Math.atan2(x - px, z - pz) : goal, 11, dt); view.root.position.set(x, World.surface(x, z, this.net, v.pos.y), z); view.root.rotation.set(0, pl.yaw, 0); view.speed = sp;
      if (left <= 0.01) { this.way = this.plan(v, this.open); view.pose.blend(0.3); view.setState('drive', { fade: 0.3 }); this.go('entering'); }
      return;
    }
    view.root.position.copy(v.rPos); view.root.quaternion.copy(v.rQuat); view.speed = 0;
    if (this.phase === 'driving') { view.pose.target = seated(v.info, v.steer, 1, this.sit); pl.pos.copy(v.pos); pl.yaw = v.yaw; return; }
    const w = this.way!, out = this.phase === 'exiting', t = out ? w.time - this.t * EXIT_RATE : this.t; view.pose.target = w.at(t, v.steer); this.door(v, w.door(t));
    if (!out && t >= w.time) { this.door(v, 0); this.way = null; view.pose.blend(0.35); this.go('driving'); }
    else if (out && t <= 0) { const [x, , z] = w.stand; v.toWorld([x, w.stand[1], z], P); const yaw = v.yaw - (Math.PI / 2) * this.side(v); view.pose.blend(0.3); this.leave(); pl.teleport(P.x, P.z, yaw, World.surface(P.x, P.z, this.net, v.pos.y)); view.setState(null, { fade: 0.25 }); this.go('foot'); }
  }
  private along(s: number): P2 { for (let i = 1; i < this.path.length; i++) { const a = this.path[i - 1]!, b = this.path[i]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (s <= l || i === this.path.length - 1) { const f = l ? Math.min(1, s / l) : 1; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; } s -= l; } return this.path[0]!; }
  /** Way to the driver's door that walks around the bonnet or the boot instead of through the car; null when both are blocked. */
  private around(v: Vehicle): P2[] | null {
    const i = v.info, f = this.player.pos, c = Math.cos(v.yaw), s = Math.sin(v.yaw), dx = f.x - v.pos.x, dz = f.z - v.pos.z, lx = dx * c - dz * s, lz = dx * s + dz * c, W = (x: number, z: number): P2 => [v.pos.x + x * c + z * s, v.pos.z - x * s + z * c], [door] = Boarding.places(i), from: P2 = [f.x, f.z], end = W(...door), sd = this.side(v), w = (i.width / 2 + 0.42) * sd;
    if (lx * sd > i.width / 2 - 0.1) return [from, end];
    const len = (p: P2[]): number => p.slice(1).reduce((a, q, n) => a + Math.hypot(q[0] - p[n]![0], q[1] - p[n]![1]), 0);
    return [1, -1].map((e) => { const z = e * (i.length / 2 + 0.42); return [from, ...(Math.abs(lz) < i.length / 2 + 0.2 || lz * e < 0 ? [W(-w, z)] : []), W(w, z), end]; }).sort((a, b) => len(a) - len(b)).find((p) => p.slice(1).every((b, n) => { const a = p[n]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let q = 0.3; q <= l; q += 0.3) { const x = a[0] + ((b[0] - a[0]) * q) / l, z = a[1] + ((b[1] - a[1]) * q) / l; if (!this.physics.capsuleFree(x, World.surface(x, z, this.net, v.pos.y), z, 0.2, 0.5, v.body)) return false; } return true; })) ?? null;
  }
}
