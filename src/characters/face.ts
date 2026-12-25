/** Living faces on top of the clips: eyelids that blink, eyes and head that turn to somebody, a jaw that moves while speaking. */
import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../core/rng';

type V3 = THREE.Vector3;
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), F = new THREE.Vector3(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), QB = new THREE.Quaternion(), QN = new THREE.Quaternion(), QH = new THREE.Quaternion(), R = new THREE.Quaternion();
/** Turn of the upper lids that shuts the eyes, and of the jaw in the widest vowel (rad). */
const SHUT = 0.58, OPEN = 0.085;

/** Irregular blinking: 0 = eyes open, 1 = shut. Now and then twice in a row. */
export class Blink {
  private t: number;
  constructor(private readonly rnd: () => number = Math.random) { this.t = -this.wait(); }
  private wait(): number { return this.rnd() < 0.14 ? 0.12 : Math.min(9, 1.4 - Math.log(1 - this.rnd() * 0.999) * 2.4); }
  step(dt: number): number { this.t += dt; if (this.t > 0.26) this.t = -this.wait(); return this.t <= 0 ? 0 : smoothstep(0, 0.07, this.t) * (1 - smoothstep(0.1, 0.26, this.t)); }
}
/** How far the mouth is open while speaking, 0..1: syllables of uneven strength in phrases with short breaks. */
export function speech(t: number, seed = 0): number {
  const phrase = smoothstep(-0.86, -0.6, Math.sin(t * 1.5 + seed)), stress = 0.62 + 0.38 * Math.sin(t * 7.1 + seed * 3), syllable = 0.5 - 0.5 * Math.cos(t * 27 + 1.6 * Math.sin(t * 5.3 + seed));
  return phrase * stress * syllable;
}

/** Share of the lid turn for a point of the face beside an eye: `out` metres from the eye joint away from the nose, `up` above it. All avatars share this eye. */
export function lidWeight(out: number, up: number): number {
  const u = Math.max(0, 1 - ((out - 0.002) / 0.0145) ** 2), top = -0.002 + 0.0058 * u, bottom = -0.0023 - 0.0032 * u;
  return up < (top + bottom) / 2 ? 0 : u ** 0.7 * (1 - smoothstep(top + 0.0012, top + 0.0075, up));
}
const done = new WeakSet<THREE.Object3D>();
/** The avatars have no lid joints. One is added between the eyes, and the skin of the upper lids hangs on it: no new shapes, one more joint. */
export function rigLids(scene: THREE.Object3D): void {
  if (done.has(scene)) return; done.add(scene); scene.updateMatrixWorld(true);
  const head = scene.getObjectByName('Bip01_Head'), eyes = ['Bip01_LEye', 'Bip01_REye'].map((n) => scene.getObjectByName(n)); if (!head || !eyes[0] || !eyes[1]) return;
  const at = eyes.map((e) => e!.getWorldPosition(new THREE.Vector3())), lids = new THREE.Bone(); lids.name = 'Lids'; const rest = new THREE.Matrix4().setPosition(at[0]!.clone().add(at[1]!).multiplyScalar(0.5)); rest.clone().premultiply(head.matrixWorld.clone().invert()).decompose(lids.position, lids.quaternion, lids.scale); head.add(lids);
  const skins = new Map<THREE.Skeleton, THREE.Skeleton>();
  scene.traverse((o) => {
    const m = o as THREE.SkinnedMesh; if (!m.isSkinnedMesh) return; const old = m.skeleton, n = old.bones.length; let sk = skins.get(old); if (!sk) skins.set(old, (sk = new THREE.Skeleton([...old.bones, lids], [...old.boneInverses, rest.clone().invert()]))); m.bind(sk, m.bindMatrix);
    const p = m.geometry.getAttribute('position'), j = m.geometry.getAttribute('skinIndex'), w = m.geometry.getAttribute('skinWeight'), own = eyes.map((e) => old.bones.indexOf(e as THREE.Bone));
    for (let i = 0; i < p.count; i++) for (const [k, c] of at.entries()) {
      P.fromBufferAttribute(p, i).sub(c); if (P.z < 0.004 || P.lengthSq() > 0.026 ** 2) continue; const v = [0, 1, 2, 3].map((q) => w.getComponent(i, q)); if (v.some((q, n) => q > 0.9 && j.getComponent(i, n) === own[k])) continue; // the eyeball itself
      const s = lidWeight(k ? -P.x : P.x, P.y); if (s < 0.01) continue; const free = v.indexOf(Math.min(...v)), sum = v.reduce((a, b) => a + b, 0) - v[free]!; v.forEach((q, n) => w.setComponent(i, n, n === free ? s : (q / sum) * (1 - s))); j.setComponent(i, free, n); break;
    }
  });
}

