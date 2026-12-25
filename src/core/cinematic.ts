/** Cinematic tour (F9): ten fixed camera moves on both shores, about 75 seconds, made for recording. */
import * as THREE from 'three';

type P3 = readonly [number, number, number];
export interface Shot { name: string; /** Centre of the loaded city. */ at: readonly [number, number]; hour: number; rain?: number; dur: number; from: P3; to: P3; look: P3; look2?: P3; fov?: number }
export const SHOTS: readonly Shot[] = [
  { name: 'Pendik', at: [-40, 130], hour: 7.4, dur: 7, from: [-26, 5, 160], to: [14, 8, 163], look: [-90, 9, 60] },
  { name: 'Maltepe Sahili', at: [-1004, 160], hour: 9, dur: 6.5, from: [-978, 3, 152], to: [-986, 9, 146], look: [-1008, 7, 176] },
  { name: 'Haydarpaşa', at: [-1950, -590], hour: 10.5, dur: 7, from: [-2060, 7, -560], to: [-2035, 15, -515], look: [-1958, 15, -605] },
  { name: 'Kız Kulesi', at: [-1985, -975], hour: 18.7, dur: 8, from: [-1996, 4, -930], to: [-2004, 9, -1004], look: [-2086, 10, -965] },
  { name: 'Boğaz Köprüsü', at: [-1980, -1629], hour: 13, dur: 9, from: [-1838, 37, -1594], to: [-2078, 37, -1664], look: [-2252, 38, -1712], fov: 60 },
  { name: 'Ortaköy', at: [-2250, -1640], hour: 17.4, dur: 8, from: [-2176, 6, -1600], to: [-2196, 12, -1572], look: [-2250, 16, -1650] },
  { name: 'Dolmabahçe', at: [-2575, -1100], hour: 15.5, dur: 7.5, from: [-2508, 7, -1010], to: [-2492, 14, -1080], look: [-2578, 10, -1100] },
  { name: 'Galata', at: [-2868, -790], hour: 11.5, dur: 8, from: [-2908, 52, -868], to: [-2852, 60, -882], look: [-2868, 40, -790] },
  { name: 'Karaköy', at: [-2745, -700], hour: 20.6, rain: 1, dur: 7, from: [-2724, 3, -712], to: [-2744, 4, -700], look: [-2800, 6, -676] },
  { name: 'Sultanahmet', at: [-2851, -140], hour: 17.2, dur: 8, from: [-2888, 34, -186], to: [-2896, 44, -140], look: [-2826, 26, -84] },
  { name: 'ISTANBUL: TWO SIDES', at: [-1810, -1510], hour: 22.3, dur: 9, from: [-1822, 5, -1478], to: [-1846, 12, -1462], look: [-2060, 44, -1640] },
];
export class CinematicCamera {
  readonly at = new THREE.Vector3(); private shot: Shot | null = null; private t = 0; private readonly look = new THREE.Vector3(); private readonly end = new THREE.Vector3();
  constructor(private readonly cam: THREE.PerspectiveCamera) {}
  set(s: Shot): void { this.shot = s; this.t = 0; this.at.set(s.at[0], 0, s.at[1]); this.cam.fov = s.fov ?? 45; this.cam.updateProjectionMatrix(); this.update(0); }
  get over(): boolean { return !this.shot || this.t >= this.shot.dur; }
  update(dt: number): void {
    const s = this.shot; if (!s) return; this.t += dt; const u = Math.min(1, this.t / (s.dur + 0.5)), k = u * u * (3 - 2 * u) * 0.35 + u * 0.65; // nearly even speed, soft at both ends
    this.cam.position.set(...s.from).lerp(this.end.set(...s.to), k); this.look.set(...s.look); if (s.look2) this.look.lerp(this.end.set(...s.look2), k); this.cam.lookAt(this.look);
  }
}
