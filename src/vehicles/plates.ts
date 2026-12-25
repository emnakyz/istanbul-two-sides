/** Number plates: one atlas for all vehicles, one cell per car. */
import * as THREE from 'three';
import { patch } from '../rendering/materials';

const COLS = 4, ROWS = 16, L = 'ABCDEFGHJKLMNPRSTUVYZ';
/** First cell and number of cells per kind; everything else is a private car. */
const KIND: Record<string, [number, number]> = { taxi: [40, 8], police: [48, 8], minibus: [56, 8] }, PRIVATE: [number, number] = [0, 40];

export function plateText(i: number): string {
  const n = (i * 7919 + 1307) % 9000, l = (k: number): string => L[(i * k + 3 + k) % L.length]!;
  if (i >= 56) return `34 M ${1000 + n}`; if (i >= 48) return `34 A ${1000 + n}`; if (i >= 40) return `34 T${l(5)}${l(8)} ${10 + (n % 90)}`;
  return i % 3 ? `34 ${l(4)}${l(11)}${l(13)} ${i % 2 ? 100 + (n % 900) : 10 + (n % 90)}` : `34 ${l(4)}${l(11)} ${100 + (n % 900)}`;
}
/** A car hands on its colour object when it changes between parked, traffic and driven: the plate goes with it. */
const given = new WeakMap<THREE.Color, number>();
export function plateOf(id: string, color: THREE.Color, seed?: number): number {
  let i = given.get(color);
  if (i === undefined) { const [a, n] = KIND[id] ?? PRIVATE; i = a + (seed === undefined ? color.getHex() % 997 : Math.floor(seed * 9973)) % n; given.set(color, i); }
  return i;
}
const cell = (i: number): [number, number] => [(i % COLS) / COLS, Math.floor(i / COLS) / ROWS];
export const plateTint = (i: number): THREE.Color => { const [u, v] = cell(i); return new THREE.Color(u, v, 0); };

let atlas: THREE.CanvasTexture | null = null;
function texture(): THREE.CanvasTexture {
  if (atlas) return atlas;
  const c = document.createElement('canvas'), w = 512, h = 64; c.width = w * COLS; c.height = h * ROWS; const g = c.getContext('2d')!; g.fillStyle = '#eeefec'; g.fillRect(0, 0, c.width, c.height); g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i < COLS * ROWS; i++) {
    // Drawn in the proportions of a plate (1024 × 216), stored flatter
    g.setTransform(w / 1024, 0, 0, h / 216, (i % COLS) * w, Math.floor(i / COLS) * h);
    g.lineWidth = 8; g.strokeStyle = '#101012'; g.beginPath(); g.roundRect(6, 6, 1012, 204, 20); g.stroke(); g.fillStyle = '#103496'; g.beginPath(); g.roundRect(14, 14, 90, 188, 12); g.fill();
    g.fillStyle = '#f5f5f5'; g.font = '700 58px Arial, sans-serif'; g.fillText('TR', 59, 152); g.fillStyle = '#0e0e10'; g.font = '600 176px Bahnschrift, "Arial Narrow", Arial, sans-serif'; g.fillText(plateText(i), 562, 116, 860);
  }
  atlas = new THREE.CanvasTexture(c); atlas.flipY = false; atlas.colorSpace = THREE.SRGBColorSpace; atlas.anisotropy = 8; return atlas;
}
/** Fleet: the cell comes with the instance colour. Driven cars: `setPlate`. */
export function plateMaterial(m: THREE.MeshStandardMaterial, fleet: boolean): void {
  m.map = texture(); m.roughnessMap = m.metalnessMap = null;
  if (fleet) patch(m, 'plate', (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `diffuseColor *= texture2D(map, vMapUv / vec2(${COLS}.0, ${ROWS}.0) + vColor.xy);`).replace('#include <color_fragment>', ''); });
  else { m.map = m.map.clone(); m.map.repeat.set(1 / COLS, 1 / ROWS); }
}
export function setPlate(m: THREE.MeshStandardMaterial, i: number): void { m.map!.offset.set(...cell(i)); }
