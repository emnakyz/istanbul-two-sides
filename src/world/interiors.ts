/**
 * What is seen behind the shop windows: small rooms, modelled and rendered for this project (public/textures/interiors/<kind>.webp).
 * Every picture holds three views from the same point, FROM metres in front of the glass: the room itself, what stands MID metres
 * behind the glass and what stands in the window display. The city shader puts them back at their depths, so that goods, tables
 * and walls move against each other when one walks past.
 */
import * as THREE from 'three';

export const INTERIORS = ['market', 'green', 'butcher', 'bakery', 'pharmacy', 'clothes', 'food', 'cafe', 'barber', 'hardware', 'office', 'electronics', 'books', 'optics', 'home', 'cleaner', 'fish', 'sweets', 'doner', 'music', 'shoes', 'carpet', 'phone', 'florist', 'nuts', 'cinema', 'clinic'] as const;
export type ShopKind = (typeof INTERIORS)[number];
/** Shop windows address a room by a cell of this grid; it has no pixels of its own in the city's sign canvas. */
export const ROOM_GRID = [8, 4] as const;
/** Metres: width and height of the pictured shop front, depth of the room, planes of the window display and of the middle distance, distance of the point of view. */
export const ROOM = { width: 5.2, height: 2.84, depth: 3.6, front: 0.45, mid: 1.9, from: 4 } as const;
const W = 1024, H = 560, LAYERS = 3;

const array = (w: number, h: number): THREE.DataArrayTexture => {
  const t = new THREE.DataArrayTexture(null, w, h, INTERIORS.length * LAYERS); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; return t;
};
/** Until the pictures are there: dim, empty rooms. */
export function emptyRooms(): THREE.DataArrayTexture {
  const t = array(1, 1); t.image.data = new Uint8Array(INTERIORS.flatMap(() => [118, 104, 88, 255, 0, 0, 0, 0, 0, 0, 0, 0])); t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

/** One picture; a lost connection gets two more chances, otherwise a single failure would leave every shop in the city empty. */
async function picture(kind: string): Promise<Blob> {
  for (let n = 1; ; n++) try { const r = await fetch(`textures/interiors/${kind}.webp`, { priority: 'low' }); if (!r.ok) throw new Error(`interior ${kind}: HTTP ${r.status}`); return await r.blob(); } catch (e) { if (n === 3) throw e; await new Promise((f) => setTimeout(f, n * 1500)); }
}
/** Fetches the pictures one after the other, behind everything the start needs; nothing waits for them. */
export async function loadRooms(renderer: THREE.WebGLRenderer, half: boolean): Promise<THREE.DataArrayTexture> {
  const w = half ? W / 2 : W, h = half ? H / 2 : H, gl = renderer.getContext() as WebGL2RenderingContext, t = array(w, h); t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.source.dataReady = false; t.needsUpdate = true; renderer.initTexture(t);
  const bind = (): void => { renderer.state.activeTexture(gl.TEXTURE0); renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, (renderer.properties.get(t) as { __webglTexture: WebGLTexture }).__webglTexture); };
  try {
    for (const [i, kind] of INTERIORS.entries()) {
      const all = await createImageBitmap(await picture(kind), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
      for (let k = 0; k < LAYERS; k++) {
        const b = await createImageBitmap(all, 0, (k * all.height) / LAYERS, all.width, all.height / LAYERS, { imageOrientation: 'flipY', premultiplyAlpha: 'none', ...(all.width === w ? {} : { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' as const }) });
        // Through three.js, which remembers these settings: set behind its back, the next picture it uploads stands upside down (a road sign in place of the flag)
        bind(); renderer.state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); renderer.state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); renderer.state.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i * LAYERS + k, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); renderer.state.unbindTexture(); b.close();
      }
      all.close();
    }
  } catch (e) { t.dispose(); throw e; }
  bind(); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); renderer.state.unbindTexture(); return t;
}
