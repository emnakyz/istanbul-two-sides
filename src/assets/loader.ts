import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

/** Central loader: progress accounting, caching and explicit failures. */
class AssetLoader {
  private readonly manager = new THREE.LoadingManager();
  private readonly gltfLoader = new GLTFLoader(this.manager).setMeshoptDecoder(MeshoptDecoder);
  private readonly tex = new THREE.TextureLoader(this.manager);
  private readonly hdrLoader = new HDRLoader(this.manager).setDataType(THREE.HalfFloatType);
  private readonly gltfs = new Map<string, Promise<GLTF>>();
  readonly failed: string[] = [];
  onProgress: (loaded: number, total: number) => void = () => undefined;

  constructor() {
    this.manager.onProgress = (_u, l, t) => this.onProgress(l, t);
    this.manager.onError = (u) => { this.failed.push(u); console.error('Asset failed to load:', u); };
  }
  gltf(url: string): Promise<GLTF> {
    let p = this.gltfs.get(url);
    if (!p) this.gltfs.set(url, (p = this.gltfLoader.loadAsync(url).then((g) => (this.halfModels ? this.shrink(g) : g))));
    return p;
  }
  /** Phones and tablets: the pictures inside the models take 900 MB on the graphics card in full size, more than a mobile browser gives to a page. */
  halfModels = false;
  private async shrink(g: GLTF): Promise<GLTF> {
    const seen = new Set<THREE.Texture['source']>(); g.scene.traverse((o) => { for (const m of [(o as THREE.Mesh).material ?? []].flat()) for (const t of Object.values(m)) if (t instanceof THREE.Texture) seen.add(t.source); });
    await Promise.all([...seen].map(async (q) => { const i = q.data as ImageBitmap | HTMLImageElement | null; if (!i || Math.max(i.width, i.height) < 512) return; const small = await createImageBitmap(i, { resizeWidth: Math.max(1, i.width >> 1), resizeHeight: Math.max(1, i.height >> 1), resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).catch((e: unknown) => { console.info('Picture kept in full size:', String(e)); return null; });
      if (!small) return; q.data = small; q.needsUpdate = true; if (i instanceof ImageBitmap) i.close(); })); return g;
  }
  /** Quality setting "half textures": quarter of the memory for all surface textures. */
  halfTextures = false;
  async texture(url: string): Promise<THREE.Texture> {
    const t: THREE.Texture = await this.tex.loadAsync(url); if (!this.halfTextures || !url.startsWith('textures/')) return t;
    const i = t.image as HTMLImageElement, c = document.createElement('canvas'); c.width = i.width / 2; c.height = i.height / 2; c.getContext('2d')!.drawImage(i, 0, 0, c.width, c.height); (t as THREE.Texture).image = c; t.needsUpdate = true; return t;
  }
  hdr(url: string): Promise<THREE.DataTexture> { return this.hdrLoader.loadAsync(url); }
  async json<T>(url: string): Promise<T> {
    const r = await fetch(url);
    if (!r.ok) { this.failed.push(url); throw new Error(`${url}: HTTP ${r.status}`); }
    return (await r.json()) as T;
  }
}
export const asset = new AssetLoader();
