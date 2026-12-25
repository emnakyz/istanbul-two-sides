import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Blink, lidWeight, speech } from '../../src/characters/face';
import { Legs, kneeAngle, reach } from '../../src/characters/legs';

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
