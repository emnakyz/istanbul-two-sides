import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import type { CharacterView } from '../../src/characters/characterView';
import { Blink, lidWeight, speech } from '../../src/characters/face';
import { Legs, kneeAngle, reach } from '../../src/characters/legs';
import { Player } from '../../src/characters/player';
import { Physics } from '../../src/physics/physics';
import { RoadNetwork } from '../../src/world/roads';

/** Joints of the player model in their rest pose, without skin. */
function skeleton(): { root: THREE.Object3D; model: THREE.Object3D } {
  const b = readFileSync('public/models/characters/hero.glb'), j = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12))) as { nodes: { name: string; children?: number[]; translation?: number[]; rotation?: number[] }[]; scenes: { nodes: number[] }[] }, root = new THREE.Group(), model = new THREE.Group(); root.add(model);
  const add = (i: number, up: THREE.Object3D): void => { const n = j.nodes[i]!, o = new THREE.Object3D(); o.name = n.name.replace(/\s/g, '_'); if (n.translation) o.position.fromArray(n.translation); if (n.rotation) o.quaternion.fromArray(n.rotation); up.add(o); n.children?.forEach((c) => add(c, o)); };
  j.scenes[0]!.nodes.forEach((n) => add(n, model)); return { root, model };
}
const at = (r: THREE.Object3D, n: string): THREE.Vector3 => { r.updateMatrixWorld(true); return r.getObjectByName(n)!.getWorldPosition(new THREE.Vector3()); };

