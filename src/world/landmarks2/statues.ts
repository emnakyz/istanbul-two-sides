/** Bronze sculptures (own designs): eagles, the bull of Altıyol, the sailors of Beşiktaş. */
import type { P3, RGB, Soup } from '../meshBuilder';
import { BRONZE, chamfer, cornice, type Fr, grow, Kit, mul, ngon, rect, TAU, unit, type XZ } from './kit';
import type { Generator } from './index';

/** Tapered capsule: two end points and their radii. */
export type Limb = readonly [ax: number, ay: number, az: number, bx: number, by: number, bz: number, ra: number, rb: number];
const GRANITE: RGB = [0.42, 0.4, 0.38], STONE: RGB = [0.72, 0.69, 0.62];
/** Bronze, greener where rain settles. */
export const patina = (p: P3): RGB => { const t = 0.5 + 0.5 * Math.sin(p[0] * 5.1 + p[1] * 3.3) * Math.sin(p[2] * 4.7 - p[1] * 2.1), g = 0.22 * t * t; return [BRONZE[0] * (1.05 - g), BRONZE[1] * (1 + g * 0.9), BRONZE[2] * (1 + g * 2.4)]; };

/** Limbs melted together (smooth minimum of their distances); the surface comes from surface nets on a grid of `cell` metres. */
export function sculpt(o: Soup, f: Fr, limbs: readonly Limb[], cell: number, blend: number): void {
  if (o.mute) return;
  const pad = blend + cell * 3, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const l of limbs) for (let a = 0; a < 3; a++) { const R = Math.max(l[6], l[7]) + pad; lo[a] = Math.min(lo[a]!, l[a]! - R, l[a + 3]! - R); hi[a] = Math.max(hi[a]!, l[a]! + R, l[a + 3]! + R); }
  const [nx, ny, nz] = lo.map((v, a) => Math.ceil((hi[a]! - v) / cell) + 1) as [number, number, number], F = new Float32Array(nx * ny * nz).fill(1e3), id = (x: number, y: number, z: number): number => x + nx * (y + ny * z), at = (a: number, i: number): number => lo[a]! + i * cell;
  for (const l of limbs) {
    const R = Math.max(l[6], l[7]) + pad, dx = l[3] - l[0], dy = l[4] - l[1], dz = l[5] - l[2], L = dx * dx + dy * dy + dz * dz || 1e-9, r0 = [0, 1, 2].map((a) => Math.max(0, Math.floor((Math.min(l[a]!, l[a + 3]!) - R - lo[a]!) / cell))), r1 = [nx, ny, nz].map((n, a) => Math.min(n - 1, Math.ceil((Math.max(l[a]!, l[a + 3]!) + R - lo[a]!) / cell)));
    for (let z = r0[2]!; z <= r1[2]!; z++) for (let y = r0[1]!; y <= r1[1]!; y++) for (let x = r0[0]!; x <= r1[0]!; x++) {
      const p = at(0, x) - l[0], q = at(1, y) - l[1], s = at(2, z) - l[2], t = Math.max(0, Math.min(1, (p * dx + q * dy + s * dz) / L)), v = Math.hypot(p - dx * t, q - dy * t, s - dz * t) - l[6] - (l[7] - l[6]) * t, i = id(x, y, z), w = F[i]!, h = Math.max(blend - Math.abs(v - w), 0) / blend; F[i] = Math.min(v, w) - (h * h * blend) / 4;
    }
  }
  // One vertex per cell that the surface crosses, at the mean of its edge crossings; normal from the field
  interface V { p: P3; n: P3 } const cells = new Map<number, V>(), vert = (x: number, y: number, z: number): V => {
    const key = id(x, y, z), old = cells.get(key); if (old) return old; let c = 0; const s = [0, 0, 0], g: [number, number, number] = [0, 0, 0];
    for (let e = 0; e < 12; e++) { const a = e >> 2, A: [number, number, number] = [x, y, z]; A[(a + 1) % 3]! += e & 1; A[(a + 2) % 3]! += (e >> 1) & 1; const B: [number, number, number] = [...A]; B[a]!++; const v0 = F[id(...A)]!, v1 = F[id(...B)]!; g[a]! += v1 - v0; if (v0 < 0 !== v1 < 0) { c++; for (let q = 0; q < 3; q++) s[q]! += A[q]! + (q === a ? v0 / (v0 - v1) : 0); } }
    const r: V = { p: [at(0, s[0]! / c), at(1, s[1]! / c), at(2, s[2]! / c)], n: unit(g) }; cells.set(key, r); return r;
  };
  const put = (v: V): void => { const w = f.at(v.p), n = f.dir(v.p, v.n), c = patina(v.p); o.vert(w[0], w[1], w[2], n[0], n[1], n[2], v.p[0] + v.p[2], v.p[1], c[0], c[1], c[2]); };
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) for (let a = 0; a < 3; a++) {
    const v = F[id(x, y, z)]! < 0; if (v === F[id(x + +(a === 0), y + +(a === 1), z + +(a === 2))]! < 0) continue;
    const c = (i: number, j: number): V => (a === 0 ? vert(x, y - i, z - j) : a === 1 ? vert(x - j, y, z - i) : vert(x - i, y - j, z)), q = [c(1, 1), c(0, 1), c(0, 0), c(1, 0)]; for (const i of v ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) put(q[i]!);
  }
}

