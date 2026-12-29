/** Assembles the district: materials, ground, buildings, landmarks, props, sea. Yields colliders and data for gameplay. */
import * as THREE from 'three';
import { asset } from '../assets/loader';
import { G, MaterialLibrary, patch, plain, patchWind } from '../rendering/materials';
import { createWater } from '../rendering/water';
import type { View } from '../rendering/view';
import { Rng, smoothstep } from '../core/rng';
import { CURB, coastField, hasChunk, heightAt, inCut, rampDrop } from './plan';
import { RoadNetwork } from './roads';
import type { Lot } from './lots';
import type { BoxCollider, Placement } from './buildings';
import type { LandmarkOut } from './landmarks';
import type { Dressing, Lamp } from './dress';
import type { Physics } from '../physics/physics';
import { LampGlow, type CarLights } from './lampGlow';
import { InstancePool, cameraFrustum, partsOf, raiseCrown, type Instance } from './instances';
import { roadSignAtlas, roadSignUV } from './signs';
import { cityMaterial } from '../rendering/cityMaterial';
import { TunnelView } from '../rendering/tunnelView';
import { TUBE, dryGaps } from './tunnel';
import { CityStream, geometryOf } from './stream';
import { chunkKey, chunkOf } from './gen';
import type { Family } from './pack';

export interface PropInfo { size: [number, number, number]; tris: number; collider: 'box' | 'cylinder' | 'none'; radius?: number; lamps?: { red: V3; yellow: V3; green: V3; radius: number } }
type V3 = [number, number, number];
/** Light of the street lamps. */
const LANTERN = 0xffc98a;
const TREES = /^(tree|palm|bush|flowers)/;
/** Leaf colour per species; the photos the models came with range from yellow to nearly white. */
const LEAF: Record<string, number> = { tree_plane: 0x768a48, tree_small: 0x7f8f56, palm: 0x7a8c4e, tree_pine: 0x5f764c, tree_cypress: 0x566f40, flowers: 0x6f9440, bush_1: 0x6e8446, bush_2: 0x688046, planter: 0x688046 };
const DIST: Record<string, number> = { street_lamp: 420, tree_plane: 420, tree_pine: 420, tree_small: 300, tree_cypress: 420, palm: 420, ferry: 3000, sailboat: 700, yacht: 700, fishing_boat: 600, fish_boat: 700, water_tank: 320, excavator: 400, bus_stop: 260, parasol: 220 };

export class World {
  readonly net = new RoadNetwork();
  readonly root = Object.assign(new THREE.Group(), { matrixAutoUpdate: false }); // never moves: spares its hundreds of children the multiplication
  /** Lights and what they draw; stays when the city itself is left out in a tunnel. */
  readonly over = Object.assign(new THREE.Group(), { matrixAutoUpdate: false }); readonly tunnel = new TunnelView(this.net); private seas: [sea: THREE.Mesh, withGaps: THREE.Mesh] | null = null;
  readonly mats = new MaterialLibrary();
  readonly pools = new Map<string, InstancePool>();
  stream!: CityStream; lots: Lot[] = []; land!: LandmarkOut; dress!: Dressing;
  /** Hand-placed solids of the whole map (landmarks, street furniture); buildings are in `lots`. */
  colliders: BoxCollider[] = [];
  readonly missing = new Set<string>();
  /** Game systems that follow the physical part of a chunk. */
  onSolid: (key: string) => void = () => undefined; offSolid: (key: string) => void = () => undefined;
  /** Cars driving with their lights on; the game fills it in. */
  carLights: () => readonly CarLights[] = () => [];
  private lights: THREE.PointLight[] = []; private flags: THREE.Mesh[] = [];
  private readonly lampsBy = new Map<string, Lamp[]>(); private readonly glow = new LampGlow(this.over, (x, z, y) => World.surface(x, z, this.net, y));
  propInfo: Record<string, PropInfo> = {};

  constructor(private readonly view: View, private readonly physics: Physics) {}
  get chunksLoaded(): number { return this.stream.count; }

