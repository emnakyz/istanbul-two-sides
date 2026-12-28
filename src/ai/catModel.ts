/** The street cat as drawn: one skinned body per cat (street_cat.glb, own work). The pose follows from the state in cats.ts; feet stay where they were put down. */
import * as THREE from 'three';
import { asset } from '../assets/loader';
import { clamp, damp, lerp, smoothstep, wrapAngle } from '../core/rng';
import type { Physics } from '../physics/physics';
import { G, patch } from '../rendering/materials';
import { coastField } from '../world/plan';
import type { RoadNetwork } from '../world/roads';
import { World } from '../world/world';
import { Colony, MAX_CATS, catHomes, type Cat, type Scare, type Walker } from './cats';

// ---- pose -------------------------------------------------------------------------------------------------------
/** A bone in the frame of the cat (x left, y up, z forward); without a turn it stands as in the model. */
class Joint {
  readonly p = new THREE.Vector3(); readonly q = new THREE.Quaternion(); readonly s = new THREE.Vector3(1, 1, 1);
  constructor(readonly at: THREE.Vector3) { this.p.copy(at); }
  follow(up: Joint): this { this.p.subVectors(this.at, up.at).applyQuaternion(up.q).add(up.p); return this; }
}
interface Leg { side: number; hind: boolean; /** Shoulder blade; hind legs hang on the pelvis itself. */ blade: Joint | null; upper: Joint; lower: Joint; foot: Joint; toe: Joint; l1: number; l2: number; d1: THREE.Vector3; d2: THREE.Vector3 }
/** World position of a paw; while it is in the air also where it left the ground and how far the step is (0…1), else -1. */
interface Paw { x: number; y: number; z: number; ax: number; ay: number; az: number; k: number; /** The leg no longer reaches back to it. */ late: boolean }
export type Ground = (x: number, z: number, y?: number) => number;

const { PI, abs, cos, hypot, max, min, sin } = Math;
/** Order of the steps, front left, front right, hind left, hind right: hind foot, then the front foot of the same side; in the trot the diagonal pairs. */
const WALK_AT = [0.75, 0.25, 0, 0.5], TROT_AT = [1, 0.5, 0.5, 1];
/** Spine from the pelvis to the chest: how far each part points up in a sitting cat. */
const UPRIGHT = [1.2, 0.97, 0.74, 0.5];
/** Rise of the six parts of the tail, and their turn round the feet of a sitting cat. */
const TAIL = { calm: [-0.35, -0.55, -0.45, -0.15, 0.3, 0.75], up: [0.75, 1.2, 1.4, 1.5, 1.3, 0.8], low: [-0.15, -0.2, -0.2, -0.15, -0.1, 0], down: [-0.35, -0.1, 0, 0, 0, 0], curl: [0.9, 1.8, 2.55, 2.95, 3.25, 3.5] };
const X = new THREE.Vector3(1, 0, 0), V = new THREE.Vector3(), W = new THREE.Vector3(), HIP = new THREE.Vector3(), BALL = new THREE.Vector3(), KNEE = new THREE.Vector3(), POLE = new THREE.Vector3(), DIR = new THREE.Vector3(), LAST = new THREE.Vector3(), MOUTH = new THREE.Vector3();
const Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), INV = new THREE.Matrix4();
const turn = (q: THREE.Quaternion, pitch: number, yaw = 0, roll = 0): THREE.Quaternion => q.setFromEuler(E.set(pitch, yaw, roll));
/** 1 inside a…b, with soft ends of width w. */
const during = (t: number, a: number, b: number, w: number): number => smoothstep(a, a + w, t) * (1 - smoothstep(b - w, b, t));

export class CatPose {
  readonly joints = new Map<string, Joint>(); readonly root = new THREE.Matrix4(); readonly paws: Paw[] = Array.from({ length: 4 }, () => ({ x: 0, y: 0, z: 0, ax: 0, ay: 0, az: 0, k: -1, late: false }));
  /** 0 open … 1 closed. */ lid = 0;
  private readonly spine: Joint[]; private readonly neck: Joint[]; private readonly head: Joint; private readonly tail: Joint[]; private readonly legs: Leg[]; private readonly ears: Joint[];
  private phase = 0; private yaw = 0; private bend = 0; private tilt = 0; private y = 0; private fresh = true;
  /** What the state asks for, reached softly: greeting, tail up, restless tip of the tail. */ private friend = 0; private flag = 0; private tip = 0; /** The tail lies down and gets up after the cat. */ private coil = 0; private sat = 0; /** Hind feet ahead of their place: the body rises over them. */ private lead = 0;
  constructor(at: ReadonlyMap<string, THREE.Vector3>) {
    const j = (n: string): Joint => { const p = at.get(n); if (!p) throw new Error(`street_cat.glb: bone ${n} missing`); const q = new Joint(p); this.joints.set(n, q); return q; };
    this.spine = ['pelvis', 'spine1', 'spine2', 'chest'].map(j); this.neck = ['neck1', 'neck2'].map(j); this.head = j('head'); this.tail = [1, 2, 3, 4, 5, 6].map((i) => j(`tail${i}`)); this.ears = ['ear_L', 'ear_R'].map(j);
    this.legs = [[false, 'L'], [false, 'R'], [true, 'L'], [true, 'R']].map(([hind, k]) => {
      const [upper, lower, foot, toe] = (hind ? ['thigh', 'shank', 'meta', 'toe'] : ['arm', 'fore', 'hand', 'fing']).map((n) => j(`${n}_${k}`)) as [Joint, Joint, Joint, Joint], d1 = lower.at.clone().sub(upper.at), d2 = foot.at.clone().sub(lower.at), l1 = d1.length(), l2 = d2.length();
      return { side: k === 'L' ? 1 : -1, hind: !!hind, blade: hind ? null : j(`scap_${k}`), upper, lower, foot, toe, l1, l2, d1: d1.normalize(), d2: d2.normalize() };
    });
  }
  /** How far it sits, the height of the ground below it and how steep that is. */ get seated(): number { return this.sat; } get floor(): number { return this.y; } get slope(): number { return this.tilt; }
  /** The next update puts the cat down without a step from where the last one stood. */
  reset(): void { this.fresh = true; }

