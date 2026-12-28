/** Everything outside the playable city: hills covered with apartment blocks, the historic peninsula, business towers, islands and road continuations. */
import * as THREE from 'three';
import { Rng, clamp, smoothstep } from '../core/rng';
import { CHUNK, EUROPE, PENINSULA, ROADS, TERRAIN, ANATOLIA, hasChunk, heightAt, playDist, polySdf, type V2 } from './plan';
import { ChunkedBuilder, Frame, type RGB } from './meshBuilder';
import { stamp } from './landmarks';

/** Coastlines carried on to the horizon. */
const inland = (p: readonly V2[]): V2[] => p.filter(([, z]) => z > -2890);
/** The outline of Anatolia from the north-west corner on: down the Bosphorus, then east along the Marmara to Pendik. */
const ASIA = ((): V2[] => { const p = inland(ANATOLIA), east = p.findIndex(([x]) => x > 415); return [...p.slice(east + 1), ...p.slice(0, east)].filter(([x]) => x < 415); })();
const SHORES: readonly (readonly V2[])[] = [
  [[3400, -4600], [-1250, -4600], [-1420, -3600], [-1500, -2900], ...ASIA, [420, 168], [760, 196], [1200, 330], [1900, 470], [2700, 640], [3400, 700]],
  [[-6400, -4600], [-1700, -4600], [-1860, -3700], [-1980, -2900], ...inland(EUROPE).filter(([x]) => x > -3490), [-3500, -540], [-4300, -760], [-5200, -1300], [-6400, -1500]],
  // Historic peninsula south of the Golden Horn
  [[-6400, -1150], [-5200, -980], [-4350, -470], [-3700, -350], ...PENINSULA, [-3700, 380], [-4500, 640], [-6400, 1100]],
];
const shoreAt = (x: number, z: number): number => Math.min(...SHORES.map((p) => polySdf(p, x, z)));
function hillAt(x: number, z: number, d = shoreAt(x, z), out = playDist(x, z)): number {
  const base = heightAt(clamp(x, -3190, TERRAIN.x1), clamp(z, TERRAIN.z0 - 80, 200));
  const h = smoothstep(270, 1500, out) * smoothstep(0, 420, -d) * (72 + 34 * Math.sin(x / 310 + 1.3) + 22 * Math.sin(x / 130 - z / 240) + 16 * Math.sin(z / 170 + x / 420));
  return Math.max(base + h, 0) * smoothstep(5, -24, d) - 3 * smoothstep(-5, 9, d);
}
/** 0…1: paved, densely built land behind Beyoğlu, seen from Taksim Square. */
const town = (x: number, z: number): number => smoothstep(-3900, -3500, x) * smoothstep(-2700, -2900, x) * smoothstep(-2350, -2000, z) * smoothstep(-650, -900, z);
const inChunk = (x: number, z: number): boolean => hasChunk(Math.floor(x / CHUNK), Math.floor(z / CHUNK));

