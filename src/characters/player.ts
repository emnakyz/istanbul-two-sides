/** Player locomotion: camera-relative movement on a kinematic capsule with ground detection, jumping and recovery. */
import * as THREE from 'three';
import { GROUP, RAPIER, STEP, groups, type Physics } from '../physics/physics';
import { damp, dampAngle, clamp } from '../core/rng';
import { World } from '../world/world';
import { coastField } from '../world/plan';
import type { RoadNetwork } from '../world/roads';
import { CharacterView } from './characterView';

const PROBE = new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0);
const R = 0.28, HALF = 0.6, FEET = R + HALF, GAP = 0.02; // capsule 1.76 m; Rapier keeps it GAP above the ground
/** Rate at which he brakes after the key is released (1/s), and how many seconds of his speed he still slides from the next step on. */
const BRAKE = 12, SLIDE = STEP / (Math.exp(BRAKE * STEP) - 1);
export interface MoveInput { x: number; z: number; run: boolean; jump: boolean; walk: boolean }

export class Player {
  readonly body: RAPIER.RigidBody; readonly collider: RAPIER.Collider; private readonly ctrl: RAPIER.KinematicCharacterController;
  readonly pos = new THREE.Vector3(); private readonly prev = new THREE.Vector3(); readonly render = new THREE.Vector3();
  readonly vel = new THREE.Vector3(); readonly safe = new THREE.Vector3();
  yaw = 0; grounded = true; health = 100; frozen = false; private runTime = 0; private letGo = false; private readonly glide = new THREE.Vector2(); private air = 0; private jumpWait = 0; private landTime = 0; private fallFrom = 0; private stuck = 0; private inWalls = 0; private climb = 0; private climbTo = 0; private climbX = 0; private climbZ = 0;
  recoveries = 0; onRecover: (why: string) => void = () => undefined; onLand: (drop: number) => void = () => undefined;

  constructor(private readonly physics: Physics, readonly view: CharacterView, private readonly net: RoadNetwork) {
    const w = physics.world;
    this.body = w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    this.collider = w.createCollider(RAPIER.ColliderDesc.capsule(HALF, R).setTranslation(0, FEET, 0).setCollisionGroups(groups(GROUP.player, 0xffff)), this.body);
    this.ctrl = w.createCharacterController(GAP); this.ctrl.setUp({ x: 0, y: 1, z: 0 }); this.ctrl.enableAutostep(0.36, 0.12, false); this.ctrl.enableSnapToGround(0.32); this.ctrl.setMaxSlopeClimbAngle(0.86); this.ctrl.setMinSlopeSlideAngle(1.0);
    this.ctrl.setApplyImpulsesToDynamicBodies(true); this.ctrl.setCharacterMass(80);
    // A ray per point under the soles, no farther than a stair up and down; a low wall counts only as something he stands on. Without either the foot stays level with the body
    const top = (x: number, z: number, y: number, up: number, who: number): number => { const d = physics.ray(PROBE.set(x, y + up, z), DOWN, up + 0.4, who); return d > 0.01 && d < up + 0.4 ? y + up - d : -Infinity; };
    view.ground = (x, z, y) => { const g = top(x, z, y, 0.42, GROUP.ground), h = g > y - 0.04 ? g : Math.max(g, top(x, z, y, 0.05, GROUP.solid)); return h > -Infinity ? h : y; }; CharacterView.scene = { hero: view, ground: (x, z, y) => World.surface(x, z, net, y) };
  }
  teleport(x: number, z: number, yaw = this.yaw, y = World.surface(x, z, this.net)): void {
    this.pos.set(x, y + 0.03, z); this.prev.copy(this.pos); this.render.copy(this.pos); this.vel.set(0, 0, 0); this.yaw = yaw; this.safe.copy(this.pos); this.grounded = true; this.air = 0; this.fallFrom = this.pos.y;
    this.body.setTranslation(this.pos, true); this.body.setNextKinematicTranslation(this.pos); this.view.speed = 0;
  }
  setCollision(on: boolean): void { this.collider.setEnabled(on); }

