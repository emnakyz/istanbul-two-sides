/** Gulls: a small flock over the water next to the player, or behind a ferry under way. Only decoration, drawn frames move it. */
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { asset } from '../assets/loader';
import { Rng, clamp, damp, dampAngle } from '../core/rng';
import { coastField } from '../world/plan';

interface Gull { root: THREE.Object3D; mixer: THREE.AnimationMixer; a: number; w: number; r: number; h: number; x: number; z: number; pos: THREE.Vector3 }
export interface Ship { x: number; z: number; yaw: number; v: number }
const COUNT = 8, SPEED = 8.5, REACH = 170;

/** A place over open water near a point, or null inland: the circles of the gulls (up to 32 m) stay clear of houses. Looks outwards in rings, so that the flock comes to the nearest shore. */
export function waterNear(x: number, z: number, turn = 0): [number, number] | null {
  for (let r = 25; r <= 185; r += 20) for (let k = 0; k < 12; k++) { const a = turn + (k * Math.PI) / 6, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r, d = coastField(px, pz); if (d > 33) return [px, pz]; }
  return null;
}

export class Birds {
  readonly gulls: Gull[] = []; private readonly rng = new Rng(77); private look = 0; private home: [number, number] | null = null; private ship: Ship | null = null; private lift = 0;
  async load(add: (o: THREE.Object3D) => void): Promise<void> {
    const g = await asset.gltf('models/props/seagull.glb'), clip = g.animations[0]!, r = this.rng;
    for (let i = 0; i < COUNT; i++) {
      const root = new THREE.Object3D(), m = SkeletonUtils.clone(g.scene), mixer = new THREE.AnimationMixer(m); root.add(m); root.visible = false; root.rotation.order = 'YXZ'; root.scale.setScalar(r.range(0.85, 1.05)); root.traverse((o) => { o.castShadow = false; });
      const act = mixer.clipAction(clip); act.play(); act.time = r.next() * clip.duration; act.timeScale = r.range(0.9, 1.15); add(root);
      const R = r.range(9, 26); this.gulls.push({ root, mixer, a: r.next() * 6.28, w: ((r.chance(0.5) ? 1 : -1) * SPEED) / R, r: R, h: r.range(5, 17), x: 0, z: 0, pos: new THREE.Vector3(1e5, 0, 0) });
    }
  }
  frame(dt: number, time: number, cam: THREE.Vector3, ships: readonly Ship[]): void {
    this.look -= dt; if (this.look <= 0) { this.look = 2; this.ship = ships.find((s) => s.v > 2 && Math.hypot(s.x - cam.x, s.z - cam.z) < 260) ?? null; if (!this.home || Math.hypot(this.home[0] - cam.x, this.home[1] - cam.z) > 130) this.home = waterNear(cam.x, cam.z, this.rng.next() * 6.28); }
    const s = this.ship, hx = s ? s.x - Math.sin(s.yaw) * 38 : this.home?.[0], hz = s ? s.z - Math.cos(s.yaw) * 38 : this.home?.[1];
    this.lift = damp(this.lift, s ? 9 : 0, 0.8, dt); // above the funnel and the flag of a ship
    for (const [i, g] of this.gulls.entries()) {
      if (hx === undefined || hz === undefined) { g.root.visible = false; g.x = 1e5; continue; }
      const dx = hx - g.x, dz = hz - g.z, d = Math.hypot(dx, dz), near = Math.hypot(hx - cam.x, hz - cam.z) < REACH + 90;
      // The centre of the circle wanders after the ship or to a new shore; far away the bird simply starts there
      if (d > 240) { g.x = hx; g.z = hz; } else if (d > 0.1) { const k = Math.min(1, (13 * dt) / d); g.x += dx * k; g.z += dz * k; }
      g.a += g.w * dt; const r = g.r * (1 + 0.25 * Math.sin(time * 0.21 + i * 1.7)), x = g.x + Math.sin(g.a) * r, z = g.z + Math.cos(g.a) * r, y = g.h + this.lift + 1.8 * Math.sin(time * 0.37 + i * 2.3), p = g.pos, vx = x - p.x, vz = z - p.z;
      if (dt > 0 && Math.hypot(vx, vz) < 5) { const was = g.root.rotation.y; g.root.rotation.y = dampAngle(was, Math.atan2(vx, vz), 8, dt); g.root.rotation.z = damp(g.root.rotation.z, clamp(-g.w * 0.9, -0.55, 0.55), 2, dt); g.root.rotation.x = damp(g.root.rotation.x, clamp(-(y - p.y) / dt / SPEED, -0.4, 0.4), 4, dt); }
      p.set(x, y, z); g.root.position.copy(p); g.root.visible = near; if (near && p.distanceToSquared(cam) < REACH * REACH) g.mixer.update(dt);
    }
  }
}