/** Feather: flat lens along a slightly bowed line in the plane of the wing. */
function feather(k: Kit, f: Fr, a: P3, dir: P3, len: number, w: number, bow: number, near = false): void {
  const d = unit(dir), side = Math.abs(d[0]) > 0.9; // the tube turns its first half axis to z there
  k.tube(near ? k.D('metalB') : k.S('metalB'), f, [0, 0.35, 0.7, 0.93, 1].map((t) => [a[0] + d[0] * len * t, a[1] + d[1] * len * t, a[2] + d[2] * len * t + bow * t * t] as P3), (t) => { const q = w * [0.5, 0.95, 1, 0.6, 0.08][Math.round(t * 4)]!, e = w * 0.16 + 0.006; return side ? [e, q] : [q, e]; }, 6, (p) => mul(patina(p), 0.85 + 0.3 * Math.min(1, Math.abs(p[0]) / 2.4)));
}
/** Eagle facing +z, about 1.7 units high without its wings. `up` 0: wings spread wide, 1: swept upwards. */
function eagle(k: Kit, f: Fr, s: number, up: number): void {
  const m = (l: Limb): Limb => l.map((v) => v * s) as unknown as Limb, limbs: Limb[] = ([[0, 0.5, -0.1, 0, 1.12, 0.06, 0.24, 0.3], [0, 1.1, 0.06, 0, 1.42, 0.1, 0.27, 0.17], [0, 1.42, 0.1, 0, 1.62, 0.16, 0.16, 0.155], [0, 1.64, 0.18, 0, 1.63, 0.34, 0.12, 0.065], [0, 0.55, -0.14, 0, 0.22, -0.42, 0.18, 0.09]] as const).map(m);
  for (const e of [-1, 1]) {
    const A: P3 = [e * 0.24, 1.2, 0], B: P3 = [e * (0.72 - 0.2 * up), 1.42 + 0.3 * up, -0.14], C: P3 = [e * (1.3 - 0.55 * up), 1.62 + 0.75 * up, -0.08], F: P3 = [e * 0.17, 0.06, 0.08];
    limbs.push(m([e * 0.13, 0.55, 0.04, e * 0.17, 0.28, 0.1, 0.16, 0.09]), m([e * 0.17, 0.28, 0.1, ...F, 0.075, 0.06]), m([...A, ...B, 0.15, 0.1]), m([...B, ...C, 0.1, 0.07]), m([...F, e * 0.17, 0.03, -0.1, 0.05, 0.028])); for (const t of [-0.55, 0, 0.55]) limbs.push(m([...F, F[0] + 0.2 * Math.sin(t), 0.035, 0.08 + 0.24 * Math.cos(t), 0.055, 0.03]));
    // Long flight feathers, and shorter coverts lying in front of them
    const on = (p: P3, q: P3, t: number, z = 0): P3 => [(p[0] + (q[0] - p[0]) * t) * s, (p[1] + (q[1] - p[1]) * t) * s, (p[2] + (q[2] - p[2]) * t + z) * s];
    for (let i = 0; i < 9; i++) { const t = i / 8, a = 1.35 - 1.25 * up + (1.55 - 0.47 * up) * t, x = e * Math.sin(a), y = Math.cos(a); feather(k, f, on(C, B, t * 0.12), [x, y, -0.14], s * (1.3 - 0.42 * t), s * 0.105, -0.1 * s); feather(k, f, on(C, B, t * 0.16, 0.05), [x, y, -0.1], s * (0.62 - 0.2 * t), s * 0.09, -0.05 * s, true); }
    for (let i = 0; i < 10; i++) { const t = i / 9, a = 0.42 - 0.62 * t + 0.7 * up * (1 - 0.6 * t), x = e * Math.sin(a), y = -Math.cos(a), p = (z: number): P3 => (t < 0.55 ? on(C, B, 0.12 + (t / 0.55) * 0.88, z) : on(B, A, (t - 0.55) / 0.45, z)); feather(k, f, p(0), [x, y, -0.22], s * (0.86 - 0.12 * t), s * 0.095, -0.08 * s); feather(k, f, p(0.06), [x, y, -0.12], s * 0.42, s * 0.085, -0.03 * s, true); }
  }
  sculpt(k.S('metalB'), f, limbs, 0.052 * s, 0.09 * s); for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.17; feather(k, f, [Math.sin(a) * 0.1 * s, 0.42 * s, (-0.3 - Math.abs(i - 3) * 0.012) * s], [Math.sin(a), -0.62, -0.75], s * 0.78, s * 0.095, 0.05 * s); }
  // Hooked beak and brow
  k.tube(k.S('metalB'), f, ([[0, 1.645, 0.36], [0, 1.65, 0.45], [0, 1.62, 0.53], [0, 1.55, 0.555]] as const).map((p) => mul(p, s)), (t) => s * [0.075, 0.062, 0.04, 0.008][Math.round(t * 3)]!, 8, mul(BRONZE, 1.5)); for (const e of [-1, 1]) k.rod(k.S('metalB'), f, [e * 0.07 * s, 1.7 * s, 0.33 * s], [e * 0.145 * s, 1.71 * s, 0.19 * s], 0.026 * s, BRONZE, 6);
}

