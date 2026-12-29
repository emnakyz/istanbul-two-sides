/** Per-type instanced rendering with CPU distance + frustum culling and two detail levels. One draw call per mesh part. */
import * as THREE from 'three';
import { smoothstep } from '../core/rng';

export interface Part { geometry: THREE.BufferGeometry; material: THREE.Material; }
/** Flattens a GLB into parts with baked transforms, merging nothing so that materials stay separate. */
export function partsOf(root: THREE.Object3D, filter: (m: THREE.Mesh) => boolean = () => true): Part[] {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), out: Part[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !filter(m)) return;
    const g = m.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    out.push({ geometry: g, material: Array.isArray(m.material) ? m.material[0]! : m.material });
  });
  return out;
}

/** Instances of one map chunk, culled together. */
export interface Group { items: Instance[]; x: number; y: number; z: number; r: number }
export interface Instance { matrix: THREE.Matrix4; x: number; y: number; z: number; r: number; tints?: Record<string, THREE.Color>; hidden?: boolean; }
const sphere = new THREE.Sphere(), frustum = new THREE.Frustum(), pv = new THREE.Matrix4();
/** Shadow materials without and with instance colours: three.js looks the program up again whenever one material changes between kinds of meshes. */
const DEPTH = [new THREE.MeshDepthMaterial(), new THREE.MeshDepthMaterial()] as const;
/** Bounds of the near and far instances of this frame, so that a shadow cascade can skip the whole set. */
const BOX = [new THREE.Box3(), new THREE.Box3()] as const, AT = new THREE.Vector3();
export class InstancePool {
  readonly items: Instance[] = [];
  private readonly chunks = new Map<string, Group>(); private total = 0;
  private near: THREE.InstancedMesh[] = []; private far: THREE.InstancedMesh[] = [];
  private cap = 0;
  visible = 0;
  constructor(readonly name: string, private readonly parent: THREE.Object3D, private readonly lod0: Part[], private readonly lod1: Part[] | null,
    private readonly opt: { maxDist: number; lodDist?: number; cast?: boolean; castFar?: boolean; /** Name of the per-instance colour channel a material uses, if any. */ tint?: (m: THREE.Material) => string | null; shadowDist?: number }) {}

  add(matrix: THREE.Matrix4, radius: number, tints?: Record<string, THREE.Color>): Instance {
    const e = matrix.elements, it: Instance = { matrix, x: e[12]!, y: e[13]!, z: e[14]!, r: radius, tints };
    this.items.push(it); return it;
  }
  remove(it: Instance): void { const i = this.items.indexOf(it); if (i >= 0) this.items.splice(i, 1); }
  addGroup(key: string, items: Instance[]): void {
    let x = 0, y = 0, z = 0, r = 0; for (const i of items) { x += i.x / items.length; y += i.y / items.length; z += i.z / items.length; } for (const i of items) r = Math.max(r, Math.hypot(i.x - x, i.y - y, i.z - z) + i.r * 1.5);
    this.chunks.set(key, { items, x, y, z, r }); this.total += items.length;
  }
  removeGroup(key: string): void { const g = this.chunks.get(key); if (g) { this.total -= g.items.length; this.chunks.delete(key); } }
  /** Call after moving an instance matrix. */
  static touch(it: Instance): void { const e = it.matrix.elements; it.x = e[12]!; it.y = e[13]!; it.z = e[14]!; }

