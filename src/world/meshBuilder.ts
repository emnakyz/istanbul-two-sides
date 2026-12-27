import * as THREE from 'three';

/** Growable triangle soup for one material. */
export class Soup {
  /** Nobody looks at the result: costly shapes may be skipped. */
  mute = false;
  pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = []; ext: number[] = [];
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, r = 1, g = 1, b = 1, e = 0): void {
    this.pos.push(x, y, z); this.nor.push(nx, ny, nz); this.uv.push(u, v); this.col.push(r, g, b); this.ext.push(e);
  }
  get tris(): number { return this.pos.length / 9; }
  build(withExtra = false): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    const n = new Int8Array(this.nor.length);
    for (let i = 0; i < n.length; i++) n[i] = Math.round(this.nor[i]! * 127);
    g.setAttribute('normal', new THREE.BufferAttribute(n, 3, true));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    const c = new Uint8Array(this.col.length);
    for (let i = 0; i < c.length; i++) c[i] = Math.max(0, Math.min(255, Math.round(this.col[i]! * 255)));
    g.setAttribute('color', new THREE.BufferAttribute(c, 3, true));
    if (withExtra) g.setAttribute('aExtra', new THREE.Float32BufferAttribute(this.ext, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

export type RGB = readonly [number, number, number];
export type P3 = readonly [number, number, number];
export const WHITE: RGB = [1, 1, 1];

/** Collects soups per chunk and material key. */
export class ChunkedBuilder {
  readonly soups = new Map<string, Soup>();
  constructor(readonly size: number) {}
  soup(x: number, z: number, mat: string): Soup {
    const k = `${Math.floor(x / this.size)},${Math.floor(z / this.size)}|${mat}`;
    let s = this.soups.get(k);
    if (!s) this.soups.set(k, (s = new Soup()));
    return s;
  }
  meshes(mats: Record<string, THREE.Material>, opts: { cast?: boolean; receive?: boolean; extra?: string[] } = {}): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    for (const [k, s] of this.soups) {
      if (!s.pos.length) continue;
      const mat = k.slice(k.indexOf('|') + 1), m = mats[mat];
      if (!m) throw new Error(`unknown world material "${mat}"`);
      const mesh = new THREE.Mesh(s.build(opts.extra?.includes(mat)), m);
      mesh.name = k; mesh.castShadow = opts.cast ?? false; mesh.receiveShadow = opts.receive ?? true;
      mesh.matrixAutoUpdate = false;
      out.push(mesh);
    }
    return out;
  }
}

/** Local frame (origin + yaw) writing quads and boxes into a soup. */
export class Frame {
  private readonly c: number; private readonly s: number;
  constructor(readonly ox: number, readonly oy: number, readonly oz: number, readonly yaw: number) { this.c = Math.cos(yaw); this.s = Math.sin(yaw); }
  /** Local (x right-to-left +X, y up, z front) to world. */
  p(x: number, y: number, z: number): P3 { return [this.ox + x * this.c + z * this.s, this.oy + y, this.oz - x * this.s + z * this.c]; }
  n(x: number, y: number, z: number): P3 { return [x * this.c + z * this.s, y, -x * this.s + z * this.c]; }
  /** Quad with corners a(0,0) b(1,0) c(1,1) d(0,1), counter-clockwise seen from the normal side. */
  quad(o: Soup, a: P3, b: P3, c: P3, d: P3, uv: readonly [number, number, number, number], col: RGB = WHITE, ext = 0, colTop: RGB = col): void {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const N = this.n(nx, ny, nz), A = this.p(...a), B = this.p(...b), C = this.p(...c), D = this.p(...d);
    const [u0, v0, u1, v1] = uv;
    const e = (P: P3, u: number, v: number, k: RGB): void => o.vert(P[0], P[1], P[2], N[0], N[1], N[2], u, v, k[0], k[1], k[2], ext);
    e(A, u0, v0, col); e(B, u1, v0, col); e(C, u1, v1, colTop); e(A, u0, v0, col); e(C, u1, v1, colTop); e(D, u0, v1, colTop);
  }
  /** Axis-aligned local box; `faces` selects from f(ront +z) b l(-x) r(+x) t d. UVs are metric / m. */
  box(o: Soup, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, col: RGB = WHITE, faces = 'fblrtd', m = 1, ext = 0): void {
    const X = (x1 - x0) / m, Y = (y1 - y0) / m, Z = (z1 - z0) / m;
    for (const f of faces) {
      if (f === 'f') this.quad(o, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, X, Y], col, ext);
      else if (f === 'b') this.quad(o, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, X, Y], col, ext);
      else if (f === 'r') this.quad(o, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [0, 0, Z, Y], col, ext);
      else if (f === 'l') this.quad(o, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [0, 0, Z, Y], col, ext);
      else if (f === 't') this.quad(o, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 0, X, Z], col, ext);
      else this.quad(o, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, 0, X, Z], col, ext);
    }
  }
}
