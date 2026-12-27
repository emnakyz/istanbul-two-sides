/** Turns material soups into compact, indexed, transferable vertex buffers. Worker-safe: no DOM, no three.js objects. */
import { DECALS, SURFACES, SURFACE_NAMES, type Surface } from './layers';
import type { Soup } from './meshBuilder';

/** Mesh families; each becomes one draw call per chunk. */
export type Family = 'city' | 'patch' | 'paint' | 'roadDecal' | 'cloth' | 'glassRail';
export interface GeoData {
  family: Family; pos: Float32Array;
  /** Normal xyz + layer id. */
  nl: Int8Array; uv: Float32Array;
  /** Colour rgb + glow (0…2 stored as 0…255). */
  ce: Uint8Array; idx: Uint16Array | Uint32Array; sphere: [number, number, number, number]; min: number; max: number;
}
const layerOf = new Map<string, number>(SURFACE_NAMES.map((n, i) => [n, i]));
export const familyOf = (mat: string): Family => {
  if (mat === 'asphaltPatch' || mat === 'trackbed' || mat === 'rail') return 'patch';
  if (mat === 'cloth' || mat === 'glassRail') return mat;
  if ((DECALS as readonly string[]).includes(mat)) return mat as Family;
  if (!layerOf.has(mat)) throw new Error(`unknown world material "${mat}"`);
  return 'city';
};

export function packSoups(list: Iterable<readonly [mat: string, soup: Soup]>): GeoData[] {
  const by = new Map<Family, [number, Soup][]>();
  for (const [mat, s] of list) { if (!s.pos.length) continue; const f = familyOf(mat), a = by.get(f), e: [number, Soup] = [layerOf.get(mat) ?? 0, s]; if (a) a.push(e); else by.set(f, [e]); }
  return [...by].map(([f, soups]) => pack(f, soups));
}

const bits = new Float32Array(3), word = new Uint32Array(bits.buffer);
function pack(family: Family, soups: [number, Soup][]): GeoData {
  let total = 0; for (const [, s] of soups) total += s.pos.length / 3;
  const pos = new Float32Array(total * 3), nl = new Int8Array(total * 4), uv = new Float32Array(total * 2), ce = new Uint8Array(total * 4), idx = new Uint32Array(total);
  let size = 1024; while (size < total * 2) size *= 2; const table = new Int32Array(size).fill(-1), mask = size - 1;
  let n = 0, k = 0, x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  const byte = (v: number): number => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255));
  for (const [layer, s] of soups) {
    const at = (SURFACES[SURFACE_NAMES[layer]!] as Surface).atlas, ua = at ? at[0] : 0, va = at ? at[1] : 0, us = at ? at[2] : 1, vs = at ? at[3] : 1;
    for (let i = 0, c = s.pos.length / 3; i < c; i++) {
      const o = i * 3, p = n * 3, q = n * 4, t = n * 2;
      const x = (pos[p] = s.pos[o]!), y = (pos[p + 1] = s.pos[o + 1]!), z = (pos[p + 2] = s.pos[o + 2]!);
      nl[q] = Math.round(s.nor[o]! * 127); nl[q + 1] = Math.round(s.nor[o + 1]! * 127); nl[q + 2] = Math.round(s.nor[o + 2]! * 127); nl[q + 3] = layer;
      uv[t] = ua + s.uv[i * 2]! * us; uv[t + 1] = va + s.uv[i * 2 + 1]! * vs;
      ce[q] = byte(s.col[o]!); ce[q + 1] = byte(s.col[o + 1]!); ce[q + 2] = byte(s.col[o + 2]!); ce[q + 3] = byte(s.ext[i]! / 2);
      // Weld with an identical vertex if there is one
      bits[0] = x; bits[1] = y; bits[2] = z; let h = (Math.imul(word[0]!, 73856093) ^ Math.imul(word[1]!, 19349663) ^ Math.imul(word[2]!, 83492791)) >>> 0; h = (h ^ (h >>> 15)) & mask;
      let v = -1;
      for (; table[h] !== -1; h = (h + 1) & mask) {
        const e = table[h]!, a = e * 3, b = e * 4, d = e * 2;
        if (pos[a] === pos[p] && pos[a + 1] === pos[p + 1] && pos[a + 2] === pos[p + 2] && nl[b] === nl[q] && nl[b + 1] === nl[q + 1] && nl[b + 2] === nl[q + 2] && nl[b + 3] === layer && uv[d] === uv[t] && uv[d + 1] === uv[t + 1] && ce[b] === ce[q] && ce[b + 1] === ce[q + 1] && ce[b + 2] === ce[q + 2] && ce[b + 3] === ce[q + 3]) { v = e; break; }
      }
      if (v < 0) { v = n; table[h] = n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
      idx[k++] = v;
    }
  }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
  return { family, pos: pos.slice(0, n * 3), nl: nl.slice(0, n * 4), uv: uv.slice(0, n * 2), ce: ce.slice(0, n * 4), idx: n < 65536 ? new Uint16Array(idx) : idx, sphere: [cx, cy, cz, Math.hypot(x1 - cx, y1 - cy, z1 - cz)], min: y0, max: y1 };
}
export const buffersOf = (g: GeoData): ArrayBuffer[] => [g.pos.buffer, g.nl.buffer, g.uv.buffer, g.ce.buffer, g.idx.buffer] as ArrayBuffer[];

/** Welds a triangle soup of bare positions for the physics mesh. */
export function weld(v: readonly number[]): { v: Float32Array; i: Uint32Array } {
  const n = v.length / 3, out = new Float32Array(v.length), idx = new Uint32Array(n); let size = 1024; while (size < n * 2) size *= 2; const table = new Int32Array(size).fill(-1), mask = size - 1; let c = 0;
  for (let i = 0; i < n; i++) {
    bits[0] = v[i * 3]!; bits[1] = v[i * 3 + 1]!; bits[2] = v[i * 3 + 2]!; const x = bits[0]!, y = bits[1]!, z = bits[2]!; let h = (Math.imul(word[0]!, 73856093) ^ Math.imul(word[1]!, 19349663) ^ Math.imul(word[2]!, 83492791)) >>> 0; h = (h ^ (h >>> 15)) & mask; let e = -1;
    for (; table[h] !== -1; h = (h + 1) & mask) { const q = table[h]! * 3; if (out[q] === x && out[q + 1] === y && out[q + 2] === z) { e = table[h]!; break; } }
    if (e < 0) { e = c; table[h] = c; out[c * 3] = x; out[c * 3 + 1] = y; out[c * 3 + 2] = z; c++; }
    idx[i] = e;
  }
  // Triangles that collapsed to a line would make the physics engine reject the whole mesh
  let k = 0; for (let i = 0; i + 2 < n; i += 3) { const a = idx[i]!, b = idx[i + 1]!, d = idx[i + 2]!; if (a === b || b === d || a === d) continue; idx[k++] = a; idx[k++] = b; idx[k++] = d; }
  return { v: out.slice(0, c * 3), i: idx.slice(0, k) };
}
