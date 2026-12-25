/** Where the body, the hands and the door are while the driver gets in, sits and gets out. Vehicle space: +X left, +Y up, +Z forward. */
import * as THREE from 'three';
import { clamp, smoothstep } from '../core/rng';
import { aim, posture, type Posture } from './bodyPose';
import type { DoorInfo, P3, VehicleInfo } from './library';

const D = Math.PI / 180, X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), V = new THREE.Vector3(), W = new THREE.Vector3(), Q = new THREE.Quaternion();
/** Getting out runs the track of getting in backwards, this much faster. */
export const EXIT_RATE = 1.3;
/** Steering wheel turn per steered radian of the front wheels. */
export const WHEEL_RATIO = 2.2;
type Track = readonly (readonly number[])[];
const lin = (k: Track, t: number, i: number): number => { let n = 1; while (n < k.length - 1 && k[n]![0]! < t) n++; const a = k[n - 1]!, b = k[n]!; return a[i]! + (b[i]! - a[i]!) * clamp((t - a[0]!) / (b[0]! - a[0]!), 0, 1); };
/** Straight segments between the keys, rounded off by a short average: no stop at every key. */
const at = (k: Track, t: number, i: number, w = 0.09): number => (lin(k, t - w, i) + 2 * lin(k, t - w / 2, i) + 3 * lin(k, t, i) + 2 * lin(k, t + w / 2, i) + lin(k, t + w, i)) / 9;
const turn = (yaw: number, lean: number, roll: number, out: THREE.Quaternion): THREE.Quaternion => out.setFromAxisAngle(Y, yaw * D).multiply(Q.setFromAxisAngle(X, lean * D)).multiply(Q.setFromAxisAngle(Z, roll * D));

/** Point fixed to a door, for a door turned by `k` of its full angle. */
export function onDoor(d: DoorInfo, k: number, p: readonly number[], out: THREE.Vector3): THREE.Vector3 { return out.set(p[0]! - d.hinge[0], p[1]! - d.hinge[1], p[2]! - d.hinge[2]).applyAxisAngle(Y, d.open * D * k).add(V.set(...d.hinge)); }
/** Ankles of a driver with the feet on the pedals. */
const pedal = (i: VehicleInfo): number => Math.min(i.seat[2] + 0.7, (i.bulkhead ?? 9) - 0.2);

/** Hands on the rim a little above nine and three o'clock; they go round with the wheel. */
function rim(i: VehicleInfo, left: boolean, steer: number, o: Posture): void {
  const n = W.set(...i.wheel.axis), u = new THREE.Vector3().crossVectors(X, n), q = left ? 1 : -1, a = (left ? 12 : 168) * D, h = o.hand[left ? 0 : 1], c = clamp(steer * WHEEL_RATIO, -0.8, 0.8); // beyond that the rim slides through the hands
  aim(X, new THREE.Vector3(-q * 0.22, 0.3, 0.93), Y, new THREE.Vector3(-q * 0.93, -0.3, 0.05), h.q).premultiply(Q.setFromAxisAngle(n, c));
  h.p.set(...i.steering).addScaledVector(X, Math.cos(a - c) * i.wheel.r).addScaledVector(u, Math.sin(a - c) * i.wheel.r).sub(V.set(0.088, 0.034, 0).applyQuaternion(h.q));
}
/** Seated: `side` -1 mirrors the driver's place to the passenger's, whose hands rest on the legs. */
export function seated(i: VehicleInfo, steer: number, side: 1 | -1, o: Posture): Posture {
  const [x, y, z] = i.seat, r = i.recline ?? 24, f = i.floor, pz = pedal(i), crown = 0.63 * Math.cos((r - 3) * D) + 0.285;
  o.hip.set(x * side, Math.min(y, i.roof - 0.035 - crown), z); turn(0, -r, 0, o.hips); turn(0, 4 - r, 0, o.chest); turn(0, 2, 0, o.head);
  o.foot[0].p.set(x * side + 0.15, f + 0.105, pz - 0.05); turn(6, -20, 0, o.foot[0].q); o.foot[1].p.set(x * side - 0.1, f + 0.115, pz); turn(-6, -30, 0, o.foot[1].q);
  o.reach[0] = o.reach[1] = 1;
  if (side > 0) { rim(i, true, steer, o); rim(i, false, steer, o); }
  else for (const k of [0, 1] as const) { const q = k ? -1 : 1; o.hand[k].p.set(o.hip.x + q * 0.12, o.hip.y + 0.17, z + 0.27); aim(X, new THREE.Vector3(-q * 0.25, -0.1, 1), Y, new THREE.Vector3(0, -1, -0.1), o.hand[k].q); }
  return o;
}

