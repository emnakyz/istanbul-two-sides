/** Pigeons on the squares: they walk and peck, fly up in a wave when somebody comes close, and land elsewhere on the square. */
import * as THREE from 'three';
import { asset } from '../assets/loader';
import { Rng, dampAngle } from '../core/rng';
import { AREAS, polySdf, type V2 } from '../world/plan';

export interface Threat { x: number; z: number; /** Distance that frightens. */ r: number }
export interface Bird { x: number; y: number; z: number; yaw: number; fly: boolean; /** Seconds of the present flight or walk. */ t: number; dur: number; from: [number, number, number]; to: [number, number, number]; high: number; side: number; peck: number; alarm: number }
export type SpotFn = (x: number, z: number, r: number) => [number, number, number] | null;

export class Flock {
  readonly birds: Bird[] = []; x = 0; z = 0;
  constructor(private readonly n: number, private readonly rng: Rng, private readonly spot: SpotFn) {}
  settle(x: number, z: number): void {
    this.x = x; this.z = z; this.birds.length = 0;
    for (let i = 0; i < this.n; i++) { const p = this.spot(x, z, 6); if (p) this.birds.push({ x: p[0], y: p[1], z: p[2], yaw: this.rng.next() * 6.28, fly: false, t: 0, dur: this.rng.range(0.5, 4), from: p, to: p, high: 0, side: 0, peck: this.rng.next(), alarm: Infinity }); }
  }
  step(dt: number, threats: readonly Threat[]): void {
    const r = this.rng; let up: Threat | null = null;
    for (const b of this.birds) if (!b.fly) for (const t of threats) if ((b.x - t.x) ** 2 + (b.z - t.z) ** 2 < t.r * t.r) up = t;
    if (up) {
      // One flies, all fly: the nearest first. They look for a place away from what frightened them
      const a = Math.atan2(this.x - up.x, this.z - up.z) + r.range(-1.2, 1.2), d = r.range(14, 26); let goal = this.spot(up.x + Math.sin(a) * d, up.z + Math.cos(a) * d, 5); goal ??= this.spot(this.x, this.z, 25);
      if (goal) { this.x = goal[0]; this.z = goal[2]; for (const b of this.birds) if (!b.fly && b.alarm === Infinity) b.alarm = Math.hypot(b.x - up.x, b.z - up.z) * 0.06 + r.next() * 0.15; }
    }
    for (const b of this.birds) {
      if ((b.alarm -= dt) <= 0) { b.alarm = Infinity; const p = this.spot(this.x, this.z, 6); if (p) { const d = Math.hypot(p[0] - b.x, p[2] - b.z); b.fly = true; b.t = 0; b.dur = 1.6 + d / 7; b.from = [b.x, b.y, b.z]; b.to = p; b.high = r.range(3, 6.5); b.side = r.range(-5, 5); } }
      b.t += dt; const k = Math.min(1, b.t / b.dur), [ax, ay, az] = b.from, [cx, cy, cz] = b.to, ox = b.x, oz = b.z;
      if (b.fly) {
        const s = k * k * (3 - 2 * k), l = Math.hypot(cx - ax, cz - az) || 1, w = Math.sin(Math.PI * k), m = w * b.side; b.x = ax + (cx - ax) * s + ((cz - az) / l) * m; b.z = az + (cz - az) * s - ((cx - ax) / l) * m; b.y = ay + (cy - ay) * k + b.high * Math.sqrt(w) * (1 - 0.35 * k);
        b.yaw = dampAngle(b.yaw, Math.atan2(b.x - ox, b.z - oz), 10, dt); if (k >= 1) { b.fly = false; b.y = cy; b.t = 0; b.dur = r.range(0.4, 2); b.from = b.to = [cx, cy, cz]; }
      } else {
        if (cx !== ax || cz !== az) { b.x = ax + (cx - ax) * k; b.z = az + (cz - az) * k; b.y = ay + (cy - ay) * k; b.yaw = dampAngle(b.yaw, Math.atan2(cx - ax, cz - az), 9, dt); }
        if (k >= 1) { b.t = 0; b.from = [b.x, b.y, b.z]; const p = r.chance(0.45) ? this.spot(b.x + Math.sin(b.yaw) * 0.6, b.z + Math.cos(b.yaw) * 0.6, 0.6) : null; b.to = p ?? b.from; b.dur = p ? Math.max(0.3, Math.hypot(p[0] - b.x, p[2] - b.z) / 0.45) : r.range(0.8, 3.5); b.peck = p ? 0 : r.next(); }
      }
    }
  }
}