/** Standing bull looking along +x, head raised; feet at y = 0. */
function bull(k: Kit, f: Fr): void {
  const limbs: Limb[] = [[-1.02, 1.32, 0, -0.2, 1.22, 0, 0.42, 0.44], [-0.3, 1.16, 0, 0.6, 1.24, 0, 0.45, 0.53], [0.55, 1.3, 0, 0.86, 1.24, 0, 0.53, 0.49], [0.35, 1.62, 0, 0.92, 1.72, 0, 0.27, 0.32], [0.8, 1.5, 0, 1.36, 1.92, 0, 0.42, 0.28], [0.8, 1.8, 0, 1.28, 2.1, 0, 0.29, 0.22], [1.0, 1.02, 0, 1.4, 1.62, 0, 0.16, 0.12], [1.38, 2.02, 0, 1.78, 1.86, 0, 0.245, 0.165], [1.76, 1.85, 0, 1.93, 1.77, 0, 0.165, 0.15], [1.5, 1.86, 0, 1.8, 1.72, 0, 0.13, 0.09], [1.37, 2.16, -0.15, 1.37, 2.16, 0.15, 0.13, 0.13], [-1.3, 1.5, 0, -1.42, 1.42, 0, 0.12, 0.07]];
  for (const e of [-1, 1]) { const u = e * 0.13, z = e * 0.3; limbs.push([0.72, 1.2, z, 0.8 + u, 0.74, z, 0.25, 0.145], [0.8 + u, 0.74, z, 0.76 + u, 0.36, z, 0.125, 0.08], [0.76 + u, 0.36, z, 0.78 + u, 0.12, z, 0.08, 0.1], [0.78 + u, 0.08, z, 0.87 + u, 0.07, z, 0.115, 0.1], [-0.98, 1.24, e * 0.24, -1.0 - u, 0.86, z, 0.36, 0.2], [-1.0 - u, 0.86, z, -1.24 - u, 0.56, z, 0.17, 0.095], [-1.24 - u, 0.56, z, -1.14 - u, 0.14, z, 0.088, 0.092], [-1.12 - u, 0.08, z, -1.02 - u, 0.07, z, 0.115, 0.1], [1.3, 2.14, e * 0.22, 1.2, 2.08, e * 0.5, 0.075, 0.035], [1.6, 2.06, e * 0.17, 1.52, 2.1, e * 0.2, 0.05, 0.05]); }
  const o = k.S('metalB'), dark: RGB = [0.05, 0.035, 0.02]; sculpt(o, f, limbs, 0.066, 0.13);
  for (const e of [-1, 1]) { k.tube(o, f, [[1.36, 2.18, e * 0.18], [1.36, 2.24, e * 0.4], [1.42, 2.33, e * 0.58], [1.54, 2.45, e * 0.62], [1.65, 2.55, e * 0.57]], (t) => 0.095 * (1 - t * 0.85), 9, mul(BRONZE, 1.35)); k.rod(o, f, [1.6, 2.0, e * 0.19], [1.63, 1.99, e * 0.235], 0.035, dark, 8, 0.012); k.rod(o, f, [1.98, 1.8, e * 0.07], [2.075, 1.79, e * 0.085], 0.032, dark, 7, 0.02); }
  k.tube(o, f, [[-1.4, 1.46, 0], [-1.54, 1.34, 0.02], [-1.6, 1.05, 0.06], [-1.56, 0.75, 0.1]], () => 0.04, 7, patina); k.tube(o, f, [[-1.56, 0.78, 0.1], [-1.57, 0.62, 0.1], [-1.52, 0.42, 0.12]], (t) => [0.05, 0.095, 0.012][Math.round(t * 2)]!, 8, patina);
}

