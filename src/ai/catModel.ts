/** The walking cat, built in code: five instanced parts (body, head, upper and lower legs, tail), coats painted per vertex. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch } from '../rendering/materials';
import type { Physics } from '../physics/physics';
import { coastField } from '../world/plan';
import type { RoadNetwork } from '../world/roads';
import { World } from '../world/world';
import { COATS, Colony, MAX_CATS, catHomes, type Cat, type Scare, type Walker } from './cats';

// ---- coats ------------------------------------------------------------------------------------------------------
type Zone = 'back' | 'side' | 'belly' | 'chest' | 'face' | 'muzzle' | 'ear' | 'leg' | 'paw' | 'tail' | 'tip' | 'eye' | 'pupil' | 'nose';
/** Base, stripe or patch, and pale colour of each coat: tabby, ginger, black and white, calico, grey. */
const COAT: readonly (readonly [number, number, number])[] = [[0x8a7458, 0x3b2f24, 0xcdbfa6], [0xc9772f, 0x8e4a17, 0xf0d9b0], [0x1d1c1e, 0x141316, 0xeeeae2], [0xece6da, 0xc4742c, 0x2a2523], [0x77797f, 0x56585f, 0xb9b9bd]];
const hash = (a: number, b: number): number => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
function paint(coat: number, zone: Zone, ring: number, seg: number): number {
  const [base, mark, pale] = COAT[coat]!;
  if (zone === 'eye') return coat === 2 || coat === 4 ? 0xd8b21c : 0x9bbd35;
  if (zone === 'pupil') return 0x070605;
  if (zone === 'nose') return coat === 2 ? 0x3a2c2c : 0xc9807a;
  if (coat === 2) return zone === 'chest' || zone === 'muzzle' || zone === 'paw' || zone === 'belly' || zone === 'tip' ? pale : base;
  if (coat === 3) { if (zone === 'belly' || zone === 'chest' || zone === 'muzzle' || zone === 'paw' || zone === 'leg') return base; const n = hash(Math.floor(ring / 2), Math.floor(seg / 3) + (zone === 'tail' || zone === 'tip' ? 9 : zone === 'face' || zone === 'ear' ? 17 : 0)); return n < 0.34 ? mark : n < 0.62 ? pale : base; }
  if (zone === 'belly' || zone === 'muzzle' || zone === 'chest' || zone === 'paw') return pale;
  if (zone === 'tip') return mark;
  return ((zone === 'back' || zone === 'side' || zone === 'tail') && ring % 2 === 1) || (zone === 'back' && seg % 6 === 0) || (zone === 'leg' && ring === 1) ? mark : base;
}

// ---- geometry ---------------------------------------------------------------------------------------------------
type Ring = readonly [x: number, y: number, z: number, rx: number, ry: number];
const C = new THREE.Color();
/** A smooth tube through elliptic rings, closed at both ends; `zone` names each vertex for the coat. */
function loft(rings: readonly Ring[], n: number, zone: (ring: number, seg: number, sin: number) => Zone): THREE.BufferGeometry {
  const pos: number[] = [], index: number[] = [], colors: number[][] = Array.from({ length: COATS }, () => []), axis = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3(), up = new THREE.Vector3();
  for (const [i, r] of rings.entries()) {
    const a = rings[Math.max(0, i - 1)]!, b = rings[Math.min(rings.length - 1, i + 1)]!; axis.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    up.set(0, Math.abs(axis.y) > 0.9 ? 0 : 1, Math.abs(axis.y) > 0.9 ? -Math.sign(axis.y) : 0); u.crossVectors(up, axis).normalize(); v.crossVectors(axis, u);
    for (let s = 0; s < n; s++) {
      const t = (s / n) * Math.PI * 2 + Math.PI / 2, cs = Math.cos(t), sn = Math.sin(t); // seg 0 is the top
      pos.push(r[0] + u.x * cs * r[3] + v.x * sn * r[4], r[1] + u.y * cs * r[3] + v.y * sn * r[4], r[2] + u.z * cs * r[3] + v.z * sn * r[4]);
      for (let k = 0; k < COATS; k++) { C.setHex(paint(k, zone(i, s, sn), i, s)); colors[k]!.push(C.r, C.g, C.b); }
    }
  }
  const last = rings.length - 1;
  for (let i = 0; i < last; i++) for (let s = 0; s < n; s++) { const a = i * n + s, b = i * n + ((s + 1) % n), c = a + n, d = b + n; index.push(a, b, c, b, d, c); }
  for (let s = 1; s + 1 < n; s++) index.push(0, s + 1, s, last * n, last * n + s, last * n + s + 1);
  const g = new THREE.BufferGeometry(); g.setIndex(index); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  for (let k = 0; k < COATS; k++) g.setAttribute(k ? `coat${k}` : 'color', new THREE.Float32BufferAttribute(colors[k]!, 3));
  g.computeVertexNormals(); return g;
}
const joined = (parts: THREE.BufferGeometry[]): THREE.BufferGeometry => { const g = mergeGeometries(parts)!; for (const p of parts) p.dispose(); return g; };
const flat = (zone: Zone) => (): Zone => zone;

