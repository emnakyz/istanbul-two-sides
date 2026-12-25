/** Loads and unloads the city around the player: geometry comes from workers, colliders and meshes are created within a per-frame budget. */
import * as THREE from 'three';
import { RAPIER, type Physics } from '../physics/physics';
import type { BoxCollider, Placement } from './buildings';
import { CHUNK } from './plan';
import { chunkKey, chunkOf, type BaseChunk, type NearChunk, type Statics } from './gen';
import type { Job } from './gen.worker';
import type { Family, GeoData } from './pack';

class Pool {
  private readonly workers: { w: Worker; busy: number }[] = []; private readonly wait = new Map<number, { ok: (r: unknown) => void; fail: (e: Error) => void }>(); private next = 1;
  constructor(n: number) {
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL('./gen.worker.ts', import.meta.url), { type: 'module', name: `city-${i}` }), e = { w, busy: 0 }; this.workers.push(e);
      w.onmessage = (m: MessageEvent<{ id: number; r?: unknown; error?: string }>) => { e.busy--; const p = this.wait.get(m.data.id)!; this.wait.delete(m.data.id); if (m.data.error) p.fail(new Error(m.data.error)); else p.ok(m.data.r); };
      w.onerror = (m) => { const err = new Error(`city worker: ${m.message}`); for (const p of this.wait.values()) p.fail(err); this.wait.clear(); };
    }
  }
  get free(): boolean { return this.workers.some((w) => w.busy < 1); }
  run<T>(job: Omit<Extract<Job, { kind: 'base' | 'near' }>, 'id'> | Omit<Extract<Job, { kind: 'statics' | 'far' | 'farCity' }>, 'id'>): Promise<T> {
    const e = this.workers.reduce((a, b) => (b.busy < a.busy ? b : a)), id = this.next++; e.busy++;
    return new Promise<T>((ok, fail) => { this.wait.set(id, { ok: ok as (r: unknown) => void, fail }); e.w.postMessage({ ...job, id }); });
  }
}

interface Chunk {
  key: string; cx: number; cz: number; base: 'no' | 'asked' | 'yes'; near: 'no' | 'asked' | 'yes'; data: BaseChunk | null; meshes: THREE.Mesh[]; detail: THREE.Mesh[];
  /** Ground cells and boxes still to be turned into colliders. */
  todo: (() => void)[] | null; colliders: RAPIER.Collider[]; solid: boolean;
}
export interface StreamHooks {
  /** Chunk became visible / disappeared: instanced props come and go with it. */
  onBase: (key: string, props: Placement[]) => void; offBase: (key: string) => void;
  /** Chunk can be stood on / is about to lose its colliders. */
  onSolid: (key: string) => void; offSolid: (key: string) => void;
}

export function geometryOf(g: GeoData, keepIndex = false): THREE.BufferGeometry {
  const o = new THREE.BufferGeometry(), nl = new THREE.InterleavedBuffer(g.nl, 4), ce = new THREE.InterleavedBuffer(g.ce, 4), pos = new THREE.BufferAttribute(g.pos, 3), uv = new THREE.BufferAttribute(g.uv, 2), idx = new THREE.BufferAttribute(g.idx, 1);
  o.setAttribute('position', pos); o.setAttribute('normal', new THREE.InterleavedBufferAttribute(nl, 3, 0, true)); o.setAttribute('aLayer', new THREE.InterleavedBufferAttribute(nl, 1, 3, false)); o.setAttribute('uv', uv);
  o.setAttribute('color', new THREE.InterleavedBufferAttribute(ce, 3, 0, true)); o.setAttribute('aGlow', new THREE.InterleavedBufferAttribute(ce, 1, 3, true)); o.setIndex(idx);
  const [x, y, z, r] = g.sphere; o.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, y, z), r); o.boundingBox = new THREE.Box3(new THREE.Vector3(x - r, g.min, z - r), new THREE.Vector3(x + r, g.max, z + r));
  // The graphics card owns the data from the first draw on
  const drop = function (this: { array: unknown }): void { this.array = null; }; for (const a of [pos, uv, nl, ce, ...(keepIndex ? [] : [idx])]) a.onUpload(drop as () => void);
  return o;
}