const SQUARES = AREAS.filter((a) => a.poly && a.keepOut && (a.mat === 'promenade' || a.mat === 'marble' || a.id === 'tk-meydan')).map((a) => ({ poly: a.poly!, x: a.poly!.reduce((s, p) => s + p[0], 0) / a.poly!.length, z: a.poly!.reduce((s, p) => s + p[1], 0) / a.poly!.length })).filter((a) => polySdf(a.poly, a.x, a.z) < -8);
/** The square a point lies on or next to. */
export const squareAt = (x: number, z: number, reach: number): { poly: readonly V2[]; x: number; z: number } | null => SQUARES.reduce<{ q: (typeof SQUARES)[number] | null; d: number }>((m, q) => { const d = Math.hypot(q.x - x, q.z - z); return d < m.d ? { q, d } : m; }, { q: null, d: reach }).q;

const PARTS = ['body', 'head', 'folded', 'wing_L', 'wing_R'] as const, M = new THREE.Matrix4(), L = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), ONE = new THREE.Vector3(1, 1, 1), NONE = new THREE.Vector3(0, 0, 0);
export class Pigeons {
  readonly flock: Flock; readonly root = new THREE.Group(); private meshes: { name: string; mesh: THREE.InstancedMesh; at: THREE.Vector3 }[] = []; private square: ReturnType<typeof squareAt> = null; private look = 0;
  constructor(private readonly count: number, surface: (x: number, z: number) => number, free: (x: number, y: number, z: number) => boolean) {
    const rng = new Rng(515);
    this.flock = new Flock(count, rng, (x, z, r) => { for (let k = 0; k < 6; k++) { const a = rng.next() * 6.28, d = Math.sqrt(rng.next()) * r, X = x + Math.sin(a) * d, Z = z + Math.cos(a) * d; if (!this.square || polySdf(this.square.poly, X, Z) > -1) continue; const y = surface(X, Z); if (free(X, y + 0.05, Z)) return [X, y, Z]; } return null; });
  }
  async load(add: (o: THREE.Object3D) => void): Promise<void> {
    const g = (await asset.gltf('models/props/pigeon.glb')).scene; g.updateMatrixWorld(true);
    for (const name of PARTS) { const o = g.getObjectByName(name); if (!o) continue; const at = o.getWorldPosition(new THREE.Vector3()); o.traverse((c) => { const m = c as THREE.Mesh; if (!m.isMesh) return; const geo = m.geometry.clone().applyMatrix4(m.matrixWorld).translate(-at.x, -at.y, -at.z), mesh = new THREE.InstancedMesh(geo, m.material, this.count); mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; this.meshes.push({ name, mesh, at }); this.root.add(mesh); }); }
    add(this.root);
  }
  frame(dt: number, time: number, cam: THREE.Vector3, threats: readonly Threat[], seen: (x: number, z: number) => boolean): void {
    this.look -= dt; if (this.look <= 0) { this.look = 1.5; const q = squareAt(cam.x, cam.z, 95); if (q && q !== this.square && !(this.flock.birds.length && seen(this.flock.x, this.flock.z))) { this.square = q; this.flock.settle(q.x, q.z); } else if (q && !this.flock.birds.length) this.flock.settle(q.x, q.z); }
    const near = this.flock.birds.length > 0 && Math.hypot(this.flock.x - cam.x, this.flock.z - cam.z) < 130; this.root.visible = near; if (!near) return; this.flock.step(dt, threats);
    for (const { name, mesh, at } of this.meshes) {
      const wing = name.startsWith('wing'); mesh.count = this.flock.birds.length;
      for (const [i, b] of this.flock.birds.entries()) {
        const walk = !b.fly && b.to !== b.from, flap = b.fly ? Math.sin(time * 34 + i * 2) : 0; E.set(b.fly ? -0.25 * (1 - (2 * b.t) / b.dur) : 0, b.yaw, 0); M.compose(P.set(b.x, b.y + (b.fly ? -flap * 0.02 : 0), b.z), Q.setFromEuler(E), ONE);
        // Head: nods with the steps, dips to the ground when pecking
        const nod = walk ? Math.sin(time * 14 + i) * 0.18 : !b.fly && b.peck > 0.45 && b.t < b.dur * 0.8 ? 0.75 + 0.55 * Math.sin(time * 9 + i * 3) : 0; E.set(name === 'head' ? nod : 0, 0, wing ? (name === 'wing_L' ? 1 : -1) * flap * 0.95 : 0);
        L.compose(at, Q.setFromEuler(E), (wing && !b.fly) || (name === 'folded' && b.fly) ? NONE : ONE); mesh.setMatrixAt(i, M.multiply(L));
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