  update(c: Cat, dt: number, time: number, ground: Ground): void {
    this.sat = this.fresh ? c.sit : damp(this.sat, smoothstep(0, 1, c.sit), 14, dt); const s = this.sat, run = smoothstep(0.9, 1.8, c.v), going = c.v > 0.06, go = min(1, c.v / 0.25), stance = lerp(0.60, 0.40, run);
    const fond = c.state === 'approach' || c.state === 'rub', rate = this.fresh ? 1e9 : 4; this.friend = damp(this.friend, fond ? 1 : 0, rate, dt); this.flag = damp(this.flag, fond ? 1 : c.home % 3 === 0 && c.state === 'walk' ? 0.75 : 0, rate, dt); this.tip = damp(this.tip, c.state === 'look' ? 1 : 0.35, rate, dt); this.coil = damp(this.coil, s, this.fresh ? 1e9 : 3.5, dt); const greet = this.friend * (1 - s), coil = this.coil;
    if (this.fresh) { this.phase = c.phase; this.yaw = c.yaw; this.bend = this.tilt = 0; this.y = c.y; }
    const step = (c.phase - this.phase + 1) % 1; this.phase = c.phase;
    if (dt > 0) this.bend = damp(this.bend, clamp((wrapAngle(c.yaw - this.yaw) / dt) * 0.17, -0.6, 0.6) * (1 - 0.6 * s), 7, dt); this.yaw = c.yaw;
    // On a slope the whole cat leans with the ground under its feet
    const P = this.paws; if (!this.fresh) { this.y = damp(this.y, (P[0]!.y + P[1]!.y + P[2]!.y + P[3]!.y) / 4, 14, dt); this.tilt = damp(this.tilt, clamp(Math.atan2(P[0]!.y + P[1]!.y - P[2]!.y - P[3]!.y, 0.46), -0.5, 0.5), 9, dt); }
    this.root.compose(V.set(c.x, this.y, c.z), turn(Q, -this.tilt, c.yaw), W.setScalar(c.size)); INV.copy(this.root).invert();
    this.walk(c, dt, s, run, going, step, stance, ground);
    const fx = sin(c.yaw), fz = cos(c.yaw), hind = ((P[2]!.x + P[3]!.x) / 2 - c.x) * fx + ((P[2]!.z + P[3]!.z) / 2 - c.z) * fz; this.lead = damp(this.lead, clamp((hind / c.size - lerp(this.legs[2]!.toe.at.z, -0.034, s)) * 0.6, -0.05, 0.05) * (1 - smoothstep(0.03, 0.4, c.v)), this.fresh ? 1e9 : 9, dt); this.fresh = false;

    // Trunk: level on the move, hips on the ground and a round back when sitting; the hips swing with the steps, the spine follows the turn
    const w = c.phase * 2 * PI, sway = go * (1 - s), wash = c.state === 'wash' ? min(1, c.t * 1.6, max(0, (c.dur - c.t) * 1.6)) * s : 0, breath = sin(time * 2.1 + c.home), hip = this.spine[0]!;
    hip.p.set(-c.lean * 0.028, lerp(0.206 - 0.006 * go - 0.008 * run, 0.062, s) + sway * (0.0025 * sin(w * 2) + 0.007 * run * sin(w * 2 + 0.8)) - 0.02 * sin(PI * s) * (1 - s), lerp(-0.112, -0.138, s) + this.lead);
    for (let i = 0; i < 4; i++) {
      const j = this.spine[i]!, f = i / 3 - 0.5; if (i) j.follow(this.spine[i - 1]!);
      turn(j.q, -UPRIGHT[i]! * s + run * sway * 0.07 * sin(w * 2 + i), this.bend * f * 1.3 + sway * 0.055 * f * -2 * cos(w), c.lean * 0.16 + sway * 0.05 * (i ? 0 : sin(w)));
    }
    const chest = this.spine[3]!; chest.s.set(1 + 0.012 * breath, 1 + 0.008 * breath, 1);

    // Head: steady whatever the body does; the neck shares the way to it
    const t = c.t % 4.6, wipe = wash * during(t, 2.5, 4.4, 0.35), lick = wash * (1 - wipe), down = 0.10 * go * (1 - greet) + 0.30 * run + 0.55 * wash;
    turn(Q, c.headPitch * (wash ? 0.75 : 1) + lick * 0.10 * sin(time * 15) + 0.02 * sway * sin(w * 2), clamp(c.headYaw, -1.35, 1.35) - c.lean * 0.35, c.lean * 0.35 + wipe * 0.30 + 0.05 * sin(time * 0.31 + c.home) * s);
    for (let i = 0; i < 2; i++) { const j = this.neck[i]!; j.follow(i ? this.neck[0]! : chest); j.q.slerpQuaternions(chest.q, Q, i ? 0.62 : 0.30).multiply(turn(Q2, down * (i ? 0.8 : 1) - (i ? 0.16 : 0.34) * (s - wash))); } this.head.follow(this.neck[1]!).q.copy(Q);
    const flick = max(0, sin(time * 0.9 + c.home * 2.3) - 0.97) * 33 * sin(time * 42); for (let i = 0; i < 2; i++) { const j = this.ears[i]!; j.follow(this.head).q.copy(Q).multiply(turn(Q2, -0.45 * run - (i === c.home % 2 ? flick * 0.10 : 0), (i ? -1 : 1) * (0.45 * run + 0.12 * sin(time * 0.7 + i * 2 + c.home)))); }
    this.lid = max(during((time + c.home * 1.7) % 5.3, 0, 0.22, 0.09), wipe * 0.75, greet * 0.35, during((time + c.home * 3.1) % 17, 0, 2.6, 0.7) * s * 0.8);

    // Legs
    for (let i = 0; i < 4; i++) this.leg(this.legs[i]!, P[i]!, s, run, go, i === 0 ? wash : 0, wipe, time);

    // Tail: hangs in a curve, up with a hook for friends, low in flight, round the feet when sitting. Every part goes on from the one before, so nothing twists
    const curl = c.home % 2 ? -1 : 1, high = this.flag * (1 - coil); LAST.copy(TAIL_DIR); Q.identity(); this.tail[0]!.follow(hip);
    for (let n = 0; n < 6; n++) {
      const j = this.tail[n]!, up = lerp(lerp(lerp(TAIL.calm[n]!, TAIL.up[n]!, high), TAIL.low[n]!, run), TAIL.down[n]!, coil), wave = sin(time * (1.1 + greet) - n * 0.55 + c.home) * 0.035 * (n + 1), az = curl * coil * TAIL.curl[n]! + wave * (1 - coil) - this.bend * 0.22 * n + sin(w - n * 0.5) * 0.05 * sway;
      const el = up + (n > 3 ? coil * this.tip * max(0, sin(time * 1.7 + c.home - n * 0.6)) * 0.35 : 0); if (n) j.follow(this.tail[n - 1]!);
      DIR.set(sin(az) * cos(el), sin(el), -cos(az) * cos(el)); const low = lerp(0.011, 0.0135, 1 - n / 6); if (j.p.y + DIR.y * 0.045 < low) { DIR.y = (low - j.p.y) / 0.045; DIR.normalize(); }
      j.q.copy(Q.premultiply(Q2.setFromUnitVectors(LAST, DIR))); LAST.copy(DIR);
    }
  }