interface Pose { lean: number; look: number; hands: readonly [P3, P3]; elbows: readonly [P3, P3]; feet: readonly [P3, P3]; knees: readonly [P3, P3] }
/** Sailor about 2.7 m tall, facing +z: round cap, square collar, wide trousers. */
function sailor(k: Kit, f: Fr, q: Pose): void {
  const n = 1.22, L = q.lean, hz = L * 1.35 + 0.05, limbs: Limb[] = [[0, 1.12, 0, 0, 1.66, L, 0.2, 0.235], [-0.12, 1.08, 0, 0.12, 1.08, 0, 0.18, 0.18], [-0.2, 1.72, L, 0.2, 1.72, L, 0.135, 0.135], [0, 1.86, L * 1.25, 0, 2.1, hz, 0.085, 0.1], [0, 2.09, hz + 0.01, 0, 2.15, hz, 0.125, 0.135], [Math.sin(q.look) * 0.13, 2.09, hz + Math.cos(q.look) * 0.13, Math.sin(q.look) * 0.16, 2.07, hz + Math.cos(q.look) * 0.16, 0.03, 0.022], [-0.15, 1.8, L - 0.13, 0.15, 1.8, L - 0.13, 0.05, 0.05], [-0.13, 1.62, L - 0.2, 0.13, 1.62, L - 0.2, 0.05, 0.05]];
  for (const i of [0, 1] as const) { const e = i ? 1 : -1, E = q.elbows[i], H = q.hands[i], K = q.knees[i], T = q.feet[i], past = (a: 0 | 1 | 2): number => H[a] + (H[a] - E[a]) * 0.22; limbs.push([e * 0.27, 1.72, L, ...E, 0.105, 0.082], [...E, ...H, 0.08, 0.055], [...H, past(0), past(1), past(2), 0.062, 0.045], [e * 0.12, 1.05, 0, ...K, 0.165, 0.125], [...K, T[0], T[1] + 0.12, T[2], 0.12, 0.145], [T[0], T[1] + 0.055, T[2], T[0] + e * 0.05, T[1] + 0.05, T[2] + 0.22, 0.075, 0.06]); }
  sculpt(k.S('metalB'), f, limbs.map((l) => l.map((v) => v * n) as unknown as Limb), 0.079, 0.075); k.turn(k.S('metalB'), 0, 2.2 * n, hz * n, [[0.148 * n, -0.05], [0.152 * n, 0.015], [0.205 * n, 0.045], [0.21 * n, 0.07], [0.17 * n, 0.1], [0, 0.11]], 14, mul(BRONZE, 1.15), { f });
}

