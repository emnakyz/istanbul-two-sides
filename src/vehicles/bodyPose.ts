/** Whole-body pose from a few targets (hip, chest, head, wrists, ankles), solved after the clip mixer. The clips still supply the fingers. */
import * as THREE from 'three';

type V3 = THREE.Vector3; type Q4 = THREE.Quaternion;
export interface Limb { p: V3; q: Q4 }
/** Everything in the space of the character's root. Index 0 = left. `chest`, `hips`, `head` turn an upright body that looks along +Z. */
export interface Posture { hip: V3; hips: Q4; chest: Q4; head: Q4; hand: [Limb, Limb]; /** 0 = arm hangs beside the body, 1 = wrist at `hand`. */ reach: [number, number]; foot: [Limb, Limb] }
const limb = (): Limb => ({ p: new THREE.Vector3(), q: new THREE.Quaternion() });
export const posture = (): Posture => ({ hip: new THREE.Vector3(), hips: new THREE.Quaternion(), chest: new THREE.Quaternion(), head: new THREE.Quaternion(), hand: [limb(), limb()], reach: [0, 0], foot: [limb(), limb()] });

const NAMES = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'L_Clavicle', 'R_Clavicle', 'L_UpperArm', 'R_UpperArm', 'L_Forearm', 'R_Forearm', 'L_Hand', 'R_Hand', 'L_Thigh', 'R_Thigh', 'L_Calf', 'R_Calf', 'L_Foot', 'R_Foot'] as const;
type Name = (typeof NAMES)[number];
interface Joint { o: THREE.Object3D; up: Name | null; /** Rest rotation in model space. */ rest: Q4; /** Clip result, put back before the next mixer update. */ mix: Q4; from: Q4; q: Q4; p: V3 }
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3(), Q = new THREE.Quaternion(), R = new THREE.Quaternion(), M1 = new THREE.Matrix4(), M2 = new THREE.Matrix4();
/** Rotation that takes a1 to b1 exactly and a2 as near to b2 as possible. */
export function aim(a1: V3, b1: V3, a2: V3, b2: V3, out: Q4): Q4 {
  const f = (m: THREE.Matrix4, u: V3, v: V3): THREE.Matrix4 => { A.copy(u).normalize(); C.crossVectors(A, v).normalize(); B.crossVectors(C, A); return m.makeBasis(A, B, C); };
  f(M1, b1, b2); f(M2, a1, a2); return out.setFromRotationMatrix(M1.multiply(M2.transpose()));
}

export class BodyPose {
  /** Set to take over from the clips; null gives the body back to them. */ target: Posture | null = null;
  private readonly j = {} as Record<Name, Joint>; private readonly hipMix = new THREE.Vector3(); private readonly hipFrom = new THREE.Vector3(); private readonly rootWas = new THREE.Matrix4();
  private held = false; private fade = 0; private fadeT = 0;

  /** `model` must still be in its rest pose. */
  constructor(private readonly root: THREE.Object3D, model: THREE.Object3D) {
    const inv = new THREE.Quaternion(); model.updateMatrixWorld(true); model.getWorldQuaternion(inv).invert();
    for (const n of NAMES) { const o = model.getObjectByName(`Bip01_${n}`)!; let u = o.parent; while (u && !NAMES.some((k) => u!.name === `Bip01_${k}`)) u = u.parent; this.j[n] = { o, up: u ? (u.name.slice(6) as Name) : null, rest: o.getWorldQuaternion(new THREE.Quaternion()).premultiply(inv), mix: new THREE.Quaternion(), from: new THREE.Quaternion(), q: new THREE.Quaternion(), p: new THREE.Vector3() }; }
  }
  /** Call before the root or the target jumps: the body moves on from where it is in the world. */
  blend(seconds: number): void {
    for (const n of NAMES) this.j[n].from.copy(this.j[n].o.quaternion);
    this.root.updateMatrix(); this.rootWas.copy(this.root.matrix); this.hipFrom.copy(this.j.Pelvis.o.position).applyMatrix4(this.rootWas); this.j.Pelvis.from.premultiply(Q.setFromRotationMatrix(this.rootWas)); this.fade = this.fadeT = seconds;
  }
  frame(mix: () => void, dt: number): void {
    // The mixer only writes values that changed, so it must find its own last result
    if (this.held) { for (const n of NAMES) this.j[n].o.quaternion.copy(this.j[n].mix); this.j.Pelvis.o.position.copy(this.hipMix); }
    mix(); this.held = this.target !== null || this.fade > 0; if (!this.held) return;
    for (const n of NAMES) this.j[n].mix.copy(this.j[n].o.quaternion); this.hipMix.copy(this.j.Pelvis.o.position);
    if (this.target) this.solve(this.target);
    this.fade -= dt; if (this.fade <= 0) return;
    const k = this.fade / this.fadeT, w = k * k * (3 - 2 * k); this.root.updateMatrix(); M1.copy(this.root.matrix).invert(); Q.setFromRotationMatrix(M1);
    for (const n of NAMES) { const b = this.j[n]; R.copy(b.from); if (n === 'Pelvis') R.premultiply(Q); b.o.quaternion.slerp(R, w); } this.j.Pelvis.o.position.lerp(A.copy(this.hipFrom).applyMatrix4(M1), w);
  }
  /** World position of a joint of the last solved pose, in root space. */
  joint(n: Name): V3 { return this.j[n].p; }