  private ensure(): void {
    const n = this.items.length + this.total; if (n <= this.cap && this.near.length) return;
    this.cap = Math.max(4, Math.ceil(n * 1.3));
    for (const m of [...this.near, ...this.far]) { this.parent.remove(m); m.dispose(); }
    const mk = (cast: boolean) => (p: Part): THREE.InstancedMesh => {
      const m = new THREE.InstancedMesh(p.geometry, p.material, this.cap);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.boundingSphere = new THREE.Sphere(); m.receiveShadow = true;
      m.castShadow = cast && !(p.material as THREE.MeshStandardMaterial).transparent && !/^(plate|taillight|headlight|indicator|reflector|seats)$/.test(p.material.name); m.name = this.name; m.count = 0; m.matrixAutoUpdate = false; if (!p.material.alphaTest) m.customDepthMaterial = DEPTH[this.opt.tint?.(p.material) ? 1 : 0];
      const tint = this.opt.tint?.(p.material); m.userData.tint = tint;
      if (tint) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 3).fill(1), 3);
      this.parent.add(m); return m;
    };
    // Beyond lodDist: lighter geometry when available, and no shadow casting for small furniture.
    this.near = this.lod0.map(mk(this.opt.cast ?? true)); this.far = (this.lod1 ?? this.lod0).map(mk(this.opt.castFar ?? false));
  }
  /** `top`: nothing above this height is drawn (the streets over a tunnel). */
  update(cam: THREE.Camera, fr: THREE.Frustum, scale = 1, top = Infinity): void {
    this.ensure();
    const cx = cam.matrixWorld.elements[12]!, cz = cam.matrixWorld.elements[14]!, max = this.opt.maxDist * scale, lod = (this.opt.lodDist ?? 60) * scale, sh = this.opt.shadowDist ?? 45;
    let a = 0, b = 0, reach = 0; BOX[0].makeEmpty(); BOX[1].makeEmpty();
    const run = (items: readonly Instance[]): void => { for (const it of items) {
      if (it.hidden || it.y > top) continue;
      const d = Math.hypot(it.x - cx, it.z - cz) - it.r;
      if (d > max) continue;
      if (d > sh) { sphere.center.set(it.x, it.y + it.r * 0.5, it.z); sphere.radius = it.r * 1.25; if (!fr.intersectsSphere(sphere)) continue; }
      const set = d < lod ? this.near : this.far, i = d < lod ? a++ : b++; BOX[d < lod ? 0 : 1].expandByPoint(AT.set(it.x, it.y, it.z)); if (it.r > reach) reach = it.r;
      for (const m of set) { it.matrix.toArray(m.instanceMatrix.array, i * 16); if (m.instanceColor) it.tints?.[m.userData.tint as string]?.toArray(m.instanceColor.array, i * 3); }
    } };
    run(this.items);
    for (const g of this.chunks.values()) { const d = Math.hypot(g.x - cx, g.z - cz) - g.r; if (d > max) continue; if (d > sh) { sphere.center.set(g.x, g.y, g.z); sphere.radius = g.r; if (!fr.intersectsSphere(sphere)) continue; } run(g.items); }
    for (const [set, n, box] of [[this.near, a, BOX[0]], [this.far, b, BOX[1]]] as const) for (const m of set) {
      m.count = n; m.visible = n > 0; if (!n) continue; box.getBoundingSphere(m.boundingSphere!).radius += reach * 2;
      m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) { m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, n * 3); m.instanceColor.needsUpdate = true; }
    }
    this.visible = a + b;
  }
  dispose(): void { for (const m of [...this.near, ...this.far]) { this.parent.remove(m); m.dispose(); } }
}
export function cameraFrustum(cam: THREE.Camera): THREE.Frustum {
  return frustum.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
}
/** Street trees are pruned: away from the trunk nothing hangs lower than 2.2 m, so that nobody walks with branches in the face. */
const pruned = new WeakSet<object>();
export function raiseCrown(g: THREE.BufferGeometry): void {
  const p = g.getAttribute('position'); if (pruned.has(p)) return; pruned.add(p); /* parts may share their points */ const low = 0.7, top = 3.4, head = 2.2;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), r = Math.hypot(p.getX(i), p.getZ(i)); if (y >= top || r < 0.25) continue; const to = head + (Math.max(0, y - low) * (top - head)) / (top - low); if (to > y) p.setY(i, y + (to - y) * smoothstep(0.25, 0.9, r)); }
}
