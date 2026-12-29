/** Vehicle models: metadata, instanced fleet pools (parked + traffic) and unique rigs for driven cars. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { asset } from '../assets/loader';
import { InstancePool, partsOf, type Instance, type Part } from '../world/instances';
import { G, patch, plain } from '../rendering/materials';
import { plateMaterial, plateOf, plateTint, setPlate } from './plates';

export type P3 = [number, number, number];
export interface VehicleInfo { name: string; length: number; width: number; height: number; wheelRadius: number; wheelWidth: number; wheels: Record<'FL' | 'FR' | 'RL' | 'RR', P3>; seat: P3; steering: P3; headlights: P3[]; taillights: P3[]; /** Underside of the roof over the seat, cabin floor, front wall of the footwell. */ roof: number; floor: number; bulkhead?: number; /** Back rest angle, degrees. */ recline?: number; wheel: { axis: P3; r: number }; doors: DoorInfo[]; door?: P3; tris: number; hero?: boolean; lod1?: boolean; mid?: boolean }
/** `open`: signed full angle about +Y in degrees. `handle` outside, `pull` inside, both on the closed door; top, bottom, front and rear of the opening. */
export interface DoorInfo { node: string; hinge: P3; open: number; handle: P3; pull: P3; bottom: number; top: number; front: number; rear: number }
export const WHEELS = ['FL', 'FR', 'RL', 'RR'] as const;
const BASE = 'models/vehicles/';
const LIVERY = new Set(['taxi', 'police', 'bus', 'van', 'minibus', 'tram']);
/** Weighted like a real Turkish street: white, greys, black dominate. */
export const PAINTS = [0xe9e9e6, 0xe9e9e6, 0xe4e5e4, 0x9a9da1, 0x6d7175, 0x33363a, 0x131416, 0x1b1c1f, 0x7e1518, 0x1f3a63, 0x2f4a6d, 0x8c7f6a, 0x4d1f22];

const CLOTH = [0x2c3b57, 0x74332c, 0x9a9890, 0x34503a, 0x1d1e22];

export interface FleetCar { id: string; info: VehicleInfo; body: Instance; wheels: Instance[]; color: THREE.Color; spin: number; steer: number; pos: THREE.Vector3; quat: THREE.Quaternion; driver?: Instance }
const M = new THREE.Matrix4(), W = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);

export class VehicleLibrary {
  info: Record<string, VehicleInfo> = {};
  private readonly scenes = new Map<string, THREE.Object3D>();
  private readonly pools = new Map<string, { body: InstancePool; wheel: InstancePool }>();
  readonly root = new THREE.Group(); private drivers!: InstancePool;

  async load(): Promise<void> {
    this.info = await asset.json<Record<string, VehicleInfo>>(BASE + 'vehicles.json'); this.root.name = 'fleet';
    this.drivers = new InstancePool('drivers', this.root, this.shared(partsOf((await asset.gltf(BASE + 'driver.glb')).scene)), null, { maxDist: 40, lodDist: 40, cast: false, tint: (m) => (m.name === 'cloth' ? 'cloth' : null) });
    await Promise.all(Object.keys(this.info).map(async (id) => {
      const inf = this.info[id]!, scene = (await asset.gltf(`${BASE}${id}.glb`)).scene; this.scenes.set(id, scene);
      const src = id === 'sedan' && inf.mid ? (await asset.gltf(`${BASE}sedan_mid.glb`)).scene : scene, lod = inf.lod1 ? (await asset.gltf(`${BASE}${id}_lod1.glb`)).scene : null;
      const isWheel = (m: THREE.Object3D): boolean => { for (let o: THREE.Object3D | null = m; o; o = o.parent) if (/^wheel_/.test(o.name)) return true; return false; };
      const bodyParts = this.shared(byMaterial(partsOf(src, (m) => !isWheel(m)))), wheelNode = src.getObjectByName('wheel_FL')!; wheelNode.updateMatrixWorld(true);
      const holder = new THREE.Group(); const w = wheelNode.clone(); w.position.set(0, 0, 0); w.rotation.set(0, 0, 0); holder.add(w); const wheelParts = this.shared(partsOf(holder));
      const tint = (m: THREE.Material): string | null => (m.name === 'paint' || m.name === 'taillight' || m.name === 'headlight' || m.name === 'plate' ? m.name : null);
      this.pools.set(id, { body: new InstancePool(`veh:${id}`, this.root, bodyParts, lod ? this.shared(partsOf(lod)) : null, { maxDist: 330, lodDist: 46, tint, castFar: lod !== null, shadowDist: 30 }), wheel: new InstancePool(`wheel:${id}`, this.root, wheelParts, null, { maxDist: 46, lodDist: 30, shadowDist: 24 }) });
    }));
  }
  /** One tuned copy per source material, shared by all instances. */
  private readonly tuned = new Map<THREE.Material, THREE.Material>();
  private shared(parts: Part[]): Part[] {
    for (const p of parts) {
      let m = this.tuned.get(p.material) as THREE.MeshStandardMaterial | undefined;
      if (!m) { m = tuneMaterial(p.material as THREE.MeshStandardMaterial, true); this.tuned.set(p.material, m); }
      p.material = m;
    }
    return parts;
  }
  color(id: string, seed: number): THREE.Color { const c = new THREE.Color(LIVERY.has(id) ? 0xffffff : PAINTS[Math.floor(seed * PAINTS.length) % PAINTS.length]!); plateOf(id, c, seed); return c; }