export const statue: Generator = (l, b, det, out) => {
  const k = new Kit(l, b, det, out, (_lo, hi) => hi + 0.02), f = k.f, low = k.low - 0.6;
  if (l.id === 'kadikoy-boga') { // low block of rough granite
    const p = chamfer(2, 1.05, 0.12); k.ring(p, [[0.28, low], [0.28, 0.12], [0.2, 0.18], [0, 0.18], [0, 0.62], [-0.06, 0.68]], 'stone', GRANITE); k.cap(grow(p, -0.06), 0.68, 'stone', mul(GRANITE, 1.15)); k.solid(0, low, 0.68, 0, 2.1, 1.15); k.solid(0, 0.6, 2.8, 0, 1.7, 0.5); bull(k, f.sub(-0.2, 0.67, 0));
  } else if (l.id === 'carsi-kartal') { // round steps, column with capital, eagle with spread wings
    k.turn(k.S('stone'), 0, 0, 0, [[2, low], [2, 0.16], [1.96, 0.18], [1.55, 0.18], [1.55, 0.36], [1.5, 0.38], [0.9, 0.38]], 32, STONE); const p = chamfer(0.78, 0.78, 0.14); k.ring(p, [[0.12, 0.36], [0.12, 0.6], [0, 0.72], [0, 1.6], ...cornice(1.6, 0.14, 0.22)], 'stone', STONE); k.cap(grow(p, 0.12), 1.83, 'stone', STONE); for (const { sf, len } of k.edges(p)) if (len > 1) sf.panel(k.S('metalB'), 0.2, 0.85, len - 0.2, 1.45, mul(BRONZE, 1.3), 0.02);
    k.column(0, 1.82, 0, 2.2, 0.36, STONE, { mat: 'stone', seg: 20 }); k.turn(k.S('metalB'), 0, 4, 0, [[0.55, 0], [0.55, 0.1], [0.36, 0.16], [0.32, 0.26], [0, 0.27]], 20, mul(BRONZE, 1.2)); eagle(k, f.sub(0, 4.25, 0), 1.08, 0.18); k.round(0, 0, 1.55, low, 0.36, 'platform'); k.solid(0, 0, 4, 0, 0.9, 0.9);
  } else { // Kartal: tapering stone out of a round pool, eagle with wings swept up
    k.turn(k.S('marbleB'), 0, 0, 0, [[3.3, low], [3.3, 0.42], [3.36, 0.48], [3.36, 0.58], [2.95, 0.58], [2.95, 0.1]], 40, mul(STONE, 1.1)); k.cap(ngon(3, 40), 0.12, 'marbleB', [0.3, 0.42, 0.44]); const w = f.at([0, 0.36, 0]); out.fountains.push([w[0], w[1], w[2], 2.96]); for (let i = 0; i < 4; i++) k.solid(0, low, 0.58, 0, 3.2, 1.35, (i * Math.PI) / 4, 'prop');
    const rows = ([[1.35, 1.1, 0.1], [1.2, 0.95, 1], [0.86, 0.72, 2.7], [0.8, 0.68, 3.5]] as const).map(([w, d, y]) => chamfer(w, d, 0.3).map((q) => [q[0], y, q[1]] as P3)); for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) f.face(k.S('stone'), [rows[j]![i]!, rows[j]![(i + 1) % 8]!, rows[j + 1]![(i + 1) % 8]!, rows[j + 1]![i]!], mul(STONE, i % 2 ? 0.9 : 1));
    const p = chamfer(0.8, 0.68, 0.3); k.ring(p, [[0, 3.45], [0.12, 3.55], [0.12, 3.72], [0, 3.76]], 'stone', STONE); k.cap(p, 3.76, 'stone', STONE); eagle(k, f.sub(0, 3.75, 0), 1.5, 0.95); f.box(k.S('metalB'), -0.5, 1.5, 0.7, 0.5, 2.1, 0.96, mul(BRONZE, 1.3), 'flrtd');
    for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU; k.turn(k.D('metalB'), Math.sin(a) * 2.4, 0.3, Math.cos(a) * 2.4, [[0.05, 0], [0.04, 0.16], [0, 0.2]], 7, BRONZE); } for (const x of [-5.6, 5.6]) k.flag(x, -3.4, 9); k.solid(0, 0, 5, 0, 1.2, 1);
  }
  k.poi();
};

