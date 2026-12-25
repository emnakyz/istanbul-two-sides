/** Nostalgic tram Kadıköy – Moda: a one-way loop on ordinary lanes, with rails in the asphalt and a contact wire over them. */
import * as THREE from 'three';
import type { Connector, Lane, LaneGraph } from '../ai/lanes';
import type { BoxCollider } from './buildings';
import { heightAt, type V2 } from './plan';
import { cumulative } from './roads';

/** Junctions in the order of the ride. */
const STOPS = ['Kd9', 'Kd10', 'Kd5', 'Kd4', 'X12', 'Kd3', 'Kd2', 'Kd15'] as const;
const GAUGE = 1.0, WIRE = 5.6;

/** Lanes and the ways through the junctions between them, closed to a ring. */
export function tramLine(g: LaneGraph): { lanes: Lane[]; links: Map<Lane, Connector> } {
  const seg = STOPS.map((from, i) => g.lanes.filter((l) => l.from === from && l.to === STOPS[(i + 1) % STOPS.length]));
  const go = (i: number, way: Connector[], first: Lane, l: Lane): Connector[] | null => {
    for (const k of l.out) if (i === STOPS.length ? k.b === first : seg[i]!.includes(k.b)) { const r = i === STOPS.length ? [...way, k] : go(i + 1, [...way, k], first, k.b); if (r) return r; } return null;
  };
  for (const l of seg[0]!) { const w = go(1, [], l, l); if (w) return { lanes: w.map((k) => k.a), links: new Map(w.map((k) => [k.a, k])) }; }
  return { lanes: [], links: new Map() };
}

export function buildTramTrack(g: LaneGraph, blocked: readonly BoxCollider[]): { root: THREE.Group; colliders: BoxCollider[] } {
  const { lanes, links } = tramLine(g), root = new THREE.Group(), colliders: BoxCollider[] = []; root.name = 'tram'; if (!lanes.length) return { root, colliders };
  const pts: V2[] = lanes.flatMap((l) => [...l.pts, ...links.get(l)!.pts.slice(1, -1)]); pts.push(pts[0]!); const { cum, len } = cumulative(pts);
  const dir = (i: number): V2 => { const a = pts[i ? i - 1 : pts.length - 2]!, b = pts[i === pts.length - 1 ? 1 : i + 1]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  // Rails: steel head and the dark groove beside it
  const strip = (off: number, w: number, lift: number, pos: number[], idx: number[]): void => { const n0 = pos.length / 3; pts.forEach((p, i) => { const [dx, dz] = dir(i); for (const s of [off - w / 2, off + w / 2]) { const x = p[0] - dz * s, z = p[1] + dx * s; pos.push(x, heightAt(x, z) + lift, z); } if (i) { const k = n0 + i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); } }); };
  const mesh = (build: (pos: number[], idx: number[]) => void, m: THREE.Material): void => { const pos: number[] = [], idx: number[] = []; build(pos, idx); const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); const o = new THREE.Mesh(geo, m); o.receiveShadow = true; root.add(o); };
  const lay = (color: number, metalness: number, roughness: number, k: number): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, metalness, roughness, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -k, polygonOffsetUnits: -k });
  mesh((p, i) => { for (const s of [-1, 1]) strip((s * GAUGE) / 2 - s * 0.055, 0.05, 0.012, p, i); }, lay(0x0c0c0d, 0, 0.95, 3)); mesh((p, i) => { for (const s of [-1, 1]) strip((s * GAUGE) / 2, 0.06, 0.014, p, i); }, lay(0x9a9da0, 0.9, 0.32, 4));
  // Contact wire, and a pole with a bracket every 28 m where the pavement is free
  const iron = new THREE.MeshStandardMaterial({ color: 0x22302c, roughness: 0.55, metalness: 0.4 }), M = new THREE.Matrix4(), box: THREE.Matrix4[] = [], pole: THREE.Matrix4[] = [], up = new THREE.Vector3(0, 0, 1), at: V2[] = [];
  const bar = (a: THREE.Vector3, b: THREE.Vector3, w: number): void => { const d = b.clone().sub(a), l = d.length(); box.push(M.clone().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(up, d.divideScalar(l)), new THREE.Vector3(w, w, l))); };
  const high = (i: number, off = 0, y = WIRE): THREE.Vector3 => { const p = pts[i]!, [dx, dz] = dir(i); return new THREE.Vector3(p[0] - dz * off, heightAt(p[0], p[1]) + y, p[1] + dx * off); };
  let hung = 0; for (let i = 1, last = -99; i < pts.length; i++) {
    if (cum[i]! - hung > 5 || i === pts.length - 1) { bar(high(pts.findIndex((_, k) => cum[k]! >= hung)), high(i), 0.018); hung = cum[i]!; }
    if (cum[i]! - last < 28 || cum[i]! > len - 14) continue;
    const l = lanes.find((q) => q.pts.includes(pts[i]!)); if (!l || Math.min(cum[i]! - cum[pts.indexOf(l.pts[0]!)]!, cum[pts.indexOf(l.pts[l.pts.length - 1]!)]! - cum[i]!) < 9) continue;
    const off = l.edge.hw - (l.edge.road.median / 2 + l.edge.road.laneW * (l.index + 0.5)) + 0.45, p = high(i, off, 0); // right of the direction of travel, just behind the kerb
    if (blocked.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < Math.max(c.hx, c.hz) + 0.7) || at.some((q) => Math.hypot(q[0] - p.x, q[1] - p.z) < 14)) continue;
    last = cum[i]!; at.push([p.x, p.z]); pole.push(new THREE.Matrix4().makeTranslation(p.x, p.y + 3.2, p.z)); colliders.push({ x: p.x, y: p.y + 3.2, z: p.z, hx: 0.09, hy: 3.2, hz: 0.09, yaw: 0, tag: 'pole' });
    bar(high(i, off, 6.05), high(i, -0.25, 5.95), 0.045); bar(high(i, off, 6.35), high(i, off * 0.35, 6), 0.02); bar(high(i, 0, 5.95), high(i), 0.03);
  }
  const many = (geo: THREE.BufferGeometry, l: THREE.Matrix4[]): void => { const o = new THREE.InstancedMesh(geo, iron, l.length); l.forEach((m, i) => o.setMatrixAt(i, m)); o.castShadow = true; o.computeBoundingSphere(); root.add(o); };
  many(new THREE.BoxGeometry(1, 1, 1), box); many(new THREE.CylinderGeometry(0.055, 0.085, 6.4, 10), pole);
  return { root, colliders };
}