  addCar(id: string, color: THREE.Color): FleetCar {
    const p = this.pools.get(id), info = this.info[id]; if (!p || !info) throw new Error(`unknown vehicle ${id}`);
    const body = p.body.add(new THREE.Matrix4(), info.length * 0.55, { paint: color, plate: plateTint(plateOf(id, color)), taillight: new THREE.Color(0, 0, 0), headlight: new THREE.Color(0, 0, 0) });
    return { id, info, body, wheels: WHEELS.map(() => p.wheel.add(new THREE.Matrix4(), 0.6)), color, spin: 0, steer: 0, pos: new THREE.Vector3(), quat: new THREE.Quaternion() };
  }
  /** Tint of the lights: red channel = brake (in front: lights on), green channel = lights on, blue channel = also by day, in a tunnel. Parked cars are dark. */
  setBrake(c: FleetCar, on: boolean, dark = false): void { const b = dark ? 1 : 0; c.body.tints!.taillight!.setRGB(on ? 3.3 : 0, 1, b); c.body.tints!.headlight!.setRGB(1, 1, b); }
  /** Seats a light figure behind the wheel of a fleet car, drawn within 40 m. */
  setDriver(c: FleetCar, on: boolean): void {
    if (on === !!c.driver) return; if (!on) { this.drivers.remove(c.driver!); c.driver = undefined; return; }
    c.driver = this.drivers.add(new THREE.Matrix4(), 0.6, { cloth: new THREE.Color(c.id === 'police' ? 0x18233f : CLOTH[Math.floor(Math.random() * CLOTH.length)]!) }); c.driver.hidden = c.body.hidden; this.place(c);
  }
  removeCar(c: FleetCar): void { this.setDriver(c, false); const p = this.pools.get(c.id)!; p.body.remove(c.body); for (const w of c.wheels) p.wheel.remove(w); }
  setHidden(c: FleetCar, h: boolean): void { c.body.hidden = h; for (const w of c.wheels) w.hidden = h; if (c.driver) c.driver.hidden = h; }
  /** Pushes pos/quat/spin/steer into the instance matrices. */
  place(c: FleetCar): void {
    c.body.matrix.compose(c.pos, c.quat, ONE); InstancePool.touch(c.body); if (c.driver) { c.driver.matrix.multiplyMatrices(c.body.matrix, M.makeTranslation(...c.info.seat)); InstancePool.touch(c.driver); }
    WHEELS.forEach((k, i) => { const w = c.info.wheels[k], right = i % 2 === 1; E.set(right ? -c.spin : c.spin, (i < 2 ? c.steer : 0) + (right ? Math.PI : 0), 0, 'YXZ'); W.compose(V.set(...w), Q.setFromEuler(E), ONE); M.multiplyMatrices(c.body.matrix, W); c.wheels[i]!.matrix.copy(M); InstancePool.touch(c.wheels[i]!); });
  }
  update(cam: THREE.Camera, fr: THREE.Frustum, top?: number): void { for (const p of this.pools.values()) { p.body.update(cam, fr, 1, top); p.wheel.update(cam, fr, 1, top); } this.drivers.update(cam, fr, 1, top); }