  /** Paws in the world: on the ground they do not move at all; a step ends ahead of the hip by half of what the body travels until the next. */
  private walk(c: Cat, dt: number, s: number, run: number, going: boolean, step: number, stance: number, ground: Ground): void {
    const stride = lerp(0.34, 0.55, run), fx = sin(c.yaw), fz = cos(c.yaw), pace = smoothstep(0.03, 0.3, c.v); let air = 0; for (const p of this.paws) if (p.k >= 0) air++;
    for (let i = 0; i < 4; i++) {
      const p = this.paws[i]!, leg = this.legs[i]!, k = c.size; const sx = leg.side * lerp(leg.toe.at.x * leg.side, leg.hind ? 0.050 : 0.019, s) * k, sz = (lerp(leg.toe.at.z, leg.hind ? -0.036 : 0.040, s) + (leg.hind ? 0.004 : -0.030) * (1 - s) * pace) * k;
      const nx = c.x + fz * sx + fx * sz, nz = c.z - fx * sx + fz * sz; if (this.fresh) { p.x = nx; p.z = nz; p.y = ground(nx, nz, c.y); p.k = -1; continue; }
      const at = (c.phase + lerp(WALK_AT[i]!, TROT_AT[i]!, run)) % 1, off = hypot(nx - p.x, nz - p.z);
      // Walking: in its turn, or when the leg no longer reaches back to it. Standing: one after the other to where they belong
      const lift = going ? (at >= stance && at < stance + (1 - stance) * 0.6) || p.late || off > 0.17 : (off > 0.014 && air < 2 && this.paws[i ^ 1]!.k < 0) || off > 0.19; if (p.k < 0 && lift) { p.k = 0; p.ax = p.x; p.ay = p.y; p.az = p.z; air++; }
      if (p.k < 0) continue;
      p.k = min(1, p.k + max(step / (1 - stance), dt / (going ? 1.5 : lerp(0.19, 0.3, s))));
      const ahead = pace * stride * (stance / 2 + (1 - p.k) * (1 - stance)), lx = nx + fx * ahead, lz = nz + fz * ahead, e = p.k * p.k * (3 - 2 * p.k); p.x = lerp(p.ax, lx, e); p.z = lerp(p.az, lz, e); p.y = lerp(p.ay, ground(lx, lz, c.y), e); if (p.k >= 1) p.k = -1;
    }
  }

