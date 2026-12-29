/** Photo mode: the city stands still and the camera flies freely near the player. */
import * as THREE from 'three';
import type { Input } from './input';
import type { Settings } from './settings';
import { clamp, wrapAngle } from './rng';

const REACH = 90; // metres from the player; the streets around are loaded that far
export class PhotoCamera {
  yaw = 0; pitch = 0; fov = 45; roll = 0; private readonly home = new THREE.Vector3(); private readonly dir = new THREE.Vector3();
  constructor(private readonly cam: THREE.PerspectiveCamera, private readonly ground: (x: number, z: number, y: number) => number, /** Moves a point that has left a tunnel sideways back into it. */ private readonly keep: (p: THREE.Vector3) => void = () => undefined) {}
  start(home: THREE.Vector3): void { this.home.copy(home); this.cam.getWorldDirection(this.dir); this.yaw = Math.atan2(this.dir.x, this.dir.z); this.pitch = Math.asin(clamp(this.dir.y, -1, 1)); this.fov = this.cam.fov; this.roll = 0; }
  update(i: Input, s: Settings, dt: number): void {
    const k = 0.0021 * s.sensitivity * (this.fov / 58), c = this.cam, v = (i.held('ShiftLeft', 'ShiftRight') ? 14 : 4) * dt;
    this.yaw = wrapAngle(this.yaw - i.dx * k); this.pitch = clamp(this.pitch - i.dy * k * (s.invertY ? -1 : 1), -1.5, 1.5); this.fov = clamp(this.fov + i.wheel * 3, 12, 90); this.roll = clamp(this.roll + i.axis('KeyZ', 'KeyX') * dt * 0.6, -0.6, 0.6);
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), cp = Math.cos(this.pitch), f = i.axis('KeyS', 'KeyW') * v, r = i.axis('KeyA', 'KeyD') * v; this.dir.set(sy * cp, Math.sin(this.pitch), cy * cp);
    c.position.addScaledVector(this.dir, f); c.position.x -= cy * r; c.position.z += sy * r; c.position.y += i.axis('KeyQ', 'KeyE') * v;
    c.position.sub(this.home).clampLength(0, REACH).add(this.home); c.position.y = Math.max(c.position.y, this.ground(c.position.x, c.position.z, c.position.y) + 0.25); this.keep(c.position);
    c.lookAt(c.position.x + this.dir.x, c.position.y + this.dir.y, c.position.z + this.dir.z); c.rotateZ(this.roll); if (c.fov !== this.fov) { c.fov = this.fov; c.updateProjectionMatrix(); }
  }
}