  async build(step: (label: string, t: number) => Promise<void>, start: { x: number; z: number }, textures: Promise<void>): Promise<void> {
    // The workers, the model files and the textures do not wait for each other
    const mats = {} as Record<Family, THREE.Material>, info = asset.json<Record<string, PropInfo>>('models/props/props.json'); info.then((l) => { for (const id of Object.keys(l)) asset.gltf(`models/props/${id}.glb`).catch(() => undefined); }, () => undefined);
    this.stream = new CityStream(this.root, mats, this.physics, { onBase: (k, p) => this.plant(k, p), offBase: (k) => { for (const pool of this.pools.values()) pool.removeGroup(k); }, onSolid: (k) => this.onSolid(k), offSolid: (k) => this.offSolid(k) }, hasChunk);
    const statics = this.stream.init(), far = this.stream.far(), city = this.stream.farCity(); for (const q of [statics, far, city] as Promise<unknown>[]) q.catch(() => undefined); // reported where they are awaited
    Object.assign(mats, await this.materials()); await textures; await step('Yollar ve kaldırımlar döşeniyor', 0.3); await statics;
    const { lots, land, dress, medians } = this.stream.statics; this.lots = lots; this.land = land; this.dress = dress; this.colliders = [...medians, ...land.colliders, ...dress.colliders];
    for (const l of dress.lamps) { const k = chunkKey(chunkOf(l.x), chunkOf(l.z)), a = this.lampsBy.get(k); if (a) a.push(l); else this.lampsBy.set(k, [l]); }
    await step('Ağaçlar ve sokak mobilyaları yerleşiyor', 0.4); await this.props(info, ['ac_unit', 'satellite_dish', ...[...land.props, ...dress.props].map((p) => p.id)]);
    for (const g of await far) { const m = new THREE.Mesh(geometryOf(g), mats[g.family]); m.matrixAutoUpdate = false; m.name = 'far'; this.root.add(m); }
    { const m = new THREE.Mesh(await city, mats.city); m.matrixAutoUpdate = false; m.frustumCulled = false; m.name = 'far city'; this.root.add(m); }
    this.fountain(); this.makeFlags(mats.roadDecal as THREE.MeshStandardMaterial); this.makeClocks(); this.signalLamps(); this.physics.addLimits();
    const gaps = dryGaps(this.net), half = TUBE.mid + TUBE.wide + 0.1; this.seas = createWater((x, z) => coastField(x, z), gaps.map((g) => g.sea), half); this.seas[1].visible = false; this.root.add(...this.seas);
    // The sea bed: one endless plane, open where a tube passes through its level under the land
    const flat = new THREE.Shape([[-8400, 6900], [5600, 6900], [5600, -5100], [-8400, -5100]].map(([x, z]) => new THREE.Vector2(x, -z!))); for (const { bed: [x0, z0, x1, z1] } of gaps) { const l = Math.hypot(x1 - x0, z1 - z0), u = ((z1 - z0) / l) * half, v = ((x1 - x0) / l) * half; flat.holes.push(new THREE.Path([[x0 + u, z0 - v], [x1 + u, z1 - v], [x1 - u, z1 + v], [x0 - u, z0 + v]].map(([x, z]) => new THREE.Vector2(x, -z!)))); }
    const bed = new THREE.Mesh(new THREE.ShapeGeometry(flat).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0a2024, roughness: 1 })); bed.position.y = -4; this.root.add(bed);
    for (let i = 0; i < 8; i++) { const l = new THREE.PointLight(LANTERN, 0, 24, 1.7); this.lights.push(l); this.over.add(l); }
    this.tunnel.bake(this.view.renderer); this.view.scene.add(this.root, this.over, this.tunnel.group); this.view.register(this.root); for (const m of Object.values(mats)) this.view.registerMaterial(m);
    await step('Apartmanlar yükseliyor', 0.5); let last = 0; await this.stream.settle(start.x, start.z, (t) => { if (t - last > 0.1) { last = t; void step('Apartmanlar yükseliyor', 0.5 + t * 0.35); } });
  }
  private async materials(): Promise<Record<Family, THREE.Material>> {
    this.mats.init(); const L = this.mats;
    const std = (o: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial => L.add(new THREE.MeshStandardMaterial({ vertexColors: true, ...o }));
    const paint = std({ color: 0xdedcd2, roughness: 0.62, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    patch(paint, 'paint', (s) => { s.uniforms.uNoise = G.uNoise; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position.xz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vP; uniform sampler2D uNoise;').replace('#include <map_fragment>', 'float wn = texture2D(uNoise, vP * 0.9).b * 0.55 + texture2D(uNoise, vP * 0.11).g * 0.45; diffuseColor.a *= smoothstep(0.24, 0.5, wn) * 0.85; diffuseColor.rgb *= 0.8 + 0.25 * wn;'); });
    return {
      city: L.add(cityMaterial()), patch: L.add(cityMaterial({ decal: true })), paint,
      roadDecal: std({ map: roadSignAtlas(), roughness: 0.6, transparent: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, alphaTest: 0.02 }),
      cloth: std({ roughness: 0.95, side: THREE.DoubleSide }), glassRail: std({ color: 0xa8c4c0, roughness: 0.05, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false }),
    };
  }

  private async props(info: Promise<Record<string, PropInfo>>, ids: string[]): Promise<void> {
    this.propInfo = await info.catch((e: unknown) => { console.warn('props.json unavailable', e); return {}; });
    await Promise.all([...new Set(ids)].map(async (id) => {
      const info = this.propInfo[id]; if (!info) { this.missing.add(id); return; }
      const lod0 = (await asset.gltf(`models/props/${id}.glb`)).scene, has1 = this.propInfo[`${id}_lod1`] !== undefined, lod1 = has1 ? (await asset.gltf(`models/props/${id}_lod1.glb`)).scene : null;
      const p0 = partsOf(lod0), p1 = lod1 ? partsOf(lod1) : null;
      const std = new Map<THREE.Material, THREE.MeshStandardMaterial>(); for (const p of [...p0, ...(p1 ?? [])]) { let q = std.get(p.material); if (!q) { q = plain(p.material); std.set(p.material, q); } p.material = q; const m = q; if ((TREES.test(id) || (id === 'planter' && m.alphaTest > 0)) && !m.userData.wind) { m.userData.wind = true; patchWind(m, id === 'palm' ? 0.016 : id.startsWith('bush') ? 0.012 : 0.009, LEAF[id]); if (m.alphaTest > 0) { m.side = THREE.DoubleSide; m.shadowSide = THREE.DoubleSide; } } if (m.map) m.map.anisotropy = 4; if (/^tree_(small|plane)$/.test(id)) raiseCrown(p.geometry); if (id === 'street_lamp' && m.name === 'Street_Light_Mat') m.color.set(0x676c70); }
      const small = Math.max(...info.size) < 2.2, pool = new InstancePool(id, this.root, p0, p1, { maxDist: DIST[id] ?? (small ? 130 : 220), lodDist: id === 'ferry' ? 400 : TREES.test(id) ? 42 : small ? 34 : 60, cast: true, castFar: TREES.test(id), shadowDist: id === 'ferry' ? 90 : 34 });
      this.pools.set(id, pool);
    }));
    if (this.missing.size) console.warn('Missing prop models:', [...this.missing].join(', '));
  }
  /** Puts the props of a chunk into the instance pools. */
  private plant(key: string, props: Placement[]): void {
    const by = new Map<string, Instance[]>(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3();
    for (const p of props) { const info = this.propInfo[p.id]; if (!info || !this.pools.has(p.id)) continue; const s = p.scale ?? 1, it: Instance = { matrix: new THREE.Matrix4().compose(P.set(p.x, p.y, p.z), Q.setFromAxisAngle(UP, p.yaw), S.setScalar(s)), x: p.x, y: p.y, z: p.z, r: Math.hypot(...info.size) * 0.55 * s }, a = by.get(p.id); if (a) a.push(it); else by.set(p.id, [it]); }
    for (const [id, items] of by) this.pools.get(id)!.addGroup(key, items);
  }
  private heads: THREE.InstancedMesh | null = null;
  private signalLamps(): void {
    const L = this.propInfo.traffic_light?.lamps; if (!L) return; const n = this.dress.signals.length, m = new THREE.InstancedMesh(new THREE.CircleGeometry(L.radius * 0.96, 16), new THREE.MeshBasicMaterial({ color: 0xffffff }), n * 3), M = new THREE.Matrix4(), P = new THREE.Matrix4();
    this.dress.signals.forEach((s, i) => { M.makeRotationY(s.yaw).setPosition(s.x, s.y, s.z); (['red', 'yellow', 'green'] as const).forEach((c, k) => m.setMatrixAt(i * 3 + k, P.makeTranslation(L[c][0], L[c][1], L[c][2] + 0.006).premultiply(M))); }); m.frustumCulled = false; m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 9), 3); this.heads = m; this.root.add(m);
  }
  /** Lights the lens that matches the controller state of every head. */
  setSignals(state: (node: string, edge: number) => 'red' | 'yellow' | 'green'): void {
    const h = this.heads; if (!h) return; const on = { red: [2.6, 0.03, 0.02], yellow: [2.8, 1.25, 0.03], green: [0.04, 2.4, 0.75] }, off = { red: [0.05, 0.008, 0.006], yellow: [0.05, 0.03, 0.005], green: [0.005, 0.04, 0.02] }, a = h.instanceColor!.array;
    this.dress.signals.forEach((s, i) => { const st = state(s.node, s.edge); (['red', 'yellow', 'green'] as const).forEach((c, k) => { const v = st === c ? on[c] : off[c]; for (let j = 0; j < 3; j++) a[(i * 3 + k) * 3 + j] = v[j]!; }); }); h.instanceColor!.needsUpdate = true;
  }
  private fountain(): void {
    const m = new THREE.MeshStandardMaterial({ color: 0x1d4a4e, roughness: 0.06, envMapIntensity: 1.4 });
    patch(m, 'ripple', (s) => { s.uniforms.uTime = G.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vR;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = position.xz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vR; uniform float uTime;').replace('#include <normal_fragment_maps>', '{ float r = length(vR); float w = cos(r * 9.0 - uTime * 6.0) * 0.12 * exp(-r * 0.3); vec2 d = vR / max(r, 0.01) * w; normal = normalize((viewMatrix * vec4(d.x, 1.0, d.y, 0.0)).xyz); }'); });
    for (const [x, y, z, r] of this.land.fountains) { const w = new THREE.Mesh(new THREE.CircleGeometry(r, 40).rotateX(-Math.PI / 2), m); w.position.set(x, y, z); w.receiveShadow = true; this.root.add(w); }
  }
  private hands: THREE.InstancedMesh | null = null; private shown = -1;
  private makeClocks(): void {
    const m = this.hands = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.4, 0), new THREE.MeshStandardMaterial({ color: 0x08080a, roughness: 0.6 }), this.land.clocks.length * 2); m.frustumCulled = false; this.root.add(m);
  }
  /** Turns the hands of every clock in the city, once per game minute. */
  setClocks(hour: number): void {
    const m = this.hands, now = Math.floor(hour * 60); if (!m || now === this.shown) return; this.shown = now;
    const M = new THREE.Matrix4(), R = new THREE.Matrix4();
    this.land.clocks.forEach((c, i) => { for (const [k, turn, len, w] of [[0, now / 720, 0.52, 0.11], [1, now / 60, 0.8, 0.07]] as const) { M.makeRotationY(c.yaw).setPosition(c.x + Math.sin(c.yaw) * k * 0.012, c.y, c.z + Math.cos(c.yaw) * k * 0.012); m.setMatrixAt(i * 2 + k, M.multiply(R.makeRotationZ(-turn * Math.PI * 2)).multiply(R.makeScale(c.r * w, c.r * len, 1))); } });
    m.instanceMatrix.needsUpdate = true;
  }
  private makeFlags(decal: THREE.MeshStandardMaterial): void {
    const m = new THREE.MeshStandardMaterial({ map: decal.map, side: THREE.DoubleSide, roughness: 0.85 }), uv = roadSignUV('flag');
    patch(m, 'flag', (s) => { s.uniforms.uTime = G.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float k = position.x * 0.32; transformed.z += sin(position.x * 2.1 - uTime * 4.6 + position.y * 0.7) * 0.3 * k; transformed.y += sin(position.x * 1.3 - uTime * 3.4) * 0.07 * k - position.x * position.x * 0.022; }'); });
    for (const f of this.land.flags) { const w = 3.3, h = 2.2, g = new THREE.PlaneGeometry(w, h, 22, 8).translate(w / 2 + 0.08, -h / 2 - 0.15, 0), t = g.getAttribute('uv'); for (let i = 0; i < t.count; i++) t.setXY(i, uv[0] + (uv[2] - uv[0]) * t.getX(i), uv[1] + (uv[3] - uv[1]) * t.getY(i)); const q = new THREE.Mesh(g, m); q.position.set(f.x, f.y, f.z); q.rotation.y = 0.25; q.castShadow = true; q.frustumCulled = false; this.flags.push(q); this.root.add(q); }
  }

  /** Per-frame culling, LOD and lamp light assignment. */
  update(cam: THREE.PerspectiveCamera, drawDistance: number, night: number): void {
    const t = this.tunnel, cars = night > 0.12 || t.group.visible ? this.carLights().filter((c) => c.on > 0.12) : []; this.root.visible = !t.dark;
    if (t.dark) { this.lights.forEach((l, i) => { l.color.set(0xffeed6); l.position.copy(t.lamps[i]!); l.intensity = 22; }); this.glow.update([], new Map(), cars, 1); return; }
    if (this.seas) { const [a, b] = this.seas; b.visible = t.portal(cam.position.x, cam.position.z) < 600; a.visible = !b.visible; }
    cam.updateMatrixWorld(); const fr = cameraFrustum(cam), p = cam.position, k = drawDistance / 700; this.stream.baseR = Math.min(620, Math.max(200, drawDistance * 0.6)); this.stream.nearR = 85 * Math.min(1.3, k + 0.2);
    for (const pool of this.pools.values()) pool.update(cam, fr, Math.min(1.3, Math.max(0.5, k)));
    const real = new Map<Lamp, number>(), lamps: { l: Lamp; d: number }[] = [];
    if (night > 0.12 && t.inside < 8) {
      const cx = chunkOf(p.x), cz = chunkOf(p.z); for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) for (const l of this.lampsBy.get(chunkKey(cx + a, cz + b)) ?? []) lamps.push({ l, d: (l.x - p.x) ** 2 + (l.z - p.z) ** 2 });
      lamps.sort((a, b) => a.d - b.d);
    }
    this.lights.forEach((pl, i) => { const q = lamps[i]; if (!q) { pl.intensity = 0; return; } const on = 1 - smoothstep(48 * 48, 70 * 70, q.d); real.set(q.l, on); pl.color.set(LANTERN); pl.position.set(q.l.x, q.l.y - 0.4, q.l.z); pl.intensity = 95 * night * on; });
    this.glow.update(lamps.map((q) => q.l), real, cars, night);
  }
  /** Height of what one stands on; `y` picks the level where a bridge passes over the ground. */
  static surface(x: number, z: number, net: RoadNetwork, y?: number): number { const g = heightAt(x, z) + (net.fields(x, z)[0] < 0 ? 0 : CURB) - rampDrop(x, z), d = y === undefined ? null : net.deckAt(x, z); return d !== null && (Math.abs(d - y!) < Math.abs(g - y!) || inCut(x, z) /* the hill is dug away there */) ? d : g; }
  static rng = (s: number): Rng => new Rng(s);
}