  private leg(l: Leg, p: Paw, s: number, run: number, go: number, wash: number, wipe: number, time: number): void {
    const air = p.k >= 0 ? sin(PI * p.k) : 0, reach = smoothstep(0.35, 0.8, p.k), body = this.spine[l.hind ? 0 : 3]!; BALL.set(p.x, p.y, p.z).applyMatrix4(INV); BALL.y += l.toe.at.y + air * lerp(lerp(0.018, 0.030, go), l.hind ? 0.038 : 0.05, run) * (1 - 0.4 * s);
    // The foot rolls: heel up behind the body, paw folded in the air, the whole hind foot on the ground when sitting
    const hipZ = l.hind ? body.p.z + (l.upper.at.z - body.at.z) : body.p.z + (l.upper.at.z - body.at.z) * cos(UPRIGHT[3]! * s), back = hipZ - BALL.z - (l.upper.at.z - l.toe.at.z) * (1 - s); let roll = clamp(back * (l.hind ? 7.5 : 6.5), -0.22, 0.95) * (1 - s); roll = lerp(roll, lerp(l.hind ? 0.85 : 1.15, -0.1, reach), air * 0.85 * (1 - 0.5 * s)); if (l.hind) roll = lerp(roll, -1.0, s);
    if (l.blade) {
      // The shoulder blade glides over the ribs: up when the foot carries, down when the cat sits on its straight front legs
      const j = l.blade.follow(body); V.set(0, -0.018 * s + (p.k < 0 ? 0.006 : -0.004) * go * (1 - s), -0.004 * s).applyQuaternion(body.q); j.p.add(V); j.q.copy(body.q).premultiply(Q.setFromAxisAngle(X, clamp(back * 3.2, -0.5, 0.5) + 0.12 * s)); l.upper.follow(j);
    } else l.upper.follow(body);
    if (l.hind) { l.upper.s.set(1 + 0.30 * s, 1 + 0.20 * s, 1 + 0.26 * s); l.lower.s.set(1 + 0.25 * s, 1, 1); } // the haunch swells when it is folded
    HIP.copy(l.upper.p);
    if (wash > 0) { // to the mouth, then over the ear and down again
      MOUTH.set(0.012, -0.020, 0.058).applyQuaternion(this.head.q).add(this.head.p); const sweep = sin(time * 4.2) * 0.5 + 0.5; V.set(0.034, lerp(0.004, 0.056, sweep), lerp(0.044, 0.012, sweep)).applyQuaternion(this.head.q).add(this.head.p); MOUTH.lerp(V, wipe); MOUTH.y += (1 - wipe) * 0.006 * sin(time * 15);
      BALL.lerp(MOUTH, wash); roll = lerp(roll, 2.5, wash);
    }
    for (let k = 0; ; k++) { // a leg too short for the way lifts its heel
      V.subVectors(l.foot.at, l.toe.at).applyQuaternion(Q.setFromAxisAngle(X, roll)).add(BALL); DIR.subVectors(V, HIP); const short = DIR.length() - (l.l1 + l.l2) * 0.985; if (k === 3 || short <= 0 || roll > 1.3) break;
      roll = min(1.3, roll + min(0.45, short * 22) * (l.hind ? 1 - s : 1));
    }
    p.late = back > 0.03 && DIR.length() > l.l1 + l.l2 + 0.006;
    let d = clamp(DIR.length(), abs(l.l1 - l.l2) + 0.004, l.l1 + l.l2 - 0.0008); DIR.normalize(); POLE.crossVectors(DIR, X).multiplyScalar(l.hind ? 1 : -1); POLE.x += l.side * (l.hind ? 0.4 * s : -0.06 - 0.25 * wash); POLE.addScaledVector(DIR, -POLE.dot(DIR)).normalize(); // knees bend forward and up from the ground, elbows back and down
    for (let k = 0; ; k++) {
      const cs = clamp((l.l1 * l.l1 + d * d - l.l2 * l.l2) / (2 * l.l1 * d), -1, 1); KNEE.copy(HIP).addScaledVector(DIR, l.l1 * cs).addScaledVector(POLE, l.l1 * Math.sqrt(1 - cs * cs));
      // A knee never stands out above the back: a leg in the air folds less instead
      if (!l.hind || p.k < 0 || k === 4) break; const tail = this.spine[0]!.p, neck = this.spine[3]!.p, over = KNEE.y - (tail.y + ((neck.y - tail.y) * (KNEE.z - tail.z)) / max(0.05, neck.z - tail.z) - 0.03); if (over <= 0) break; d = min(d + over * 0.8 * during(p.k, 0, 0.95, 0.3), l.l1 + l.l2 - 0.0008);
    }
    if (l.hind && p.k >= 0) { // and its toes stay above the ground: folded back at first, stretched forward before they land
      const oy = l.foot.at.y - l.toe.at.y, oz = l.foot.at.z - l.toe.at.z, lean = Math.atan2(-oz, oy), least = Math.acos(clamp((HIP.y + DIR.y * d - l.toe.at.y - 0.008 * air) / hypot(oy, oz), -1, 1)); roll = lerp(roll, lean + least * lerp(1, -1, max(smoothstep(0.1, 0.35, p.k), smoothstep(0.05, 0.4, s))), smoothstep(0, 0.3, least - abs(roll - lean)));
    }
    l.upper.q.setFromUnitVectors(l.d1, V.subVectors(KNEE, HIP).normalize()); l.lower.p.copy(KNEE); l.lower.q.setFromUnitVectors(l.d2, V.copy(HIP).addScaledVector(DIR, d).sub(KNEE).normalize());
    l.foot.follow(l.lower).q.setFromAxisAngle(X, roll); l.toe.follow(l.foot).q.setFromAxisAngle(X, wash > 0 ? roll * 1.1 : air * lerp(l.hind ? 0.1 : 0.3, -0.15, reach));
  }
}
const TAIL_DIR = new THREE.Vector3(0, -0.3, -0.954).normalize();

