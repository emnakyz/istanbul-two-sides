/** Street cats, state only (drawn by catModel.ts): they sit, wash, look round, stroll along walls and benches, trot away from cars and runners, and come to somebody who walks up slowly. */
import { Rng, clamp, damp, dampAngle, wrapAngle } from '../core/rng';
import { along, offsetPose, type RoadNetwork } from '../world/roads';

export interface CatHome { x: number; z: number; /** Way the wall or bench runs: the cat strolls along it. */ dir: number }
export type CatState = 'sit' | 'wash' | 'look' | 'walk' | 'approach' | 'rub' | 'flee';
export interface Cat {
  home: number; coat: number; size: number; friendly: boolean; state: CatState; x: number; y: number; z: number; yaw: number;
  /** Present speed, m/s, and the gait cycle 0…1. */ v: number; phase: number;
  /** Seconds in this state, and how long it lasts. */ t: number; dur: number; gx: number; gz: number;
  /** 0 standing … 1 sitting. */ sit: number; headYaw: number; headPitch: number; /** Leaning against a leg. */ lean: number;
  cooldown: number; orbit: number;
}
export interface CatWorld { height(x: number, z: number, y?: number): number; /** A cat may stand here: no wall, furniture or carriageway. */ free(x: number, y: number, z: number): boolean }
export interface Walker { x: number; z: number; speed: number }
export interface Scare { x: number; z: number; /** Distance that frightens. */ r: number }

export const MAX_CATS = 10, COATS = 5, REACH = 60;
const APPEAR = 55, WALK = 0.55, TROT = 2.3, SLOW = 1.7, RUN = 2.6, SEATED: readonly CatState[] = ['sit', 'wash', 'look'];

/** A straight way without walls or cars, sampled every 25 cm. */
export function clearWay(w: CatWorld, x0: number, y: number, z0: number, x1: number, z1: number): boolean {
  const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.25);
  for (let i = 1; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * i) / n; if (!w.free(x, w.height(x, z, y), z)) return false; }
  return true;
}

export class Colony {
  readonly cats: Cat[] = []; private look = 0; private lastX = Infinity; private lastZ = Infinity; private readonly rng = new Rng(929);
  constructor(readonly homes: readonly CatHome[], private readonly world: CatWorld) {}

  private make(home: number, x: number, y: number, z: number): Cat {
    const r = new Rng(3001 + home * 7);
    return { home, coat: (home * 3 + r.int(0, 1)) % COATS, size: r.range(0.92, 1.08), friendly: r.chance(0.7), state: 'sit', x, y, z, yaw: r.next() * 6.28, v: 0, phase: r.next(), t: 0, dur: r.range(1, 7), gx: x, gz: z, sit: 1, headYaw: 0, headPitch: 0, lean: 0, cooldown: 0, orbit: 0 };
  }

  /** Cats of the homes around a point: far ones go, near ones come, out of sight or far off (after a jump anywhere). */
  private gather(fx: number, fz: number, seen: (x: number, z: number) => boolean): void {
    const fresh = Math.hypot(fx - this.lastX, fz - this.lastZ) > 25; this.lastX = fx; this.lastZ = fz;
    for (let i = this.cats.length - 1; i >= 0; i--) if (Math.hypot(this.cats[i]!.x - fx, this.cats[i]!.z - fz) > REACH) this.cats.splice(i, 1);
    if (this.cats.length >= MAX_CATS) return;
    const near: { i: number; d: number }[] = [];
    for (const [i, h] of this.homes.entries()) { const d = Math.hypot(h.x - fx, h.z - fz); if (d < APPEAR) near.push({ i, d }); }
    near.sort((a, b) => a.d - b.d);
    for (const { i, d } of near) {
      if (this.cats.length >= MAX_CATS) break;
      const h = this.homes[i]!; if (this.cats.some((c) => c.home === i || Math.hypot(c.x - h.x, c.z - h.z) < 2) || (!fresh && d < 30 && seen(h.x, h.z))) continue;
      for (const k of [0, 0.8, -0.8, 1.6, -1.6]) { const x = h.x + Math.sin(h.dir) * k, z = h.z + Math.cos(h.dir) * k, y = this.world.height(x, z); if (this.world.free(x, y, z)) { this.cats.push(this.make(i, x, y, z)); break; } }
    }
  }