export const monument: Generator = (l, b, det, out) => {
  const k = new Kit(l, b, det, out, (_lo, hi) => hi + 0.02), f = k.f, low = k.low - 0.6, o = k.S('metalB');
  for (const [i, [w, d]] of ([[4.5, 3], [4.05, 2.55], [3.6, 2.1]] as const).entries()) { const y = 0.17 * (i + 1); k.ring(rect(-w, -d, w, d), [[0, i ? y - 0.18 : low], [0, y - 0.02], [-0.03, y], [-0.46, y]], 'stone', mul(STONE, 0.92)); k.solid(0, low, y, 0, w, d, 0, 'platform'); } k.cap(rect(-3.2, -1.7, 3.2, 1.7), 0.51, 'stone', mul(STONE, 0.92));
  // Plinth in the shape of a prow with bronze waves round it
  const hull: XZ[] = [[-2.5, 1.2], [1.2, 1.2], [2.3, 0.7], [3, 0], [2.3, -0.7], [1.2, -1.2], [-2.5, -1.2]]; k.ring(hull, [[-0.12, 0.5], [0, 1.2], [0.06, 1.9], [0.16, 1.92], [0.16, 2.02], [0.06, 2.04], [0.06, 2.2], [-0.02, 2.24]], 'stone', STONE); k.cap(hull, 2.235, 'stone', mul(STONE, 0.95)); k.solid(-0.4, 0.4, 5, 0, 2.2, 1.25); k.solid(2.2, 0.4, 2.4, 0, 0.7, 0.6);
  for (const { sf, len } of k.edges(hull)) { const n = Math.max(2, Math.round(len / 0.3)), w = len / n; for (let i = 0; i < n; i++) k.tube(k.D('metalB'), sf, [[i * w, 0.62, 0], [(i + 0.5) * w, 0.78 + 0.05 * Math.sin(i * 1.7), 0.04], [(i + 1) * w, 0.62, 0]], () => 0.035, 5, patina); } for (const q of [f, f.sub(0, 0, 0, Math.PI)]) q.box(o, q === f ? -1.7 : -0.7, 1.1, 1.1, q === f ? 0.7 : 1.7, 1.65, 1.27, mul(BRONZE, 1.3), 'flrtd');
  // Lookout at the bow, helmsman at the wheel, one hauling the halyard; all face +x
  const F = (x: number, z: number): Fr => f.sub(x, 2.23, z, Math.PI / 2), feet = (a: number): Pose['feet'] => [[-0.17, 0, -a], [0.17, 0, a]], knees = (a: number): Pose['knees'] => [[-0.15, 0.58, 0.05 - a * 0.35], [0.15, 0.6, a * 0.6 + 0.1]];
  sailor(k, F(1.75, 0), { lean: 0.07, look: 0.1, hands: [[-0.34, 1.12, 0.05], [0.14, 2.12, 0.22]], elbows: [[-0.42, 1.42, -0.02], [0.48, 1.98, 0.18]], feet: feet(0.2), knees: knees(0.2) }); sailor(k, F(-0.15, 0.1), { lean: 0.05, look: -0.15, hands: [[-0.3, 1.52, 0.47], [0.3, 1.3, 0.47]], elbows: [[-0.42, 1.45, 0.18], [0.42, 1.38, 0.18]], feet: feet(0.12), knees: knees(0.12) }); sailor(k, F(-1.7, -0.1), { lean: -0.13, look: 0, hands: [[-0.05, 2.1, 0.3], [0.1, 1.62, 0.36]], elbows: [[-0.32, 1.95, 0.12], [0.36, 1.45, 0.1]], feet: [[-0.2, 0, 0.32], [0.2, 0, -0.26]], knees: [[-0.17, 0.62, 0.3], [0.16, 0.58, -0.05]] });
  const W = f.sub(0.52, 3.95, 0.1, Math.PI / 2); k.tube(o, W, Array.from({ length: 21 }, (_, i) => [Math.sin((i / 20) * TAU) * 0.5, Math.cos((i / 20) * TAU) * 0.5, 0] as P3), () => 0.035, 6, BRONZE); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; k.rod(o, W, [0, 0, 0], [Math.sin(a) * 0.68, Math.cos(a) * 0.68, 0], 0.024, BRONZE, 6); } k.tube(o, W, [[0, -1.72, 0.12], [0, -0.8, 0.12], [0, 0.05, 0.1]], (t) => 0.13 - 0.04 * t, 9, BRONZE);
  // Mast, yard, halyard and a sail filled by the wind
  k.rod(o, f, [-1.2, 2.23, 0], [-1.2, 7.6, 0], 0.075, BRONZE, 9, 0.035); k.rod(o, f, [-1.2, 6.2, -1.15], [-1.2, 6.2, 1.15], 0.04, BRONZE, 7); k.rod(o, f, [-1.2, 6.2, 0], [-1.25, 2.3, 0.06], 0.014, BRONZE, 5);
  k.surf(o, Array.from({ length: 9 }, (_, i) => Array.from({ length: 9 }, (_u, j) => { const u = i / 8, v = j / 8; return [-1.13 + Math.sin(v * Math.PI) * 0.6 * (0.35 + 0.65 * Math.sin(u * Math.PI)), 6.17 - 1.45 * v, (u - 0.5) * (2.1 + 0.5 * v)] as P3; })), patina, { both: true }); for (const z of [-3.6, 3.6]) k.flag(-6.4, z, 10); k.poi();
};
