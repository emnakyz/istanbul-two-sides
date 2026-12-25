/** Feet on the ground, worked out after the clip: a planted foot keeps its place in the world, soles follow slopes and kerbs, the hip comes down to the lower foot. */
import * as THREE from 'three';
import { clamp, damp, smoothstep, wrapAngle } from '../core/rng';

type V3 = THREE.Vector3; type Q4 = THREE.Quaternion;
/** World height of the ground at a point, for somebody who stands at about `y`. */
export type Ground = (x: number, z: number, y: number) => number;
const Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), K = new THREE.Vector3(), A = new THREE.Vector3(), T = new THREE.Vector3(), N = new THREE.Vector3(), Q = new THREE.Quaternion(), R = new THREE.Quaternion(), QP = new THREE.Quaternion();
/** Farthest a planted foot may stay behind a walking and a standing body (m), and turn away from it (rad). */
const SLIP = 0.16, HALT = 0.38, TWIST = 0.6;

/** Inner angle of the knee that puts the ankle `d` away from the hip. */
export const kneeAngle = (l1: number, l2: number, d: number): number => Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
/** Bends a leg so that its ankle lands at `to`. `thigh` and `calf` are changed in place; the knee keeps its plane. Knees flex about negative local Z. */
export function reach(hip: V3, thigh: Q4, calf: Q4, knee: V3, ankle: V3, to: V3): void {
  K.copy(knee).applyQuaternion(thigh); A.copy(ankle).applyQuaternion(calf); T.subVectors(to, hip);
  const l1 = K.length(), l2 = A.length(), d = clamp(T.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.9995), now = Math.PI - K.angleTo(A);
  R.setFromAxisAngle(N.copy(Z).applyQuaternion(thigh), kneeAngle(l1, l2, d) - now); calf.premultiply(R);
  R.setFromUnitVectors(A.applyQuaternion(R).add(K).normalize(), T.normalize()); thigh.premultiply(R); calf.premultiply(R);
}