  private put(n: Name, q: Q4): void {
    const b = this.j[n], u = b.up ? this.j[b.up] : null; b.q.copy(q); if (u) { b.p.copy(b.o.position).applyQuaternion(u.q).add(u.p); b.o.quaternion.copy(u.q).invert().multiply(q); } else b.o.quaternion.copy(q);
  }
  solve(t: Posture): void {
    const j = this.j, turn = (n: Name, q: Q4): void => this.put(n, Q.copy(q).multiply(j[n].rest)), S = new THREE.Quaternion();
    j.Pelvis.o.position.copy(t.hip); j.Pelvis.p.copy(t.hip); turn('Pelvis', t.hips);
    turn('Spine', S.slerpQuaternions(t.hips, t.chest, 0.35)); turn('Spine1', S.slerpQuaternions(t.hips, t.chest, 0.7)); turn('Spine2', t.chest); turn('Neck', S.slerpQuaternions(t.chest, t.head, 0.5)); turn('Head', t.head);
    for (const i of [0, 1] as const) {
      const s = i ? 'R' : 'L', q = i ? -1 : 1, h = t.hand[i]; turn(`${s}_Clavicle`, t.chest);
      // Hanging arm, then towards the target
      const sh = D.copy(j[`${s}_UpperArm`].o.position).applyQuaternion(j[`${s}_Clavicle`].q).add(j[`${s}_Clavicle`].p), w = t.reach[i], p = new THREE.Vector3(q * 0.09, -0.49, 0.07).applyQuaternion(t.hips).add(sh), hq = aim(X, new THREE.Vector3(0, -1, 0.12), Y, new THREE.Vector3(-q, 0, -0.15), new THREE.Quaternion()).premultiply(t.hips);
      p.lerp(h.p, w); hq.slerp(h.q, w); // the shoulder follows a hand that reaches out
      const cl = j[`${s}_Clavicle`], a = new THREE.Vector3().subVectors(sh, cl.p).normalize(), far = Math.min(1, Math.max(0, (p.distanceTo(sh) - 0.44) / 0.12)); if (far > 0) this.put(`${s}_Clavicle`, new THREE.Quaternion().setFromUnitVectors(a, new THREE.Vector3().subVectors(p, sh).normalize()).slerp(new THREE.Quaternion(), 1 - 0.4 * far).multiply(cl.q));
       this.reachFor(`${s}_UpperArm`, `${s}_Forearm`, `${s}_Hand`, p, new THREE.Vector3(q * 0.55, -0.35 - 0.65 * w, -0.8 + 0.65 * w).applyQuaternion(t.chest), hq);
      const f = t.foot[i]; this.reachFor(`${s}_Thigh`, `${s}_Calf`, `${s}_Foot`, f.p, new THREE.Vector3(q * 0.22, 0.35, 1).applyQuaternion(t.hips).add(new THREE.Vector3(0, 0.75, 0)), new THREE.Quaternion().copy(f.q).multiply(j[`${s}_Foot`].rest));
    }
  }
  /** Two-bone IK: `end` at target, the middle joint towards pole. Knees and elbows flex about negative local Z. */
  private reachFor(a: Name, b: Name, c: Name, target: V3, pole: V3, q: Q4): void {
    const ja = this.j[a], tb = this.j[b].o.position, tc = this.j[c].o.position, u = this.j[ja.up!]; ja.p.copy(ja.o.position).applyQuaternion(u.q).add(u.p);
    const l1 = tb.length(), l2 = tc.length(), d = new THREE.Vector3().subVectors(target, ja.p), r = Math.min(Math.max(d.length(), Math.abs(l1 - l2) + 0.02), (l1 + l2) * 0.998), phi = Math.PI - Math.acos((l1 * l1 + l2 * l2 - r * r) / (2 * l1 * l2));
    const lower = new THREE.Quaternion().setFromAxisAngle(Z, -phi), v = new THREE.Vector3().copy(tc).applyQuaternion(lower).add(tb), up = aim(v, d, tb, pole, new THREE.Quaternion());
    this.put(a, up); this.put(b, lower.premultiply(up)); this.put(c, q);
  }
}
