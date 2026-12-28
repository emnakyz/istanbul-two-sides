import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CatPose } from '../../src/ai/catModel';
import { Colony, MAX_CATS, REACH, catHomes, type Cat, type CatWorld, type Walker } from '../../src/ai/cats';
import { RoadNetwork } from '../../src/world/roads';

/** Flat ground with a wall at x = 3. */
const world: CatWorld = { height: () => 0, free: (x) => x < 3 };
const homes = Array.from({ length: 30 }, (_, i) => ({ x: 0, z: i * 3, dir: 0 }));
const unseen = (): boolean => false;
const run = (c: Colony, seconds: number, player: Walker | null, check?: () => void): void => { for (let i = 0; i < seconds * 60; i++) { c.step(1 / 60, 0, 0, player, [], unseen); check?.(); } };
const one = (): Colony => { const c = new Colony([{ x: 0, z: 0, dir: 0 }], world); run(c, 0.1, null); c.cats[0]!.friendly = true; return c; };

describe('cats', () => {
  it('keeps at most ten, all near', () => {
    const c = new Colony(homes, world); run(c, 2, null);
    expect(c.cats.length).toBe(MAX_CATS);
    for (const q of c.cats) expect(Math.hypot(q.x, q.z)).toBeLessThan(REACH);
    c.step(1 / 60, 500, 500, null, [], unseen); expect(c.cats.length).toBe(0);
  });
  it('strolls without going through a wall', () => {
    const c = new Colony([{ x: 2.5, z: 0, dir: Math.PI / 2 }], world); let walked = 0;
    run(c, 200, null, () => { for (const q of c.cats) { expect(q.x).toBeLessThan(3); if (q.v > 0.3) walked++; } });
    expect(walked).toBeGreaterThan(0);
  });
  it('trots away from a runner', () => {
    const c = one(), q = c.cats[0]!, p = { x: q.x - 2, z: q.z, speed: 4 };
    run(c, 2, p); expect(Math.hypot(q.x - p.x, q.z - p.z)).toBeGreaterThan(3); expect(q.x).toBeLessThan(3);
  });
  it('comes to somebody who stands quietly, and never into the legs', () => {
    const c = one(), q = c.cats[0]!, p = { x: q.x - 4, z: q.z, speed: 0 };
    let nearest = Infinity; run(c, 12, p, () => { nearest = Math.min(nearest, Math.hypot(q.x - p.x, q.z - p.z)); });
    expect(nearest).toBeLessThan(0.75); expect(nearest).toBeGreaterThan(0.33);
  });
  it('has homes in the lanes', () => { expect(catHomes(new RoadNetwork(), []).length).toBeGreaterThan(20); });
});

/** The model as shipped: its description is the first part of the file. */
const file = readFileSync('public/models/props/street_cat.glb');
const gltf = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12))) as { nodes: { name: string; translation?: [number, number, number]; children?: number[]; mesh?: number }[]; meshes: { name: string; primitives: { indices: number }[] }[]; accessors: { count: number }[] };
const joints = new Map<string, THREE.Vector3>();
const read = (i: number, up: THREE.Vector3): void => { const n = gltf.nodes[i]!, p = new THREE.Vector3(...(n.translation ?? [0, 0, 0])).add(up); if (n.mesh === undefined) joints.set(n.name, p); for (const c of n.children ?? []) read(c, p); };
read(gltf.nodes.findIndex((n) => n.name === 'pelvis'), new THREE.Vector3());

