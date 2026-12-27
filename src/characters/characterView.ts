/** Skinned character: shared clips, phase-synchronised locomotion blend and one-shot/state clips. Weights always sum to 1, so no T-pose. */
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { asset } from '../assets/loader';
import { clamp, smoothstep } from '../core/rng';
import { BodyPose } from '../vehicles/bodyPose';
import { Face, rigLids } from './face';
import { Legs, type Ground } from './legs';

export interface ClipInfo { speed: number; loop: boolean; duration: number; hipHeight?: number; wheel?: [number, number, number]; root?: { from?: number[]; to?: number[]; yaw?: number }; contact?: number }
interface CharInfo { sex: 'm' | 'f'; height: number; tris: number; role: string }
interface CharFile { characters: Record<string, CharInfo>; clips: Record<'m' | 'f', Record<string, ClipInfo>> }
const BASE = 'models/characters/';
let file: CharFile | null = null;
const clipSets = new Map<string, Map<string, THREE.AnimationClip>>();

export async function loadCharacterData(): Promise<CharFile> {
  if (!file) {
    file = await asset.json<CharFile>(BASE + 'characters.json');
    for (const sex of ['m', 'f'] as const) {
      if (!file.clips[sex]) continue;
      const g = await asset.gltf(`${BASE}anim_${sex}.glb`); clipSets.set(sex, new Map(g.animations.map((c) => [c.name, c])));
    }
    // All avatars share one skeleton: women borrow the clips that exist only for men; passengers combine driving legs with resting arms
    const m = clipSets.get('m')!, f = clipSets.get('f'); for (const [n, c] of m) if (f && !f.has(n)) { f.set(n, longer(c)); file.clips.f[n] = file.clips.m[n]!; }
    for (const [sex, set] of clipSets) { const lower = /Pelvis|Spine|Thigh|Calf|Foot|Toe|^Bip01\./, a = set.get('drive')!, b = set.get('sit')!; set.set('ride', new THREE.AnimationClip('ride', Math.max(a.duration, b.duration), [...a.tracks.filter((t) => lower.test(t.name)), ...b.tracks.filter((t) => !lower.test(t.name))])); file.clips[sex as 'm' | 'f'].ride = { ...file.clips.m.drive!, loop: true }; }
  }
  return file;
}
/** Women's legs are 2.8 cm longer: without this their feet sink into the ground in men's clips. */
const longer = (c: THREE.AnimationClip): THREE.AnimationClip => { const d = c.clone(); for (const t of d.tracks) if (t.name === 'Bip01_Pelvis.position') for (let i = 1; i < t.values.length; i += 3) t.values[i]! += 0.028; return d; };
const GAITS = ['idle', 'walk_slow', 'walk', 'run', 'sprint'] as const;
/** Clips in which somebody stands or walks on both feet. */
const AFOOT = new Set(['idle', 'idle_look', 'idle_shift', 'talk', 'talk_2', 'listen', 'phone', 'wave', 'cheer', 'interact', 'turn_left', 'turn_right']);
/** Feet and faces are worked out for the player and for people this close to him (m). */
const NEAR = 12;
const V = new THREE.Vector3();
/** One shadow material for all skinned bodies, see DEPTH in instances.ts. */ const SKIN_DEPTH = new THREE.MeshDepthMaterial();

export class CharacterView {
  readonly root = new THREE.Group(); /** Takes the body over from the clips while its target is set (in and around cars). */ readonly pose: BodyPose;
  readonly info: CharInfo; readonly clips: Record<string, ClipInfo>;
  private readonly mixer: THREE.AnimationMixer; private readonly actions = new Map<string, THREE.AnimationAction>(); private readonly weights = new Map<string, number>();
  private phase = Math.random(); private state: string | null = null; private stateFade = 0.18; private done = false;
  speed = 0; /** The other one in a conversation; forgotten with the first clip that is no conversation. */ partner: CharacterView | null = null; private readonly legs: Legs; private readonly face: Face; private glance = -Math.random() * 8;
  /** The player's body and the ground under other people; set by the player. */ static scene: { hero: CharacterView; ground: Ground } | null = null; /** Ground under this body, if it is not the common one. */ ground: Ground | null = null;
  /** Way the body still slides after the player let go; null while he moves. Only his own feet are brought to a stand with it. */ glide?: THREE.Vector2 | null;
  private idleClip = 'idle'; private idleTimer = 4 + Math.random() * 6;