export class CityStream {
  private readonly pool = new Pool(Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 2)));
  private readonly chunks = new Map<string, Chunk>(); private readonly boxesBy = new Map<string, BoxCollider[]>(); private readonly propsBy = new Map<string, Placement[]>();
  statics!: Statics; baseR = 420; nearR = 100; private readonly solidR = 96;
  readonly stats = { loaded: 0, unloaded: 0, pending: 0, solid: 0, maxMs: 0 };
  onError: (e: Error) => void = (e) => console.error(e);
  constructor(private readonly root: THREE.Object3D, private readonly mats: Record<Family, THREE.Material>, private readonly physics: Physics, private readonly hooks: StreamHooks, private readonly exists: (cx: number, cz: number) => boolean) {}

  async init(): Promise<void> {
    this.statics = await this.pool.run<Statics>({ kind: 'statics' }); const { land, dress, medians } = this.statics, big: BoxCollider[] = [];
    const put = <T extends { x: number; z: number }>(m: Map<string, T[]>, o: T): void => { const k = chunkKey(chunkOf(o.x), chunkOf(o.z)), a = m.get(k); if (a) a.push(o); else m.set(k, [o]); };
    for (const b of [...medians, ...land.colliders, ...dress.colliders]) if (Math.max(b.hx, b.hz) > CHUNK / 2) big.push(b); else put(this.boxesBy, b);
    for (const p of [...land.props, ...dress.props]) put(this.propsBy, p);
    for (const b of big) this.physics.addBox(b);
  }
  far(): Promise<GeoData[]> { return this.pool.run<GeoData[]>({ kind: 'far' }); }
  private farIdx: Uint32Array | null = null; private farGeo: THREE.BufferGeometry | null = null; private ranges: Record<string, [number, number]> = {}; private farDirty = false;
  /** One mesh for the whole city in low detail; chunks that are loaded are cut out of its index. */
  async farCity(): Promise<THREE.BufferGeometry> {
    const { geo, ranges } = await this.pool.run<{ geo: GeoData; ranges: Record<string, [number, number]> }>({ kind: 'farCity' }); this.farIdx = new Uint32Array(geo.idx); geo.idx = this.farIdx.slice(); this.ranges = ranges;
    this.farGeo = geometryOf(geo, true); this.farDirty = true; return this.farGeo;
  }
  private cutFar(): void {
    if (!this.farDirty || !this.farGeo || !this.farIdx) return; this.farDirty = false; const ix = this.farGeo.index!, out = ix.array as Uint32Array; let n = 0;
    for (const k in this.ranges) { if (this.chunks.get(k)?.base === 'yes') continue; const [a, c] = this.ranges[k]!; out.set(this.farIdx.subarray(a, a + c), n); n += c; }
    ix.clearUpdateRanges(); ix.addUpdateRange(0, n); ix.needsUpdate = true; this.farGeo.setDrawRange(0, n);
  }

  private readonly dist = (c: { cx: number; cz: number }, x: number, z: number): number => Math.hypot(Math.max(0, c.cx * CHUNK - x, x - (c.cx + 1) * CHUNK), Math.max(0, c.cz * CHUNK - z, z - (c.cz + 1) * CHUNK));
  /** True when everything a body at this point can touch exists. */
  ready(x: number, z: number, r = 6): boolean {
    for (const [a, b] of [[-r, -r], [r, -r], [-r, r], [r, r]] as const) { const cx = chunkOf(x + a), cz = chunkOf(z + b); if (this.exists(cx, cz) && !this.chunks.get(chunkKey(cx, cz))?.solid) return false; }
    return true;
  }
  solidKeys(): string[] { return [...this.chunks.values()].filter((c) => c.solid).map((c) => c.key); }
  isSolid(key: string): boolean { return this.chunks.get(key)?.solid ?? false; }
  /** x, z: player; ax, az: where the player will be in a moment. */
  update(x: number, z: number, ax: number, az: number, settling = false): void {
    if (this.hold && !settling) return;
    const t0 = performance.now(), R = Math.ceil((this.baseR + CHUNK) / CHUNK), cx0 = chunkOf(x), cz0 = chunkOf(z), want: { d: number; k: 'base' | 'near'; c: Chunk }[] = []; let pending = 0;
    const near = (c: { cx: number; cz: number }): number => Math.min(this.dist(c, x, z), this.dist(c, ax, az));
    for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) {
      const cx = cx0 + i, cz = cz0 + j; if (!this.exists(cx, cz)) continue; const d = near({ cx, cz }); if (d > this.baseR) continue; const key = chunkKey(cx, cz);
      let c = this.chunks.get(key); if (!c) this.chunks.set(key, (c = { key, cx, cz, base: 'no', near: 'no', data: null, meshes: [], detail: [], todo: null, colliders: [], solid: false }));
      if (c.base === 'no') want.push({ d, k: 'base', c }); else if (c.base === 'yes' && c.near === 'no' && d < this.nearR) want.push({ d: d + 60, k: 'near', c });
      if (c.base !== 'yes') pending++;
    }
    this.stats.pending = pending; want.sort((a, b) => a.d - b.d); for (const w of want) { if (!this.pool.free) break; this.ask(w.c, w.k); }
    // One piece of main-thread work at a time, nearest colliders first
    let solid = 0; const live = [...this.chunks.values()].filter((c) => c.data).map((c) => ({ c, d: near(c) })).sort((a, b) => a.d - b.d);
    for (const { c, d } of live) {
      if (d < this.solidR && !c.todo) this.plan(c);
      if (c.todo && c.todo.length) { while (c.todo.length && performance.now() - t0 < 2.5) c.todo.shift()!(); if (!c.todo.length) this.finish(c); }
      if (d > this.solidR + 70 && c.todo) this.soften(c);
      if (c.solid) solid++;
      if (d > this.nearR + 50 && c.near === 'yes') { this.free(c.detail); c.near = 'no'; }
      if (d > this.baseR + 90) this.drop(c);
    }
    this.cutFar(); this.stats.solid = solid; this.stats.maxMs = Math.max(this.stats.maxMs, performance.now() - t0);
  }
  /** Loads everything around a point before the game continues (start, load, fast travel). */
  private hold = false;
  async settle(x: number, z: number, progress: (t: number) => void = () => undefined): Promise<void> {
    this.hold = true;
    for (;;) {
      this.update(x, z, x, z, true); const all = [...this.chunks.values()].filter((c) => this.dist(c, x, z) <= this.baseR), left = all.filter((c) => c.base !== 'yes' || (this.dist(c, x, z) < this.nearR && c.near !== 'yes') || (this.dist(c, x, z) < this.solidR && !c.solid)).length;
      progress(all.length ? 1 - left / all.length : 1); if (!left) { this.hold = false; return; } await new Promise((r) => setTimeout(r, 4));
    }
  }
  private ask(c: Chunk, k: 'base' | 'near'): void {
    c[k] = 'asked';
    if (k === 'base') this.pool.run<BaseChunk>({ kind: 'base', cx: c.cx, cz: c.cz }).then((r) => {
      c.base = 'yes'; this.farDirty = true; c.data = r; for (const g of r.ground) this.mesh(c.meshes, g, c.key, false); for (const g of r.walls) this.mesh(c.meshes, g, c.key, g.family === 'city'); r.ground = r.walls = []; this.stats.loaded++;
      this.hooks.onBase(c.key, [...(this.propsBy.get(c.key) ?? []), ...r.props]);
    }, (e: Error) => { c.base = 'no'; this.onError(e); });
    else this.pool.run<NearChunk>({ kind: 'near', cx: c.cx, cz: c.cz }).then((r) => { if (c.base !== 'yes') { c.near = 'no'; return; } c.near = 'yes'; for (const g of r.detail) this.mesh(c.detail, g, c.key, g.family !== 'glassRail'); }, (e: Error) => { c.near = 'no'; this.onError(e); });
  }
  private mesh(list: THREE.Mesh[], g: GeoData, key: string, cast: boolean): void { const m = new THREE.Mesh(geometryOf(g), this.mats[g.family]); m.name = `${key}|${g.family}`; m.castShadow = cast; m.receiveShadow = true; m.matrixAutoUpdate = false; list.push(m); this.root.add(m); }
  private free(list: THREE.Mesh[]): void { for (const m of list) { this.root.remove(m); m.geometry.dispose(); } list.length = 0; }
  private plan(c: Chunk): void {
    const boxes = [...c.data!.boxes, ...(this.boxesBy.get(c.key) ?? [])]; c.todo = c.data!.collision.map((g) => () => { c.colliders.push(this.physics.addMesh(g.v, g.i)); });
    for (let i = 0; i < boxes.length; i += 40) c.todo.push(() => { for (const b of boxes.slice(i, i + 40)) c.colliders.push(this.physics.addBox(b)); });
    if (!c.todo.length) this.finish(c);
  }
  private finish(c: Chunk): void { if (!c.solid) { c.solid = true; this.hooks.onSolid(c.key); } }
  private soften(c: Chunk): void { if (c.solid) { c.solid = false; this.hooks.offSolid(c.key); } for (const k of c.colliders) this.physics.world.removeCollider(k, false); c.colliders = []; c.todo = null; }
  private drop(c: Chunk): void { if (c.todo) this.soften(c); this.free(c.meshes); this.free(c.detail); c.base = 'no'; this.hooks.offBase(c.key); this.chunks.delete(c.key); this.farDirty = true; this.stats.unloaded++; }
  get count(): number { let n = 0; for (const c of this.chunks.values()) if (c.base === 'yes') n++; return n; }
}