interface Tracks { /** Seconds. */ time: number; hip: Track; hips: Track; chest: Track; head: Track; foot: readonly [Track, Track] }
/** One way in, built for a car and the ground beside it. */
export class Boarding {
  readonly pose = posture(); private readonly sit = posture(); /** Where the driver stands before the door, on the ground. */ readonly stand: P3;
  private readonly k: Tracks; private readonly d: DoorInfo; private readonly up = new THREE.Quaternion(); private readonly h0 = new THREE.Vector3(); private readonly h1 = new THREE.Vector3(); /** Folding doors on the kerb side instead of a driver's door. */ private readonly bus: boolean;
  /** `g0`, `g1`: ground height at the two standing places, `up`: world up; all in vehicle space. `open`: usable part of the door angle. */
  constructor(private readonly i: VehicleInfo, readonly open = 1, g0 = 0, g1 = 0, up?: THREE.Vector3) {
    this.d = i.doors[0]!; const [[ax, az]] = Boarding.places(i); this.stand = [ax, g0, az]; if (up) this.up.setFromUnitVectors(Y, up); seated(i, 0, 1, this.sit);
    this.bus = i.doors.length > 1; this.k = this.bus ? this.aboard(g0) : i.seat[1] > 0.95 ? this.climb(g0, g1) : this.sink(g0, g1);
  }
  get time(): number { return this.k.time; }
  /** Down into a car: hip first, head last. The back stays bent outwards until the head is below the door frame. */
  private sink(g0: number, g1: number): Tracks {
    const { i, d } = this, w = i.width / 2, [sx, , sz] = i.seat, f = i.floor, b = d.bottom, r = -(i.recline ?? 24), [[ax, az], [bx, bz]] = Boarding.places(i), pz = pedal(i), cz = bz - 0.02, fz = Math.min(sz + 0.36, d.front - 0.44), y = this.sit.hip.y;
    return {
      time: 2.75,
      hip: [[0, ax, g0 + 0.88, az], [0.28, ax - 0.07, g0 + 0.83, az + 0.17], [0.42, ax - 0.03, g0 + 0.85, az + 0.12], [0.62, ax + 0.04, g0 + 0.87, az - 0.09], [0.82, ax + 0.05, g0 + 0.87, az], [1.2, w + 0.22, g1 + 0.84, bz - 0.04], [1.42, sx + 0.42, Math.max(y + 0.21, g1 + 0.7), cz], [1.62, sx + 0.17, y + 0.1, (cz + sz) / 2], [1.85, sx + 0.02, y + 0.01, sz], [2.0, sx, y, sz]],
      hips: [[0, -88, 2, 0], [0.3, -70, 8, 0], [0.8, -62, 4, 0], [1.15, -18, 14, 0], [1.42, 0, 22, -8], [1.65, 0, 6, -18], [1.9, 0, -14, -12], [2.15, 0, r, 0]],
      chest: [[0, -88, 4, 0], [0.28, -44, 20, 4], [0.45, -52, 15, 0], [0.62, -66, 2, 0], [0.82, -56, 6, 0], [1.1, -20, 20, 0], [1.4, 0, 27, -17], [1.65, 0, 22, -38], [1.95, 4, 8, -36], [2.15, 2, -4, -24], [2.4, 0, r + 8, -6], [2.65, 0, r + 4, 0]],
      head: [[0, -85, 14, 0], [0.8, -60, 14, 0], [1.1, -22, 26, 0], [1.4, 0, 26, -10], [1.65, 12, 22, -26], [1.95, 24, 16, -28], [2.15, 20, 12, -22], [2.4, 14, 6, -2], [2.7, 0, 2, 0]],
      foot: [
        [[0, ax, g0 + 0.1, az + 0.1, -88, 0], [0.7, ax, g0 + 0.1, az + 0.1, -88, 0], [0.88, (ax + bx) / 2 + 0.05, Math.max(g0, g1) + 0.2, (az + bz) / 2 + 0.08, -50, 12], [1.06, bx, g1 + 0.1, bz + 0.1, -14, 0], [1.84, bx, g1 + 0.1, bz + 0.1, -10, 6], [2.0, w + 0.06, b + 0.3, fz, 0, 24], [2.16, sx + 0.27, Math.max(f + 0.22, b + 0.24), fz + 0.14, 4, 8], [2.36, sx + 0.15, f + 0.105, pz - 0.05, 6, -20]],
        [[0, ax, g0 + 0.1, az - 0.1, -88, 0], [0.9, ax, g0 + 0.1, az - 0.1, -80, 6], [1.1, w + 0.26, Math.max(g0, g1) + 0.3, bz - 0.12, -30, 22], [1.3, w + 0.02, b + 0.32, fz - 0.04, -8, 8], [1.5, sx + 0.08, Math.max(f + 0.18, b + 0.2), fz + 0.14, -4, -5], [1.75, sx - 0.06, f + 0.115, sz + 0.56, -5, -8], [2.1, sx - 0.1, f + 0.115, pz, -6, -30]],
      ],
    };
  }
  /** Up into a high cab: right foot on the floor, left foot on the step, then onto the seat. */
  private climb(g0: number, g1: number): Tracks {
    const { i, d } = this, w = i.width / 2, [sx, , sz] = i.seat, f = i.floor, b = d.bottom, r = -(i.recline ?? 14), [[ax, az], [bx, bz]] = Boarding.places(i), pz = pedal(i), y = this.sit.hip.y;
    return {
      time: 2.75,
      hip: [[0, ax, g0 + 0.88, az], [0.3, ax - 0.04, g0 + 0.86, az + 0.08], [0.62, ax + 0.04, g0 + 0.87, az - 0.08], [0.82, ax + 0.06, g0 + 0.87, az + 0.04], [1.15, w + 0.2, g1 + 0.86, bz], [1.4, w + 0.07, b + 0.6, bz - 0.08], [1.62, w - 0.14, y + 0.07, bz - 0.09], [1.85, sx + 0.1, y + 0.05, sz - 0.04], [2.05, sx, y, sz]],
      hips: [[0, -88, 2, 0], [0.3, -70, 6, 0], [0.8, -62, 4, 0], [1.15, -18, 14, 0], [1.45, -4, 14, 4], [1.7, 0, 8, 0], [2.05, 0, r, -8], [2.4, 0, r, 0]],
      chest: [[0, -88, 4, 0], [0.3, -55, 8, 4], [0.62, -66, 2, 0], [0.82, -56, 6, 0], [1.15, -20, 18, 2], [1.4, -4, 24, 0], [1.68, 0, 32, -14], [1.95, 0, 8, -26], [2.2, 0, r + 6, -22], [2.45, 0, r + 4, -6], [2.65, 0, r + 4, 0]],
      head: [[0, -85, 14, 0], [0.8, -60, 14, 0], [1.1, -22, 16, 0], [1.4, 0, 22, 0], [1.68, 8, 26, -12], [1.9, 18, 14, -14], [2.3, 14, 5, 0], [2.7, 0, 2, 0]],
      foot: [
        [[0, ax, g0 + 0.1, az + 0.1, -88, 0], [0.7, ax, g0 + 0.1, az + 0.1, -88, 0], [0.88, (ax + bx) / 2 + 0.05, Math.max(g0, g1) + 0.2, (az + bz) / 2 + 0.08, -50, 12], [1.04, bx, g1 + 0.1, bz + 0.1, -14, 0], [1.32, bx, g1 + 0.12, bz + 0.1, -10, 16], [1.5, w - 0.04, b + 0.13, bz + 0.04, 0, 4], [1.8, w - 0.04, b + 0.13, bz + 0.04, 0, 10], [1.98, w - 0.1, f + 0.2, bz + 0.12, 0, 10], [2.14, sx + 0.2, f + 0.17, bz + 0.34, 2, 0], [2.36, sx + 0.15, f + 0.105, pz - 0.05, 6, -20]],
        [[0, ax, g0 + 0.1, az - 0.1, -88, 0], [0.85, ax, g0 + 0.1, az - 0.1, -80, 6], [1.02, w + 0.22, b + 0.2, bz - 0.05, -30, 16], [1.18, w - 0.02, f + 0.24, bz + 0.1, -8, 4], [1.34, sx + 0.22, f + 0.115, bz + 0.3, -4, 0], [1.75, sx + 0.18, f + 0.115, bz + 0.34, -4, 0], [2.05, sx - 0.1, f + 0.115, pz, -6, -30]],
      ],
    };
  }
  /** Through the folding front door of a bus and past the dashboard to the seat on the other side. */
  private aboard(g: number): Tracks {
    const i = this.i, w = i.width / 2, [sx, , sz] = i.seat, a = i.floor + 0.1, h = i.floor + 0.86, r = -(i.recline ?? 10), [[ax, z]] = Boarding.places(i), pz = pedal(i), y = this.sit.hip.y;
    return {
      time: 3.6,
      hip: [[0, ax, g + 0.88, z], [0.6, ax, g + 0.88, z], [0.95, -w - 0.1, g + 0.96, z], [1.3, -w + 0.45, h, z], [1.65, -w + 1.02, h, z - 0.04], [2.0, 0.1, h, z - 0.23], [2.35, 0.42, h - 0.02, z - 0.25], [2.62, 0.6, y + 0.16, sz - 0.14], [2.9, sx - 0.05, y + 0.03, sz - 0.03], [3.1, sx, y, sz]],
      hips: [[0, 88, 2, 0], [0.6, 88, 4, 0], [1.5, 84, 5, 0], [1.88, 18, 6, 0], [2.3, 6, 8, 0], [2.7, 4, 14, 0], [3.1, 0, r, 0]],
      chest: [[0, 88, 4, 0], [0.6, 88, 9, 0], [1.5, 80, 7, 0], [1.88, 14, 8, 0], [2.3, 4, 14, 0], [2.7, 0, 24, 0], [3.15, 0, r + 4, 0]],
      head: [[0, 88, 6, 0], [1.4, 80, 12, 0], [1.8, 30, 12, 0], [2.6, 20, 16, 0], [3.2, 0, 3, 0]],
      foot: [
        [[0, ax, g + 0.1, z - 0.1, 88, 0], [0.9, ax, g + 0.1, z - 0.1, 88, 14], [1.06, -w + 0.02, a + 0.14, z - 0.1, 88, 10], [1.2, -w + 0.55, a, z - 0.1, 88, 0], [1.52, -w + 0.55, a, z - 0.1, 84, 14], [1.68, -0.22, a + 0.09, z - 0.18, 60, 10], [1.84, 0.16, a, z - 0.24, 14, 0], [2.12, 0.16, a, z - 0.24, 8, 6], [2.26, 0.36, a + 0.08, z - 0.24, 6, 0], [2.4, 0.5, a, z - 0.18, 4, 0], [2.72, 0.5, a, z - 0.18, 4, 10], [2.94, 0.72, a + 0.07, z + 0.26, 4, 0], [3.2, sx + 0.12, a, pz - 0.06, 6, -16]],
        [[0, ax, g + 0.1, z + 0.1, 88, 0], [0.58, ax, g + 0.1, z + 0.1, 88, 12], [0.76, -w - 0.1, a + 0.14, z + 0.1, 88, 12], [0.9, -w + 0.16, a, z + 0.1, 88, 0], [1.2, -w + 0.16, a, z + 0.1, 88, 14], [1.36, -w + 0.7, a + 0.09, z + 0.06, 88, 10], [1.5, -0.32, a, z - 0.02, 76, 0], [1.84, -0.3, a, z - 0.04, 40, 12], [2.0, -0.08, a + 0.08, z - 0.2, 14, 4], [2.12, 0.1, a, z - 0.24, 6, 0], [2.4, 0.1, a, z - 0.24, 4, 12], [2.58, 0.36, a + 0.08, z - 0.2, 2, 4], [2.76, 0.45, a + 0.03, z + 0.04, 0, 0], [2.9, 0.44, a + 0.03, z + 0.08, 0, 6], [3.12, 0.58, a + 0.06, z + 0.36, -4, 0], [3.35, sx - 0.1, a + 0.01, pz, -6, -24]],
      ],
    };
  }
  /** Standing places [x, z] outside the closed door and inside the open one. */
  static places(i: VehicleInfo): [[number, number], [number, number]] {
    const d = i.doors[0]!, w = i.width / 2; if (i.doors.length > 1) return [[-w - 0.45, d.rear], [-w - 0.45, d.rear]];
    return [[w + 0.3, d.rear - (d.top > 1.6 ? 0.2 : 0.12)], [w + 0.17, clamp(i.seat[2] + 0.02, d.rear + 0.26, d.rear + 0.31)]];
  }
  /** Door opening at time t, as a part of its full angle. */
  door(t: number): number { return this.bus ? smoothstep(0.1, 0.8, t) * (1 - smoothstep(2.6, 3.3, t)) : this.open * smoothstep(0.32, 1.0, t) * (1 - 0.42 * smoothstep(1.72, 2.12, t) - 0.58 * smoothstep(2.05, 2.66, t)); }
  at(t: number, steer = 0): Posture {
    const o = this.pose, i = this.i, d = this.d, c = this.k, k = this.door(t), up = 1 - smoothstep(1.2, 1.8, t), h = o.hand[0], set = (n: Track, q: THREE.Quaternion): THREE.Quaternion => turn(at(n, t, 1), at(n, t, 2), at(n, t, 3), q);
    o.hip.set(at(c.hip, t, 1), at(c.hip, t, 2), at(c.hip, t, 3)); set(c.hips, o.hips); set(c.chest, o.chest); set(c.head, o.head);
    // On a slope the car leans, the person beside it does not
    if (up > 0) { const g = this.stand[1], rise = o.hip.y - g; Q.identity().slerp(this.up, up); o.hip.y = g; o.hip.add(V.set(0, rise, 0).applyQuaternion(Q)); for (const q of [o.hips, o.chest, o.head]) q.premultiply(Q); }
    for (const s of [0, 1] as const) { const f = c.foot[s]; o.foot[s].p.set(at(f, t, 1, 0.05), at(f, t, 2, 0.05), at(f, t, 3, 0.05)); turn(at(f, t, 4), at(f, t, 5), 0, o.foot[s].q); }
    // Right hand: takes the wheel for support. Left hand: outer handle, later the inner pull, then the wheel
    rim(i, false, steer, o); if (this.bus) { rim(i, true, steer, o); o.reach[0] = smoothstep(2.8, 3.4, t); o.reach[1] = smoothstep(2.5, 3.1, t); return o; }
    o.reach[1] = smoothstep(1.05, 1.6, t);
    const inside = t > 1.5; if (inside) onDoor(d, k, [d.pull[0], d.pull[1], Math.max(d.pull[2], d.hinge[2] - 0.58)], this.h0); else onDoor(d, k, d.handle, this.h0);
    if (inside) aim(X, new THREE.Vector3(0.35, -0.1, 0.9), Y, new THREE.Vector3(0.85, -0.3, -0.35), h.q); else aim(X, new THREE.Vector3(-0.85, 0.3, -0.35), Y, new THREE.Vector3(0.3, 0.9, 0), h.q);
    h.q.premultiply(Q.setFromAxisAngle(Y, d.open * D * k)); h.p.copy(this.h0).sub(this.h1.set(0.092, 0.03, 0).applyQuaternion(h.q)); o.reach[0] = inside ? smoothstep(1.62, 1.95, t) : smoothstep(0, 0.28, t) * (1 - smoothstep(0.48, 0.74, t));
    return o;
  }
}