  private readonly free = new Map<string, VehicleRig[]>();
  /** Called once for every new rig, so its materials join the shadow system. */ onRig: (r: VehicleRig) => void = () => undefined;
  /** Independent model for a physically simulated car. Rigs are recycled: no shader or memory churn when cars wake up. */
  rig(id: string, color: THREE.Color): VehicleRig {
    const old = this.free.get(id)?.pop(); if (old) { old.paint(color); for (const d of old.doors) d.rotation.y = 0; return old; }
    const s = this.scenes.get(id)!.clone(true), own = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    s.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const src = m.material as THREE.MeshStandardMaterial; let q = own.get(src); if (!q) { q = tuneMaterial(src, false); own.set(src, q); } m.material = q; m.castShadow = !q.transparent; m.receiveShadow = true; });
    const find = (n: string): THREE.MeshStandardMaterial[] => [...own.values()].filter((m) => m.name === n);
    const paint = (c: THREE.Color): void => { if (!LIVERY.has(id)) for (const m of find('paint')) m.color.copy(c); for (const m of find('plate')) setPlate(m, plateOf(id, c)); }; paint(color);
    const r: VehicleRig = { root: s, paint, wheels: WHEELS.map((k) => s.getObjectByName(`wheel_${k}`)!), steering: s.getObjectByName('steering_wheel') ?? null, doors: this.info[id]!.doors.map((d) => s.getObjectByName(d.node)!), head: find('headlight'), tail: find('taillight'), dispose: () => { s.removeFromParent(); const l = this.free.get(id); if (l) l.push(r); else this.free.set(id, [r]); } };
    this.onRig(r); return r;
  }
}
export interface VehicleRig { root: THREE.Object3D; wheels: THREE.Object3D[]; steering: THREE.Object3D | null; /** In the order of `info.doors`, turned about +Y. */ doors: THREE.Object3D[]; head: THREE.MeshStandardMaterial[]; tail: THREE.MeshStandardMaterial[]; paint(c: THREE.Color): void; dispose(): void }

/** Closed doors and the steering wheel join the body of fleet cars: one draw call per material. */
function byMaterial(parts: Part[]): Part[] {
  const m = new Map<THREE.Material, THREE.BufferGeometry[]>(); for (const p of parts) { const l = m.get(p.material); if (l) l.push(p.geometry); else m.set(p.material, [p.geometry]); }
  return [...m].map(([material, l]) => { const same = l.reduce<string[]>((a, g) => a.filter((n) => n in g.attributes), Object.keys(l[0]!.attributes)); for (const g of l) for (const n of Object.keys(g.attributes)) if (!same.includes(n)) g.deleteAttribute(n); return { material, geometry: l.length > 1 ? mergeGeometries(l) : l[0]! }; });
}
function tuneMaterial(src: THREE.MeshStandardMaterial, fleet: boolean): THREE.MeshStandardMaterial {
  let m = plain(src); if (m === src) m = src.clone();
  if (src.name === 'paint' && !fleet) { const p = new THREE.MeshPhysicalMaterial(); THREE.MeshStandardMaterial.prototype.copy.call(p, src); m = p; }
  m.name = src.name;
  if (src.name === 'paint') { m.metalness = Math.min(m.metalness, 0.35); m.roughness = 0.34; m.envMapIntensity = 1.25; const p = m as THREE.MeshPhysicalMaterial; if (p.isMeshPhysicalMaterial) { p.clearcoat = 1; p.clearcoatRoughness = 0.04; } }
  if (src.name === 'plate') plateMaterial(m, fleet);
  if (src.name === 'glass') { m.roughness = 0.04; m.envMapIntensity = 1.5; m.depthWrite = false; }
  if (fleet && src.name === 'taillight') { m.emissive.set(0xff1008); m.emissiveIntensity = 1; patch(m, 'tail', (s) => { s.uniforms.uNight = G.uNight; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;').replace('#include <color_fragment>', '').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef USE_COLOR\ntotalEmissiveRadiance *= max(vColor.r, max(uNight, vColor.b) * 0.7 * vColor.g);\n#endif\n#ifdef USE_INSTANCING_COLOR\ntotalEmissiveRadiance *= 1.0;\n#endif'); }); }
  if (fleet && src.name === 'headlight') { m.emissive.set(0xfff0d8); m.emissiveIntensity = 1; patch(m, 'head', (s) => { s.uniforms.uNight = G.uNight; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;').replace('#include <color_fragment>', '').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef USE_COLOR\ntotalEmissiveRadiance *= max(uNight, vColor.b) * 3.0 * vColor.r;\n#else\ntotalEmissiveRadiance *= uNight * 3.0;\n#endif'); }); }
  if (!fleet && src.name === 'taillight') m.emissive.set(0xff1008); if (!fleet && src.name === 'headlight') m.emissive.set(0xfff0d8);
  if (!fleet && /light$/.test(src.name)) m.emissiveIntensity = 0;
  return m;
}