class Leg {
  readonly thigh: THREE.Object3D; readonly calf: THREE.Object3D; readonly foot: THREE.Object3D; /** Longest reach from hip to ankle. */ readonly length: number; private readonly clip = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()] as const;
  /** Heel and ball of the sole, in the space of the foot joint. */ private readonly heelAt = new THREE.Vector3(); private readonly ballAt = new THREE.Vector3();
  readonly qT = new THREE.Quaternion(); readonly qC = new THREE.Quaternion(); readonly qF = new THREE.Quaternion(); readonly hip = new THREE.Vector3(); readonly ankle = new THREE.Vector3(); readonly heel = new THREE.Vector3(); readonly ball = new THREE.Vector3();
  /** Heel and ball in the world as the clip has them (y = z). */ readonly on = [new THREE.Vector2(), new THREE.Vector2()] as const; /** Last frame: middle of the sole in the world, half its length and the forward place of heel and ball in the space of the root. */ readonly mid = new THREE.Vector2(); readonly half = new THREE.Vector2(); readonly zWas = [0, 0];
  /** World offset that keeps the planted foot in place, and the turn that keeps its direction. */ readonly slip = new THREE.Vector2(); twist = 0; planted = false;
  /** Small step back under a standing body: 0..1, below 0 none. */ step = -1; readonly slip0 = new THREE.Vector2(); twist0 = 0;
  /** World height the clip's ground plane has under this foot. */ y = 0; readonly slope = new THREE.Vector2(); private readonly at = [Infinity, 0, 0, 0, 0, 0, 0, 0, 0];

  constructor(model: THREE.Object3D, side: 'L' | 'R', inv: Q4) {
    const bone = (n: string): THREE.Object3D => model.getObjectByName(`Bip01_${side}_${n}`)!; this.thigh = bone('Thigh'); this.calf = bone('Calf'); this.foot = bone('Foot'); this.length = (this.calf.position.length() + this.foot.position.length()) * 0.998;
    const a = model.worldToLocal(this.foot.getWorldPosition(new THREE.Vector3())), t = model.worldToLocal(bone('Toe0').getWorldPosition(new THREE.Vector3())), q = this.foot.getWorldQuaternion(new THREE.Quaternion()).premultiply(inv).invert();
    this.heelAt.set(a.x, 0, a.z - 0.05).sub(a).applyQuaternion(q); this.ballAt.set(t.x, 0, t.z).sub(a).applyQuaternion(q);
  }
  save(): void { this.clip[0].copy(this.thigh.quaternion); this.clip[1].copy(this.calf.quaternion); this.clip[2].copy(this.foot.quaternion); }
  restore(): void { this.thigh.quaternion.copy(this.clip[0]); this.calf.quaternion.copy(this.clip[1]); this.foot.quaternion.copy(this.clip[2]); }
  /** Joints as the clip left them, in the space of the root. */
  read(p: V3, q: Q4): void {
    this.hip.copy(this.thigh.position).applyQuaternion(q).add(p); this.qT.multiplyQuaternions(q, this.thigh.quaternion); this.qC.multiplyQuaternions(this.qT, this.calf.quaternion); this.qF.multiplyQuaternions(this.qC, this.foot.quaternion);
    this.ankle.copy(this.calf.position).applyQuaternion(this.qT).add(this.hip).add(A.copy(this.foot.position).applyQuaternion(this.qC)); this.heel.copy(this.heelAt).applyQuaternion(this.qF).add(this.ankle); this.ball.copy(this.ballAt).applyQuaternion(this.qF).add(this.ankle);
  }
  /** Ground below the sole: [.., heel, ball, left edge, right edge]. A foot at rest asks only once; where the sole overlaps something higher (stair, kerb) it stands on that. */
  under(hx: number, hz: number, bx: number, bz: number, y: number, ground: Ground): readonly number[] {
    const c = this.at, p = this.planted ? 1 : 0; if (c[8] === p && Math.abs(hx - c[0]!) + Math.abs(hz - c[1]!) + Math.abs(bx - c[2]!) + Math.abs(bz - c[3]!) < 0.02) return c;
    c[0] = hx; c[1] = hz; c[2] = bx; c[3] = bz; c[8] = p; c[4] = ground(hx, hz, y); c[5] = c[6] = c[7] = ground(bx, bz, y); if (!p) return c;
    const l = Math.hypot(bx - hx, bz - hz) || 1, ux = (bx - hx) / l, uz = (bz - hz) / l, mx = (hx + bx) / 2, mz = (hz + bz) / 2, tip = ground(bx + ux * 0.1, bz + uz * 0.1, y); c[6] = ground(mx + uz * 0.045, mz - ux * 0.045, y); c[7] = ground(mx - uz * 0.045, mz + ux * 0.045, y);
    if (tip > c[5]! + 0.06) c[5] = tip; const side = Math.max(c[6]!, c[7]!); if (side > c[5]! + 0.04) { c[5] = side; c[4] = Math.max(c[4]!, side); } return c;
  }
  forget(): void { this.at[0] = Infinity; }
}

export class Legs {
  private readonly legs: readonly [Leg, Leg]; private readonly pelvis: THREE.Object3D; private pelvisY = 0; private held = false;
  private w = 0; private fresh = true; private x = 0; private z = 0; private yaw = 0; private hipY = 0;
  /** `model` must still be in its rest pose. */
  constructor(private readonly root: THREE.Object3D, model: THREE.Object3D) {
    model.updateMatrixWorld(true); const inv = model.getWorldQuaternion(new THREE.Quaternion()).invert(); this.pelvis = model.getObjectByName('Bip01_Pelvis')!; this.legs = [new Leg(model, 'L', inv), new Leg(model, 'R', inv)];
  }
  get active(): boolean { return this.w > 0; }
  /** Lets go at once: somebody else moves the body. */
  stop(): void { this.w = 0; this.fresh = true; }
  /** Puts the clip's result back: the mixer only writes what changed since its own last result. */
  restore(): void { if (!this.held) return; this.held = false; for (const l of this.legs) l.restore(); this.pelvis.position.y = this.pelvisY; }