// ---- coat -------------------------------------------------------------------------------------------------------
/** Colour, stripes, pale fur, eyes; then how strong stripes and pale fur are, from which mark of the mask on it is white (above 1.1: nowhere), and whether it has patches: tabby, ginger, black and white, calico, grey. */
const COAT: readonly (readonly [number, number, number, number, number, number, number, number])[] = [
  [0x8a7a66, 0x33291f, 0xb8ac9a, 0x6f6a2e, 0.9, 0.7, 0.70, 0], [0xbf8a5e, 0x935a34, 0xe2caaa, 0x8f6420, 0.8, 0.8, 0.76, 0], [0x1d1a19, 0x0f0d0d, 0x2a2624, 0x857022, 0.5, 0.3, 0.45, 0], [0xb8743f, 0x211c1a, 0xefe9de, 0x667238, 0, 0, 0, 1], [0x767371, 0x52504e, 0x979491, 0x8c641c, 0.55, 0.4, 1.2, 0],
];
/** Vectors per cat in the shader: base and stripes, mark and pale fur, pale and white, iris and patches, eye (width of the pupil, lid). */
const PER_CAT = 5;
const FUR = /* glsl */ `
  int own = int(vSlot + 0.5) * ${PER_CAT}; vec3 uBase = uCats[own].rgb, uMark = uCats[own + 1].rgb, uPale = uCats[own + 2].rgb, uIris = uCats[own + 3].rgb; vec4 uKind = vec4(uCats[own].a, uCats[own + 1].a, uCats[own + 2].a, uCats[own + 3].a); vec2 uEye = uCats[own + 4].xy;
  // Shells of hair round the skin: what stands out between the hairs is left away
  vec2 cat = vMapUv; float strand = 1.0; if (vShell > 0.01) { if (cat.x > 1.5 || vFur < 0.0004) discard; strand = texture2D(map, cat, -1.3).b; if ((strand - 0.5) * 3.6 + 0.58 < vShell) discard; }
  bool isEye = cat.x > 1.5 && cat.x < 3.5; float eyeWet = 0.0;
  if (cat.x > 3.5) { if (length(vViewPosition) > 0.55 + 0.3 * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584))))) discard; diffuseColor.rgb = vec3(0.55); } // whiskers, seen from close by only
  else {
    vec3 a = texture2D(map, cat).rgb, b = texture2D(uSkin, cat).rgb; float hair = a.b, ragged = (hair - 0.5) * 0.3, s = a.r - 0.3;
    vec3 col = mix(uBase, uMark, smoothstep(0.02, 0.60, s + ragged * 1.2) * uKind.x); col = mix(col, uPale, smoothstep(0.02, 0.28, -s + ragged * 0.3) * uKind.y);
    if (uKind.w > 0.5) col = b.r + ragged * 0.8 > 0.75 ? uMark : b.r + ragged * 0.8 > 0.25 ? uBase : vec3(0.80, 0.77, 0.72);
    else col = mix(col, vec3(0.80, 0.77, 0.72), smoothstep(uKind.z - 0.05, uKind.z + 0.05, a.g + ragged));
    col *= mix(0.42, 1.5, hair) * (vShell > 0.0 ? 0.70 + 0.5 * vShell : 1.0);
    col = mix(col, vec3(0.42, 0.20, 0.17) * (0.75 + 0.5 * hair) * mix(1.0, 0.45, step(dot(uBase, vec3(1.0)), 0.06)), b.b); col = mix(col, vec3(0.022, 0.016, 0.014), b.g * 0.92); diffuseColor.rgb = col;
  }
  if (isEye) {
    vec2 e = (cat - vec2(2.5, 0.5)) * 2.0; float r = length(e), shut = mix(0.44, -0.42, uEye.y) + 0.35 * e.x * e.x * (2.0 * uEye.y - 1.0);
    if (e.y > shut) diffuseColor.rgb = mix(uBase * 0.55, vec3(0.012), smoothstep(0.16, 0.05, e.y - shut)); // the upper lid comes down
    else {
      float rays = 0.88 + 0.24 * fract(sin(floor(atan(e.y, e.x) * 26.0) * 12.9898) * 43758.5) * smoothstep(0.1, 0.4, r); vec3 iris = mix(uIris * 0.75 + vec3(0.03, 0.05, 0.0), uIris * 1.15, smoothstep(0.15, 0.6, r)) * rays * mix(1.0, 0.22, smoothstep(0.62, 0.78, r));
      float wide = max(uEye.x, 0.001), edge = max(fwidth(e.x), 0.02), y = e.y / mix(0.47, 0.52, uEye.x), slit = wide * sqrt(max(0.0, 1.0 - y * y)); iris = mix(vec3(0.004), iris, smoothstep(slit - edge, slit + edge, abs(e.x)));
      diffuseColor.rgb = iris * mix(0.35, 1.0, smoothstep(0.0, 0.22, shut - e.y)); eyeWet = 1.0; // the lid throws a shadow on the ball
    }
  }`;
