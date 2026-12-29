/** Physically simulated car: Rapier ray-cast suspension, power-limited engine, speed-sensitive steering, handbrake, lights and recovery. */
import * as THREE from 'three';
import { GROUP, RAPIER, STEP, groups, type Physics } from '../physics/physics';
import { clamp, damp, lerp } from '../core/rng';
import { coastField, heightAt } from '../world/plan';
import { along, offsetPose, roadY, type RoadNetwork } from '../world/roads';
import { WHEEL_RATIO } from './boarding';
import { WHEELS, type VehicleInfo, type VehicleLibrary, type VehicleRig } from './library';

export interface DriveInput { throttle: number; brake: number; steer: number; hand: boolean }
interface Tune { mass: number; power: number; force: number; top: number; steer: number; grip: number }
const TUNE: Record<string, Partial<Tune>> = { van: { mass: 1900, power: 82e3, top: 38 }, bus: { mass: 9500, power: 190e3, force: 24000, top: 25, steer: 0.5 }, minibus: { mass: 2600, top: 34 }, suv: { mass: 1700, power: 115e3 }, police: { power: 135e3, top: 52 }, oldsedan: { power: 62e3, top: 38 }, pickup: { mass: 1500, power: 74e3, top: 38 } };
const REST = 0.28, TRAVEL = 0.2, AXIS = new THREE.Vector3();
let serial = 1;

export class Vehicle {
  readonly uid = serial++; readonly info: VehicleInfo; readonly rig: VehicleRig; readonly body: RAPIER.RigidBody; readonly collider: RAPIER.Collider;
  private readonly ctrl: RAPIER.DynamicRayCastVehicleController; private readonly tune: Tune; private readonly hub: number;
  readonly pos = new THREE.Vector3(); readonly quat = new THREE.Quaternion(); private readonly pPos = new THREE.Vector3(); private readonly pQuat = new THREE.Quaternion();
  readonly rPos = new THREE.Vector3(); readonly rQuat = new THREE.Quaternion(); private readonly lin = new THREE.Vector3(); readonly fwd = new THREE.Vector3(0, 0, 1);
  /** Signed forward speed, m/s. */
  speed = 0; steer = 0; input: DriveInput = { throttle: 0, brake: 0, steer: 0, hand: true }; lights = false; health = 100; driver = false; braking = false; reversing = false;
  private spin = [0, 0, 0, 0]; private wheelY = [0, 0, 0, 0]; private flipped = 0; private readonly safe = { p: new THREE.Vector3(), yaw: 0 }; private safeT = 0; recoveries = 0; slip = 0; contacts = 4; sleepT = 0;
  onImpact: (dv: number) => void = () => undefined;

