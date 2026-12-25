/** Rapier wrapper: fixed-step world, collision groups, static geometry, queries and the F4 debug view. */
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { BoxCollider } from '../world/buildings';
import { WALLS, heightAt } from '../world/plan';

export { RAPIER };
export const STEP = 1 / 60;
/** Membership bits. */
export const GROUP = { ground: 1, solid: 2, player: 4, vehicle: 8, npc: 16, bounds: 32, camera: 64 } as const;
export const groups = (member: number, filter: number): number => ((member << 16) | filter) >>> 0;
const ALL = 0xffff;

export class Physics {
  readonly world: RAPIER.World;
  private readonly debug: THREE.LineSegments;
  private readonly ball = new RAPIER.Ball(0.22);
  debugOn = false;

  private constructor() {
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 }); this.world.timestep = STEP;
    this.debug = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, opacity: 0.6 }));
    this.debug.frustumCulled = false; this.debug.visible = false; this.debug.renderOrder = 2000; this.debug.name = 'physics-debug';
  }
  static async create(): Promise<Physics> { await RAPIER.init(); return new Physics(); }
  get debugMesh(): THREE.Object3D { return this.debug; }
  get bodies(): number { return this.world.bodies.len(); }

  addMesh(v: Float32Array, i: Uint32Array): RAPIER.Collider {
    return this.world.createCollider(RAPIER.ColliderDesc.trimesh(v, i, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES).setFriction(1).setCollisionGroups(groups(GROUP.ground, ALL)));
  }
  addLimits(): void {
    // Invisible walls along the land side of the playable area; the sea needs none
    for (const w of WALLS) for (let i = 0; i + 1 < w.length; i++) {
      const a = w[i]!, b = w[i + 1]!, x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(0.5, 60, Math.hypot(b[0] - a[0], b[1] - a[1]) / 2 + 0.4).setTranslation(x, heightAt(x, z) + 40, z).setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }).setFriction(0).setCollisionGroups(groups(GROUP.bounds, GROUP.player | GROUP.vehicle)));
    }
  }
  addBox(b: BoxCollider): RAPIER.Collider {
      const s = Math.sin(b.yaw / 2), c = Math.cos(b.yaw / 2), ground = b.tag === 'platform' || b.tag === 'median';
      const d = RAPIER.ColliderDesc.cuboid(b.hx, b.hy, b.hz).setTranslation(b.x, b.y, b.z).setRotation({ x: 0, y: s, z: 0, w: c }).setFriction(ground ? 1 : 0.3).setRestitution(0.05)
        .setCollisionGroups(groups(b.tag === 'invisible' ? GROUP.bounds : ground ? GROUP.ground : GROUP.solid, ALL));
      return this.world.createCollider(d);
  }
  step(): void { this.world.step(); }

  /** Distance along dir (unit) until something is hit, or max. */
  ray(o: THREE.Vector3, dir: THREE.Vector3, max: number, filter: number, exclude?: RAPIER.RigidBody): number {
    const h = this.world.castRay(new RAPIER.Ray(o, dir), max, true, undefined, groups(ALL, filter), undefined, exclude);
    return h ? h.timeOfImpact : max;
  }
  /** Sphere sweep for the camera. */
  sweep(o: THREE.Vector3, dir: THREE.Vector3, max: number, exclude?: RAPIER.RigidBody): number {
    const h = this.world.castShape(o, { x: 0, y: 0, z: 0, w: 1 }, dir, this.ball, 0, max, true, undefined, groups(GROUP.camera, GROUP.ground | GROUP.solid | GROUP.vehicle), undefined, exclude);
    return h ? h.time_of_impact : max;
  }
  /** True when a standing capsule fits at the point (feet position). */
  capsuleFree(x: number, y: number, z: number, r = 0.3, half = 0.55, exclude?: RAPIER.RigidBody): boolean {
    return this.world.intersectionWithShape({ x, y: y + r + half + 0.12, z }, { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Capsule(half, r), undefined, groups(ALL, GROUP.solid | GROUP.vehicle | GROUP.bounds), undefined, exclude) === null;
  }
  updateDebug(cam: THREE.Vector3): void {
    this.debug.visible = this.debugOn; if (!this.debugOn) return;
    const { vertices, colors } = this.world.debugRender(), v: number[] = [], c: number[] = [];
    // Only nearby lines: the full district is millions of segments.
    for (let i = 0; i < vertices.length; i += 6) { if (Math.abs(vertices[i]! - cam.x) > 40 || Math.abs(vertices[i + 2]! - cam.z) > 40) continue; for (let k = 0; k < 6; k++) v.push(vertices[i + k]!); for (const o of [0, 4]) c.push(colors[(i / 3) * 4 + o]!, colors[(i / 3) * 4 + o + 1]!, colors[(i / 3) * 4 + o + 2]!); }
    const g = this.debug.geometry; g.dispose(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  }
}
