/** Ferry lines across the Bosphorus: piers, courses and waiting places. */
import * as THREE from 'three';

/** Quay edge in front of the terminal, direction to the sea, distance of the berthed hull's axis, and a free place on the quay (along, inland). */
export interface Pier { id: string; name: string; x: number; z: number; yaw: number; out: number; /** Distance from the quay line 90 m before and after the berth. */ swing: number; land: readonly [number, number] }
export interface Line { stops: readonly [Pier, Pier]; /** Points between the piers, there and back. */ via: readonly (readonly (readonly [number, number])[])[] }
export const LINES: readonly Line[] = [
  { stops: [{ id: 'besiktas', name: 'Beşiktaş', x: -2436.9, z: -1345.8, yaw: 1.23, out: 9, swing: 31, land: [-20.5, 2.5] }, { id: 'uskudar', name: 'Üsküdar', x: -2001, z: -1075.2, yaw: -1.491, out: 9, swing: 24, land: [-21, 2.5] }], via: [[[-2290, -1400], [-2110, -1310]], [[-2130, -900], [-2360, -1100]]] },
  { stops: [{ id: 'karakoy', name: 'Karaköy', x: -2747.4, z: -667.8, yaw: 0.36, out: 15.8, swing: 18, land: [0, 4] }, { id: 'kadikoy', name: 'Kadıköy', x: -1947, z: -447.4, yaw: -1.512, out: 9, swing: 26, land: [-23, 2.5] }], via: [[[-2560, -690], [-2120, -585]], [[-2070, -300], [-2480, -400], [-2680, -474], [-2800, -476], [-2831.9, -485.5], [-2853.3, -511], [-2857.1, -544.1]]] },
];
/** Samples of a course. */
export const N = 600;
/** Closed course through both berths: samples of x, z, heading and distance; `dock` holds the distance of each berth. */
export function course(l: Line): { p: Float32Array; len: number; dock: [number, number] } {
  const berth = (s: Pier): { x: number; z: number; tx: number; tz: number; ox: number; oz: number } => { const ox = Math.sin(s.yaw), oz = Math.cos(s.yaw); return { x: s.x + ox * s.out, z: s.z + oz * s.out, tx: oz, tz: -ox, ox, oz }; };
  const pts: THREE.Vector3[] = [], at: number[] = [];
  for (const i of [0, 1] as const) { const b = berth(l.stops[i]), q = (f: number, o: number): void => { pts.push(new THREE.Vector3(b.x + b.tx * f + b.ox * o, 0, b.z + b.tz * f + b.oz * o)); }; q(-90, l.stops[i].swing); q(-50, 5); at.push(pts.length); q(0, 0); q(50, 5); q(90, l.stops[i].swing); for (const [x, z] of l.via[i]!) pts.push(new THREE.Vector3(x, 0, z)); }
  const c = new THREE.CatmullRomCurve3(pts, true, 'centripetal'), M = 4000, p = new Float32Array(N * 3), v = new THREE.Vector3(), w = new THREE.Vector3(), d = [0]; c.getPoint(0, v); for (let i = 1; i <= M; i++) { c.getPoint(i / M, w); d.push(d[i - 1]! + w.distanceTo(v)); v.copy(w); }
  const len = d[M]!; for (let i = 0, k = 0; i < N; i++) { const s = (i / N) * len; while (d[k + 1]! < s) k++; const u = (k + (s - d[k]!) / (d[k + 1]! - d[k]!)) / M; c.getPoint(u, v); c.getTangent(u, w); p.set([v.x, v.z, Math.atan2(w.x, w.z)], i * 3); }
  return { p, len, dock: at.map((k) => d[Math.round((k / pts.length) * M)]!) as [number, number] };
}
export function findPier(id: string): [line: number, stop: 0 | 1] { for (const [i, l] of LINES.entries()) for (const k of [0, 1] as const) if (l.stops[k].id === id) return [i, k]; throw new Error(`unknown pier ${id}`); }
/** Quay place where passengers wait. */
export function gate(id: string): { x: number; z: number; yaw: number } { const [i, k] = findPier(id), s = LINES[i]!.stops[k], ox = Math.sin(s.yaw), oz = Math.cos(s.yaw), [a, b] = s.land; return { x: s.x + oz * a - ox * b, z: s.z - ox * a - oz * b, yaw: s.yaw }; }