  private constructor(readonly id: string, scene: THREE.Object3D, data: CharFile) {
    this.info = data.characters[id]!; this.clips = data.clips[this.info.sex] ?? data.clips.m;
    const m = SkeletonUtils.clone(scene); this.root.add(m); this.root.name = `char:${id}`;
    m.traverse((o) => { const q = o as THREE.SkinnedMesh; if (q.isMesh) { q.castShadow = true; q.receiveShadow = true; if (!(q.material as THREE.Material).alphaTest) q.customDepthMaterial = SKIN_DEPTH; q.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.6); /* any pose, also lying down or stepping into a car */ } });
    this.pose = new BodyPose(this.root, m); this.legs = new Legs(this.root, m); this.face = new Face(this.root, m); this.mixer = new THREE.AnimationMixer(m);
    const set = clipSets.get(this.info.sex) ?? clipSets.get('m')!;
    for (const [n, c] of set) { const a = this.mixer.clipAction(c); const loop = this.clips[n]?.loop ?? true; a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = true; a.enabled = true; a.setEffectiveWeight(0); this.actions.set(n, a); }
    this.actions.get('idle')!.play(); this.actions.get('idle')!.time = Math.random() * 5; this.weights.set('idle', 1);
    this.update(0); this.legs.learn();
  }
  static async create(id: string): Promise<CharacterView> {
    const d = await loadCharacterData(); if (!d.characters[id]) throw new Error(`unknown character ${id}`);
    const { scene } = await asset.gltf(`${BASE}${id}.glb`); rigLids(scene); return new CharacterView(id, scene, d);
  }
  /** Overrides locomotion with a clip until cleared; null returns to locomotion. */
  setState(name: string | null, o: { fade?: number; restart?: boolean; rate?: number } = {}): void {
    if (name === this.state && !o.restart) return;
    if (name && !this.actions.has(name)) name = null;
    if (name !== 'drive' && name !== 'ride') this.pose.target = null; // only a seated clip leaves the body to the pose
    if (name !== 'talk' && name !== 'listen') this.partner = null;
    this.state = name; this.stateFade = o.fade ?? 0.18; this.done = false;
    if (name) { const a = this.actions.get(name)!; a.reset(); a.enabled = true; a.setEffectiveTimeScale(o.rate ?? 1); a.setEffectiveWeight(this.weights.get(name) ?? 0); a.play(); }
  }
  get current(): string | null { return this.state; }
  get finished(): boolean { return this.done; }
  has(n: string): boolean { return this.actions.has(n); }
  bone(name: string): THREE.Object3D | undefined { return this.root.getObjectByName(name); }

  update(dt: number): void {
    const target = new Map<string, number>(), v = this.speed / this.root.scale.x, halt = !!this.glide && v >= 0.05;
    if (this.state) {
      target.set(this.state, 1); const a = this.actions.get(this.state)!; if (a.loop === THREE.LoopOnce && a.time >= a.getClip().duration - 0.02) this.done = true;
    } else {
      // 1D gait blend; all gaits share one normalised phase so the feet stay in step
      const sp = GAITS.map((g) => (g === 'idle' ? 0 : this.clips[g]?.speed ?? 0)); let i = 0; const n = this.actions.has('sprint') ? 4 : 3;
      while (i < n - 1 && v > sp[i + 1]!) i++;
      const t = clamp((v - sp[i]!) / Math.max(0.01, sp[i + 1]! - sp[i]!), 0, 1), lo = GAITS[i]!, hi = GAITS[i + 1]!;
      // Only the very first moment mixes with standing: half a step of idle drags the feet
      const k = i === 0 ? (this.glide ? 0 : clamp(v / 0.2, 0, 1)) : t; target.set(lo === 'idle' ? this.idleClip : lo, 1 - k); target.set(hi, k);
      const stride = (g: (typeof GAITS)[number]): number => { const c = this.clips[g]!; return c.speed * c.duration; };
      const st = i === 0 ? stride('walk_slow') : stride(lo) * (1 - t) + stride(hi) * t; this.phase = (this.phase + (Math.max(v, 0.02) * dt) / st) % 1;
      // Let go: straight over to standing; the legs bring the feet there
      if (halt) { this.idleClip = 'idle'; target.clear(); target.set('idle', 1); }
      if (v < 0.05) { if (!this.weights.has('walk_slow')) this.phase = 0.8; /* the next walk begins with the left foot leaving the ground */ this.idleTimer -= dt; if (this.idleTimer < 0) { this.idleClip = this.idleClip === 'idle' ? (Math.random() < 0.5 ? 'idle_look' : 'idle_shift') : 'idle'; if (!this.actions.has(this.idleClip)) this.idleClip = 'idle'; this.idleTimer = 6 + Math.random() * 6; } }
    }
    const rate = dt > 0 ? 1 - Math.exp((-dt * 3.2) / Math.max(0.02, halt && !this.state ? 0.3 : this.stateFade)) : 1; let sum = 0;
    for (const n of target.keys()) if (!this.weights.has(n)) this.weights.set(n, 0);
    for (const [n, w] of this.weights) { const q = w + ((target.get(n) ?? 0) - w) * rate; this.weights.set(n, q); sum += q; }
    for (const [n, w] of this.weights) {
      const a = this.actions.get(n)!, q = w / (sum || 1);
      if (q < 0.004 && !target.has(n)) { a.stop(); this.weights.delete(n); continue; }
      if (!a.isRunning() && !(a.loop === THREE.LoopOnce && a.paused)) a.play();
      a.enabled = true; a.setEffectiveWeight(q);
      if (n === 'walk' || n === 'walk_slow' || n === 'run' || n === 'sprint') { a.setEffectiveTimeScale(0); a.time = this.phase * a.getClip().duration; }
    }
    this.face.restore(); this.legs.restore(); this.pose.frame(() => this.mixer.update(dt), dt); this.live(dt);
  }
  /** Feet, eyes, lids and mouth, for whoever is near enough to see them. */
  private live(dt: number): void {
    const c = CharacterView.scene, own = c?.hero === this, d = !c ? Infinity : own ? 0 : this.root.position.distanceTo(c.hero.root.position); if (!c || (d > NEAR + 1 && !this.legs.active)) return;
    const seated = this.pose.target !== null, foot = !seated && (this.state ? AFOOT.has(this.state) : true) && d < NEAR;
    if (seated) this.legs.stop(); else this.legs.frame(dt, foot ? 1 - smoothstep(2.3, 3.4, this.speed) : 0, this.state ? 0 : this.speed, this.ground ?? c.ground, this.glide && !foot ? null : this.glide); if (d > NEAR) return;
    // Passers-by look at the player for a moment, then not again for a while
    this.glance -= dt; if (this.glance < -9) this.glance = !own && !/talk|phone|listen/.test(this.state ?? '') && d < 4.5 && !c.hero.pose.target ? 1.3 + Math.random() * 1.4 : -Math.random() * 7;
    const to = this.partner ?? (this.glance > 0 ? c.hero : null), t = this.state === 'talk' || this.state === 'talk_2'; this.face.frame(dt, t && this.partner ? 1 : t || this.state === 'phone' ? smoothstep(-0.1, 0.1, Math.sin(this.mixer.time * 0.8 + this.root.id)) : 0, to ? to.face.at(V) : null, !seated);
  }
  dispose(): void { this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.mixer.getRoot()); this.root.removeFromParent(); }
}