/** All cats are drawn together: each instance takes its bones from its own part of one texture. */
const ownBones = (v: string, bones: number): string => v.replace('#include <common>', '#include <common>\nattribute float slot;').replace('#include <skinbase_vertex>', THREE.ShaderChunk.skinbase_vertex.replace(/skinIndex\.(\w)/g, `slot * ${bones}.0 + skinIndex.$1`));
function coatMaterial(map: THREE.Texture, skin: THREE.Texture, cats: readonly THREE.Vector4[], bones: number): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.92, metalness: 0 });
  patch(m, 'cat', (s) => {
    s.uniforms.uCats = { value: cats }; s.uniforms.uSkin = { value: skin };
    s.vertexShader = ownBones(s.vertexShader, bones).replace('attribute float slot;', 'attribute float slot; attribute float shell; attribute vec4 _fur; flat varying float vSlot; varying float vShell; varying float vFur;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSlot = slot; vShell = shell; vFur = _fur.w; if (shell > 0.0) transformed += objectNormal * _fur.w * (shell * 1.05 - 0.35) + _fur.xyz * _fur.w * shell * shell * 0.9;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nflat varying float vSlot; varying float vShell; varying float vFur; uniform vec4 uCats[${cats.length}]; uniform sampler2D uSkin;`)
      .replace('#include <map_fragment>', FUR).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.07, eyeWet);')
      // Fur seen along the hair catches the light: a soft bright rim, in the colour of whatever light there is
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ float rim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.6) * (1.0 - eyeWet); reflectedLight.directDiffuse *= 1.0 + 1.1 * rim; reflectedLight.indirectDiffuse *= 1.0 + 0.9 * rim; }');
  });
  return m;
}

