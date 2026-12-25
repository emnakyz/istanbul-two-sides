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
    if (!p) this.gltfs.set(url, (p = this.gltfLoader.loadAsync(url)));
    return p;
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