  constructor(private readonly physics: Physics, private readonly net: RoadNetwork, lib: VehicleLibrary, parent: THREE.Object3D, readonly id: string, readonly color: THREE.Color, x: number, z: number, yaw: number, y?: number) {
    const info = (this.info = lib.info[id]!), w = physics.world, t = (this.tune = { mass: 1350, power: 98e3, force: 6900, top: 46, steer: 0.6, grip: 1.75, ...TUNE[id] });
    this.rig = lib.rig(id, color); parent.add(this.rig.root);
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), r = info.wheelRadius; this.hub = info.wheels.FL[1];
    this.pos.set(x, (y ?? heightAt(x, z)) + 0.06, z); this.quat.copy(q); this.pPos.copy(this.pos); this.pQuat.copy(q); this.rPos.copy(this.pos); this.rQuat.copy(q); this.safe.p.copy(this.pos); this.safe.yaw = yaw;
    const I = t.mass / 12, hw = info.width / 2 - 0.12, hl = info.length / 2 - 0.05, clear = 0.24, hh = (info.height - clear) / 2;
    this.body = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(this.pos.x, this.pos.y, this.pos.z).setRotation(q).setCcdEnabled(true).setLinearDamping(0.02).setAngularDamping(0.7).setCanSleep(false)
      .setAdditionalMassProperties(t.mass, { x: 0, y: Math.min(0.42, info.height * 0.26), z: 0.05 }, { x: I * (info.length ** 2 + 1.2), y: I * (info.length ** 2 + info.width ** 2) * 0.95, z: I * (info.width ** 2 + 2.2) }, { x: 0, y: 0, z: 0, w: 1 }));
    const zc = (info.headlights[0]![2] + info.taillights[0]![2]) / 2;
    this.collider = w.createCollider(RAPIER.ColliderDesc.roundCuboid(hw - 0.1, hh - 0.1, hl - 0.1, 0.1).setTranslation(0, clear + hh, zc).setDensity(0).setFriction(0.25).setRestitution(0.12).setCollisionGroups(groups(GROUP.vehicle, 0xffff)), this.body);
    this.body.recomputeMassPropertiesFromColliders(); // mass is 0 until the first world step otherwise, and the suspension would divide by it (NaN → Rapier disables the body)
    this.ctrl = w.createVehicleController(this.body); this.ctrl.indexUpAxis = 1; this.ctrl.setIndexForwardAxis = 2;
    WHEELS.forEach((k, i) => {
      const c = info.wheels[k]; this.ctrl.addWheel({ x: c[0], y: c[1] + REST - 0.03, z: c[2] }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, REST, r);
      this.ctrl.setWheelSuspensionStiffness(i, 38); this.ctrl.setWheelSuspensionCompression(i, 3.4); this.ctrl.setWheelSuspensionRelaxation(i, 4.4); this.ctrl.setWheelMaxSuspensionTravel(i, TRAVEL); this.ctrl.setWheelMaxSuspensionForce(i, t.mass * 32); this.ctrl.setWheelFrictionSlip(i, t.grip); this.ctrl.setWheelSideFrictionStiffness(i, 1); this.wheelY[i] = c[1];
    });
  }
  get yaw(): number { this.fwd.set(0, 0, 1).applyQuaternion(this.quat); return Math.atan2(this.fwd.x, this.fwd.z); }
  get kmh(): number { return Math.abs(this.speed) * 3.6; }

  /** Kept in place while the ground below it is not loaded. */
  set asleep(on: boolean) { if (on === this.body.isEnabled()) this.body.setEnabled(!on); }
  get asleep(): boolean { return !this.body.isEnabled(); }
  /** Before world.step(). */
  preStep(): void {
    if (this.asleep) return;
    const c = this.ctrl, t = this.tune, i = this.input, v = this.speed, av = Math.abs(v); this.pPos.copy(this.pos); this.pQuat.copy(this.quat);
    // S brakes while rolling forward and reverses from standstill; W does the opposite
    let drive = 0, brake = 0;
    if (i.throttle > 0) { if (v < -0.8) brake = i.throttle; else drive = i.throttle; }
    if (i.brake > 0) { if (v > 0.8) brake = Math.max(brake, i.brake); else drive = -i.brake; }
    this.reversing = drive < 0; this.braking = brake > 0 || (i.hand && av > 0.5);
    const limit = drive < 0 ? 11 : t.top, hp = this.health < 25 ? 0.55 : 1;
    let F = drive * Math.min(t.force, (t.power * hp) / Math.max(av, 1)) * (drive < 0 ? 0.6 : 1); if (av > limit * 0.94) F *= clamp((limit - av) / (limit * 0.06), 0, 1);
    F -= Math.sign(v) * (0.46 * v * v + (av > 0.3 ? t.mass * 0.14 : 0)); // air + rolling resistance
    if (!drive && !brake && av > 0.4) F -= Math.sign(v) * t.mass * 0.42; // engine braking
    const hold = !drive && av < 0.45, hand = i.hand, maxB = t.mass * STEP * 9.2, max = lerp(t.steer, 0.085, clamp(av / 34, 0, 1) ** 0.62);
    const target = i.steer * max, rate = Math.abs(target) < Math.abs(this.steer) || Math.sign(target) !== Math.sign(this.steer) ? 5.5 : 3.1; this.steer += clamp(target - this.steer, -rate * STEP, rate * STEP);
    for (let w = 0; w < 4; w++) {
      const front = w < 2; c.setWheelSteering(w, front ? this.steer : 0);
      let b = brake * maxB * (front ? 0.31 : 0.19); if (hold) b = Math.max(b, maxB * 0.25); if (hand && !front) b = Math.max(b, maxB * 0.3); c.setWheelBrake(w, b);
      c.setWheelEngineForce(w, b > 0 ? 0 : F * 0.25); // Rapier ignores a wheel's brake while it has any engine force, and F always contains drag
      c.setWheelFrictionSlip(w, t.grip * (front ? 1 : hand && av > 4 ? 0.52 : 1.06)); c.setWheelSideFrictionStiffness(w, front ? 1 : hand && av > 4 ? 0.55 : 1);
    }
    c.updateVehicle(STEP, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, groups(GROUP.vehicle, GROUP.ground | GROUP.solid));
    // Mild yaw damping keeps slides catchable; roll assist prevents tipping on kerbs
    // The character controller pushes dynamic bodies between two steps: a person must not move a parked car; a hit by another car happens inside the step and still does
    if (hand && !this.driver && this.contacts >= 2 && Math.hypot(this.lin.x, this.lin.z) < 0.3) { const l = this.body.linvel(), w = this.body.angvel(); if (Math.hypot(l.x, l.z) < 1.5) { this.body.setLinvel({ x: 0, y: l.y, z: 0 }, true); this.body.setAngvel({ x: w.x, y: 0, z: w.z }, true); } }
    const a = this.body.angvel(), g = this.contacts; if (g >= 2) this.body.setAngvel({ x: a.x * 0.985, y: a.y * (hand ? 0.996 : 0.985), z: a.z * 0.985 }, true);
  }
  /** After world.step(). */
  postStep(): void {
    if (this.asleep) { this.pPos.copy(this.pos); this.pQuat.copy(this.quat); return; }
    const p = this.body.translation(), q = this.body.rotation(), v = this.body.linvel(), before = Math.hypot(this.lin.x, this.lin.z);
    if (![p.x, p.y, p.z, q.w, v.x, v.y, v.z].every(Number.isFinite) || Math.hypot(v.x, v.y, v.z) > 120) { this.recover(); return; }
    this.pos.set(p.x, p.y, p.z); this.quat.set(q.x, q.y, q.z, q.w); const dv = Math.hypot(v.x - this.lin.x, v.z - this.lin.z); this.lin.set(v.x, v.y, v.z);
    if (dv > 2.2 && before > 1) { this.health = Math.max(5, this.health - (dv - 2) * 2.4); this.onImpact(dv); }
    this.fwd.set(0, 0, 1).applyQuaternion(this.quat); this.speed = this.lin.dot(this.fwd); const side = Math.hypot(this.lin.x, this.lin.z) ** 2 - this.speed ** 2; this.slip = Math.sqrt(Math.max(0, side));
    this.contacts = 0; for (let i = 0; i < 4; i++) { const c = this.ctrl.wheelIsInContact(i); if (c) this.contacts++; const l = this.ctrl.wheelSuspensionLength(i) ?? REST; this.wheelY[i] = damp(this.wheelY[i]!, this.hub + REST - 0.03 - clamp(l, REST - TRAVEL, REST + 0.1), 30, STEP); const lock = this.input.hand && i > 1 && Math.abs(this.speed) > 0.3; if (!lock) this.spin[i] = (this.spin[i]! + (this.speed / this.info.wheelRadius) * STEP) % (Math.PI * 2); }
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.quat).y;
    this.flipped = up < 0.35 && Math.abs(this.speed) < 2 ? this.flipped + STEP : 0; if (this.flipped > 2.5 || ((this.pos.y < -0.7 || (this.pos.y < heightAt(this.pos.x, this.pos.z) - 2.5 && coastField(this.pos.x, this.pos.z) < -1)) && !this.net.tunnelAt(this.pos.x, this.pos.z, this.pos.y))) { this.recover(); return; }
    this.safeT += STEP; if (this.safeT > 0.5 && this.contacts === 4 && up > 0.9 && (this.net.fields(this.pos.x, this.pos.z)[0] < 1 || this.net.deckAt(this.pos.x, this.pos.z) !== null)) { this.safeT = 0; this.safe.p.copy(this.pos); this.safe.yaw = this.yaw; }
  }
  /** Puts the car upright on the nearest carriageway (manual R, overturned, or in the sea). */
  recover(toRoad = false): void {
    this.recoveries++; let x = this.safe.p.x, y: number | undefined = this.safe.p.y, z = this.safe.p.z, yaw = this.safe.yaw;
    if (toRoad || !Number.isFinite(x) || !this.fits(x, y, z, yaw)) {
      // Never into another car: both would be stuck for good. The nearest free place in the own lane, then in the oncoming one
      const n = this.net.nearest(this.pos.x, this.pos.z, this.pos.y, true), { edge: e } = n, q = along(e, n.s), own = Math.sin(this.yaw) * q.tx + Math.cos(this.yaw) * q.tz >= 0 ? 1 : -1; let found = false;
      for (const [k, dir] of [...Array.from({ length: 21 }, (_, i) => [i, own]), ...Array.from({ length: 21 }, (_, i) => [i, -own]), [0, own]] as [number, 1 | -1][]) {
        const s = clamp(n.s + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 5 * dir, e.trimA + 4, e.len - e.trimB - 4), p = along(e, s), o = offsetPose(p, dir * (e.road.median / 2 + e.road.laneW / 2)); [x, z] = o; y = roadY(e, s, x, z); yaw = Math.atan2(p.tx * dir, p.tz * dir); if ((found = this.fits(x, y, z, yaw))) break;
      }
      if (!found) console.info('No free place on the road for the car');
    }
    this.set(x, z, yaw, y);
  }
  /** Nothing solid and no other car where this one would stand. */
  private fits(x: number, y: number, z: number, yaw: number): boolean { const r = this.info.width / 2, d = this.info.length / 2 + 0.3 - r; return [-1, 0, 1].every((k) => this.physics.capsuleFree(x + Math.sin(yaw) * d * k, y, z + Math.cos(yaw) * d * k, r, 0.2, this.body)); }
  set(x: number, z: number, yaw: number, y = heightAt(x, z)): void {
    this.pos.set(x, y + 0.12, z); this.quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw); this.pPos.copy(this.pos); this.pQuat.copy(this.quat); this.body.setTranslation(this.pos, true); this.body.setRotation(this.quat, true); this.body.setLinvel({ x: 0, y: 0, z: 0 }, true); this.body.setAngvel({ x: 0, y: 0, z: 0 }, true); this.lin.set(0, 0, 0); this.speed = 0; this.flipped = 0; this.steer = 0;
  }
  frame(alpha: number, night: number): void {
    this.rPos.lerpVectors(this.pPos, this.pos, alpha); this.rQuat.slerpQuaternions(this.pQuat, this.quat, alpha); const r = this.rig; r.root.position.copy(this.rPos); r.root.quaternion.copy(this.rQuat);
    WHEELS.forEach((k, i) => { const w = r.wheels[i]!, c = this.info.wheels[k]; w.position.set(c[0], this.wheelY[i]!, c[2]); w.rotation.set(this.spin[i]!, i < 2 ? this.steer : 0, 0, 'YXZ'); });
    r.steering?.quaternion.setFromAxisAngle(AXIS.set(...this.info.wheel.axis), this.steer * WHEEL_RATIO);
    const on = this.lights; for (const m of r.head) m.emissiveIntensity = on ? 5 : 0; for (const m of r.tail) m.emissiveIntensity = this.driver && this.braking ? 5 : on ? 1.2 + night * 0.4 : 0;
  }
  /** Vehicle-space point to world (rendered pose). */
  toWorld(p: readonly [number, number, number], out: THREE.Vector3): THREE.Vector3 { return out.set(...p).applyQuaternion(this.rQuat).add(this.rPos); }
  dispose(): void { this.physics.world.removeVehicleController(this.ctrl); this.physics.world.removeRigidBody(this.body); this.rig.dispose(); }
}