export const UPPER = 0.11, LOWER = 0.115, TAIL = 0.1;
export function catGeometry(): { body: THREE.BufferGeometry; head: THREE.BufferGeometry; upper: THREE.BufferGeometry; lower: THREE.BufferGeometry; tail: THREE.BufferGeometry } {
  // Body: rump, haunches, waist, deep chest; origin in the middle
  const body = loft([[0, 0.01, -0.2, 0.025, 0.03], [0, 0.008, -0.175, 0.062, 0.066], [0, 0.004, -0.13, 0.078, 0.084], [0, 0, -0.075, 0.072, 0.078], [0, 0.002, -0.02, 0.066, 0.072], [0, 0, 0.035, 0.07, 0.078], [0, -0.004, 0.09, 0.074, 0.086], [0, 0.004, 0.135, 0.064, 0.074], [0, 0.015, 0.17, 0.03, 0.038]], 10,
    (i, _s, sn) => (sn < -0.6 ? (i > 5 ? 'chest' : 'belly') : sn > 0.45 ? 'back' : i > 6 && sn < 0 ? 'chest' : 'side'));
  // Head and neck, origin at the root of the neck
  const eye = (side: number): THREE.BufferGeometry[] => [
    loft([[side * 0.027, 0.092, 0.104, 0.013, 0.012], [side * 0.028, 0.092, 0.112, 0.006, 0.006]], 6, flat('eye')),
    loft([[side * 0.028, 0.092, 0.111, 0.0035, 0.01], [side * 0.028, 0.092, 0.1145, 0.0015, 0.005]], 4, flat('pupil')),
  ];
  const ear = (side: number): THREE.BufferGeometry => loft([[side * 0.038, 0.11, 0.055, 0.027, 0.014], [side * 0.047, 0.142, 0.052, 0.015, 0.008], [side * 0.054, 0.17, 0.05, 0.002, 0.002]], 4, (i) => (i === 2 ? 'back' : 'ear'));
  const head = joined([
    loft([[0, -0.05, -0.012, 0.03, 0.032], [0, 0.012, 0.008, 0.044, 0.047], [0, 0.065, 0.035, 0.04, 0.04]], 7, (_i, _s, sn) => (sn < -0.4 ? 'chest' : 'side')),
    loft([[0, 0.08, 0.0, 0.026, 0.024], [0, 0.082, 0.022, 0.056, 0.05], [0, 0.08, 0.055, 0.067, 0.056], [0, 0.076, 0.085, 0.058, 0.048], [0, 0.07, 0.108, 0.03, 0.028]], 9, (i, s, sn) => (i >= 3 && sn < -0.15 ? 'muzzle' : s === 0 || s === 2 || s === 7 ? 'back' : 'face')),
    loft([[0, 0.063, 0.095, 0.034, 0.026], [0, 0.06, 0.116, 0.025, 0.019], [0, 0.061, 0.127, 0.009, 0.007]], 6, flat('muzzle')),
    loft([[0, 0.07, 0.123, 0.009, 0.006], [0, 0.069, 0.131, 0.004, 0.003]], 4, flat('nose')),
    ...eye(1), ...eye(-1), ear(1), ear(-1),
  ]);
  const upper = loft([[0, 0.016, 0, 0.014, 0.018], [0, -0.008, 0, 0.028, 0.036], [0, -0.06, 0, 0.022, 0.026], [0, -UPPER - 0.008, 0, 0.015, 0.017]], 5, (i) => (i === 2 ? 'leg' : 'side'));
  const lower = joined([
    loft([[0, 0.012, 0, 0.01, 0.011], [0, -0.045, 0, 0.0145, 0.016], [0, -LOWER + 0.012, 0, 0.0135, 0.015]], 5, (i) => (i === 2 ? 'paw' : 'leg')),
    loft([[0, -LOWER + 0.008, -0.022, 0.01, 0.008], [0, -LOWER + 0.005, 0.014, 0.022, 0.016], [0, -LOWER, 0.036, 0.011, 0.007]], 5, flat('paw')),
  ]);
  const tail = loft([[0, 0, 0.018, 0.012, 0.012], [0, 0, -0.008, 0.023, 0.023], [0, 0, -TAIL + 0.004, 0.019, 0.019], [0, 0, -TAIL - 0.016, 0.008, 0.008]], 6, (i) => (i > 2 ? 'tip' : 'tail'));
  return { body, head, upper, lower, tail };
}

