import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BodyPose, posture } from '../../src/vehicles/bodyPose';
import { Boarding, onDoor, seated } from '../../src/vehicles/boarding';
import type { VehicleInfo } from '../../src/vehicles/library';
import { Occupancy } from '../../src/vehicles/occupancy';
import { plateOf, plateText } from '../../src/vehicles/plates';
import type { Vehicle } from '../../src/vehicles/vehicle';
import type { Player } from '../../src/characters/player';
import { Physics } from '../../src/physics/physics';
import type { BoxCollider } from '../../src/world/buildings';
import { heightAt } from '../../src/world/plan';
import { RoadNetwork } from '../../src/world/roads';

const DIR = process.env.VEH_DIR ?? 'public/models/vehicles/', LOG = !!process.env.VEH_LOG, ONLY = process.env.VEH_ID?.split(',');
interface Gltf { nodes: { name: string; mesh?: number; children?: number[]; translation?: number[]; rotation?: number[] }[]; meshes: { primitives: { attributes: Record<string, number>; indices: number; material: number }[] }[]; materials: { name: string }[]; accessors: { bufferView: number; byteOffset?: number; componentType: number; count: number }[]; bufferViews: { byteOffset?: number; byteStride?: number }[]; scenes: { nodes: number[] }[] }
const glb = (path: string): { j: Gltf; bin: DataView } => { const b = readFileSync(path), n = b.readUInt32LE(12); return { j: JSON.parse(b.toString('utf8', 20, 20 + n)) as Gltf, bin: new DataView(b.buffer, b.byteOffset + 28 + n) }; };
function skeleton(id: string): { root: THREE.Object3D; body: BodyPose } {
  const { j } = glb(`public/models/characters/${id}.glb`), root = new THREE.Group(), model = new THREE.Group(); root.add(model);
  const add = (i: number, up: THREE.Object3D): void => { const n = j.nodes[i]!, o = new THREE.Object3D(); o.name = n.name.replace(/\s/g, '_'); if (n.translation) o.position.fromArray(n.translation); if (n.rotation) o.quaternion.fromArray(n.rotation); up.add(o); n.children?.forEach((c) => add(c, o)); };
  j.scenes[0]!.nodes.forEach((n) => add(n, model)); return { root, body: new BodyPose(root, model) };
}
interface Tri { t: THREE.Triangle; m: string }
/** Triangles around the driver's seat and door, as [body, ...doors]; wheels and steering wheel left out. */
function shell(id: string, info: VehicleInfo): Tri[][] {
  const { j, bin } = glb(`${DIR}${id}.glb`), out: Tri[][] = [[], ...info.doors.map(() => [])], names = info.doors.map((d) => d.node);
  // The seat gives way to the body; most models have no material of their own for it. Only whole loose pieces that lie in the seat's space count
  // (cushion, back, headrest: 76 % of their area or more), so pillars, bulkhead, floor, partition and steering column stay solid.
  const [sx, sy, sz] = info.seat, half = sy > 0.95 ? 0.35 : 0.31, inSeat = (v: THREE.Vector3): boolean => Math.abs(v.x - sx) < half && v.y < sy + 0.86 && v.y > info.floor + 0.03 && v.z < sz + 0.5 && v.z > sz - 0.75;
  for (const n of j.nodes) {
    if (n.mesh === undefined || /^(wheel_|steering)/.test(n.name)) continue; const o = new THREE.Vector3(...((n.translation ?? [0, 0, 0]) as [number, number, number])), set = out[names.indexOf(n.name) + 1]!;
    for (const p of j.meshes[n.mesh]!.primitives) {
      const a = j.accessors[p.attributes.POSITION!]!, v = j.bufferViews[a.bufferView]!, at = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), st = v.byteStride ?? 12, k = j.accessors[p.indices]!, kv = j.bufferViews[k.bufferView]!, ko = (kv.byteOffset ?? 0) + (k.byteOffset ?? 0), P = (i: number): THREE.Vector3 => { const q = k.componentType === 5125 ? bin.getUint32(ko + i * 4, true) : bin.getUint16(ko + i * 2, true); return new THREE.Vector3(bin.getFloat32(at + q * st, true), bin.getFloat32(at + q * st + 4, true), bin.getFloat32(at + q * st + 8, true)).add(o); };
      const tris: THREE.Triangle[] = [], up = new Map<string, string>(), id3 = (v: THREE.Vector3): string => `${Math.round(v.x * 2000)},${Math.round(v.y * 2000)},${Math.round(v.z * 2000)}`, top = (q: string): string => { let r = q; while (up.has(r)) r = up.get(r)!; if (r !== q) up.set(q, r); return r; };
      for (let i = 0; i < k.count; i += 3) { const t = new THREE.Triangle(P(i), P(i + 1), P(i + 2)), [q, ...r] = [t.a, t.b, t.c].map((v) => top(id3(v))) as [string, string, string]; tris.push(t); for (const e of r) { const f = top(e), g = top(q); if (f !== g) up.set(f, g); } }
      const piece = new Map<string, { all: number; in: number; box: THREE.Box3 }>(), M = new THREE.Vector3();
      for (const t of tris) { const g = top(id3(t.a)), q = piece.get(g) ?? { all: 0, in: 0, box: new THREE.Box3() }, w = t.getArea(); piece.set(g, q); q.all += w; if (inSeat(t.getMidpoint(M))) q.in += w; for (const v of [t.a, t.b, t.c]) q.box.expandByPoint(v); }
      const soft = (t: THREE.Triangle): boolean => { const q = piece.get(top(id3(t.a)))!; return q.in > q.all * 0.7 && q.box.max.x - q.box.min.x < 0.7 && q.box.min.z < sz + 0.25; };
      for (const t of tris) { const z = [t.a.z, t.b.z, t.c.z]; if (Math.max(...z) > sz - 1.1 && Math.min(...z) < sz + 1.5) set.push({ t, m: set === out[0] && soft(t) ? 'seats' : j.materials[p.material]!.name }); }
    }
  }
  if (process.env.VEH_TAG) console.log('TAG', id, JSON.stringify(out[0]!.filter((q) => q.m === 'seats').map((q) => [q.t.a, q.t.b, q.t.c].map((v) => v.toArray().map((x) => +x.toFixed(3))))));
  return out;
}
const CELL = 0.1, key = (x: number, y: number, z: number): number => (Math.floor(x / CELL) + 64) * 65536 + (Math.floor(y / CELL) + 64) * 256 + Math.floor(z / CELL) + 64;
function grid(l: Tri[]): Map<number, Tri[]> {
  const g = new Map<number, Tri[]>(), b = new THREE.Box3(), c = new THREE.Box3(), f = (v: number): number => Math.floor(v / CELL);
  for (const q of l) { b.setFromPoints([q.t.a, q.t.b, q.t.c]); for (let x = f(b.min.x); x <= f(b.max.x); x++) for (let y = f(b.min.y); y <= f(b.max.y); y++) for (let z = f(b.min.z); z <= f(b.max.z); z++) { c.min.set(x, y, z).multiplyScalar(CELL); c.max.copy(c.min).addScalar(CELL); if (!c.intersectsTriangle(q.t)) continue; const k = key(c.min.x + 0.01, c.min.y + 0.01, c.min.z + 0.01), a = g.get(k); if (a) a.push(q); else g.set(k, [q]); } }
  return g;
}
const C = new THREE.Vector3();
function near(g: Map<number, Tri[]>, p: THREE.Vector3, skip: string[]): { d: number; m: string } {
  let d = 0.2, m = ''; for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) for (let z = -2; z <= 2; z++) for (const q of g.get(key(p.x + x * CELL, p.y + y * CELL, p.z + z * CELL)) ?? []) { if (skip.includes(q.m)) continue; const e = q.t.closestPointToPoint(p, C).distanceTo(p); if (e < d) { d = e; m = q.m; } } return { d, m };
}
/** Body as capsules: [name, points, radius, materials it may touch]. */
function flesh(b: BodyPose, head: THREE.Quaternion): [string, THREE.Vector3[], number, string[]][] {
  const J = (n: Parameters<BodyPose['joint']>[0]): THREE.Vector3 => b.joint(n).clone(), seg = (a: THREE.Vector3, c: THREE.Vector3): THREE.Vector3[] => Array.from({ length: 7 }, (_, i) => a.clone().lerp(c, i / 6)), up = (y: number, z: number): THREE.Vector3 => J('Head').add(new THREE.Vector3(0, y, z).applyQuaternion(head)), S = ['seats'];
  const o: [string, THREE.Vector3[], number, string[]][] = [['head', [up(0.105, 0.015), up(0.06, 0.03)], 0.1, []], ['chest', seg(J('Spine1'), J('Neck')), 0.1, S], ['hip', [J('Pelvis')], 0.1, S], ['shoulders', seg(J('L_UpperArm'), J('R_UpperArm')), 0.05, S]];
  for (const s of ['L', 'R'] as const) o.push([`${s} upper arm`, seg(J(`${s}_UpperArm`), J(`${s}_Forearm`)), 0.04, S], [`${s} forearm`, seg(J(`${s}_Forearm`), J(`${s}_Hand`)).slice(0, 5), 0.035, S], [`${s} thigh`, seg(J(`${s}_Thigh`), J(`${s}_Calf`)), 0.065, S], [`${s} calf`, seg(J(`${s}_Calf`), J(`${s}_Foot`)), 0.045, S], [`${s} foot`, [J(`${s}_Foot`)], 0.05, S]);
  return o;
}