  /** `want` 0..1: how far the legs follow the ground; `speed`: ground speed the clips are played for. */
  frame(dt: number, want: number, speed: number, ground: Ground): void {
    this.w = damp(this.w, want, want < this.w ? 25 : 12, dt); if (this.w < 0.02) { this.fresh = true; if (!want) this.w = 0; return; }
    const { root, pelvis, legs } = this, s = root.scale.x, q = root.quaternion, yaw = 2 * Math.atan2(q.y, q.w), sin = Math.sin(yaw), cos = Math.cos(yaw), { x, y, z } = root.position, w = this.w;
    const moved = Math.hypot(x - this.x, z - this.z), turned = wrapAngle(yaw - this.yaw); this.x = x; this.z = z; this.yaw = yaw; if (moved > 0.6) this.fresh = true;
    const fresh = this.fresh, still = speed < 0.3, carried = moved > (still ? 0.1 : speed * 1.6 + 0.8) * dt; let low = Infinity; this.fresh = false; // carried: on a ship
    for (const l of legs) {
      l.save(); l.read(pelvis.position, pelvis.quaternion); if (fresh) { l.slip.set(0, 0); l.twist = 0; l.step = -1; l.forget(); }
      const i = l.heel.y < l.ball.y ? 0 : 1, sole = [l.heel, l.ball] as const, h = sole[i].y * s, ahead = fresh || dt <= 0 ? 0 : ((sole[i].z - l.zWas[i]!) * s) / dt; for (const k of [0, 1] as const) { const p = sole[k]; l.on[k].set(x + (p.x * cos + p.z * sin) * s, z + (p.z * cos - p.x * sin) * s); l.zWas[k] = p.z; }
      // Way of the point it stands on since the last frame; the turn of the body is kept apart in `twist`
      const sg = i ? s : -s, hx = (l.ball.x - l.heel.x) / 2, hz = (l.ball.z - l.heel.z) / 2, rx = (hx - l.half.x) * sg, rz = (hz - l.half.y) * sg, mx = (l.on[0].x + l.on[1].x) / 2, mz = (l.on[0].y + l.on[1].y) / 2, dx = mx - l.mid.x + rx * cos + rz * sin, dz = mz - l.mid.y + rz * cos - rx * sin; l.mid.set(mx, mz); l.half.set(hx, hz);
      // A foot that is low and does not swing forward carries the body
      l.planted = !carried && l.step < 0 && h < 0.035 && ahead < 0.25;
      if (fresh) l.planted = false; else if (l.planted) { l.slip.x -= dx; l.slip.y -= dz; l.twist -= turned; l.slip.clampLength(0, speed < 1 ? HALT : Math.max(SLIP, l.slip.length() - dt)); l.twist = clamp(l.twist, -TWIST, TWIST); } else if (l.step < 0) { const k = Math.exp(-9 * dt); l.slip.multiplyScalar(k); l.twist *= k; }
      if (!still) l.step = -1; else if (l.step >= 0) { l.step = Math.min(1, l.step + dt / 0.3); const k = 1 - smoothstep(0, 1, l.step); l.slip.copy(l.slip0).multiplyScalar(k); l.twist = l.twist0 * k; }
      // Ground under the sole, its slope (a kerb edge is none), and the height at which the sole just touches it
      const g = l.under(l.on[0].x + l.slip.x, l.on[0].y + l.slip.y, l.on[1].x + l.slip.x, l.on[1].y + l.slip.y, y, ground), fx = l.on[1].x - l.on[0].x, fz = l.on[1].y - l.on[0].y, len = Math.max(0.08, Math.hypot(fx, fz)); let a = (g[5]! - g[4]!) / len, b = (g[7]! - g[6]!) / 0.09; if (Math.abs(a) > 0.5) a = 0; if (Math.abs(b) > 0.5) b = 0;
      const k = fresh ? 1 : 1 - Math.exp(-16 * dt), ux = fx / len, uz = fz / len; if (!l.planted) b = l.slope.y * ux - l.slope.x * uz; /* sideways slope is measured at rest */ l.slope.x += (a * ux - b * uz - l.slope.x) * k; l.slope.y += (a * uz + b * ux - l.slope.y) * k;
      // A foot on its way up a kerb or stair is lifted before it gets there
      const next = l.planted || speed < 0.3 ? -Infinity : ground(l.on[1].x + l.slip.x + sin * 0.2, l.on[1].y + l.slip.y + cos * 0.2, y);
      const lift = l.planted ? Math.max(0, h) * smoothstep(0.004, 0.03, h) : Math.max(0, Math.min(h, 0.03), h - Math.max(0, g[4]! - y, g[5]! - y, next - y)); // over a higher step the swing clears it, no more
      const turn = this.tilt(l, sin, cos); N.addVectors(l.heel, l.ball).multiplyScalar(0.5); const my = N.y; l.ankle.sub(N).applyQuaternion(turn).add(N); A.subVectors(l.ball, N).applyQuaternion(turn); const up = Math.max(g[4]! - (my - A.y) * s, Math.max(g[5]!, next) - (my + A.y) * s) + lift + (l.step >= 0 ? Math.sin(Math.PI * l.step) * (0.03 + 0.1 * l.slip0.length()) : 0);
      l.y = fresh ? up : damp(l.y, up, up > l.y ? 40 : 24, dt); l.qF.premultiply(turn); low = Math.min(low, l.y);
      // As far down as a planted foot beside the body needs it
      if (l.planted) { const ax = l.ankle.x - l.hip.x + (l.slip.x * cos - l.slip.y * sin) / s, az = l.ankle.z - l.hip.z + (l.slip.x * sin + l.slip.y * cos) / s, up = Math.sqrt(Math.max(0.2, l.length ** 2 - ax * ax - az * az)); low = Math.min(low, y + (l.ankle.y + (l.y - y) / s + up - l.hip.y) * s); }
      if (l.step >= 1) l.step = -1;
    }
    if (still && !carried && legs[0].step < 0 && legs[1].step < 0) { const off = (l: Leg): number => (l.planted ? Math.max(l.slip.length() / 0.05, Math.abs(l.twist) / 0.25) : 0), l = off(legs[0]) > off(legs[1]) ? legs[0] : legs[1]; if (off(l) > 1) { l.step = 0; l.slip0.copy(l.slip); l.twist0 = l.twist; } }
    // The hip follows the lower foot
    const hipY = y + clamp(low - y, -0.35, 0.1); this.hipY = fresh ? hipY : clamp(damp(this.hipY, hipY, 14, dt), y - 0.4, y + 0.12); const drop = ((this.hipY - y) / s) * w;
    this.held = true; this.pelvisY = pelvis.position.y; pelvis.position.y += drop;
    for (const l of legs) {
      const to = T.copy(l.ankle); to.x += (l.slip.x * cos - l.slip.y * sin) / s; to.z += (l.slip.x * sin + l.slip.y * cos) / s; to.y += (l.y - y) / s;
      K.copy(l.calf.position).applyQuaternion(l.qT).add(l.hip).add(A.copy(l.foot.position).applyQuaternion(l.qC)); to.lerpVectors(K, to, w); l.hip.y += drop; QP.multiplyQuaternions(l.qC, l.foot.quaternion).slerp(l.qF, w);
      reach(l.hip, l.qT, l.qC, l.calf.position, l.foot.position, l.ankle.copy(to)); l.thigh.quaternion.copy(pelvis.quaternion).invert().multiply(l.qT); l.calf.quaternion.copy(l.qT).invert().multiply(l.qC); l.foot.quaternion.copy(l.qC).invert().multiply(QP);
    }
  }
  /** Turn of a foot against the clip: twist about the upright, then onto the slope. Root space. */
  private tilt(l: Leg, sin: number, cos: number): Q4 { const gx = l.slope.x * cos - l.slope.y * sin, gz = l.slope.x * sin + l.slope.y * cos; return Q.setFromUnitVectors(Y, N.set(-gx, 1, -gz).normalize()).multiply(R.setFromAxisAngle(Y, l.twist)); }
}