// ---- pose -------------------------------------------------------------------------------------------------------
/** Each instance picks one of the painted coats. */
function coatMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  patch(m, 'catcoat', (s) => {
    const sh = s as unknown as { vertexShader: string };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float coat; attribute vec3 coat1; attribute vec3 coat2; attribute vec3 coat3; attribute vec3 coat4;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb = coat < 0.5 ? color.rgb : coat < 1.5 ? coat1 : coat < 2.5 ? coat2 : coat < 3.5 ? coat3 : coat4;');
  });
  return m;
}

const lerp = THREE.MathUtils.lerp, ROOT = new THREE.Matrix4(), M = new THREE.Matrix4(), BODY = new THREE.Matrix4(), P = new THREE.Vector3(), H = new THREE.Vector3(), F = new THREE.Vector3(), K = new THREE.Vector3(), D = new THREE.Vector3(), S = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), ONE = new THREE.Vector3(1, 1, 1), DOWN = new THREE.Vector3(0, -1, 0), BACK = new THREE.Vector3(0, 0, -1), SIDE = new THREE.Vector3(1, 0, 0);
/** Feet of the walk and of the trot (diagonal pairs): order front left, front right, hind left, hind right. */
const WALK_AT = [0.25, 0.75, 0, 0.5], TROT_AT = [0, 0.5, 0.5, 0];
const RAISE = [0.25, 0.75, 1.15], GREET = [0.9, 1.45, 1.75], LOW = [0.15, 0.05, 0], LAID = [-0.45, -0.05, 0], CURL = [0.6, 1.7, 2.6];

interface Part { mesh: THREE.InstancedMesh; coat: THREE.InstancedBufferAttribute; per: number }

export class CatMeshes {
  readonly root = new THREE.Group();
  private readonly material = coatMaterial();
  private readonly parts: Part[];
  private readonly body: Part; private readonly head: Part; private readonly upper: Part; private readonly lower: Part; private readonly tail: Part;
  constructor() {
    const g = catGeometry(), make = (geo: THREE.BufferGeometry, per: number): Part => {
      const coat = new THREE.InstancedBufferAttribute(new Float32Array(MAX_CATS * per), 1); geo.setAttribute('coat', coat);
      const mesh = new THREE.InstancedMesh(geo, this.material, MAX_CATS * per); mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; this.root.add(mesh); return { mesh, coat, per };
    };
    this.body = make(g.body, 1); this.head = make(g.head, 1); this.upper = make(g.upper, 4); this.lower = make(g.lower, 4); this.tail = make(g.tail, 3);
    this.parts = [this.body, this.head, this.upper, this.lower, this.tail];
  }