const all = JSON.parse(readFileSync(`${DIR}${process.env.VEH_DIR ? ONLY![0] : 'vehicles'}.json`, 'utf8')) as Record<string, VehicleInfo> & VehicleInfo;
const cars: [string, VehicleInfo][] = process.env.VEH_DIR ? ONLY!.map((i) => [i, JSON.parse(readFileSync(`${DIR}${i}.json`, 'utf8')) as VehicleInfo]) : Object.entries(all as Record<string, VehicleInfo>).filter(([i]) => !ONLY || ONLY.includes(i));
describe.each(cars)('%s', (id, info) => {
  const { body } = skeleton('hero'), P = new THREE.Vector3();
  it('has a driver door and a seat below the roof', () => {
    const d = info.doors[0]!, bus = info.doors.length > 1; expect(bus ? -d.hinge[0] : d.hinge[0]).toBeGreaterThan(info.width * 0.3); expect(d.hinge[2]).toBeGreaterThan(d.rear);
    onDoor(d, 1, d.handle, P); if (bus) expect(P.x).toBeGreaterThan(d.handle[0] + 0.3); else expect(P.x).toBeGreaterThan(d.handle[0] + 0.3); // a car door swings out, the bus folds its leaves in
    const s = seated(info, 0, 1, posture()); body.solve(s); const crown = body.joint('Head').y + 0.209;
    if (LOG) console.log(id, 'crown', crown.toFixed(3), 'roof', info.roof, 'gap', (info.roof - crown).toFixed(3));
    expect(info.roof - crown).toBeGreaterThan(0.03); for (const k of ['L_Hand', 'R_Hand'] as const) expect(body.joint(k).distanceTo(s.hand[k === 'L_Hand' ? 0 : 1].p)).toBeLessThan(0.02);
    for (const st of [-0.5, 0.5]) { seated(info, st, 1, s); body.solve(s); for (const k of ['L_Hand', 'R_Hand'] as const) expect(body.joint(k).distanceTo(s.hand[k === 'L_Hand' ? 0 : 1].p)).toBeLessThan(0.05); }
  });
  it('lets the driver in without passing through the car', () => {
    const b = new Boarding(info), [g, ...leaves] = shell(id, info).map(grid) as [Map<number, Tri[]>, ...Map<number, Tri[]>[]], worst = new Map<string, [number, number, string, string]>();
    for (let t = 0; t <= b.time + 0.001; t += 0.05) {
      const s = b.at(t), k = b.door(t); body.solve(s);
      for (const [n, pts, r, skip] of flesh(body, s.head)) for (const p of pts) {
        let w = near(g, p, skip); info.doors.forEach((d, n) => { P.copy(p).sub(new THREE.Vector3(...d.hinge)).applyAxisAngle(new THREE.Vector3(0, 1, 0), (-d.open * Math.PI * k) / 180).add(new THREE.Vector3(...d.hinge)); const c = near(leaves[n]!, P, skip); if (c.d < w.d) w = { ...c, m: 'door ' + c.m }; }); const gap = w.d - r;
        if (gap < (worst.get(n)?.[0] ?? 9)) worst.set(n, [gap, t, w.m, p.toArray().map((v) => v.toFixed(2)).join(' ')]);
      }
      if (process.env.VEH_LOG === '2') console.log(t.toFixed(2), k.toFixed(2), ...flesh(body, s.head).slice(0, 3).map(([n, q, r]) => `${n} ${q[0]!.toArray().map((v) => v.toFixed(2)).join(' ')} gap ${Math.min(...q.map((v) => near(g, v, ['seats']).d - r)).toFixed(3)} |`));
      if (LOG) for (const i of [0, 1] as const) { const miss = body.joint(i ? 'R_Hand' : 'L_Hand').distanceTo(s.hand[i].p), f = body.joint(i ? 'R_Foot' : 'L_Foot').distanceTo(s.foot[i].p); if (s.reach[i] === 1 && miss > 0.03) console.log(id, t.toFixed(2), 'hand', i, 'short by', miss.toFixed(2)); if (f > 0.02) console.log(id, t.toFixed(2), 'foot', i, 'short by', f.toFixed(2)); }
    }
    if (LOG) console.log(id + '\n' + [...worst].map(([n, w]) => `${n.padEnd(12)} ${w[0].toFixed(3)} at ${w[1].toFixed(2)} ${w[2]} (${w[3]})`).join('\n'));
    for (const [n, w] of worst) if (/head|chest|hip/.test(n)) expect(w[0], `${n} at ${w[1].toFixed(2)} s, ${w[2]}`).toBeGreaterThan(0);
  });
});