describe('body of a cat', () => {
  const HZ = 60, TOES = ['fing_L', 'fing_R', 'toe_L', 'toe_R'], slope = (_x: number, z: number): number => z * 0.12;
  const cat = (o: Partial<Cat>): Cat => ({ home: 1, coat: 0, size: 1, friendly: true, state: 'sit', x: 0, y: 0, z: 0, yaw: 0.4, v: 0, phase: 0, t: 0, dur: 99, gx: 0, gz: 0, sit: 0, headYaw: 0, headPitch: 0, lean: 0, cooldown: 0, orbit: 0, ...o });
  /** Moves the cat as cats.ts does and hands every frame to `check`. */
  const live = (p: CatPose, c: Cat, seconds: number, turn: number, ground: (x: number, z: number) => number, check?: (world: (n: string) => THREE.Vector3) => void): void => {
    for (let i = 0; i < seconds * HZ; i++) {
      c.t += 1 / HZ; c.yaw += turn / HZ; c.x += (Math.sin(c.yaw) * c.v) / HZ; c.z += (Math.cos(c.yaw) * c.v) / HZ; c.y = ground(c.x, c.z); c.phase = (c.phase + c.v / HZ / (c.v > 1.2 ? 0.55 : 0.34)) % 1;
      p.update(c, 1 / HZ, c.t, ground); check?.((n) => p.joints.get(n)!.p.clone().applyMatrix4(p.root));
    }
  };
  it('stays within the budget of triangles and bytes', () => {
    const tris = (n: string): number => gltf.accessors[gltf.meshes.find((m) => m.name === n)!.primitives[0]!.indices]!.count / 3;
    expect(tris('cat')).toBeLessThan(3600); expect(tris('cat_lod1')).toBeLessThan(850); expect(file.length).toBeLessThan(900 * 1024);
  });
  for (const [name, v, turn] of [['walk', 0.55, 0], ['walk in a curve', 0.55, 1.2], ['trot', 2.3, 0], ['very slow walk', 0.2, 0.5]] as const) it(`keeps a paw where it was put down: ${name}`, () => {
    const p = new CatPose(joints), c = cat({ state: 'walk', v }), last = p.paws.map(() => new THREE.Vector3(NaN)), steps = [0, 0, 0, 0]; let reach = 0, height = 0;
    live(p, c, 5, turn, slope, (world) => p.paws.forEach((q, i) => {
      if (q.k >= 0) { last[i]!.setX(NaN); return; }
      if (Number.isNaN(last[i]!.x)) { steps[i]!++; last[i]!.set(q.x, q.y, q.z); }
      expect(Math.hypot(q.x - last[i]!.x, q.z - last[i]!.z)).toBe(0); expect(q.y).toBeCloseTo(slope(q.x, q.z), 6);
      reach = Math.max(reach, Math.hypot(world(TOES[i]!).x - q.x, world(TOES[i]!).z - q.z)); // the leg really ends there
      height = Math.max(height, Math.abs(world(TOES[i]!).y - q.y - joints.get(TOES[i]!)!.y));
    }));
    expect(Math.min(...steps)).toBeGreaterThan(v < 0.3 ? 1 : 5); expect(reach).toBeLessThan(0.02); expect(height).toBeLessThan(0.02);
  });
  it('sits on its hips, with the front feet before the hind feet, and nothing is below the ground', () => {
    const p = new CatPose(joints), c = cat({}); live(p, c, 0.5, 0, () => 0); c.sit = 1; live(p, c, 2, 0, () => 0);
    const y = (n: string): number => p.joints.get(n)!.p.y; expect(y('thigh_L')).toBeLessThan(0.08); expect(y('head')).toBeGreaterThan(0.27); expect(y('meta_L')).toBeLessThan(0.03);
    for (const [n, j] of p.joints) { expect(Number.isFinite(j.p.x + j.p.y + j.p.z + j.q.w), n).toBe(true); expect(j.p.y, n).toBeGreaterThan(0.005); }
    for (const n of TOES) expect(y(n), n).toBeCloseTo(joints.get(n)!.y, 2); // the paws stand on the ground
    expect(p.paws.every((q) => q.k < 0)).toBe(true); expect(p.joints.get('fing_L')!.p.z).toBeGreaterThan(p.joints.get('toe_L')!.p.z);
  });
  it('goes from every state into every other without a jump', () => {
    const colony = new Colony([{ x: 0, z: 0, dir: 0 }], world); run(colony, 0.1, null); const c = colony.cats[0]!, p = new CatPose(joints), last = new Map<string, THREE.Vector3>(); let worst = 0, where = '';
    c.friendly = true; const limit = 0.055 /* a metre is 18 frames: the tip of a tail that whips round */, player = { x: 1.6, z: 3, speed: 0 }, seen = new Set<string>();
    for (let i = 0; i < 120 * HZ; i++) {
      player.speed = i % (31 * HZ) > 29 * HZ ? 4 : 0; colony.step(1 / HZ, 0, 0, i % (40 * HZ) < 20 * HZ ? null : player, [], unseen); p.update(c, 1 / HZ, i / HZ, () => 0); seen.add(c.state);
      for (const [n, j] of p.joints) { const q = j.p.clone().applyMatrix4(p.root), l = last.get(n); if (l) { const d = q.distanceTo(l) - (c.v * 3) / HZ; /* a paw in the air is about three times as fast as the cat */ if (d > worst) { worst = d; where = `${n} ${c.state} ${(i / HZ).toFixed(1)}s`; } } last.set(n, q); }
    }
    expect(seen.size, [...seen].join()).toBeGreaterThan(4); expect(worst, where).toBeLessThan(limit);
  });
});