  update(cats: readonly Cat[], time: number): void {
    for (const part of this.parts) part.mesh.count = cats.length * part.per;
    for (let i = 0; i < cats.length; i++) this.pose(cats[i]!, i, time);
    for (const part of this.parts) { part.mesh.instanceMatrix.needsUpdate = true; part.coat.needsUpdate = true; }
  }

  private set(part: Part, n: number, coat: number, p: THREE.Vector3, q: THREE.Quaternion, s: THREE.Vector3): void {
    part.mesh.setMatrixAt(n, M.compose(p, q, s).premultiply(ROOT)); part.coat.setX(n, coat);
  }

  private pose(c: Cat, i: number, time: number): void {
    const sit = c.sit, run = THREE.MathUtils.smoothstep(c.v, 0.9, 1.8), moving = Math.min(1, c.v / 0.25), wash = c.state === 'wash' ? Math.max(0, Math.min(1, c.t * 2, (c.dur - c.t) * 2)) * sit : 0;
    ROOT.compose(P.set(c.x, c.y, c.z), Q.setFromEuler(E.set(0, c.yaw, 0)), S.setScalar(c.size * 1.08));
    // Body: level when standing, chest up and rump on the ground when sitting; it bobs with the steps
    const bob = Math.sin(c.phase * Math.PI * 4) * 0.005 * moving * (1 + run * 2), breath = Math.sin(time * 2.2 + i) * 0.0015;
    P.set(c.lean * 0.035, lerp(0.215, 0.152, sit) + bob + breath, lerp(0, -0.035, sit));
    BODY.compose(P, Q.setFromEuler(E.set(lerp(run * 0.08 * Math.sin(c.phase * Math.PI * 2), -0.82, sit), 0, c.lean * 0.22)), ONE);
    this.set(this.body, i, c.coat, P, Q, ONE);
    // Head: stays level whatever the body does
    H.set(0, 0.035, 0.14).applyMatrix4(BODY);
    this.set(this.head, i, c.coat, H, Q.setFromEuler(E.set(c.headPitch + run * 0.1, c.headYaw, c.lean * 0.3 + wash * 0.25)), ONE);
    const mouthY = H.y + 0.01, mouthZ = H.z + 0.09;
    for (let leg = 0; leg < 4; leg++) {
      const hind = leg > 1, side = leg % 2 ? -1 : 1;
      H.set(side * (hind ? 0.05 : 0.04), hind ? -0.012 : -0.028, hind ? -0.125 : 0.11).applyMatrix4(BODY);
      // Where the paw is: under the hip, swinging forward in the air and back on the ground
      const at = (c.phase + lerp(WALK_AT[leg]!, TROT_AT[leg]!, run)) % 1, stance = lerp(0.65, 0.45, run), swing = at >= stance, k = swing ? (at - stance) / (1 - stance) : at / stance, stride = lerp(0.34, 0.55, run) * stance;
      F.set(side * lerp(hind ? 0.055 : 0.042, hind ? 0.085 : 0.035, sit), 0.012, lerp(hind ? -0.135 : 0.12, hind ? -0.045 : 0.085, sit));
      F.z += (swing ? k - 0.5 : 0.5 - k) * stride * moving; if (swing) F.y += Math.sin(k * Math.PI) * lerp(0.03, 0.06, run) * moving;
      if (leg === 0 && wash > 0) F.lerp(D.set(0.02, mouthY - 0.02 + 0.012 * Math.sin(c.t * 7), mouthZ - 0.02), wash);
      // Two bones: the knee bends forward behind, the elbow backward in front
      D.subVectors(F, H); const d = THREE.MathUtils.clamp(D.length(), 0.03, UPPER + LOWER - 0.001); D.normalize();
      const a = Math.acos(THREE.MathUtils.clamp((UPPER * UPPER + d * d - LOWER * LOWER) / (2 * UPPER * d), -1, 1));
      K.copy(D).applyAxisAngle(SIDE, hind ? -a : a).multiplyScalar(UPPER).add(H);
      Q.setFromUnitVectors(DOWN, P.subVectors(K, H).normalize()); this.set(this.upper, i * 4 + leg, c.coat, H, Q, S.set(hind ? 1.45 : 1, 1, hind ? 1.55 : 1));
      Q.setFromUnitVectors(DOWN, P.copy(H).addScaledVector(D, d).sub(K).normalize()); this.set(this.lower, i * 4 + leg, c.coat, K, Q, ONE);
    }
    // Tail: up when walking or greeting, low when fleeing, round the paws when sitting
    H.set(0, 0.035, -0.185).applyMatrix4(BODY); const greet = c.state === 'approach' || c.state === 'rub' ? 1 : 0, curl = c.home % 2 ? -1 : 1;
    for (let n = 0; n < 3; n++) {
      const sway = Math.sin(time * (1.3 + greet) + i * 2 + n) * (0.12 + 0.1 * n), el = lerp(lerp(lerp(RAISE[n]!, GREET[n]!, greet), LOW[n]!, run), LAID[n]!, sit), az = curl * sit * CURL[n]! + sway * (1 - sit * 0.8);
      D.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
      if (H.y + D.y * TAIL < 0.022) { D.y = (0.022 - H.y) / TAIL; D.normalize(); }
      Q.setFromUnitVectors(BACK, D); this.set(this.tail, i * 3 + n, c.coat, H, Q, S.set(1 - n * 0.14, 1 - n * 0.14, 1));
      H.addScaledVector(D, TAIL);
    }
  }