describe('leg IK', () => {
  it('bends the knee by the law of cosines', () => {
    expect(kneeAngle(0.4, 0.4, 0.8)).toBeCloseTo(Math.PI); expect(kneeAngle(0.4, 0.4, Math.SQRT2 * 0.4)).toBeCloseTo(Math.PI / 2); expect(kneeAngle(0.4, 0.4, 2)).toBeCloseTo(Math.PI);
  });
  it('puts the ankle on the target and stretches no farther than the leg', () => {
    const hip = new THREE.Vector3(0.09, 0.9, 0), knee = new THREE.Vector3(0.399, 0, 0), ankle = new THREE.Vector3(0.397, 0, 0);
    for (let i = 0; i < 40; i++) {
      const thigh = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1, 0.2, -Math.PI / 2 + 0.3)), calf = thigh.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -0.2 - i * 0.03)), to = new THREE.Vector3(0.09 + 0.1 * Math.sin(i), 0.1 + i * 0.012, 0.3 * Math.cos(i * 1.7));
      reach(hip, thigh, calf, knee, ankle, to); const k = knee.clone().applyQuaternion(thigh).add(hip), a = ankle.clone().applyQuaternion(calf).add(k), far = to.distanceTo(hip) > 0.7955;
      if (far) expect(a.clone().sub(hip).angleTo(to.clone().sub(hip))).toBeLessThan(0.002); else expect(a.distanceTo(to)).toBeLessThan(0.002);
    }
  });
  it('sets both feet on a slope, leaves the clip untouched and stands still', () => {
    for (const slope of [0, 0.127, -0.2]) {
      const { root, model } = skeleton(), legs = new Legs(root, model), rest = ['L', 'R'].map((s) => at(root, `Bip01_${s}_Calf`)), ground = (x: number): number => 5 + (x - 40) * slope; root.position.set(40, 5, -7); root.rotation.y = 0.4;
      for (let i = 0; i < 90; i++) { legs.restore(); legs.frame(1 / 60, 1, 0, ground); }
      for (const s of ['L', 'R']) { const f = at(root, `Bip01_${s}_Foot`); expect(Math.abs(f.y - 0.102 * Math.cos(Math.atan(slope)) - ground(f.x))).toBeLessThan(0.02); }
      const f0 = at(root, 'Bip01_L_Foot'); for (let i = 0; i < 60; i++) { legs.restore(); legs.frame(1 / 60, 1, 0, ground); } expect(at(root, 'Bip01_L_Foot').distanceTo(f0)).toBeLessThan(0.001);
      legs.restore(); root.position.set(0, 0, 0); root.rotation.y = 0; ['L', 'R'].forEach((s, i) => expect(at(root, `Bip01_${s}_Calf`).distanceTo(rest[i]!)).toBeLessThan(1e-6));
    }
  });
  it('keeps the feet in place while the body turns, then steps after it', () => {
    const { root, model } = skeleton(), legs = new Legs(root, model), go = (n: number): void => { for (let i = 0; i < n; i++) { legs.restore(); legs.frame(1 / 60, 1, 0, () => 0); } }; go(60); const f = at(root, 'Bip01_L_Foot'), own = root.worldToLocal(f.clone());
    root.rotation.y = 0.2; go(1); expect(at(root, 'Bip01_L_Foot').distanceTo(f)).toBeLessThan(0.02);
    root.rotation.y = 1.2; go(120); expect(root.worldToLocal(at(root, 'Bip01_L_Foot')).distanceTo(own)).toBeLessThan(0.06);
  });
});
/** Lets go at full speed and plays the clips the way the view does; `phase` is the place in the running cycle. */
async function stop(phase: number, slope: number): Promise<{ slip: number; knee: number; off: number; high: number }> {
  const b = readFileSync('public/models/characters/anim_m.glb'), clips = (await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '')).animations, { root, model } = skeleton(), mixer = new THREE.AnimationMixer(model);
  root.updateMatrixWorld(true); const S = ['L', 'R'], J = S.map((s) => ['Thigh', 'Calf', 'Foot'].map((n) => root.getObjectByName(`Bip01_${s}_${n}`)!)), rest = J.map(([, , f], i) => { const a = f!.getWorldPosition(new THREE.Vector3()), t = at(root, `Bip01_${S[i]}_Toe0`), q = f!.getWorldQuaternion(new THREE.Quaternion()).invert(); return [new THREE.Vector3(a.x, 0, a.z - 0.05), t.setY(0)].map((p) => p.sub(a).applyQuaternion(q)); });
  const [run, idle] = ['sprint', 'idle'].map((n) => { const a = mixer.clipAction(clips.find((c) => c.name === n)!); a.play(); a.setEffectiveTimeScale(0); return a; }) as [THREE.AnimationAction, THREE.AnimationAction], blend = (w: number): void => { run.setEffectiveWeight(w); idle.setEffectiveWeight(1 - w); mixer.update(0); };
  const legs = new Legs(root, model), ground = (_x: number, z: number): number => z * slope, dt = 1 / 60, len = run.getClip().duration; blend(0); legs.learn(); const stand = J.map(([, , f]) => root.worldToLocal(f!.getWorldPosition(new THREE.Vector3())));
  const soles = (): THREE.Vector3[][] => { root.updateMatrixWorld(true); return J.map(([, , f], i) => rest[i]!.map((p) => f!.localToWorld(p.clone()))); }, knees = (): number[] => J.map((l) => { const [h, k, f] = l.map((o) => o.getWorldPosition(new THREE.Vector3())) as [THREE.Vector3, THREE.Vector3, THREE.Vector3]; return h.sub(k).angleTo(f.sub(k)); });
  let v = 5.9, shown = v, w = 1, slip = 0, knee = 0; const glide = new THREE.Vector2(), step = (go: boolean): void => { if (!go) { v *= Math.exp(-12 * dt); w *= Math.exp(-dt * 10.7); } shown += (v - shown) * (1 - Math.exp(-14 * dt)); root.position.z += v * dt; root.position.y = ground(0, root.position.z); run.time = (run.time + (shown * dt) / 5.911) % len; legs.restore(); blend(w); legs.frame(dt, go ? 0 : 1, shown, ground, go ? null : glide.set(0, v * dt / (Math.exp(12 * dt) - 1))); };
  run.time = phase * len; for (let i = 0; i < 20; i++) step(true); let was = soles(), k0 = knees(), turn = [0, 0];
  for (let i = 0; i < 50; i++) {
    step(false); const now = soles(), k = knees(), t = k.map((a, n) => a - k0[n]!); if (i) knee = Math.max(knee, ...t.map((a, n) => Math.abs(a - turn[n]!))); turn = t; k0 = k;
    for (const n of [0, 1]) { const up = [0, 1].map((c) => Math.max(...[was, now].map((q) => q[n]![c]!.y - ground(0, q[n]![c]!.z)))), c = up[0]! < up[1]! ? 0 : 1; if (up[c]! < 0.035) slip += Math.hypot(now[n]![c]!.x - was[n]![c]!.x, now[n]![c]!.z - was[n]![c]!.z); } was = now;
  }
  return { slip, knee, off: Math.max(...J.map(([, , f], i) => { const p = root.worldToLocal(f!.getWorldPosition(new THREE.Vector3())); return Math.hypot(p.x - stand[i]!.x, p.z - stand[i]!.z); })), high: Math.max(...was.flat().map((p) => Math.abs(p.y - ground(0, p.z)))) };
}
describe('coming to a stand', () => {
  it('drags no foot over the ground and ends in the standing pose, from any point of the running cycle', async () => {
    for (const slope of [0, 0.12, -0.12]) for (let i = 0; i < 8; i++) { const r = await stop(i / 8, slope), at = `phase ${i}/8, slope ${slope}`; expect(r.slip, at).toBeLessThan(0.05); expect(r.off, at).toBeLessThan(0.08); expect(r.high, at).toBeLessThan(0.02); expect(r.knee, at).toBeLessThan(0.6); }
  });
  it('does not slide down a slope afterwards', async () => {
    const physics = await Physics.create(), S = 60, y = 60, view = { root: new THREE.Group(), speed: 0, current: null, setState: () => undefined, update: () => undefined }; physics.addMesh(new Float32Array([-S, y - S * 0.12, -S, S, y - S * 0.12, -S, S, y + S * 0.12, S, -S, y + S * 0.12, S]), new Uint32Array([0, 2, 1, 0, 3, 2])); physics.step();
    const p = new Player(physics, view as unknown as CharacterView, new RoadNetwork()), go = (n: number, z: number, yaw: number): void => { for (let i = 0; i < n; i++) { p.step({ x: 0, z, run: false, jump: false, walk: false }, yaw); physics.step(); } };
    for (const yaw of [0, Math.PI / 2, Math.PI]) { p.teleport(0, 0, yaw, y); go(100, 1, yaw); go(60, 0, yaw); const a = p.pos.clone(); go(180, 0, yaw); expect(a.distanceTo(new THREE.Vector3(0, y, 0))).toBeGreaterThan(2); expect(p.pos.distanceTo(a)).toBeLessThan(0.01); expect(p.grounded).toBe(true); }
  });
});
describe('faces', () => {
  it('blinks at irregular intervals and always opens the eyes again', () => {
    let s = 7; const rnd = (): number => ((s = (s * 16807) % 2147483647) / 2147483647), b = new Blink(rnd), at: number[] = []; let was = 0, shut = 0; const N = 60 * 300;
    for (let i = 0; i < N; i++) { const v = b.step(1 / 60); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); if (v > 0.5) shut++; if (v > 0 && was === 0) at.push(i / 60); was = v; }
    const gaps = at.slice(1).map((t, i) => t - at[i]!), mean = gaps.reduce((a, g) => a + g, 0) / gaps.length; expect(mean).toBeGreaterThan(2); expect(mean).toBeLessThan(6); expect(Math.max(...gaps) - Math.min(...gaps)).toBeGreaterThan(3); expect(shut / N).toBeLessThan(0.08);
  });
  it('moves the lid only beside the eye, most in its middle', () => {
    expect(lidWeight(0.002, 0.003)).toBeCloseTo(1, 1); expect(lidWeight(0.002, 0.014)).toBe(0); expect(lidWeight(0.002, -0.006)).toBe(0); expect(lidWeight(0.02, 0.002)).toBe(0); expect(lidWeight(0.012, 0.002)).toBeLessThan(0.8);
  });
  it('opens and closes the mouth several times a second, with breaks', () => {
    let up = 0, quiet = 0, was = 0; for (let i = 0; i < 6000; i++) { const v = speech(i / 100, 1); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); if (v > 0.3 && was <= 0.3) up++; if (v < 0.02) quiet++; was = v; } expect(up / 60).toBeGreaterThan(2); expect(up / 60).toBeLessThan(6); expect(quiet / 6000).toBeGreaterThan(0.1);
  });
});