describe('getting out beside something', () => {
  /** Asks the driver of a car that stands along +Z to get out; `gap`: free width between its left side and a box, `z0`..`z1`: the box along the car. */
  async function out(gap: number, z0: number, z1: number, high: number): Promise<{ phase: string; said: string }> {
    const info = cars[0]![1], physics = await Physics.create(), y = heightAt(0, 0), box = { hx: 0.35, hy: high / 2, hz: (z1 - z0) / 2 }; physics.addMesh(new Float32Array([-20, y, -20, 20, y, -20, 20, y, 20, -20, y, 20]), new Uint32Array([0, 2, 1, 0, 3, 2])); physics.addBox({ x: info.width / 2 + gap + box.hx, y: y + high / 2, z: (z0 + z1) / 2, ...box, yaw: 0, tag: 'prop' } as BoxCollider); physics.step();
    const rPos = new THREE.Vector3(0, y, 0), rQuat = new THREE.Quaternion(), v = { info, rPos, rQuat, pos: rPos, yaw: 0, speed: 0, body: undefined, rig: { doors: [] }, toWorld: (p: [number, number, number], o: THREE.Vector3) => o.set(...p).applyQuaternion(rQuat).add(rPos) }, player = { setCollision: () => undefined, view: { setState: () => undefined, pose: { blend: () => undefined } } };
    const o = new Occupancy(player as unknown as Player, physics, new RoadNetwork()); let said = ''; o.message = (m) => { said = m; }; o.instant(v as unknown as Vehicle); o.requestExit(); return { phase: o.phase, said };
  }
  const rear = cars[0]![1].doors[0]!.rear;
  it('is refused beside a wall', async () => { for (const gap of [0.1, 0.3, 0.45]) expect(await out(gap, -8, 8, 6), `${gap} m`).toEqual({ phase: 'driving', said: expect.stringContaining('Kapı') as string }); expect((await out(1.2, -8, 8, 6)).phase).toBe('exiting'); });
  it('works beside a flower box as soon as a person fits in between', async () => { expect((await out(0.55, rear - 1.6, rear - 0.05, 0.9)).phase).toBe('exiting'); expect((await out(0.3, rear - 1.6, rear - 0.05, 0.9)).phase).toBe('driving'); });
});

describe('number plates', () => {
  it('are all different and look Turkish', () => { const all = Array.from({ length: 64 }, (_, i) => plateText(i)); expect(new Set(all).size).toBe(64); for (const p of all) expect(p).toMatch(/^34 [A-Z]{1,3} \d{2,4}$/); });
  it('stay with a car and fit its kind', () => {
    const c = new THREE.Color(0xffffff), i = plateOf('sedan', c, 0.37); expect(plateOf('sedan', c)).toBe(i); expect(plateOf('sedan', c, 0.9)).toBe(i);
    expect(plateOf('hatchback', new THREE.Color(0x9c2f2a))).toBe(plateOf('hatchback', new THREE.Color(0x9c2f2a)));
    for (const s of [0, 0.3, 0.999]) { expect(plateText(plateOf('police', new THREE.Color(), s))).toMatch(/^34 A /); expect(plateText(plateOf('taxi', new THREE.Color(), s))).toMatch(/^34 T/); }
  });
});