// ---- bodies -----------------------------------------------------------------------------------------------------
/** Metres from the camera: hair as shells up to here, coarse body beyond, no shadow beyond. */
const SHAGGY = 4.5, SHELLS = 7, COARSE = 9, SHADOW = 24;
/** One cat: its place in the texture of the bones and in the list of the coats. */
interface Body { cat: Cat | null; slot: number; pose: CatPose; bones: { bone: THREE.Bone; joint: Joint }[]; far: number; /** 0 with hair, 1 fine, 2 coarse. */ level: number }
/** One level of detail with all the cats drawn in it. The skin comes first, so that the shadow needs only the first instances. */
class Layer {
  readonly geometry = new THREE.InstancedBufferGeometry(); readonly mesh: THREE.SkinnedMesh; private readonly slot: THREE.InstancedBufferAttribute; private readonly shell: THREE.InstancedBufferAttribute; private casters = 0;
  constructor(from: THREE.BufferGeometry, readonly shells: number, material: THREE.Material, depth: THREE.Material, skeleton: THREE.Skeleton) {
    const g = this.geometry; g.setIndex(from.index); for (const [n, a] of Object.entries(from.attributes)) g.setAttribute(n, a);
    this.slot = new THREE.InstancedBufferAttribute(new Float32Array(MAX_CATS * shells), 1).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute; this.shell = new THREE.InstancedBufferAttribute(new Float32Array(MAX_CATS * shells), 1).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute; g.setAttribute('slot', this.slot); g.setAttribute('shell', this.shell); g.instanceCount = 0;
    const m = this.mesh = new THREE.SkinnedMesh(g, material); m.customDepthMaterial = depth; m.name = 'cats'; m.bindMode = THREE.DetachedBindMode; m.bind(skeleton, new THREE.Matrix4()); m.matrixAutoUpdate = false; m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(); m.visible = false; let all = 0;
    m.onBeforeShadow = (): void => { all = g.instanceCount; g.instanceCount = this.casters; }; m.onAfterShadow = (): void => { g.instanceCount = all; };
  }
  /** `bodies` with the nearest first. */
  fill(bodies: readonly Body[], level: number, origin: THREE.Vector3): void {
    let n = 0; this.casters = 0; BOX.makeEmpty();
    for (const b of bodies) if (b.cat && b.level === level) { this.slot.array[n++] = b.slot; if (b.far < SHADOW) this.casters = n; BOX.expandByPoint(V.set(b.cat.x, b.cat.y + 0.2, b.cat.z).sub(origin)); }
    const m = this.mesh; m.visible = n > 0; m.castShadow = this.casters > 0; this.geometry.instanceCount = n * this.shells; if (!n) return;
    for (let k = 0; k < this.shells; k++) for (let i = 0; i < n; i++) { this.slot.array[k * n + i] = this.slot.array[i]!; this.shell.array[k * n + i] = this.shells > 1 ? max(0.001, k / (this.shells - 1)) : 0; }
    this.slot.needsUpdate = this.shell.needsUpdate = true; BOX.getBoundingSphere(m.boundingSphere!).radius += 0.55; m.matrix.makeTranslation(origin); m.matrixWorldNeedsUpdate = true;
  }
}
/** Soft dark spots where a cat touches the ground: the sun shadow starts only some centimetres away from the paws, and in the shade there is none. Four paws and the body in one draw. */
class Contact {
  readonly mesh: THREE.InstancedMesh; private n = 0;
  constructor() {
    const quad = new THREE.PlaneGeometry(2, 2).rotateX(-PI / 2), dark = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, toneMapped: false,
      vertexShader: 'varying vec3 vSpot; void main() { vSpot = vec3(position.xz, instanceColor.r); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec3 vSpot; void main() { float d = max(0.0, 1.0 - dot(vSpot.xy, vSpot.xy)); gl_FragColor = vec4(0.0, 0.0, 0.0, vSpot.z * d * d); }' });
    const m = this.mesh = new THREE.InstancedMesh(quad, dark, MAX_CATS * 5); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_CATS * 15), 3).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.name = 'cat contact'; m.matrixAutoUpdate = false; m.frustumCulled = false; m.count = 0; m.visible = false;
  }
  private spot(x: number, y: number, z: number, tilt: number, yaw: number, wide: number, long: number, dark: number): void { this.mesh.setMatrixAt(this.n, ROOT.compose(V.set(x, y + 0.004, z).sub(ORIGIN), turn(Q, -tilt, yaw), W.set(wide, 1, long))); this.mesh.instanceColor!.setX(this.n++, dark); }
  fill(bodies: readonly Body[]): void {
    this.n = 0;
    for (const { cat: c, pose: p, far } of bodies) {
      if (!c || far > SHADOW) continue; const fade = 1 - smoothstep(SHADOW * 0.6, SHADOW, far), s = p.seated, k = c.size, back = lerp(-0.005, -0.085, s) * k;
      for (const q of p.paws) this.spot(q.x, q.y, q.z, p.slope, c.yaw, 0.036 * k, 0.046 * k, 0.7 * fade * (q.k < 0 ? 1 : 1 - 0.8 * sin(PI * q.k)));
      this.spot(c.x + sin(c.yaw) * back, p.floor, c.z + cos(c.yaw) * back, p.slope, c.yaw, lerp(0.095, 0.115, s) * k, lerp(0.225, 0.165, s) * k, lerp(0.34, 0.62, s) * fade);
    }
    const m = this.mesh; m.visible = this.n > 0; m.count = this.n; m.instanceMatrix.needsUpdate = m.instanceColor!.needsUpdate = true; m.matrix.makeTranslation(ORIGIN); m.matrixWorldNeedsUpdate = true;
  }
}
const BOX = new THREE.Box3(), ORIGIN = new THREE.Vector3(), ROOT = new THREE.Matrix4(), C = new THREE.Color();
const nearest = (a: Body, b: Body): number => a.far - b.far;

