/** Hand-placed landmarks built from the same modular tools: mosque, ferry terminal, marina, station, petrol station, site, square, cafés. */
import * as THREE from 'three';
import { Rng } from '../core/rng';
import { CURB, RAIL_Z, heightAt } from './plan';
import { ChunkedBuilder, Frame, type RGB, type Soup } from './meshBuilder';
import type { BoxCollider, Placement } from './buildings';
import { darkUV, interiorUV, roadSignUV, signUV, specialUV, windowUV, SHOPS, type SPECIAL } from './signs';

const M = new THREE.Matrix4(), NM = new THREE.Matrix3(), V = new THREE.Vector3(), N = new THREE.Vector3();
/** Copies a three.js geometry into a soup with metric box-projected UVs. */
export function stamp(o: Soup, g: THREE.BufferGeometry, m: THREE.Matrix4, col: RGB, keepUv = false): void {
  const s = g.index ? g.toNonIndexed() : g, p = s.getAttribute('position'), n = s.getAttribute('normal'), t = s.getAttribute('uv'); NM.getNormalMatrix(m);
  for (let i = 0; i < p.count; i++) {
    V.fromBufferAttribute(p, i).applyMatrix4(m); N.fromBufferAttribute(n, i).applyMatrix3(NM).normalize();
    const ax = Math.abs(N.x), ay = Math.abs(N.y), az = Math.abs(N.z), u = keepUv ? t.getX(i) : ay > ax && ay > az ? V.x : ax > az ? V.z : V.x, v = keepUv ? t.getY(i) : ay > ax && ay > az ? V.z : V.y;
    o.vert(V.x, V.y, V.z, N.x, N.y, N.z, u, v, ...col);
  }
  if (s !== g) s.dispose(); g.dispose();
}
export const lathe = (pts: [number, number][], seg = 28): THREE.BufferGeometry => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
export const dome = (r: number, k = 0.92, seg = 32): THREE.BufferGeometry => lathe(Array.from({ length: 13 }, (_, i) => { const a = (1 - i / 12) * Math.PI / 2; return [Math.cos(Math.PI / 2 - a) * r + 0.001, Math.sin(Math.PI / 2 - a) * r * k] as [number, number]; }), seg);

export interface LandmarkOut { props: Placement[]; colliders: BoxCollider[]; flags: { x: number; y: number; z: number; yaw: number }[]; fountains: [number, number, number, number][]; pois: { id: string; name: string; x: number; z: number }[]; /** Dials: centre, facing and radius; the world turns their hands. */ clocks: { x: number; y: number; z: number; yaw: number; r: number }[]; }

