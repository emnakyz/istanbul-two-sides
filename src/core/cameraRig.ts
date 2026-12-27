/** Third-person camera for walking and driving with sphere-swept collision, plus the menu fly-through. */
import * as THREE from 'three';
import type { Physics, RAPIER } from '../physics/physics';
import type { Input } from './input';
import { clamp, damp, dampAngle, wrapAngle } from './rng';
import type { Settings } from './settings';

export class CameraRig {
  yaw = 0; pitch = -0.12; private zoom = 3.4; private carZoom = 1; private dist = 3.4; mode = 0; private idle = 0; private shake = 0; private readonly focus = new THREE.Vector3(); private side = 0.42; private fresh = true;
  private readonly dir = new THREE.Vector3(); private readonly want = new THREE.Vector3(); private readonly t = new THREE.Vector3();
  constructor(readonly cam: THREE.PerspectiveCamera, private readonly physics: Physics) {}
  snap(): void { this.fresh = true; }
  /** Foot ⇄ car change: ease the distance instead of cutting. */
  snapSoft(): void { this.idle = 0; if (this.mode === 2) this.mode = 0; }
  kick(a: number): void { this.shake = Math.min(1, this.shake + a); }
  look(input: Input, s: Settings): void {
    const k = 0.0021 * s.sensitivity;
    if (input.dx || input.dy) this.idle = 0;
    this.yaw = wrapAngle(this.yaw - input.dx * k); this.pitch = clamp(this.pitch - input.dy * k * (s.invertY ? -1 : 1), -1.15, 0.72);
    if (input.wheel) { this.zoom = clamp(this.zoom + input.wheel * 0.35, 1.6, 6.5); this.carZoom = clamp(this.carZoom + input.wheel * 0.08, 0.7, 1.7); }
  }
  /** Direction the camera looks at, horizontally. */
  onFoot(p: THREE.Vector3, speed: number, dt: number, s: Settings, exclude?: RAPIER.RigidBody): void {
    // With a wall behind the camera, look past the shoulder from higher up: the back would fill the picture
    const tight = clamp((2.2 - this.dist) / 1.3, 0, 1); this.t.set(p.x, p.y + 1.5 + 0.2 * tight, p.z); this.follow(this.t, 18, dt);
    this.side = damp(this.side, (this.mode === 1 ? 0.55 : 0.4) + 0.08 * tight, 5, dt);
    this.place(this.focus, this.mode === 1 ? Math.min(this.zoom, 2.1) : this.zoom, this.side, dt, exclude);
    this.fov(this.mode === 1 ? 54 : 58 + (s.motion ? clamp((speed - 3.5) * 2.2, 0, 6) : 0), dt);
  }
  /** Through his own eyes: in a tram there is no room behind the player. */
  eyes(p: THREE.Vector3, dt: number): void { this.t.set(p.x, p.y + 1.62, p.z); this.cam.position.copy(this.t); this.aim(this.t, this.yaw, this.pitch); this.fov(66, dt); this.fresh = true; }
  driving(p: THREE.Vector3, quat: THREE.Quaternion, yaw: number, speed: number, len: number, height: number, dt: number, s: Settings, exclude: RAPIER.RigidBody): void {
    this.idle += dt; const v = Math.abs(speed);
    // Swing behind the car again when the mouse has been still for a moment
    if (this.idle > 1.1 && v > 2.2) { const back = speed < -1.5 ? yaw + Math.PI : yaw; this.yaw = dampAngle(this.yaw, back, 1.1 + Math.min(2.3, v * 0.12), dt); this.pitch = damp(this.pitch, -0.13, 1.6, dt); }
    if (this.mode === 2) { // bonnet view
      const o = new THREE.Vector3(0, height * 0.92, 0.55).applyQuaternion(quat).add(p); this.cam.position.copy(o); this.aim(o, this.yaw, this.pitch * 0.6 + 0.02); this.fov(64 + (s.motion ? clamp(v * 0.35, 0, 12) : 0), dt); this.fresh = true; return;
    }
    this.t.set(p.x, p.y + height * 0.95, p.z); this.follow(this.t, 26, dt);
    this.place(this.focus, (len * 1.22 + (s.motion ? Math.min(1.5, v * 0.035) : 0)) * this.carZoom * (this.mode === 1 ? 0.78 : 1), 0, dt, exclude);
    this.fov(60 + (s.motion ? clamp(v * 0.42, 0, 15) : 0), dt);
  }
  /** Conversation: past the listener's shoulder at the face of the speaker. `flip` keeps both shots on the same side of the two people. */
  talk(speaker: THREE.Vector3, listener: THREE.Vector3, flip: boolean, exclude?: RAPIER.RigidBody): void {
    const dx = speaker.x - listener.x, dz = speaker.z - listener.z, l = Math.hypot(dx, dz) || 1, fx = dx / l, fz = dz / l, k = flip ? -1 : 1, o = this.want.set(listener.x, listener.y + 1.62, listener.z);
    this.dir.set(-fx * 0.95 - fz * 0.62 * k, 0.06, -fz * 0.95 + fx * 0.62 * k); const d = this.dir.length(); this.dir.divideScalar(d); this.cam.position.copy(o).addScaledVector(this.dir, Math.max(0.3, this.physics.sweep(o, this.dir, d, exclude) - 0.05));
    this.cam.lookAt(speaker.x - fz * 0.1 * k, speaker.y + 1.5, speaker.z + fx * 0.1 * k); if (this.cam.fov !== 38) { this.cam.fov = 38; this.cam.updateProjectionMatrix(); } this.fresh = true;
  }
  private follow(t: THREE.Vector3, rate: number, dt: number): void {
    if (this.fresh || this.focus.distanceTo(t) > 12) { this.focus.copy(t); return; }
    this.focus.x = damp(this.focus.x, t.x, rate, dt); this.focus.z = damp(this.focus.z, t.z, rate, dt); this.focus.y = damp(this.focus.y, t.y, rate * 0.6, dt);
  }
  private place(f: THREE.Vector3, d: number, side: number, dt: number, exclude?: RAPIER.RigidBody): void {
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    // Shoulder offset first (it can hit a wall too), then the boom
    const o = this.want.copy(f);
    if (side) { this.dir.set(-cy, 0, sy); const free = this.physics.sweep(o, this.dir, side, exclude); o.addScaledVector(this.dir, Math.max(0, free - 0.03)); }
    this.dir.set(-sy * cp, -sp, -cy * cp); const hit = this.physics.sweep(o, this.dir, d, exclude), l = Math.max(0.35, hit - 0.05);
    this.dist = this.fresh || l < this.dist ? l : damp(this.dist, l, 4.5, dt); // snap in, ease out
    this.fresh = false; this.cam.position.copy(o).addScaledVector(this.dir, this.dist); this.aim(this.cam.position, this.yaw, this.pitch);
    if (this.shake > 0.002) { const a = this.shake * 0.05; this.cam.position.x += (Math.random() - 0.5) * a; this.cam.position.y += (Math.random() - 0.5) * a; this.cam.rotateZ((Math.random() - 0.5) * a * 0.4); this.shake = damp(this.shake, 0, 7, dt); }
  }
  private aim(o: THREE.Vector3, yaw: number, pitch: number): void { this.cam.lookAt(o.x + Math.sin(yaw) * Math.cos(pitch), o.y + Math.sin(pitch), o.z + Math.cos(yaw) * Math.cos(pitch)); }
  private fov(f: number, dt: number): void { const n = damp(this.cam.fov, f, 4, dt); if (Math.abs(n - this.cam.fov) > 0.01) { this.cam.fov = n; this.cam.updateProjectionMatrix(); } }
  /** Slow cinematic orbit used behind the main menu. */
  menu(t: number): void {
    const shots = [[[-26, 6.5, 160], [-90, 9, 60], [20, 7, 163]], [[-52, 13.5, -2], [40, 13, 0], [-30, 13, 10]], [[-190, 12, 205], [-60, 16, 60], [-120, 9, 215]]] as const, d = 16, i = Math.floor(t / d) % shots.length, k = (t % d) / d, [a, l, b] = shots[i]!;
    this.cam.position.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k); this.cam.lookAt(l[0], l[1], l[2]); this.cam.fov = 48; this.cam.updateProjectionMatrix(); this.fresh = true;
  }
}