  private go(c: Cat, state: CatState, dur: number): void { c.state = state; c.t = 0; c.dur = dur; if (SEATED.includes(state)) { c.gx = c.x; c.gz = c.z; } }
  /** Somewhere along the wall or bench near home, on a straight clear way. */
  private stroll(c: Cat): boolean {
    const h = this.homes[c.home]!, r = this.rng;
    for (let k = 0; k < 4; k++) {
      const a = r.range(-7, 7), b = r.range(-0.3, 0.3), x = h.x + Math.sin(h.dir) * a + Math.cos(h.dir) * b, z = h.z + Math.cos(h.dir) * a - Math.sin(h.dir) * b;
      if (Math.hypot(x - c.x, z - c.z) < 1.2 || !clearWay(this.world, c.x, c.y, c.z, x, z)) continue;
      this.go(c, 'walk', 30); c.gx = x; c.gz = z; return true;
    }
    return false;
  }
  private flee(c: Cat, from: Scare): void {
    const away = Math.atan2(c.x - from.x, c.z - from.z);
    for (const d of [6, 3, 1.2]) for (const da of [0, 0.7, -0.7, 1.35, -1.35, 2.1, -2.1]) {
      const x = c.x + Math.sin(away + da) * d, z = c.z + Math.cos(away + da) * d;
      if (Math.hypot(x - from.x, z - from.z) <= Math.hypot(c.x - from.x, c.z - from.z) || !clearWay(this.world, c.x, c.y, c.z, x, z)) continue;
      this.go(c, 'flee', 4); c.gx = x; c.gz = z; c.cooldown = 8; return;
    }
  }

  private think(c: Cat, player: Walker | null, scares: readonly Scare[]): void {
    const r = this.rng, pd = player ? Math.hypot(player.x - c.x, player.z - c.z) : Infinity;
    const scare = scares.find((s) => (s.x - c.x) ** 2 + (s.z - c.z) ** 2 < s.r * s.r) ?? (player && player.speed > RUN && pd < 4 ? { x: player.x, z: player.z, r: 4 } : undefined);
    if (scare) { if (c.state !== 'flee') this.flee(c, scare); return; }
    const calm = !!player && player.speed < SLOW;
    if (c.state === 'approach' || c.state === 'rub') {
      if (!calm || pd > 7 || (c.state === 'approach' && c.t > c.dur)) { c.cooldown = 10; this.go(c, 'look', r.range(3, 6)); return; }
      const a = Math.atan2(c.x - player.x, c.z - player.z);
      if (c.state === 'approach') { c.gx = player.x + Math.sin(a) * 0.5; c.gz = player.z + Math.cos(a) * 0.5; if (pd < 0.62) { if (r.chance(0.65)) { this.go(c, 'rub', r.range(5, 10)); c.orbit = r.chance(0.5) ? 1 : -1; } else { c.cooldown = 30; this.go(c, 'sit', r.range(6, 12)); } } }
      else if (c.t > c.dur) { c.cooldown = 30; this.go(c, 'sit', r.range(6, 12)); }
      else { c.gx = player.x + Math.sin(a + c.orbit * 0.7) * 0.4; c.gz = player.z + Math.cos(a + c.orbit * 0.7) * 0.4; }
      return;
    }
    if (calm && c.friendly && c.cooldown <= 0 && c.state !== 'flee' && c.state !== 'wash' && pd < 6 && pd > 0.8 && clearWay(this.world, c.x, c.y, c.z, player.x + ((c.x - player.x) / pd) * 0.6, player.z + ((c.z - player.z) / pd) * 0.6)) { this.go(c, 'approach', 14); return; }
    const moving = c.state === 'walk' || c.state === 'flee', arrived = Math.hypot(c.gx - c.x, c.gz - c.z) < 0.06;
    if (moving ? !arrived && c.t < c.dur : c.t < c.dur) return;
    if (moving) { this.go(c, c.state === 'flee' ? 'look' : 'sit', r.range(3, 9)); return; }
    const q = r.next();
    if (q < 0.25) this.go(c, 'wash', r.range(4, 8));
    else if (q < 0.45) this.go(c, 'look', r.range(3, 6));
    else if (q >= 0.8 || !this.stroll(c)) this.go(c, 'sit', r.range(4, 10));
  }