  /** One fixed step. `camYaw` is the horizontal view direction. */
  step(i: MoveInput, camYaw: number): void {
    this.prev.copy(this.pos);
    if (this.frozen) { this.vel.set(0, 0, 0); return; }
    const mag = Math.hypot(i.x, i.z), moving = mag > 0.01, s = Math.sin(camYaw), c = Math.cos(camYaw);
    this.letGo = !moving;
    // i.z forward, i.x right; right of forward (s,c) is (-c, s)
    const wx = moving ? (s * i.z - c * i.x) / mag : 0, wz = moving ? (c * i.z + s * i.x) / mag : 0;
    this.runTime = i.run && moving ? this.runTime + STEP : 0;
    const full = !moving ? 0 : i.run ? clamp(3.2 + this.runTime * 2.6, 3.2, 5.9) : i.walk ? 1.0 : 1.75, top = full * Math.min(1, mag); // a stick pushed half way walks half as fast
    const acc = this.grounded ? (moving ? 9 : BRAKE) : 1.8;
    this.vel.x = damp(this.vel.x, wx * top, acc, STEP); this.vel.z = damp(this.vel.z, wz * top, acc, STEP);
    if (moving) this.yaw = dampAngle(this.yaw, Math.atan2(wx, wz), this.grounded ? 11 : 3, STEP);
    this.jumpWait -= STEP; this.landTime -= STEP;
    if (i.jump && this.grounded && this.jumpWait <= 0) { this.vel.y = 4.6; this.grounded = false; this.jumpWait = 0.75; this.air = 0.2; this.fallFrom = this.pos.y; this.view.setState('jump', { fade: 0.08, restart: true, rate: 1.5 }); }
    /* a pull on somebody who stands would slide him down the slope */ this.vel.y = this.grounded ? -Math.min(1.2, Math.hypot(this.vel.x, this.vel.z)) : Math.max(-38, this.vel.y - 13.5 * STEP);

    // Lifting the foot onto a kerb or stair: up first, then forward until the ground is underneath. Whoever turns round goes down again
    this.climb = moving && this.vel.y <= 0 && wx * this.climbX + wz * this.climbZ > 0.5 ? this.climb - STEP : 0; const lift = this.climb > 0;
    const want = { x: this.vel.x * STEP, y: lift ? clamp(this.climbTo - this.pos.y, 0, 2.6 * STEP) : this.vel.y * STEP, z: this.vel.z * STEP };
    if (lift || this.vel.y > 0) this.ctrl.disableSnapToGround(); else this.ctrl.enableSnapToGround(0.32);
    this.ctrl.computeColliderMovement(this.collider, want, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, groups(GROUP.player, GROUP.ground | GROUP.solid | GROUP.vehicle | GROUP.bounds | GROUP.npc));
    const m = this.ctrl.computedMovement(), ground = lift || this.ctrl.computedGrounded();
    if (![m.x, m.y, m.z].every(Number.isFinite)) { this.recover('NaN'); return; }
    this.pos.x += m.x; this.pos.y += m.y; this.pos.z += m.z;
    // Hitting a wall removes the blocked velocity, so the run animation stops against it
    const real = Math.hypot(m.x, m.z) / STEP, asked = Math.hypot(this.vel.x, this.vel.z);
    if (lift && this.pos.y > this.climbTo - 0.02 && this.physics.ray(PROBE.set(this.pos.x, this.pos.y + 0.1, this.pos.z), DOWN, 0.2, GROUP.ground | GROUP.solid) < 0.15) this.climb = 0;
    if (!lift && moving && this.grounded && this.vel.y <= 0 && real < top * 0.4) {
      const rise = 0.4 - this.physics.ray(PROBE.set(this.pos.x + wx * (R + 0.1), this.pos.y + 0.4, this.pos.z + wz * (R + 0.1)), DOWN, 0.4, GROUP.ground | GROUP.solid);
      if (rise > 0.03 && rise < 0.34 && this.physics.capsuleFree(this.pos.x + wx * 0.12, this.pos.y + rise + 0.03, this.pos.z + wz * 0.12, R * 0.95, HALF, this.body)) { this.climb = 0.45; this.climbTo = this.pos.y + rise + 0.03; this.climbX = wx; this.climbZ = wz; }
    }
    if (!lift && asked > 0.3 && real < asked * 0.55) { this.vel.x = damp(this.vel.x, m.x / STEP, 14, STEP); this.vel.z = damp(this.vel.z, m.z / STEP, 14, STEP); }
    if (this.vel.y > 0 && m.y < want.y * 0.3) this.vel.y = 0;

    if (ground && this.vel.y <= 0) {
      if (!this.grounded && this.air > 0.12) { const drop = this.fallFrom - this.pos.y; if (drop > 0.45) { this.view.setState('land', { fade: 0.09, restart: true, rate: 1.7 }); this.landTime = drop > 1.5 ? 0.42 : 0.2; } /* walking down stairs is no jump */ this.onLand(drop); }
      this.grounded = true; this.air = 0; this.fallFrom = this.pos.y;
    } else {
      this.air += STEP; this.fallFrom = Math.max(this.fallFrom, this.pos.y);
      if (this.air > 0.14 && this.grounded) this.grounded = false;
      if (!this.grounded && this.air > 0.45 && this.vel.y < -1 && this.view.current !== 'fall') this.view.setState('fall', { fade: 0.22 });
    }
    if (this.grounded && this.landTime <= 0 && ['land', 'fall', 'jump'].includes(this.view.current ?? '')) this.view.setState(null, { fade: 0.2 });
    this.body.setNextKinematicTranslation(this.pos);

    // Recovery: below the terrain, in the sea, embedded in a solid, or falling forever
    const floor = World.surface(this.pos.x, this.pos.z, this.net, this.pos.y);
    if (this.pos.y < Math.min(-1.1, floor - 1.2) || this.pos.y > 400) this.recover('water'); else if (this.pos.y < floor - 1.2 && coastField(this.pos.x, this.pos.z) < -1) this.recover('terrain'); else if (this.air > 6) this.recover('fall');
    this.inWalls++;
    if (this.inWalls >= 20) { this.inWalls = 0; const free = this.physics.capsuleFree(this.pos.x, this.pos.y, this.pos.z, R * 0.7, HALF * 0.8, this.body); this.stuck = free ? 0 : this.stuck + 1; if (free && this.grounded && this.pos.y > Math.min(0.4, floor - 0.3) && this.firm()) this.safe.copy(this.pos); if (this.stuck > 6) { this.stuck = 0; this.recover('stuck'); } }
  }
  /** Ground under the feet and 0.7 m around: the capsule also rests on an edge that the next step falls off. */
  private firm(): boolean { return [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]].every(([a, b]) => this.physics.ray(PROBE.set(this.pos.x + a!, this.pos.y + 0.5, this.pos.z + b!), DOWN, 1.1, GROUP.ground | GROUP.solid) < 1.05); }
  recover(why: string): void { this.recoveries++; const s = this.safe; this.teleport(s.x, s.z, this.yaw, s.y); this.view.setState(null); this.onRecover(why); }

  frame(alpha: number, dt: number): void {
    this.render.lerpVectors(this.prev, this.pos, alpha);
    this.view.speed = this.frozen ? this.view.speed : damp(this.view.speed, Math.hypot(this.vel.x, this.vel.z), 14, dt);
    if (!this.frozen) { this.view.root.position.copy(this.render); this.view.root.position.y -= GAP; this.view.root.rotation.set(0, this.yaw, 0); }
    this.view.glide = this.letGo && this.grounded && !this.frozen ? this.glide.set(this.pos.x - this.render.x + this.vel.x * SLIDE, this.pos.z - this.render.z + this.vel.z * SLIDE) : null; this.view.update(dt);
  }
  get speed(): number { return Math.hypot(this.vel.x, this.vel.z); }
}