export class Face {
  private readonly chain: THREE.Object3D[]; private readonly neck: THREE.Object3D; private readonly head: THREE.Object3D; private readonly eyes: THREE.Object3D[]; private readonly jaw: THREE.Object3D; private readonly lids: THREE.Object3D | undefined;
  private readonly moved: THREE.Object3D[]; private readonly clip: THREE.Quaternion[]; private readonly eyeRest: THREE.Quaternion[]; private readonly lidRest = new THREE.Quaternion(); /** Where the face looks, in the space of the head joint. */ private readonly ahead = new THREE.Vector3(0, 0, 1);
  private readonly blink = new Blink(); private readonly seed = Math.random() * 9; private t = this.seed; private open = 0; private yaw = 0; private pitch = 0; private look = 0; private eyeYaw = 0; private eyePitch = 0; private held = false;
  /** `model` must still be in its rest pose. */
  constructor(private readonly root: THREE.Object3D, model: THREE.Object3D) {
    const bone = (n: string): THREE.Object3D => model.getObjectByName(`Bip01_${n}`)!; model.updateMatrixWorld(true); this.chain = ['Pelvis', 'Spine', 'Spine1', 'Spine2'].map(bone); this.neck = bone('Neck'); this.head = bone('Head'); this.jaw = bone('MJaw'); this.eyes = [bone('LEye'), bone('REye')]; this.lids = model.getObjectByName('Lids');
    this.moved = [this.neck, this.head, this.jaw, ...this.eyes]; this.clip = this.moved.map(() => new THREE.Quaternion()); this.eyeRest = this.eyes.map((e) => e.quaternion.clone()); if (this.lids) this.lidRest.copy(this.lids.quaternion);
    this.ahead.applyQuaternion(this.head.getWorldQuaternion(new THREE.Quaternion()).invert());
  }
  /** World position between the eyes at the last drawn frame. */
  at(out: V3): V3 { return out.set(0.1, 0.09, 0).applyMatrix4(this.head.matrixWorld); }
  restore(): void { if (!this.held) return; this.held = false; this.moved.forEach((o, i) => o.quaternion.copy(this.clip[i]!)); }

  /** `talk` 0..1: speaking; `target`: world point to look at; `turn` false leaves neck and head to the clip. */
  frame(dt: number, talk: number, target: V3 | null, turn: boolean): void {
    this.t += dt; this.held = true; this.moved.forEach((o, i) => this.clip[i]!.copy(o.quaternion));
    if (this.lids) this.lids.quaternion.copy(this.lidRest).multiply(Q.setFromAxisAngle(X, this.blink.step(dt) * SHUT));
    this.open = damp(this.open, talk * speech(this.t, this.seed), 30, dt); if (this.open > 0.005) this.jaw.quaternion.multiply(Q.setFromAxisAngle(Z, this.open * OPEN));
    if (!target && this.look < 0.01) return;
    QB.identity(); for (const o of this.chain) QB.multiply(o.quaternion); QN.multiplyQuaternions(QB, this.neck.quaternion); QH.multiplyQuaternions(QN, this.head.quaternion);
    F.copy(this.ahead).applyQuaternion(QH); const cy = Math.atan2(F.x, F.z), cp = Math.asin(clamp(F.y, -1, 1)); let ty = 0, tp = 0, see = false;
    if (target) { this.at(P); P.subVectors(target, P).applyQuaternion(Q.copy(this.root.quaternion).invert()); ty = Math.atan2(P.x, P.z); tp = Math.atan2(P.y, Math.hypot(P.x, P.z)); see = Math.abs(ty) < 1.9; }
    // The eyes go first, the head follows and takes most of the way
    this.look = damp(this.look, see ? 1 : 0, 9, dt); this.yaw = damp(this.yaw, see && turn ? (clamp(ty, -1.1, 1.1) - cy) * 0.85 : 0, 5, dt); this.pitch = damp(this.pitch, see && turn ? (clamp(tp, -0.4, 0.4) - cp) * 0.7 : 0, 5, dt);
    R.setFromAxisAngle(Y, this.yaw).multiply(Q.setFromAxisAngle(P.set(Math.cos(cy), 0, -Math.sin(cy)), -this.pitch)); Q.identity().slerp(R, 0.4).multiply(QN); this.neck.quaternion.copy(QB).invert().multiply(Q); QH.premultiply(R); this.head.quaternion.copy(Q).invert().multiply(QH);
    if (see) { this.eyeYaw = clamp(ty - cy - this.yaw, -0.42, 0.42); this.eyePitch = clamp(tp - cp - this.pitch, -0.25, 0.25); }
    this.eyes.forEach((e, i) => e.quaternion.slerp(Q.copy(this.eyeRest[i]!).multiply(R.setFromAxisAngle(Y, -this.eyeYaw)).multiply(R.setFromAxisAngle(Z, -this.eyePitch)), this.look));
  }
}