  private move(c: Cat, dt: number, player: Walker | null): void {
    const dx = c.gx - c.x, dz = c.gz - c.z, d = Math.hypot(dx, dz), going = !SEATED.includes(c.state) && d > 0.05;
    // A sitting cat gets up before it sets off
    const want = going && c.sit < 0.35 ? (c.state === 'flee' ? TROT : c.state === 'rub' ? 0.25 : Math.min(c.state === 'approach' ? 0.75 : WALK, 0.15 + d)) : 0;
    // It turns round before it runs: no quicker than a body can, and slowly as long as it does not face the way
    const way = going ? Math.atan2(dx, dz) : c.yaw, facing = Math.max(0.1, Math.cos(wrapAngle(way - c.yaw))), most = (c.state === 'flee' ? 8 : 4) * dt;
    c.v = damp(c.v, want * facing, want * facing > c.v ? 5 : 9, dt);
    if (going) c.yaw += clamp(dampAngle(c.yaw, way, c.state === 'flee' ? 12 : 6, dt) - c.yaw, -most, most);
    else if (player && c.state !== 'wash' && Math.hypot(player.x - c.x, player.z - c.z) < 1.2) c.yaw = dampAngle(c.yaw, Math.atan2(player.x - c.x, player.z - c.z), 3, dt);
    const s = Math.min(d, c.v * dt);
    if (s > 1e-5) { const x = c.x + (dx / d) * s, z = c.z + (dz / d) * s, y = this.world.height(x, z, c.y); if (this.world.free(x, y, z)) { c.x = x; c.z = z; } else { c.v = 0; c.gx = c.x; c.gz = c.z; } }
    // Never inside the legs of the player
    if (player) { const px = c.x - player.x, pz = c.z - player.z, p = Math.hypot(px, pz); if (p < 0.34 && p > 0.001) { const x = player.x + (px / p) * 0.34, z = player.z + (pz / p) * 0.34; if (this.world.free(x, this.world.height(x, z, c.y), z)) { c.x = x; c.z = z; } } }
    c.y = damp(c.y, this.world.height(c.x, c.z, c.y), 16, dt);
    c.phase = (c.phase + (c.v * dt) / (c.v > 1.2 ? 0.55 : 0.34)) % 1;
    c.sit = damp(c.sit, going || c.state === 'rub' || c.state === 'approach' ? 0 : 1, c.state === 'flee' ? 9 : going ? 5 : 4, dt);
    let hy = 0, hp = 0;
    if (c.state === 'wash') { hy = 0.35; hp = 0.55 + 0.18 * Math.sin(c.t * 7); }
    else {
      const pd = player ? Math.hypot(player.x - c.x, player.z - c.z) : Infinity;
      if (player && pd < 9 && c.state !== 'flee') { const a = Math.atan2(player.x - c.x, player.z - c.z) - c.yaw; hy = Math.max(-1.7, Math.min(1.7, Math.atan2(Math.sin(a), Math.cos(a)))); hp = -Math.min(0.5, Math.atan2(1.1, pd)); }
      else if (c.state === 'look') hy = 1.3 * Math.sin(c.t * 1.3 + c.home);
      else if (c.state === 'sit') hy = 0.5 * Math.sin(Math.floor((c.t + c.home) / 2.7) * 2.4);
    }
    c.headYaw = damp(c.headYaw, hy, 6, dt); c.headPitch = damp(c.headPitch, hp, 6, dt);
    c.lean = damp(c.lean, c.state === 'rub' ? -c.orbit : 0, 4, dt);
  }

  step(dt: number, focusX: number, focusZ: number, player: Walker | null, scares: readonly Scare[], seen: (x: number, z: number) => boolean): void {
    this.look -= dt; if (this.look <= 0 || Math.hypot(focusX - this.lastX, focusZ - this.lastZ) > 25) { this.look = 1; this.gather(focusX, focusZ, seen); }
    for (const c of this.cats) { c.t += dt; c.cooldown -= dt; this.think(c, player, scares); this.move(c, dt, player); }
  }
}

/** Where cats live besides the benches and bins of dress.ts: along the walls of the old lanes, round the Galata tower, on the squares of Ortaköy and Kadıköy. */
export function catHomes(net: RoadNetwork, extra: readonly { x: number; z: number; yaw: number }[]): CatHome[] {
  const rng = new Rng(2718), homes: CatHome[] = extra.map((q) => ({ x: q.x, z: q.z, dir: q.yaw + Math.PI / 2 }));
  for (const e of net.edges) {
    const region = e.road.region; if (e.y || e.road.id === 'istiklal' || (region !== 'istiklal' && region !== 'galata' && region !== 'kadikoy' && region !== 'ortakoy') || e.road.lanes > 2) continue;
    for (let s = 9; s < e.len - 6; s += 26) {
      if (!rng.chance(0.55)) continue;
      const side = rng.chance(0.5) ? 1 : -1, p = along(e, s), q = offsetPose(p, side * (e.hw + e.road.walk - 0.55));
      homes.push({ x: q[0], z: q[1], dir: Math.atan2(p.tx, p.tz) });
    }
  }
  for (const [x, z, dir] of [[-2881, -797, 0.8], [-2861, -811, 2.3], [-2262, -1636, 0.9], [-2288, -1606, 0.9], [-2306, -1590, 0.9], [-2272, -1622, 2.4], [-1924, -436, 1.6], [-1916, -462, 0]] as const) homes.push({ x, z, dir });
  return homes;
}
