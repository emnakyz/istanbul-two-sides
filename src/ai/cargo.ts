/** Cargo ships on passage through the Bosphorus: one lane north, one south, slow, giving way to the ferries. */
import * as THREE from 'three';
import { asset } from '../assets/loader';
import { damp } from '../core/rng';

/** Middle of the fairway from the Sea of Marmara to the north; ships keep to the right of it. */
const FAIRWAY = [[-2150, 1500], [-2520, 600], [-2560, 0], [-2430, -520], [-2330, -900], [-2200, -1250], [-2045, -1640], [-1900, -2050], [-1800, -2500], [-1742, -2760], [-1690, -3060], [-1640, -3420]] as const, LANE = 62, CRUISE = 5.5;
export const lane = (north: boolean): THREE.CatmullRomCurve3 => { const p = FAIRWAY.map(([x, z], i) => { const a = FAIRWAY[Math.max(0, i - 1)]!, b = FAIRWAY[Math.min(FAIRWAY.length - 1, i + 1)]!, dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), k = north ? LANE : -LANE; return new THREE.Vector3(x - (dz / l) * k, 0, z + (dx / l) * k); }); return new THREE.CatmullRomCurve3(north ? p : p.reverse(), false, 'centripetal'); };

/** A ferry on its closed course: samples of x, z, heading at equal distances, and how far along it is. */
export interface Runner { s: number; path: { p: ArrayLike<number>; len: number } }
/** Places where a lane crosses the course of a ferry: distance along the lane, which ferry, distance along its course. */
export function crossings(c: THREE.CatmullRomCurve3, ferries: readonly Runner[]): { s: number; ferry: number; at: number }[] {
  const len = c.getLength(), n = Math.ceil(len / 5), pts = c.getSpacedPoints(n), out: { s: number; ferry: number; at: number }[] = [];
  for (const [ferry, { path }] of ferries.entries()) for (let i = 0, last = -99; i <= n; i++) { const s = (i / n) * len; if (s - last < 60) continue; for (let k = 0; k < path.p.length; k += 3) if ((path.p[k]! - pts[i]!.x) ** 2 + (path.p[k + 1]! - pts[i]!.z) ** 2 < 25) { out.push({ s, ferry, at: (k / path.p.length) * path.len }); last = s; break; } }
  return out;
}
/** Half the length of a ship with some room; way a ferry must still have to a crossing, and must have left it behind, before a ship goes across. */
const HALF = 75, AHEAD = 560, ASTERN = 70;
class Freighter {
  readonly cross: ReturnType<typeof crossings>;
  readonly root = new THREE.Group(); readonly curve: THREE.CatmullRomCurve3; readonly len: number; s: number; v = CRUISE; x = 0; z = 0; yaw = 0; private readonly t = new THREE.Vector3(); private readonly p = new THREE.Vector3();
  constructor(north: boolean, at: number, private readonly ferries: readonly Runner[]) { this.curve = lane(north); this.len = this.curve.getLength(); this.s = this.len * at; this.cross = crossings(this.curve, ferries); }
  private near(c: { ferry: number; at: number }): boolean { const f = this.ferries[c.ferry]!, l = f.path.len, d = (((c.at - f.s) % l) + l) % l; return d < AHEAD || l - d < ASTERN; }
  step(dt: number, seen: (x: number, z: number) => boolean): void {
    const wait = this.cross.some((c) => c.s - this.s > HALF && c.s - this.s < HALF + 45 && this.near(c));
    this.v = damp(this.v, wait ? 0 : CRUISE, wait ? 0.4 : 0.15, dt); this.s += this.v * dt; if (this.s > this.len && !seen(this.x, this.z)) this.s = 0;
    const u = Math.min(1, this.s / this.len), over = Math.max(0, this.s - this.len); this.curve.getPointAt(u, this.p); this.curve.getTangentAt(u, this.t); this.x = this.p.x + this.t.x * over; this.z = this.p.z + this.t.z * over; this.yaw = Math.atan2(this.t.x, this.t.z);
  }
}
/** Hull paint (linear; null keeps the model's navy blue) and tiers of containers in the nine bays from the bridge to the bow, so that no two ships look alike. */
const LOOKS = [{ hull: null, tiers: [3, 3, 3, 3, 3, 3, 3, 3, 3] }, { hull: [0.13, 0.014, 0.012], tiers: [3, 1, 2, 3, 0, 1, 3, 2, 1] }] as const;
/** Leaves out the containers above the given tier of their bay; what lies outside the bays stays. */
export function stow(g: THREE.BufferGeometry, tiers: readonly number[]): THREE.BufferGeometry {
  const p = g.getAttribute('position'), ix = g.index!, keep: number[] = [], BAY0 = -13.7, BAY = 6.27, DECK = 7.5, BOX = 2.6;
  for (let i = 0; i < ix.count; i += 3) { const t = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)], z = t.reduce((s, k) => s + p.getZ(k) / 3, 0), top = Math.max(...t.map((k) => p.getY(k))); if (z < BAY0 - 0.05 || Math.round((top - DECK) / BOX) <= tiers[Math.min(tiers.length - 1, Math.max(0, Math.floor((z - BAY0) / BAY)))]!) keep.push(...t); }
  const out = g.clone(); out.setIndex(keep); return out;
}
/** The hull is told from the rest of the painted parts by its vertex colour. */
function repaint(g: THREE.BufferGeometry, hull: readonly [number, number, number]): THREE.BufferGeometry { const out = g.clone(), c = out.getAttribute('color'); for (let i = 0; i < c.count; i++) if (c.getX(i) < 0.004 && c.getZ(i) > 0.01 && c.getZ(i) < 0.04) c.setXYZ(i, ...hull); return out; }
export class Cargo {
  readonly ships: readonly Freighter[];
  constructor(ferries: readonly Runner[]) { this.ships = [new Freighter(true, 0.55, ferries), new Freighter(false, 0.3, ferries)]; }
  async load(add: (o: THREE.Object3D) => void): Promise<void> { const m = (await asset.gltf('models/props/cargo_ship.glb')).scene; for (const [i, f] of this.ships.entries()) {
    const look = LOOKS[i % LOOKS.length]!; f.root.add(m.clone(true));
    f.root.traverse((o) => { o.castShadow = o.receiveShadow = true; const q = o as THREE.Mesh; if (!q.isMesh || !look.hull) return; const n = (q.material as THREE.Material).name; if (n === 'box') q.geometry = stow(q.geometry, look.tiers); else if (n === 'cargo_ship_paint') q.geometry = repaint(q.geometry, look.hull); else if (n === 'name') q.visible = false; }); add(f.root); } }
  frame(dt: number, time: number, cam: THREE.Vector3, seen: (x: number, z: number) => boolean): void {
    for (const [i, f] of this.ships.entries()) { f.step(dt, seen); f.root.visible = Math.hypot(f.x - cam.x, f.z - cam.z) < 3000; f.root.position.set(f.x, Math.sin(time * 0.35 + i) * 0.04, f.z); f.root.rotation.set(0, f.yaw, Math.sin(time * 0.4 + i * 2) * 0.004); }
  }
}