  dispose(): void { this.root.removeFromParent(); for (const p of this.parts) { p.mesh.geometry.dispose(); p.mesh.dispose(); } this.material.dispose(); }
}

// ---- in the world -----------------------------------------------------------------------------------------------
export class Cats {
  readonly colony: Colony; readonly ground: (x: number, z: number, y?: number) => number; readonly sea: (x: number, z: number) => boolean; private readonly meshes = new CatMeshes(); private readonly walker: Walker = { x: 0, z: 0, speed: 0 }; private readonly scares: Scare[] = []; private readonly pool: Scare[] = [];
  constructor(net: RoadNetwork, homes: readonly { x: number; z: number; yaw: number }[], physics: Physics, blocked: (x: number, z: number) => boolean, add: (o: THREE.Object3D) => void) {
    this.ground = (x, z, y) => World.surface(x, z, net, y); this.sea = (x, z) => coastField(x, z) > -0.5;
    // Dry land, off the carriageway, outside houses, and no wall, furniture or car in the way
    this.colony = new Colony(catHomes(net, homes), { height: this.ground, free: (x, y, z) => !this.sea(x, z) && net.fields(x, z)[0] > 0.2 && !blocked(x, z) && physics.capsuleFree(x, y, z, 0.2, 0.05) });
    add(this.meshes.root);
  }
  /** Drawn frames move the cats, as they do the birds. */
  frame(dt: number, time: number, cam: THREE.Vector3, player: { pos: THREE.Vector3; speed: number } | null, cars: Iterable<{ pos: THREE.Vector3; speed: number }>, seen: (x: number, z: number) => boolean): void {
    if (dt <= 0) return;
    this.scares.length = 0; let n = 0;
    for (const c of cars) if (Math.abs(c.speed) > 1) { const s = (this.pool[n++] ??= { x: 0, z: 0, r: 0 }); s.x = c.pos.x; s.z = c.pos.z; s.r = 4 + Math.abs(c.speed) * 0.8; /* a fast car is noticed earlier */ this.scares.push(s); }
    if (player) { this.walker.x = player.pos.x; this.walker.z = player.pos.z; this.walker.speed = Math.abs(player.speed); }
    this.colony.step(dt, cam.x, cam.z, player ? this.walker : null, this.scares, seen);
    this.meshes.update(this.colony.cats, time);
  }
}