export function buildBackdrop(b: ChunkedBuilder): void {
  const r = new Rng(5353);
  // Land around the chunks, on the same 128 m grid; finer near the city
  for (let cx = -50; cx < 27; cx++) for (let cz = -36; cz < 9; cz++) {
    if (hasChunk(cx, cz)) continue; const x0 = cx * CHUNK, z0 = cz * CHUNK, mid = shoreAt(x0 + 64, z0 + 64); if (mid > 100) continue;
    const n = playDist(x0 + 64, z0 + 64) < 420 ? 4 : 2, S = CHUNK / n, o = b.soup(x0, z0, 'farLand'), H: number[][] = []; for (let i = -1; i <= n + 1; i++) H.push(Array.from({ length: n + 3 }, (_, j) => hillAt(x0 + i * S, z0 + (j - 1) * S)));
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const P = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]] as const; if (P.every(([a, c]) => H[a + 1]![c + 1]! < -2.4)) continue;
      for (const k of [0, 1, 2, 0, 2, 3]) { const [a, c] = P[k]!, x = x0 + a * S, z = z0 + c * S, hx = (H[a + 2]![c + 1]! - H[a]![c + 1]!) / (2 * S), hz = (H[a + 1]![c + 2]! - H[a + 1]![c]!) / (2 * S), l = Math.hypot(hx, 1, hz), g = 0.75 + 0.25 * Math.sin(x * 0.037 + z * 0.051), t = town(x, z); o.vert(x, H[a + 1]![c + 1]! - 0.12, z, -hx / l, 1 / l, -hz / l, x, z, (0.17 - 0.02 * t) * g, (0.2 - 0.055 * t) * g, (0.125 + 0.01 * t) * g); } }
  }

  // The coast road and its neighbours continue east of Pendik
  const east = ROADS.filter((rd) => rd.pts[rd.pts.length - 1]![0] > 385).map((rd) => { const p = rd.pts[rd.pts.length - 1]!, q = rd.pts[rd.pts.length - 2]!, l = Math.hypot(p[0] - q[0], p[1] - q[1]); return { rd, p, tx: (p[0] - q[0]) / l, tz: (p[1] - q[1]) / l }; });
  for (const { rd, p, tx, tz } of east) { const w = (rd.lanes * rd.laneW) / 2 + 0.6; for (let i = 0; i < 50; i++) { const a = i * 16 - 8, c = a + 16, o = b.soup(p[0] + tx * a, p[1], 'asphalt'), V = ([[a, w], [c, w], [c, -w], [a, -w]] as const).map(([s, f]) => { const x = p[0] + tx * s - tz * f, z = p[1] + tz * s + tx * f; return [x, Math.max(hillAt(p[0] + tx * s, p[1] + tz * s), i ? 0 : heightAt(x, z) - 0.05) + 0.25, z] as const; }); for (const k of [0, 1, 2, 0, 2, 3]) { const v = V[k]!; o.vert(v[0], v[1], v[2], 0, 1, 0, v[0], v[2], 0.8, 0.8, 0.8); } } }
  const corridor = (x: number, z: number): boolean => x > 380 && east.some(({ p, tx, tz }) => Math.abs((z - p[1]) * tx - (x - p[0]) * tz) < 24);

  // Apartment carpet: oriented in loose rows, taller towers on the ridges
  const mats = ['facade_modern_1', 'facade_modern_2', 'facade_modern_3', 'facade_old_1', 'facade_old_2'] as const, tint: RGB[] = [[0.95, 0.92, 0.86], [0.86, 0.8, 0.7], [0.92, 0.84, 0.74], [0.8, 0.8, 0.8], [0.93, 0.9, 0.9]];
  const block = (x: number, z: number, w: number, dp: number, h: number, yaw: number, lit = r.chance(0.6)): void => {
    const y = Math.min(...[[-w, -dp], [w, -dp], [w, dp], [-w, dp]].map(([a, c]) => hillAt(x + a! / 2, z + c! / 2))) - 1.5; if (y < 0.4) return;
    const m = r.pick(mats), k = r.range(0.75, 1.05), t = r.pick(tint), f = new Frame(x, y, z, yaw), o = b.soup(x, z, 'farRoof'); f.box(b.soup(x, z, m), -w / 2, 0, -dp / 2, w / 2, h, dp / 2, [t[0] * k, t[1] * k, t[2] * k], 'fblr', 1, lit ? r.range(0.05, 0.6) : 0);
    if (h < 26 && r.chance(0.65)) { const c: RGB = [0.36 * k, 0.15 * k, 0.09 * k], e = 0.6; f.quad(o, [-w / 2 - e, h, dp / 2 + e], [w / 2 + e, h, dp / 2 + e], [w / 2 - dp / 2, h + 2.8, 0], [-w / 2 + dp / 2, h + 2.8, 0], [0, 0, 1, 1], c); f.quad(o, [w / 2 + e, h, -dp / 2 - e], [-w / 2 - e, h, -dp / 2 - e], [-w / 2 + dp / 2, h + 2.8, 0], [w / 2 - dp / 2, h + 2.8, 0], [0, 0, 1, 1], c); f.quad(o, [w / 2 + e, h, dp / 2 + e], [w / 2 + e, h, -dp / 2 - e], [w / 2 - dp / 2, h + 2.8, 0], [w / 2 - dp / 2, h + 2.8, 0], [0, 0, 1, 1], c); f.quad(o, [-w / 2 - e, h, -dp / 2 - e], [-w / 2 - e, h, dp / 2 + e], [-w / 2 + dp / 2, h + 2.8, 0], [-w / 2 + dp / 2, h + 2.8, 0], [0, 0, 1, 1], c); }
    else f.quad(o, [-w / 2, h, dp / 2], [w / 2, h, dp / 2], [w / 2, h, -dp / 2], [-w / 2, h, -dp / 2], [0, 0, 1, 1], [0.32 * k, 0.31 * k, 0.29 * k]);
  };
  const rows = (x: number, z: number): number => Math.round(Math.sin(x / 260 + z / 330) * 3) * 0.3 + r.range(-0.08, 0.08) + (r.chance(0.5) ? Math.PI / 2 : 0);
  for (let i = 0; i < 27000; i++) {
    const x = r.range(-6000, 2500), z = r.range(-4200, 1000); if ([[-15, -15], [15, -15], [15, 15], [-15, 15]].some(([a, c]) => inChunk(x + a!, z + c!))) { r.next(); continue; }
    const out = playDist(x, z), keep = r.next(); if (keep < smoothstep(300, 3000, out) * 0.8 || shoreAt(x, z) > -26 || corridor(x, z) || (x > -384 && x < 384 && z > -350 && z < -318)) continue;
    const old = x < -2830 && z > -560, tower = !old && r.chance(out < 300 ? 0.04 : 0.1), w = tower ? r.range(18, 26) : r.range(12, 24), dp = tower ? w * 0.9 : r.range(11, 16); block(x, z, w, dp, tower ? r.range(38, 78) : old ? r.range(9, 18) : r.range(12, 27), rows(x, z));
  }
  // Business districts on the skyline: Levent – Maslak and Ataşehir
  for (const [cx, cz, n, R, h0, h1] of [[-2900, -2620, 34, 430, 90, 215], [-3050, -3500, 26, 380, 100, 230], [-560, -1240, 30, 360, 80, 190]] as const) for (let i = 0; i < n; i++) { const a = r.range(0, 6.28), t = Math.sqrt(r.next()) * R, x = cx + Math.cos(a) * t, z = cz + Math.sin(a) * t; if (inChunk(x, z)) continue; const w = r.range(24, 38); block(x, z, w, w * r.range(0.7, 1), r.range(h0, h1) * (1 - (t / R) * 0.4), r.range(0, 1.57), true); }
  // Tree clumps on the hills (seen only as distant dark mounds)
  for (let i = 0; i < 3600; i++) { const x = r.range(-5200, 2300), z = r.range(-3800, 900); if (inChunk(x - 12, z - 12) || inChunk(x + 12, z + 12) || shoreAt(x, z) > -14 || corridor(x, z)) continue; mound(b, x, hillAt(x, z) - 1, z, r.range(6, 15), r.range(6, 11), r); }
  // Çamlıca: wooded hill, television tower, large mosque; silhouettes of the imperial mosques on the peninsula
  for (let i = 0; i < 420; i++) { const a = r.range(0, 6.28), t = Math.sqrt(r.next()) * 300, x = -1180 + Math.cos(a) * t, z = -1300 + Math.sin(a) * t; if (!inChunk(x, z)) mound(b, x, hillAt(x, z) - 1, z, r.range(7, 16), r.range(7, 12), r); }
  tvTower(b, -1130, hillAt(-1130, -1240) - 2, -1240);
  for (const [x, z, k, m, yaw] of [[-1260, -1390, 1.5, 6, 2.6], [-3420, -120, 1.3, 4, 2.6], [-3190, -230, 0.8, 2, 2.6], [-3820, 60, 1.05, 2, 2.6], [-4150, -200, 1.1, 2, 2.6]] as const) if (!inChunk(x, z)) mosqueShape(b, x, hillAt(x, z) - 2, z, k, m, yaw);

  // Princes' Islands across the water
  for (const [cx, cz, rx, rz, h] of [[-1500, 2300, 420, 260, 120], [-880, 2700, 300, 230, 95], [-350, 2950, 210, 160, 62], [420, 2850, 130, 90, 34]] as const) {
    const o = b.soup(cx, cz, 'farLand'), hf = (a: number, t: number): number => { const e = 1 - t * t; return h * Math.pow(Math.max(0, e), 0.8) * (0.72 + 0.28 * Math.sin(a * 2 + cx) + 0.12 * Math.sin(a * 5 + cz)) - 2; };
    for (let i = 0; i < 40; i++) for (let j = 0; j < 9; j++) { const p = (a: number, t: number): readonly [number, number, number] => [cx + Math.cos(a) * rx * t * (1 + 0.12 * Math.sin(a * 3)), hf(a, t), cz + Math.sin(a) * rz * t * (1 + 0.1 * Math.cos(a * 4))]; const a0 = i / 40 * 6.2832, a1 = (i + 1) / 40 * 6.2832, t0 = j / 9, t1 = (j + 1) / 9, V = [p(a0, t0), p(a1, t0), p(a1, t1), p(a0, t1)]; for (const k of [0, 1, 2, 0, 2, 3]) { const v = V[k]!; o.vert(v[0], v[1], v[2], (v[0] - cx) / rx * 0.6, 0.75, (v[2] - cz) / rz * 0.6, v[0], v[2], 0.09, 0.13, 0.075); } }
    for (let i = 0; i < 60; i++) { const a = r.range(3.3, 6.1), t = r.range(0.62, 0.93), x = cx + Math.cos(a) * rx * t, z = cz + Math.sin(a) * rz * t; new Frame(x, hf(a, t) - 3, z, r.range(0, 3)).box(b.soup(cx, cz, 'farRoof'), -8, 0, -6, 8, r.range(9, 15), 6, [0.62, 0.55, 0.46], 'fblrt'); }
  }
  // Old quarters right behind Beyoğlu: small houses, close together. Last, so that the dice of everything above stay as they were
  for (let i = 0; i < 850; i++) { const x = r.range(-3640, -3080), z = r.range(-2100, -880); if ([[-13, -13], [13, -13], [13, 13], [-13, 13]].some(([a, c]) => inChunk(x + a!, z + c!)) || shoreAt(x, z) > -30) continue; block(x, z, r.range(10, 18), r.range(9, 13), r.range(9, 22), rows(x, z)); }
}
export function mound(b: ChunkedBuilder, x: number, y: number, z: number, r0: number, h: number, r: Rng, n = 7): void {
  const o = b.soup(x, z, 'farLand'), k = r.range(0.6, 1), c: RGB = [0.075 * k, 0.115 * k, 0.05 * k], ph = r.range(0, 6);
  for (let i = 0; i < n; i++) for (const [t0, t1, y0, y1] of [[1, 0.8, 0, 0.62], [0.8, 0, 0.62, 1]] as const) { const p = (q: number, t: number, yy: number): readonly [number, number, number] => { const a = (q / n) * 6.2832 + ph, k2 = 1 + 0.2 * Math.sin(a * 3 + ph); return [x + Math.cos(a) * r0 * t * k2, y + h * yy, z + Math.sin(a) * r0 * t * k2]; }; const V = [p(i, t0, y0), p(i, t1, y1), p(i + 1, t1, y1), p(i + 1, t0, y0)]; for (const j of [0, 1, 2, 0, 2, 3]) { const v = V[j]!; o.vert(v[0], v[1], v[2], (v[0] - x) / r0 * 0.8, 0.5, (v[2] - z) / r0 * 0.8, v[0], v[2], ...c); } }
}
const lathe = (p: [number, number][], n: number): THREE.BufferGeometry => new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), n);
/** Television tower with a waisted, elliptical shaft (own proportions). */
function tvTower(b: ChunkedBuilder, x: number, y: number, z: number): void {
  const m = new THREE.Matrix4().makeTranslation(x, y, z), o = b.soup(x, z, 'farRoof'), c: RGB = [0.52, 0.55, 0.58];
  stamp(o, lathe([[17, 0], [12, 40], [9.5, 90], [11.5, 135], [15, 165], [15.5, 195], [11, 225], [5.5, 240], [4, 245]], 20).scale(1, 1, 0.75), m, c); stamp(o, lathe([[2.6, 244], [2.2, 300], [1.1, 302], [0.8, 365], [0.05, 372]], 8), m, [0.75, 0.75, 0.76]); stamp(b.soup(x, z, 'lampPanel'), lathe([[15.7, 168], [16, 172], [15.7, 176]], 20).scale(1, 1, 0.77), m, [0.9, 0.85, 0.75]);
}
/** Silhouette of an imperial mosque: stepped mass, main dome with half domes, slender minarets. */
function mosqueShape(b: ChunkedBuilder, x: number, y: number, z: number, k: number, n: number, yaw: number): void {
  const M = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z), wall = b.soup(x, z, 'farRoof'), lead = b.soup(x, z, 'lead'), st: RGB = [0.62, 0.58, 0.51], pb: RGB = [0.36, 0.4, 0.44];
  const dome = (r: number, px: number, py: number, pz: number): void => stamp(lead, new THREE.SphereGeometry(r * k, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.85, 1).translate(px * k, py * k, pz * k), M, pb), box = (w: number, h: number, d: number, py: number, pz = 0): void => stamp(wall, new THREE.BoxGeometry(w * k, h * k, d * k).translate(0, (py + h / 2) * k, pz * k), M, st);
  box(52, 14, 50, 0); box(38, 8, 38, 14); box(26, 6, 26, 22); box(50, 9, 34, 0, 42); dome(13, 0, 28, 0); for (const [a, c] of [[14, 0], [-14, 0], [0, 14], [0, -14]] as const) dome(9.5, a, 21, c); for (const [a, c] of [[21, 21], [-21, 21], [21, -21], [-21, -21]] as const) dome(4.6, a, 14, c);
  for (const [a, c] of ([[27, 25], [-27, 25], [27, -25], [-27, -25], [26, 60], [-26, 60]] as const).slice(0, n)) { stamp(wall, lathe([[2.4, 0], [2.4, 16], [1.7, 18], [1.6, 38], [2.5, 39], [2.5, 40.5], [1.4, 40.6], [1.35, 52], [1.6, 52.5]], 10).scale(k, k, k).translate(a * k, 0, c * k), M, st); stamp(lead, lathe([[1.8, 52.4], [0.05, 65]], 10).scale(k, k, k).translate(a * k, 0, c * k), M, pb); }
}