export class CatMeshes {
  readonly root = new THREE.Group(); private readonly bodies: Body[] = []; private layers: Layer[] = []; private readonly contact = new Contact(); private readonly cats = Array.from({ length: MAX_CATS * PER_CAT }, () => new THREE.Vector4()); private readonly shared: { dispose(): void }[] = [];
  async load(): Promise<void> {
    const g = (await asset.gltf('models/props/street_cat.glb')).scene; g.updateMatrixWorld(true);
    const fine = g.getObjectByName('cat') as THREE.SkinnedMesh, coarse = g.getObjectByName('cat_lod1') as THREE.SkinnedMesh, m = fine.material as THREE.MeshStandardMaterial, map = m.map!, skin = m.roughnessMap!; map.colorSpace = THREE.NoColorSpace; map.anisotropy = 4;
    const at = new Map(fine.skeleton.bones.map((b) => [b.name, b.getWorldPosition(new THREE.Vector3())]));
    for (let slot = 0; slot < MAX_CATS; slot++) { const pose = new CatPose(at); this.bodies.push({ cat: null, slot, pose, far: Infinity, level: 2, bones: [...at.keys()].map((n) => ({ bone: Object.assign(new THREE.Bone(), { name: n, matrixAutoUpdate: false }), joint: pose.joints.get(n)! })) }); }
    // Shadow: legs are thinner than a texel of the shadow, and its bias (view.ts, 0.00012 of 900 m) swallows whatever is less than 11 cm above the ground, for a cat the legs. So the caster is a little fatter and closer to the sun
    const all = this.bodies.flatMap((b) => b.bones), skeleton = new THREE.Skeleton(all.map((b) => b.bone), all.map(({ joint: { at: p } }) => new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z))), fur = coatMaterial(map, skin, this.cats, at.size), depth = new THREE.MeshDepthMaterial(); patch(depth, 'cat', (s) => { s.vertexShader = ownBones(s.vertexShader, at.size).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normal * 0.006;').replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position.z -= 0.0002 * gl_Position.w;'); });
    this.layers = [new Layer(fine.geometry, SHELLS, fur, depth, skeleton), new Layer(fine.geometry, 1, fur, depth, skeleton), new Layer(coarse.geometry, 1, fur, depth, skeleton)]; for (const l of this.layers) this.root.add(l.mesh); this.root.add(this.contact.mesh);
    this.shared.push(...this.layers.map((l) => l.geometry), map, skin, skeleton, fur, depth, this.contact.mesh, this.contact.mesh.geometry, this.contact.mesh.material as THREE.Material);
  }
  /** Coat and eyes of a cat that came. */
  private dress(b: Body, c: Cat): void {
    const [base, mark, pale, iris, stripes, light, white, patches] = COAT[c.coat]!, own = 0.9 + 0.2 * ((c.home * 0.618) % 1), set = (i: number, hex: number, w: number, k = 1): void => { C.setHex(hex).multiplyScalar(k); this.cats[b.slot * PER_CAT + i]!.set(C.r, C.g, C.b, w); };
    set(0, base, stripes, own); set(1, mark, light, own); set(2, pale, white - 0.12 + 0.24 * ((c.home * 0.382) % 1)); set(3, iris, patches); b.cat = c; b.level = 2; b.pose.reset();
  }
  update(cats: readonly Cat[], dt: number, time: number, eye: THREE.Vector3, ground: Ground): void {
    ORIGIN.set(Math.round(eye.x), Math.round(eye.y), Math.round(eye.z)); // numbers stay small: far from the middle of the city single precision would make the fur tremble
    for (const b of this.bodies) if (b.cat && !cats.includes(b.cat)) { b.cat = null; b.far = Infinity; }
    for (const c of cats) { let free: Body | null = null, own = false; for (const b of this.bodies) { if (b.cat === c) own = true; else if (!b.cat) free ??= b; } if (!own && free) this.dress(free, c); }
    for (const b of this.bodies) {
      const c = b.cat; if (!c) continue; b.far = hypot(c.x - eye.x, c.y - eye.y, c.z - eye.z); b.level = b.far < (b.level === 0 ? SHAGGY + 0.5 : SHAGGY) ? 0 : b.far < (b.level === 2 ? COARSE : COARSE + 1) ? 1 : 2;
      b.pose.update(c, dt, time, ground); ROOT.copy(b.pose.root); ROOT.elements[12] -= ORIGIN.x; ROOT.elements[13] -= ORIGIN.y; ROOT.elements[14] -= ORIGIN.z; for (const { bone, joint } of b.bones) bone.matrixWorld.compose(joint.p, joint.q, joint.s).premultiply(ROOT);
      const e = this.cats[b.slot * PER_CAT + 4]!; e.set(damp(e.x, lerp(0.09, 0.44, G.uNight.value), 3, dt), b.pose.lid, 0, 0);
    }
    this.bodies.sort(nearest); for (let i = 0; i < this.layers.length; i++) this.layers[i]!.fill(this.bodies, i, ORIGIN); this.contact.fill(this.bodies);
  }
  dispose(): void { this.root.removeFromParent(); for (const s of this.shared) s.dispose(); this.shared.length = this.layers.length = this.bodies.length = 0; }
}

// ---- in the world -----------------------------------------------------------------------------------------------
export class Cats {
  readonly colony: Colony; readonly ground: Ground; readonly sea: (x: number, z: number) => boolean; private readonly meshes = new CatMeshes(); private readonly walker: Walker = { x: 0, z: 0, speed: 0 }; private readonly scares: Scare[] = []; private readonly pool: Scare[] = [];
  constructor(net: RoadNetwork, homes: readonly { x: number; z: number; yaw: number }[], physics: Physics, blocked: (x: number, z: number) => boolean) {
    this.ground = (x, z, y) => World.surface(x, z, net, y); this.sea = (x, z) => coastField(x, z) > -0.5;
    // Dry land, off the carriageway, outside houses, and no wall, furniture or car in the way
    this.colony = new Colony(catHomes(net, homes), { height: this.ground, free: (x, y, z) => !this.sea(x, z) && net.fields(x, z)[0] > 0.2 && !blocked(x, z) && physics.capsuleFree(x, y, z, 0.2, 0.05) });
  }
  async load(add: (o: THREE.Object3D) => void): Promise<void> { await this.meshes.load(); add(this.meshes.root); }
  /** Drawn frames move the cats, as they do the birds. */
  frame(dt: number, time: number, cam: THREE.Vector3, player: { pos: THREE.Vector3; speed: number } | null, cars: Iterable<{ pos: THREE.Vector3; speed: number }>, seen: (x: number, z: number) => boolean): void {
    if (dt <= 0) return;
    this.scares.length = 0; let n = 0;
    for (const c of cars) if (Math.abs(c.speed) > 1) { const s = (this.pool[n++] ??= { x: 0, z: 0, r: 0 }); s.x = c.pos.x; s.z = c.pos.z; s.r = 4 + Math.abs(c.speed) * 0.8; /* a fast car is noticed earlier */ this.scares.push(s); }
    if (player) { this.walker.x = player.pos.x; this.walker.z = player.pos.z; this.walker.speed = Math.abs(player.speed); }
    this.colony.step(dt, cam.x, cam.z, player ? this.walker : null, this.scares, seen);
    this.meshes.update(this.colony.cats, dt, time, cam, this.ground);
  }
}