export function buildLandmarks(b: ChunkedBuilder, det: ChunkedBuilder): LandmarkOut {
  const out: LandmarkOut = { props: [], colliders: [], flags: [], fountains: [], pois: [], clocks: [] };
  const r = new Rng(1453), P = out.props, C = out.colliders;
  const ground = (x: number, z: number): number => heightAt(x, z) + CURB;
  const solid = (f: Frame, x: number, y: number, z: number, hx: number, hy: number, hz: number, tag = 'building', yaw = 0): void => { const p = f.p(x, y, z); C.push({ x: p[0], y: p[1], z: p[2], hx, hy, hz, yaw: f.yaw + yaw, tag }); };
  const at = (f: Frame, x: number, y: number, z: number): THREE.Matrix4 => { const p = f.p(x, y, z); return M.makeRotationY(f.yaw).setPosition(p[0], p[1], p[2]).clone(); };

  // ---------------------------------------------------------------- Mosque
  {
    const cx = -121, cz = 40, gy = ground(cx, cz) + 0.7, f = new Frame(cx, gy, cz, -2.635), S = (m: string): Soup => b.soup(cx, cz, m), st: RGB = [0.93, 0.9, 0.84], lead: RGB = [0.42, 0.46, 0.5], w = 11, h = 10.5;
    f.box(S('stone'), -15, -3.2, -14, 15, 0, 19, [0.8, 0.78, 0.74], 'fblrt');
    for (let i = 0; i < 4; i++) f.box(S('marbleB'), -5, -0.18 * (i + 1), 19 + i * 0.36, 5, -0.18 * i, 19.36 + i * 0.36, [0.85, 0.84, 0.8], 'flrt');
    f.box(S('stone'), -w, 0, -w, w, h, w, st, 'fblr'); f.box(S('marbleB'), -w - 0.3, h, -w - 0.3, w + 0.3, h + 0.35, w + 0.3, st, 'fblrtd');
    // arched windows in two tiers on every side
    const arch = (sf: Frame, x: number, y: number, ww: number, hh: number, z = 0.03): void => {
      const g = S('glassWin'), fr = S('marbleB'), uv = darkUV, bar: RGB = [0.62, 0.6, 0.55]; for (let q = 1; q < 4; q++) { const X = x - ww + (q * ww) / 2, top = y + hh + Math.sqrt(1 - ((X - x) / ww) ** 2) * ww * 1.15; sf.box(fr, X - 0.025, y, z, X + 0.025, top, z + 0.05, bar, 'flr'); } for (let q = 1; q < 6; q++) sf.box(fr, x - ww, y + (q * hh) / 5 - 0.025, z, x + ww, y + (q * hh) / 5 + 0.025, z + 0.045, bar, 'fbt'); sf.quad(g, [x - ww, y, z], [x + ww, y, z], [x + ww, y + hh, z], [x - ww, y + hh, z], uv, [0.7, 0.75, 0.8], 2);
      for (let i = 0; i < 8; i++) { const a = Math.PI * i / 8, c = Math.PI * (i + 1) / 8, q = (t: number, k: number, zz: number): readonly [number, number, number] => [x + Math.cos(t) * ww * k, y + hh + Math.sin(t) * ww * 1.15 * k, zz]; sf.quad(g, [x, y + hh, z], q(a, 1, z), q(c, 1, z), [x, y + hh, z], uv, [0.7, 0.75, 0.8], 2); sf.quad(fr, q(a, 1, z + 0.05), q(a, 1.24, z + 0.05), q(c, 1.24, z + 0.05), q(c, 1, z + 0.05), [0, 0, 0.3, 0.3], i % 2 ? st : [0.72, 0.48, 0.4]); }
      sf.box(fr, x - ww * 1.24, y, 0, x - ww, y + hh, z + 0.06, st, 'flr'); sf.box(fr, x + ww, y, 0, x + ww * 1.24, y + hh, z + 0.06, st, 'flr'); sf.box(fr, x - ww * 1.3, y - 0.15, 0, x + ww * 1.3, y, z + 0.12, st, 'flrt');
    };
    for (let s = 0; s < 4; s++) { const a = s * Math.PI / 2, sf = new Frame(...f.p(Math.sin(a) * w, 0, Math.cos(a) * w), f.yaw + a); for (let i = -2; i <= 2; i++) { if (s !== 0) arch(sf, i * 4.1, 1.4, 0.75, 2.0); arch(sf, i * 4.1, 6.1, 0.62, 1.6); } }
    // drum, central dome, half domes, corner domes
    const oct = lathe([[8.6, 0], [8.6, 2.6], [8.9, 2.75], [8.9, 3.0]], 24); stamp(S('stone'), oct, at(f, 0, h + 0.35, 0), st); stamp(S('lead'), dome(8.8, 0.82, 40), at(f, 0, h + 3.3, 0), lead);
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, sf = new Frame(...f.p(Math.sin(a) * 8.6, h + 0.9, Math.cos(a) * 8.6), f.yaw + a); if (i % 2) sf.quad(S('glassWin'), [-0.45, 0, 0.08], [0.45, 0, 0.08], [0.45, 1.5, 0.08], [-0.45, 1.5, 0.08], darkUV, [0.7, 0.75, 0.8], 2); }
    for (const [x, z] of [[-9, -9], [9, -9], [-9, 9], [9, 9]] as const) { stamp(S('stone'), lathe([[2.1, 0], [2.1, 1.3], [2.3, 1.45]], 16), at(f, x, h + 0.3, z), st); stamp(S('lead'), dome(2.25, 0.9, 20), at(f, x, h + 1.7, z), lead); }
    for (const s of [-1, 1]) { stamp(S('lead'), dome(5.2, 0.6, 28), at(f, s * 6.2, h + 0.3, 0), lead); stamp(S('lead'), dome(5.2, 0.6, 28), at(f, 0, h + 0.3, s * 6.2), lead); }
    stamp(S('gold'), lathe([[0.02, 0], [0.16, 0.1], [0.05, 0.5], [0.2, 0.8], [0.05, 1.1], [0.13, 1.35], [0.01, 1.7]], 10), at(f, 0, h + 3.2 + 7.2, 0), [0.9, 0.68, 0.25]);
    // portico with five small domes
    for (let i = 0; i < 6; i++) { const x = -10 + i * 4; stamp(S('marbleB'), lathe([[0.42, 0], [0.42, 0.25], [0.3, 0.4], [0.27, 3.7], [0.45, 4.1], [0.45, 4.3]], 14), at(f, x, 0, w + 4.4), [0.9, 0.89, 0.85]); solid(f, x, 2, w + 4.4, 0.3, 2, 0.3); }
    f.box(S('stone'), -10.7, 4.3, w, 10.7, 5.3, w + 5, st, 'flrd'); f.quad(S('lead'), [-10.9, 5.32, w + 5.2], [10.9, 5.32, w + 5.2], [10.9, 5.6, w], [-10.9, 5.6, w], [0, 0, 20, 5], lead);
    for (let i = 0; i < 5; i++) stamp(S('lead'), dome(1.75, 0.8, 20), at(f, -8 + i * 4, 5.4, w + 2.4), lead);
    const door = new Frame(...f.p(0, 0, w), f.yaw); door.quad(S('wood'), [-1.3, 0, 0.06], [1.3, 0, 0.06], [1.3, 3.1, 0.06], [-1.3, 3.1, 0.06], [0, 0, 2.6, 3.1], [0.42, 0.26, 0.15]); door.box(S('marbleB'), -1.75, 0, 0, -1.3, 3.5, 0.16, st, 'flr'); door.box(S('marbleB'), 1.3, 0, 0, 1.75, 3.5, 0.16, st, 'flr'); door.box(S('marbleB'), -1.75, 3.1, 0, 1.75, 3.9, 0.16, st, 'ftd'); door.quad(S('sign'), [-1.6, 3.22, 0.18], [1.6, 3.22, 0.18], [1.6, 3.72, 0.18], [-1.6, 3.72, 0.18], specialUV('SAHİL CAMİİ'));
    // minarets
    for (const s of [-1, 1]) {
      const m = at(f, s * 12.6, 0, w + 1.6); stamp(S('stone'), lathe([[1.75, -1], [1.75, 6], [1.25, 7.6], [1.12, 21], [1.35, 21.6], [1.9, 22.3], [1.9, 23.4], [1.8, 23.4], [1.8, 22.6], [0.95, 22.6], [0.92, 29.4], [1.15, 29.7]], 18), m, st);
      stamp(S('lead'), lathe([[1.25, 29.6], [1.0, 31], [0.03, 37.2]], 18), m, lead); stamp(S('gold'), lathe([[0.02, 37], [0.12, 37.3], [0.03, 37.7], [0.13, 37.9], [0.01, 38.6]], 8), m, [0.9, 0.68, 0.25]); solid(f, s * 12.6, 8, w + 1.6, 1.4, 9, 1.4);
    }
    solid(f, 0, h / 2, 0, w, h / 2, w); solid(f, 0, h + 4, 0, 7, 4, 7);
    // platform is walkable
    solid(f, 0, -1.6, 2.5, 15, 1.6, 16.5, 'platform'); for (let i = 0; i < 4; i++) solid(f, 0, -0.18 * (i + 0.5) - 0.4, 19.18 + i * 0.36, 5, 0.5 - 0.09, 0.18, 'platform');
    // Şadırvan
    const q = new Frame(-139, ground(-139, 22), 22, 0); stamp(S('marbleB'), lathe([[2.0, 0], [2.0, 0.5], [1.5, 0.6], [1.5, 1.2], [1.35, 1.25]], 16), at(q, 0, 0, 0), [0.9, 0.89, 0.86]); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; stamp(S('marbleB'), lathe([[0.13, 0], [0.1, 0.2], [0.1, 2.7], [0.17, 2.9]], 10), at(q, Math.sin(a) * 3, 0, Math.cos(a) * 3), [0.88, 0.87, 0.83]); } stamp(S('wood'), lathe([[3.9, 2.85], [3.2, 3.1], [3.2, 2.9]], 24), at(q, 0, 0, 0), [0.5, 0.36, 0.24]); stamp(S('lead'), lathe([[3.9, 2.88], [2.6, 3.5], [1.4, 4.1], [0.05, 4.4]], 24), at(q, 0, 0, 0), lead); solid(q, 0, 0.6, 0, 1.5, 0.6, 1.5);
    out.pois.push({ id: 'mosque', name: 'Sahil Camii', x: cx, z: cz });
  }

  // ---------------------------------------------------------------- Ferry terminal
  {
    const x0 = 0, z0 = 170, gy = ground(x0, z0) + 0.12, f = new Frame(x0, gy, z0, 0), S = (m: string): Soup => b.soup(x0, z0, m), wc: RGB = [0.9, 0.89, 0.85], blue: RGB = [0.05, 0.14, 0.3], L = 17, D = 5.5;
    f.box(S('stone'), -L - 0.5, -0.6, -D - 0.5, L + 0.5, 0, D + 0.5, [0.75, 0.73, 0.7], 'fblrt'); solid(f, 0, -0.3, 0, L + 0.5, 0.3, D + 0.5, 'platform');
    for (const s of [0, 1]) { const sf = new Frame(...f.p(0, 0, s ? -D : D), s ? Math.PI : 0), g = S('shopGlass'), p = S('plaster'), fr = S('frame');
      for (let i = 0; i < 9; i++) { const a = -L + i * (2 * L / 9), c = a + 2 * L / 9; sf.box(p, a - 0.3, 0, -0.25, a + 0.3, 4.4, 0.08, wc, 'flr'); sf.quad(g, [a + 0.3, 0.1, -0.2], [c - 0.3, 0.1, -0.2], [c - 0.3, 3.4, -0.2], [a + 0.3, 3.4, -0.2], interiorUV('cafe', c - a - 0.6, 3.3, (i * 0.37) % 1), [0.8, 0.85, 0.9], 2); sf.quad(p, [a + 0.3, 3.4, 0], [c - 0.3, 3.4, 0], [c - 0.3, 4.4, 0], [a + 0.3, 4.4, 0], [a, 3.4, c, 4.4], wc); sf.quad(p, [a + 0.3, 3.4, -0.2], [c - 0.3, 3.4, -0.2], [c - 0.3, 3.4, 0], [a + 0.3, 3.4, 0], [0, 0, 3, 0.2], [0.5, 0.5, 0.5]); for (const k of [0.33, 0.66]) sf.box(fr, a + 0.3 + (c - a - 0.6) * k - 0.04, 0.1, -0.2, a + 0.3 + (c - a - 0.6) * k + 0.04, 3.4, -0.12, blue, 'flr'); sf.box(fr, a + 0.3, 2.5, -0.2, c - 0.3, 2.6, -0.12, blue, 'ftd'); } sf.box(p, L - 0.3, 0, -0.25, L, 4.4, 0.08, wc, 'flr');
      sf.quad(p, [-L, 4.4, 0], [L, 4.4, 0], [L, 7.2, 0], [-L, 7.2, 0], [0, 0, 34, 2.8], wc); for (let i = 0; i < 11; i++) { const m = -L + (i + 0.5) * (2 * L / 11); sf.quad(S('glassWin'), [m - 0.9, 5.0, 0.03], [m + 0.9, 5.0, 0.03], [m + 0.9, 6.6, 0.03], [m - 0.9, 6.6, 0.03], windowUV(i), [0.9, 0.9, 0.9], 0.2); for (const e of [-0.95, 0, 0.9]) sf.box(fr, m + e, 4.95, 0, m + e + 0.06, 6.65, 0.08, blue, 'flr'); sf.box(fr, m - 0.98, 4.9, 0, m + 0.98, 5.0, 0.12, blue, 'ftd'); }
      sf.box(fr, -L - 0.05, 4.35, 0, L + 0.05, 4.62, 0.1, blue, 'ftd'); sf.quad(S('sign'), [-5.2, 7.3, 0.62], [5.2, 7.3, 0.62], [5.2, 8.6, 0.62], [-5.2, 8.6, 0.62], specialUV('İSKELE'), [1, 1, 1], 2); sf.box(fr, -5.3, 7.2, 0.3, 5.3, 8.7, 0.6, blue, 'fblrtd'); }
    for (const s of [-1, 1]) f.quad(S('plaster'), s > 0 ? [L, 0, D] : [-L, 0, -D], s > 0 ? [L, 0, -D] : [-L, 0, D], s > 0 ? [L, 7.2, -D] : [-L, 7.2, D], s > 0 ? [L, 7.2, D] : [-L, 7.2, -D], [0, 0, 11, 7.2], wc);
    for (const s of [-1, 1]) { // the short ends: glazed below, windows above
      const sf = new Frame(...f.p(s * L, 0, 0), s * Math.PI / 2), g = S('shopGlass'), fr = S('frame'); sf.box(fr, -D, 4.35, 0, D, 4.62, 0.1, blue, 'ftd');
      for (const m of [-3.4, 0, 3.4]) { sf.quad(g, [m - 1.4, 0.1, 0.04], [m + 1.4, 0.1, 0.04], [m + 1.4, 3.4, 0.04], [m - 1.4, 3.4, 0.04], interiorUV('cafe', 2.8, 3.3, (m + 3.4) / 6.8), [0.8, 0.85, 0.9], 2); for (const k of [-1.46, -0.04, 1.38]) sf.box(fr, m + k, 0, 0, m + k + 0.08, 3.48, 0.1, blue, 'flr'); sf.box(fr, m - 1.46, 3.4, 0, m + 1.46, 3.5, 0.12, blue, 'ftd'); sf.box(fr, m - 1.4, 2.5, 0, m + 1.4, 2.58, 0.1, blue, 'ftd');
        sf.quad(S('glassWin'), [m - 0.9, 5.0, 0.03], [m + 0.9, 5.0, 0.03], [m + 0.9, 6.6, 0.03], [m - 0.9, 6.6, 0.03], windowUV(Math.round(m) + 5), [0.9, 0.9, 0.9], 0.2); for (const q of [-0.95, 0, 0.9]) sf.box(fr, m + q, 4.95, 0, m + q + 0.06, 6.65, 0.08, blue, 'flr'); sf.box(fr, m - 0.98, 4.9, 0, m + 0.98, 5.0, 0.12, blue, 'ftd'); }
    }
    const e = 1.3, y = 7.2, X = L + e, Z = D + e, rs = 2.4, ro = S('roof'), rc: RGB = [0.95, 0.9, 0.86]; f.quad(ro, [-X, y, Z], [X, y, Z], [X - Z, y + rs, 0], [-X + Z, y + rs, 0], [0, 0, 36, 7], rc); f.quad(ro, [X, y, -Z], [-X, y, -Z], [-X + Z, y + rs, 0], [X - Z, y + rs, 0], [0, 0, 36, 7], rc); f.quad(ro, [X, y, Z], [X, y, -Z], [X - Z, y + rs, 0], [X - Z, y + rs, 0], [0, 0, 13, 7], rc); f.quad(ro, [-X, y, -Z], [-X, y, Z], [-X + Z, y + rs, 0], [-X + Z, y + rs, 0], [0, 0, 13, 7], rc); f.box(S('wood'), -X, y - 0.18, -Z, X, y, Z, [0.8, 0.76, 0.7], 'fblrd');
    solid(f, 0, 3.6, 0, L, 3.6, D);
    for (const s of [-1, 1]) { const t = new Frame(s * 24, ground(s * 24, 176), 176, 0); t.box(S('metalB'), -0.08, 0, -0.08, 0.08, 9, 0.08, [0.8, 0.8, 0.8], 'fblr'); out.flags.push({ x: s * 24, y: t.oy + 9, z: 176, yaw: 0 }); solid(t, 0, 2, 0, 0.12, 2, 0.12, 'pole'); }
    P.push({ id: 'ferry', x: 6, y: 0, z: 207.5, yaw: Math.PI / 2 }); C.push({ x: 6, y: 2.5, z: 207.5, hx: 29.7, hy: 5, hz: 5.75, yaw: 0, tag: 'boat' });
    f.box(S('metalB'), 2, -0.35, 26.5, 6, -0.1, 34, [0.5, 0.52, 0.54], 'fblrtd');
    out.pois.push({ id: 'ferry', name: 'Pendik İskelesi', x: x0, z: 160 });
  }

  // ---------------------------------------------------------------- Marina
  {
    const wd: RGB = [0.86, 0.8, 0.72];
    for (const [i, x] of [-190, -157, -124].entries()) {
      const f = new Frame(x, 1.05, 152, 0), o = b.soup(x, 190, 'wood'); f.box(o, -1.4, -0.35, -0.5, 1.4, 0, 72, wd, 'fblrt'); solid(f, 0, -0.18, 36, 1.4, 0.18, 36.3, 'platform');
      const rampY = ground(x, 151) - 1.05; f.quad(o, [-1.2, rampY + 0.02, -1.6], [-1.2, 0.02, 1.4], [1.2, 0.02, 1.4], [1.2, rampY + 0.02, -1.6], [0, 0, 3, 2.4], wd); 
      for (let k = 0; k < 7; k++) { const z = 8 + k * 10; for (const s of [-1, 1]) { f.box(o, s > 0 ? 1.4 : -6.4, -0.3, z - 0.45, s > 0 ? 6.4 : -1.4, -0.02, z + 0.45, wd, 'fblrt'); stamp(b.soup(x, 190, 'concreteB'), lathe([[0.16, -4], [0.16, 1.7], [0.02, 1.85]], 10), at(f, s * 6.3, 0, z), [0.5, 0.46, 0.42]); if (r.chance(0.8)) P.push({ id: r.pick(['sailboat', 'yacht', 'yacht', 'fishing_boat', 'fishing_boat', 'sailboat']), x: x + s * 6.6, y: 0, z: 152 + z + 5, yaw: s > 0 ? -Math.PI / 2 : Math.PI / 2 }); } }
      if (i === 1) P.push({ id: 'lamp_promenade', x: x + 1.1, y: 1.05, z: 170, yaw: 0 });
    }
    // Breakwater of irregular boulders + small harbour light
    const o = b.soup(-160, 250, 'stone'); for (let i = 0; i < 620; i++) { const x = r.range(-250, -84), k = r.range(-1, 1), z = 248 + k * 6.5 + Math.sin(x * 0.03) * 3, s = r.range(0.9, 2.1), y = -0.8 + (1 - Math.abs(k)) * 2.9; const g = new THREE.IcosahedronGeometry(s, 0), pa = g.getAttribute('position'); for (let q = 0; q < pa.count; q++) { const hsh = Math.sin(pa.getX(q) * 91 + pa.getY(q) * 47 + pa.getZ(q) * 13 + i); pa.setXYZ(q, pa.getX(q) * (1 + hsh * 0.12), pa.getY(q) * 0.72, pa.getZ(q) * (1 - hsh * 0.12)); } g.computeVertexNormals(); const kk = r.range(0.5, 0.82); stamp(o, g, new THREE.Matrix4().makeRotationY(r.range(0, 6)).setPosition(x, y, z), [kk, kk * 0.97, kk * 0.92]); }
    const lf = new Frame(-86, 2, 249, 0); stamp(b.soup(-86, 249, 'plaster'), lathe([[1.7, -1], [1.5, 0], [0.95, 6.5], [1.35, 6.7], [1.35, 6.95], [0.8, 6.95]], 16), at(lf, 0, 0, 0), [0.92, 0.9, 0.86]); stamp(b.soup(-86, 249, 'frame'), lathe([[1.42, 2.2], [1.25, 4.2]], 16), at(lf, 0, 0, 0), [0.6, 0.05, 0.05]); stamp(b.soup(-86, 249, 'frame'), lathe([[0.75, 6.95], [0.75, 8.3], [0.95, 8.35], [0.05, 9.2]], 12), at(lf, 0, 0, 0), [0.6, 0.05, 0.05]);
    out.pois.push({ id: 'marina', name: 'Marina', x: -157, z: 146 });
  }

  // ---------------------------------------------------------------- Railway station
  {
    const x0 = 0, z0 = -192, gy = Math.max(ground(-20, z0 + 6), ground(20, z0 + 6)) + 0.1, f = new Frame(x0, gy, z0, 0), S = (m: string): Soup => b.soup(x0, z0, m), L = 21, D = 6, st: RGB = [0.86, 0.78, 0.66], tr: RGB = [0.92, 0.9, 0.85];
    f.box(S('stone'), -L - 1, -3, -D - 1, L + 1, 0, D + 1.2, [0.72, 0.7, 0.66], 'fblrt'); solid(f, 0, -1.5, 0.1, L + 1, 1.5, D + 1.1, 'platform');
    const hall = (sf: Frame, len: number): void => { const n = Math.round(len / 4.2), w = len / n; for (let i = 0; i < n; i++) { const a = -len / 2 + i * w, m = a + w / 2, o = S('plaster'); const q = (x: number, xx: number, y: number, yy: number): void => sf.quad(o, [x, y, 0], [xx, y, 0], [xx, yy, 0], [x, yy, 0], [x, y, xx, yy], st); q(a, m - 1.1, 0, 7.4); q(m + 1.1, a + w, 0, 7.4); q(m - 1.1, m + 1.1, 5.3, 7.4); sf.quad(S('glassWin'), [m - 1.1, 0.1, -0.22], [m + 1.1, 0.1, -0.22], [m + 1.1, 5.3, -0.22], [m - 1.1, 5.3, -0.22], windowUV(3), [0.8, 0.8, 0.8], 2); for (const e of [-1.1, -0.38, 0.32, 1.02]) sf.box(S('frame'), m + e, 0.1, -0.22, m + e + 0.08, 5.3, -0.12, [0.16, 0.1, 0.06], 'flr'); for (const y of [2.6, 4.2]) sf.box(S('frame'), m - 1.1, y, -0.22, m + 1.1, y + 0.1, -0.12, [0.16, 0.1, 0.06], 'ftd'); sf.box(S('marbleB'), m - 1.35, 5.3, 0, m + 1.35, 5.65, 0.14, tr, 'flrtd'); sf.box(S('marbleB'), a - 0.22, 0, 0, a + 0.22, 7.4, 0.1, tr, 'flr'); } sf.box(S('marbleB'), -len / 2 - 0.3, 7.2, 0, len / 2 + 0.3, 7.6, 0.4, tr, 'flrtd'); };
    hall(new Frame(...f.p(0, 0, D), 0), 2 * L); hall(new Frame(...f.p(0, 0, -D), Math.PI), 2 * L); hall(new Frame(...f.p(L, 0, 0), Math.PI / 2), 2 * D); hall(new Frame(...f.p(-L, 0, 0), -Math.PI / 2), 2 * D);
    const X = L + 0.8, Z = D + 0.8, y = 7.6, ro = S('roof'), rc: RGB = [0.92, 0.86, 0.82]; f.quad(ro, [-X, y, Z], [X, y, Z], [X - Z, y + 3, 0], [-X + Z, y + 3, 0], [0, 0, 43, 7], rc); f.quad(ro, [X, y, -Z], [-X, y, -Z], [-X + Z, y + 3, 0], [X - Z, y + 3, 0], [0, 0, 43, 7], rc); f.quad(ro, [X, y, Z], [X, y, -Z], [X - Z, y + 3, 0], [X - Z, y + 3, 0], [0, 0, 13, 7], rc); f.quad(ro, [-X, y, -Z], [-X, y, Z], [-X + Z, y + 3, 0], [-X + Z, y + 3, 0], [0, 0, 13, 7], rc);
    f.box(S('frame'), -6.2, 5.75, D, 6.2, 7.1, D + 0.32, [0.02, 0.05, 0.12], 'flrtd'); f.quad(S('sign'), [-6.1, 5.8, D + 0.34], [6.1, 5.8, D + 0.34], [6.1, 7.05, D + 0.34], [-6.1, 7.05, D + 0.34], specialUV('PENDİK İSTASYONU'), [1, 1, 1], 2);
    solid(f, 0, 3.8, 0, L, 3.8, D);
    // platform, canopy, tracks
    const py = gy; const pf = new Frame(0, py, RAIL_Z + 7, 0); pf.box(S('concreteB'), -60, -3, -3.6, 60, 0, 4, [0.7, 0.69, 0.66], 'fblrt'); pf.box(S('paint'), -60, 0.005, -3.3, 60, 0.012, -3.1, [0.9, 0.75, 0.1], 't'); solid(pf, 0, -1.5, 0.2, 60, 1.5, 3.8, 'platform');
    for (let i = -5; i <= 5; i++) { pf.box(S('metalB'), i * 9 - 0.1, 0, -0.1, i * 9 + 0.1, 3.6, 0.1, [0.2, 0.28, 0.33], 'fblr'); solid(pf, i * 9, 1.8, 0, 0.12, 1.8, 0.12, 'pole'); } pf.box(S('metalB'), -48, 3.6, -3, 48, 3.78, 3, [0.55, 0.58, 0.6], 'fblrtd');
    const tk = b.soup(0, RAIL_Z, 'gravel'); for (const z of [RAIL_Z, RAIL_Z - 5]) { for (let i = -48; i < 48; i++) { const xa = i * 8, tf = new Frame(xa, py - 1.1, z, 0); tf.box(b.soup(xa, z, 'gravel'), 0, -1.6, -2.3, 8, 0, 2.3, [0.62, 0.58, 0.54], 'ftb'); for (let q = 0; q < 12; q++) tf.box(b.soup(xa, z, 'concreteB'), q * 0.667, 0, -1.25, q * 0.667 + 0.25, 0.1, 1.25, [0.62, 0.6, 0.56], 'fblrt'); for (const s of [-0.75, 0.7]) tf.box(b.soup(xa, z, 'metalB'), 0, 0.1, s, 8, 0.25, s + 0.07, [0.34, 0.26, 0.2], 'fbt'); } } void tk;
    for (let i = -9; i <= 9; i++) { const cf = new Frame(i * 40, py - 1, RAIL_Z - 8.2, 0), o = b.soup(i * 40, RAIL_Z, 'metalB'), g: RGB = [0.45, 0.47, 0.48]; cf.box(o, -0.12, -1, -0.12, 0.12, 7.4, 0.12, g, 'fblr'); cf.box(o, -0.05, 6.6, 0, 0.05, 6.72, 9.4, g, 'lrtd'); cf.box(o, -20, 5.9, 3.2, 20, 5.92, 3.22, [0.05, 0.05, 0.05], 'ftd'); cf.box(o, -20, 5.9, 8.2, 20, 5.92, 8.22, [0.05, 0.05, 0.05], 'ftd'); }
    // Edge of the city: fence towards the streets, retaining wall and a belt of trees behind the tracks
    for (let i = -48; i < 48; i++) {
      new Frame(i * 8, py - 1.13, 0, 0).box(b.soup(i * 8, -222, 'gravel'), 0, -1, -228.2, 8, 0, -213.4, [0.58, 0.54, 0.5], 'ft'); // ballast from wall to bank
      const x = i * 8, wy = py - 2.2, top = Math.max(heightAt(x, -235), heightAt(x + 8, -235)) + 1.1, w = new Frame(x, wy, -228.4, 0); w.box(b.soup(x, -228, 'stone'), 0, -1, -0.35, 8, Math.max(1.2, top - wy), 0.35, [0.66, 0.63, 0.58], 'fblr'); w.box(b.soup(x, -228, 'concreteB'), 0, Math.max(1.2, top - wy), -0.45, 8, Math.max(1.2, top - wy) + 0.22, 0.45, [0.7, 0.69, 0.66], 'fblrt');
      if (i >= 8 || i < -8) { const ya = ground(x, -206.4), yb = ground(x + 8, -206.4), o = b.soup(x, -206, 'metalB'), g: RGB = [0.16, 0.22, 0.18]; for (let q = 0; q < 4; q++) new Frame(x + q * 2, ya + ((yb - ya) * q) / 4, -206.4, 0).box(o, -0.04, -0.4, -0.04, 0.04, 1.9, 0.04, g, 'fblr'); for (const h of [0.25, 0.8, 1.35, 1.85]) for (const s of [1, -1]) new Frame(x, 0, -206.4, 0).quad(o, s > 0 ? [0, ya + h, 0.02] : [8, yb + h, -0.02], s > 0 ? [8, yb + h, 0.02] : [0, ya + h, -0.02], s > 0 ? [8, yb + h + 0.05, 0.02] : [0, ya + h + 0.05, -0.02], s > 0 ? [0, ya + h + 0.05, 0.02] : [8, yb + h + 0.05, -0.02], [0, 0, 1, 1], g); C.push({ x: x + 4, y: (ya + yb) / 2 + 1, z: -206.4, hx: 4, hy: 1.4 + Math.abs(yb - ya) / 2, hz: 0.06, yaw: 0, tag: 'prop' }); }
      for (const z of [-233.5, -240, -248]) { const tx = x + r.range(0, 8), tz = z + r.range(-2, 2), id = r.pick(['tree_plane', 'tree_pine', 'tree_small', 'tree_cypress', 'bush_1']); P.push({ id, x: tx, y: heightAt(tx, tz) - 0.05, z: tz, yaw: r.range(0, 6.28), scale: r.range(0.85, 1.25) }); }
    }
    C.push({ x: 0, y: py + 1, z: RAIL_Z + 2.9, hx: 390, hy: 6, hz: 0.2, yaw: 0, tag: 'invisible' });
    out.pois.push({ id: 'station', name: 'Pendik İstasyonu', x: 0, z: -172 });
  }

  // ---------------------------------------------------------------- Petrol station
  {
    const cx = -6, cz = -129, gy = ground(cx, cz), f = new Frame(cx, gy, cz, 0), S = (m: string): Soup => b.soup(cx, cz, m), red: RGB = [0.58, 0.02, 0.03];
    const cy = 5.3 + (ground(cx, cz - 7) - gy); for (const [x, z] of [[-8, -4], [8, -4], [-8, 4], [8, 4]] as const) { f.box(S('metalB'), x - 0.22, -0.6, z - 0.22, x + 0.22, cy, z + 0.22, [0.85, 0.85, 0.84], 'fblr'); solid(f, x, 2.5, z, 0.25, 3, 0.25, 'pole'); }
    f.box(S('metalB'), -12, cy, -7.5, 12, cy + 0.95, 7.5, [0.9, 0.9, 0.89], 'fblrt'); f.quad(S('lampPanel'), [-12, cy - 0.01, -7.5], [12, cy - 0.01, -7.5], [12, cy - 0.01, 7.5], [-12, cy - 0.01, 7.5], [0, 0, 1, 1], [0.8, 0.8, 0.8], 2); for (const s of [0, 1]) { const sf = new Frame(...f.p(0, cy, s ? -7.5 : 7.5), s ? Math.PI : 0); sf.quad(S('frame'), [-12, 0, 0.02], [12, 0, 0.02], [12, 0.35, 0.02], [-12, 0.35, 0.02], [0, 0, 1, 1], red); sf.quad(S('sign'), [-3.4, 0.1, 0.04], [3.4, 0.1, 0.04], [3.4, 0.92, 0.04], [-3.4, 0.92, 0.04], specialUV('MARMARA PETROL'), [1, 1, 1], 2); }
    for (const x of [-5, 5]) for (const z of [-2.4, 2.4]) { const y = ground(cx + x, cz + z); new Frame(cx + x, y, cz + z, 0).box(S('concreteB'), -0.7, 0, -1.5, 0.7, 0.16, 1.5, [0.75, 0.74, 0.7], 'fblrt'); P.push({ id: 'fuel_pump', x: cx + x, y: y + 0.16, z: cz + z, yaw: Math.PI / 2 }); C.push({ x: cx + x, y: y + 0.9, z: cz + z, hx: 0.5, hy: 0.9, hz: 0.6, yaw: 0, tag: 'prop' }); }
    // Kiosk shop
    const k = new Frame(17, Math.max(ground(13, -123), ground(13, -134)) + 0.05, -128, -Math.PI / 2), o = S('plaster'); k.box(o, -6, -0.8, -3.6, 6, 3.6, 0, [0.88, 0.87, 0.84], 'blr'); for (const [q, n] of [[-5.7, 'market'], [0, 'nuts']] as const) k.quad(S('shopGlass'), [q, 0.05, 0.01], [q + 5.7, 0.05, 0.01], [q + 5.7, 2.7, 0.01], [q, 2.7, 0.01], interiorUV(n), [1, 1, 1], 2); for (let i = 0; i <= 6; i++) k.box(S('frame'), -5.7 + i * 1.9 - 0.05, 0, 0, -5.7 + i * 1.9 + 0.05, 2.75, 0.07, [0.1, 0.1, 0.1], 'flr'); k.box(S('frame'), -6.1, 2.7, 0, 6.1, 3.7, 0.35, red, 'flrtd'); k.quad(S('sign'), [-3.2, 2.78, 0.37], [3.2, 2.78, 0.37], [3.2, 3.6, 0.37], [-3.2, 3.6, 0.37], signUV(0), [1, 1, 1], 2); k.quad(S('concreteB'), [-6, 3.6, 0], [6, 3.6, 0], [6, 3.6, -3.6], [-6, 3.6, -3.6], [0, 0, 12, 3.6], [0.7, 0.7, 0.7]); solid(k, 0, 1.6, -1.8, 6, 2, 1.8);
    // Back of the shop: base course, service door, barred store windows, red band, downpipe, cooling units and bins
    const kb = new Frame(...k.p(0, 0, -3.6), k.yaw + Math.PI); kb.box(S('stone'), -6.05, -0.8, 0, 6.05, 0.5, 0.05, [0.55, 0.53, 0.5], 'flrt'); kb.box(S('frame'), -6.1, 3.05, 0, 6.1, 3.7, 0.12, red, 'flrtd'); kb.box(S('iron'), -4.6, 0.02, 0, -3.5, 2.15, 0.09, [0.34, 0.37, 0.4], 'flrt'); kb.box(S('metalB'), -3.72, 1, 0.09, -3.64, 1.16, 0.15, [0.8, 0.8, 0.8], 'flrtd'); kb.box(S('metalB'), 5.5, -0.4, 0, 5.62, 3.1, 0.12, [0.75, 0.75, 0.74], 'flr');
    for (const x of [-1.6, 1.2]) { kb.quad(S('glassWin'), [x - 0.7, 1.7, 0.03], [x + 0.7, 1.7, 0.03], [x + 0.7, 2.4, 0.03], [x - 0.7, 2.4, 0.03], darkUV, [0.7, 0.75, 0.8], 0.6); kb.box(S('marbleB'), x - 0.8, 1.6, 0, x + 0.8, 1.7, 0.1, [0.8, 0.79, 0.76], 'flrt'); for (let q = 0; q <= 7; q++) kb.box(S('iron'), x - 0.71 + q * 0.2, 1.7, 0.06, x - 0.69 + q * 0.2, 2.4, 0.08, [0.2, 0.2, 0.2], 'flr'); }
    for (const [id, x, y, z] of [['ac_unit', 3.4, 2.1, 0.02], ['ac_unit', 4.5, 2.1, 0.02], ['dumpster', 3.6, 0, 1.2]] as const) { const q = kb.p(x, y, z); P.push({ id, x: q[0], y: id === 'dumpster' ? ground(q[0], q[2]) : q[1], z: q[2], yaw: kb.yaw }); if (id === 'dumpster') C.push({ x: q[0], y: ground(q[0], q[2]) + 0.7, z: q[2], hx: 0.7, hy: 0.7, hz: 0.55, yaw: kb.yaw, tag: 'prop' }); }
    const t = new Frame(-29, ground(-29, -140), -140, 0); t.box(S('metalB'), -0.9, 0, -0.15, 0.9, 6.2, 0.15, [0.9, 0.9, 0.9], 'fblrt'); for (const s of [0, 1]) { const sf = new Frame(...t.p(0, 0, s ? -0.17 : 0.17), s ? Math.PI : 0); sf.quad(S('frame'), [-0.9, 4.6, 0], [0.9, 4.6, 0], [0.9, 6.2, 0], [-0.9, 6.2, 0], [0, 0, 1, 1], red); sf.quad(S('sign'), [-0.88, 5.2, 0.01], [0.88, 5.2, 0.01], [0.88, 5.45, 0.01], [-0.88, 5.45, 0.01], specialUV('MARMARA PETROL'), [1, 1, 1], 2); } solid(t, 0, 3, 0, 0.9, 3, 0.2);
    out.pois.push({ id: 'gas', name: 'Marmara Petrol', x: cx, z: cz });
  }

  // ---------------------------------------------------------------- Construction site: concrete skeleton + hoarding
  {
    const cx = 120, cz = -118, gy = ground(cx, cz + 10), f = new Frame(cx, gy, cz, 0.06), S = (m: string): Soup => b.soup(cx, cz, m), cc: RGB = [0.72, 0.7, 0.66];
    for (let fl = 0; fl < 5; fl++) { const y = fl * 3.1; if (fl) f.box(S('concreteB'), -10, y - 0.22, -8, 10, y, 8, cc, 'fblrtd'); if (fl < 4) for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) { const x = -9.6 + i * 4.8, z = -7.6 + j * 5.07; f.box(S('concreteB'), x - 0.2, y - (fl ? 0 : 2), z - 0.2, x + 0.2, y + 2.9, z + 0.2, cc, 'fblr'); if (!fl) solid(f, x, 1.4, z, 0.22, 1.6, 0.22, 'pole'); } else for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) for (const [dx, dz] of [[-0.12, -0.12], [0.12, 0.12], [-0.12, 0.12]] as const) f.box(det.soup(cx, cz, 'iron'), -9.6 + i * 4.8 + dx - 0.012, y, -7.6 + j * 5.07 + dz - 0.012, -9.6 + i * 4.8 + dx + 0.012, y + r.range(0.7, 1.2), -7.6 + j * 5.07 + dz + 0.012, [0.3, 0.16, 0.1], 'fblr'); if (fl === 1 || fl === 2) for (let i = 0; i < 4; i++) if (r.chance(0.7)) f.box(S('brick'), -9.4 + i * 4.8, y, 7.5, -9.4 + i * 4.8 + 4.4, y + r.range(1, 2.8), 7.7, [0.95, 0.75, 0.62], 'fbt'); }
    solid(f, 0, 7.5, 0, 10, 4.5, 8, 'overhang');
    const hoard = (x0: number, z0: number, x1: number, z1: number): void => { const len = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(-(z1 - z0), x1 - x0), n = Math.ceil(len / 2.4); for (let i = 0; i < n; i++) { const t0 = i / n, x = x0 + (x1 - x0) * t0, z = z0 + (z1 - z0) * t0, h = new Frame(x, ground(x, z) - 0.15, z, yaw), w = len / n, kk = r.range(0.85, 1.05), col: RGB = i % 4 === 3 ? [0.9 * kk, 0.88 * kk, 0.84 * kk] : [0.1 * kk, 0.22 * kk, 0.42 * kk]; h.box(S('shutter'), 0, 0, -0.03, w - 0.02, 2.25, 0.03, col, 'fblrt'); } const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2; C.push({ x: mx, y: ground(mx, mz) + 1, z: mz, hx: len / 2, hy: 1.8, hz: 0.08, yaw, tag: 'fence' }); };
    hoard(93, -97, 146, -97); hoard(93, -141, 93, -97); hoard(146, -97, 146, -141); hoard(146, -141, 106, -141);
    P.push({ id: 'excavator', x: 100, y: ground(100, -106), z: -106, yaw: 0.7 }); C.push({ x: 100, y: ground(100, -106) + 1.2, z: -106, hx: 1.5, hy: 1.4, hz: 2.2, yaw: 0.7, tag: 'prop' });
    for (let i = 0; i < 6; i++) P.push({ id: 'crate', x: 136 + r.range(-3, 3), y: ground(136, -104), z: -104 + r.range(-3, 3), yaw: r.range(0, 3) });
    out.pois.push({ id: 'site', name: 'Şantiye', x: cx, z: cz });
  }

  // ---------------------------------------------------------------- Square: clock tower, flag, fountain
  {
    const x = 14, z = 24, gy = ground(x, z) + 0.1, f = new Frame(x, gy, z, 0.12), S = (m: string): Soup => b.soup(x, z, m), st: RGB = [0.9, 0.86, 0.78];
    f.box(S('marbleB'), -2.6, -0.9, -2.6, 2.6, 0.25, 2.6, st, 'fblrt'); f.box(S('stone'), -1.5, 0.25, -1.5, 1.5, 10.5, 1.5, st, 'fblr'); f.box(S('marbleB'), -1.75, 4.1, -1.75, 1.75, 4.45, 1.75, st, 'fblrtd'); f.box(S('marbleB'), -1.85, 10.5, -1.85, 1.85, 10.95, 1.85, st, 'fblrtd'); f.box(S('stone'), -1.3, 10.95, -1.3, 1.3, 13.6, 1.3, st, 'fblr'); f.box(S('marbleB'), -1.6, 13.6, -1.6, 1.6, 13.9, 1.6, st, 'fblrtd'); stamp(S('lead'), lathe([[1.7, 0], [1.35, 0.7], [1.2, 1.4], [0.5, 2.3], [0.04, 3.3]], 4 * 4), at(f, 0, 13.9, 0), [0.42, 0.46, 0.5]);
    for (let s = 0; s < 4; s++) { const a = s * Math.PI / 2, sf = new Frame(...f.p(Math.sin(a) * 1.5, 0, Math.cos(a) * 1.5), f.yaw + a); const cg = new THREE.CircleGeometry(0.95, 28); const p = sf.p(0, 8.6, 0.05); stamp(S('lampPanel'), cg, new THREE.Matrix4().makeRotationY(sf.yaw).setPosition(...p), [0.9, 0.88, 0.8]); const rg = new THREE.RingGeometry(0.92, 1.12, 28); const p2 = sf.p(0, 8.6, 0.07); stamp(S('frame'), rg, new THREE.Matrix4().makeRotationY(sf.yaw).setPosition(...p2), [0.12, 0.1, 0.08]); for (let h = 0; h < 12; h++) { const t = h / 12 * Math.PI * 2, r0 = 0.78, X = Math.sin(t) * r0, Y = 8.6 + Math.cos(t) * r0; sf.box(S('frame'), X - 0.03, Y - 0.07, 0.05, X + 0.03, Y + 0.07, 0.075, [0.05, 0.05, 0.05], 'f'); } { const q = sf.p(0, 8.6, 0.09); out.clocks.push({ x: q[0], y: q[1], z: q[2], yaw: sf.yaw, r: 0.95 }); } sf.quad(S('glassWin'), [-0.4, 1.4, 0.03], [0.4, 1.4, 0.03], [0.4, 3.2, 0.03], [-0.4, 3.2, 0.03], windowUV(3), [0.6, 0.6, 0.6], 2); }
    solid(f, 0, 5, 0, 1.5, 6, 1.5); solid(f, 0, -0.3, 0, 2.6, 0.55, 2.6, 'platform');
    const fx = 30, fz = 6, fg = new Frame(fx, ground(fx, fz), fz, 0); stamp(S('metalB'), lathe([[0.14, 0], [0.12, 6], [0.07, 14], [0.02, 14.1]], 10), at(fg, 0, 0, 0), [0.85, 0.85, 0.85]); stamp(S('marbleB'), lathe([[1.4, -0.6], [1.4, 0.35], [1.1, 0.5], [0.02, 0.5]], 20), at(fg, 0, 0, 0), st); out.flags.push({ x: fx, y: fg.oy + 13.9, z: fz, yaw: 0 }); solid(fg, 0, 1.5, 0, 0.9, 1.5, 0.9, 'pole');
    const px = -40, pz = 18, pf = new Frame(px, ground(px, pz), pz, 0); stamp(S('marbleB'), lathe([[3.6, -0.6], [3.6, 0.55], [3.5, 0.62], [3.2, 0.62], [3.15, 0.1], [0.5, 0.1], [0.5, 1.1], [1.3, 1.45], [1.3, 1.55], [0.3, 1.5], [0.3, 2.1], [0.7, 2.3], [0.02, 2.35]], 32), at(pf, 0, 0, 0), [0.9, 0.89, 0.86]); out.fountains.push([px, pf.oy + 0.45, pz, 3.2]); C.push({ x: px, y: pf.oy + 0.3, z: pz, hx: 2.7, hy: 0.6, hz: 2.7, yaw: 0, tag: 'fountain' }, { x: px, y: pf.oy + 0.3, z: pz, hx: 2.7, hy: 0.6, hz: 2.7, yaw: Math.PI / 4, tag: 'fountain' });
    out.pois.push({ id: 'square', name: 'Çınar Meydanı', x: 14, z: 12 }, { id: 'park', name: 'Çınar Parkı', x: -40, z: 18 });
  }

  // ---------------------------------------------------------------- Kiosks, cafés, taxi rank
  const pavilion = (x: number, z: number, yaw: number, w: number, d: number, h: number, sign: (typeof SPECIAL)[number] | null, kind: 'cafe' | 'food' | 'market', wc: RGB, shopSign = -1): void => {
    const f = new Frame(x, ground(x, z) + 0.06, z, yaw), S = (m: string): Soup => b.soup(x, z, m), t = 0.18; const hw = w / 2, hd = d / 2;
    f.box(S('concreteB'), -hw - 0.1, -0.7, -hd - 0.1, hw + 0.1, 0, hd + 0.1, [0.7, 0.68, 0.65], 'fblrt');
    for (const [a, len, off] of [[0, w, hd], [Math.PI, w, hd], [Math.PI / 2, d, hw], [-Math.PI / 2, d, hw]] as const) { const sf = new Frame(...f.p(Math.sin(a) * off, 0, Math.cos(a) * off), yaw + a), l = len / 2, back = a === Math.PI; if (back) { sf.quad(S('plaster'), [-l, 0, 0], [l, 0, 0], [l, h, 0], [-l, h, 0], [0, 0, len, h], wc); continue; } sf.quad(S('plaster'), [-l, 0, 0], [l, 0, 0], [l, 0.55, 0], [-l, 0.55, 0], [0, 0, len, 0.55], wc); sf.quad(S('plaster'), [-l, h - 0.6, 0], [l, h - 0.6, 0], [l, h, 0], [-l, h, 0], [0, 0, len, 0.6], wc); for (let i = 0, m = Math.ceil(len / 7); i < m; i++) { const a = -l + (len * i) / m, c = a + len / m, u = interiorUV(kind, len / m, h - 1.15); sf.quad(S('shopGlass'), [a, 0.55, -0.06], [c, 0.55, -0.06], [c, h - 0.6, -0.06], [a, h - 0.6, -0.06], i % 2 ? [u[2], u[1], u[0], u[3]] : u, [1, 1, 1], 2); } const n = Math.max(2, Math.round(len / 1.6)); for (let i = 0; i <= n; i++) { const q = -l + (len * i) / n; sf.box(S('frame'), q - 0.05, 0, -0.06, q + 0.05, h - 0.5, 0.05, [0.12, 0.09, 0.07], 'flr'); } }
    f.box(S('wood'), -hw - 0.9, h, -hd - 0.5, hw + 0.9, h + t, hd + 1.4, [0.62, 0.5, 0.4], 'fblrtd');
    const uv = sign ? specialUV(sign) : signUV(shopSign), sw = Math.min(w, 5.2) / 2; f.box(S('frame'), -sw - 0.05, h + t, hd + 1.0, sw + 0.05, h + t + sw * 0.27, hd + 1.15, [0.1, 0.1, 0.1], 'fblrt'); f.quad(S('sign'), [-sw, h + t + 0.02, hd + 1.17], [sw, h + t + 0.02, hd + 1.17], [sw, h + t + sw * 0.25, hd + 1.17], [-sw, h + t + sw * 0.25, hd + 1.17], uv, [1, 1, 1], 2);
    solid(f, 0, h / 2, 0, hw, h / 2 + 0.3, hd);
  };
  pavilion(84, 134, Math.PI * 0, 13, 6, 3.4, 'MARTI RESTORAN', 'food', [0.86, 0.85, 0.8]); pavilion(110, 134, 0, 10, 5.5, 3.2, 'BALIKÇI KAHVESİ', 'cafe', [0.55, 0.66, 0.7]);
  pavilion(-54, 130, Math.PI, 5, 3, 2.8, 'SAHİL BÜFE', 'market', [0.2, 0.4, 0.46]); pavilion(47, 130, Math.PI, 4.2, 2.8, 2.7, 'DENİZ TAKSİ', 'cafe', [0.8, 0.62, 0.1]); pavilion(-8, 44, Math.PI * 0.5, 4.4, 2.8, 2.7, null, 'cafe', [0.35, 0.4, 0.3], 30);
  for (let i = 0; i < 18; i++) { const x = 74 + (i % 9) * 6.1 + r.range(-0.4, 0.4), z = 143 + Math.floor(i / 9) * 5.2, y = ground(x, z); P.push({ id: 'cafe_table', x, y, z, yaw: r.range(0, 3) }); for (const a of [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5]) if (r.chance(0.85)) P.push({ id: 'cafe_chair', x: x + Math.sin(a) * 0.78, y, z: z + Math.cos(a) * 0.78, yaw: a + Math.PI + r.range(-0.3, 0.3) }); if (i % 2 === 0) P.push({ id: 'parasol', x: x + 0.1, y, z: z + 0.1, yaw: r.range(0, 6) }); C.push({ x, y: y + 0.4, z, hx: 0.4, hy: 0.4, hz: 0.4, yaw: 0, tag: 'prop' }); }
  out.pois.push({ id: 'cafe', name: 'Sahil Kafeleri', x: 97, z: 146 }, { id: 'taxi', name: 'Deniz Taksi', x: 47, z: 128 }, { id: 'market', name: 'Marmara Market', x: 22, z: -22 });

  // Direction board on the promenade
  { const f = new Frame(-44, ground(-44, 126), 126, Math.PI), o = b.soup(-44, 126, 'metalB'); f.box(o, -0.95, 0, -0.05, -0.85, 3.6, 0.05, [0.5, 0.5, 0.5], 'fblr'); f.box(o, 0.85, 0, -0.05, 0.95, 3.6, 0.05, [0.5, 0.5, 0.5], 'fblr'); f.quad(b.soup(-44, 126, 'roadDecal'), [-1.1, 2, 0.07], [1.1, 2, 0.07], [1.1, 3.6, 0.07], [-1.1, 3.6, 0.07], roadSignUV('info')); f.quad(o, [1.1, 2, 0.05], [-1.1, 2, 0.05], [-1.1, 3.6, 0.05], [1.1, 3.6, 0.05], [0, 0, 1, 1], [0.5, 0.5, 0.5]); }
  void SHOPS;
  return out;
}
